# Plan técnico: Progresión de carga

**Spec:** `specs/010-progresion/spec.md` · **Estado:** Borrador (paso 1 aprobado) · **Fecha:** 13-dic-2026

Se escribe por pasos, cada uno aprobado por el dueño del producto antes del siguiente, como el plan de la 009. Contratos actualizados con el paso 1, antes del código: `training.md` (`ExerciseSession.plannedSets`, decisión 41) y `progression.md` (firma de `suggest` y casos de borde, §6.1 del contrato). Ver §3.

## 1. Resumen de la solución

`progression` calcula la sugerencia de un ejercicio al leerla (spec decisión 12): su capa `application` pide a `training` las últimas sesiones del ejercicio y a `health` el dolor, y llama a `suggest`, una función pura de su dominio que aplica RN-PRG-00 a 07 y 10 a 17 en orden de precedencia. El mismo cálculo alimenta el prellenado (`suggestionProvider`, el puerto de `training`), el `SuggestionBanner` de la sesión y "Hoy subes".

Sin tablas, índices ni migración: la base sigue en la v3 (AC-20). Sin dependencias nuevas, salvo lo que decida el paso de pruebas sobre Stryker (S-4).

## 2. Módulos afectados

| Módulo | Cambio | ¿Cambia el contrato? |
|---|---|---|
| `progression` | `domain/` (`suggest`, rejilla y escalera, mensajes); el resto, en los pasos siguientes | Sí: `modules/progression.md` §3 y §6.1 |
| `training` | `ExerciseSession.plannedSets` en `getExerciseHistory` | Sí: `modules/training.md` §3 y RN-TRN-08, decisión 41 |
| `app`, `health`, `plan`, `data`, `shared` | Pendiente de los pasos 2 a 4 | — |

## 3. Cambios de contrato

**`training` (paso 1).** `ExerciseSession` gana `plannedSets: number`, tomado del ítem del ejercicio en ese workout, como `repRange` (RN-TRN-08). Es aditivo: los que ya leen `ExerciseSession` (la columna "Anterior", `useLastSession`) no cambian. RN-PRG-06 lo necesita para "todas las series planificadas", y los mensajes para "N × M".

**`progression` (paso 1).** La firma de `suggest` cambia respecto a la del contrato (§6.1 de este plan) y sus casos de borde pasan al contrato como §6.1. El incremento de polea (2.5) deja de ser `[PROPUESTO]`.

Pasos siguientes: la API y los hooks (`getSuggestion`, `getSuggestions`, `useSuggestion`), el `suggestionProvider`, `SuggestionBanner` y "Hoy subes".

## 4. Datos

- Sin tablas, índices ni versión de Dexie nuevos: la base sigue en la v3 (AC-20).
- Sin cambio en el respaldo JSON ni en el CSV: `progression` no guarda nada en esta spec.
- `getExerciseHistory` ya lee el ítem de cada workout para `repRange`; `plannedSets` sale del mismo ítem, sin consultas nuevas.

## 5. Flujo

Pendiente (paso 2): lectura de una sugerencia desde la sesión y desde "Hoy".

## 6. Decisiones

### 6.1 Función del dominio (paso 1, aprobado 13-dic-2026)

`suggest` en `domain/suggest.ts`, pura. El dominio no importa `training`, `plan` ni `health` (architecture §5.2): define sus propios tipos de entrada, con la forma mínima que necesita, y `application` los arma con lo que devuelven las API.

