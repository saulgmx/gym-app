# Tareas: Progresión de carga

**Plan:** `specs/010-progresion/plan.md`

Cada tarea es pequeña (≤ 1-2 h), deja el CI verde y tiene una verificación concreta.

- **Prueba primero** (P-5, ADR-0015): en `progression` no hay excepciones. La tarea de pruebas va antes que la de implementación; el commit en rojo se queda local y se sube con la tarea que lo pone en verde. En `training` (`plannedSets`) y en `app`, las pruebas se escriben primero dentro de la misma tarea, con su commit en rojo local.
- **Antes de escribir pruebas:** revisar si el contrato deja comportamientos sin definir. Si los deja, proponerlos y, con tu aprobación, escribirlos en los docs antes del código.
- **Mutaciones:** en el dominio de `progression`, con Stryker (`npm run mutate`, ADR-0020, plan §6.6); cada sobreviviente se mata con una prueba o se anota aquí como equivalente, con el motivo. En el resto, a mano tras cada prueba en verde (C-5, guía §3).
- **Al cerrar cada tarea:** `npx tsc -b --force`.
- **Excepciones a la prueba previa** (solo fuera de `progression`): T1 (herramienta, sin comportamiento propio), el CSS de T15 y T19 (estilos; el comportamiento lo cubren T14 y T18) y la colocación visual de T16 y T20 (revisión visual; los textos y el orden los cubren pruebas escritas antes). T22 y T23 no tienen código.

**Responsable:** C = Claude Code · Q = Qwen 3.6 35B local con `~/qwen-calib/run-qwen.sh` (ADR-0014 propuesto; solo hojas de UI: el dominio de `progression` y la restricción lumbar no se delegan) · U = usuario (requiere tu dispositivo o una decisión tuya).

## A. Dominio de `progression`

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T1 | Instalar Stryker (ADR-0020): `@stryker-mutator/core` y `@stryker-mutator/vitest-runner` con versión exacta en `devDependencies`; `stryker.config.json` (runner de Vitest, `mutate: ["src/modules/progression/domain/**/*.ts"]`, sin `break`); `npm run mutate`; los reportes en `.gitignore` | herramientas | `npm ci --strict-allow-scripts` sin errores; `npm run lint` y `npm test` en verde; `npm run mutate` arranca con Vitest 5 sobre el dominio vacío (0 mutantes, sin error). Trivy lo revisa el CI del PR | ADR-0020 | C | ☑ |
| T2 | Pruebas de la rejilla y la escalera (`progression/__tests__/steps.test.ts`) con un esqueleto de `domain/steps.ts` (firmas que lanzan): subir y bajar en la rejilla con los ejemplos del contrato §7 (60 → 62.5, 20 → 22, 60 → 57.5 y 52.5, máquina 40 → 35); fuera de la rejilla (21 → 24); empate (100 → 105); nunca < 0 y `w = 0`; escalera (−10 → −5 → 0 → 2.5; 0 → −5; 2.5 → −5 por dolor; −7.5 → −5 y −10, −15 por dolor); centésimas enteras (sin errores de coma flotante) | `progression/domain` | Pruebas en rojo | RN-PRG-10, 11, 14; plan §7 (h), (i), (j), (p), (q) | C | ☑ |
| T3 | Implementar `domain/steps.ts` | `progression/domain` | T2 en verde; `npm run lint`; **prueba inicial de Stryker** (ADR-0020): corre, informe revisado, sobrevivientes muertos o anotados. Si Stryker no sirve, se anota aquí, ADR-0020 pasa a `Obsoleto` y el resto de la spec usa mutantes a mano | Ídem | C | ☑ |
| T4 | Pruebas de los mensajes (`messages.test.ts`) con esqueleto de `domain/messages.ts`: cada fila de la spec §6.2 (incluidos RIR sin anotar y los de dolor), la tabla de asistencia y lastre por zona, `headline` y `detail` (`null` sin motivo; `first_time` con "Primera vez"), formato del peso sin ceros de más | `progression/domain` | Pruebas en rojo | RN-PRG-13, 17; spec §6.2 | C | ☑ |
| T5 | Implementar `domain/messages.ts` | `progression/domain` | T4 en verde; `npm run lint`; Stryker sobre `messages.ts` | Ídem | C | ☑ |
| T6 | Pruebas de `suggest` (`suggest.test.ts` y `safety.test.ts`) con esqueleto de `domain/suggest.ts` y sus tipos (plan §6.1): precedencia RN-PRG-00 a 07; ejemplos del contrato §7; casos (a) a (g), (k) a (o) y (r) del plan §7; RN-PRG-15 (rango de la sesión anterior); `targetReps`, `targetRir`, `reason` y `computedAt`; RN-PRG-02 con `deload: true`. En `safety.test.ts`, la propiedad: para un catálogo de prueba con ejercicios `high` y un juego de historiales, `kind === 'blocked'` y nunca un peso; para todo ejercicio, `exerciseId` de la salida = el de la entrada | `progression/domain` | Pruebas en rojo | RN-PRG-00 a 07, 12, 14, 15; AC-1 a 13, 16, 27, 28 (dominio) | C | ☑ |
| T7 | Implementar `domain/suggest.ts`; exportar `Suggestion` y los tipos públicos por `index.ts` | `progression/domain` | T6 en verde; `npm run lint`; `npm run test:coverage` con el dominio > 80%; `npm run mutate` sobre todo el dominio, sobrevivientes muertos o anotados | Ídem | C | ☑ |

