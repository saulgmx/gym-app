# Tareas: Deload

**Plan:** `specs/011-deload/plan.md`

Cada tarea es pequeña (≤ 1-2 h), deja el CI verde y tiene una verificación concreta.

- **Prueba primero** (P-5, ADR-0015): en `progression` y `health` no hay excepciones. La tarea de pruebas va antes que la de implementación; el commit en rojo se queda local y se sube con la tarea que lo pone en verde. En `plan`, `data`, `shared` y `app`, las pruebas se escriben primero dentro de la misma tarea, con su commit en rojo local, salvo donde se indica.
- **Antes de escribir pruebas:** revisar si el contrato deja comportamientos sin definir. Si los deja, proponerlos y, con tu aprobación, escribirlos en los docs antes del código.
- **Mutaciones:** en el dominio de `progression`, con Stryker (`npm run mutate`, ADR-0020), que ya cubre `domain/deload.ts`; cada sobreviviente se mata con una prueba o se anota aquí como equivalente, con el motivo. En el resto, a mano tras cada prueba en verde (guía §3).
- **Al cerrar cada tarea:** `npx tsc -b --force`.
- **Excepciones a la prueba previa:** el CSS de T18 y T20 (estilos; el comportamiento lo cubren T16 y T17); el cambio de `PainNotice` y `RedFlagsChecklist` a `Note` en T18 (refactor sin comportamiento nuevo, cubierto por `pain-ui.test.tsx`, que no cambia); la colocación visual de T21 (revisión visual; textos, orden y foco los cubren pruebas escritas antes). T23 y T24 no tienen código.

**Responsable:** C = Claude Code · Q = Qwen local con `~/qwen-calib/run-qwen.sh` (ADR-0014 propuesto; solo hojas de UI: los dominios de `progression` y `health` y la restricción lumbar no se delegan) · U = usuario (requiere tu dispositivo o una decisión tuya).

## A. Dominio y datos

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T1 | Pruebas de `domain/deload.ts` (`deload.test.ts`) con un esqueleto (tipos y firmas que lanzan, plan §6.1): `manualWindow`; `isStalled` con los casos (a) a (g) del plan §7 y los ejemplos de spec AC-5 a AC-12 (S1-S4 de 2027, mejor serie por peso, por reps, por menos asistencia, alternar Dominadas y Jalón, semana en curso, semana sin entrenar, semana de deload del plan y manual que toca dos semanas); `deloadStatus` con (h) a (k), cada causa sola, ninguna y combinadas (AC-13 a AC-15 en el dominio). En `safety.test.ts`, la propiedad de RN-PRG-00 también con `deload: true` | `progression/domain` | Pruebas en rojo | RN-PRG-00, 20, 21, 22; AC-5 a 15, 28 (dominio) | C || ☑ |
| T2 | Implementar `domain/deload.ts`; exportar `DeloadStatus` y sus tipos por `index.ts` | `progression/domain` | T1 en verde; `npm run lint`; `npm run test:coverage` con el dominio > 80%; `npm run mutate`, sobrevivientes muertos o anotados | Ídem | C || ☑ |
| T3 | Pruebas de `overThresholdTwice` (`pain-alerts.test.ts`: [5, 4] → true, [5, 2] y [5] → false, con banderas en la última → true) y de `getPainSummary` con el campo (`health-service.test.ts`: vacío → `false`; coincide con el dominio; con `persistentAlert` `red_flag` sigue en true), con un esqueleto que lanza | `health/domain`, `application` | Pruebas en rojo | RN-HLT-04, 17 | C || ☑ |
| T4 | Implementar `overThresholdTwice`, usarla en `persistentAlert` y añadir el campo a `PainSummary` | `health` | T3 y las pruebas de alertas existentes en verde; mutantes a mano detectados (umbral `≥`, una sola entrada, prioridad aplicada al campo) | Ídem | C || ☑ |
| T5 | `plan`: `applyDeload` (RN-PLN-30) y `listExercises` | `plan/domain`, `application` | Pruebas primero en `schedule.test.ts` (casos (s) a (v): semana 15 igual, 0.5 en lugar de 0.7, mínimo 1, 1.5 → 2, cardio y descanso, `none`, sin mutar la entrada) y en `plan-service.test.ts` (`listExercises` por `id`, con y sin `maxRisk`); mutantes a mano detectados (multiplica los factores, sin `max(1, …)`, RIR sin cambiar, cambia `none`) | RN-PLN-30; AC-16 (series) | C || ☑ |
| T6 | `data` y `shared`: `DataPort.missingData` y RN-DAT-02 paso 4 | `shared/kernel`, `data` | Pruebas primero en `envelope.test.ts` (caso (n): falta un `optional` → sin error y no sale en `missing`; falta uno sin `missingData` → `module-mismatch`; presente e inválido → `invalid-module-data`) y en `data-service.test.ts` (el valor de `missingData` pasa por `describe` e `importData` en su orden); mutantes a mano detectados (acepta cualquier módulo que falte, `missingData` ignorado al importar) | RN-DAT-02; AC-25 (parte de `data`) | C | ☐ |
| T7 | Pruebas de la tabla y del puerto de `progression` (`data-port.test.ts`, `fake-indexeddb`) con un esqueleto de `progressionStores` y `dataPort`: casos (l) y (m), `version 1`, `order 35`, `missingData`, `describe` vacío, `current()` `{}`, solo `fromVersion` 1, `importData` reemplaza | `progression/infrastructure` | Pruebas en rojo | RN-PRG-24 | C | ☐ |
| T8 | Implementar `progressionStores`, el repositorio de `progressionSettings` y el `dataPort` (esquema Zod estricto) | `progression/infrastructure` | T7 en verde; `npm run lint` | Ídem | C | ☐ |
| T9 | `app`: base v4 y registro del puerto | `app` | Pruebas primero en `db.test.ts` (v3 con datos → v4 sin perder nada, sin deload manual: AC-23) y `backup-roundtrip.test.ts` (ida y vuelta con y sin deload, AC-24; un respaldo v3 sin `progression` se restaura, AC-25; restaurar sin deload quita el activo, AC-26; el CSV no cambia, AC-27); mutantes a mano detectados (sin registrar el puerto, sin `missingData`) | AC-23 a 27 | C | ☐ |

