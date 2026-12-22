# Contrato de `shared` (shared kernel) y componentes de UI

**Depende de:** nada del proyecto · **Lo usan:** todos

## 1. Regla de oro

`shared` contiene **tipos, utilidades y componentes genéricos sin lógica de negocio**. Si algo menciona ejercicios, series, dolor o planes, no va aquí. Cada adición a `shared` se pregunta: "¿lo usarían 2 o más módulos y es independiente del gimnasio?".

## 2. `shared/kernel`

```ts
type ID = string & { readonly __brand: 'ID' };            // UUIDv7 (ADR-0009)
type LocalDate = string & { readonly __brand: 'LocalDate' };  // 'YYYY-MM-DD'
type Instant = string & { readonly __brand: 'Instant' };      // ISO 8601 con offset
type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;                     // 0 = domingo (como Date.getDay)

interface Clock { now(): Instant; today(): LocalDate }
interface IdGenerator { next(): ID }

type Result<T, E extends DomainError = DomainError> = { ok: true; value: T } | { ok: false; error: E };
interface DomainError<C extends string = string> { code: C; message: string; details?: unknown }  // message: técnico, solo logs (ADR-0010)
const ok: <T>(value: T) => Result<T, never>;
const err: <E extends DomainError>(error: E) => Result<never, E>;

// Fechas
function daysBetween(a: LocalDate, b: LocalDate): number;  // b − a en días (positivo si b es posterior)
function addDays(d: LocalDate, n: number): LocalDate;      // n puede ser negativo
function startOfIsoWeek(d: LocalDate): LocalDate;           // lunes
function weekdayOf(d: LocalDate): Weekday;
function compareInstants(a: Instant, b: Instant): number;  // < 0, 0 o > 0 (como Array.sort); nunca comparar Instant como string
function localDateOf(i: Instant): LocalDate;                 // el día escrito en el Instant, con su propio offset (spec 014)

// Números (resultados sin ruido de coma flotante: 0.1 + 0.2 con paso 0.1 → 0.3)
function roundToStep(value: number, step: number): number;  // al múltiplo más cercano; la mitad sube (61.25, 2.5 → 62.5)
function floorToStep(value: number, step: number): number;  // al múltiplo inferior
function kgToLb(kg: number): number;  // 1 lb = 0.45359237 kg exacto; redondeado a 2 decimales
function lbToKg(lb: number): number;  // ídem

// Exportación: contrato que implementa cada módulo con datos (ver modules/data.md §3; spec 007 plan §3)
interface ImportFacts {            // cifras de la vista previa; cada campo lo aporta un solo puerto (RN-DAT-13)
  completedWorkouts?: number; doneSets?: number; painEntries?: number;
  dateRange?: { from: LocalDate; to: LocalDate } | null; hasActiveWorkout?: boolean; programStartDate?: LocalDate;
}
interface LocalFacts {
  completedWorkouts?: number; hasActiveWorkout?: boolean;
  firstCompletedDate?: LocalDate | null; lastFinishedAt?: Instant | null;   // solo training (RN-DAT-06, spec 014)
}
interface DataDescription {
  facts: ImportFacts;
  provides: Record<string, readonly ID[]>;   // IDs que ofrece por tipo ('exercise', 'workout')
  requires: Record<string, readonly ID[]>;   // IDs de otros módulos que necesita (RN-DAT-11)
}
interface DataPort<T = unknown> {
  name: string; version: number; order: number; tables: string[];
  exportData(): Promise<T>;                                  // filas tal como están guardadas
  validate(raw: unknown, fromVersion: number): Result<T>;    // migra, esquema Zod y reglas propias
  describe(data: T): DataDescription;                        // pura
  current(): Promise<LocalFacts>;                            // solo lecturas Dexie (corre dentro de la transacción)
  importData(data: T): Promise<void>;                        // vacía sus tablas y escribe (dentro de la transacción)
  seriesRows?(): Promise<SeriesRow[]>;                       // solo training, en el orden de RN-DAT-14 (spec 008 plan §3)
  initialData?(): T;                                         // contenido de una instalación nueva (RN-DAT-07, spec 014)
  missingData?: T;                                           // un archivo sin el módulo se restaura con esto (RN-DAT-02; spec 011)
}
interface SeriesRow {              // una serie hecha de un workout completed, como la muestra el CSV (RN-DAT-14, RN-TRN-31)
  date: LocalDate; week: number | null; session: string; exercise: string;
  metric: 'weight' | 'reps' | 'time'; setNumber: number;
  weightKg: number | null; reps: number | null; rir: number | null;   // negativo = asistencia; segundos si metric = 'time'
  isExtra: boolean; completedAt: Instant | null;                       // null solo en datos rotos tolerados (RN-DAT-12)
}

// Esquemas primitivos para validar entradas externas (kernel/schemas.ts, zod/mini con jitless; spec 007 plan §6.6)
const idSchema;          // UUIDv7 en minúsculas → ID
const localDateSchema;   // 'AAAA-MM-DD' de una fecha real (z.iso.date: 2026-02-30 no; 2024-02-29 sí), sin rango de años → LocalDate
const instantSchema;     // z.iso.datetime({ offset: true }): fecha real, segundos obligatorios, fracción opcional,
                         // 'Z' o '±HH:MM' (systemClock escribe '-06:00'); sin offset, '+0600' o con espacio, no → Instant

// Implementaciones de producción
const systemClock: Clock;  // now(): Instant con el offset local; today(): LocalDate local
function createUuidV7Generator(opts?: {
  now?: () => number;                     // ms desde epoch; por defecto Date.now
  random?: (bytes: Uint8Array) => void;   // por defecto crypto.getRandomValues
}): IdGenerator;                          // RFC 9562, monótono por dispositivo (ADR-0009)

// Pruebas
function fixedClock(now: string): Clock;                 // today() = fecha del propio string, sin depender de la zona de la máquina
function sequentialIds(prefix?: string): IdGenerator;    // 'id-0001', 'id-0002'…: el orden del string coincide con el de creación
```

