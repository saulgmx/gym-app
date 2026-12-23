# Contrato del módulo `training`

**Depende de:** `plan` (API), `shared` · **Lo usan:** `progression`, `app`

## 1. Responsabilidad

Sesión en curso, registro de series e historial de sesiones. Es la fuente de verdad de lo que se entrenó. No calcula sugerencias ni interpreta el dolor.

## 2. Datos propios

| Tabla | Clave e índices | Contenido |
|---|---|---|
| `workouts` | `id, date, status, templateId` | Sesiones |
| `sets` | `id, workoutId, exerciseId, [exerciseId+completedAt]` | Series |

Llegan en la versión 2 de la base (spec 002).

## 3. Modelo de dominio

```ts
interface Workout {
  id: ID;
  templateId: ID | null;            // null = sesión libre (RF-06)
  name: string;                     // nombre de la plantilla al iniciar ("Full body A"), parte de la instantánea
  programWeek: number | null;
  date: LocalDate;                  // día local al iniciar (RN-TRN-09)
  plannedFor: LocalDate;            // día del plan cuya sesión se hace; = date salvo "otra sesión de la semana" (RN-TRN-14)
  startedAt: Instant;
  finishedAt?: Instant;
  status: 'in_progress' | 'completed' | 'discarded';
  items: WorkoutItem[];             // instantánea del plan al iniciar
  notes?: string;
}

interface WorkoutItem {
  exerciseId: ID;                   // el ejercicio elegido (RN-TRN-13); único en el workout (RN-TRN-12)
  options: ID[];                    // principal primero y luego alternativas; [exerciseId] si no hay
  order: number;
  plannedSets: number;
  maxSets: number;                  // TemplateItem.sets[1], sin factor de volumen (RN-TRN-10)
  repRange: [number, number];
  targetRir: [number, number];
  note?: string;                    // nota de la plantilla (consejo técnico, RF-17)
}

interface SetLog {
  id: ID;
  workoutId: ID;
  exerciseId: ID;
  setNumber: number;                // 1..n dentro del ejercicio
  weightKg: number | null;          // null si metric ≠ 'weight'; negativo = asistencia (RN-TRN-04)
  reps: number | null;              // o segundos si metric = 'time'
  rir: number | null;
  done: boolean;
  isExtra: boolean;
  completedAt?: Instant;
}

interface ExerciseSession {          // salida de getExerciseHistory
  workoutId: ID; date: LocalDate; repRange: [number, number];
  programWeek: number | null;       // Workout.programWeek (spec 012: semanas de "Progreso")
  plannedSets: number;              // del ítem del ejercicio en ese workout, como repRange (spec 010)
  sets: SetLog[];                   // solo las completadas, en orden
}

interface SeriesExercise {           // lo que RN-TRN-31 necesita de un ejercicio; el Exercise de plan encaja tal cual
  id: ID; name: string; metric: 'weight' | 'reps' | 'time';
}
```

**Cambio respecto a spec §9.1:** `lumbarPain` y `redFlags` salen de `Workout` y pasan a `health.PainEntry` (el módulo `health` es dueño del dolor). Se añade `items` como instantánea para que editar una plantilla no altere el historial.

## 4. API pública (`index.ts`)

```ts
// Los puertos entran como dependencias (sin configureTraining, spec 002 plan §6.2). `bus` se añade
// cuando un módulo escuche los eventos de §5 (fase 4) (P-7). `painGate` llega con finishWorkout (spec 005).
export function createTraining(deps: {
  db: Dexie; clock: Clock; ids: IdGenerator;
  plan: Pick<PlanApi, 'getTodayPlan' | 'getExercises'>;
  suggestions: SuggestionProvider;
  painGate: PainGate;                   // RN-TRN-06; lo implementa health
}): TrainingApi;

// Tablas propias, para que app/db.ts componga db.version(n).stores({...}).
export const trainingStores: Record<'workouts' | 'sets', string>;

export type TrainingErrorCode =
  | 'training/workout-not-found' | 'training/workout-already-active' | 'training/workout-closed'
  | 'training/set-not-found' | 'training/invalid-set-values' | 'training/no-plan-today'
  | 'training/planned-date-out-of-week' | 'training/max-sets-reached' | 'training/set-not-removable'
  | 'training/invalid-exercise-choice' | 'training/item-has-done-sets'
  | 'training/pain-required' | 'training/nothing-done' | 'training/notes-too-long'   // RN-TRN-22 (spec 005)
  | 'training/already-done'                                                             // RN-TRN-24 (spec 005)
  | 'training/day-already-trained'                                                      // RN-TRN-27 (spec 005b)
  | 'training/invalid-backup';                                                          // RN-TRN-30 (spec 007)

interface InvalidSetValuesDetails {     // details de training/invalid-set-values; app elige el texto
  field: 'weightKg' | 'reps' | 'rir';
  reason: 'missing' | 'not-a-number' | 'out-of-range' | 'step' | 'not-allowed';
}
interface WorkoutAlreadyActiveDetails { workoutId: ID }

interface WorkoutView {                 // lo que necesita la página de sesión, en una consulta
  workout: Workout;
  sets: SetLog[];                       // por ítem y setNumber
  exercises: Record<ID, Exercise>;      // todas las options de todos los ítems
}

// Fase 2 y specs 005 a 007. getWorkoutExerciseIds (fase 4) entra cuando se implemente.
interface TrainingApi {
  startWorkout(date: LocalDate, opts?: { plannedFor?: LocalDate }): Promise<Result<Workout>>; // RF-10, RN-TRN-14, 24, 27
  logSet(setId: ID, input: { weightKg?: number | null; reps?: number | null; rir?: number | null }): Promise<Result<SetLog>>; // RF-11, RF-13
  toggleSetDone(setId: ID): Promise<Result<SetLog>>;
  addExtraSet(workoutId: ID, exerciseId: ID): Promise<Result<SetLog>>;                    // RF-16
  removeSet(setId: ID): Promise<Result<void>>;                                            // RF-16, RN-TRN-10
  chooseExercise(workoutId: ID, fromExerciseId: ID, toExerciseId: ID): Promise<Result<Workout>>; // RN-TRN-13
  discardWorkout(workoutId: ID): Promise<Result<void>>;                                   // RN-TRN-15
  getActiveWorkout(): Promise<Workout | undefined>;                                       // RF-19
  getWorkout(id: ID): Promise<Workout | undefined>;
  getWorkoutView(id: ID): Promise<WorkoutView | undefined>;
  getActiveWorkoutView(): Promise<WorkoutView | undefined>;                               // el activo de RN-TRN-01, armado como RN-TRN-17
  getExerciseHistory(exerciseId: ID, opts?: { limit?: number; before?: LocalDate }): Promise<ExerciseSession[]>;
  finishWorkout(workoutId: ID, input: { notes?: string }): Promise<Result<Workout>>;      // RF-20, RF-23, RN-TRN-22
  listWorkouts(range: { from: LocalDate; to: LocalDate }): Promise<Workout[]>;            // RN-TRN-23, 26 ("Hoy")
  listWorkoutHistory(): Promise<HistoryEntry[]>;                                            // RN-TRN-28: todos los completed, sin rango (spec 006 plan §6.1)
  dataPort: DataPort;                                                                       // workouts y sets (spec 007, decisión 31); seriesRows (RN-TRN-31, spec 008)
}

// Historial (spec 006). HistoryEntry: una fila de la lista; HistoryItem: un ítem del detalle.
interface HistoryEntry { workout: Workout; summary: WorkoutSummary }                     // RN-TRN-28
interface HistoryItem { exerciseId: ID; replaces: ID | null; sets: SetLog[] }           // RN-TRN-29; replaces = options[0] si se eligió otro
export function historyDetail(view: Pick<WorkoutView, 'workout' | 'sets'>): HistoryItem[] | null; // domain/history.ts, puro; null si no está completed
export function formatDoneSet(set: SetLog, metric: Exercise['metric']): string;          // "100 × 10 · RIR 2", "Asist. 20 × 8 · RIR 2", "40 s · RIR 2"; sin RIR (RN-TRN-04 lo permite), "100 × 10"
// Más adelante
//   getWorkoutExerciseIds(workoutId: ID): Promise<ID[]>;   // fase 4 (progression)
// RN-TRN-25, puro: el Cierre lo calcula con su vista en vivo y "Hoy" con la del día hecho (spec 005 plan §3).
interface WorkoutSummary { minutes: number; setsDone: number; itemsWithDoneSets: number; itemCount: number }
export function workoutSummary(view: Pick<WorkoutView, 'workout' | 'sets'>, now: Instant): WorkoutSummary; // domain/summary.ts

// Hooks (ui, useLiveQuery). Reciben la API, como los de plan. null = no existe; undefined = cargando.
export function useWorkoutView(training: TrainingApi, id: ID): WorkoutView | null | undefined;
export function useActiveWorkout(training: TrainingApi): Workout | null | undefined;
export function useActiveWorkoutView(training: TrainingApi): WorkoutView | null | undefined; // "Hoy" en D2 (spec 003)
export function useCompletedWorkouts(training: TrainingApi, range: { from: LocalDate; to: LocalDate }): Workout[] | undefined; // días hechos (spec 005)
export function useWorkoutHistory(training: TrainingApi): HistoryEntry[] | undefined; // RN-TRN-19 con clave fija; [] sin sesiones (spec 006)

// Avance de la sesión en curso (RN-TRN-20 y 21, spec 003). El dominio (progressOf) recibe el tiempo
// por serie como función; application lo arma con plan.setSeconds, porque solo application importa plan.
interface WorkoutProgress {
  itemsDone: number;                                       // RN-TRN-21
  itemCount: number;
  items: ('done' | 'current' | 'pending')[];               // uno por ítem, en orden
  current: { itemIndex: number; exerciseId: ID; setNumber: number } | null; // itemIndex desde 1
  remainingSeconds: number | null;                         // RN-TRN-20; null sin series pendientes
  setsDone: number;                                        // texto de descarte (spec 003 AC-23)
  itemsWithDoneSets: number;
}
export function workoutProgress(view: WorkoutView): WorkoutProgress;
export function useLastSession(training: TrainingApi, exerciseId: ID, before: LocalDate): ExerciseSession | null | undefined; // "anterior" de RF-12

// Componentes. Los textos de error llegan con describeError desde app (ADR-0010); el contexto
// dice la métrica del ejercicio y si la asistencia está activa, para elegir el texto del rango.
interface SetErrorContext { metric: 'weight' | 'reps' | 'time'; assisted: boolean }
function SetTable(props: {
  training: TrainingApi; view: WorkoutView; exerciseId: ID;
  describeError: (error: TrainingError, context: SetErrorContext) => string;
}): JSX.Element;
function SessionHeader(props: {
  view: WorkoutView; index: number;                 // index empieza en 1
  elapsed: ReactNode;                               // el tiempo lo pone app (usa Clock); null en una sesión de otro día
  onNavigate: (index: number) => void;
  onExit: () => void;                               // la flecha; el aviso de salida lo pone app
}): JSX.Element;
export { SetRow, SetTable, SessionHeader, RestTimer } from './ui';

// Descanso (RN-TRN-32 a 35, spec 009, plan §6.1 a §6.3). El dominio (restOf) recibe restSeconds como
// función, como progressOf; application lo arma con view.exercises.
interface RestAdjustment { setId: ID; offsetSeconds: number; skipped: boolean } // RN-TRN-34; se ignora si setId no es la serie de referencia
interface RestState {
  setId: ID;                        // serie de referencia (RN-TRN-32)
  phase: 'resting' | 'ready';       // RN-TRN-33
  remainingSeconds: number;         // entero, hacia arriba; hasta minAt (resting) o maxAt (ready)
  range: [number, number];          // restSeconds sin ajustes, para "Rango 2:00–3:00"
}
interface RestSignal { tones: 0 | 1 | 2; announce: 'ready' | 'ended' | null } // RN-TRN-35
export function restTimer(view: WorkoutView, now: Instant, adjustment: RestAdjustment | null): RestState | null; // application/rest.ts; lanza si el ejercicio no está en la vista
export function restSignal(prev: RestState | null, next: RestState | null, byTime: boolean): RestSignal;       // domain/rest.ts, pura
function RestTimer(props: {
  rest: RestState;
  onShift: (seconds: 15 | -15) => void;
  onSkip: () => void;
}): JSX.Element;

// Textos de la sesión (ui/format.ts), para que app no los repita (spec 004 plan §6.6)
export function formatRange(range: [number, number]): string;   // [6, 10] → "6-10"; [4, 4] → "4"
export function formatTarget(item: Pick<WorkoutItem, 'plannedSets' | 'repRange'>, metric: ExerciseFacts['metric']): string; // "2 × 6-10", "2 × 30-45 s"
export function formatSetCount(n: number): string;              // "1 serie", "2 series"
export function formatRestTime(seconds: number): string;          // 120 → "2:00", 36 → "0:36" (RN-TRN-33)
export function formatRestRange(range: [number, number]): string; // [120, 180] → "2:00–3:00" (guion U+2013)
```

