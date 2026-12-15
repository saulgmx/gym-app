# Plan técnico: Progreso

**Spec:** `specs/012-progreso/spec.md` · **Estado:** Aprobado (14-dic-2026) · **Fecha:** 14-dic-2026

Escrito por pasos, cada uno aprobado por el dueño del producto antes del siguiente, como los planes de la 010 y la 011: (1) dominio, (2) API y lecturas, (3) `Chart`, carga aparte y presupuesto, (4) UI, (5) pruebas, riesgos y checklist.

## 1. Resumen de la solución

`progression` calcula la mejor serie por semana del programa al leerla, con la misma comparación que ya usa para el estancamiento (RN-PRG-21), y `plan` dice qué semanas son ligeras. `health` da las últimas entradas de dolor. La página vive en `app/pages/progress/` y se carga aparte con `React.lazy`, junto con uPlot, que solo entra por `shared/ui/Chart` (ADR-0004). Sin tablas ni cambios de esquema.

## 2. Módulos afectados

| Módulo | Cambio | ¿Cambia el contrato? |
|---|---|---|
| `progression` | `domain/best-set.ts` (la comparación sale de `deload.ts`), `weeklyBest` (RN-PRG-25), `defaultExerciseId` (RN-PRG-26), `getProgress` y `useProgress`; `createProgression` recibe `training.listWorkouts` y `plan.getBlocks` | Sí: §3, §4, §6 |
| `plan` | `lightWeeks(blocks)` pura (RN-PLN-31) | Sí: §4, §6 |
| `health` | `recentPain` pura (RN-HLT-22), `getRecentPain` y `useRecentPain` | Sí: §3, §4, §6 |
| `training` | `ExerciseSession` gana `programWeek` (RN-TRN-08) | Sí: §3, RN-TRN-08 |
| `shared` | `ui/Chart` (uPlot), fuera del *barrel* de `shared/ui` | Sí: §4 |
| `app` | Página "Progreso" en `pages/progress/`, ruta con `React.lazy`, textos, `usePainSessions` | `architecture.md` §5.3 |

## 3. Cambios de contrato

Se escriben antes del código, en el PR de este plan, con su entrada "Plan de la spec 012 (14-dic-2026)" en Decisiones:

- **`progression.md`:** §3 (`BestSet`, `ProgressSession`, `WeeklyBest`, `ExerciseProgress`, `Progress`, `weeklyBest`, `defaultExerciseId`); §4 (`getProgress`, `useProgress`, dependencias nuevas de `createProgression`); §6 (RN-PRG-25 y 26, con los casos de §7); §1 (la responsabilidad incluye la mejor serie por semana).
- **`plan.md`:** RN-PLN-31 y `lightWeeks` en §4.
- **`health.md`:** RN-HLT-22, `getRecentPain` y `useRecentPain`; el comentario "series (RF-33) … cuando una pantalla los use" de `PainSummary` se borra: la serie es `getRecentPain`, aparte del resumen.
- **`training.md`:** `ExerciseSession.programWeek` y RN-TRN-08.
- **`shared.md`:** `Chart` en §4 (API de §6.3, sin la "tabla alternativa" que decía: la da la página), importado de `@/shared/ui/Chart`; quitar `ChipSelect` como selector de RF-31 (es la hoja).
- **`health.md`:** quitar `PainHistoryChart` de los componentes futuros: la gráfica de dolor la arma la página con `Chart`.
- **`architecture.md` §7 y `.dependency-cruiser.cjs`:** las dos reglas nuevas de §6.3; QS-10 con las dos entradas de `size-limit`.
- **`architecture.md`:** §5.3 (la página cargada aparte) y el flujo de §5 de este plan.

## 4. Datos

Sin tablas, índices ni versión de Dexie nuevos; sin cambios en el respaldo ni en el CSV (spec P-2). Las lecturas son de tablas que ya existen.

## 5. Flujo

