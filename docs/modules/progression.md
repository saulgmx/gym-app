# Contrato del módulo `progression`

**Depende de:** `training`, `plan`, `health` (API), `shared` · **Lo usan:** `app`, `training` (vía puerto `SuggestionProvider`)

## 1. Responsabilidad

Calcula qué cargar la próxima vez en cada ejercicio, cuándo sugerir deload y el volumen semanal por músculo. Las sugerencias se **calculan al leerlas** desde el historial de `training` y el dolor de `health`; no se guardan (spec 010, decisión 12). Lo único que guardará son sus ajustes (spec 014).

**Pruebas primero** (P-5): cada regla RN-PRG se implementa después de su prueba.

## 2. Datos propios

| Tabla | Clave e índices | Contenido |
|---|---|---|
| `progressionSettings` | `id` (`'singleton'`) | Incrementos por equipo, deload manual |

```ts
interface ProgressionSettings {
  id: 'singleton';
  incrementsKg: Record<Equipment, number>;   // por defecto barbell 2.5, dumbbell 2, machine 5, cable 2.5, bodyweight 2.5 (lastre)
  assistanceStepKg: number;                  // por defecto 5: paso de la asistencia en Dominadas y Fondos (RN-PRG-14)
  manualDeloadFrom?: LocalDate;              // RF-36 "el usuario lo marca"
}
```

Hasta que Ajustes los haga configurables (RF-50, spec 014), los valores por defecto son constantes del dominio (P-7), como el umbral de dolor en `health`. La tabla `progressionSettings` llega con la 014; hasta entonces `progression` no tiene tablas.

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

interface DeloadStatus {
  recommended: boolean;
  reasons: ('scheduled' | 'stalled_3_weeks' | 'pain_2_sessions' | 'manual')[];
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
interface ProgressionSteps {        // constantes del dominio hasta la spec 014
  incrementsKg: Record<Equipment, number>;
  assistanceStepKg: number;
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
  deload: boolean;                           // false hasta la spec 011
  now: Instant;
}): Suggestion;
```

## 4. API pública (`index.ts`)

Lo que construye la spec 010 (plan §6.2). Lo demás entra con su spec: `getDeloadStatus` y `setManualDeload` (011), `getSettings`, `updateSettings`, `dataPort` y `db` (014), `getWeeklyVolume` (v1.1) y `NextSessionList` (spec de "Para la próxima sesión").

```ts
export function createProgression(deps: {
  clock: Clock;
  training: Pick<TrainingApi, 'getExerciseHistory'>;
  plan: Pick<PlanApi, 'getExercises'>;
  health: Pick<HealthApi, 'getPainSummary' | 'getPainForWorkouts'>;
}): ProgressionApi;

interface ProgressionApi {
  getSuggestion(exerciseId: ID): Promise<Suggestion | null>;          // null si el ejercicio no está en el catálogo
  getSuggestions(exerciseIds: ID[]): Promise<Map<ID, Suggestion>>;    // sin los que no están en el catálogo
  suggestionProvider: SuggestionProvider;                             // implementa el puerto de training (RN-PRG-16)
}

// Hooks (useLiveQuery): undefined mientras cargan o mientras el resultado es de otra clave.
// No lanzan: un error se registra con console.error y da null o un Map vacío (spec 010 §6.4).
export function useSuggestion(progression: ProgressionApi, exerciseId: ID): Suggestion | null | undefined;
export function useSuggestions(progression: ProgressionApi, exerciseIds: ID[]): Map<ID, Suggestion> | undefined;
export { SuggestionBanner } from './ui';                              // ({ suggestion }: { suggestion: Suggestion }); plan de la 010 §6.3