### `SetTable` y `SetRow` (spec 002 §6, T18)

- Tabla con columnas Serie, Anterior, kg (o "Asist. kg"), Reps (o "Seg" si `metric = 'time'`, spec 004), RIR y el check; sin columna de kg en `reps` y `time`. Números con coma decimal (`62,5`).
- **Anterior:** la serie con el mismo `setNumber` de `useLastSession(training, exerciseId, workout.date)`: `"60 × 10"`, `"Asist. 20 × 8"`, `"10"` en `reps`, `"40 s"` en `time`; `"—"` sin dato.
- **Campos:** `<input type="text">` con `inputmode` (`decimal` en kg, `numeric` en reps y RIR) y nombre por fila ("Serie 1, kilos"). Reps y RIR llevan como `placeholder` el rango del ítem (`formatRange(repRange)`, `formatRange(targetRir)`); kg no lleva pista (spec 004 AC-27). Se envían al confirmar (`change` o Enter), solo si cambiaron. Mientras un campo tiene el foco, tiene un error o espera a que la vista traiga lo recién guardado, conserva lo escrito (sin parpadeo: `useLiveQuery` responde después de la escritura); si no, muestra lo guardado (cambios de otra pestaña, peso heredado). Cualquier cambio del valor guardado termina la espera.
- **Check:** `<input type="checkbox">` con nombre "Serie 1 hecha", ≥ 44 px. Si marcar falla, el motivo aparece bajo la fila (`aria-live="polite"`) y el foco va al campo del error (AC-16).
- **Errores:** el texto sale de `describeError(error, { metric, assisted })` (ADR-0010).
- **"Con asistencia"** (solo `equipment: 'bodyweight'` con `metric: 'weight'`): arranca activado si alguna serie del ejercicio tiene peso negativo. Activado, el campo de peso muestra `−peso` y guarda `−escrito` (las reps y el RIR nunca cambian de signo); al cambiarlo se invierte el signo del peso de las series no hechas (las hechas nunca cambian).
- **Serie actual:** la de menor `setNumber` sin hacer del ejercicio que se ve lleva `data-current` en su fila (número y borde de sus campos en `--accent`, por CSS sobre ese atributo); sin series pendientes, ninguna. Señal solo visual (spec 004 AC-28 a AC-30). `SetRow` recibe `hints: { reps; rir }` y `current`.
- **"Añadir serie"** hasta `maxSets` (deshabilitado con "Máximo N series"); **"Quitar serie"** quita la última si no está hecha y se deshabilita si está hecha o es la única. Las series extra llevan "extra".

### `SessionHeader` (spec 004 §6.1 y §6.2)

- Una fila: la flecha (botón de 44 × 44, nombre "Salir de la sesión", llama a `onExit`), el botón "Ejercicio 2 de 7" con chevron decorativo (`aria-expanded`, `aria-haspopup="dialog"`, sin `aria-label`: su nombre es el texto visible, WCAG 2.5.3) y `elapsed` tal cual llega. No sabe de rutas ni de `Clock`: `onNavigate`, `onExit` y el tiempo los cablea `app`. "Anterior" y "Siguiente" van en el pie de `SessionPage`.
- **Menú:** el botón abre un `Dialog` de `shared` con `placement="top"` y `dismissOnBackdrop`. Título `h2` y nombre accesible: `workout.name`. Resumen "N de M hechos" y, si hay ítem actual, "· 1 en curso" (`workoutProgress`, RN-TRN-21); es la descripción del diálogo (`describedBy`). Al abrir, el foco va a la fila del ejercicio que se ve (`initialFocus`), no a la primera.
- Un botón por ítem, en orden, con `data-state="done" | "current" | "pending"` (el de `workoutProgress().items`, como en "Hoy"): marca decorativa (✓ hecho, anillo en curso, número pendiente), nombre del ejercicio elegido y subtítulo: pendiente `formatTarget(item, metric)` ("2 × 6-10"), o "N de M series" si ya tiene alguna hecha (sin ✓); en curso "En curso · serie N"; hecho "N de N series" (con las extra; "1 de 1 serie"). El nombre accesible incluye el estado con texto oculto (`visually-hidden`) dentro del botón, sin `aria-label`: "Prensa de piernas, hecho, 2 de 2 series", "Dominadas, pendiente, 2 × 6-10"; en curso no lleva texto oculto, porque "En curso · serie N" ya lo dice. El ejercicio que se ve lleva `aria-current="step"` y su propio resaltado.
- Elegir un ítem cierra el menú y llama a `onNavigate`. Fondo o Escape lo cierran sin navegar; el foco vuelve al botón.
- Ya no tiene "Descartar sesión": el descarte vive en el aviso de salida de `app` (spec 004 §6.3).

