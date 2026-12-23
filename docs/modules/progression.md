# Contrato del módulo `progression`

**Depende de:** `training`, `plan`, `health` (API), `shared` · **Lo usan:** `app`, `training` (vía puerto `SuggestionProvider`)

## 1. Responsabilidad

Calcula qué cargar la próxima vez en cada ejercicio, cuándo sugerir deload, la mejor serie de cada semana del programa (pantalla "Progreso", spec 012) y el volumen semanal por músculo. Las sugerencias se **calculan al leerlas** desde el historial de `training` y el dolor de `health`; no se guardan (spec 010, decisión 12); el estado de deload, también (spec 011). Lo único que guarda es el deload manual (spec 011) y los incrementos (spec 014), en la misma fila.

**Pruebas primero** (P-5): cada regla RN-PRG se implementa después de su prueba.

## 2. Datos propios

| Tabla | Clave e índices | Contenido |
|---|---|---|
| `progressionSettings` | `id` (`'singleton'`) | Deload manual (spec 011); incrementos por equipo y paso de asistencia (spec 014) |

```ts
interface ProgressionSettings {
  id: 'singleton';
  manualDeloadFrom?: LocalDate;              // RN-PRG-22; sin el campo = sin deload manual (spec 011)
  steps?: ProgressionSteps;                  // RN-PRG-28; sin el campo = DEFAULT_STEPS (spec 014)
}
```

Una tabla vacía es lo mismo que una fila sin campos. Cada operación cambia solo su campo y conserva el otro: activar, terminar y `moveStep` leen y escriben la fila en una transacción. El primer `moveStep` guarda los seis pasos. El paso de 1 kg de las mancuernas ligeras (RN-PRG-18) sigue siendo una constante del dominio. Añadir `steps` no cambia el esquema de Dexie.

## 3. Modelo de dominio

```ts
type SuggestionKind =
  | 'first_time'     // sin historial
  | 'increase' | 'hold' | 'decrease'
  | 'add_rep'        // métrica reps o time: +1 rep o +5 s por serie (RN-PRG-12)
  | 'deload'
  | 'blocked';       // bandera roja o dolor en alerta

interface Suggestion {
  exerciseId: ID;
  kind: SuggestionKind;
  targetWeightKg: number | null;
  targetReps: [number, number] | null;
  targetRir: [number, number] | null;
  message: string;                  // en español, listo para mostrar: el texto completo de RN-PRG-17
  headline: string;                 // la acción, para el banner: "Sube a 62.5 kg." ("Primera vez" en first_time)
  detail: string | null;            // el motivo: el resto de message; null si no hay
  reason: { basedOnWorkoutId: ID | null; ruleId: string };   // p. ej. 'RN-PRG-01'
  computedAt: Instant;
}

type DeloadActiveReason = 'scheduled' | 'manual';
type DeloadRecommendedReason = 'stalled_3_weeks' | 'pain_2_sessions';

interface DeloadStatus {                       // RN-PRG-20
  active: boolean;
  activeReasons: DeloadActiveReason[];         // en ese orden
  recommended: boolean;                        // nunca true con active ni con un manual upcoming
  recommendedReasons: DeloadRecommendedReason[];   // en ese orden
  manual: { from: LocalDate; to: LocalDate; state: 'current' | 'upcoming' } | null; // null: sin deload manual o vencido
}

interface WeeklyVolume { weekStart: LocalDate; byMuscle: Record<MuscleGroup, number> }  // series efectivas
```

El núcleo es una función pura (firma del plan de la spec 010 §6.1). El dominio no importa `training`, `plan` ni `health`: define la forma mínima de su entrada y `application` la arma con lo que devuelven sus API.

```ts
// domain/suggest.ts
interface SessionSet { weightKg: number | null; reps: number | null; rir: number | null; isExtra: boolean }
interface SessionInput {
  workoutId: ID;
  repRange: [number, number];       // el de esa sesión (RN-PRG-15)
  plannedSets: number;
  sets: readonly SessionSet[];      // solo las hechas, por setNumber
}
type StepKg = 1 | 1.25 | 2 | 2.5 | 5 | 10;      // STEP_OPTIONS, en este orden (RN-PRG-28)
type StepName = Equipment | 'assistance';      // 'bodyweight' es el lastre
interface ProgressionSteps {        // de Ajustes; por defecto DEFAULT_STEPS (spec 014)
  incrementsKg: Record<Equipment, StepKg>;
  assistanceStepKg: StepKg;
}

function suggest(input: {
  exercise: { id: ID; equipment: Equipment; metric: 'weight' | 'reps' | 'time'; lumbarRisk: LumbarRisk };
  history: readonly SessionInput[];          // más reciente primero; application pide hasta 5
  pain: {
    lastSessionLevel: number | null;         // dolor de history[0]; null = sin entrada
    latest: { level: number; redFlags: readonly string[] } | null;  // PainSummary.latest (RN-PRG-01)
    threshold: number;
  };
  steps: ProgressionSteps;
  deload: boolean;                           // deload activo (RN-PRG-02, 20); la API lo calcula desde la spec 011
  plannedSetsToday: number | null;           // RN-PRG-08; null = lectura sin sesión asociada
  now: Instant;
}): Suggestion;
```

El estado de deload (plan de la spec 011 §6.1) son funciones puras en `domain/deload.ts`. `isStalled` va aparte de `deloadStatus` porque es la única que necesita historial.

```ts
interface PrimarySession {                     // una sesión de un ejercicio isPrimary
  exerciseId: ID;
  metric: 'weight' | 'reps' | 'time';
  date: LocalDate;                             // Workout.date (RN-TRN-09)
  sets: readonly { weightKg: number | null; reps: number | null }[];  // hechas, también extras
}

function manualWindow(from: LocalDate): { from: LocalDate; to: LocalDate };   // to = from + 6 (RN-PRG-22)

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
  painOverThreshold2x: boolean;                // PainSummary.overThresholdTwice
}): DeloadStatus;
```

La mejor serie (plan de la spec 012 §6.1) es una comparación sola en `domain/best-set.ts`, que usan el estancamiento (RN-PRG-21) y el progreso por semana (RN-PRG-25). `weeklyBest` y `defaultExerciseId` viven en `domain/weekly-best.ts`.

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
  light: boolean;                          // semana ligera o de descarga (RN-PRG-25)
}
function weeklyBest(input: {               // RN-PRG-25
  metric: ExerciseMetric;
  sessions: readonly ProgressSession[];    // en cualquier orden
  startDate: LocalDate;                    // del programa actual
  lightWeeks: readonly number[];           // plan.lightWeeks(blocks), RN-PLN-31
  manualDeloadFrom: LocalDate | null;
}): WeeklyBest[];                          // por week ascendente; [] sin sesiones del programa

function defaultExerciseId(input: {        // RN-PRG-26
  latest: readonly { exerciseId: ID; order: number }[];   // items de la sesión cerrada más reciente del programa; [] sin ella
  doneInLatest: ReadonlySet<ID>;           // ejercicios con series hechas en esa sesión
  isPrimary: (id: ID) => boolean;
  candidates: readonly ID[];               // los ejercicios de Progress.exercises, en su orden
}): ID | null;
```

## 4. API pública (`index.ts`)

Lo que construyen la spec 010 (plan §6.2) y la 011 (plan §6.3 y §6.4). La 014 añade `getSteps` y `moveStep` (plan §6.2). Lo demás entra con su spec: `getWeeklyVolume` (v1.1) y `NextSessionList` (spec de "Para la próxima sesión").

```ts
export function createProgression(deps: {
  db: Dexie;                                                          // progressionSettings (spec 011)
  clock: Clock;
  training: Pick<TrainingApi, 'getExerciseHistory' | 'listWorkouts'>;      // listWorkouts: spec 012
  plan: Pick<PlanApi, 'getExercises' | 'listExercises' | 'getPosition' | 'getBlocks'>;   // el plan original, sin decorar (spec 011 plan §6.4); getBlocks: spec 012
  health: Pick<HealthApi, 'getPainSummary' | 'getPainForWorkouts'>;
}): ProgressionApi;

