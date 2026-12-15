# Tareas: Progreso

**Plan:** `specs/012-progreso/plan.md`

Cada tarea es pequeña (≤ 1-2 h), deja el CI verde y tiene una verificación concreta.

- **Prueba primero** (P-5, ADR-0015): en `progression` y `health` no hay excepciones. La tarea de pruebas va antes que la de implementación; el commit en rojo se queda local y se sube con la tarea que lo pone en verde. En `plan`, `training`, `shared` y `app`, las pruebas se escriben primero dentro de la misma tarea, con su commit en rojo local, salvo donde se indica.
- **Antes de escribir pruebas:** revisar si el contrato deja comportamientos sin definir. Si los deja, proponerlos y, con tu aprobación, escribirlos en los docs antes del código.
- **Mutaciones:** en el dominio de `progression`, con Stryker (`npm run mutate`, ADR-0020), que cubre `domain/**` y por tanto `best-set.ts` y `weekly-best.ts`; cada sobreviviente se mata con una prueba o se anota aquí como equivalente, con el motivo. En el resto, a mano tras cada prueba en verde (guía §3).
- **Al cerrar cada tarea:** `npx tsc -b --force`.
- **Excepciones a la prueba previa:** T15 (dependencia y configuración: la verificación es que `npm run lint` y `npm run size` fallan con una violación forzada y pasan sin ella); el CSS de T17, T22 y T24 (estilos; el comportamiento lo cubren T16, T21 y T23); la revisión visual de T25. T27 y T28 no tienen código.

**Responsable:** C = Claude Code · Q = Qwen local con `~/qwen-calib/run-qwen.sh` (ADR-0014 propuesto; solo hojas de UI: los dominios de `progression` y `health` no se delegan) · U = usuario (requiere tu dispositivo o una decisión tuya).

## A. Dominio

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T1 | Pruebas de `domain/best-set.ts` (`best-set.test.ts`) con un esqueleto que lanza: `bestOf` por métrica (peso y reps en `weight`; solo reps en `reps` y `time`), `null` como 0, extras, asistencia con signo, `[]` → `null`; `beats` estricto (empate → false) | `progression/domain` | Pruebas en rojo | RN-PRG-21, 25 (b), (f) a (h) | C | ☑ |
| T2 | Mover `bestOf` y `beats` de `deload.ts` a `best-set.ts` con la firma del contrato §3; `isStalled` las usa | `progression/domain` | T1 en verde; `deload.test.ts` en verde **sin tocarlo**; `npm run mutate` sin sobrevivientes nuevos en `deload.ts` | Ídem | C | ☑ |
| T3 | Pruebas de `domain/weekly-best.ts` (`weekly-best.test.ts`) con un esqueleto: `weeklyBest` con los casos (a) a (l) del contrato §6.3 y los ejemplos de spec AC-12 a AC-19 y AC-24; `defaultExerciseId` con (u) a (y) y AC-7 | `progression/domain` | Pruebas en rojo | RN-PRG-25, 26 | C | ☑ |
| T4 | Implementar `weeklyBest` y `defaultExerciseId`; exportar sus tipos por `index.ts` | `progression/domain` | T3 en verde; cobertura del archivo > 80%; `npm run mutate`, sobrevivientes muertos o anotados | Ídem | C | ☑ |
| T5 | `plan`: `lightWeeks` (RN-PLN-31) en `domain/schedule.ts`, exportada por `index.ts` | `plan/domain` | Pruebas primero en `schedule.test.ts`, casos (n) a (o′), y el (m) (seed real → `[1, 5, 9, 15]`) en `app/seed/__tests__/plan-seed.test.ts`, porque las pruebas de `plan` no importan el seed de `app`; mutantes a mano detectados (`≤ 1`, sin el bloque de descarga, sin ordenar, con repetidos) | RN-PLN-31 | C | ☑ |
| T6 | Pruebas de `recentPain` (`pain.test.ts`) con un esqueleto: casos (p) a (s), sin modificar la entrada | `health/domain` | Pruebas en rojo | RN-HLT-22 | C | ☑ |
| T7 | Implementar `recentPain` con el orden de RN-HLT-14 (la misma comparación que `getPainSummary`, sin copiarla) | `health/domain` | T6 y las pruebas de RN-HLT-14 en verde; mutantes a mano detectados (orden como texto, empate ascendente, `limit` ignorado) | Ídem | C | ☑ |
| T8 | `training`: `ExerciseSession.programWeek` (RN-TRN-08) | `training/domain`, `application` | Pruebas primero en `history.test.ts` y `training-service.test.ts`, caso (t): número y `null`; las pruebas de `progression` que arman `ExerciseSession` a mano ganan el campo | RN-TRN-08 | C | ☑ |