### `RestTimer` (spec 009 §6.1, plan §6.6)

- Solo presentación: no sabe de reloj, store, sonido ni Wake Lock; el tic, los ajustes, los tonos, la región de estado y el foco los cablea `app`.
- Un `role="group"` cuyo nombre es su título (`aria-labelledby`), con `data-rest` y `data-phase="resting" | "ready"`.
- Fila 1: el título ("Descanso" en `resting`, "Ya puedes" en `ready`) y debajo el tiempo (`formatRestTime(remainingSeconds)`, cifras tabulares, sin región viva); a la derecha "Rango " + `formatRestRange(range)` en `--text-muted`.
- Fila 2: "−15 s" (U+2212), "+15 s" y "Saltar", botones del mismo ancho, ≥ 44 px de alto, con su texto visible como nombre accesible (sin `aria-label`). Llaman a `onShift(-15)`, `onShift(15)` y `onSkip()`.
- Por `data-phase`: en `resting`, título en `--text-muted` y fondo `--surface`; en `ready`, título en `--accent` y borde de 1 px en `--accent`. Sin colores nuevos, barra ni animaciones.

### Puertos que requiere (`application/ports.ts`)

```ts
export interface PrefillSuggestion {           // tipo propio de training
  weightKg: number | null; reps?: number; message: string; tone: 'up' | 'hold' | 'down' | 'neutral' | 'blocked';
}
export interface SuggestionProvider {
  getPrefill(exerciseId: ID, plannedSets: number): Promise<PrefillSuggestion | null>;   // plannedSets: las del ítem de hoy (RN-PRG-08)
}
export interface PainGate {
  hasPainEntry(workoutId: ID): Promise<boolean>;
}
```

Los implementan `progression` y `health`; los pasa `app/compose.ts` en `createTraining`. Hasta la fase 4, `compose` pasa un `SuggestionProvider` nulo (siempre `null`); después, uno que delega en `progression`, asignada tras crear `training`, para no crear un ciclo (spec 002 plan §6.2). `PainGate` es `health.painGate` desde la spec 005; `health` no depende de `training`, así que no hay ciclo.

El puerto `plan` (`PlanReader = Pick<PlanApi, 'getTodayPlan' | 'getExercises'>`) lo pasa también `compose`. Desde la spec 011 es el `plan` con el deload manual aplicado: su `getTodayPlan` devuelve la mitad de las series y RIR 4 cuando `progression` dice que hay un deload manual vigente (RN-PRG-23, RN-PLN-30). `training` no sabe del deload y su código no cambia; una sesión ya empezada conserva sus series.

## 5. Eventos

| Evento | Payload | Cuándo |
|---|---|---|
| `training/WorkoutStarted` | `{ workoutId, date }` | Tras crear el workout |
| `training/SetLogged` | `{ workoutId, setId, exerciseId, done }` | Tras guardar una serie |
| `training/WorkoutCompleted` | `{ workoutId, date, exerciseIds }` | Tras cerrar |
| `training/WorkoutDiscarded` | `{ workoutId }` | Tras descartar |

No escucha eventos. Los eventos se publican desde que un módulo los escuche (`WorkoutCompleted`, `progression`, fase 4); hasta entonces son diseño (spec 002, P-7).

## 6. Reglas de negocio