// Tablas propias, para que app/db.ts componga db.version(4).
export const progressionStores: Record<'progressionSettings', string>;   // { progressionSettings: 'id' }

export type ProgressionErrorCode =
  | 'progression/deload-already-active'   // RN-PRG-22
  | 'progression/no-manual-deload'        // RN-PRG-22
  | 'progression/invalid-backup';         // RN-PRG-24

// plannedSets: las series planificadas de hoy (RN-PRG-08); null si la lectura no es de una sesión. Obligatorio (spec 010b plan §6.1).
interface SuggestionRequest { exerciseId: ID; plannedSets: number | null }

interface ProgressionApi {
  getSuggestion(exerciseId: ID, plannedSets: number | null): Promise<Suggestion | null>;   // null si el ejercicio no está en el catálogo
  getSuggestions(requests: readonly SuggestionRequest[]): Promise<Map<ID, Suggestion>>;    // sin los que no están en el catálogo
  suggestionProvider: SuggestionProvider;                             // implementa el puerto de training (RN-PRG-16)
  getDeloadStatus(today: LocalDate): Promise<DeloadStatus>;           // RN-PRG-20, 21
  isManualDeloadActive(date: LocalDate): Promise<boolean>;            // RN-PRG-22, para el plan decorado de compose (RN-PRG-23)
  startManualDeload(today: LocalDate): Promise<Result<DeloadStatus, ProgressionError>>;  // RN-PRG-22
  endManualDeload(today: LocalDate): Promise<Result<DeloadStatus, ProgressionError>>;    // RN-PRG-22
  dataPort: DataPort<ProgressionBackup>;                              // RN-PRG-24
  getSteps(): Promise<ProgressionSteps>;                              // RN-PRG-28; DEFAULT_STEPS sin fila (spec 014)
  moveStep(step: StepName, direction: 'up' | 'down'): Promise<ProgressionSteps>;   // al valor vecino de STEP_OPTIONS; en un extremo no cambia
  getProgress(today: LocalDate): Promise<Progress>;                   // RN-PRG-25, 26 (spec 012)
}
interface ExerciseProgress { exercise: Exercise; weeks: WeeklyBest[] }   // weeks nunca vacío
interface Progress {
  exercises: ExerciseProgress[];        // solo los que tienen semanas; orden del catálogo (por id, como listExercises)
  defaultExerciseId: ID | null;         // RN-PRG-26; null solo si exercises está vacío
}
type ProgressionBackup = { settings: ProgressionSettings | null };

// Hooks (useLiveQuery): undefined mientras cargan o mientras el resultado es de otra clave.
// No lanzan: un error se registra con console.error y da null o un Map vacío (spec 010 §6.4).
export function useSuggestion(progression: ProgressionApi, exerciseId: ID, plannedSets: number | null): Suggestion | null | undefined;
export function useSuggestions(progression: ProgressionApi, requests: readonly SuggestionRequest[]): Map<ID, Suggestion> | undefined;
export function useDeloadStatus(progression: ProgressionApi, today: LocalDate): DeloadStatus | null | undefined;  // spec 011
// useProgress sí lanza sus errores en el render (spec 012 AC-36): la pantalla no tiene nada que mostrar sin él.
export function useProgress(progression: ProgressionApi, today: LocalDate): Progress | undefined;                  // spec 012
export { SuggestionBanner } from './ui';                              // ({ suggestion }: { suggestion: Suggestion }); plan de la 010 §6.3
export { manualWindow } from './domain';                              // RN-PRG-22; "Hoy" la usa para la fecha del diálogo de activar (spec 011 T15)
export { beats } from './domain';                                     // RN-PRG-21; "Mejor marca" de "Progreso" (spec 012 T19)

// Spec 014. No lanza: registra el error y da null, para que Ajustes conserve el respaldo aunque esto falle.
export function useSteps(progression: ProgressionApi): ProgressionSteps | null | undefined;
export { STEP_OPTIONS } from './domain';                              // para deshabilitar los extremos