**Punto de control A:** PR "progress: domain". No cambia nada visible.

## B. Lecturas y hooks

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T9 | Pruebas de `getProgress` (`progression.test.ts`) con API falsas que cuentan lecturas y pueden fallar, y un esqueleto: las lecturas del contrato §4 (una de cada una de `plan`, un historial por ejercicio del catálogo, una `listWorkouts` desde `startDate`), orden del catálogo, ejercicio fuera del catálogo, semanas ligeras del plan y del deload manual, caso (z), caso (aa) | `progression/application` | Pruebas en rojo | RN-PRG-25, 26; AC-7, AC-19 | C | ☑ |
| T10 | Implementar `getProgress`; `createProgression` con `training.listWorkouts` y `plan.getBlocks`; `compose` se los pasa | `progression/application`, `app` | T9 en verde; `compose.test.ts` y el resto de `progression` en verde; `npm run lint` (fronteras); mutantes a mano detectados (sin filtrar por `startDate`, `limit` en el historial, `manualDeloadFrom` ignorado, la sesión más antigua en vez de la más reciente) | Ídem | C | ☑ |
| T11 | Pruebas de `useProgress` (`progress-hook.test.tsx`, módulos reales y `fake-indexeddb`): `undefined` mientras carga y con otra fecha; se actualiza al cerrar una sesión en "otra pestaña" (AC-34) y al activar un deload manual; un error se lanza en el render | `progression/ui` | Pruebas en rojo | Plan §6.2; AC-34, AC-36 | C | ☑ |
| T12 | Implementar `useProgress` y exportarlo | `progression/ui` | T11 en verde; mutantes a mano detectados (no lanza, sin clave) | Ídem | C | ☑ |
| T13 | Pruebas de `getRecentPain` (`health-service.test.ts`: lee todas, aplica `recentPain`, rechaza si la base falla) y de `useRecentPain` (`hooks.test.tsx`: clave `limit`, se actualiza al registrar dolor, lanza) con un esqueleto | `health/application`, `ui` | Pruebas en rojo | RN-HLT-22 | C | ☑ |
| T14 | Implementar `getRecentPain` y `useRecentPain` | `health` | T13 en verde; mutantes a mano detectados (sin ordenar, `limit` fijo, no lanza) | Ídem | C | ☑ |

**Punto de control B:** PR "progress: reads and hooks". No cambia nada visible.

## C. `Chart` y carga aparte

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T15 | `uplot` 1.6.32 (`--save-exact`); reglas `uplot-only-in-chart` y `chart-only-in-lazy-pages` en `.dependency-cruiser.cjs`; `.size-limit.json` con las dos entradas (plan §6.3), la segunda con un límite provisional de 40 kB | herramientas | `npm ci --strict-allow-scripts` limpio; `npm run lint` falla con un import de `uplot` fuera de `Chart` y con uno de `Chart` fuera de `pages/progress/`, y pasa sin ellos; `npm run build && npm run size`: "Initial JS" mide lo mismo que antes (186.1 kB) | AC-31 (vigilancia) | C | ☑ |
| T16 | Pruebas de `chartOptions` (`chart-options.test.ts`: tonos → colores, puntos huecos, `null` corta la línea, franja, `yRange`, sin ejes) y de `Chart` (`chart.test.tsx`, uPlot sustituido con `vi.mock`: crea al montar, destruye al desmontar, canvas dentro de un contenedor `aria-hidden`, redimensiona con `ResizeObserver`) con un esqueleto | `shared/ui` | Pruebas en rojo | Plan §6.3; AC-33 | C | ☐ |
| T17 | `shared/ui/Chart/` (`Chart.tsx`, `chart-options.ts`, *hooks* `draw` y `drawClear`, `Chart.module.css`, `uPlot.min.css`); **no** se añade al *barrel* | `shared/ui` | T16 en verde; stylelint; revisión visual en una página temporal de desarrollo (puntos llenos y huecos, hueco en la línea, franja, Retina), borrada al terminar | Ídem | C | ☐ |
| T18 | Ruta `progreso` con `React.lazy` y `Suspense`: `ProgressFallback` (solo el `h1`) y `pages/progress/ProgressPage.tsx` con `export default` (por ahora, la página vacía de hoy) | `app` | Pruebas primero en `router.test.tsx`: primero el `fallback`, luego la página; un `import()` que rechaza llega a `ErrorFallback`; `npm run build && npm run size`: "Initial JS" ≤ 187 kB | Plan §6.3, §6.4 | C | ☐ |