| ID | Regla | Origen |
|---|---|---|
| RN-TRN-01 | Solo puede haber un workout `in_progress`. `startWorkout` con uno activo devuelve `training/workout-already-active` y su id. Se comprueba en la misma transacción que crea el workout. Si aun así hubiera más de uno (dato roto), `getActiveWorkout` devuelve el de `startedAt` más reciente en lugar de lanzar, para que se puedan descartar uno por uno (P-2). | RF-19, decisión 9 |
| RN-TRN-02 | `startWorkout` crea `items` desde `plan.getTodayPlan(plannedFor)` y `plannedSets` series por ejercicio, con `weightKg` = prellenado de `SuggestionProvider` para el ejercicio y sus `plannedSets` (o `null`), `reps` y `rir` en `null`, `done: false` e `isExtra: false`. `name` es el nombre de la plantilla. El prellenado es defensivo: en `metric` `reps` o `time` el peso empieza en `null`, y una sugerencia que no cumple RN-TRN-04 se ignora (`null`), sin error, porque un fallo del proveedor nunca impide entrenar. IDs: primero el del workout y luego los de las series, en el orden de los ítems y de `setNumber`. | RF-10, RF-12, spec 002, decisión 7 |
| RN-TRN-03 | Cada cambio de una serie se persiste en una sola escritura antes de devolver (sin guardado global). | RF-13 |
| RN-TRN-04 | Para marcar `done`: `reps` no nulo; `weightKg` no nulo si `metric = 'weight'` (0 = peso corporal sin lastre). Con `metric: 'reps'` o `'time'`, `weightKg` es siempre `null`. Rangos: `0 ≤ reps ≤ 100` (`0 ≤ reps ≤ 600` segundos si `metric = 'time'`), `0 ≤ rir ≤ 10`, `0 ≤ weightKg ≤ 500`, salvo asistencia: en ejercicios `equipment: 'bodyweight'` con `metric: 'weight'` (Dominadas, Fondos), `−100 ≤ weightKg ≤ 500`, y un valor negativo es la ayuda de la máquina o la banda. `weightKg` múltiplo de 0.25; `reps` y `rir`, enteros. Valores no finitos se rechazan y `-0` se guarda como 0. `rir` puede quedar `null` al marcar. Al registrar (`logSet`), un campo omitido no cambia y `null` lo borra; se revisan los rangos de los valores no nulos y, si la serie ya está hecha, también lo obligatorio, para que una serie `done` siempre sea válida. Un fallo es `training/invalid-set-values` con `details: { field, reason }` del primer campo en el orden kg → reps → RIR, y no cambia lo guardado: `missing` (falta para marcar), `not-a-number`, `out-of-range` (fuera de los límites), `step` (peso no múltiplo de 0.25, o reps o RIR no enteros) y `not-allowed` (peso en `reps` o `time`, o negativo sin asistencia). | RF-11, spec 002, decisión 6 |
| RN-TRN-05 | Al marcar `done` se fija `completedAt = clock.now()`; al desmarcar se borra y los valores se conservan. | RF-11 |
| RN-TRN-06 | `finishWorkout` exige `painGate.hasPainEntry(workoutId)`; si no, `training/pain-required`. | RF-21 |
| RN-TRN-07 | `completed` y `discarded` son estados finales en v1: ninguna operación cambia sus series ni sus `notes`, y todas devuelven `training/workout-closed`. Un workout `discarded` no se recupera. Mientras está `in_progress` todo se puede editar, también las series ya hechas. | P-7, decisión 1 |
| RN-TRN-08 | `getExerciseHistory` devuelve solo workouts `completed` y series `done`, del más reciente al más antiguo (por `date` y, si coinciden, por `startedAt`). `before` es exclusivo (`date < before`); sin `limit`, todas. Las series van por `setNumber`, y `repRange` y `plannedSets` salen del ítem de ese ejercicio en ese workout. Un workout sin series hechas del ejercicio no aparece. `programWeek` es el del workout, también `null` (fuera del programa; spec 012). | RF-12, RF-31, decisión 9 |
| RN-TRN-09 | `date` del workout es el día local en que empezó, aunque termine después de medianoche. | ADR-0009 |
| RN-TRN-10 | `removeSet` solo aplica a series no hechas y nunca deja un ejercicio sin series; renumera `setNumber`. Si no aplica, `training/set-not-removable`. `addExtraSet` añade la serie `n + 1` con `isExtra: true` mientras `n < maxSets` (cuenta todas las series del ejercicio); si no, `training/max-sets-reached`. La serie nueva copia el `weightKg` de la última serie del ejercicio, con `reps` y `rir` en `null`. Renumerar conserva `isExtra`. | RF-16, RN-PLN-05, decisión 8 |
| RN-TRN-11 | Al marcar una serie como hecha, la serie `setNumber + 1` del mismo ejercicio, si no está hecha y su `weightKg` es `null`, recibe ese `weightKg`, en la misma transacción. Reps y RIR no se copian. | P-6, decisión 2 |
| RN-TRN-12 | Un `exerciseId` aparece en un solo ítem de un workout. Lo garantiza RN-PLN-15 (i); `startWorkout` lo comprueba y lanza si no se cumple (dato inconsistente, como RN-PLN-16). | Decisión 3 |
| RN-TRN-13 | `chooseExercise(workoutId, fromExerciseId, toExerciseId)`: `toExerciseId` debe estar en `options` del ítem (si no, `training/invalid-exercise-choice`) y ninguna serie del ítem puede estar hecha (si no, `training/item-has-done-sets`). En una transacción cambia `exerciseId` del ítem y de sus series, reinicia `weightKg` al prellenado del ejercicio nuevo con los `plannedSets` del ítem (defensivo, como RN-TRN-02) y `reps` y `rir` a `null`. Con `from == to` no cambia nada y devuelve ok. El ítem se lee antes de la transacción, para saber sus `plannedSets`; si el workout no existe (`training/workout-not-found`) o `from` no es de ningún ítem (lanza), no se pide la sugerencia. | RN-PLN-11, decisiones 3 y 8 |
| RN-TRN-14 | `startWorkout(date, { plannedFor })`: `plannedFor` (por defecto `date`) está en la misma semana ISO que `date` (`startOfIsoWeek` iguales; si no, `training/planned-date-out-of-week`) y su plan es `workout` (si no, `training/no-plan-today`). Orden: semana, plan del día y, dentro de la transacción, RN-TRN-01. La semana la comprueba el dominio; el plan del día, `application`. | Decisiones 4 y 7 |
| RN-TRN-16 | Si el `SuggestionProvider` rechaza, la sugerencia es `null` y el fallo se registra con `console.error`, al iniciar y al elegir una alternativa: un fallo del proveedor nunca impide entrenar. Al iniciar, las sugerencias se piden en paralelo. | Decisiones 7 y 9 |
| RN-TRN-17 | `getWorkoutView`: series por el `order` de su ítem y luego por `setNumber`; `exercises` con todas las `options` de todos los ítems. Si `plan` no devuelve alguno, lanza (dato inconsistente; la página muestra el error genérico). Un workout inexistente → `undefined`. | Spec 002 §7, decisión 9 |
| RN-TRN-18 | Un fallo del almacenamiento (la base lanza) es un error inesperado: la promesa rechaza, no se devuelve un `Result`, y lo muestra el aviso genérico (ADR-0010). Convertir `QuotaExceededError` en `data/storage-full` llega con el módulo `data` (fase 3). | ADR-0010, RN-PLN-21 |
| RN-TRN-19 | Hooks (`useWorkoutView`, `useActiveWorkout`, `useLastSession`, con `useLiveQuery`): devuelven `undefined` mientras cargan y mientras el resultado pertenece a otra clave (otro `id`, o otro ejercicio o fecha), y `null` si no existe; se actualizan solos al cambiar las tablas que leen (también las de `plan` en `useWorkoutView`); un error de la consulta se lanza en el render y lo captura el *error boundary* de la ruta. `useLastSession` es `getExerciseHistory(exerciseId, { before, limit: 1 })[0]`. | RN-PLN-26, spec 002 plan §6.4 |
| RN-TRN-20 | Tiempo restante de un workout `in_progress`: la fórmula de RN-PLN-27 **sin** los 600 s de calentamiento, contando solo las series no hechas (planificadas y extra) y 90 s por cada ítem con al menos una serie no hecha. Usa el ejercicio elegido de cada ítem (RN-TRN-13) y sus `restSeconds` y `metric`, de `WorkoutView.exercises`; las constantes son las de `plan`. Mismo redondeo. Sin series pendientes no hay estimación. No depende del reloj. Función pura del dominio. | Spec 003 |
| RN-TRN-21 | Avance de un workout `in_progress`: un ítem está **hecho** si todas sus series están hechas (también las extra). El ítem **actual** es el primero, por `order`, con una serie no hecha, y su serie actual es la de menor `setNumber` no hecha; si no hay ninguno, no hay ítem actual. Un ítem sin series cuenta como hecho (dato inconsistente; RN-TRN-10 lo impide, spec 003 §7). Con esta regla `/sesion/:workoutId` elige el ejercicio (spec 002 AC-4) y "Hoy" muestra "N de M ejercicios hechos" y "Vas en". Función pura del dominio. | Spec 003, spec 002 AC-4 |
| RN-TRN-22 | `finishWorkout(workoutId, { notes })`: lee `painGate.hasPainEntry` antes de su transacción (no puede esperar a `health` dentro) y el dominio comprueba, en este orden, que el workout esté `in_progress` (si no, `training/workout-closed`), que tenga al menos una serie hecha (si no, `training/nothing-done`) y que haya dolor (RN-TRN-06, si no, `training/pain-required`). Pasa a `completed`, fija `finishedAt = clock.now()` y guarda `notes` recortadas, o sin `notes` si quedan vacías; máximo 2000 caracteres tras recortar (si no, `training/notes-too-long`). Las series no hechas se conservan. **Dominio** (`finishWorkout(state, { notes, now, hasPain })` → `Result<{ changes, value: Workout }>`, como los demás cambios): el orden completo es cerrado → sin series hechas → sin dolor → notas largas, y solo se devuelve el primer error, con un mensaje que cita la regla. "Serie hecha" es cualquiera con `done`, también las extra. Las notas se recortan con `String.prototype.trim` y se cuentan en unidades UTF-16 (`length`, como el `maxlength` del campo); `undefined`, vacías o solo espacios → el workout **no tiene** la propiedad `notes`. `finishedAt` es `now` tal cual, aunque sea anterior a `startedAt` (el resumen lo deja en 0, RN-TRN-25). `changes` lleva solo el workout (`put` y `remove` vacíos). `checkFinishable(state)` hace las dos primeras comprobaciones y la usa el servicio para no preguntar al `PainGate` cuando no se puede cerrar. **Servicio** (contrato v1.22): lee el workout (si no existe, `training/workout-not-found`) y aplica `checkFinishable`, que devuelve su error **sin** preguntar al `PainGate`; luego `painGate.hasPainEntry` (si rechaza, la promesa rechaza, RN-TRN-18), `now = clock.now()` y `mutate`, que vuelve a comprobar todo dentro de la transacción (si otra pestaña cerró entre medias, `training/workout-closed`, AC-31). | RF-20, RF-23, spec 005 |
| RN-TRN-23 | Un día de pesas de la semana está **hecho** si existe un workout `completed` con `plannedFor` igual a ese día. `discarded` e `in_progress` no cuentan. | Spec 005 |
| RN-TRN-24 | `startWorkout` con un `plannedFor` que ya está hecho (RN-TRN-23) devuelve `training/already-done`. Se comprueba en la misma transacción que RN-TRN-01, después de él (`repository.createIfAllowed`, que devuelve `{ created: true } | { created: false; reason: 'active'; activeId } | { created: false; reason: 'done' }`): con uno activo gana `training/workout-already-active`. "Hecho" es un `completed` con el mismo `plannedFor`; uno `discarded` o `in_progress` de ese día no lo impide. `already-done` va sin `details`, con un mensaje que cita la regla. Dos `startWorkout` a la vez de un día ya hecho no crean nada. RN-TRN-27 añade una tercera razón (`reason: 'trained'`) después de `done`. | Spec 005 |
| RN-TRN-27 | `startWorkout(date, …)` con un workout `completed` cuyo `date` es igual a `date` devuelve `training/day-already-trained`: un día real tiene como máximo una sesión cerrada. Solo cuenta `date`, el día de inicio (RN-TRN-09); `plannedFor` y `finishedAt` no cuentan. `discarded` e `in_progress` no lo impiden. Se comprueba en la misma transacción que RN-TRN-01 y RN-TRN-24 (`repository.createIfAllowed`), en el orden activo → día del plan hecho (RN-TRN-24) → día ya entrenado; el resultado suma `{ created: false; reason: 'trained' }`. Así, con `plannedFor = date` sigue saliendo `already-done`. `day-already-trained` va sin `details`, con un mensaje que cita la regla. Dos `startWorkout` a la vez en un día ya entrenado no crean nada. `finishWorkout` no cambia: nunca hay dos `in_progress` (RN-TRN-01) y `date` se fija al crear, así que basta con comprobarlo al iniciar. Dos `completed` con el mismo `date` (datos anteriores a esta regla) se toleran y no se corrigen. | Spec 005b |
| RN-TRN-26 | `listWorkouts({ from, to })`: solo workouts `completed` con `from ≤ date ≤ to`, del más reciente al más antiguo (por `date` y luego `startedAt`, como RN-TRN-08). Para los días hechos de una semana basta su rango por `date`, porque `plannedFor` está en la misma semana ISO (RN-TRN-14). Usa el índice `date` con los límites incluidos: un `LocalDate` (`AAAA-MM-DD`, formato fijo) sí se compara como string; ADR-0009 solo lo prohíbe para `Instant`. Con `from > to`, `[]`. `startedAt` se compara con `compareInstants`. `useCompletedWorkouts(training, range)` sigue RN-TRN-19 con la clave `from|to`: `undefined` mientras carga o con el resultado de otro rango, y `[]` (nunca `null`) sin workouts. | Spec 005 plan §3 |
| RN-TRN-25 | Resumen de un workout (`workoutSummary(view, now)`): minutos = `floor(((finishedAt ?? now) − startedAt) / 60 s)`, nunca negativo, con `compareInstants` (ADR-0009). Un workout cerrado usa su `finishedAt` aunque llegue otro `now` (como dice la spec 005 §5); uno en curso, el `now` que recibe (el instante al abrir el Cierre). `setsDone` = series hechas, también las extra; `itemsWithDoneSets` = ítems con al menos una serie hecha de su ejercicio elegido; `itemCount` = total de ítems. Función pura del dominio (`domain/summary.ts`); recibe `{ workout, sets }`, así que sirve una `WorkoutView`. | RF-20, spec 005 |
| RN-TRN-28 | **Lista del historial:** para cada workout de `listWorkouts` (RN-TRN-26), en su orden, la consulta devuelve el workout y su resumen (RN-TRN-25, calculado con sus series). `listWorkoutHistory` pasa `now = workout.startedAt`: un `completed` siempre tiene `finishedAt` (RN-TRN-22) y el resultado es el mismo; un dato roto sin `finishedAt` muestra 0 min en vez de los minutos hasta abrir la lista, y la consulta no depende del reloj. Una sola consulta para toda la lista: `findCompletedStates` lee `workouts` (índice `status`) y `sets` (`anyOf` por `workoutId`) en una transacción `r` y los devuelve sin orden; el servicio ordena como RN-TRN-26 (el empate con el mismo `date` y `startedAt` queda sin definir, como allí). `useWorkoutHistory(training)` sigue RN-TRN-19 con la clave fija `'history'`: `undefined` solo mientras carga, `[]` (nunca `null`) sin sesiones, se actualiza al cerrar una sesión o al cambiar sus series, y lanza sus errores en el render. | RF-32, spec 006 |
| RN-TRN-29 | **Detalle del historial** (función pura del dominio sobre una `WorkoutView`): un elemento por ítem del workout, ordenados por su `order` (como RN-TRN-17, no por la posición en el arreglo), con el ejercicio elegido (`exerciseId`), el principal (`options[0]`) si es otro (no se valida que el elegido esté en `options`: lo garantiza RN-TRN-13), y sus series **hechas** de ese ejercicio ordenadas por `setNumber` (también las extra). Un ítem sin series hechas sale con la lista vacía. Las series no hechas, o hechas de un ejercicio que no es el elegido, no salen (RN-TRN-08); estas últimas no deberían existir, porque `chooseExercise` mueve las series y exige que no haya hechas (RN-TRN-13), y el filtro protege ante datos inconsistentes. Solo para workouts `completed`; para otro estado, `null`. | RF-32, spec 006 |
| RN-TRN-15 | `discardWorkout` pasa un workout `in_progress` a `discarded` y conserva sus series; no se borra nada ni se fija `finishedAt` (es del cierre). Los workouts `discarded` no aparecen en el historial (RN-TRN-08) ni cuentan para RN-TRN-01. | P-2, decisión 2 |