## 3. `shared/events`

```ts
export interface DomainEvents {}    // cada módulo lo amplía en su events.ts

export interface EventBus {  // propiedades función: no usan `this`, se pueden pasar sueltas
  publish: <K extends keyof DomainEvents>(type: K, payload: DomainEvents[K]) => void;
  subscribe: <K extends keyof DomainEvents>(type: K, handler: (p: DomainEvents[K]) => void | Promise<void>) => () => void;
}
export function createEventBus(opts?: { onError?: (e: unknown, type: string) => void }): EventBus;
```

Reglas:

- Entrega asíncrona (microtarea): `publish` nunca ejecuta un handler de forma síncrona.
- Destinatarios: los suscritos al momento de `publish`, excepto los que se desuscriban antes de la entrega (como `EventTarget`).
- Cada handler corre en su propia microtarea, en orden de suscripción, sin esperar a los demás: un handler `async` lento no retrasa al resto.
- Un handler que falla (lanza o devuelve una promesa rechazada) no afecta a los demás ni al publicador; el error va a `onError(error, type)`. Por omisión, `onError` hace `console.error('[events] <type>', error)`.
- `subscribe` devuelve la función para desuscribirse.

En pruebas, `createEventBus` más `await flushEvents()`, exportado solo desde `@/shared/events/testing` (nunca desde la entrada pública). `flushEvents(): Promise<void>` espera a que terminen todos los handlers pendientes de cualquier bus creado en la prueba, incluidos los eventos que esos handlers publiquen en cascada.

## 4. `shared/ui`

Componentes genéricos, accesibles y con objetivo táctil ≥ 44 px.

| Componente | Propósito |
|---|---|
| `Button` | Variantes `primary`, `secondary`, `ghost`; `aria-label` obligatorio si es solo icono |
| `IconButton` | Botón cuadrado de 44 px |
| `NumberField` | `<input>` con `inputmode`, `label`, pasos y teclado numérico |
| `Dialog`, `ConfirmDialog` | `<dialog>` nativo con foco atrapado (ver abajo) |
| `ChipSelect` | Selección única con chips |
| `Chart` | Envoltorio de uPlot (ADR-0004): solo dibuja puntos, línea y una franja; el canvas es `aria-hidden` y la página da el texto accesible (resumen y lista). Se importa de `@/shared/ui/Chart`, **no** del *barrel* `@/shared/ui`, para que uPlot no entre en el bundle inicial (spec 012 plan §6.3; API abajo) |
| `StatCard` | Valor + etiqueta |
| `Note` | Caja de aviso con icono decorativo y contenido libre (texto y, si hace falta, un botón). `tone: 'warn'` (borde y icono `--warn`, fondo `--warn-tint`, triángulo; avisos de salud) o `'neutral'` (borde `--border`, icono de información; aviso de deload). Reemplaza a `SafetyNote`, que vivía en `health/ui`, cuando "Hoy" la necesitó para el deload (spec 011 plan §6.5). El rol (`role="note"` u otro) lo pone quien la usa |
| `tokens.css` | Variables de spec §7.4: colores `--bg`, `--surface`, `--surface-2`, `--border`, `--text`, `--text-muted`, `--accent`, `--warn`, `--warn-tint` (`--warn` al 12%, fondo de los avisos de salud; `--text` encima da 13.58:1, spec 005), `--backdrop` (fondo de los diálogos modales, spec 002); `--font-heading` (Space Grotesk), `--font-body` (Inter); `--radius-input` (0.75rem), `--radius-button` (1rem), `--radius-card` (1.25rem); `--touch-min` (2.75rem = 44 px). Único archivo con colores literales (stylelint) |
| `fonts.css` | `@font-face` autoalojados, solo subconjunto latino, `font-display: swap` |
| `cx(...classes)` | Une clases de CSS Modules en un `string`, ignorando `undefined`, `null` y `false` (ver abajo) |
| `base.css` | Estilos globales: tema oscuro, `rem`, foco visible con `--accent`, movimiento reducido, y la clase global `.visually-hidden` (texto solo para lectores de pantalla; spec 001, T16) |

