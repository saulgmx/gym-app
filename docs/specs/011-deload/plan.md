# Plan técnico: Deload

**Spec:** `specs/011-deload/spec.md` · **Estado:** Aprobado (14-dic-2026) · **Fecha:** 14-dic-2026

Escrito por pasos, cada uno aprobado por el dueño del producto antes del siguiente, como el plan de la 010: (1) dominio, (2) datos, (3) API y lecturas, (4) sesión y "Hoy", (5) UI, (6) pruebas, riesgos y presupuesto.

## 1. Resumen de la solución

`progression` calcula el estado de deload al leerlo, como las sugerencias: un dominio puro (`isStalled`, `deloadStatus`) sobre la posición del plan, el historial de los `isPrimary` y una señal nueva de `health`. Lo único que guarda es `manualDeloadFrom`, en su primera tabla (base v4, con su `DataPort`). El 50% de series del deload manual lo aplica `plan` con una función pura que `compose` usa para decorar `getTodayPlan`, así que la sesión, "Hoy" y la vista previa lo ven sin tocar `training` ni las páginas. "Hoy" añade el aviso, el botón y un diálogo, sobre una caja que pasa de `health` a `shared/ui`.

## 2. Módulos afectados

| Módulo | Cambio | ¿Cambia el contrato? |
|---|---|---|
| `progression` | Dominio de deload, tabla `progressionSettings`, `getDeloadStatus`, `startManualDeload`, `endManualDeload`, `isManualDeloadActive`, `useDeloadStatus`, `dataPort`; `deload` real en las sugerencias | Sí: `modules/progression.md` §2 a §9 |
| `plan` | `applyDeload` (RN-PLN-30); `listExercises` implementada | Sí: `modules/plan.md` §4, §6 y decisiones |
| `health` | `PainSummary.overThresholdTwice`; `SafetyNote` sale a `shared/ui` | Sí: `modules/health.md` §3, RN-HLT-17 y componentes |
| `data` | `missingData` en la revisión (RN-DAT-02); registra el puerto de `progression` | Sí: `modules/data.md` §3, RN-DAT-02 y decisiones |
| `shared` | `DataPort.missingData`; `ui/Note` | Sí: `modules/shared.md` §2 y §4 |
| `training` | Ninguno en el código: recibe el `plan` decorado por su puerto `PlanReader` | Una nota en "Puertos que requiere" |
| `app` | `db.ts` v4; `compose` (plan decorado, `db` a `progression`, puerto de respaldo); `DeloadNotice`, `DeloadStartButton`, textos y diálogo en "Hoy" | `architecture.md` §5.3 y §7 |

## 3. Cambios de contrato

Se escriben **antes del código**, en el PR de este plan, con una entrada en la sección Decisiones de cada contrato ("Plan de la spec 011 (14-dic-2026)"):

- **`progression.md`:** §2 (la tabla llega con la 011, solo con `manualDeloadFrom`); §3 (`DeloadStatus` nuevo, `PrimarySession`, `manualWindow`, `isStalled`, `deloadStatus`); §4 (API y hooks de §6.3, `isManualDeloadActive` de §6.4, `dataPort`, `progressionStores`, errores); §6 (RN-PRG-02, 20 y 21 reescritas; RN-PRG-22, 23 y 24 nuevas); §6.1 (casos (a) a (r) de §7); §7 (pruebas).
- **`plan.md`:** RN-PLN-30 (`applyDeload`, casos (s) a (v)); `listExercises` pasa a la API implementada.
- **`health.md`:** `PainSummary.overThresholdTwice` y su función de dominio; RN-HLT-17; `SafetyNote` → `Note` de `shared/ui` en "Componentes".
- **`data.md` y `shared.md`:** `DataPort.missingData`, RN-DAT-02 paso 4 y caso (n); el puerto de `progression` (orden 35) deja de ser futuro; `ui/Note` en `shared.md` §4.
- **`training.md`:** nota en "Puertos que requiere": `compose` le pasa un `PlanReader` con el deload manual aplicado (§6.4).
- **`architecture.md`:** §5.3 (el `plan` decorado de `compose`) y §7 (base v4, `progressionSettings`).

## 4. Datos