| RN-TRN-30 | **Respaldo de training** (`dataPort`: `name 'training'`, `version 1`, `order 20`). Formato `{ workouts, sets }`: todas las filas, en cualquier estado (`discarded` e `in_progress` también), tal como están guardadas. `validate`: esquema estricto de `Workout`, `WorkoutItem` y `SetLog` (los opcionales con `exactOptional`; un fallo es `training/invalid-backup` con `details: { rule: 'schema', issues }`), y después la función pura `checkTrainingBackup` (`domain/backup.ts`), que devuelve el primer fallo en este orden: IDs de `workouts` únicos (`rule: 'unique-workout-id'`), IDs de `sets` únicos (`'unique-set-id'`), cada serie con un `workoutId` del archivo (`'set-without-workout'`), como mucho un `in_progress` (`'one-active'`, RN-TRN-01); `details` lleva también el ID implicado. No comprueba RN-TRN-06 ni RN-TRN-27 (RN-DAT-12). `describe`: `provides.workout` = IDs de los workouts; `requires.exercise` = `exerciseId` y `options` de cada ítem y `exerciseId` de cada serie; `facts`: `completedWorkouts`, `doneSets` (hechas de los `completed`), `dateRange` (`date` mínima y máxima de los `completed`, como texto; `null` sin ninguno) y `hasActiveWorkout`. `current`: `completedWorkouts`, `hasActiveWorkout`, `firstCompletedDate` y `lastFinishedAt` (decisión 44). `importData` vacía las dos tablas y escribe con `bulkAdd`. **Casos de borde** (decisión 33): (a) el esquema valida solo la forma: `weightKg` número finito o `null` (negativo = asistencia), `reps` y `rir` enteros ≥ 0 o `null`, `setNumber`, `order`, `plannedSets` y `maxSets` enteros ≥ 1, rangos con `min ≤ max`; no aplica RN-TRN-04 (depende de la métrica y del paso); (b) no comprueba la coherencia por estado (`completed` sin `finishedAt`, `done` sin `completedAt`, notas más largas que RN-TRN-22) ni (c) series con el mismo número en el mismo ejercicio: son datos que la app tolera (RN-DAT-12); (d) las filas salen por `id` (UUIDv7: orden de creación); (e) `requires.exercise` sin repetidos, en orden de aparición: por workout, el `exerciseId` y las `options` de cada ítem, y al final los `exerciseId` de las series; (f) `details`: `{ rule, id }` en `unique-workout-id` y `unique-set-id`, `{ rule, setId, workoutId }` en `set-without-workout`, `{ rule, workoutIds }` en `one-active`; (g) `current()` lee los `completed` y los `in_progress` por el índice `status`, sin leer series; un `completed` sin `finishedAt` cuenta para `firstCompletedDate`, pero no para `lastFinishedAt`; `validate` con `fromVersion` distinto de 1 lanza; `exportData` e `importData` abren su propia transacción, que se anida en la de `data`. | RF-40, RF-41, spec 007 |
| RN-TRN-31 | **Filas del CSV de series** (`dataPort.seriesRows()`, spec 008): una `SeriesRow` (`shared.md` §2) por serie `done` de cada workout `completed`, ordenadas por `date` ascendente, luego `startedAt` ascendente (`compareInstants`, ADR-0009), luego el `order` del ítem cuyo `exerciseId` es el de la serie y luego `setNumber`. `date`, `week` (`programWeek`), `session` (`Workout.name`), `setNumber`, `weightKg`, `reps`, `rir` e `isExtra` salen tal como están guardados; `exercise` (nombre) y `metric` salen del ejercicio de la serie (`SetLog.exerciseId`, el que se usó, RN-PLN-11) leído con `plan.getExercises`; `completedAt` es `null` si la serie no lo tiene. Función pura `seriesRows(states, exercises)` en `domain/series.ts`; la lectura (`findCompletedStates` y una llamada a `getExercises`) va en `application/series.ts` y el puerto la expone. **Casos de borde** (spec 008 plan §6.4): (a) solo `completed` y `done`; (b) el `order` de una serie es el de su ítem, también en las extra; una serie sin ítem o con un ejercicio que `getExercises` no devuelve es un dato roto que la app no produce (RN-TRN-12, 13, RN-DAT-11) y la función lanza; (c) `getExercises` se llama una vez con los `exerciseId` de las series que salen, sin repetidos, y no se llama si no hay ninguna (resultado `[]`); (d) mismo `date` y mismo `startedAt`: por `id`; (e) sin redondear, sin quitar el signo de la asistencia y sin convertir segundos; (f) `exercises` es `readonly SeriesExercise[]` (`{ id, name, metric }`, §3), el `Exercise[]` de `getExercises` sin convertir; (g) el dato roto de (b) lanza un `Error` cuyo mensaje cita `RN-TRN-31` y los IDs de la serie y del ejercicio (no es un `Result`: la app no lo produce, ADR-0010); solo se comprueban las series que salen: una serie no hecha, o de un workout que no es `completed`, sin ítem o sin ejercicio, se ignora; (h) no modifica `states` ni `exercises`; (i) el orden de los IDs que recibe `getExercises` no es parte del contrato; (j) si `findCompletedStates` o `getExercises` rechazan, `seriesRows()` rechaza con ese mismo error, sin envolverlo y sin filas a medias (ADR-0010). Solo lectura. | RF-40, spec 008 |
| RN-TRN-32 | **Descanso derivado:** en un workout `in_progress`, la serie de referencia es la serie hecha (`done`) con el `completedAt` más reciente (`compareInstants`). Si dos coinciden, gana la del ítem con mayor `order` y luego la de mayor `setNumber`. El rango es el `restSeconds` del `exerciseId` de su ítem. Con `offset` = la suma de los ajustes (RN-TRN-34), `minAt = completedAt + min + offset` y `maxAt = completedAt + max + offset`. **No hay descanso** si no hay series hechas, si no queda ninguna serie sin hacer en el workout (planificadas o extra), si `now ≥ maxAt` o si se saltó el descanso de esa serie. Si el reloj retrocedió (`now < completedAt`), se usa `now = completedAt`. Es una función pura del dominio: `now` y los ajustes entran como parámetros (P-5), y no guarda nada. **Casos de borde** (decisión 40): (a) una serie hecha sin `completedAt` (dato que RN-TRN-30 (b) tolera) no puede ser la de referencia, pero tampoco cuenta como pendiente; no lanza; (b) una serie hecha sin ítem en el workout es un dato roto que la app no produce (RN-TRN-12): `restOf` lanza un `Error` cuyo mensaje cita `RN-TRN-32` y el ID de la serie, solo si esa serie es la de referencia o empata con ella en `completedAt`; si no compite, se ignora; (c) `restTimer` lanza por un ejercicio que falta en la vista solo cuando necesita el rango, es decir, cuando hay serie de referencia (también si `now ≥ maxAt`); sin series hechas, sin pendientes o con el workout fuera de `in_progress` devuelve `null` sin leer `exercises`. | Spec 009 |
| RN-TRN-33 | **Fases:** `resting` mientras `now < minAt`, con el tiempo restante hasta `minAt`; `ready` mientras `minAt ≤ now < maxAt`, con el tiempo restante hasta `maxAt`. El tiempo se muestra en segundos enteros redondeados hacia arriba (al marcar se ve "2:00", no "1:59"), con formato `m:ss`. El rango se muestra como `m:ss–m:ss` del `restSeconds` sin ajustes ("Rango 2:00–3:00"). | Spec 009 |
| RN-TRN-34 | **Ajustes:** "+15 s" y "−15 s" suman o restan 15 s al `offset`, que mueve los dos extremos a la vez. Un ajuste vale solo para la serie de referencia en la que se hizo: si esta cambia (se marca otra serie o se desmarca la de referencia), el `offset` vuelve a 0 y el descanso saltado se olvida. Un "−15 s" que deja `maxAt ≤ now` termina el descanso. "Saltar" termina el descanso de esa serie. Los ajustes viven solo en memoria (Zustand) y se pierden al recargar. | Spec 009 |
| RN-TRN-35 | **Aviso:** un tono al pasar de `resting` a `ready` y dos tonos al llegar a `maxAt`, solo cuando el cruce ocurre con el paso del tiempo **y** la app estuvo en primer plano desde la fase anterior. Un cambio de fase causado por un control, al cargar la página o al volver a primer plano no suena; en esos casos se toma la fase actual en silencio. Los cambios a `ready` y el fin por tiempo se anuncian en una región `role="status"` ("Ya puedes hacer la siguiente serie.", "Descanso terminado."); el número que cambia cada segundo no se anuncia. El tono se genera con Web Audio (sin archivos de audio), y el contexto se activa con el toque que marca la serie (requisito de iOS). | Spec 009 |