```mermaid
sequenceDiagram
  participant P as app: ProgressPage
  participant Pr as progression
  participant Pl as plan
  participant Tr as training
  participant He as health

  P->>Pr: useProgress(today)
  Pr->>Pl: getPosition(today) → startDate; getBlocks(); listExercises()
  Pr->>Pr: settings → manualDeloadFrom
  Pr->>Tr: listWorkouts(startDate … today) → la sesión más reciente
  Pr->>Tr: getExerciseHistory(id) por ejercicio del catálogo, en paralelo
  Pr->>Pl: lightWeeks(blocks)
  Pr-->>P: Progress { exercises, defaultExerciseId }
  P->>He: useRecentPain(12)
  P->>Tr: getWorkout(id) por entrada (nombre de la sesión)
```

Todo se lee con `useLiveQuery`: cerrar una sesión, registrar dolor, activar un deload o restaurar un respaldo en otra pestaña actualiza la pantalla (AC-34).

## 6. Decisiones

### 6.1 Dominio (paso 1, aprobado 14-dic-2026)

Tres funciones puras nuevas, una por módulo dueño de su dato, más los textos de la página en `app`. Ninguna conoce las otras (P-4).

**`progression`: mejor serie (RN-PRG-21 y 25).** `bestOf` y `beats` salen de `deload.ts` a `domain/best-set.ts`, sin cambiar su comportamiento: las pruebas de `isStalled` siguen en verde sin tocarlas. `weeklyBest` las usa:

```ts
// domain/best-set.ts
type BestSet = { weightKg: number | null; reps: number };   // weightKg null en reps y time; reps = reps o segundos
function bestOf(metric: ExerciseMetric, sets: readonly { weightKg: number | null; reps: number | null }[]): BestSet | null;
function beats(a: BestSet, b: BestSet): boolean;              // estrictamente mejor: más peso y, con el mismo, más reps

// domain/weekly-best.ts
interface ProgressSession {                // una sesión cerrada del ejercicio
  workoutId: ID;
  date: LocalDate;                         // Workout.date
  programWeek: number | null;              // Workout.programWeek
  sets: readonly { weightKg: number | null; reps: number | null }[];   // hechas, también extras
}
interface WeeklyBest extends BestSet {
  week: number;
  workoutId: ID;                           // el de la mejor serie; si empatan, la sesión más reciente
  date: LocalDate;
  light: boolean;
}
function weeklyBest(input: {               // RN-PRG-25
  metric: ExerciseMetric;
  sessions: readonly ProgressSession[];    // en cualquier orden
  startDate: LocalDate;                    // del programa actual
  lightWeeks: readonly number[];           // plan.lightWeeks(blocks)
  manualDeloadFrom: LocalDate | null;
}): WeeklyBest[];                          // por week ascendente; [] sin sesiones del programa
```

- La semana ligera por deload manual se calcula aquí, porque `manualDeloadFrom` es de `progression`: la semana `w` va del `startDate + 7 × (w − 1)` al `+ 6`, y es ligera si se cruza con `manualWindow(manualDeloadFrom)`.
- "Si empatan, la más reciente": por `date`, y con la misma fecha, la que viene después en la entrada (el historial llega ordenado; el paso 2 lo fija).
- Las cifras de arriba (última, mejor marca, "Desde sem. N") no son reglas: las deriva `app` de esta salida (abajo).

**`plan`: semanas ligeras (RN-PLN-31, nueva).** Pura, junto a `blockOfWeek` en `domain/schedule.ts`:

```ts
function lightWeeks(blocks: readonly Block[]): number[];   // weekFactors[w] < 1, o todas las de un bloque isDeload; ascendente, sin repetidos
```

`plan` es el que sabe qué significan `weekFactors` e `isDeload` (RN-PLN-04); así `progression` no lo repite.

**`health`: dolor por sesión (RN-HLT-22).** Pura, en `domain/pain.ts`:

```ts
function recentPain(entries: readonly PainEntry[], limit: number): PainEntry[];   // por recordedAt descendente (compareInstants), empate por id descendente
```

**`app`: textos** (`app/pages/progress/format.ts`, puras; se prueban como criterios de aceptación de la spec, AC-12 a 30):

```ts
formatBest(best: BestSet, exercise: { metric; equipment }, opts?: { withReps?: boolean }): string;  // §6.2 de la spec
formatDelta(from: BestSet, to: BestSet, exercise): string;          // "+10 kg", "−15 kg asist.", "Sin cambio"
progressFigures(weeks: WeeklyBest[]): { last; best; since: { week; delta } | null; summary: string | null };
painSummary(entries: PainEntry[]): string;                           // "Última sesión: 2 de 10. …"
```