- **Tabla nueva** `progressionSettings` (`id`, `'singleton'`), con `progressionStores` exportado por el `index.ts` de `progression`. `app/db.ts`: `db.version(4).stores({ ...planStores, ...trainingStores, ...healthStores, ...progressionStores })`, sin `upgrade` (tabla nueva, como las versiones 2 y 3).
- **Fila** en la 011: `{ id: 'singleton'; manualDeloadFrom?: LocalDate }`. Tabla vacía = sin deload manual. La 014 añade los incrementos y el paso de asistencia a la misma fila (con su versión de `DataPort`).
- **Respaldo:** el `DataPort` de `progression` (versión 1, §6.2) y `missingData` en `data` (RN-DAT-02). El CSV no cambia (spec AC-27).

## 5. Flujo

```mermaid
sequenceDiagram
  participant Hoy as app: TodayPage
  participant C as app: plan decorado (compose)
  participant Pr as progression
  participant Pl as plan
  participant Tr as training
  participant He as health

  Hoy->>C: getTodayPlan(date)
  C->>Pl: getTodayPlan(date)
  C->>Pr: isManualDeloadActive(date)
  Pr-->>C: true
  C->>Pl: applyDeload(day)
  C-->>Hoy: día con 50% de series y RIR 4
  Hoy->>Pr: getDeloadStatus(date)
  Pr->>Pl: getPosition(hoy, lunes y domingo de S1-S4), listExercises()
  Pr->>Tr: getExerciseHistory(isPrimary, before: lunes)
  Pr->>He: getPainSummary() → overThresholdTwice
  Pr-->>Hoy: DeloadStatus (aviso)
  Hoy->>Tr: startWorkout(date)
  Tr->>C: getTodayPlan(plannedFor) (puerto PlanReader)
  Tr->>Pr: getPrefill(id) → sugerencia deload
```

Activar o terminar: `TodayPage` → `ConfirmDialog` → `startManualDeload(date)` o `endManualDeload(date)` → `useLiveQuery` vuelve a leer `getTodayPlan` y `getDeloadStatus`.

## 6. Decisiones

### 6.1 Dominio (paso 1, aprobado 14-dic-2026)

`domain/deload.ts`, puro (P-5): no importa `plan`, `training` ni `health`; `application` le da los datos ya preparados, como a `suggest`.

```ts
type DeloadActiveReason = 'scheduled' | 'manual';
type DeloadRecommendedReason = 'stalled_3_weeks' | 'pain_2_sessions';

interface DeloadStatus {                       // reemplaza al del contrato §3
  active: boolean;
  activeReasons: DeloadActiveReason[];         // en ese orden
  recommended: boolean;                        // nunca true con active
  recommendedReasons: DeloadRecommendedReason[];
  manual: { from: LocalDate; to: LocalDate; state: 'current' | 'upcoming' } | null; // null: sin deload manual o vencido
}

interface PrimarySession {                     // una sesión de un ejercicio isPrimary
  exerciseId: ID;
  metric: ExerciseMetric;
  date: LocalDate;                             // Workout.date (RN-TRN-09)
  sets: readonly { weightKg: number | null; reps: number | null }[];  // hechas, también extras
}

function manualWindow(from: LocalDate): { from: LocalDate; to: LocalDate };   // to = from + 6

function isStalled(input: {                    // RN-PRG-21
  today: LocalDate;
  sessions: readonly PrimarySession[];         // en cualquier orden; las de fuera de S1-S4 se ignoran
  scheduledDeloadWeeks: readonly LocalDate[];  // lunes de las semanas ISO que tocan una semana de deload del plan
  manualDeloadFrom: LocalDate | null;
}): boolean;

function deloadStatus(input: {                 // RN-PRG-20, 22
  today: LocalDate;
  scheduled: boolean;                          // ProgramPosition.isDeloadWeek de hoy
  manualDeloadFrom: LocalDate | null;
  stalled: boolean;
  painOverThreshold2x: boolean;
}): DeloadStatus;
```

`isStalled` va aparte de `deloadStatus` porque es la única que necesita historial: `deloadStatus` se prueba con booleanos, y la semana del plan puede leerse aparte del resto (spec §7, "Fallo"; paso 3).

### 6.2 Datos (paso 2, aprobado 14-dic-2026)

