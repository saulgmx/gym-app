# Plan técnico: Progresión de carga

**Spec:** `specs/010-progresion/spec.md` · **Estado:** Aprobado (13-dic-2026) · **Fecha:** 13-dic-2026

Escrito por pasos, cada uno aprobado por el dueño del producto antes del siguiente, como el plan de la 009. ADR nuevo: [ADR-0020](../../adr/0020-pruebas-de-mutacion-con-stryker.md) (Stryker, propuesto; §6.6). Contratos actualizados antes del código: con el paso 1, `training.md` (`ExerciseSession.plannedSets`, decisión 41) y `progression.md` (firma de `suggest` y casos de borde, §6.1 del contrato, decisión 7); con el paso 2, `progression.md` §4 (API, hooks y prellenado, decisión 8); con el paso 3, `progression.md` §3 (`headline` y `detail`), RN-PRG-17 y §4 (`SuggestionBanner`, decisión 9). Ver §3.

## 1. Resumen de la solución

`progression` calcula la sugerencia de un ejercicio al leerla (spec decisión 12): su capa `application` pide a `training` las últimas sesiones del ejercicio y a `health` el dolor, y llama a `suggest`, una función pura de su dominio que aplica RN-PRG-00 a 07 y 10 a 17 en orden de precedencia. El mismo cálculo alimenta el prellenado (`suggestionProvider`, el puerto de `training`), el `SuggestionBanner` de la sesión y "Hoy subes".

Sin tablas, índices ni migración: la base sigue en la v3 (AC-20). Sin dependencias de ejecución nuevas; Stryker entra como dependencia de desarrollo (ADR-0020).

## 2. Módulos afectados

| Módulo | Cambio | ¿Cambia el contrato? |
|---|---|---|
| `progression` | `domain/` (`suggest`, rejilla y escalera, mensajes); `application/` (`createProgression`: lecturas en lote, `getSuggestion`, `getSuggestions`, `suggestionProvider`); `ui/hooks.ts` (`useSuggestion`, `useSuggestions`); `ui/SuggestionBanner` (paso 3) | Sí: `modules/progression.md` §3, §4 y §6.1 |
| `training` | `ExerciseSession.plannedSets` en `getExerciseHistory` | Sí: `modules/training.md` §3 y RN-TRN-08, decisión 41 |
| `app` | `compose.ts`: proveedor que delega en `progression` y `createProgression` con sus dependencias; `AppServices` gana `progression`. La sesión pone `SuggestionBanner` (§6.3). "Hoy": `TodayPage` llama a `useSuggestions`, `DayCard` recibe `rises`, `TodayRises` nuevo y `formatRiseValue` en `today/format.ts` (§6.4) | No (no es un módulo) |
| `health`, `plan`, `data`, `shared` | Ninguno: `progression` usa API que ya existen | No |

## 3. Cambios de contrato

**`training` (paso 1).** `ExerciseSession` gana `plannedSets: number`, tomado del ítem del ejercicio en ese workout, como `repRange` (RN-TRN-08). Es aditivo: los que ya leen `ExerciseSession` (la columna "Anterior", `useLastSession`) no cambian. RN-PRG-06 lo necesita para "todas las series planificadas", y los mensajes para "N × M".

**`progression` (paso 1).** La firma de `suggest` cambia respecto a la del contrato (§6.1 de este plan) y sus casos de borde pasan al contrato como §6.1. El incremento de polea (2.5) deja de ser `[PROPUESTO]`.

**`progression` (paso 2).** §4 del contrato reescrita (§6.2 de este plan): `createProgression` sin `db` ni `bus` y con menos dependencias; la API de la 010 (`getSuggestion`, `getSuggestions`, `suggestionProvider`); hooks que reciben la API y no lanzan; la correspondencia con `PrefillSuggestion`. Lo que no entra en la 010 queda anotado con la spec que lo trae.

**`progression` (paso 3).** `Suggestion` gana `headline` y `detail` (§3 del contrato y RN-PRG-17); `SuggestionBanner({ suggestion })` en §4. La spec §6.1 y §6.2 y `design-sesion-activa.md` §5 recogen la posición en cada modo y la falta de flecha.

**Paso 4:** sin cambios de contrato (todo en `app`). La spec §6.3, AC-21, AC-23 y AC-24 y `design-hoy.md` recogen cuándo se oculta, el diseño en dos columnas y la flecha.

**Paso 6:** sin cambios de contrato. ADR-0020 (propuesto), su fila en el índice de ADRs y S-4 en la retrospectiva.