El ejercicio por defecto (AC-7) pasa a `progression` en el paso 2 (`defaultExerciseId`), porque necesita las mismas lecturas que `weeklyBest`.

**Corrección a la spec (aprobada).** `Puente de glúteo` también es `equipment: 'bodyweight'` con `metric: 'weight'` y admite asistencia (RN-TRN-04), así que "Sin asistencia × 12" no tenía sentido. Con 0 kg en un ejercicio `bodyweight` el texto es "Peso corporal × 12", también en el eje. La spec (§6.2, AC-14, decisión 11) y el diseño se corrigieron en este PR.

### 6.2 API y lecturas (paso 2, aprobado 14-dic-2026)

**`training`: `ExerciseSession.programWeek`.** `getExerciseHistory` ya lee el workout de cada sesión; solo copia su `programWeek` (RN-TRN-08). Sin índice nuevo. Alternativa descartada: una consulta nueva en `training` para la pantalla, que repetiría `getExerciseHistory`.

**`progression`: `getProgress(today)`**, una lectura para toda la pestaña "Ejercicio":

```ts
interface ExerciseProgress { exercise: Exercise; weeks: WeeklyBest[] }   // weeks nunca vacío
interface Progress {
  exercises: ExerciseProgress[];        // solo los que tienen semanas; orden del catálogo (por id, como listExercises)
  defaultExerciseId: ID | null;         // RN-PRG-26; null solo si exercises está vacío
}
getProgress(today: LocalDate): Promise<Progress>;
useProgress(progression: ProgressionApi, today: LocalDate): Progress | undefined;
```

- **Lecturas:** `plan.getPosition(today).startDate`, `plan.getBlocks()`, `plan.listExercises()` y la fila de `progressionSettings`, juntas; luego `training.getExerciseHistory(id)` de cada ejercicio del catálogo, en paralelo y sin `limit`, y `training.listWorkouts({ from: startDate, to: today })[0]` para la sesión más reciente. Con 36 ejercicios son 36 consultas por índice (`sets.exerciseId`); con un año de datos, unas 4 000 series. El paso 5 lo mide en el iPhone.
- **Por qué todo el catálogo y no solo el elegido:** la hoja necesita saber qué ejercicios tienen series (AC-8), y eso ya es leer el historial de todos. Calcular `weeklyBest` de todos sale casi gratis y cambiar de ejercicio no vuelve a leer.
- **`defaultExerciseId`** (RN-PRG-26, pura, `domain/weekly-best.ts`): recibe los `items` de la sesión más reciente del programa, el conjunto de ejercicios con series hechas en ella (los que tienen una `ExerciseSession` con su `workoutId`; no sale de `WeeklyBest`, que solo guarda la sesión de la mejor serie) y los IDs de `exercises`; devuelve el primer ítem por `order` que sea `isPrimary` y tenga series hechas en ella, si no el primero con series hechas, y si no (un ejercicio que ya no está en el catálogo) el primero de `exercises`.
- **Ejercicios fuera del catálogo** (spec §7): el historial solo se pide de los que devuelve `listExercises`, así que no aparecen.
- **`useProgress` lanza sus errores en el render** (AC-36), como los hooks de `training` y no como los de la 010 y la 011: aquí no hay nada que mostrar sin el dato, mientras que una sugerencia que falla no debe impedir entrenar. `undefined` mientras carga o con el resultado de otra fecha.
- **`createProgression`** pide además `training.listWorkouts` y `plan.getBlocks` (`Pick` del contrato §4).

**`health`: `getRecentPain(limit)`** lee todas las entradas y aplica `recentPain`: no hay índice por `recordedAt` porque un `Instant` no se ordena como texto (ADR-0009), igual que `getPainSummary` (RN-HLT-14). `useRecentPain(health, limit)` lanza sus errores, como `useProgress`; clave `limit`.

**`app`: `usePainSessions(health, training)`** (`app/pages/progress/hooks.ts`): `useRecentPain(12)` y, con `useLiveQuery`, `training.getWorkout(id)` de cada entrada en paralelo, para el nombre de la sesión. Un workout que no existe da la fila con el nombre "Sesión" (spec §7). Vive en `app` porque junta dos módulos.