- **Activar** (RN-PRG-22) escribe la fila con `manualDeloadFrom`. **Terminar** la reescribe **sin** ese campo, en vez de borrarla, para que en la 014 no se lleve los incrementos.
- **`createProgression` recibe `db`**: es la primera tabla del módulo (contrato §4, paso 3).
- **`DataPort` de `progression`** (RN-PRG-24): `name 'progression'`, `version 1`, `order 35` (el que `data.md` ya le reserva), `tables ['progressionSettings']`. Formato `{ settings: ProgressionSettings | null }`, la fila tal como está guardada o `null` con la tabla vacía. `validate`: esquema Zod estricto (`id` literal, `manualDeloadFrom` opcional con `localDateSchema`); un fallo es `progression/invalid-backup` con `{ rule: 'schema', issues }`, como RN-HLT-21; solo `fromVersion` 1. `describe`: `facts` vacío, sin `provides` ni `requires`: la vista previa no muestra el deload (P-7). `current()`: `{}`. `importData` vacía la tabla y escribe la fila si no es `null`.
- **`data` acepta un módulo que falta si su puerto lo permite** (RN-DAT-02, paso 4; spec AC-25): `DataPort` gana `missingData?: T`, el contenido de un archivo que no trae el módulo. Si falta un módulo con `missingData`, se usa ese valor como si viniera en la versión actual del puerto; si falta uno sin `missingData`, sigue siendo `data/module-mismatch`. `progression` declara `{ settings: null }`; `plan`, `training` y `health` no lo declaran.
  - Descartadas: aceptar cualquier módulo que falte (un archivo sin `training` borraría el historial al restaurar, P-2) y subir la versión del sobre con una migración del archivo entero (más ceremonia para lo mismo).
  - Un archivo con `progression` no se restaura en la versión anterior de la app (módulo inesperado): una versión vieja no conoce los formatos nuevos.
- **Pruebas de P-2:** migración v3 → v4 con datos (todo intacto, sin deload manual; AC-23), ida y vuelta con y sin deload (RN-DAT-08, AC-24), respaldo sin `progression` (AC-25) y restaurar sin deload quita el activo (AC-26).

### 6.3 API y lecturas (paso 3, aprobado 14-dic-2026)

**Lecturas.** Sin API nueva de `training`; un cambio en `plan` y otro en `health`:

| Dato | De dónde | Cambio |
|---|---|---|
| Semana de deload de hoy y de S1-S4 | `plan.getPosition(date)`: hoy, y el lunes y el domingo de cada semana (una semana del programa que toca una semana ISO contiene su lunes o su domingo) | Ninguno |
| Ejercicios `isPrimary` | `plan.listExercises()`, filtrada en `application` | `plan` implementa `listExercises`, que el contrato ya declara para "cuando alguien la use" |
| Sesiones de los `isPrimary` | `training.getExerciseHistory(id, { before: lunes de hoy })` por ejercicio, en paralelo, sin `limit`; el dominio ignora lo anterior a S1 | Ninguno |
| Dolor sobre el umbral 2 veces | `PainSummary.overThresholdTwice: boolean`: RN-HLT-04 sin la prioridad de RN-HLT-08, de una función que se extrae de `persistentAlert` (la regla sigue en un solo sitio) | Contrato de `health`, RN-HLT-17. Descartado: recalcular RN-HLT-04 en `progression` (duplica la regla) |
| Deload manual | `progressionSettings` | — |

**API** (contrato §4):

```ts
export function createProgression(deps: {
  db: Dexie;
  clock: Clock;
  training: Pick<TrainingApi, 'getExerciseHistory'>;
  plan: Pick<PlanApi, 'getExercises' | 'listExercises' | 'getPosition'>;
  health: Pick<HealthApi, 'getPainSummary' | 'getPainForWorkouts'>;
}): ProgressionApi;

interface ProgressionApi {
  getSuggestion(exerciseId: ID): Promise<Suggestion | null>;          // como en la 010
  getSuggestions(exerciseIds: ID[]): Promise<Map<ID, Suggestion>>;    // ahora con deload (RN-PRG-02)
  suggestionProvider: SuggestionProvider;
  getDeloadStatus(today: LocalDate): Promise<DeloadStatus>;           // RN-PRG-20, 21
  startManualDeload(today: LocalDate): Promise<Result<DeloadStatus, ProgressionError>>;  // RN-PRG-22
  endManualDeload(today: LocalDate): Promise<Result<DeloadStatus, ProgressionError>>;
  dataPort: DataPort<ProgressionBackup>;                              // RN-PRG-24
}
export function useDeloadStatus(progression: ProgressionApi, today: LocalDate): DeloadStatus | null | undefined;
export const progressionStores: Record<'progressionSettings', string>;
export type ProgressionErrorCode =
  | 'progression/deload-already-active' | 'progression/no-manual-deload' | 'progression/invalid-backup';
```