```ts
function cx(...classes: (string | false | null | undefined)[]): string;
// cx('a', undefined, false && 'b', 'c') → 'a c'; cx() → ''
```

Vite tipa cada CSS Module como un índice de strings, así que con `noUncheckedIndexedAccess` cada clase es `string | undefined`, y con `exactOptionalPropertyTypes` no encaja en props que exigen `string` (por ejemplo `NavLink`). `cx` siempre devuelve `string` y sirve también para clases condicionales. No detecta erratas en nombres de clase; eso lo cubren las pruebas de componente y E2E (decisión del 17-nov-2026, T15).

Los componentes se importan desde `@/shared/ui` (su `index.ts`); las hojas globales `.css` se importan una sola vez desde `app/main.tsx`.

### `Dialog` (spec 004 plan §6.1)

```ts
function Dialog(props: {
  open: boolean;                      // controlado: true → showModal(), false → close()
  onClose: () => void;                // Escape (evento cancel) y, si dismissOnBackdrop, tocar el fondo
  placement: 'bottom' | 'top';        // hoja inferior con zona segura, o panel bajo el encabezado
  dismissOnBackdrop?: boolean;        // false por defecto
  labelledBy: string;                 // id del título visible
  describedBy?: string;
  initialFocus?: RefObject<HTMLElement | null>; // si falta, el primer control
  className?: string;
  children: ReactNode;
}): JSX.Element;
```

- `<dialog>` nativo con `showModal()`: el resto de la página queda inerte. Escape no cierra solo: llama a `onClose` y decide quien lo usa.
- **Foco al abrir:** a `initialFocus` si llega; si no, al primer `button`, `a[href]`, `input` o `[tabindex]` sin `disabled`, en el orden del documento; si no hay ninguno, al propio `<dialog>` (`tabIndex={-1}`). No se deja al navegador, porque Safari y Chromium no enfocan lo mismo (spec 004, antes de T1).
- **Foco al cerrar** (también al desmontarse abierto): vuelve al elemento que lo tenía al abrir (explícito: WebKit no siempre lo hace), solo si sigue en el documento (`isConnected`). Si ya no está (por ejemplo, la pantalla del menú se montó de nuevo al navegar), no se toca: lo toma la pantalla nueva.
- **Tocar el fondo:** el `<dialog>` no tiene relleno y su contenido llena la caja, así que un toque en `::backdrop` llega con `target` = el propio `<dialog>`. Cuenta como toque en el fondo solo si `pointerdown` y `click` caen los dos en el `<dialog>`: un arrastre que empieza dentro (desplazar la lista) y se suelta fuera no cierra. Solo llama a `onClose` con `dismissOnBackdrop`.
- **Posición:** atributo `data-placement="bottom" | "top"`, que usan el CSS y las pruebas. `bottom`: a todo el ancho, anclado abajo con `env(safe-area-inset-bottom)` (como `ConfirmDialog`). `top`: bajo el encabezado, con los márgenes de la página, `max-height` y desplazamiento propio.
- Lo usan `ConfirmDialog`, el menú de `SessionHeader` (`training/ui`) y el aviso de salida de la sesión (`app`).

### `ConfirmDialog` (spec 002, T17)