**Estados de la página** (spec §6.4), sin campos nuevos: sin `exercises` y sin entradas de dolor → vacío de AC-1; sin `exercises` pero con dolor → "Aún no hay series en este programa…" en "Ejercicio"; un respaldo con sesiones cerradas y sin dolor ni series del programa también cae en AC-1 (no lo produce la app).

**Encabezado:** `plan.useTodayPlan(today).position` y el formateador que ya usa "Hoy".

### 6.3 `Chart`, carga aparte y presupuesto (paso 3, aprobado 14-dic-2026)

**Dependencia:** `uplot` 1.6.32, versión exacta como las demás; MIT, sin dependencias ni scripts de instalación (`npm ci --strict-allow-scripts` no cambia). ADR-0004 ya la eligió: no hace falta ADR nuevo.

**`shared/ui/Chart`**: solo dibuja; ejes, etiquetas y textos son HTML de la página.

```ts
type ChartTone = 'accent' | 'muted' | 'warn';
interface ChartPoint { x: number; y: number | null; tone: ChartTone; hollow?: boolean }  // y null: hueco, la línea se corta
interface ChartProps {
  points: readonly ChartPoint[];             // x ascendente
  line: ChartTone;                           // color de la línea
  yRange: readonly [min: number, max: number];
  band?: { from: number; to: number };       // franja --warn-tint con borde punteado --warn en `from` (dolor: 4 a 10)
  height: number;                            // px; el ancho es el del contenedor (ResizeObserver)
}
function Chart(props: ChartProps): JSX.Element;   // <div> con el <canvas aria-hidden>
```

- **Sin ejes de uPlot** (`axes` ocultos): las etiquetas del tablero ("Peso corporal", "Sem. 1", "4 o más") y el resumen van en HTML, con las fuentes y el contraste del resto de la app, y se prueban con Testing Library. La gráfica no lleva texto que un lector de pantalla necesite (AC-33).
- **Puntos:** uPlot no pinta un punto distinto por valor, así que los dibuja un *hook* `draw` del `Chart`: lleno con el color de `tone`, o hueco (anillo de 2 px y relleno `--surface`). La franja, en el *hook* `drawClear`, debajo de la línea.
- **Colores:** `getComputedStyle(document.documentElement)` lee `--accent`, `--text-muted`, `--warn`, `--warn-tint`, `--border` y `--surface` al montar (ADR-0004). La app no cambia de tema en vivo.
- **Puro y probable:** `chartOptions(props, colors, width)` arma las opciones de uPlot sin tocar el DOM; se prueba con Vitest. El componente solo crea y destruye la instancia (`useEffect`) y la redimensiona. jsdom no tiene canvas: las pruebas de la página sustituyen `Chart` con `vi.mock`, y el dibujo real se ve en el E2E (paso 5).
- **`uPlot.min.css`** se importa dentro de `Chart`, así que viaja en su trozo.

**Carga aparte** (ADR-0004, AC-31):

- La ruta `progreso` usa `React.lazy(() => import('./pages/progress/ProgressPage'))` dentro de `<Suspense>`, con el encabezado "Progreso" como `fallback` (spec §6.1, "Cargando").
- **`Chart` no se exporta desde `@/shared/ui`**: se importa de `@/shared/ui/Chart`. Si estuviera en el *barrel*, cualquier página que importe `ConfirmDialog` podría arrastrar uPlot al bundle inicial (uPlot tiene efectos al cargarse y su CSS no se elimina por *tree-shaking*).
- **Dos reglas nuevas de dependency-cruiser:** `uplot-only-in-chart` (solo `src/shared/ui/Chart/` importa `uplot`) y `chart-only-in-lazy-pages` (solo `src/app/pages/progress/` importa `src/shared/ui/Chart`). La 013 ampliará la segunda si su gráfica vive en otra página cargada aparte.
- Si falla la descarga del trozo (sin conexión y sin precache, o un despliegue que borró el trozo viejo), el `import()` rechaza y lo atrapa el *error boundary* de la ruta (`ErrorFallback`), como cualquier error de lectura.