- **`today` es parámetro**, como `getTodayPlan(date)`: "Hoy" ya maneja su fecha y el hook la usa de clave.
- **`startManualDeload`** con un deload activo o programado → `deload-already-active`; **`endManualDeload`** sin deload manual (`manual: null`) → `no-manual-deload`. La posición del plan se lee antes de la transacción; la fila se lee y se escribe en una transacción `rw` de `progressionSettings`, para que dos pestañas no se pisen. Devuelven el estado nuevo. Reemplazan a `setManualDeload`, el nombre reservado en el contrato.
- **`useDeloadStatus` no lanza**, como los hooks de la 010: registra el error y da `null`, y "Hoy" no muestra nada (spec AC-29). `useLiveQuery` sigue `progressionSettings` y las tablas que leen `training`, `health` y `plan`, así que el aviso cambia solo al cerrar una sesión, registrar dolor, activar o terminar el deload o restaurar un respaldo.
- **`deload` en las sugerencias:** `getSuggestions` calcula solo la parte **activa** (`getPosition(clock.today())` y la fila), sin estancamiento ni dolor. Responde a la spec §9: la semana 15 no depende de las lecturas pesadas. Si falla esa parte, falla la sugerencia entera, como hoy (sin banner y sin prellenado, RN-TRN-16).
- **Coste:** "Hoy" hace unas 9 lecturas de historial (una por `isPrimary`), 9 `getPosition` y el resumen de dolor (§9, riesgos). Si un día pesa, `getExerciseHistory` puede ganar una opción `from`.

### 6.4 Sesión y "Hoy" (paso 4, aprobado 14-dic-2026)

`training` no lee `plan` directamente: recibe el puerto `PlanReader` (`Pick<PlanApi, 'getTodayPlan' | 'getExercises'>`) de `app/compose.ts`. La decisión 4 de la spec se cumple sin tocar `training`:

1. **`plan` gana `applyDeload(day: TodayPlan): TodayPlan`**, función pura exportada por su `index.ts` (RN-PLN-30). Un día que ya es de deload sale igual. Si no, `isDeloadWeek: true`, `volumeFactor: 0.5` y `plannedItems` recalculados con el **mismo código** de RN-PLN-04 y 06 (`max(1, round(sets[0] × 0.5))`, RIR `[4, 4]`). En cardio o descanso solo cambia la posición. La regla del 50% sigue en un solo sitio, y `plan` no depende de nadie.
2. **`progression` expone `isManualDeloadActive(date): Promise<boolean>`**, la parte ligera que ya usan las sugerencias (§6.3).
3. **`compose` arma un `plan` con el deload aplicado:** el mismo `PlanApi`, con `getTodayPlan(date)` que aplica `applyDeload` cuando hay un deload manual vigente ese día. Va a `training` como `PlanReader` (la sesión sale a la mitad, spec AC-17) y a la app como `plan`: "Hoy" y la vista previa del día (`/dia/:date`) muestran series, "RIR 4" y el chip "Descarga" sin cambiar las páginas, porque `DayCard` ya pinta el chip con `position.isDeloadWeek`. `useLiveQuery` sigue también `progressionSettings`.
4. **Fallo:** si `isManualDeloadActive` rechaza, `compose` lo registra con `console.error` y devuelve el día sin cambios (spec AC-29); la semana 15 viene de `plan` y no se pierde.
5. **`getWeekPlan` no se decora:** la tira de días no muestra series, y costaría 7 lecturas (P-7).
6. **`progression` lee el `plan` original:** `scheduled` es la semana de deload **del plan**, no la del deload manual.