## 4. Datos

- Sin tablas, índices ni versión de Dexie nuevos: la base sigue en la v3 (AC-20).
- Sin cambio en el respaldo JSON ni en el CSV: `progression` no guarda nada en esta spec.
- `getExerciseHistory` ya lee el ítem de cada workout para `repRange`; `plannedSets` sale del mismo ítem, sin consultas nuevas.

## 5. Flujo

Empezar la sesión (prellenado) y mostrar el banner:

```mermaid
sequenceDiagram
  actor U as Usuario
  participant P as Hoy / SessionPage (app)
  participant T as training
  participant PR as progression
  participant PL as plan
  participant H as health
  U->>P: Empezar sesión
  P->>T: startWorkout(date)
  par un ejercicio por ítem (RN-TRN-16)
    T->>PR: suggestionProvider.getPrefill(exerciseId)
    PR->>PL: getExercises([id])
    PR->>H: getPainSummary()
    PR->>T: getExerciseHistory(id, {limit: 5})
    PR->>H: getPainForWorkouts([history[0]])
    PR->>PR: suggest (domain) → PrefillSuggestion
  end
  T-->>P: workout con weightKg prellenado
  P->>PR: useSuggestion(progression, exerciseId) (useLiveQuery)
  PR-->>P: Suggestion → SuggestionBanner
```

"Hoy subes" hace lo mismo con `useSuggestions(progression, ids)` y las lecturas en lote (§6.2).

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

### 6.2 API, hooks y prellenado (paso 2, aprobado 13-dic-2026)

Firmas en el contrato §4. Lo que decide este paso:

- **Dependencias mínimas** (P-7): `createProgression({ clock, training, plan, health })` con `Pick` de lo que usa: `getExerciseHistory`, `getExercises`, `getPainSummary` y `getPainForWorkouts`. Sin `db` (llega con `progressionSettings`, spec 014) ni `bus` (decisión 12). Se quitan del contrato `getWorkoutExerciseIds`, `listWorkouts`, `getPosition` y `getTodayPlan`, que nadie usaba.
- **Lecturas en lote:** `getSuggestions(ids)` lee el catálogo y el resumen de dolor una vez, el historial de cada ejercicio en paralelo (`limit: 5`, §6.1) y el dolor de los `history[0]` en una sola llamada. Para Full body A son unas 10 lecturas. `getSuggestion(id)` es `getSuggestions([id])`. Un ID que no está en el catálogo no tiene sugerencia: `null`, o fuera del `Map`.
- **Hooks** en `ui/hooks.ts`, como `usePainForWorkouts`: reciben la API, la clave es el texto de los IDs y devuelven `undefined` mientras cargan o mientras el resultado es de otra clave. `useLiveQuery` sigue las tablas que leen las API de los otros módulos (el patrón que ya usa `usePainSummary`), así que no hacen falta eventos.
- **Los hooks no lanzan** (a diferencia de RN-TRN-19): dentro de la consulta, un error se registra con `console.error` y se devuelve `null` o un `Map` vacío. La spec §6.4 pide que un fallo nunca bloquee "Hoy" ni la sesión, y el límite de errores de la ruta los bloquearía.
- **Prellenado:** `suggestionProvider.getPrefill(id)` = `getSuggestion(id)` traducido a `PrefillSuggestion` (contrato §4). No atrapa errores: `training` ya los atrapa y los registra (RN-TRN-16). `training` lo llama una vez por ítem al empezar (unas 4 lecturas por ejercicio); no es la ruta de registrar una serie, así que no toca el objetivo de 100 ms.
- **`compose` sin ciclo** (spec 002 plan §6.2): `training` se crea con un `SuggestionProvider` que delega en `progression` si ya existe y devuelve `null` si no; `progression` se crea justo después con `training`, `plan` y `health`. El `nullSuggestions` actual desaparece.
- **Quién pinta:** `SuggestionBanner` vive en `progression/ui` y recibe una `Suggestion`. La sesión (`app/pages`) lo pone con `useSuggestion` del ejercicio elegido del ítem; "Hoy subes" (`app/pages/today`) usa `useSuggestions` con el ejercicio principal de cada ítem (spec decisión 7).

### 6.3 `SuggestionBanner` (paso 3, aprobado 13-dic-2026)

Fuente: el recuadro marcado "Fase 4" del tablero "Sesión activa A3" (`SesionA3.dc.html`), con los tokens del proyecto.