**Sin conexión (AC-35):** `workbox.globPatterns` ya precachea `**/*.js` y `**/*.css`, así que el trozo de "Progreso" entra en el precache sin cambiar `vite.config.ts`. Lo verifica un E2E: sin red, abrir "Progreso" por primera vez y ver la gráfica (paso 5).

**Presupuesto (`.size-limit.json`):** hoy mide `dist/assets/*.js`, **todos** los trozos, así que el trozo aparte contaría como inicial. Pasa a dos entradas:

```json
[
  { "name": "Initial JS (QS-10, spec 012 AC-31)", "path": ["dist/assets/index-*.js", "dist/assets/workbox-window*.js"], "gzip": true, "limit": "200 kB" },
  { "name": "Progreso, cargado aparte (spec 012)", "path": ["dist/assets/*.js", "!dist/assets/index-*.js", "!dist/assets/workbox-window*.js"], "gzip": true, "limit": "40 kB" }
]
```

- Hoy `dist/assets` tiene solo `index-*.js` y `workbox-window*.js`, así que la primera entrada mide lo mismo que antes (186.1 kB).
- **Si uPlot se colara en el bundle inicial**, la primera entrada sube unos 20 kB y falla. **Si Vite partiera el bundle inicial** en un trozo con otro nombre, ese trozo caería en la segunda entrada, que fallaría o se vería en el reporte: las dos juntas siempre miden todo el JS.
- 40 kB: uPlot ronda los 22 kB gzip y la página unos pocos; la tarea del presupuesto (paso 5) fija el límite con lo medido y un margen.

### 6.4 UI (paso 4, aprobado 14-dic-2026)

Todo en `app/pages/progress/`, con un CSS Module por componente y solo tokens (ADR-0005). Los textos fijos en `texts.ts` y los calculados en `format.ts` (paso 1), como "Historial".

| Archivo | Qué hace |
|---|---|
| `ProgressPage.tsx` | `export default` para `React.lazy`. `<title>Progreso · Gym</title>`, `h1` visible, subtítulo, y elige entre el vacío (AC-1) y las pestañas. Guarda el ejercicio elegido, para que cambiar de pestaña no lo pierda (AC-4) |
| `ProgressFallback.tsx` | El `fallback` de `Suspense`: solo el `h1`. Va en el bundle inicial (es diminuto) |
| `ProgressTabs.tsx` | `tablist` y los dos `tabpanel`; la pestaña sale de `useSearchParams` |
| `ExercisePanel.tsx` | Selector, cifras, gráfica, resumen y "Por semana" |
| `ExercisePicker.tsx` | La hoja, sobre `Dialog` |
| `PainPanel.tsx` | Gráfica, resumen y "Por sesión" |
| `ProgressChart.tsx` | `Chart` con las etiquetas HTML alrededor (eje y arriba y abajo, eje x primera y última, leyenda) y la caja del "un solo dato" (AC-20, AC-28) |
| `ProgressEmpty.tsx` | Vacío de AC-1 |
| `WeekList.tsx`, `PainSessionList.tsx` | Las listas "Por semana" y "Por sesión": hojas que reciben los textos ya formateados (`tasks.md`, T21 y T22) |
| `hooks.ts`, `format.ts`, `texts.ts` | Paso 2 y paso 1 |

**Pestañas** (spec §6.1):

- `role="tablist"` con `aria-label="Qué ver"`; cada pestaña `role="tab"`, `aria-selected`, `aria-controls` y `id`; cada panel `role="tabpanel"` con `aria-labelledby`. Solo se monta el panel elegido.
- Teclado (patrón de pestañas de WAI-ARIA, activación automática): la elegida tiene `tabIndex={0}` y la otra `-1`; flechas izquierda y derecha, Inicio y Fin cambian de pestaña y mueven el foco.
- URL: `?vista=dolor` o nada; cambiar usa `setSearchParams(…, { replace: true })` (AC-4). Cualquier otro valor es "Ejercicio" (AC-6) y la URL no se corrige: no hace falta.
- Volver desde el detalle de una sesión restaura la URL con `?vista=dolor` (AC-5): la lista enlaza con `<Link>` normal y el navegador guarda la URL entera.

**Hoja del selector** (`Dialog` con `placement="bottom"` y `dismissOnBackdrop`, como el aviso de salida de la sesión):