**Punto de control A:** PR "deload: domain and data". No cambia nada visible; la base pasa a v4.

## B. Estado y deload manual

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T10 | Pruebas de la API (`progression.test.ts`) con API falsas en memoria de `plan`, `training` y `health`, `fake-indexeddb` para la tabla y un esqueleto de los métodos nuevos: lecturas de `getDeloadStatus` (cuenta de llamadas: `getPosition` de hoy y de los lunes y domingos de S1-S4, una `listExercises`, un historial por `isPrimary` con `before`, un resumen de dolor); `startManualDeload` y `endManualDeload` con (o) y (p); `isManualDeloadActive`; `getSuggestions` con `deload` según (r), sin leer historial de `isPrimary`; (q); los errores se propagan | `progression/application` | Pruebas en rojo | RN-PRG-02, 20, 22; AC-1 a 3, 16, 19, 20 (API) | C | ☐ |
| T11 | Implementar `getDeloadStatus`, `isManualDeloadActive`, `startManualDeload`, `endManualDeload` y el `deload` de `getSuggestions`; `createProgression` con `db` y las nuevas dependencias de `plan` | `progression/application` | T10 en verde; `npm run lint` (fronteras); mutantes a mano detectados (`deload: false` fijo, manual `upcoming` como activo, sin transacción, `limit` en el historial, `scheduled` del plan decorado) | Ídem | C | ☐ |
| T12 | Pruebas de `useDeloadStatus` (`app/__tests__/progression-hooks.test.tsx`, módulos reales): `undefined` mientras carga y con otra fecha; se actualiza al activar, al terminar, al cerrar una sesión y al registrar dolor; un error da `null` y se registra, sin lanzar | `progression/ui` | Pruebas en rojo | Plan §6.3; AC-29 (hook) | C | ☐ |
| T13 | Implementar `useDeloadStatus` y exportarlo | `progression/ui` | T12 en verde; mutantes a mano detectados (relanza, sin clave) | Ídem | C | ☐ |
| T14 | `compose.ts`: `plan` decorado (plan §6.4) para `training` y para la app; `createProgression` con `db` y el `plan` original | `app` | Pruebas primero en `compose.test.ts` (módulos reales, seed, `fake-indexeddb`): con el deload manual, `getTodayPlan` a la mitad y RIR 4, y la sesión que se empieza también (AC-16, 17); el 7 sí y el 8 no (AC-19); terminar lo devuelve (AC-20); sesión en curso sin cambios (AC-22); `isManualDeloadActive` que falla → día sin cambios y error registrado (AC-29); semana 15 sin cambios (AC-1); `getWeekPlan` sin decorar; `progression` ve `scheduled` del plan original; mutantes a mano detectados | RN-PRG-23; AC-1, 16, 17, 19, 20, 22, 29 | C | ☐ |