```ts
interface SessionSet { weightKg: number | null; reps: number | null; rir: number | null; isExtra: boolean }
interface SessionInput {
  workoutId: ID;
  repRange: [number, number];       // el de esa sesión (RN-PRG-15)
  plannedSets: number;
  sets: readonly SessionSet[];      // solo las hechas, por setNumber
}
interface ProgressionSteps {        // constantes del dominio hasta la spec 014
  incrementsKg: Record<Equipment, number>;   // barbell 2.5, dumbbell 2, machine 5, cable 2.5, bodyweight 2.5
  assistanceStepKg: number;                  // 5
}

function suggest(input: {
  exercise: { id: ID; equipment: Equipment; metric: 'weight' | 'reps' | 'time'; lumbarRisk: LumbarRisk };
  history: readonly SessionInput[];          // más reciente primero; application pide hasta 5
  pain: {
    lastSessionLevel: number | null;         // dolor de history[0], la última sesión con el ejercicio; null = sin entrada
    latest: { level: number; redFlags: readonly string[] } | null;  // PainSummary.latest, de cualquier sesión (RN-PRG-01)
    threshold: number;                       // PainSummary.threshold (3)
  };
  steps: ProgressionSteps;
  deload: boolean;                           // siempre false en esta spec (decisión 1)
  now: Instant;
}): Suggestion;
```

- **Cambios frente al contrato:** `repRange` sale de cada sesión (RN-PRG-15), no de un parámetro aparte. `pain` recibe la última entrada en vez de dos booleanos ya calculados, para que la regla de RN-PRG-01 (nivel ≥ 7 o alguna señal) viva en el dominio y se pruebe ahí. `incrementKg` pasa a `steps`, porque RN-PRG-14 necesita los dos pasos de la escalera.
- **Sesiones válidas:** una sesión de `history` es válida si tiene al menos una serie contada (casos (b) y (c) de §7). `suggest` evalúa las dos primeras válidas. Por eso `application` pide hasta 5 sesiones, no 2.
- **Dolor de RN-PRG-04:** el de `history[0]`, sea válida o no: es la última sesión que incluyó el ejercicio (P-1).
- **Aritmética:** los pesos se pasan a centésimas enteras (`Math.round(w × 100)`; RN-TRN-04 garantiza múltiplos de 0.25), y los porcentajes son fracciones enteras (× 1025 / 1000, × 950 / 1000, × 900 / 1000), así que ningún redondeo depende de la coma flotante.
- **Mensajes** (RN-PRG-17): en `domain/messages.ts`, funciones que reciben los números y devuelven el texto de la spec §6.2. El formato del peso (`62.5 kg`, sin ceros de más) es del dominio, sin importar el de `training/ui`.
- **`Suggestion`:** `targetWeightKg` según la regla (null en `first_time`, `blocked`, `add_rep` y métricas `reps` o `time`); `targetReps` = `repRange` de la sesión evaluada, `[M, M]` en `add_rep` y en las bajadas o mantenimientos de RN-PRG-12, `null` sin historial o en `blocked`; `targetRir` = `[3, 4]` en `first_time`, `[4, 4]` en `deload`, `null` en el resto (ninguna pantalla lo usa todavía); `reason.ruleId` = la regla que decidió; `reason.basedOnWorkoutId` = `history[0].workoutId` o `null`; `computedAt` = `now`.

### 6.2 a 6.5

Pendientes: API, hooks y prellenado (paso 2); `SuggestionBanner` (paso 3); "Hoy subes" (paso 4); presupuesto del bundle.

## 7. Casos de borde por regla

Aprobados con el paso 1 (13-dic-2026). "Contadas" = las series hechas de una sesión que no son extra. `w` = el peso de la sesión.