Descartadas: una opción `deload` en `startWorkout` y un puerto nuevo en `training` (las dos obligan a `training` a recalcular las series con la plantilla y duplican RN-PLN-04), y combinar `useTodayPlan` con `useDeloadStatus` en las páginas (dos páginas y `training` por separado, con riesgo de que no coincidan). El coste: el `plan` decorado ya no es "solo el plan"; se comenta en `compose` y en `architecture.md` §5.3. Una sesión en curso no cambia, porque sus series ya están guardadas (spec AC-22).

### 6.5 UI (paso 5, aprobado 14-dic-2026)

1. **`shared/ui/Note`** reemplaza a `SafetyNote` de `health`, que ya anunciaba que pasaría a `shared` cuando otro módulo la necesitara (P-7): `tone: 'warn' | 'neutral'` (`warn`: triángulo y ámbar, como hoy; `neutral`: `--border` y un icono de información) y `children` libre, para que quepa el botón. `PainNotice` y `RedFlagsChecklist` pasan a `Note tone="warn"`: refactor cubierto por sus pruebas (excepción de P-5 declarada en `tasks.md`). Descartado: copiar el CSS de la caja en `app`.
2. **Piezas en `app/pages/today/`**, como "Hoy subes": `DeloadNotice` (recibe `DeloadStatus`; texto y botón) y `DeloadStartButton` (el botón del final de la pantalla). Los textos son funciones puras en `today/format.ts`, con prueba primero: `formatDeloadNotice(status)` y los de los diálogos, con la fecha de `formatLongDate` (`app/format-date.ts`), que por eso no van en `progression/ui`. `TodayPage` guarda el estado del diálogo: un solo `ConfirmDialog`, abierto desde el aviso o desde el botón, que llama a `startManualDeload(date)` o `endManualDeload(date)`.
3. **Errores:** `deload-already-active` y `no-manual-deload` solo pasan si otra pestaña cambió el estado: el diálogo se cierra sin mensaje y `useLiveQuery` muestra el estado real. Un rechazo inesperado sale por el aviso genérico (ADR-0010).
4. **Foco:** al confirmar, al botón del aviso ("Terminar descarga") o, si ya no hay aviso, al título de la tarjeta; el botón del final desaparece al activar. Al cancelar, al botón que abrió el diálogo.
5. **"Hoy" espera a `useDeloadStatus`**, como a sus demás consultas (también el resumen de dolor): el aviso va arriba de la tarjeta y, si llegara después, movería "Empezar sesión" bajo el dedo (P-6). Son unas 20 lecturas de IndexedDB; un error da `null` y no bloquea. La spec §6.5 se corrigió al aprobar este paso.

## 7. Casos de borde por regla