**Punto de control B:** PR "deload: status and manual deload". Visible: en la semana 15 el banner dice "Semana de descarga" (aún sin aviso ni botón en "Hoy").

## C. "Hoy"

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T15 | Textos del aviso y de los diálogos en `today/format.ts` (`formatDeloadNotice(status)` y los de los diálogos, spec §6.1 y §6.3) | `app` | Pruebas primero en `today-format.test.ts`: cada fila de la tabla de spec §6.1 (las tres recomendaciones, manual vigente con "domingo 7 de febrero", programado con "del lunes 8 al domingo 14 de febrero", semana 15 sin aviso) y los dos diálogos; mutantes a mano detectados (causas en otro orden, fecha `from` en vez de `to`) | Spec §6.1, §6.3; AC-5, 13, 15, 16 (textos) | C | ☐ |
| T16 | Pruebas de `Note` (`shared/ui/__tests__/note.test.tsx`) con un esqueleto: `data-tone`, icono `aria-hidden` por tono, contenido libre (texto y un botón), atributos que pasan (`role`, `data-*`), sin `className` desde fuera | `shared/ui` | Pruebas en rojo | Plan §6.5 | C | ☐ |
| T17 | Pruebas de `DeloadNotice` y `DeloadStartButton` (`today-deload-list.test.tsx`) con sus esqueletos (props: el texto, la etiqueta del botón y `onAction`): `role="note"`, un botón con su texto, sin `aria-live`; el botón del final, de ancho completo | `app/pages/today` | Pruebas en rojo; esqueletos commiteados en local para T20 | Spec §6.1, §6.2, §6.6 | C | ☐ |
| T18 | `Note.tsx` y `Note.module.css` en `shared/ui` (la caja de `SafetyNote`; tono `neutral` con `--border` y un icono de información); `PainNotice` y `RedFlagsChecklist` pasan a `Note tone="warn"` y se borra `SafetyNote` | `shared/ui`, `health/ui` | T16 en verde; `pain-ui.test.tsx` y `hooks.test.tsx` de `health` sin cambios y en verde; `npm run lint` (stylelint); revisión visual del aviso de dolor y del Cierre sin cambios | Plan §6.5 | C | ☐ |
| T19 | `TodayPage`: espera a `useDeloadStatus`; `DeloadNotice` debajo del aviso de dolor; `DeloadStartButton` después de "Otra sesión de esta semana"; un solo `ConfirmDialog`; errores y foco (plan §6.5) | `app` | Pruebas primero en `today-deload.test.tsx` (módulos reales): AC-4 (semana 15), AC-5 y AC-13 (aviso y botón), AC-15 (un aviso con las dos causas), AC-16 y AC-20 (activar y terminar con confirmación; cancelar no cambia nada), AC-18, AC-21; con sesión en curso no hay nada (D2); "Hoy" no pinta hasta tener el estado; error → sin aviso ni botón; foco al confirmar y al cancelar; `deload-already-active` de otra pestaña cierra sin mensaje | AC-4, 5, 13, 15, 16, 18, 20, 21, 29 | C | ☐ |
| T20 | `DeloadNotice.tsx`, `DeloadStartButton.tsx` y sus `.module.css` (spec §6.1 y §6.2: `Note tone="neutral"`, botón secundario de 48 px con borde neutro como "Otra sesión de esta semana") | `app/pages/today` | T17 en verde; stylelint, Prettier y `tsc` limpios | Spec §6.1, §6.2 | Q | ☐ |
| T21 | Colocación final en `TodayPage` y revisión visual a 390 y 320 px (aviso de dolor y de deload juntos, botón del final, diálogos); `npm run size` ≤ 188 kB | `app` | T19 en verde; capturas en Chromium y WebKit; E2E en local (toca "Hoy") | AC-30 (parte) | C | ☐ |

**Punto de control C:** PR "deload: Hoy notice". Antes de abrirlo, los E2E en local (toca "Hoy").