// Después: getWeeklyVolume (v1.1); NextSessionList.
```

- **Lecturas en lote** (`getSuggestions`): una llamada a `plan.getExercises`, una a `health.getPainSummary`, un `training.getExerciseHistory(id, { limit: 5 })` por ejercicio en paralelo y un solo `health.getPainForWorkouts` con el `history[0]` de cada ejercicio. `getSuggestion` es el mismo cálculo con un ejercicio. `deload` es la parte **activa** del estado (RN-PRG-20, caso (r) de §6.2): `plan.getPosition(clock.today()).isDeloadWeek` o el deload manual vigente, leídos junto con el catálogo; sin estancamiento ni dolor, para que la sugerencia no dependa de las lecturas pesadas. `steps` sale de la misma lectura de `progressionSettings` que el deload manual (spec 014).
- **Detalle de las lecturas** (T9, decisión 12): con `[]` devuelve un `Map` vacío sin leer nada. Los IDs repetidos se leen una vez y vale la primera petición (§6.4 (r)). El catálogo y el resumen de dolor se leen juntos primero, y el historial solo de los ejercicios que están en el catálogo. `getPainForWorkouts` se llama siempre una vez, con los `history[0]` que haya (con `[]` si ninguno tiene historial; `health` responde sin leer). `lastSessionLevel` es el `level` de la entrada de `history[0]`, o `null` sin entrada; `latest` es `PainSummary.latest` (`level` y `redFlags`) o `null`. Un solo `clock.now()` por llamada: todas las sugerencias del lote tienen el mismo `computedAt`. Las series pasan al dominio con `weightKg`, `reps`, `rir` e `isExtra`.
- **Prellenado** (`suggestionProvider.getPrefill(exerciseId, plannedSets)`, RN-PRG-16): `weightKg` según RN-PRG-16; `message` = el de la sugerencia; `tone`: `increase` y `add_rep` → `up`, `hold` → `hold`, `decrease` → `down`, `first_time` y `deload` → `neutral`, `blocked` → `blocked`; `reps` sin definir (`training` no lo usa). Un ejercicio que no está en el catálogo → `null`. Los errores no se atrapan aquí: los atrapa `training` (RN-TRN-16).
- **Estado de deload** (`getDeloadStatus(today)`, spec 011 plan §6.3): `plan.getPosition` de `today` y del lunes y el domingo de S1 a S4 (una semana del programa que toca una semana ISO contiene su lunes o su domingo), `plan.listExercises()` filtrada por `isPrimary`, `training.getExerciseHistory(id, { before: lunes de today })` por cada `isPrimary`, en paralelo y sin `limit`, `health.getPainSummary().overThresholdTwice` y la fila de `progressionSettings`. Con eso arma `isStalled` y `deloadStatus`.
- **Activar y terminar** (RN-PRG-22): activar lee la posición del plan antes de la transacción (terminar no la necesita), y la fila se lee y se escribe en una transacción `rw` de `progressionSettings`. Devuelven el estado nuevo, el mismo que daría `getDeloadStatus(today)` después de escribir (al terminar, con la recomendación si se cumple), o `deload-already-active` y `no-manual-deload` sin escribir (§6.2, casos (o) y (p)). Activar conserva las demás claves de la fila.
- **`useDeloadStatus(progression, today)`** no lanza, como los de la 010: registra el error con `console.error` y da `null`; `undefined` mientras carga o con el resultado de otra fecha. `useLiveQuery` sigue `progressionSettings` y las tablas que leen `training`, `health` y `plan`.
- **Progreso** (`getProgress(today)`, plan de la spec 012 §6.2): `plan.getPosition(today).startDate`, `plan.getBlocks()`, `plan.listExercises()` y la fila de `progressionSettings`, juntas; luego, en paralelo, `training.getExerciseHistory(id)` de cada ejercicio del catálogo, sin `limit`, y `training.listWorkouts({ from: startDate, to: today })[0]` (la sesión cerrada más reciente del programa). `weeklyBest` por ejercicio con `plan.lightWeeks(blocks)`; `defaultExerciseId` con los `items` de esa sesión y los ejercicios cuyo historial tiene su `workoutId`. El historial solo se pide de los ejercicios del catálogo, así que uno que ya no está no aparece. Si una lectura rechaza, `getProgress` rechaza con ese error, sin resultado a medias.
- **`useProgress(progression, today)`:** `undefined` mientras carga o con el resultado de otra fecha; **lanza** sus errores en el render (los atrapa el *error boundary* de la ruta), a diferencia de `useSuggestion` y `useDeloadStatus`. `useLiveQuery` sigue las tablas que leen `plan`, `training` y `progressionSettings`.
- **Respaldo** (RN-PRG-24): `dataPort` con `name 'progression'`, `version 2` (también lee la 1), `order 35`, `tables ['progressionSettings']` y `missingData: { settings: null }` (RN-DAT-02).
- **Hooks:** la clave de `useSuggestions` es el texto de los IDs con sus series, unidos, para que un arreglo nuevo con el mismo contenido no vuelva a consultar y un cambio de series sí (§6.4 (s)); la de `useSuggestion`, el ID y las series. `useLiveQuery` sigue las tablas de `training`, `health` y `plan` que leen sus API, así que la sugerencia cambia sola al cerrar una sesión, registrar dolor o restaurar un respaldo.

## 5. Eventos

No escucha ni publica eventos (spec 010, decisión 12): las sugerencias se calculan al leerlas, y los hooks se actualizan solos porque `useLiveQuery` sigue las tablas de `training` y `health` que lee la consulta. El volumen semanal (v1.1) decidirá en su spec si necesita `training/SetLogged`.

## 6. Reglas de negocio

Precedencia: 00, 01, 02, 03, 04, 05, 08, 06, 07; gana la primera que aplica.

| ID | Regla | Origen |
|---|---|---|
| RN-PRG-00 | **Nunca** se produce una sugerencia para un ejercicio `lumbarRisk: 'high'`; `suggest` devuelve `blocked` con mensaje de ejercicio no permitido. | P-1, QS-01 |
| RN-PRG-01 | Bandera roja activa o último dolor en nivel de alerta (7-10) → `blocked`: "No subas carga. Consulta a tu traumatólogo o fisioterapeuta antes de seguir con este ejercicio." Las dos condiciones se leen de la **última entrada de dolor de cualquier sesión** (`PainSummary.latest`), no solo de las sesiones con el ejercicio: una alarma afecta a toda la zona. RN-PRG-04, en cambio, mira la última sesión que incluyó el ejercicio. | spec §6.2, spec 010 decisión 10 |
| RN-PRG-02 | Deload **activo** (RN-PRG-20) → `deload`: mismo peso de la última sesión, 50% de series, RIR 4. La API pasa `deload: true` a `suggest` mientras esté activo (§4). | spec §6.3, spec 011 |
| RN-PRG-03 | Sin historial → `first_time`, sin peso, RIR 3-4: "Primera vez: elige un peso que te deje 3-4 repeticiones en reserva." | spec §6.1.4 |
| RN-PRG-04 | El dolor superó el umbral en la última sesión que incluyó el ejercicio → `decrease` 10% (bajada por dolor de RN-PRG-11; en asistencia o lastre, 2 escalones, RN-PRG-14; en `reps` o `time`, RN-PRG-12). | spec §6.1.3 |
| RN-PRG-05 | `reps < min` en las 2 últimas sesiones con el mismo peso → `decrease` 5% (bajada por rendimiento de RN-PRG-11; en asistencia o lastre, 1 escalón, RN-PRG-14; en `reps` o `time`, RN-PRG-12). | spec §6.1.3 |
| RN-PRG-08 | **Un cambio a la vez.** Si se cumple RN-PRG-06 y las series planificadas de hoy (`plannedSetsToday`) son más que las **hechas** en la última sesión válida, extra incluidas → `hold` con el mismo peso: "Mantén X. Hoy pasas de N a M series: primero más series, después más peso." Solo sustituye una subida: nunca impide bajar ni bloquear. No aplica a las métricas `reps` y `time`. Casos en §6.4. | spec §6.1.7, spec 010b |
| RN-PRG-06 | Última sesión: todas las series planificadas hechas con `reps ≥ max` y `RIR ≥ 1` → `increase`. | spec §6.1.1 |
| RN-PRG-07 | En otro caso → `hold`: "Mantén X kg hasta llegar a N × M". | spec §6.1.2 |
| RN-PRG-10 | Incremento: `nuevo = max(siguiente(w), redondear(w × 1.025, paso))`, con `paso = incrementsKg[equipment]` y `siguiente(w)` de RN-PRG-27 (en la rejilla, `w + paso`). Mancuernas de menos de 10 kg: RN-PRG-18. | spec §6.1.1, spec 014 |
| RN-PRG-11 | Bajada, siempre al menos un paso (RN-PRG-27) y nunca < 0: por rendimiento (RN-PRG-05, 5%) `nuevo = min(anterior(w), redondear(w × 0.95, paso))`, al múltiplo más cercano, simétrico con RN-PRG-10; por dolor (RN-PRG-04, 10%) `nuevo = min(anterior(w), redondearAbajo(w × 0.90, paso))`, hacia abajo, porque con dolor la duda se resuelve con menos carga (P-1). En la rejilla, `anterior(w) = w − paso`. Ejemplos: barra 60 kg → 57.5 (rendimiento) y 52.5 (dolor); máquina 40 kg → 35 en los dos. No aplica a asistencia ni lastre (RN-PRG-14). Mancuernas de menos de 12 kg: paso de 1 kg (RN-PRG-18). | spec §6.1.3, pregunta 1, spec 014 |
| RN-PRG-12 | Ejercicios sin peso, métrica `reps` (Dead bug) o `time` (Plancha, Pallof isométrico; los segundos van en `reps`): por debajo del tope → `add_rep`, +1 rep o +5 s por serie sin pasar del tope; en el tope en todas las series → `hold` en el tope (no hay lastre: estas métricas no guardan peso, RN-TRN-04). Bajada: por dolor (RN-PRG-04) → `decrease` al mínimo del rango; por rendimiento (RN-PRG-05) → `hold` en el mínimo. `targetWeightKg` siempre `null`. | spec §6.1.5, preguntas 3 y 4 |
| RN-PRG-14 | Asistencia y lastre (`equipment: 'bodyweight'` con `metric: 'weight'`: Dominadas, Fondos; peso negativo = asistencia, RN-TRN-04): sin porcentajes. El peso se mueve por una **escalera** de escalones: `assistanceStepKg` (5) por debajo de 0 e `incrementsKg.bodyweight` (2.5) desde 0 hacia arriba (… −10, −5, 0, 2.5, 5 …). Subir (RN-PRG-06) = 1 escalón arriba; bajar por rendimiento (RN-PRG-05) = 1 escalón abajo; por dolor (RN-PRG-04) = 2 escalones abajo. Un peso fuera de la escalera (bandas, −7.5) sube al escalón superior más cercano y baja al inferior. Cruza el 0 sin casos especiales. El mensaje dice la zona: bajar la asistencia, hacerlo sin asistencia, añadir lastre (texto en la spec 010). | spec §6.1.5, plan.md, pregunta 4 |
| RN-PRG-18 | **Pasos de mancuerna** (`equipment: 'dumbbell'`). Hasta 10 kg van de 1 en 1, fijo; desde ahí, por `paso = incrementsKg.dumbbell` (2 por defecto: 10, 12, 14, …). **Subir** desde menos de 10: al siguiente entero (9 → 10, 9.5 → 10); desde 10, RN-PRG-10 con `paso`. **Bajar** desde menos de 12: RN-PRG-11 con paso de 1 kg (10 → 9), y desde más de 10, como mucho a 10; desde 12, con `paso`. Casos en §6.4 y §6.5. | spec §6.1.1, spec 010b, spec 014 |
| RN-PRG-13 | El mensaje usa el formato de la spec: "Sube a X kg. La última vez hiciste N × M con Y kg, el tope del rango." `N` = las series hechas que llegaron al tope, extra incluidas si llevaban al menos el peso de la sesión; `M` = la menor rep de esas series. | spec §6.1.1, spec 010b |
| RN-PRG-15 | RN-PRG-05, 06, 07 y 12 se evalúan con el rango de la sesión anterior (`ExerciseSession.repRange`), contra el que se midió el rendimiento, no con el de la plantilla de hoy; los mensajes citan ese rango. | spec 010 decisión 8 |
| RN-PRG-16 | Prellenado (`suggestionProvider.getPrefill`): el peso es `targetWeightKg`; en `blocked` y `first_time` es `null`, para no proponer carga cuando no se debe (P-1). Sin sugerencia (el cálculo falla) → `null` y `training` empieza sin peso (RN-TRN-16). | spec 010 decisión 11 |
| RN-PRG-17 | Textos de `message` por tipo y regla, y los de asistencia y lastre por zona (RN-PRG-14): tablas de la [spec 010 §6.2](../specs/010-progresion/spec.md). Viven en `domain/messages.ts`, que da también `headline` (la primera frase) y `detail` (el resto, o `null`); en `first_time`, `headline` = "Primera vez" y `detail` = "Elige un peso que te deje 3-4 repeticiones en reserva.". `message` = `headline` + `detail` salvo en `first_time`, que conserva el texto del contrato (RN-PRG-03). | spec 010 decisión 9, plan §6.3 |
| RN-PRG-20 | Dos estados (spec 011, decisión 1). **Activo** si la semana de hoy es de deload en el plan (`ProgramPosition.isDeloadWeek`) **o** hay un deload manual vigente (RN-PRG-22). **Recomendado** si no está activo, no hay un deload manual programado (`upcoming`) **y** hay estancamiento (RN-PRG-21) **o** el dolor superó el umbral en las 2 últimas entradas (`PainSummary.overThresholdTwice`, RN-HLT-04). El estado lleva todas las causas que se cumplen. | spec §6.3, spec 011 |
| RN-PRG-21 | **Progreso de un ejercicio** `isPrimary` en la semana W: se hizo en W y en W−1 y su mejor serie de W supera a la de W−1 en peso o, con el mismo peso, en reps. **Semana W:** "con progreso" si algún `isPrimary` progresó; "sin progreso" si al menos uno se hizo en W y W−1 y ninguno progresó; "sin comparación" si ninguno se hizo en las dos (alternar dominadas y jalón no dispara el deload), o si W o W−1 fue de deload. **Estancamiento:** las 3 últimas semanas completas, sin contar la de hoy, son "sin progreso". | spec §6.3, pregunta 2, spec 011 |
| RN-PRG-22 | **Deload manual:** activarlo guarda `manualDeloadFrom` = hoy y está vigente de hoy a hoy + 6 días, ambos incluidos (`manualWindow`). Terminarlo reescribe la fila sin el campo. Solo se activa sin deload activo ni programado, y se termina con un deload manual vigente o programado. Al vencer, el campo se conserva: RN-PRG-21 lo usa para saber qué semanas fueron de deload. | RF-36, spec 011 |
| RN-PRG-23 | **Series y RIR del deload manual:** con un deload manual vigente, `compose` aplica `plan.applyDeload` (RN-PLN-30) al `getTodayPlan` que reciben `training` (puerto `PlanReader`) y la app: `volumeFactor` 0.5 en lugar del de la semana y RIR `[4, 4]`. Una sesión ya empezada no cambia. Si `isManualDeloadActive` falla, el día sale sin cambios y se registra el error. | RF-05, spec 011, decisión 4 |
| RN-PRG-24 | **Respaldo:** el `DataPort` de `progression` exporta `{ settings }` (la fila o `null`), versión 2 (spec 014: la fila puede llevar `steps`). `validate`: esquema Zod estricto; un fallo es `progression/invalid-backup` con `{ rule: 'schema', issues }`; `fromVersion` 1 se valida con su esquema, sin `steps`, y no necesita más migración. `describe`: sin cifras ni referencias. `current()`: `{}`. `importData` vacía la tabla y escribe la fila si no es `null`. Un respaldo sin `progression` se restaura con `missingData` (RN-DAT-02). `initialData()`: `{ settings: null }` (RN-DAT-07). | P-2, ADR-0013, spec 011, spec 014 |
| RN-PRG-25 | **Mejor serie por semana del programa** (RF-31). Entran las sesiones con `programWeek` no nulo y `date ≥ startDate` del programa actual. Por cada `programWeek` con series hechas: la mejor según `bestOf`/`beats` (la de RN-PRG-21: más peso y, con el mismo, más reps; en `reps` y `time`, solo reps o segundos; `null` cuenta como 0; las extras cuentan), con el `workoutId` y la `date` de su sesión, y `light` si la semana está en `lightWeeks` (RN-PLN-31) o si alguno de sus días (`startDate + 7 × (week − 1)` y los 6 siguientes) cae en `manualWindow(manualDeloadFrom)`. Salida por semana ascendente. | RF-31, spec 012 |
| RN-PRG-26 | **Ejercicio por defecto de "Progreso"**: de la sesión cerrada más reciente del programa, el primer ítem por `order` que sea `isPrimary` y tenga series hechas en ella; si no hay, el primer ítem con series hechas; si ninguno está en `candidates`, el primero de `candidates`; `null` sin candidatos. | Spec 012 AC-7 |
| RN-PRG-27 | **Peso fuera de la rejilla.** `siguiente(w)` = el menor múltiplo del paso mayor que `w`; `anterior(w)` = el mayor múltiplo menor que `w`. En la rejilla son `w ± paso`. Es el criterio de la escalera (RN-PRG-14). Casos en §6.5. | spec 014, decisión 7 |
| RN-PRG-28 | **Incrementos configurables:** cada uno de los seis pasos es un valor de `STEP_OPTIONS` (1, 1.25, 2, 2.5, 5 y 10 kg). Sin guardar: barra 2.5, mancuernas 2, máquina 5, polea 2.5, lastre 2.5 y asistencia 5. Se cambian al valor vecino con `moveStep`; un respaldo con otro valor se rechaza. | RF-50, spec 014 |
| RN-PRG-30 | Serie efectiva para volumen: serie `done` con `RIR ≤ 4`; cuenta 1 para el músculo principal y 0.5 para cada secundario. [PROPUESTO] | RF-35 (v1.1) |

### 6.1 Casos de borde (plan de la spec 010 §7)

"Contadas" = las series hechas de una sesión que no son extra. Una sesión es **válida** si tiene al menos una serie contada; `suggest` evalúa las dos primeras válidas de `history`. `w` = el peso de la sesión.

- **Peso de la sesión:** `w` = el menor peso de las series contadas (en asistencia, la mayor ayuda). RN-PRG-05 compara el `w` de las dos sesiones.
- **Extras:** no cuentan para decidir si se sube o se baja; sí para comparar con las series de hoy (RN-PRG-08) y para la `N` del mensaje de subida (RN-PRG-13). Una sesión con solo extras no es válida; sin ninguna válida → `first_time`.
- **RN-PRG-06:** necesita al menos `plannedSets` series contadas, todas con `reps ≥ max` y `rir ≥ 1`. Un RIR `null` no cumple (P-1) → `hold`; si es lo único que impide subir, el mensaje es "Mantén X. Anota el RIR para saber si puedes subir."
- **RN-PRG-05:** alguna serie contada con `reps < min` en cada una de las dos últimas sesiones válidas, con el mismo `w`. Con una sola sesión válida no aplica.
- **RN-PRG-04:** el dolor es el de `history[0]` (válida o no). Sin entrada de dolor → sin dolor. "Superó el umbral" = `nivel > threshold`.
- **RN-PRG-01:** `latest.level ≥ 7` o alguna señal en `latest.redFlags`. Va antes que RN-PRG-03: sin historial y con alarma → `blocked`.
- **Rejilla (RN-PRG-10, 11):** subir `max(siguiente(w), redondear(w × 1.025))`; bajar por rendimiento `min(anterior(w), redondear(w × 0.95))`; por dolor `min(anterior(w), abajo(w × 0.90))` (RN-PRG-27). `abajo` y `redondear` llevan a múltiplos del paso; un empate en `redondear` va arriba. Nunca < 0; con `w = 0` (fuera de asistencia y lastre) → `hold` en 0. Cálculo en centésimas enteras y porcentajes como fracciones enteras.
- **RN-PRG-12:** objetivo de `add_rep` = `min(max, menor rep contada + 1)` (+5 s en `time`); el tope cuenta solo si todas las contadas lo alcanzan.
- **RN-PRG-14:** un peso fuera de la escalera sube al escalón superior más cercano y baja al inferior (por dolor, uno más). En un ejercicio `bodyweight` de peso, bajar por debajo de 0 solo si alguna serie contada de las sesiones evaluadas tuvo peso negativo; si no, `hold` en 0 (Puente de glúteo).
- **Textos sin fila en la spec 010 §6.2** (RN-PRG-17, T4, 13-dic-2026): en `increase`, `N` y `M` según RN-PRG-13; en `add_rep`, la `N` de "La última vez hiciste N × M′" es el número de series contadas, lo que se hizo. En la escalera (RN-PRG-14), cada texto con peso nombra la zona: "Mantén 10 kg de asistencia. Anota el RIR…", "Sigue sin asistencia. Anota el RIR…"; "Las 2 últimas veces no llegaste a 6 reps con 10 kg de asistencia." o "…sin asistencia.". Cuando no hay bajada posible (`hold` en 0, casos (j) y (o)): "Mantén X." (o "Sigue sin asistencia.") y, como `detail`, el motivo de la bajada (dolor o rendimiento). Deload sin peso (sin historial, o métricas `reps` y `time`): "Semana de descarga: haz la mitad de las series con RIR 4."; en la escalera, "Semana de descarga: mantén 10 kg de asistencia, …" o "…: sigue sin asistencia, …". Un texto de una sola frase (los `hold` con "hasta llegar", el tope de RN-PRG-12, el deload) tiene `detail` `null`.
- **`Suggestion`:** `targetReps` = el rango de la sesión evaluada, `[M, M]` en RN-PRG-12, `null` sin historial o en `blocked`; `targetRir` = `[3, 4]` en `first_time`, `[4, 4]` en `deload`, `null` en el resto; `reason.basedOnWorkoutId` = `history[0].workoutId` o `null`; `computedAt` = `now`. `reason.ruleId`: el `hold` por RIR sin anotar es RN-PRG-07 (no subió); el `hold` sin bajada posible ((j), (o)) y el `hold` en el mínimo de RN-PRG-12 llevan la regla de la bajada (RN-PRG-04 o 05); `add_rep` y el `hold` en el tope, RN-PRG-12. Un `reps` o `weightKg` `null` en una serie hecha (dato que un respaldo puede traer, RN-DAT-12) cuenta como 0, sin lanzar; también un peso negativo fuera de la escalera (RN-TRN-30 (a) lo tolera en un respaldo), para que la rejilla nunca proponga un peso < 0 (RN-PRG-11).

### 6.2 Casos de borde del deload (plan de la spec 011 §7)

S1 a S4 son las 4 semanas ISO completas anteriores a la de `today`, de la más antigua a la más reciente.

- **(a) Semanas (RN-PRG-21):** S4 = la semana anterior a `startOfIsoWeek(today)`; S1 empieza 21 días antes que S4. Las sesiones fuera de S1-S4 no cuentan, tampoco las de la semana en curso.
- **(b) Mejor serie:** se compara `(peso, reps)` en ese orden; `null` cuenta como 0. En asistencia, más peso es menos ayuda (−5 > −10). Con métrica `reps` o `time`, solo las reps.
- **(c) Sesión sin series:** se ignora (RN-TRN-08 no la devuelve; protege ante datos rotos).
- **(d) Varias sesiones en una semana:** cuenta la mejor serie de todas, también las extra.
- **(e) Progreso:** estrictamente mayor; un empate o un resultado peor es "sin progreso".
- **(f) Semana de deload:** un par con alguna semana de deload (por `scheduledDeloadWeeks` o porque toca `manualWindow(manualDeloadFrom)`) es "sin comparación". Un deload manual que empieza un miércoles toca dos semanas ISO, y las dos cuentan. Basta el último `manualDeloadFrom`: uno más antiguo queda antes, y el último ya corta la racha. Un deload terminado antes de tiempo borró el campo, así que sus días no cuentan.
- **(g) Estancamiento:** los tres pares (S1-S2, S2-S3, S3-S4) son "sin progreso".
- **(h) Activo (RN-PRG-20):** con `scheduled`, con el manual vigente (`from ≤ today ≤ from + 6`) o con los dos; `activeReasons` en ese orden.
- **(i) Fuera de la ventana (RN-PRG-22):** `from > today` → `state: 'upcoming'`, no activo. `today > from + 6` → `manual: null` (vencido).
- **(j) Recomendado:** solo sin deload activo; razones en orden fijo: `stalled_3_weeks`, `pain_2_sessions`. Sin recomendación, `recommendedReasons` va vacío aunque se cumplan sus causas (con el deload activo o programado).
- **(k) Manual programado:** un deload manual `upcoming` también apaga la recomendación (y el botón de activar de "Hoy"): ya hay una descarga programada.
- **(o) Activar:** con `scheduled`, o con el manual `current` o `upcoming` → `deload-already-active`, sin escribir. Con el manual vencido, escribe `manualDeloadFrom = today` (reemplaza al anterior).
- **(p) Terminar:** con el manual `current` o `upcoming` → reescribe la fila sin el campo. Con `manual: null` (sin fila, sin campo o vencido) → `no-manual-deload`, sin escribir. Terminar en semana 15 un manual que se solapa deja el deload activo por `scheduled`.
- **(q) Sin `isPrimary`:** sin ejercicios `isPrimary` en el catálogo o sin sesiones suyas → `stalled: false`.
- **(r) Sugerencias (RN-PRG-02):** `deload` = `getPosition(clock.today()).isDeloadWeek` o manual `current`; un manual `upcoming` no cuenta. Un solo `today` y un solo `now` por llamada.
- **(l) Esquema del respaldo (RN-PRG-24):** una clave de más en la fila, un `id` distinto de `'singleton'` o un `manualDeloadFrom` que no es `LocalDate` → `progression/invalid-backup` (`rule: 'schema'`). Una fecha pasada o futura es válida.
- **(m) `settings: null`:** válido: vacía la tabla al importar; la ida y vuelta de una base sin fila da `null` otra vez.

Las letras siguen las del plan de la spec 011 §7; (n) es de `data` (RN-DAT-02) y (s) a (v) de `plan` (RN-PLN-30).

### 6.3 Casos de borde del progreso (plan de la spec 012 §7)

Las letras siguen las del plan de la spec 012 §7; (m) a (t) son de `plan`, `health` y `training`.

- **(a) Vacío (RN-PRG-25):** sin sesiones, o todas fuera del programa → `[]`.
- **(b) Fuera del programa:** `date < startDate` o `programWeek: null` → la sesión se ignora.
- **(c) Sesión sin series:** se ignora; una semana sin series no sale.
- **(d) Varias sesiones en una semana:** una entrada con la mejor; `workoutId` y `date` de su sesión.
- **(e) Empate exacto entre sesiones de la misma semana:** la de `date` más reciente; con la misma fecha, la última de la entrada.
- **(f) `reps` y `time`:** `weightKg: null`; gana el mayor `reps` aunque una serie traiga peso (dato roto).
- **(g) `null`** en `weightKg` o `reps` de una serie hecha: cuenta como 0.
- **(h) Asistencia y lastre:** comparación con signo: −5 > −10, 0 > −5, 2.5 > 0.
- **(i) Semana en `lightWeeks`:** `light: true`.
- **(j) Deload manual del miércoles de la semana 7:** semanas 7 y 8 ligeras; la 6 y la 9 no.
- **(k) `manualDeloadFrom` antes de `startDate` o en el futuro:** marca solo las semanas que cruza; ninguna si no cruza.
- **(l) Pureza:** no modifica la entrada.
- **(u) Por defecto (RN-PRG-26):** la sesión más reciente tiene un `isPrimary` con series en el ítem 3 y otros con series en el 1 y el 2 → el del ítem 3.
- **(v)** Ningún `isPrimary` con series hechas en ella → el primer ítem por `order` con series hechas.
- **(w)** Un `isPrimary` sin series hechas en ella (sesión parcial) → se salta.
- **(x)** Ninguno de sus ejercicios está en `candidates` → el primero de `candidates`.
- **(x′)** Un ítem con series hechas que no está en `candidates` (fuera del catálogo) se salta, también si es `isPrimary`; se sigue con el siguiente (spec 012 T3).
- **(y)** `candidates` vacío → `null`.
- **(z)** Dos sesiones con la misma fecha → la de `startedAt` más reciente (el orden de `listWorkouts`, RN-TRN-26).
- **(aa) Fallo de lectura:** `getProgress` rechaza con ese error; `useProgress` lo lanza en el render.

### 6.4 Casos de borde de un cambio a la vez y de las mancuernas (plan de la spec 010b §7)

- **(a) RN-PRG-08:** hoy más series que las hechas, y tocaba subir → `hold`, `ruleId` RN-PRG-08, mismo `w`, `targetReps` = el rango de la sesión evaluada, `targetRir` `null`.
- **(b)** Las mismas o menos → `increase`.
- **(c) Extras de la última vez:** cuentan todas las hechas, con cualquier peso y reps. 1 + 1 extra: con 2 hoy → `increase`; con 3 → `hold`, "de 2 a 3".
- **(d)** `plannedSetsToday: null` → no aplica.
- **(e)** Sin RN-PRG-06 (faltan reps, RIR 0 o sin anotar) → el `hold` de siempre, con su texto y RN-PRG-07.
- **(f)** RN-PRG-00 a 05 no miran las series de hoy.
- **(g)** Métricas `reps` y `time`: `add_rep` aunque haya más series.
- **(h)** `history[0]` solo con extras: se compara con la sesión válida que se evalúa.
- **(i) Escalera:** el texto nombra la zona ("Mantén 10 kg de asistencia.", "Sigue sin asistencia.", "Mantén 5 kg de lastre.").
- **(j) RN-PRG-18, subir desde menos de 10:** el siguiente entero: 0 → 1, 5 → 6, 5.5 → 6, 9.5 → 10.
- **(k) Subir desde 10:** paso 2: 10 → 12, 11 → 12 (RN-PRG-27), 20 → 22.
- **(l) Bajar desde menos de 12:** paso 1: 10 → 9 por rendimiento y por dolor; 11 → 10 y 9; 11.5 → 10 y 10 (nunca a 11, §6.5 (f′)).
- **(m) Bajar desde 12:** paso 2: 12 → 10, 14 → 12.
- **(n) Mínimo:** 1 → 0 y 0.5 → 0; con 0, `hold` en 0.
- **(o) Otro equipo por debajo de 10 kg:** RN-PRG-10 y 11 sin cambios.
- **(p) RN-PRG-13:** `N` = contadas + extras con `reps ≥ max` y peso ≥ `w`; `M` = la menor rep de esas series.
- **(q)** Una extra por debajo del tope o con menos peso no entra en el mensaje, pero sí en (c).
- **(r) `getSuggestions` con un ID repetido:** vale la primera petición. En una plantilla no pasa (RN-PLN-15 (i)).
- **(s) Hooks:** si cambian las series con los mismos ejercicios (empieza o termina un deload), se consulta otra vez, sin mostrar el resultado anterior.

Los casos (t) y (u) del plan son de `training` (RN-TRN-13).

### 6.5 Casos de borde de los incrementos (plan de la spec 014 §7)

- **(a) RN-PRG-27, en la rejilla:** El mismo resultado que antes de la spec 014, con cualquier paso.
- **(b) RN-PRG-27, subir fuera de la rejilla:** Máquina 45, paso 10 → 50; máquina 14, paso 5 → 15; barra 62 → 62.5; mancuerna 21 → 22.
- **(c) RN-PRG-27, bajar fuera de la rejilla:** Máquina 45, paso 10 → 40 por rendimiento y por dolor; mancuerna 21 → 20 por rendimiento y 18 por dolor.
- **(d) RN-PRG-27, el porcentaje gana:** Barra 241 → 247.5, como antes.
- **(e) RN-PRG-27, mínimo:** Mancuerna 0.5 → 0; máquina 5, paso 10 → 0; nunca < 0.
- **(f) RN-PRG-18, cerca de 10 kg con pasos grandes:** Mancuerna 12 con paso 5 o 10 → 10; desde 12 kg o más, ningún paso baja de 10.
- **(f′) RN-PRG-18, entre 10 y 12 kg:** Baja como mucho a 10, porque 11 kg no existe con el paso por defecto: 11 → 10 y 9 por dolor; 11.5 → 10 y 10.
- **(g) RN-PRG-18, subir desde 10:** Paso 5 → 15; paso 10 → 20; paso 1.25 → 11.25. El paso no cambia nada por debajo de 10.
- **(h) RN-PRG-14, escalera:** Asistencia en 2.5: −10 → −7.5; lastre en 5: 0 → 5; por dolor, 2 escalones con el paso de cada zona.
- **(i) RN-PRG-28, extremos:** `moveStep` hacia abajo en 1 o hacia arriba en 10 → sin cambio y sin escribir.
- **(j) RN-PRG-28, dos toques rápidos:** Cada `moveStep` lee y escribe en su transacción: 2 → 2.5 → 5, sin perder un toque.
- **(k) RN-PRG-28, con un deload manual:** `moveStep` conserva `manualDeloadFrom`; activar y terminar conservan `steps`.
- **(l) RN-PRG-24, respaldo:** Versión 1 → sin `steps`; versión 1 con `steps`, un paso de 3, un equipo de más o uno que falta → `progression/invalid-backup`.

## 7. Pruebas de dominio (escribir antes del código)

- RN-PRG-06/10: 3 × 10 con 60 kg, rango 6-10, RIR 1, barra → `increase` a 62.5 kg (60 × 1.025 = 61.5 → redondea a 62.5).
- RN-PRG-10: 20 kg mancuerna → 22 kg (nunca menos de un paso).
- RN-PRG-18: mancuerna 8 → 9, 9 → 10, 10 → 12; por rendimiento y por dolor, 8 → 7, 10 → 9 y 12 → 10.
- RN-PRG-08: 2 × 12 con 14 kg y 3 series hoy → `hold` en 14; con 2 o `null` → 16; con dolor 5 → `decrease` a 12.
- RN-PRG-13: 1 planificada y 1 extra, 12 reps con 8 kg, 2 hoy → "Sube a 9 kg. La última vez hiciste 2 × 12 con 8 kg, el tope del rango."
- RN-PRG-07: 10, 10, 8 → `hold`.
- RN-PRG-06: 3 × 10 con RIR 0 → `hold` (no se cumple RIR ≥ 1).
- RN-PRG-05/11: 5 reps (min 6) en 2 sesiones con 60 kg de barra → `decrease` a 57.5 kg (60 × 0.95 = 57 → redondea a 57.5).
- RN-PRG-04/11: dolor 5 con umbral 3 en la sesión que incluyó el ejercicio, 60 kg de barra → `decrease` a 52.5 kg (60 × 0.9 = 54 → hacia abajo, 52.5).
- RN-PRG-11: máquina 40 kg → 35 kg por rendimiento y por dolor (al menos un paso); 2.5 kg de barra → nunca < 0.
- RN-PRG-01: bandera roja → `blocked` aunque se haya llegado al tope.
- RN-PRG-14: dominadas 3 × 10, rango 6-10, con −10 kg → `increase` a −5; con −5 → 0; con 0 → 2.5. Con 0 y 5 reps en 2 sesiones → `hold` en 0 (caso (o): con el mismo `w` = 0 ninguna serie evaluada tuvo asistencia). Con 2.5 y dolor → −5 (2 escalones) si la otra sesión evaluada tuvo asistencia; si no, 0 (caso (o)). Con −7.5 → sube a −5 y baja a −10.
- RN-PRG-12: plancha 2 × 40 s, rango 30-45 → `add_rep` a 45 s (sin pasar del tope); 2 × 45 s → `hold` en 45; dead bug con dolor sobre el umbral → `decrease` al mínimo. `targetWeightKg` siempre `null`.
- RN-PRG-21: un `isPrimary` hecho solo en una de las dos semanas no cuenta como progreso ni como estancamiento.
- RN-PRG-00: propiedad: para todo ejercicio `high` del catálogo de prueba, `kind === 'blocked'`.
- RN-PRG-20: cada condición por separado y ninguna; activo y recomendado a la vez → solo activo; manual `upcoming` → ni activo ni recomendado (§6.2 (h) a (k)).
- RN-PRG-21: S1-S4 con 100 × 10 y 60 × 8 → estancado; progreso por reps (60 × 9), por peso con menos reps (62.5 × 6) y por menos asistencia (−10 → −5) → no; semana en curso ignorada; semana sin entrenar o de deload (del plan o manual que toca dos semanas) corta la racha (§6.2 (a) a (g)).
- RN-PRG-22: `manualWindow` del lunes 1-feb-2027 → domingo 7; vigente el 7, vencido el 8; activar y terminar según (o) y (p).
- RN-PRG-02 con la API: semana 15 y manual vigente → `deload`; manual `upcoming` → no (§6.2 (r)).
- RN-PRG-25: semana 6 con 50 × 8, 52.5 × 6 y 52.5 × 7 → 52.5 × 7; dos sesiones en la semana 6 con 52.5 × 6 y 52.5 × 8 → 52.5 × 8 con la fecha de la segunda; Dominadas −10, −5, 0 y 2.5 en semanas seguidas → crecientes; plancha 45 y 50 s → 50 s; extra que gana; semanas 1, 5 y 15 ligeras con el seed; deload manual de miércoles → dos semanas ligeras; sesiones de antes de `startDate` o con `programWeek: null` → fuera (§6.3 (a) a (l)).
- RN-PRG-26: §6.3 (u) a (y).

## 8. Trazabilidad

RF-12 (vía puerto), RF-24, RF-30, RF-31, RF-35, RF-36, RF-50, spec §6.1, §6.3. Specs de la fase 4: 010 (progresión), 011 (deload), 012 (progreso) y 014 (ajustes).

## 9. Decisiones

Cerradas el 20-nov-2026, al empezar la fase 4 (contrato v1.1):

1. **Porcentajes de bajada:** 5% por bajo rendimiento, redondeado al más cercano; 10% por dolor, redondeado hacia abajo; siempre al menos un paso (RN-PRG-11).
2. **Ejercicios `isPrimary`:** los 9 que ya marca el seed desde la spec 001: prensa de piernas, hack squat, press de banca con barra y con mancuernas, press inclinado con mancuernas y en máquina, dominadas, jalón al pecho y remo con apoyo de pecho (la propuesta más sus alternativas, porque la serie registra el ejercicio usado). El press de hombro no entra. "Progreso" según RN-PRG-21, que deja de ser propuesta.
3. **Ejercicios por tiempo y por reps:** +5 s o +1 rep por serie hasta el tope y mantener en el tope (RN-PRG-12). Se quita `add_load`: esas métricas no guardan peso.
4. **Asistencia y lastre:** escalera de pasos fijos, 5 kg de asistencia y 2.5 kg de lastre (RN-PRG-14, `assistanceStepKg`, `incrementsKg.bodyweight` de 1.25 a 2.5). RN-PRG-12 decía que Dominadas y Fondos son `metric: 'reps'`, pero el seed los tiene en `weight` con asistencia negativa desde la spec 002.
5. **Fin de la numeración (21-nov-2026):** el contrato deja de llevar número de versión (último: v1.1); el historial es git (`docs/README.md`, "Versiones y registro de cambios"; retro X-1).
6. **Spec 010 (13-dic-2026):** la spec construye `suggest` con RN-PRG-00 a 07 y 10 a 14, el cálculo al leer (`getSuggestion`, `getSuggestions`, hooks) y el `suggestionProvider`, sin tabla `suggestions`, sin eventos y sin `rebuild()`: la base sigue en v3 (decisión 12, enmienda al planear). RN-PRG-02 entra en el dominio con su prueba, pero la API pasa siempre `deload: false` hasta que la spec 011 conecte `getDeloadStatus` (spec 010, decisión 1). `progressionSettings`, `getSettings`, `updateSettings`, `setManualDeload` y `dataPort` esperan a la 014 y a la 011 (spec 010, decisión 2). Reglas nuevas: RN-PRG-15 (rango de la sesión anterior), RN-PRG-16 (prellenado) y RN-PRG-17 (textos); RN-PRG-01 precisa su fuente. "Para la próxima sesión" (`NextSessionList`) sale de la 010 y pasa a una spec posterior. Los casos de borde de cada regla los añade el plan de la 010.
7. **Plan de la spec 010, paso 1 (13-dic-2026):** firma de `suggest` con tipos de entrada propios del dominio, `repRange` por sesión (RN-PRG-15), la última entrada de dolor en vez de booleanos (RN-PRG-01 se decide en el dominio) y los dos pasos de la escalera en `steps`. Casos de borde en §6.1. El incremento de polea (2.5) deja de ser propuesta. `training` añade `ExerciseSession.plannedSets` (su decisión 41).

8. **Plan de la spec 010, paso 2 (13-dic-2026):** `createProgression` recibe solo lo que usa (`clock` y una API de lectura de `training`, `plan` y `health`), sin `db` ni `bus`. La API de la 010 es `getSuggestion`, `getSuggestions` y `suggestionProvider`; las lecturas van en lote. Los hooks reciben la API, como los de `health`, y **no lanzan**: registran el error y dan `null` o un `Map` vacío, porque un fallo de la sugerencia nunca bloquea "Hoy" ni la sesión (spec §6.4), a diferencia de RN-TRN-19. Correspondencia con `PrefillSuggestion` en §4.
9. **Plan de la spec 010, paso 3 (13-dic-2026):** `Suggestion` gana `headline` y `detail`, que el dominio construye junto con `message` (RN-PRG-17), para que el banner no corte el texto por el punto. `SuggestionBanner` recibe la `Suggestion` y es solo presentación.

10. **Spec 010, T4 (13-dic-2026):** textos que la spec §6.2 no cubría (§6.1, "Textos sin fila"): la `M` de `increase`, la zona en "Anota el RIR" y en la bajada por rendimiento, el `hold` cuando no hay bajada posible y el deload sin peso. Aprobados por el dueño del producto con las recomendaciones del punto de control A.

11. **Spec 010, T6 (13-dic-2026):** dos ejemplos de §7 (RN-PRG-14) contradecían el caso (o) de §6.1: "con 0 y 5 reps en 2 sesiones → −5" es imposible con (o), porque RN-PRG-05 exige el mismo `w` = 0 en las dos sesiones y entonces ninguna tuvo asistencia. Gana (o), la regla más reciente y conservadora (plan de la 010, paso 1), y se corrigen los ejemplos: sin asistencia en las sesiones evaluadas, la escalera no baja de 0. El dueño del producto lo revisa con el uso real (T22). En RN-PRG-05, cada sesión se compara con el mínimo de su propio rango (RN-PRG-15) y el texto cita el de la última.

12. **Spec 010, T9 (13-dic-2026):** detalle de las lecturas en lote que §4 no fijaba: `[]` sin lecturas, IDs repetidos una vez, historial solo de los ejercicios del catálogo, `getPainForWorkouts` siempre una vez, un `now` por llamada y de dónde salen `lastSessionLevel` y `latest` (§4, "Detalle de las lecturas"). Aprobado por el dueño del producto con las recomendaciones del punto de control B.

13. **Plan de la spec 011 (14-dic-2026):** el deload tiene dos estados, recomendado y activo (RN-PRG-20; spec 011, decisión 1): el estancamiento (RN-PRG-21, ahora con sus semanas definidas) y el dolor recomiendan; la semana del plan y el deload manual activan. `DeloadStatus` cambia de forma (§3) y su cálculo son funciones puras en `domain/deload.ts`. El deload manual dura 7 días (RN-PRG-22) y se guarda en `progressionSettings`, que llega con la 011 solo con `manualDeloadFrom` (base v4, §2), con su `DataPort` (RN-PRG-24) y `missingData` para los respaldos anteriores (RN-DAT-02). `createProgression` recibe `db` y `plan.listExercises` y `plan.getPosition`; `setManualDeload` se reemplaza por `startManualDeload` y `endManualDeload`, y entran `getDeloadStatus`, `isManualDeloadActive` y `useDeloadStatus` (§4). El 50% de series lo aplica `plan.applyDeload` desde `compose` (RN-PRG-23, RN-PLN-30), no `training`. El dolor sale de `PainSummary.overThresholdTwice`, que no pierde la condición cuando una bandera roja gana la prioridad de `persistentAlert`. Casos de borde en §6.2.

14. **Spec 011, T15 (14-dic-2026):** `manualWindow` sale por `index.ts`: "Hoy" la usa para la fecha del diálogo de activar ("Hasta el domingo 7 de febrero…"), así que los 7 días de RN-PRG-22 siguen en un solo sitio. Aprobado por el dueño del producto con las recomendaciones del punto de control C.

15. **Plan de la spec 012 (14-dic-2026):** la mejor serie sale de `deload.ts` a `domain/best-set.ts` (`bestOf`, `beats`), sin cambiar RN-PRG-21. Nuevas: `weeklyBest` (RN-PRG-25), `defaultExerciseId` (RN-PRG-26), `getProgress` y `useProgress`, con los casos de §6.3. `createProgression` pide además `training.listWorkouts` y `plan.getBlocks`. `useProgress` lanza sus errores, a diferencia de los hooks de la 010 y la 011: sin progreso no hay pantalla que mostrar, mientras que una sugerencia que falla no debe impedir entrenar. Las semanas ligeras del plan vienen de `plan.lightWeeks` (RN-PLN-31); las del deload manual se calculan aquí, porque `manualDeloadFrom` es de este módulo.

16. **Spec 012, T19 (14-dic-2026):** `beats` sale por `index.ts`: la cifra "Mejor marca" de "Progreso" elige la mejor de las semanas con la misma comparación de RN-PRG-21, sin copiarla en `app`. Aprobado por el dueño del producto con las recomendaciones del punto de control D.

17. **Plan de la spec 010b (21-dic-2026):** RN-PRG-08 (un cambio a la vez) y RN-PRG-18 (pasos de mancuerna) nuevas; RN-PRG-13 cuenta las series que de verdad llegaron al tope. `suggest` recibe `plannedSetsToday`; `getSuggestion`, `getSuggestions`, `getPrefill` y los hooks reciben las series de hoy como parámetro obligatorio, para que el prellenado y el banner no puedan discrepar en silencio. Los pasos de mancuerna son constantes del dominio hasta la spec 014. Los `isPrimary` de la decisión 2 pasan de 9 a 10: el remo con apoyo de pecho es ahora de mancuernas y se añade el de máquina, como alternativa. Casos de borde en §6.4.

18. **Plan de la spec 014 (22-dic-2026):** los pasos salen de `progressionSettings.steps` (RN-PRG-28), con `getSteps`, `moveStep` y `useSteps`. `moveStep` mueve al valor vecino dentro de una transacción, en vez de recibir un valor: así no se pierde un toque rápido ni entra un paso inválido. RN-PRG-27 cambia el paso con un peso fuera de la rejilla, también con los pasos por defecto (casos (k) y (l) de §6.4). El `DataPort` pasa a la versión 2. Casos de borde en §6.5.

Preguntas abiertas: ninguna.