- `Dialog` ya atrapa el foco, cierra con Escape (a través de `onClose`) y devuelve el foco al selector al cerrarse (AC-9, AC-10).
- Cada ejercicio es un `<button aria-pressed>` de 48 px; los grupos son `<h3>` "Principales" y "Otros" con su lista. Un grupo vacío no se pinta (AC-8).
- El foco inicial va al ejercicio elegido (`initialFocus`), para que con teclado no haya que recorrer la lista.

**Ejercicio elegido:** `useState<ID | null>(null)`; el que se muestra es el elegido si sigue en `progress.exercises` y si no `defaultExerciseId` (spec §7: un ejercicio que se queda sin series vuelve al de por defecto).

**Ejes de la gráfica de ejercicio** (`format.ts`, `exerciseAxis(weeks, exercise)`): `yRange` = [menor, mayor] de los valores de las semanas, y las etiquetas son esos dos valores con `formatBest` sin reps. En un ejercicio `bodyweight` con algún valor negativo, el máximo es `max(mayor, 0)` y la etiqueta de arriba, con 0, "Peso corporal" (decisión 11). Con todos los valores iguales, `yRange` = [v − 1, v + 1] y una sola etiqueta. `Chart` deja un margen interno para que los puntos de los extremos no se corten. Dolor: `yRange` [0, 10], etiquetas "10" y "0", franja `{ from: 4, to: 10 }`.

**Estilos:** pestañas en `--surface` con la elegida en `--accent` y texto `--bg`; tarjetas `--surface` con `--radius-card`; chips de dolor con `--warn` (≥ 4) o `--text-muted` (≤ 3) y texto `--bg` (unos 8:1 y 11:1); la última semana de la lista en `--accent`. Los nombres largos con `overflow-wrap: anywhere` (AC-32). Ningún color literal (stylelint).

**Corrección a la spec (aprobada).** El subtítulo es el texto de "Hoy", "Semana 10 de 15", sin el bloque, y no hay subtítulo fuera del programa: "Hoy" nunca mostró "Bloque 3 · …" y `Block.name` ya lleva su propio texto ("Bloque 3 · PPL + Upper/Lower"). Spec §6.1 y decisión 12, y el diseño, corregidos en este PR.

### 6.5 Pruebas, riesgos y checklist (paso 5, aprobado 14-dic-2026)

Lo que decide este paso está en §8, §9 y §10.

## 7. Casos de borde por regla

Se cierran en cada paso. Los del paso 1:

| Regla | Caso | Resultado esperado |
|---|---|---|
| RN-PRG-25 | (a) sin sesiones, o todas fuera del programa | `[]` |
| RN-PRG-25 | (b) `date < startDate` o `programWeek: null` | La sesión se ignora (spec AC-19) |
| RN-PRG-25 | (c) sesión sin series | Se ignora; una semana sin series no sale (AC-18) |
| RN-PRG-25 | (d) dos sesiones en la misma semana | Una fila con la mejor; `workoutId` y `date` de su sesión (AC-13) |
| RN-PRG-25 | (e) empate exacto entre sesiones de la misma semana | La de `date` más reciente; con la misma fecha, la última de la entrada |
| RN-PRG-25 | (f) `reps` y `time` | `weightKg: null`; gana el mayor `reps` aunque una serie traiga peso (dato roto) |
| RN-PRG-25 | (g) `null` en `weightKg` o `reps` de una serie hecha | Cuenta como 0, como RN-PRG-21 |
| RN-PRG-25 | (h) asistencia y lastre | Comparación con signo: −5 > −10, 0 > −5, 2.5 > 0 (AC-14) |
| RN-PRG-25 | (i) semana en `lightWeeks` | `light: true` (AC-17) |
| RN-PRG-25 | (j) deload manual del miércoles de la semana 7 | Semanas 7 y 8 ligeras; la 6 y la 9 no (por esto, AC-17) |
| RN-PRG-25 | (k) `manualDeloadFrom` antes de `startDate` o en el futuro | Marca solo las semanas que cruza; ninguna si no cruza |
| RN-PRG-25 | (l) pureza | No modifica la entrada |
| RN-PLN-31 | (m) seed real | `[1, 5, 9, 15]` |
| RN-PLN-31 | (n) `weekFactors` = 1 o sin entrada | No es ligera |
| RN-PLN-31 | (o) bloques desordenados o vacíos | Resultado ascendente; `[]` sin bloques |
| RN-HLT-22 | (p) más entradas que `limit` | Las `limit` más recientes por `recordedAt` |
| RN-HLT-22 | (q) `recordedAt` con offsets distintos | Ordena por instante (`compareInstants`, ADR-0009), no por texto |
| RN-HLT-22 | (r) mismo `recordedAt` | Por `id` descendente (UUIDv7: la creada después primero) |
| RN-HLT-22 | (s) `limit` ≤ 0 o sin entradas | `[]` |
| RN-TRN-08 | (t) `programWeek` en `ExerciseSession` | El del workout, también `null` |
| RN-PRG-26 | (u) la sesión más reciente tiene un `isPrimary` en el ítem 3 y otros con series en el 1 y el 2 | El del ítem 3 (AC-7) |
| RN-PRG-26 | (v) ningún `isPrimary` con series hechas en ella | El primer ítem por `order` con series hechas |
| RN-PRG-26 | (w) un `isPrimary` en ella sin series hechas (sesión parcial) | Se salta |
| RN-PRG-26 | (x) ninguno de sus ejercicios está en `exercises` | El primero de `exercises` |
| RN-PRG-26 | (y) `exercises` vacío | `null` |
| RN-PRG-26 | (z) dos sesiones con la misma fecha | La de `startedAt` más reciente (orden de RN-TRN-26) |
| RN-PRG-25 | (aa) `getProgress` con una lectura que rechaza | Rechaza con ese error, sin resultado a medias; `useProgress` lo lanza en el render (AC-36) |