## D. Verificación y cierre

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T22 | E2E: `tests/e2e/deload.spec.ts` (activar desde el botón del final, ver la tarjeta a la mitad con "Descarga" y "RIR 4", empezar la sesión a la mitad, terminar; lo mismo sin conexión) y en `a11y.spec.ts` "Hoy" con el aviso en sus estados y los diálogos (axe, 320 px) | `tests/e2e` | Chromium y WebKit en verde; mutantes E2E detectados tras reconstruir (sin decorar `getTodayPlan`, botón sin contraste) | AC-16, 17, 20, 30, 31 | C | ☐ |
| T23 | Verificación en el iPhone, en desarrollo después de fusionar C: activar, sesión a la mitad, terminar, modo avión, tiempo de carga de "Hoy" con tus datos (plan §9). Revisar los textos del aviso con el uso real | — | Lista de la spec revisada; tiempo de carga anotado aquí | AC-1 a 31 (manual) | U | ☐ |
| T24 | Cierre: `CHANGELOG.md` `[Sin publicar]`; fila de la 011 en `specs/README.md` como "Hecha" con sus PR; `handoff.md`; release `v0.4.0` (`release.md`) | docs | Revisión | — | C | ☐ |

**Punto de control D:** PR "deload: e2e and close".

## Notas

- **Olas en C:** T15, T16 y T17 primero. Con T17 en rojo en un commit local, se lanza T20 (Q) en segundo plano y se trabajan T18 y T19 mientras tanto. T21 espera a T20.
- **Tarea `Q` (T20):** igual que la 010 T15 y T19 (ver sus notas en [`010-progresion/tasks.md`](../010-progresion/tasks.md)): worktree aparte desde el commit en rojo, calentamiento, hasta 3 intentos y después escala a Opus; se verifica en el repo principal.
  - **`allowed.txt`:** `src/app/pages/today/DeloadNotice.tsx`, `DeloadStartButton.tsx` y sus `.module.css`. Ni `index.ts`, ni las pruebas, ni `TodayPage`.
  - **Son hojas:** reciben sus props y no usan hooks, servicios ni el reloj. El brief copia los extractos de spec §6.1, §6.2 y §6.6 y del plan §6.5, apunta a las pruebas y a los esqueletos, y recuerda las reglas de stylelint (solo variables, clases en camelCase, `cx()` de `@/shared/ui`) y que `Note` viene de `@/shared/ui`.
  - **Evidencia para ADR-0014:** la misma de la 010, por intento.
- **Stryker:** los reportes no se suben. Los sobrevivientes equivalentes se anotan en la tarea, con el mutante y el motivo.
- **T1 y T2 (14-dic-2026):** antes de las pruebas se fijó en el contrato (§6.2 (j)) que, sin recomendación, `recommendedReasons` va vacío aunque se cumplan sus causas. La propiedad de RN-PRG-00 con `deload: true` ya la cubría `safety.test.ts` desde la 010; se añadió una prueba con el nombre de AC-28 que cuenta los casos con deload. Cobertura de `deload.ts`: 100% de líneas y de ramas. Stryker: la primera corrida dejó 3 sobrevivientes de 139; dos se mataron con pruebas que faltaban (una sesión mejor que llega antes en la misma semana, un deload manual que empieza en domingo) y el tercero (`>` por `>=` en la rama de pesos distintos) era equivalente, así que se reescribió la comparación como diferencias. Corrida final: 134 mutantes en `deload.ts`, 0 sobrevivientes.
- **T3 y T4 (14-dic-2026):** `persistentAlert` llama a `overThresholdTwice`, así que RN-HLT-04 sigue en un solo sitio. Los literales de `PainSummary` de `hooks.test.tsx` (de `health`) y de las API falsas de `progression.test.ts` ganan `overThresholdTwice: false`. Mutantes a mano: 4, todos muertos (umbral `≥`, una sola entrada, la prioridad de las banderas aplicada al campo, el campo leído de `persistentAlert`).
- **T5 (14-dic-2026):** `applyDeload` busca el mínimo del rango de cada ítem en `template.items` por `order` (único en la plantilla, RN-PLN-15 (h)) y usa con `getDayPlan` la misma función de RN-PLN-05 (`plannedSetsOf`), así que `max(1, …)` lo cubren también las pruebas de RN-PLN-05. `listExercises` ordena por `id` y, sin `maxRisk`, devuelve todo; RN-PLN-22 la nombra. Mutantes a mano: 11, todos muertos (multiplica los factores, sin `max(1, …)`, RIR sin cambiar, cambia `none`, recalcula la semana 15, series del ítem equivocado, cardio sin marcar, `maxRisk` ignorado o estricto, sin ordenar, `low` por defecto).