| Regla | Caso | Resultado esperado |
|---|---|---|
| RN-PRG-05, 06, 07, 12 | (a) Pesos distintos en la misma sesión (60, 60, 62.5) | `w` = el **menor** peso de las series contadas (en asistencia, la mayor ayuda): lo más conservador. RN-PRG-05 compara el `w` de las dos sesiones |
| RN-PRG-05, 06, 07, 12 | (b) Series extra | No cuentan ni para subir ni para bajar |
| RN-PRG-03, 05 | (c) Sesión con solo extras hechas | No es válida: se salta y se mira la siguiente. Sin ninguna válida → `first_time` |
| RN-PRG-06 | (d) Menos series contadas que `plannedSets` (2 de 3, o una quitada con RN-TRN-10) | No sube → `hold` |
| RN-PRG-06 | (e) RIR sin anotar (`null`) en alguna serie contada | No cumple RIR ≥ 1 (P-1) → `hold`. Si es lo único que impide subir (todas al tope, ninguna con RIR 0), el mensaje es "Mantén X. Anota el RIR para saber si puedes subir." (spec §6.2) |
| RN-PRG-05 | (f) "reps < min" | **Alguna** serie contada bajo el mínimo, en cada una de las dos últimas sesiones válidas, con el mismo `w` (lectura literal de spec §6.1.3) |
| RN-PRG-05 | (g) Solo una sesión válida | No aplica: hacen falta dos |
| RN-PRG-10, 11 | (h) Peso fuera de la rejilla del equipo (21 kg con mancuerna, paso 2) | Subir: `max(arriba(w + paso), redondear(w × 1.025))`; bajar por rendimiento: `min(abajo(w − paso), redondear(w × 0.95))`; por dolor: `min(abajo(w − paso), abajo(w × 0.90))`; `arriba` y `abajo` llevan al múltiplo del paso. En la rejilla coincide con el contrato. Ejemplo: 21 kg de mancuerna sube a `max(arriba(23), redondear(21.525))` = `max(24, 22)` = 24 kg |
| RN-PRG-10, 11 | (i) Empate al redondear al más cercano (máquina 100 kg: 100 × 1.025 = 102.5, paso 5) | Al múltiplo de arriba (105) |
| RN-PRG-11 | (j) Bajar desde 0 o por debajo de un paso (barra con 2.5) | Nunca < 0. Si `w` ya es 0 (fuera de asistencia y lastre), no hay bajada posible → `hold` en 0 |
| RN-PRG-12 | (k) Objetivo de `add_rep` | `M = min(max, menor rep contada + 1)` (+5 s en `time`); el `M′` del mensaje es la menor rep contada |
| RN-PRG-12 | (l) Reps de una sesión mezcladas en el tope y por debajo | `add_rep`: el tope cuenta solo si **todas** las contadas lo alcanzan |
| RN-PRG-04 | (m) La última sesión no tiene entrada de dolor (respaldo antiguo, dato tolerado) | Sin dolor. "Superó el umbral" = `nivel > threshold` (4 o más con el umbral 3) |
| RN-PRG-01 | (n) Sin historial pero con señal de alarma o dolor ≥ 7 | `blocked`: RN-PRG-01 va antes que RN-PRG-03 |
| RN-PRG-14 | (o) Bajar desde 0 en un ejercicio `bodyweight` de peso que nunca se hizo con asistencia (Puente de glúteo) | Solo baja por debajo de 0 si alguna serie contada de las sesiones válidas evaluadas tuvo peso negativo. Si no, `hold` en 0 |
| RN-PRG-14 | (p) Peso fuera de la escalera (−7.5) | Sube al escalón superior más cercano (−5) y baja al inferior (−10); por dolor, un escalón más (−15) |
| RN-PRG-14 | (q) Cruzar el 0 | Sin casos especiales: −5 → 0 → 2.5 al subir; 2.5 → 0 → −5 al bajar (si (o) lo permite) |
| `steps` | (r) Incremento de polea | 2.5 kg (se quita el `[PROPUESTO]` del contrato) |

## 8. Estrategia de pruebas

Pendiente (paso de pruebas), con la decisión de S-4 (Stryker). Ya fijado: pruebas primero en todo `progression` (P-5, sin excepciones); el dominio con los ejemplos del contrato §7 y los casos de §7 de este plan, cada uno con su ID en el nombre.

## 9. Riesgos

- **Reglas que no encajan en el gym** (spec §14): (e) y (f) pueden ser demasiado conservadoras. Se revisan con el uso real y, si hace falta, se cambian con una spec, no en el código.
- **Lecturas por ejercicio:** unas 3 por ejercicio al empezar la sesión y al abrir "Hoy". Se mide en el paso 2.

## 10. Checklist de la constitución

Se completa al aprobar el plan.

- [ ] P-1 · [ ] P-2 · [ ] P-3 · [ ] P-4 · [ ] P-5 · [ ] P-6 · [ ] P-7 · [ ] P-8