## 8. Estrategia de pruebas

Pruebas primero (P-5): en `progression` y `health` sin excepciones; en `plan`, `training`, `shared` y `app`, las excepciones se declaran en `tasks.md`. Stryker (`npm run mutate`) ya cubre `progression/domain/**`, así que incluye `best-set.ts` y `weekly-best.ts`. La extracción de `best-set.ts` es un refactor: `deload.test.ts` en verde antes y después, sin tocarlo.

| Criterio o regla | Tipo de prueba | Archivo |
|---|---|---|
| RN-PRG-25, casos (a) a (l); AC-12 a AC-19, AC-24 | Unitaria (dominio) | `modules/progression/__tests__/weekly-best.test.ts` |
| RN-PRG-26, casos (u) a (z); AC-7 | Unitaria (dominio) | `modules/progression/__tests__/weekly-best.test.ts` |
| `getProgress`: lecturas, orden del catálogo, fuera del catálogo, caso (aa) | Integración (servicio con Dexie en memoria) | `modules/progression/__tests__/progression.test.ts` |
| `useProgress` (carga, lanza, se actualiza al cerrar una sesión: AC-34) | Hook | `modules/progression/__tests__/progress-hook.test.tsx` |
| RN-PLN-31, casos (m) a (o) | Unitaria (dominio) | `modules/plan/__tests__/schedule.test.ts` |
| RN-HLT-22, casos (p) a (s); `getRecentPain`, `useRecentPain` | Unitaria, servicio y hook | `modules/health/__tests__/pain.test.ts`, `health-service.test.ts`, `hooks.test.tsx` |
| RN-TRN-08 con `programWeek`, caso (t) | Unitaria e integración | `modules/training/__tests__/history.test.ts`, `training-service.test.ts` |
| `chartOptions` (tonos, puntos huecos, huecos con `null`, franja, `yRange`) | Unitaria | `shared/ui/__tests__/chart-options.test.ts` |
| `Chart` (crea y destruye uPlot, canvas `aria-hidden`, redimensiona) | Componente, con uPlot sustituido | `shared/ui/__tests__/chart.test.tsx` |
| Textos de §6.2 y §6.3 de la spec; `exerciseAxis`; AC-14, AC-15, AC-20 a AC-23, AC-27 | Unitaria | `app/__tests__/progress-format.test.ts` |
| `usePainSessions` (nombre, workout que no existe) | Hook | `app/__tests__/progress-hooks.test.tsx` |
| `ProgressEmpty`, `WeekList`, `PainSessionList` (textos, enlaces, nombres accesibles) | Componente | `app/__tests__/progress-lists.test.tsx` |
| AC-1 a AC-11, AC-20, AC-25, AC-26, AC-28 a AC-30, AC-33, AC-36; estados de §6.4 de la spec | Componente (Testing Library, `Chart` con `vi.mock`) | `app/__tests__/progress-page.test.tsx` |
| Ruta cargada aparte y su `fallback` | Componente | `app/__tests__/router.test.tsx` |
| AC-31 (uPlot fuera del inicial) | `npm run size` en CI con las dos entradas, y la regla `chart-only-in-lazy-pages` | `.size-limit.json`, `.dependency-cruiser.cjs` |
| Flujo: elegir ejercicio, ver gráfica dibujada, cambiar a dolor, abrir una sesión y volver; axe en las dos pestañas, la hoja y el vacío (AC-32); 320 px | E2E (Chromium y WebKit), con `putRows` para sembrar semanas | `tests/e2e/progress.spec.ts`, `a11y.spec.ts` |
| AC-35 (sin conexión, primera vez) | E2E | `tests/e2e/pwa.spec.ts` |
| AC-32 y AC-33 en el iPhone con VoiceOver; tiempo de `getProgress` con datos reales | Verificación manual | `tasks.md` |