**Punto de control A:** PR "progression: domain". No cambia nada visible.

## B. Lectura y prellenado

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T8 | `ExerciseSession.plannedSets` (contrato `training` decisión 41) | `training` | Pruebas primero en `history.test.ts` y `dexie-repository.test.ts` (el `plannedSets` del ítem de cada workout, con dos workouts de series planificadas distintas); mutantes a mano detectados (toma el `plannedSets` de otro ítem, cuenta las series hechas) | RN-TRN-08 | C | ☑ |
| T9 | Pruebas de la API (`progression.test.ts`) con API falsas en memoria de `training`, `plan` y `health` y un esqueleto de `createProgression`: lecturas en lote (cuenta de llamadas: una de catálogo, una de resumen de dolor, una de historial por ejercicio con `limit: 5`, una de dolor por workouts); ID desconocido (`null`, fuera del `Map`); `deload: false`; dolor de `history[0]`; `PainSummary.latest` y `threshold`; `getPrefill`: `weightKg` (RN-PRG-16), `message` y `tone` por tipo; los errores se propagan (no se atrapan) | `progression/application` | Pruebas en rojo | RN-PRG-16; AC-15 (parte de `progression`) | C | ☐ |
| T10 | Implementar `application/` (`createProgression`, `getSuggestion`, `getSuggestions`, `suggestionProvider`) y exportar por `index.ts` | `progression/application` | T9 en verde; `npm run lint` (fronteras: solo `index.ts` de otros módulos); mutantes a mano detectados (dolor de la sesión equivocada, sin `limit`, `tone` cambiado, prellenado con peso en `blocked`) | Ídem | C | ☐ |
| T11 | Pruebas de los hooks (`hooks.test.tsx`, `fake-indexeddb`, módulos reales): `undefined` mientras cargan y con otra clave; se actualizan al cerrar una sesión y al registrar dolor; un error se registra con `console.error` y da `null` o `Map` vacío, sin lanzar; con `[]` no consulta | `progression/ui` | Pruebas en rojo | Plan §6.2; spec §6.4 | C | ☐ |
| T12 | Implementar `useSuggestion` y `useSuggestions` en `ui/hooks.ts` y exportarlos | `progression/ui` | T11 en verde; `npm run lint`; mutantes a mano detectados (lanza el error, sin clave) | Ídem | C | ☐ |
| T13 | `compose.ts`: proveedor que delega en `progression` y `createProgression` con sus dependencias (plan §6.2); quitar `nullSuggestions`; el falso de `test-app.tsx` | `app` | Pruebas primero en `session-suggestion.test.tsx` (módulos reales, seed, `fake-indexeddb`): el peso prellenado de AC-1 a 12, AC-14 (alternativa), AC-15 (proveedor que falla), AC-17, AC-18, AC-19 (restaurar un respaldo) y AC-28; `app/__tests__/db.test.ts` sin cambios (AC-20); mutantes a mano detectados (proveedor nulo, `progression` creado sin `health`) | RF-12; AC-1 a 15, 17 a 20, 28 (prellenado) | C | ☐ |

**Punto de control B:** PR "progression: suggestions and prefill". Visible: el peso empieza prellenado al empezar la sesión, todavía sin banner.