## 7. Errores

`training/workout-not-found`, `training/workout-already-active`, `training/workout-closed`, `training/set-not-found`, `training/invalid-set-values`, `training/pain-required`, `training/no-plan-today`, `training/planned-date-out-of-week`, `training/max-sets-reached`, `training/set-not-removable`, `training/invalid-exercise-choice`, `training/item-has-done-sets`, `training/nothing-done`, `training/notes-too-long`, `training/already-done`, `training/day-already-trained`, `training/invalid-backup`.

## 8. Pruebas de contrato

- Iniciar → registrar 3 series → recargar (nueva instancia con la misma base) → `getActiveWorkout` devuelve el workout y las 3 series (QS-03).
- RN-TRN-01: segundo `startWorkout` falla con el id del activo; dos llamadas concurrentes → un solo workout.
- RN-TRN-02: semana 1, Full body A → 7 ítems en orden, Prensa con 2 series vacías; con `SuggestionProvider` falso, el peso prellenado es el sugerido.
- RN-TRN-04: cada límite de rango, peso no múltiplo de 0.25, no finito, negativo fuera de Dominadas y Fondos, y `weightKg` no nulo con `metric: 'reps'` → `training/invalid-set-values`; 0 kg y −20 kg en Dominadas se aceptan.
- RN-TRN-06: `finishWorkout` sin dolor falla; con `PainGate` falso en memoria que devuelve `true` funciona (publicar `WorkoutCompleted` llega con la fase 4).
- RN-TRN-22: cerrado → `workout-closed` antes que todo; sin series hechas → `nothing-done` antes de preguntar al `PainGate`; notas recortadas, vacías → sin `notes`, 2001 caracteres → `notes-too-long`; las series no hechas siguen.
- RN-TRN-22 (dominio, contrato v1.21): `completed` y `discarded` → `workout-closed`, también sin series ni dolor; solo una serie extra hecha basta; sin dolor con notas largas → `pain-required`; 2000 caracteres tras recortar se aceptan y 2001 no, aunque con espacios alrededor midan más; `"  Buena sesión  "` → `"Buena sesión"`; `undefined`, `""` y `"   "` → sin la propiedad `notes`; `finishedAt` es `now` aunque sea anterior a `startedAt`; `changes` solo con el workout; `checkFinishable` da los dos primeros errores y `ok` en curso con una serie hecha; los mensajes citan `RN-TRN-22` o `RN-TRN-07`.
- RN-TRN-23: `completed` con `plannedFor` del viernes hecho el miércoles marca el viernes; `discarded` e `in_progress` no marcan.
- RN-TRN-24: iniciar un día ya hecho → `already-done`; con uno activo, gana `workout-already-active`.
- RN-TRN-27: con un `completed` de `date` miércoles, iniciar otro día del plan ese miércoles → `day-already-trained` sin crear nada; el mismo `plannedFor` → `already-done`; con uno activo gana `workout-already-active`; un `discarded` ese día no lo impide; un `completed` de otro `date` (aunque su `plannedFor` sea ese día o su `finishedAt` caiga ese día) no lo impide; dos `startWorkout` concurrentes en un día ya entrenado → ninguno crea.
- RN-TRN-25: 52 min 59 s → 52; reloj hacia atrás → 0; parcial → 3 de 7 ítems y 5 series; con `finishedAt` usa ese y no `now`; offsets distintos entre `startedAt` y `now` se restan como instantes; una serie extra hecha cuenta; una serie hecha de un ejercicio que no es el elegido del ítem no marca el ítem.
- RN-TRN-26: `in_progress` y `discarded` no salen; límites del rango incluidos; orden.
- Servicio y repositorio (contrato v1.22): `finishWorkout` inexistente → `workout-not-found`; cerrado o sin series hechas → su error sin llamar al `PainGate`; un `PainGate` que rechaza hace rechazar; con dolor → `completed`, guardado, con `finishedAt` del reloj y las notas; otra pestaña que cierra entre la lectura y la transacción → `workout-closed`; `listWorkouts` con `from > to` → `[]`, días fuera del rango no salen, dos del mismo día por `startedAt` con offsets distintos; `startWorkout` de un día con un `discarded` sí crea; dos `startWorkout` concurrentes de un día ya hecho → ninguno crea; `useCompletedWorkouts` → `undefined`, luego `[]`, se actualiza al cerrar y nunca devuelve el resultado de otro rango.
- RN-TRN-07: tras descartar, cada operación de escritura → `training/workout-closed`.
- RN-TRN-08: series no hechas y workouts descartados no aparecen en el historial; `programWeek` es el del workout, con número y con `null` (caso (t) del plan de la spec 012).
- RN-TRN-10: quitar una serie hecha o la única → `training/set-not-removable`; renumeración; extra hasta `maxSets`.
- RN-TRN-11: la siguiente vacía hereda el peso; con peso o hecha no cambia; la última serie no afecta a nadie.
- RN-TRN-12: un plan con el mismo ejercicio en dos ítems → `startWorkout` lanza.
- RN-TRN-13: cambio válido, ida y vuelta; fuera de `options`; con una serie hecha.
- RN-TRN-14: otro día de la semana (pasado y futuro), otra semana y un día de cardio.
- P-1: iniciar cada plantilla del seed y elegir cada alternativa → ningún ejercicio `high`.
- RN-TRN-20: Full body A de la semana 1 sin series hechas → 40 min; con Prensa completa y la 1.ª de Press de banca hecha → 25 min; todo hecho → sin estimación; una serie extra pendiente suma.
- RN-TRN-21: ítem con una serie extra sin hacer no está hecho; ítem sin series cuenta como hecho; ítem actual y su serie; todo hecho → sin ítem actual.

## 9. Trazabilidad

RF-10 a RF-17, RF-18 (solo durante el descanso, spec 009), RF-19 a RF-21, RF-23, RF-32, RF-40 y RF-41 (`dataPort`, spec 007; CSV de series, spec 008).

## 10. Decisiones (17-nov-2026)