```ts
function ConfirmDialog(props: {
  open: boolean;                 // controlado: true → showModal(), false → close()
  title: string;                 // h2, nombre accesible (aria-labelledby)
  message: string;               // descripción (aria-describedby)
  confirmLabel: string;
  cancelLabel?: string;          // 'Cancelar' por defecto
  destructive?: boolean;         // confirmar con --warn y texto --bg (10.61:1)
  dismissOnBackdrop?: boolean;   // false por defecto; true: tocar el fondo llama a onCancel (spec 004)
  onConfirm: () => void;
  onCancel: () => void;
}): JSX.Element;
```

- `<dialog>` nativo con `showModal()`: el resto de la página queda inerte.
- El foco inicial va a "Cancelar", nunca a la acción: un Enter o un toque accidental no confirma (P-2).
- Está hecho con `Dialog` (`placement="bottom"`, foco inicial en "Cancelar").
- Escape (evento `cancel`) llama a `onCancel`. Tocar fuera del diálogo no lo cierra, salvo con `dismissOnBackdrop`, que solo usa la sesión activa (spec 004 AC-16); "Hoy" no lo activa.
- Al cerrarse, el foco vuelve al elemento que lo tenía al abrir (explícito: WebKit no siempre lo hace).
- Botones ≥ 44 px; confirmar es `--accent` con texto `--bg` (14.10:1), o `--warn` en `destructive`.
- Anclado abajo, a todo el ancho, con margen `env(safe-area-inset-bottom)`: la "confirmación inferior" del diseño de "Hoy" (spec 003 plan §6.12). Sin opción de posición mientras ningún uso pida otra (P-7).
- jsdom no implementa `showModal` ni `close`: `tests/setup/unit.ts` añade un relleno mínimo solo para pruebas; el comportamiento real lo cubre el E2E en Chromium y WebKit.

### `Chart` (spec 012, plan §6.3)

```ts
type ChartTone = 'accent' | 'muted' | 'warn';
interface ChartPoint { x: number; y: number | null; tone: ChartTone; hollow?: boolean }  // y null: hueco, la línea se corta
interface ChartProps {
  points: readonly ChartPoint[];             // x ascendente
  line: ChartTone;                           // color de la línea
  yRange: readonly [min: number, max: number];
  band?: { from: number; to: number };       // franja --warn-tint con borde punteado --warn en `from`
  height: number;                            // px; el ancho es el del contenedor (ResizeObserver)
}
interface ChartColors { accent: string; muted: string; warn: string; warnTint: string; border: string; surface: string }  // de las variables CSS
function Chart(props: ChartProps): JSX.Element;
function chartOptions(props: ChartProps, colors: ChartColors, width: number): uPlot.Options;   // pura, probada aparte
function chartData(points: readonly ChartPoint[]): uPlot.AlignedData;                       // pura: [x, y], con null en los huecos
```

- Sin ejes de uPlot: etiquetas, ejes y resúmenes son HTML de quien lo usa. Tres líneas guía horizontales en `--border` (abajo, en medio y arriba de `yRange`), como el tablero.
- Cambiar las props vuelve a crear la instancia de uPlot (los *hooks* leen las props); cambiar solo el ancho del contenedor la redimensiona.
- Los puntos (llenos o huecos, con el color de `tone`) los dibuja un *hook* `draw`; la franja, un *hook* `drawClear`, debajo de la línea. Un margen interno evita que los puntos de los extremos se corten.
- Los colores se leen de las variables CSS (`--accent`, `--text-muted`, `--warn`, `--warn-tint`, `--border`, `--surface`) al montar, con `getComputedStyle`.
- `uplot` y `uPlot.min.css` solo se importan en `src/shared/ui/Chart/`, y `Chart` solo se importa desde `src/app/pages/progress/`, que se carga con `React.lazy`: dos reglas de dependency-cruiser (`uplot-only-in-chart`, `chart-only-in-lazy-pages`).

## 5. Dónde vive cada componente de la spec §7.5

| Componente | Ubicación | Motivo |
|---|---|---|
| `TabBar` | `app/` | Navegación de la app |
| `WeekStrip` | `plan/ui` | Muestra el calendario del plan |
| `ExerciseRow` | `app/pages` (composición) | Combina ejercicio (`plan`) y sugerencia (`progression`) |
| `SuggestionBanner` | `progression/ui` | |
| `SetRow`, `SetTable`, `RestTimer` | `training/ui` | |
| `PainSelector`, `RedFlagsChecklist` | `health/ui` | |
| `StatCard`, `Chart`, `ChipSelect`, `Note`, `Dialog`, `ConfirmDialog` | `shared/ui` | Genéricos |