| Regla | Caso | Resultado esperado |
|---|---|---|
| RN-PRG-21 | (a) Semanas | S4 = la semana ISO anterior a `startOfIsoWeek(today)`; S1 empieza 21 días antes que S4. Las sesiones fuera de S1-S4 no cuentan, tampoco las de la semana en curso (spec AC-10). |
| RN-PRG-21 | (b) Mejor serie | Se compara `(peso, reps)` en ese orden; `null` cuenta como 0. Con métrica `reps` o `time`, solo las reps. |
| RN-PRG-21 | (c) Sesión sin series | Se ignora (RN-TRN-08 no la devuelve; protege ante datos rotos). |
| RN-PRG-21 | (d) Varias sesiones en una semana | Cuenta la mejor serie de todas. |
| RN-PRG-21 | (e) Progreso | Estrictamente mayor; un empate o un resultado peor es "sin progreso". |
| RN-PRG-21 | (f) Semana de deload | Un par con alguna semana de deload (por `scheduledDeloadWeeks` o porque toca `manualWindow(manualDeloadFrom)`) es "sin comparación". Un deload manual que empieza un miércoles toca dos semanas ISO, y las dos cuentan. |
| RN-PRG-21 | (g) Estancamiento | Los tres pares (S1-S2, S2-S3, S3-S4) son "sin progreso". |
| RN-PRG-20 | (h) Activo | Con `scheduled`, con el manual vigente (`from ≤ today ≤ from + 6`) o con los dos; `activeReasons` en ese orden. |
| RN-PRG-22 | (i) Fuera de la ventana | `from > today` → `state: 'upcoming'`, no activo. `today > from + 6` → `manual: null` (vencido). |
| RN-PRG-20 | (j) Recomendado | Solo sin deload activo; razones en orden fijo: `stalled_3_weeks`, `pain_2_sessions`. |
| RN-PRG-20 | (k) Manual programado | Un deload manual `upcoming` también apaga la recomendación y el botón de spec §6.2: ya hay una descarga programada, y dos avisos se contradirían. |
| RN-PRG-22 | (o) Activar | Con `scheduled`, o con el manual `current` o `upcoming` → `deload-already-active`, sin escribir. Con el manual vencido, escribe `manualDeloadFrom = today` (reemplaza al anterior). |
| RN-PRG-22 | (p) Terminar | Con el manual `current` o `upcoming` → reescribe la fila sin el campo. Con `manual: null` (sin fila, sin campo o vencido) → `no-manual-deload`, sin escribir. Terminar en semana 15 un manual que se solapa deja el deload activo por `scheduled`. |
| RN-PRG-20 | (q) Sin `isPrimary` | Sin ejercicios `isPrimary` en el catálogo o sin sesiones suyas → `stalled: false`. |
| RN-PRG-02 | (r) Sugerencias | `deload` = `getPosition(clock.today()).isDeloadWeek` o manual `current` (RN-PRG-20 (h)); un manual `upcoming` no cuenta. Un solo `today` y un solo `now` por llamada. |
| RN-PLN-30 | (s) Día ya de deload | Semana 15 (`isDeloadWeek: true`) → el mismo objeto, sin recalcular. |
| RN-PLN-30 | (t) Factor | 0.5 **reemplaza** al de la semana (spec §7): en una semana al 70%, 4 series → 2, no 1. Mínimo 1 serie (4 × 0.5 = 2; 1 × 0.5 → 1; 3 × 0.5 = 1.5 → 2, el redondeo de RN-PLN-04). |
| RN-PLN-30 | (u) Cardio, descanso, fuera del programa | `workout` recalcula ítems; `cardio` y `rest` solo cambian `isDeloadWeek` y `volumeFactor`; `none` (fuera del programa) sale igual: no hay semana que marcar. |
| RN-PLN-30 | (v) Pureza | No modifica su entrada; `template`, `week`, `block`, `alternatives` y `note` no cambian. |
| RN-PRG-24 | (l) Esquema | Una clave de más en la fila, un `id` distinto de `'singleton'` o un `manualDeloadFrom` que no es `LocalDate` → `progression/invalid-backup` (`rule: 'schema'`). Una fecha pasada o futura es válida (spec §7). |
| RN-PRG-24 | (m) `settings: null` | Válido: vacía la tabla al importar; la ida y vuelta de una base sin fila da `null` otra vez. |
| RN-DAT-02 | (n) `missingData` | Solo cuando la clave del módulo **no está** en `modules`. Si está y es inválida, es `data/invalid-module-data`, como hoy. El valor de `missingData` pasa por `describe` y por `importData` como cualquier otro, en el orden de `order`. `missing` de `data/module-mismatch` solo nombra los módulos sin `missingData`. |

## 8. Estrategia de pruebas

Pruebas primero (P-5): en `progression` sin excepciones; en `plan`, `health`, `data` y `app`, las excepciones se declaran en `tasks.md`. Stryker (`npm run mutate`) ya cubre `progression/domain/**`, así que incluye `deload.ts`.