## 9. Riesgos

- **Coste de `getProgress`:** 36 historiales en paralelo, cada uno con sus workouts, al abrir la pantalla y cada vez que cambia una tabla que lee (`useLiveQuery`). Con un año de datos son unas 4 000 series. Se mide en el iPhone con un respaldo sembrado (verificación manual). Si pesa: una lectura de `training` con todas las sesiones cerradas desde `startDate` (`findCompletedBetween` ya existe en el repositorio), sin cambiar la API de `progression`.
- **Despliegue con trozos viejos:** con el service worker en `prompt`, una pestaña vieja pide el trozo de "Progreso" de su versión, que sigue en su precache; si el precache se borró (otro navegador, almacenamiento lleno), el `import()` falla y sale `ErrorFallback`, que ya ofrece recargar. Se acepta.
- **Puntos dibujados a mano:** el *hook* `draw` de uPlot depende de su API interna de escalas (`valToPos`). Versión fijada; `chartOptions` probado; el dibujo real lo ve el E2E y se revisa en el iPhone.
- **El límite de 40 kB** es una estimación (uPlot ≈ 22 kB gzip). La tarea del presupuesto lo fija con lo medido y un margen; la 013 añadirá su gráfica al mismo trozo.
- **Canvas y Retina:** uPlot escala con `devicePixelRatio`; sin eso la línea se vería borrosa en el iPhone. Se revisa en la verificación manual.
- **Semanas ligeras por deload manual antiguo:** solo marca el último `manualDeloadFrom` (spec §7). Aceptado (P-7).

## 10. Checklist de la constitución

- [x] **P-1:** la pantalla solo muestra lo guardado; no sugiere ejercicios ni cargas. El dolor de 4 o más se marca con las bandas fijas del Cierre (RN-HLT-02), sin textos de diagnóstico.
- [x] **P-2:** solo lectura; sin tablas, versión de Dexie, respaldo ni CSV nuevos (§4).
- [x] **P-3:** diseño elegido; spec aprobada, con sus correcciones (decisiones 11 y 12) en este PR; contratos actualizados antes del código (§3), con los casos de §7.
- [x] **P-4:** cada regla en el módulo dueño del dato (§6.1); `progression` usa las API de `plan` y `training` (dependencias permitidas); la página que junta módulos vive en `app`; uPlot solo en `shared/ui/Chart` y `Chart` solo en la página de progreso, verificado por dependency-cruiser (§6.3).
- [x] **P-5:** RN-PRG-25, 26, RN-HLT-22 y RN-PLN-31 con su prueba en rojo antes del código; Stryker en el dominio de `progression` (§8).
- [x] **P-6:** uPlot fuera del bundle inicial, medido en CI (§6.3); "Progreso" no está en el flujo de registrar una serie.
- [x] **P-7:** sin tablas ni índices; `Chart` sin ejes propios; sin tocar puntos; el ejercicio elegido no se recuerda; el deload manual antiguo no se rastrea.
- [x] **P-8:** textos en español; nada entra por importación.