- **Texto en dos partes desde el dominio:** `Suggestion.headline` (la acción) y `Suggestion.detail` (el motivo, o `null`), construidos por `domain/messages.ts` junto con `message` (RN-PRG-17). Cortar `message` por el primer punto sería frágil (un "62.5" ya tiene punto). `first_time` es la excepción: "Primera vez" y "Elige un peso que te deje 3-4 repeticiones en reserva."
- **Componente:** `SuggestionBanner({ suggestion }: { suggestion: Suggestion })` en `progression/ui`, solo presentación. Un `div` con `data-kind={suggestion.kind}` y dos `<p>`: `headline` y, si hay, `detail`. Sin encabezado, sin región viva y sin controles (spec §6.1).
- **Estilo** (CSS Module, tokens existentes): fondo `--surface-2`, radio 16 px, relleno 14 px, como el tablero. `headline` en Space Grotesk 700, 22 px, `--text`; `detail` en Inter 13 px, `--text-muted` (el tablero usa `#B7C4BC`, que no es un token; `--text-muted` sobre `--surface-2` da unos 6:1). `overflow-wrap: anywhere` para que un texto largo no desborde a 320 px.
- **Tono** (spec §6.1): barra recta de 3 px a la izquierda por `data-kind`, dentro de la caja y entre sus esquinas redondeadas (en T22 se cambió el borde izquierdo, que se curvaba con el radio): `--accent` en `increase` y `add_rep`; `--warn` en `decrease` y `blocked`; `--border` en `hold`, `first_time` y `deload`.
- **Sin la flecha del tablero:** el tablero solo dibuja subidas, y la flecha no encaja en mantener, primera vez, descarga ni bloqueado. Un icono por tipo iría contra P-7. El texto siempre dice la acción, así que la flecha nunca sería la única señal. El dueño del producto lo revisará al terminar la spec; si decide añadirla, es un cambio solo de `progression/ui`.
- **Posición** (la pone la sesión, en `app/pages`): en la tarjeta completa, entre el `h1` y los chips, como en el tablero; en la compacta, debajo de la línea "3 × 6-10 · RIR 3-4". Mientras `useSuggestion` carga (`undefined`) o sin sugerencia (`null`), no se pinta nada y no se reserva espacio: el peso prellenado ya está en la tabla.
- **Qwen** (ADR-0014): es una hoja de UI que puede ser tarea `Q`; se decide en `tasks.md`.

### 6.4 "Hoy subes" (paso 4, aprobado 13-dic-2026)

Fuente: el recuadro "Hoy subes" del tablero "Hoy D" (`HoyD.dc.html`, con `fases` = "Con fases 3 y 4").

- **Quién calcula y quién pinta:** `TodayPage` llama a `useSuggestions(progression, ids)` con el ejercicio principal de cada `PlannedItem` (`item.exercise.id`, spec decisión 7) y pasa a `DayCard` la lista ya filtrada y con formato, `rises: { name: string; value: string }[]`, como hoy le pasa `back`. `DayCard` sigue siendo solo presentación y pinta `TodayRises` (nuevo, `app/pages/today/TodayRises.tsx`) entre los chips y `StartWorkoutButton`.
- **Hook sin condición:** las reglas de los hooks no dejan llamarlo dentro de un `if`, así que cuando no aplica (no es un día de pesas pendiente, hay sesión en curso, el día está hecho u otra sesión se cerró hoy) se llama con `[]`, y `useSuggestions` devuelve un `Map` vacío sin consultar.
- **Cuándo se ve:** solo en la rama de `DayCard` que pinta "Empezar sesión", y solo si hay al menos una fila. Así queda oculto también con la sesión de hoy hecha y con otra sesión cerrada hoy (RN-TRN-27): sin botón para empezar no hay "hoy" al que subir.
- **Filas:** los ítems cuya sugerencia es `increase` o `add_rep` (spec decisión 6), en el orden de la plantilla. Un ítem sin sugerencia (fuera del `Map`) no tiene fila.
- **Valor:** `formatRiseValue(suggestion, exercise)` en `app/pages/today/format.ts`, pura y con sus pruebas. Peso: "62.5 kg". `bodyweight` con métrica de peso: "Asist. 5 kg" si es negativo (la abreviatura de la columna "Anterior"), "Sin asistencia" en 0, "Lastre 2.5 kg" si es positivo. `reps`: "9 reps"; `time`: "45 s" (de `targetReps[0]` en `add_rep`). Los números, sin ceros de más, como en el resto de "Hoy".
- **Estilo** (CSS Module, como el tablero): caja `--surface-2`, radio 16 px, relleno 12 px × 14 px, 8 px entre filas. Título `h3` "Hoy subes" (14 px, 600) con la flecha hacia arriba en `--accent`, `aria-hidden`. Cada `li`: nombre a la izquierda (14 px, 500, `--text`) y valor a la derecha (Space Grotesk 700, `--accent`, más de 10:1 sobre `--surface-2`); entre los dos, un ", " oculto a la vista para el lector de pantalla. Nombres largos: `overflow-wrap: anywhere` en el nombre y el valor sin cortar.
- **La flecha se queda aquí:** en "Hoy subes" siempre es una subida, así que no aplica el motivo para quitarla del banner (§6.3). Si al terminar la spec el dueño del producto cambia la del banner, las dos quedan coherentes.
- **Cargando:** con `useSuggestions` en `undefined` no se pinta nada ni se reserva espacio (spec §6.3).