| Criterio o regla | Tipo de prueba | Archivo |
|---|---|---|
| RN-PRG-20, 21, 22 (casos (a) a (k)); AC-5 a AC-15 | Unitaria (dominio) | `modules/progression/__tests__/deload.test.ts` |
| RN-PRG-02 con la API; AC-1 a AC-3; casos (o) a (r) | Integración (servicio con Dexie en memoria) | `modules/progression/__tests__/progression.test.ts` |
| AC-28 (`high` con deload activo) | Propiedad (dominio) | `modules/progression/__tests__/safety.test.ts` |
| `useDeloadStatus` (no lanza, se actualiza) | Hook | `app/__tests__/progression-hooks.test.tsx` |
| RN-PRG-24, casos (l) y (m) | Unitaria e integración del puerto | `modules/progression/__tests__/data-port.test.ts` |
| RN-PLN-30, casos (s) a (v) | Unitaria (dominio) | `modules/plan/__tests__/apply-deload.test.ts` |
| `overThresholdTwice` (RN-HLT-04 sin prioridad) | Unitaria (dominio) y servicio | `modules/health/__tests__/pain-alerts.test.ts`, `health-service.test.ts` |
| RN-DAT-02 (n); AC-25, AC-26 | Unitaria (revisión) e integración | `modules/data/__tests__/envelope.test.ts`, `data-service.test.ts` |
| AC-23 (v3 → v4 con datos) | Integración | `app/__tests__/db.test.ts` |
| AC-24 (ida y vuelta con y sin deload), AC-27 | Integración (QS-04) | `app/__tests__/backup-roundtrip.test.ts` |
| AC-16, AC-17, AC-19, AC-20, AC-22, AC-29 (plan decorado, fallo) | Integración | `app/__tests__/compose.test.ts` |
| Textos del aviso y de los diálogos (§6) | Unitaria | `app/__tests__/today-format.test.ts` |
| AC-4, AC-16, AC-18, AC-20, AC-21; foco y espera de "Hoy" (§6.5) | Componente (Testing Library) | `app/__tests__/today-page.test.tsx` |
| `Note` (tono, rol, icono decorativo) | Componente | `shared/ui/__tests__/note.test.tsx` |
| Flujo completo: recomendar, activar, sesión a la mitad, terminar; axe (AC-30) | E2E (Chromium y WebKit) | `tests/e2e/deload.spec.ts` |
| AC-30 en el iPhone, AC-31 sin conexión | Verificación manual | `tasks.md` |

## 9. Riesgos

- **Coste de "Hoy":** unas 9 lecturas de historial sin `limit`, 9 `getPosition` y el resumen de dolor, y ahora "Hoy" espera por ellas (§6.5). Con un año de datos son unos pocos cientos de workouts; se mide en el iPhone al cerrar (T de verificación). Si pesa: `getExerciseHistory` con `from`, o leer la posición una vez y calcular las semanas en el dominio.
- **El `plan` decorado sorprende:** cualquier consumidor de `getTodayPlan` en `app` ve el deload manual. Se comenta en `compose` y en `architecture.md` §5.3; `progression` usa el original a propósito (§6.4).
- **Migración a v4 con la app abierta en otra pestaña:** Dexie bloquea la actualización hasta que la otra se cierre. Es lo mismo que pasó con v2 y v3; el aviso de versión nueva ya pide recargar.
- **Falsos positivos de RN-PRG-21** con pocos ejercicios principales por semana: la recomendación no cambia nada sola (decisión 1) y se ajusta con el uso real.
- **Presupuesto:** 183.13 kB de 200; se esperan unos 3 kB (dominio, aviso, `Note`). `npm run size` en cada punto de control.

## 10. Checklist de la constitución

- [x] **P-1:** ningún cálculo produce ejercicios; `applyDeload` solo cambia series y RIR de los que ya están; RN-PRG-00 y 01 siguen antes que RN-PRG-02 (AC-3, AC-28); `overThresholdTwice` no pierde la condición de dolor cuando hay bandera roja.
- [x] **P-2:** activar y terminar se guardan en una transacción; base v4 con prueba de migración; `DataPort` de `progression` con versión, ida y vuelta (RN-DAT-08) y respaldos anteriores aceptados por `missingData`, sin abrir la puerta a archivos sin `training` (§6.2).
- [x] **P-3:** cada cambio tiene regla en la spec y en el contrato, escrito antes del código (§3).
- [x] **P-4:** `progression` usa solo las API de `plan`, `training` y `health`; `plan` no depende de `progression` (§6.4); la caja pasa a `shared/ui` en vez de importarse de `health`; `compose` es el único que combina.
- [x] **P-5:** dominios puros (`deload.ts`, `applyDeload`, `overThresholdTwice`) con prueba primero y Stryker en `progression`; excepciones (refactor de `Note`, verificación manual) declaradas en `tasks.md`.
- [x] **P-6:** "Hoy" no mueve el CTA (§6.5); botones de 48 px y axe; unos 3 kB de bundle.
- [x] **P-7:** sin API nueva de `training`, sin decorar `getWeekPlan`, sin cifras nuevas en la vista previa del respaldo, un solo campo guardado.
- [x] **P-8:** el respaldo de `progression` se valida con Zod; textos en español; sin `any` público.