// Después: getDeloadStatus, setManualDeload, useDeloadStatus (011); getSettings, updateSettings,
// dataPort (014); getWeeklyVolume (v1.1); NextSessionList.
```

- **Lecturas en lote** (`getSuggestions`): una llamada a `plan.getExercises`, una a `health.getPainSummary`, un `training.getExerciseHistory(id, { limit: 5 })` por ejercicio en paralelo y un solo `health.getPainForWorkouts` con el `history[0]` de cada ejercicio. `getSuggestion` es el mismo cálculo con un ejercicio. `deload` es siempre `false` hasta la spec 011, y `steps` son las constantes del dominio hasta la 014.
- **Detalle de las lecturas** (T9, decisión 12): con `[]` devuelve un `Map` vacío sin leer nada. Los IDs repetidos se leen una vez. El catálogo y el resumen de dolor se leen juntos primero, y el historial solo de los ejercicios que están en el catálogo. `getPainForWorkouts` se llama siempre una vez, con los `history[0]` que haya (con `[]` si ninguno tiene historial; `health` responde sin leer). `lastSessionLevel` es el `level` de la entrada de `history[0]`, o `null` sin entrada; `latest` es `PainSummary.latest` (`level` y `redFlags`) o `null`. Un solo `clock.now()` por llamada: todas las sugerencias del lote tienen el mismo `computedAt`. Las series pasan al dominio con `weightKg`, `reps`, `rir` e `isExtra`.
- **Prellenado** (`suggestionProvider.getPrefill`, RN-PRG-16): `weightKg` según RN-PRG-16; `message` = el de la sugerencia; `tone`: `increase` y `add_rep` → `up`, `hold` → `hold`, `decrease` → `down`, `first_time` y `deload` → `neutral`, `blocked` → `blocked`; `reps` sin definir (`training` no lo usa). Un ejercicio que no está en el catálogo → `null`. Los errores no se atrapan aquí: los atrapa `training` (RN-TRN-16).
- **Hooks:** la clave de `useSuggestions` es el texto de los IDs unidos, como `usePainForWorkouts`, para que un arreglo nuevo con los mismos IDs no vuelva a consultar. `useLiveQuery` sigue las tablas de `training`, `health` y `plan` que leen sus API, así que la sugerencia cambia sola al cerrar una sesión, registrar dolor o restaurar un respaldo.

## 5. Eventos

No escucha ni publica eventos (spec 010, decisión 12): las sugerencias se calculan al leerlas, y los hooks se actualizan solos porque `useLiveQuery` sigue las tablas de `training` y `health` que lee la consulta. El volumen semanal (v1.1) decidirá en su spec si necesita `training/SetLogged`.

## 6. Reglas de negocio

Precedencia: se evalúan en este orden y gana la primera que aplica.

| ID | Regla | Origen |
|---|---|---|
| RN-PRG-00 | **Nunca** se produce una sugerencia para un ejercicio `lumbarRisk: 'high'`; `suggest` devuelve `blocked` con mensaje de ejercicio no permitido. | P-1, QS-01 |
| RN-PRG-01 | Bandera roja activa o último dolor en nivel de alerta (7-10) → `blocked`: "No subas carga. Consulta a tu traumatólogo o fisioterapeuta antes de seguir con este ejercicio." Las dos condiciones se leen de la **última entrada de dolor de cualquier sesión** (`PainSummary.latest`), no solo de las sesiones con el ejercicio: una alarma afecta a toda la zona. RN-PRG-04, en cambio, mira la última sesión que incluyó el ejercicio. | spec §6.2, spec 010 decisión 10 |
| RN-PRG-02 | Deload activo (ver RN-PRG-20) → `deload`: mismo peso de la última sesión, 50% de series, RIR 4. | spec §6.3 |
| RN-PRG-03 | Sin historial → `first_time`, sin peso, RIR 3-4: "Primera vez: elige un peso que te deje 3-4 repeticiones en reserva." | spec §6.1.4 |
| RN-PRG-04 | El dolor superó el umbral en la última sesión que incluyó el ejercicio → `decrease` 10% (bajada por dolor de RN-PRG-11; en asistencia o lastre, 2 escalones, RN-PRG-14; en `reps` o `time`, RN-PRG-12). | spec §6.1.3 |
| RN-PRG-05 | `reps < min` en las 2 últimas sesiones con el mismo peso → `decrease` 5% (bajada por rendimiento de RN-PRG-11; en asistencia o lastre, 1 escalón, RN-PRG-14; en `reps` o `time`, RN-PRG-12). | spec §6.1.3 |
| RN-PRG-06 | Última sesión: todas las series planificadas hechas con `reps ≥ max` y `RIR ≥ 1` → `increase`. | spec §6.1.1 |
| RN-PRG-07 | En otro caso → `hold`: "Mantén X kg hasta llegar a N × M". | spec §6.1.2 |
| RN-PRG-10 | Incremento: `nuevo = max(w + paso, redondear(w × 1.025, paso))`, con `paso = incrementsKg[equipment]`. | spec §6.1.1 |
| RN-PRG-11 | Bajada, siempre al menos un paso y nunca < 0: por rendimiento (RN-PRG-05, 5%) `nuevo = min(w − paso, redondear(w × 0.95, paso))`, al múltiplo más cercano, simétrico con RN-PRG-10; por dolor (RN-PRG-04, 10%) `nuevo = min(w − paso, redondearAbajo(w × 0.90, paso))`, hacia abajo, porque con dolor la duda se resuelve con menos carga (P-1). Ejemplos: barra 60 kg → 57.5 (rendimiento) y 52.5 (dolor); máquina 40 kg → 35 en los dos. No aplica a asistencia ni lastre (RN-PRG-14). | spec §6.1.3, pregunta 1 |
| RN-PRG-12 | Ejercicios sin peso, métrica `reps` (Dead bug) o `time` (Plancha, Pallof isométrico; los segundos van en `reps`): por debajo del tope → `add_rep`, +1 rep o +5 s por serie sin pasar del tope; en el tope en todas las series → `hold` en el tope (no hay lastre: estas métricas no guardan peso, RN-TRN-04). Bajada: por dolor (RN-PRG-04) → `decrease` al mínimo del rango; por rendimiento (RN-PRG-05) → `hold` en el mínimo. `targetWeightKg` siempre `null`. | spec §6.1.5, preguntas 3 y 4 |
| RN-PRG-14 | Asistencia y lastre (`equipment: 'bodyweight'` con `metric: 'weight'`: Dominadas, Fondos; peso negativo = asistencia, RN-TRN-04): sin porcentajes. El peso se mueve por una **escalera** de escalones: `assistanceStepKg` (5) por debajo de 0 e `incrementsKg.bodyweight` (2.5) desde 0 hacia arriba (… −10, −5, 0, 2.5, 5 …). Subir (RN-PRG-06) = 1 escalón arriba; bajar por rendimiento (RN-PRG-05) = 1 escalón abajo; por dolor (RN-PRG-04) = 2 escalones abajo. Un peso fuera de la escalera (bandas, −7.5) sube al escalón superior más cercano y baja al inferior. Cruza el 0 sin casos especiales. El mensaje dice la zona: bajar la asistencia, hacerlo sin asistencia, añadir lastre (texto en la spec 010). | spec §6.1.5, plan.md, pregunta 4 |
| RN-PRG-13 | El mensaje usa el formato de la spec: "Sube a X kg. La última vez hiciste N × M con Y kg, el tope del rango." | spec §6.1.1 |
| RN-PRG-15 | RN-PRG-05, 06, 07 y 12 se evalúan con el rango de la sesión anterior (`ExerciseSession.repRange`), contra el que se midió el rendimiento, no con el de la plantilla de hoy; los mensajes citan ese rango. | spec 010 decisión 8 |
| RN-PRG-16 | Prellenado (`suggestionProvider.getPrefill`): el peso es `targetWeightKg`; en `blocked` y `first_time` es `null`, para no proponer carga cuando no se debe (P-1). Sin sugerencia (el cálculo falla) → `null` y `training` empieza sin peso (RN-TRN-16). | spec 010 decisión 11 |
| RN-PRG-17 | Textos de `message` por tipo y regla, y los de asistencia y lastre por zona (RN-PRG-14): tablas de la [spec 010 §6.2](../specs/010-progresion/spec.md). Viven en `domain/messages.ts`, que da también `headline` (la primera frase) y `detail` (el resto, o `null`); en `first_time`, `headline` = "Primera vez" y `detail` = "Elige un peso que te deje 3-4 repeticiones en reserva.". `message` = `headline` + `detail` salvo en `first_time`, que conserva el texto del contrato (RN-PRG-03). | spec 010 decisión 9, plan §6.3 |
| RN-PRG-20 | Deload recomendado si: semana de deload del plan, **o** 3 semanas seguidas sin progreso en ningún ejercicio `isPrimary`, **o** dolor > umbral en 2 sesiones seguidas, **o** deload manual. | spec §6.3 |
| RN-PRG-21 | "Progreso" en una semana = la mejor serie de un ejercicio `isPrimary` supera a la de la semana anterior en peso, o en reps con el mismo peso. Un ejercicio que no se hizo en alguna de las dos semanas no cuenta ni como progreso ni como estancamiento (alternar dominadas y jalón no dispara el deload). | spec §6.3, pregunta 2 |
| RN-PRG-30 | Serie efectiva para volumen: serie `done` con `RIR ≤ 4`; cuenta 1 para el músculo principal y 0.5 para cada secundario. [PROPUESTO] | RF-35 (v1.1) |

### 6.1 Casos de borde (plan de la spec 010 §7)

"Contadas" = las series hechas de una sesión que no son extra. Una sesión es **válida** si tiene al menos una serie contada; `suggest` evalúa las dos primeras válidas de `history`. `w` = el peso de la sesión.

- **Peso de la sesión:** `w` = el menor peso de las series contadas (en asistencia, la mayor ayuda). RN-PRG-05 compara el `w` de las dos sesiones.
- **Extras:** no cuentan ni para subir ni para bajar. Una sesión con solo extras no es válida; sin ninguna válida → `first_time`.
- **RN-PRG-06:** necesita al menos `plannedSets` series contadas, todas con `reps ≥ max` y `rir ≥ 1`. Un RIR `null` no cumple (P-1) → `hold`; si es lo único que impide subir, el mensaje es "Mantén X. Anota el RIR para saber si puedes subir."
- **RN-PRG-05:** alguna serie contada con `reps < min` en cada una de las dos últimas sesiones válidas, con el mismo `w`. Con una sola sesión válida no aplica.
- **RN-PRG-04:** el dolor es el de `history[0]` (válida o no). Sin entrada de dolor → sin dolor. "Superó el umbral" = `nivel > threshold`.
- **RN-PRG-01:** `latest.level ≥ 7` o alguna señal en `latest.redFlags`. Va antes que RN-PRG-03: sin historial y con alarma → `blocked`.
- **Rejilla (RN-PRG-10, 11):** subir `max(arriba(w + paso), redondear(w × 1.025))`; bajar por rendimiento `min(abajo(w − paso), redondear(w × 0.95))`; por dolor `min(abajo(w − paso), abajo(w × 0.90))`. `arriba`, `abajo` y `redondear` llevan a múltiplos del paso; un empate en `redondear` va arriba. Nunca < 0; con `w = 0` (fuera de asistencia y lastre) → `hold` en 0. Cálculo en centésimas enteras y porcentajes como fracciones enteras.
- **RN-PRG-12:** objetivo de `add_rep` = `min(max, menor rep contada + 1)` (+5 s en `time`); el tope cuenta solo si todas las contadas lo alcanzan.
- **RN-PRG-14:** un peso fuera de la escalera sube al escalón superior más cercano y baja al inferior (por dolor, uno más). En un ejercicio `bodyweight` de peso, bajar por debajo de 0 solo si alguna serie contada de las sesiones evaluadas tuvo peso negativo; si no, `hold` en 0 (Puente de glúteo).
- **Textos sin fila en la spec 010 §6.2** (RN-PRG-17, T4, 13-dic-2026): en `increase`, la `M` de "N × M" es la menor rep contada (≥ max); en `add_rep`, la `N` de "La última vez hiciste N × M′" es el número de series contadas, lo que se hizo. En la escalera (RN-PRG-14), cada texto con peso nombra la zona: "Mantén 10 kg de asistencia. Anota el RIR…", "Sigue sin asistencia. Anota el RIR…"; "Las 2 últimas veces no llegaste a 6 reps con 10 kg de asistencia." o "…sin asistencia.". Cuando no hay bajada posible (`hold` en 0, casos (j) y (o)): "Mantén X." (o "Sigue sin asistencia.") y, como `detail`, el motivo de la bajada (dolor o rendimiento). Deload sin peso (sin historial, o métricas `reps` y `time`): "Semana de descarga: haz la mitad de las series con RIR 4."; en la escalera, "Semana de descarga: mantén 10 kg de asistencia, …" o "…: sigue sin asistencia, …". Un texto de una sola frase (los `hold` con "hasta llegar", el tope de RN-PRG-12, el deload) tiene `detail` `null`.
- **`Suggestion`:** `targetReps` = el rango de la sesión evaluada, `[M, M]` en RN-PRG-12, `null` sin historial o en `blocked`; `targetRir` = `[3, 4]` en `first_time`, `[4, 4]` en `deload`, `null` en el resto; `reason.basedOnWorkoutId` = `history[0].workoutId` o `null`; `computedAt` = `now`. `reason.ruleId`: el `hold` por RIR sin anotar es RN-PRG-07 (no subió); el `hold` sin bajada posible ((j), (o)) y el `hold` en el mínimo de RN-PRG-12 llevan la regla de la bajada (RN-PRG-04 o 05); `add_rep` y el `hold` en el tope, RN-PRG-12. Un `reps` o `weightKg` `null` en una serie hecha (dato que un respaldo puede traer, RN-DAT-12) cuenta como 0, sin lanzar; también un peso negativo fuera de la escalera (RN-TRN-30 (a) lo tolera en un respaldo), para que la rejilla nunca proponga un peso < 0 (RN-PRG-11).

## 7. Pruebas de dominio (escribir antes del código)

- RN-PRG-06/10: 3 × 10 con 60 kg, rango 6-10, RIR 1, barra → `increase` a 62.5 kg (60 × 1.025 = 61.5 → redondea a 62.5).
- RN-PRG-10: 20 kg mancuerna → 22 kg (nunca menos de un paso).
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
- RN-PRG-20: cada condición por separado y ninguna.

## 8. Trazabilidad

RF-12 (vía puerto), RF-24, RF-30, RF-35, RF-36, RF-50, spec §6.1, §6.3. Specs de la fase 4: 010 (progresión), 011 (deload) y 014 (ajustes).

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

Preguntas abiertas: ninguna.