### 6.5 Presupuesto del bundle (paso 5, aprobado 13-dic-2026)

**Partida (13-dic, `main` en `v0.2.0`):** 179.64 kB gzip de 200 kB, con 20.36 kB de margen (la misma cifra que la 009 en T13).

| Pieza | Estimación (gzip) |
|---|---|
| `domain`: `suggest`, rejilla y escalera, mensajes (los textos de la spec §6.2) | ~1.5-2 kB |
| `application` y hooks | ~0.5 kB |
| `SuggestionBanner` y su CSS | ~0.4 kB |
| `TodayRises`, `formatRiseValue` y su CSS | ~0.4 kB |
| **Total** | **~3 kB** → unos 183 kB |

- **Sin carga diferida:** "Hoy" y la sesión son la primera pantalla y `progression` es pequeño; otro archivo costaría una petición más al abrir la app sin ahorrar casi nada. La regla general de carga diferida (S-7) es de la spec 012.
- **Sin dependencias nuevas:** el redondeo, los textos y el formato de los números son propios (P-7).
- **Tope de la 010: +5 kB (185 kB).** Se mide con `npm run size` en la última tarea de cada punto de control que toque UI, como en la 009. Si se pasa, se revisa antes de seguir: la 012 necesita margen para las gráficas (uPlot, cargado aparte, unos 20 kB).

### 6.6 Mutaciones con Stryker (paso 6, aprobado 13-dic-2026; S-4)

Detalle y motivo en [ADR-0020](../../adr/0020-pruebas-de-mutacion-con-stryker.md) (propuesto).

- `@stryker-mutator/core` y `@stryker-mutator/vitest-runner` en `devDependencies`, con versión exacta; `stryker.config.json` con el runner de Vitest y `mutate: ["src/modules/progression/domain/**/*.ts"]`; `npm run mutate`.
- Solo el dominio de `progression`, en local, en la tarea que lo pone en verde; no en el CI. Sin umbral de corte la primera vez: cada sobreviviente se mata con una prueba o se anota en `tasks.md` como equivalente.
- La primera tarea de la 010 lo instala y lo prueba sobre el dominio en rojo (instala con `npm ci --strict-allow-scripts`, Trivy en verde, corre con Vitest 5). Si falla, ADR-0020 pasa a `Obsoleto` y se vuelve a los mutantes a mano (guía §3).
- `application`, los hooks y la UI siguen con mutantes a mano cuando la tarea los pida (C-5).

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

Paso 6, aprobado 13-dic-2026. **Pruebas primero** (P-5, ADR-0015) en todo `progression`, sin excepciones, y también en `formatRiseValue` y en `ExerciseSession.plannedSets`: commit en rojo en local, sin push. Las excepciones de `app` (estilos y colocación visual) se declaran en `tasks.md` con su motivo. Cada prueba cita su ID (`RN-PRG-06`, `AC-21`, `§7 (e)`). Cobertura del dominio > 80% (RNF-08). Mutaciones del dominio con Stryker (§6.6).