**Punto de control C:** PR "progress: chart and lazy route". No cambia nada visible. Antes de abrirlo, los E2E en local (toca las rutas).

## D. La pantalla

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T19 | Textos en `progress/format.ts` y `texts.ts`: `formatBest`, `formatDelta`, `progressFigures`, `exerciseAxis`, `painSummary` (spec §6.2 y §6.3) | `app` | Pruebas primero en `progress-format.test.ts`: cada fila de la tabla de formatos (también "Peso corporal" en Puente de glúteo), los tres casos de "Desde sem. N" y "—", AC-21 a AC-23, los tres resúmenes de dolor y el promedio con un decimal, ejes con valores iguales y con asistencia; mutantes a mano detectados | AC-14, 15, 20 a 23, 27 | C | ☐ |
| T20 | `usePainSessions` en `progress/hooks.ts` | `app` | Pruebas primero en `progress-hooks.test.tsx` (módulos reales): nombre de cada sesión, orden, workout que no existe → "Sesión", lanza | AC-25, AC-30 | C | ☐ |
| T21 | Pruebas de las hojas `ProgressEmpty`, `WeekList` y `PainSessionList` (`progress-lists.test.tsx`) con sus esqueletos (solo props): textos, "Ir a Hoy" con `href="/"`, "· ligera", la última semana marcada, filas de dolor como enlaces a `/historial/:id` con su nombre accesible, chip con `data-level`, "Ver todas en Historial" | `app/pages/progress` | Pruebas en rojo; esqueletos commiteados en local para T22 | AC-1, 25, 26, 30 | C | ☐ |
| T22 | `ProgressEmpty.tsx`, `WeekList.tsx`, `PainSessionList.tsx` y sus `.module.css` | `app/pages/progress` | T21 en verde; stylelint, Prettier y `tsc` limpios | Ídem | Q | ☐ |
| T23 | Pruebas de la página (`progress-page.test.tsx`, módulos reales, `Chart` con `vi.mock`, programa sembrado el lunes 4-ene-2027): AC-1 a AC-11, AC-20, AC-25, AC-26, AC-28, AC-29, AC-33, AC-36 y los estados de spec §6.4; pestañas con teclado; foco de la hoja | `app` | Pruebas en rojo | Spec §4.1 a §4.4 | C | ☐ |
| T24 | `ProgressPage`, `ProgressTabs`, `ExercisePanel`, `ExercisePicker`, `PainPanel`, `ProgressChart` y sus `.module.css` (plan §6.4) | `app/pages/progress` | T23 y T21 en verde; stylelint; `npm run lint` | Ídem | C | ☐ |
| T25 | Revisión visual a 390 y 320 px en Chromium y WebKit (las dos pestañas, la hoja, los vacíos, Dominadas con asistencia y lastre, nombres largos); `npm run size`: "Initial JS" ≤ 187 kB y el límite de la segunda entrada fijado con lo medido más 5 kB | `app` | Capturas; E2E en local | AC-31, AC-32 (parte) | C | ☐ |

**Punto de control D:** PR "progress: screen". Visible: la pestaña "Progreso" completa.