## C. Banner y "Hoy subes"

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T14 | Pruebas de `SuggestionBanner` (`suggestion-banner.test.tsx`) y su esqueleto con las props del contrato (`{ suggestion }`), exportado por `index.ts`: `headline` y `detail` en dos `<p>`, sin `detail` un solo `<p>`, `data-kind`, sin región viva ni controles | `progression/ui` | Pruebas en rojo; esqueleto commiteado en local para T15 | Spec §6.1; plan §6.3 | C | ☐ |
| T15 | `SuggestionBanner.tsx` y `SuggestionBanner.module.css` (plan §6.3: caja `--surface-2`, `headline` 22 px Space Grotesk 700, `detail` 13 px `--text-muted`, borde izquierdo de 3 px por `data-kind`, `overflow-wrap: anywhere`) | `progression/ui` | T14 en verde; `npm run lint` (stylelint); `npx tsc -b --force` | Ídem; AC-26 (parte) | Q | ☐ |
| T16 | El banner en la sesión: `useSuggestion` del ejercicio elegido del ítem; en la tarjeta completa entre el `h1` y los chips, en la compacta bajo la línea de series; nada mientras carga o sin sugerencia | `app` | Pruebas primero en `session-suggestion.test.tsx`: los textos de AC-1 a 13 y 28 en los dos modos, AC-14 (banner de la alternativa), AC-15 (sin banner); revisión visual a 390 y 320 px | AC-1 a 15, 28 (banner) | C | ☐ |
| T17 | `formatRiseValue` en `app/pages/today/format.ts` (plan §6.4) | `app` | Pruebas primero en `today-format.test.ts`: "62.5 kg", "Asist. 5 kg", "Sin asistencia", "Lastre 2.5 kg", "9 reps", "45 s"; mutantes a mano detectados (signo de la asistencia, "reps" en `time`) | AC-21, AC-24 | C | ☐ |
| T18 | Pruebas de "Hoy subes": componente (`today-rises-list.test.tsx`: `h3`, `ul`, separador oculto, nada con lista vacía) con esqueleto de `TodayRises` (`{ rises }`); y la página (`today-rises.test.tsx` de integración): AC-21 (filas y orden), AC-22, AC-23 (sesión en curso, descanso, cardio, día hecho, otra sesión cerrada hoy), AC-24 | `app` | Pruebas en rojo; esqueleto commiteado en local para T19 | AC-21 a 24 | C | ☐ |
| T19 | `TodayRises.tsx` y `TodayRises.module.css` (plan §6.4: caja `--surface-2`, `h3` con la flecha `aria-hidden` en `--accent`, nombre a la izquierda y valor a la derecha en Space Grotesk 700 `--accent`, separador oculto) | `app/pages/today` | La parte de componente de T18 en verde; `npm run lint`; `npx tsc -b --force` | Ídem | Q | ☐ |
| T20 | `TodayPage` llama a `useSuggestions` (con `[]` cuando no aplica) y pasa `rises` a `DayCard`, que pinta `TodayRises` entre los chips y "Empezar sesión" | `app` | T18 en verde; mutantes a mano detectados (incluye `hold`, usa la alternativa, se ve con el día hecho); revisión visual a 390 y 320 px; `npm run size` ≤ 185 kB (plan §6.5) | AC-21 a 24 | C | ☐ |

**Punto de control C:** PR "progression: banner and Hoy subes". Antes de abrirlo, los E2E en local (toca "Hoy" y la sesión).

## D. Verificación y cierre

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T21 | E2E: `tests/e2e/progression.spec.ts` (cerrar Full body A con Press de banca 3 × 10 con 60 kg y RIR 1, y en la siguiente Full body A ver 62.5 kg prellenado, el banner y "Hoy subes"; lo mismo sin conexión) y en `a11y.spec.ts` la sesión con el banner y "Hoy" con "Hoy subes" (axe, 320 px) | `tests/e2e` | Chromium y WebKit en verde; mutantes E2E detectados tras reconstruir (sin prellenado, recuadro sin contraste) | AC-17, 25, 26 | C | ☐ |
| T22 | Verificación en el iPhone (C-6), en desarrollo después de fusionar C: prellenado, banner en los dos modos, "Hoy subes", modo avión. Decidir la flecha del banner (plan §6.3). Revisar el caso (o) en Dominadas (contrato, decisión 11): en 0 sin llegar al mínimo dos veces dice "Sigue sin asistencia…" en vez de proponer asistencia; si molesta, la salida recomendada es marcar en el catálogo de `plan` qué ejercicios admiten asistencia (spec aparte) | — | Lista de la spec revisada; decisión de la flecha anotada aquí | AC-1 a 28 (manual) | U | ☐ |
| T23 | Cierre: ADR-0020 a `Aceptado` (u `Obsoleto` según T3 y T7) con su fila del índice; `CHANGELOG.md` `[Sin publicar]`; fila de la 010 en `specs/README.md` como "Hecha" con sus PR; `handoff.md` | docs | Revisión | — | C | ☐ |