| Criterio | Tipo de prueba | Archivo |
|---|---|---|
| RN-PRG-00 a 17, casos (a) a (r) de §7 y ejemplos del contrato §7 | Unitaria (dominio) | `modules/progression/__tests__/suggest.test.ts` |
| Rejilla y escalera: RN-PRG-10, 11, 14; casos (h), (i), (j), (o) a (q) | Unitaria (dominio) | `modules/progression/__tests__/steps.test.ts` |
| Textos, `headline` y `detail` (RN-PRG-17, spec §6.2) | Unitaria (dominio) | `modules/progression/__tests__/messages.test.ts` |
| RN-PRG-00 y AC-27 como propiedad: bucle sobre un catálogo de prueba (con ejercicios `high`) y un juego de historiales, sin dependencias; AC-16 | Unitaria (dominio) | `modules/progression/__tests__/safety.test.ts` |
| Lecturas en lote (cuenta de llamadas), ID desconocido, `deload: false`, dolor de `history[0]`, `limit: 5`, prellenado y `tone` (RN-PRG-16) | Contrato con API falsas en memoria | `modules/progression/__tests__/progression.test.ts` |
| Hooks: `undefined` por clave, no lanzan (registran y dan `null` o `Map` vacío), `[]` sin consultar | Integración con `fake-indexeddb` | `modules/progression/__tests__/hooks.test.tsx` |
| `ExerciseSession.plannedSets` (RN-TRN-08) | Unitaria y Dexie | `modules/training/__tests__/history.test.ts`, `dexie-repository.test.ts` |
| `SuggestionBanner`: dos partes, sin `detail`, `data-kind` | Componente | `modules/progression/__tests__/suggestion-banner.test.tsx` |
| `formatRiseValue` (AC-21, AC-24) | Unitaria | `app/__tests__/today-format.test.ts` |
| AC-1 a 15, 17, 19 y 28: empezar Full body A con módulos reales, seed y `fake-indexeddb`; prellenado, banner en los dos modos, alternativa (AC-14), proveedor que falla (AC-15), restaurar un respaldo (AC-19) | Integración de página | `app/__tests__/session-suggestion.test.tsx` |
| AC-18 (historial previo, sin nada que migrar) | Integración de página | `app/__tests__/session-suggestion.test.tsx` |
| AC-21 a 24: "Hoy subes", orden, valores y cuándo se oculta | Integración de página | `app/__tests__/today-rises.test.tsx` |
| AC-20: la base sigue en v3 | Sin cambios (la prueba existente sigue igual) | `app/__tests__/db.test.ts` |
| AC-17 y AC-25: cerrar una sesión con 3 × 10 y ver la siguiente con 62.5 kg, el banner y "Hoy subes", también sin conexión | E2E | `tests/e2e/progression.spec.ts` |
| AC-26: axe, banner y "Hoy subes" a 320 px | E2E | `tests/e2e/a11y.spec.ts` |
| Presupuesto (§6.5) | `npm run size` | Última tarea de UI de cada punto de control |
| Prellenado y banner en el iPhone, también en modo avión (C-6) | Manual | Tarea de verificación |

## 9. Riesgos

- **Reglas que no encajan en el gym** (spec §14): (e) y (f) pueden ser demasiado conservadoras. Se revisan con el uso real y, si hace falta, se cambian con una spec, no en el código.
- **Lecturas al empezar la sesión:** unas 4 por ejercicio con el prellenado (§6.2). Se mide en la prueba de integración de la sesión; si pasa de unos 100 ms, `getPrefill` puede pedir el lote completo una sola vez.

## 10. Checklist de la constitución

- [x] **P-1:** `suggest` nunca devuelve otro ejercicio y da `blocked` para `high` (propiedad en `safety.test.ts`); bandera roja o dolor ≥ 7 bloquean (RN-PRG-01, caso (n)); con dolor se baja hacia abajo y dos escalones; sin prellenado en `blocked` (RN-PRG-16); RIR sin anotar no sube (caso (e)).
- [x] **P-2:** no cambia el esquema (sigue en v3) ni ningún formato de exportación; no se guarda nada.
- [x] **P-3:** contratos de `progression` y `training` actualizados antes del código, con los casos de borde; sin `[POR DEFINIR]`.
- [x] **P-4:** `progression` usa solo las API públicas de `training`, `plan` y `health`; `training` lo ve por su puerto; `compose` conecta sin ciclo; nadie toca tablas ajenas.
- [x] **P-5:** dominio puro (`now` y los pasos entran como parámetros); pruebas primero en todo `progression`, sin excepciones; mutaciones con Stryker (ADR-0020).
- [x] **P-6:** sin controles nuevos; contraste AA con tokens existentes; bundle con tope de +5 kB (§6.5).
- [x] **P-7:** sin caché, eventos, `progressionSettings` ni dependencias de ejecución; Stryker solo en desarrollo y con ADR.
- [x] **P-8:** no entra nada desde fuera; TypeScript estricto, sin `any` público.