## E. Verificación y cierre

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T26 | E2E: `tests/e2e/progress.spec.ts` (sembrar semanas con `putRows`, elegir ejercicio en la hoja, ver la gráfica dibujada, cambiar a "Dolor lumbar", abrir una sesión y volver a la pestaña); en `a11y.spec.ts` las dos pestañas, la hoja y el vacío (axe, 320 px); en `pwa.spec.ts` "Progreso" sin conexión por primera vez (AC-35) | `tests/e2e` | Chromium y WebKit en verde; mutantes E2E detectados tras reconstruir (sin `replace` en la URL, trozo fuera del precache) | AC-4, 5, 9, 32, 33, 35 | C | ☐ |
| T27 | Verificación en el iPhone, en desarrollo después de fusionar D: con un respaldo de prueba de varias semanas restaurado **solo en desarrollo**, las dos pestañas, la hoja, VoiceOver en el resumen y las listas, nitidez del canvas, modo avión, y el tiempo de abrir "Progreso" (plan §9) | — | Lista de la spec revisada; tiempo anotado aquí | AC-1 a 36 (manual) | U | ☐ |
| T28 | Cierre: `CHANGELOG.md` `[Sin publicar]`; fila de la 012 en `specs/README.md` como "Hecha" con sus PR; `design-progreso.md` como "implementado"; ADR-0014 a "Aceptado" con la evidencia de T22 (handoff); `handoff.md`; release `v0.5.0` (`release.md`) | docs | Revisión | — | C | ☐ |

**Punto de control E:** PR "progress: e2e and close".

## Notas

- **Olas en D:** T19, T20 y T21 primero. Con T21 en rojo en un commit local, se lanza T22 (Q) en segundo plano y se trabajan T23 y T24 mientras tanto. T25 espera a T22 y T24.
- **Tarea `Q` (T22):** como la 011 T20 (ver sus notas en [`011-deload/tasks.md`](../011-deload/tasks.md)): worktree aparte desde el commit en rojo, calentamiento, hasta 3 intentos y después escala a Opus; se verifica en el repo principal.
  - **`allowed.txt`:** `src/app/pages/progress/ProgressEmpty.tsx`, `WeekList.tsx`, `PainSessionList.tsx` y sus `.module.css`. Ni `ProgressPage`, ni `format.ts`, ni las pruebas.
  - **Son hojas:** reciben los textos ya formateados y los datos por props; no usan hooks, servicios ni el reloj. El brief copia los extractos de spec §6.2 a §6.5 y del plan §6.4 (estilos), apunta a las pruebas y a los esqueletos, y recuerda las reglas de stylelint (solo variables, clases en camelCase, `cx()` de `@/shared/ui`) y que los enlaces son `<Link>` de React Router.
  - **Evidencia para ADR-0014:** la misma de la 010 y la 011, por intento. Con esta tarea se completa la que el ADR pide para pasar a "Aceptado" (handoff).