**Punto de control D:** PR "progression: e2e and close".

## Notas

- **Olas en C:** T14 primero. En cuanto su esqueleto y sus pruebas en rojo están en un commit local, se lanza T15 (Q) en segundo plano y se trabajan T17 y T18 mientras tanto. Con T18 en rojo, se lanza T19 (Q). T16 espera a T15; T20 espera a T19.
- **Tareas `Q` (T15 y T19):** igual que la 009 T10 (ver las notas de [`009-temporizador/tasks.md`](../009-temporizador/tasks.md)): worktree aparte desde el commit en rojo, calentamiento antes de cada intento, hasta 3 intentos y después escala a Opus; se verifica en el repo principal con el estado final del worktree.
  - **`allowed.txt`:** T15, `src/modules/progression/ui/SuggestionBanner.tsx` y su `.module.css`; T19, `src/app/pages/today/TodayRises.tsx` y su `.module.css`. Ni `index.ts` ni las pruebas.
  - **Son hojas:** reciben sus props (`{ suggestion }`, `{ rises }`) y no usan hooks, servicios ni el reloj. El brief copia los extractos del plan §6.3 o §6.4 que necesita, apunta a las pruebas y al esqueleto, y recuerda las reglas de stylelint (solo variables, clases en camelCase, `cx()` de `@/shared/ui`).
  - **Evidencia para ADR-0014:** la misma de la 009 T16, por intento; se suma a la de la 012, después de la cual el ADR pasa a `Aceptado`.
- **Stryker:** los reportes no se suben. Los sobrevivientes equivalentes se anotan en la tarea, con el mutante y el motivo.
- **T1 (13-dic-2026):** Stryker 10.1.1 corre con Vitest 5.1.0 (runner `vitest`, modo `related`); con el dominio vacío instrumenta 0 mutantes y termina sin error gracias a `allowEmpty: true`. Dos avisos de dependencias, evaluados como pide ADR-0016:
  - `qs@6.15.1` (moderado, GHSA-q8mj-m7cp-5q26 y otros): lo fija `typed-rest-client`, que Stryker usa solo para su reporter de dashboard (no lo usamos). Se corrige con `overrides` a `qs@6.17.2` (minor compatible) en vez de aceptar el riesgo.
  - `minimatch@10.2.6` llega también con `@stryker-mutator/core`: son los mismos CVE ya aceptados en `.trivyignore` para `workbox-build` (herramienta local con globs propios); se amplía el comentario de esa entrada, sin cambiar la fecha de vencimiento.
- **T3 (13-dic-2026), prueba inicial de Stryker:** corre sin ajustes sobre `steps.ts`: 57 mutantes, 56 muertos y 1 por *timeout* (el `i++` del bucle de `ladderDown` cambiado a `i--`), 0 sobrevivientes, en unos 4 s. ADR-0020 sigue adelante.
- **T4 y T5 (13-dic-2026):** la spec §6.2 no cubría cinco textos (la `M` de `increase`, la zona en "Anota el RIR" y en la bajada por rendimiento, el `hold` sin bajada posible y el deload sin peso); se escribieron en el contrato (§6.1, "Textos sin fila", decisión 10) antes de las pruebas. Stryker sobre `messages.ts`: 191 mutantes, 0 sobrevivientes.
- **T6 (13-dic-2026):** antes de las pruebas se cerraron en el contrato (decisión 11 y §6.1): la contradicción entre el caso (o) y dos ejemplos de §7 (gana (o): sin asistencia en las sesiones evaluadas, la escalera no baja de 0; el dueño del producto lo revisa en T22), el mínimo de RN-PRG-05 por sesión, la `N` de `add_rep` (series contadas), el `ruleId` de los `hold` derivados y los datos tolerados (nulos y pesos negativos fuera de la escalera cuentan como 0).
- **T7 (13-dic-2026):** cobertura del dominio 100% de líneas y 98.85% de ramas. Stryker sobre todo el dominio: la primera corrida dejó 7 sobrevivientes de 523. Tres se mataron con pruebas que faltaban (justo en el mínimo no es "bajo el mínimo", una sola serie con asistencia basta para (o), `targetReps` del `hold` sin bajada). Cuatro eran equivalentes por cómo estaba escrito el código (`null > 3` es `false`; `''` se comportaba como `'performance'` o como `'reps'`); en vez de anotarlos, se reescribieron esas líneas (`?? 0`, `switch` exhaustivo, tablas por unidad) para que el mutante cambie el resultado. Corrida final: 514 mutantes, 513 muertos, 1 por *timeout*, 0 sobrevivientes, ninguno anotado como equivalente.