1. **Workouts cerrados inmutables (pregunta 6, contrato v1.1):** sin excepción para las notas, que no tienen operación de edición ni pantalla hasta Historial (v1.0). Riesgo aceptado: un error de dedo en una serie cerrada queda en la gráfica (RF-31) y la exportación; la progresión se corrige sola en la siguiente sesión porque usa la más reciente. Corregir workouts cerrados llega en v1.1 con su propia spec y un evento para que `progression` recalcule (RN-TRN-07).
2. **Spec 002, fase 2 (contrato v1.2):** la sesión solo se descarta en esta fase (RN-TRN-15) y `finishWorkout` llega en la fase 3; `SuggestionProvider` nulo y herencia del peso (RN-TRN-11); sin `bus` hasta que alguien escuche; métricas `reps` y `time`, y asistencia con peso negativo (RN-TRN-04); extras hasta `maxSets` (RN-TRN-10).
3. **Alternativas (spec 002, decisión 4):** `WorkoutItem.options`, un ejercicio por workout (RN-TRN-12) y cambio solo sin series hechas (RN-TRN-13).
4. **Otra sesión de esta semana (spec 002, decisión 5):** `Workout.plannedFor` y RN-TRN-14.
5. **Plan de la spec 002 (contrato v1.3):** sin `configureTraining` (puertos en `createTraining`), `trainingStores`, `TrainingErrorCode` con `details` tipados, `WorkoutView` y `getWorkoutView`, hooks con la API como parámetro (`useWorkoutView` reemplaza a `useWorkout`) y `describeError` en los componentes. Las operaciones de la fase 3 salen de `TrainingApi` hasta implementarse.
6. **Valores de una serie, antes de T4 (contrato v1.4):** `parseNumber` acepta espacios, signo, dígitos y un separador decimal (`,` o `.`); `""` → `null` y cualquier otro texto → `NaN`. `reps` y `rir` enteros; `logSet` parcial; una serie hecha siempre es válida; motivos y orden de los errores en RN-TRN-04. Funciones del dominio: `parseNumber(text)` (`".5"` → 0.5) y `checkSetValues(values, exercise, { forDone })`, que devuelve los valores normalizados.
7. **Creación del workout, antes de T6 (contrato v1.5):** orden de las comprobaciones de `startWorkout` (RN-TRN-14), orden de los IDs y prellenado defensivo (RN-TRN-02). Funciones del dominio: `checkPlannedFor(date, plannedFor)` y `createWorkout({ session, date, plannedFor, now, ids, exercises, prefill })`, que lanza si falta un ejercicio en `exercises` o si se repite uno (RN-TRN-12).
8. **Cambios del workout, antes de T8 (contrato v1.6):** la serie extra copia el peso de la última (RN-TRN-10); `chooseExercise` con `from == to` no cambia nada y al cambiar reinicia todos los valores de las series (RN-TRN-13); descartar no fija `finishedAt` (RN-TRN-15). RN-TRN-07 se comprueba antes que cualquier otro error, y RN-TRN-11 solo actúa al marcar. Un `exerciseId` que no es de ningún ítem (`addExtraSet`, `from` de `chooseExercise`) es un bug y lanza, como RN-PLN-16. Funciones del dominio: reciben `{ workout, sets }` y devuelven `Result<{ changes, value }>` con `changes = { workout?, put, remove }`.
9. **Servicio, antes de T10 (contrato v1.7):** un proveedor que falla cuenta como `null` (RN-TRN-16); orden y contenido de `getWorkoutView` (RN-TRN-17) y de `getExerciseHistory` (RN-TRN-08); varios `in_progress` → el más reciente (RN-TRN-01); un workout o una serie inexistentes → `training/workout-not-found` o `training/set-not-found`. `maxSets` sale de `template.items` emparejando por `order`. `logSet` y `toggleSetDone` leen el workout para pedir a `plan` todas sus `options` y aplican el cambio en `mutate`, que vuelve a leer.
10. **Almacenamiento, antes de T12 (contrato v1.8):** un fallo de la base rechaza la promesa (RN-TRN-18), como en `plan`.
11. **Hooks, antes de T14 (contrato v1.9):** RN-TRN-19, el mismo patrón que RN-PLN-26 con `null` para "no existe".
12. **Textos de error, T15 (contrato v1.10):** `describeError` recibe `SetErrorContext` (métrica y asistencia) para que `app` elija el texto de `invalid-set-values`; los textos viven en `app/errors/messages.ts` (ADR-0010).
13. **`SetTable`, antes de T18 (contrato v1.11):** formato de "anterior", check nativo, interruptor de asistencia que invierte el signo de las series no hechas, "Quitar serie" sobre la última y borradores que conservan lo escrito con foco o error.
14. **`SessionHeader`, antes de T19 (contrato v1.12):** `Workout.name` guarda el nombre de la plantilla en la instantánea (RN-TRN-02), sin migración porque `workouts` aún no está en producción; el encabezado recibe callbacks en vez de rutas, y "Anterior"/"Siguiente" viven en el pie de la página.
15. **`SessionHeader` en T22 (contrato v1.13):** el nombre de la sesión deja de ser `h1`, porque spec 002 §6 reserva el `h1` para el ejercicio.
16. **Asistencia solo en el peso, T26 (contrato v1.14):** en el iPhone las reps y el RIR aparecían con signo menos al activar la asistencia. Lo guardado era correcto (RN-TRN-04 rechaza negativos); el error estaba solo en lo que se mostraba, y la redacción de "cada campo" se precisa.
17. **Spec 003, rediseño de "Hoy" (contrato v1.15):** tiempo restante (RN-TRN-20) y avance de la sesión en curso (RN-TRN-21), que pasa al dominio desde `app/pages` (hoy `firstPending` en `SessionPage`). La forma exacta de la API la fija el plan técnico.
18. **Plan de la spec 003 (contrato v1.16):** `getActiveWorkoutView` y `useActiveWorkoutView` para D2; `workoutProgress(view)` exportado, con `progressOf` puro en el dominio que recibe el tiempo por serie (el dominio no importa `plan`, architecture §5.2); `SessionPage` usa `current` en lugar de su `firstPending`. `useActiveWorkout` se queda para `UpdatePrompt` y `DayPreviewPage`.
19. **Review del punto A de la spec 003 (contrato v1.17):** RN-TRN-21 dice explícitamente que un ítem sin series cuenta como hecho, como ya pedía spec 003 §7; antes solo lo decía la spec.
20. **Plan de la spec 004, rediseño de la sesión activa (contrato v1.18):** `SessionHeader` en una fila con menú flotante (`Dialog` de `shared`), `elapsed` y `onExit` en lugar de `onDiscard`; `SetTable` con "Seg", pistas de reps y RIR y serie actual; `formatRange`, `formatTarget` y `formatSetCount` exportados porque `training/ui` no puede importar `plan` (architecture §5.2). Sin reglas nuevas.
21. **Spec 005, Cierre (contrato v1.19):** `finishWorkout`, `getWorkoutSummary` y `listWorkouts` entran en `TrainingApi`, con `painGate` en `createTraining`. Sin series hechas no se cierra (RN-TRN-22); el día hecho cuenta por `plannedFor` (RN-TRN-23) y no se repite (RN-TRN-24); resumen en RN-TRN-25, con `WorkoutSummary` renombrado para que coincida. `WorkoutCompleted` se sigue sin publicar hasta la fase 4.
22. **Plan de la spec 005 (contrato v1.20):** `getWorkoutSummary(id)` se reemplaza por la función pura `workoutSummary(view, now)` (el Cierre y "Hoy" ya tienen la vista); `listWorkouts` con rango obligatorio y solo `completed` (RN-TRN-26), con su hook `useCompletedWorkouts`; `PainGate` se lee antes de la transacción (RN-TRN-22); RN-TRN-24 en `createIfAllowed`, la transacción de RN-TRN-01. Sin índice nuevo.
23. **Dominio del cierre, antes de T9 de la spec 005 (contrato v1.21, 18-nov-2026):** `finishWorkout` devuelve un cambio como los demás, con el orden cerrado → sin series → sin dolor → notas; notas con `trim` y medidas en UTF-16 como `maxlength`, vacías sin propiedad; `finishedAt = now` tal cual; `checkFinishable` para no preguntar al `PainGate` cuando no se puede cerrar (RN-TRN-22). `workoutSummary` usa `finishedAt ?? now`, como la spec 005 §5 (el contrato decía que lo elegía quien llama), y vive en el dominio (RN-TRN-25).
24. **Servicio y almacenamiento del cierre, antes de T11 de la spec 005 (contrato v1.22, 18-nov-2026):** `finishWorkout` no pregunta al `PainGate` si no se puede cerrar y vuelve a comprobar dentro de la transacción (RN-TRN-22); `createIfAllowed` y su resultado, con `active` antes que `done` (RN-TRN-24); `listWorkouts` por el índice `date` con `LocalDate` como string (RN-TRN-26); `useCompletedWorkouts` con clave `from|to` y `[]` en vez de `null`; `painGate` obligatorio en `createTraining`. Los textos de los cuatro errores nuevos entraron en T10, porque el mapa de `app` exige uno por código para compilar.
25. **Spec 005b, una sola sesión cerrada por día (contrato v1.23, 19-nov-2026):** pregunta 9 del handoff. RN-TRN-27 y el error `training/day-already-trained`; `createIfAllowed` suma la razón `trained`, después de `active` y `done`. Solo cuenta `date`; se bloquea al iniciar y no al cerrar. Sin API ni índice nuevos: la interfaz sabe si ya se entrenó hoy con `useCompletedWorkouts` (RN-TRN-26, que filtra por `date`). Los dos `completed` del 18-nov en el iPhone se toleran.
26. **Spec 006, historial (contrato v1.24, 19-nov-2026):** RN-TRN-28 (lista con resumen en una consulta) y RN-TRN-29 (detalle: series hechas del ejercicio elegido por ítem, ítems sin series incluidos, solo `completed`). Sin índice ni migración. Los nombres de la API los fija el plan técnico de la spec 006.
27. **Plan de la spec 006 (contrato v1.25, 19-nov-2026):** `listWorkoutHistory()` sin rango (todos los `completed`, índice `status`, dos lecturas en una transacción `r` con `findCompletedStates`), con su hook `useWorkoutHistory`; `historyDetail` puro en `domain/history.ts`; `formatDoneSet` exportado para la línea de cada serie. `listWorkouts(range)` no cambia.
28. **Casos de borde de RN-TRN-29, antes de T6 de la spec 006 (contrato v1.26, 19-nov-2026):** los ítems del detalle van por `order`, como RN-TRN-17, y no por la posición en el arreglo; `replaces` no valida que el elegido esté en `options`; el filtro por ejercicio elegido protege ante datos inconsistentes.
29. **Casos de borde de RN-TRN-28, antes de T8 de la spec 006 (contrato v1.27, 19-nov-2026):** el resumen de la lista recibe `now = startedAt` en vez de `clock.now()` (mismo resultado con `finishedAt`; 0 min con un dato roto, y la consulta no depende del reloj); `findCompletedStates` lee las dos tablas en una transacción `r` y sin orden; `useWorkoutHistory` con clave fija y `[]` sin sesiones.
30. **`formatDoneSet`, antes de T10 de la spec 006 (contrato v1.28, 19-nov-2026):** una serie hecha puede no tener RIR (RN-TRN-04: `rir` puede quedar `null` al marcar); entonces la línea omite " · RIR" ("100 × 10") en vez de mostrar "RIR null".
31. **Spec 007, respaldo (contrato v1.29, 19-nov-2026):** `dataPort` entra en `TrainingApi`. Exporta `workouts` y `sets` completos, en cualquier estado (también `discarded` e `in_progress`), tal como están guardados. Al importar valida el esquema, IDs únicos, que cada serie pertenezca a un workout del archivo, que cada ejercicio (ítems y series) esté en el plan del archivo (RN-DAT-11) y como mucho un `in_progress` (RN-TRN-01). No comprueba RN-TRN-27 ni RN-TRN-06 (RN-DAT-12: datos que la app tolera). Importar reemplaza las dos tablas. La forma de sus datos y su versión las fija el plan técnico de la spec 007.
32. **Plan de la spec 007 (contrato v1.30, 19-nov-2026):** RN-TRN-30 y el código `training/invalid-backup`. Las reglas del archivo son una función pura del dominio, con pruebas primero; las referencias al plan no las comprueba `training`, sino `data` con `describe` (RN-DAT-11), porque `training` no ve el plan del archivo.
33. **Casos de borde de RN-TRN-30, antes de T7 de la spec 007 (contrato v1.31, 19-nov-2026):** solo la forma de los valores (sin RN-TRN-04); sin coherencia por estado ni números de serie repetidos (RN-DAT-12); filas por `id`; `requires.exercise` sin repetidos y en orden de aparición; `details` por regla; `current()` por el índice `status`; solo `fromVersion` 1; transacciones propias que se anidan, como `plan`.
34. **Plan de la spec 008 (contrato v1.32, 20-nov-2026):** RN-TRN-31: el `dataPort` gana `seriesRows()`, que da las filas del CSV de series ya ordenadas y con el nombre y la `metric` del ejercicio, leídos de `plan` (`training` es el único que puede leer `plan` y sus series). El formato del archivo y su versión son de `data` (RN-DAT-14). Las filas son una función pura del dominio, con pruebas primero. Sin cambios en el respaldo JSON (la versión del puerto sigue en 1).
35. **Casos de borde de RN-TRN-31, antes de T2 de la spec 008 (contrato v1.33, 20-nov-2026):** (f) `SeriesExercise` en el dominio, como `ExerciseFacts`, porque el dominio no importa `plan`; (g) los datos rotos lanzan citando la regla y solo se comprueban las series que salen, coherente con (c), que solo pide esos ejercicios; (h) la función no modifica su entrada.
36. **Casos de borde de la lectura de RN-TRN-31, antes de T6 de la spec 008 (contrato v1.34, 20-nov-2026):** (i) el orden de los IDs que recibe `getExercises` queda libre, porque a `plan` no le importa y así la implementación no se ata a uno; (j) un rechazo de la lectura de `training` o de `plan` llega tal cual a quien llama (ADR-0010).
37. **Spec 009, temporizador de descanso (contrato v1.35, 20-nov-2026):** RN-TRN-32 a 35. El descanso se calcula de la última serie hecha (`completedAt` + `restSeconds`) y no se guarda: sin tablas ni migración. Los ajustes (−15 s, +15 s, Saltar) viven en memoria y se pierden al recargar. Termina en el máximo; un tono al mínimo y dos al máximo, solo por el paso del tiempo y con la app en primer plano. Wake Lock solo durante el descanso. La firma de la función del dominio y de `RestTimer` las fija el plan.
38. **Plan de la spec 009 (contrato v1.36, 20-nov-2026):** `restOf(state, restSeconds, now, adjustment)` pura en `domain/rest.ts`, y `restTimer(view, now, adjustment)` pública en `application/rest.ts`, como `progressOf` y `workoutProgress`. El ajuste lleva el `setId` de su serie: si no es la de referencia, se ignora, así que el reinicio de RN-TRN-34 es puro y el store de `app` no vigila la vista. `restSignal(prev, next, byTime)` pura (RN-TRN-35): 1 tono al pasar a `ready` y 2 al terminar, solo con `byTime`; el paso a `ready` sin `byTime` (control o vuelta a primer plano) se anuncia sin tono; con `min = max` el fin por tiempo da 2 tonos. `RestTimer` es solo presentación; los ajustes (Zustand), el sonido (Web Audio), el Wake Lock y el foco viven en `app`. Casos de borde en el plan §6.1.
39. **Fin de la numeración (21-nov-2026):** el contrato deja de llevar número de versión (último: v1.36); el historial es git (`docs/README.md`, "Versiones y registro de cambios"; retro X-1).
40. **Spec 009 T1 (12-dic-2026):** casos de borde de RN-TRN-32, aprobados por el dueño del producto antes de las pruebas: serie hecha sin `completedAt` (no es referencia ni pendiente), serie hecha sin ítem (lanza si compite por la referencia) y cuándo lanza `restTimer` por un ejercicio que falta en la vista (solo si necesita el rango).
41. **Plan de la spec 010 (13-dic-2026):** `ExerciseSession` gana `plannedSets`, del ítem del ejercicio en ese workout (RN-TRN-08). `progression` lo necesita para "todas las series planificadas" (RN-PRG-06) y para "N × M" en sus mensajes. Es aditivo: "Anterior" y `useLastSession` no cambian.
42. **Plan de la spec 012 (14-dic-2026):** `ExerciseSession` gana `programWeek`, copiado del workout (RN-TRN-08), para que `progression` agrupe la mejor serie por semana del programa (RN-PRG-25). Sin índice nuevo: `getExerciseHistory` ya lee el workout de cada sesión. Se descartó una consulta nueva para "Progreso", que repetiría `getExerciseHistory`.
43. **Plan de la spec 010b (21-dic-2026):** `SuggestionProvider.getPrefill` recibe también los `plannedSets` del ítem, para que `progression` no suba el peso el día que suben las series (RN-PRG-08). `startWorkout` envía los del plan de hoy y `chooseExercise`, los del ítem, que lee antes de su transacción: es una instantánea que no cambia. Las series extra añadidas hoy no cuentan.
44. **Plan de la spec 014 (22-dic-2026):** el puerto de respaldo (RN-TRN-30) gana `initialData()` = `{ workouts: [], sets: [] }` (RN-DAT-07), y su `current()` da también `firstCompletedDate` (el menor `date` de los `completed`) y `lastFinishedAt` (el `finishedAt` más reciente con `compareInstants`), `null` sin ninguno (RN-DAT-06). El formato y la versión del respaldo no cambian.