- **Datos de prueba en el iPhone (T27):** tus datos reales se perdieron el 13-dic y el programa reinicia el 4-ene-2027, así que la gráfica no tendrá semanas reales a tiempo. El respaldo de prueba se genera con un script de una sola vez (no se sube) y se restaura **solo en desarrollo**; producción no se toca.
- **Stryker:** los reportes no se suben. Los sobrevivientes equivalentes se anotan en la tarea, con el mutante y el motivo.
- **T1 a T4 (14-dic-2026):** línea base de Stryker antes del refactor: 0 sobrevivientes. Los esqueletos son constantes que lanzan (sin parámetros sin usar, para el lint). `bestOf` y `beats` trabajan con `BestSet` (`weightKg` `null` en `reps` y `time`, como pide el contrato); `deload.test.ts` siguió en verde sin tocarlo. Antes de las pruebas de T3 se fijó en el contrato el caso (x′) de RN-PRG-26: un ítem con series que no está en `candidates` se salta, también si es `isPrimary`. La comprobación "la semana toca el deload manual" se extrajo a `touchesWindow` en `deload.ts`, que usan `isStalled` y `weeklyBest`. `index.ts` exporta los tipos `BestSet`, `ProgressSession` y `WeeklyBest`; `ExerciseProgress` y `Progress` llegan con `getProgress` (T10). Cobertura de `best-set.ts` y `weekly-best.ts`: 100%. Stryker: 712 mutantes en el dominio, 0 sobrevivientes (26 en `best-set.ts`, 61 en `weekly-best.ts`, 112 en `deload.ts`).
- **T5 (14-dic-2026):** las pruebas de `plan` no importan el seed de `app`, así que el caso (m) (seed real → `[1, 5, 9, 15]`) va en `app/seed/__tests__/plan-seed.test.ts` y los demás en `schedule.test.ts`. Se fijó en el contrato el caso (o′): una clave de `weekFactors` fuera del rango de su bloque no marca la semana, como en `getPosition`. Mutantes a mano: 5, todos muertos (`≤ 1`, sin el bloque de descarga, sin ordenar, con repetidos, sin entrada como ligera).
- **T6 y T7 (14-dic-2026):** el orden de RN-HLT-14 (`latestFirst`) pasa del servicio al dominio de `health`, y lo usan `getPainSummary` y `recentPain`. Mutantes a mano: 4, todos muertos (orden como texto, empate ascendente, `limit` ignorado, sin la guarda de `limit ≤ 0`).
- **T8 (14-dic-2026):** `programWeek` va en `ExerciseSession` después de `date`; el `session()` de `progression.test.ts` lo arma con 1. Mutantes a mano: 2, muertos (`programWeek` fijo en `null` y en 1).
- **T9 y T10 (14-dic-2026):** las pruebas de `getProgress` van en `progression.test.ts` con las API falsas de siempre, que ahora también cuentan `getBlocks` y `listWorkouts` y pueden fallar; la fila de `progressionSettings` falla cerrando la base. `ExerciseProgress` y `Progress` viven en `application/service.ts` (usan `Exercise` de `plan`, que el dominio no importa) y salen como tipos por `index.ts`. `compose` no cambió: ya pasaba `training` y el `plan` original completos. Mutantes a mano: 9, todos muertos (`listWorkouts` y `weeklyBest` sin `startDate`, `limit` en el historial, `manualDeloadFrom` ignorado, la sesión más antigua, `lightWeeks` ignorado, sin quitar los ejercicios sin semanas, `isPrimary` ignorado).
- **T11 y T12 (14-dic-2026):** las pruebas de `useProgress` van en `app/__tests__/progress-hook.test.tsx`, no en `progression`: necesitan los módulos reales y las pruebas de un módulo no importan otros (ADR-0008), como `progression-hooks.test.tsx`. "Otra pestaña" (AC-34) es una escritura por la API sobre la misma base, como en las demás pruebas de hooks. Mutantes a mano: 2, muertos (no lanza, sin clave).
- **T13 y T14 (14-dic-2026):** Mutantes a mano: 5, todos muertos (sin ordenar, `limit` fijo en 2 y en 12, no lanza, sin clave). **Presupuesto:** "Initial JS" pasó de 186.1 a 186.73 kB con el punto B (`getProgress` y `lightWeeks` entran en el inicial); a T18 le quedan 0.27 kB para su "≤ 187 kB".
- **T15 (14-dic-2026):** `size-limit` falla (exit 1) si una entrada no encuentra archivos, y el trozo aparte no existe hasta T18; por eso T15 solo parte la primera entrada (`index-*.js` y `workbox-window*.js`) y la segunda entra en T18, con el trozo, para que cada commit deje el CI verde. "Initial JS": 186.73 kB, igual que antes. Las dos reglas nuevas quedan probadas con fixtures en `tests/architecture/boundaries.test.ts` (un `violates-*` por regla y dos `valid-*`: `uplot` desde `Chart` y `Chart` desde `pages/progress/`); quitar cada regla hace fallar su prueba. También se probó a mano que un archivo `pages/progress-probe.ts` (mismo prefijo, fuera de la carpeta) viola la segunda. Los 6 avisos moderados de `npm audit` ya estaban (Stryker); `uplot` no tiene dependencias.
