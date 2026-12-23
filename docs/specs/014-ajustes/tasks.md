# Tareas: Ajustes

**Plan:** `specs/014-ajustes/plan.md`

Cada tarea es pequeña (≤ 1-2 h), deja el CI verde y tiene una verificación concreta.

- **Prueba primero** (P-5, ADR-0015): en `progression` y `health` no hay excepciones. La tarea de pruebas va antes que la de implementación; el commit en rojo se queda local y se sube con la tarea que lo pone en verde. En los demás módulos y en `app`, las pruebas se escriben primero dentro de la misma tarea, salvo donde se indica.
- **Antes de escribir pruebas:** si el contrato deja un comportamiento sin definir, proponerlo y, con tu aprobación, escribirlo en los docs antes del código.
- **Mutaciones:** `npm run mutate` en el dominio de `progression`; cada sobreviviente se mata con una prueba o se anota aquí como equivalente, con el motivo. En el resto, a mano tras cada prueba en verde.
- **Al cerrar cada tarea:** `npx tsc -b --force`. **Al cerrar cada punto de control:** `npm run build && npm run size`, con la medida anotada en Notas.
- **Excepciones a la prueba previa:** el CSS de T17, T19, T21 y T23 (el comportamiento sí tiene pruebas) y la revisión visual de T24. T26 a T29 no tienen código.

**Responsable:** C = Claude Code · Q = Qwen local (ADR-0014; solo hojas, con las pruebas escritas antes por C) · U = usuario (tu dispositivo o una decisión tuya).

## A. Pasos fuera de la rejilla

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T1 | Pruebas de `steps.test.ts`: casos (a) a (h) del contrato §6.5 y (k) a (m) de §6.4; actualizar las que fijan el resultado anterior, citando RN-PRG-27. El caso (a) compara con resultados escritos a mano, no con la fórmula | `progression/domain` | Pruebas en rojo solo en los casos fuera de la rejilla o con otro paso | RN-PRG-10, 11, 14, 18, 27; AC-5 a AC-8 | C | ☑ |
| T2 | Implementar RN-PRG-27 en `gridUp` y `gridDown`, y RN-PRG-18 en `weightUp` y `weightDown` (entre 10 y 12 kg, como mucho a 10) | `progression/domain` | T1 y el resto de `progression` en verde; `npm run mutate` sin sobrevivientes nuevos | Ídem | C | ☑ |

**Punto de control A:** PR "settings: off-grid weight steps". Visible: solo cambian las sugerencias de pesos que no son múltiplos de su paso.

## B. Base v5, incrementos y umbral

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T3 | Base v5 con **las dos** tablas, `healthSettings` (`healthSettingsStores`) y `dataMeta` (`dataStores`), aunque `dataMeta` se use hasta C | `app`, `health`, `data` | Pruebas primero en `db.test.ts`: una base v4 creada con el esquema literal de `v0.7.0`, con sesiones, dolor y descarga manual, abre en v5 con todo igual y las dos tablas vacías; mutante a mano detectado (la tabla dentro de `healthStores`) | AC-32 (base) | C | ☑ |
| T4 | Pruebas de los incrementos con un esqueleto: `getSteps`, `moveStep` (casos (i) a (k)), sugerencias y "Hoy subes" con los pasos guardados, una sola lectura de `progressionSettings`; `useSteps` se actualiza y da `null` si falla | `progression/application`, `ui` | Pruebas en rojo | RN-PRG-28; AC-1, 2, 4, 9 | C | ☑ |
| T5 | Implementar `getSteps`, `moveStep` y `useSteps`; exportar `STEP_OPTIONS` y los tipos | `progression` | T4 en verde; mutantes a mano detectados (sin transacción, borra `manualDeloadFrom`, terminar la descarga borra `steps`) | Ídem | C | ☑ |
| T6 | Pruebas del umbral con un esqueleto: `getPainThreshold`, `setPainThreshold` (caso (m)), `getPainSummary` con el umbral guardado (caso (n)) y rechazo si falla su lectura; bandas y bloqueo iguales con 1, 2 y 3; `usePainThreshold` | `health/application`, `ui` | Pruebas en rojo | RN-HLT-17, 19, 23; AC-10, 13 a 15 | C | ☑ |
| T7 | Implementar el umbral; `PAIN_THRESHOLD` queda como valor por defecto. En `compose.test.ts`, primero en rojo, el recorrido completo con el umbral en 1: bajada de carga, aviso y descarga recomendada | `health`, `app` | T6 y `compose.test.ts` en verde; mutantes a mano detectados (umbral fijo, acepta 4, acepta 2.5) | Ídem; AC-11, 12 | C | ☑ |
| T8 | Pruebas de los `DataPort` v2 de `progression` (caso (l)) y `health` (caso (o)), y en `backup-roundtrip.test.ts` la ida y vuelta con ajustes cambiados y un respaldo con el formato de `v0.7.0` | `progression`, `health`, `app` | Pruebas en rojo | RN-PRG-24, RN-HLT-21; AC-33 a 35 | C | ☑ |
| T9 | Implementar los `DataPort` v2, que también leen la v1 | `progression`, `health` | T8 en verde; mutantes a mano detectados (v1 rechazada, v1 con `steps` aceptada, umbral 5 aceptado) | Ídem | C | ☑ |

**Punto de control B:** PR "settings: steps and pain threshold storage". No cambia nada visible. Desde aquí, un respaldo hecho en desarrollo no se puede restaurar en producción hasta publicar.

## C. Último respaldo y borrar todo

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T10 | `localDateOf`; `initialData?` en `DataPort`; `firstCompletedDate` y `lastFinishedAt` en `LocalFacts`, que da `current()` de `training` | `shared`, `training` | Pruebas primero: offset distinto al del equipo y cerca de medianoche; descartadas y en curso no cuentan; `completed` sin `finishedAt` se ignora | RN-DAT-06 (q), (s), (t) | C | ☑ |
| T11 | `initialData()` en `training`, `progression` y `health`; `seedSnapshot` extraído de `ensureSeeded`; `compose` lo conecta como `initialData` de `plan` | los cuatro módulos, `app` | Pruebas primero, con commit en rojo aparte para `progression` y `health`: cada `initialData()` pasa su propio `validate`; caso (z); un seed no válido lanza; `ensure-seeded.test.ts` en verde **sin tocarlo** | RN-DAT-07 (z), RN-PLN-13 | C | ☑ |
| T12 | `recordExport`, `getBackupStatus` y `useBackupStatus`; `exportAll` devuelve `exportedAt` | `data` | Pruebas primero en `data-service.test.ts`: casos (p) a (u); el hook da `null` si falla; mutantes a mano detectados (`>= 30`, horas en vez de días, restaurar borra la fecha) | RN-DAT-06; AC-16 a 18, 20 (restaurar), 23 | C | ☑ |
| T13 | Pruebas de `prepareWipe` y `wipeAll` con un esqueleto: puertos falsos para los casos (v) a (y); en `wipe.test.ts`, módulos reales: borrar deja lo mismo que una instalación nueva, y restaurar el respaldo de antes lo recupera todo | `data/application`, `app` | Pruebas en rojo | RN-DAT-07; AC-26, 27, 29, 31, 34 | C | ☑ |
| T14 | Implementar `prepareWipe` y `wipeAll` | `data/application` | T13 en verde; mutantes a mano detectados (`dataMeta` fuera de la transacción, sin la segunda comprobación, un puerto omitido) | Ídem | C | ☑ |

**Punto de control C:** PR "settings: backup status and wipe". No cambia nada visible.

## D. Pantallas

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T15 | Textos en `settings/format.ts` y `texts.ts`, y el del aviso de "Hoy": último respaldo, cifras del diálogo, resumen de los incrementos | `app` | Pruebas primero en `settings-format.test.ts` y `today-format.test.ts`: "(hoy)", "(ayer)" y "(hace N días)", singular y plural, sin respaldo, sin sesiones, año solo si no es el actual | Spec §6; AC-17, 19, 24 | C | ☑ |
| T16 | Pruebas de `StepsSheet` y `ThresholdSheet` con sus esqueletos (solo props): los seis pasos con su nombre accesible, `aria-disabled` en 1 y en 10 sin avisar al tocar, valor anunciado; solo 1, 2 y 3 como `radio`; textos completos | `app/pages/settings` | Pruebas en rojo; esqueletos en un commit local para T17 | AC-1, 3, 10, 14 | C | ☑ |
| T17 | `StepsSheet.tsx`, `ThresholdSheet.tsx` y sus `.module.css` | `app/pages/settings` | T16 en verde; stylelint, Prettier y `tsc` limpios | Ídem | Q | ☑ |
| T18 | Pruebas de la sección Entrenamiento en `settings-page.test.tsx` (módulos reales): las dos filas con su valor, cada toque queda guardado, foco de vuelta a la fila, error al guardar, y con una lectura que falla el respaldo sigue disponible | `app` | Pruebas en rojo | AC-1 a 3, 10, 23, 36 | C | ☑ |
| T19 | `TrainingSection` y su lugar en `SettingsPage`, según el orden del diseño | `app/pages/settings` | T18 en verde; mutantes a mano detectados | Ídem | C | ☑ |
| T20 | Pruebas de respaldo y borrar en `settings-wipe.test.tsx`: `downloadBackup` registra solo si se compartió o descargó; el diálogo con foco en "Cancelar"; cancelar, tocar fuera y Escape no borran; sesión en curso antes y después de abrirlo; fallo al borrar; respaldo desde el diálogo; una cosa a la vez | `app` | Pruebas en rojo | AC-19, 20, 24 a 30 | C | ☑ |
| T21 | `downloadBackup`, línea de "Último respaldo", `WipeSection`, `WipeDialog` y el estado ocupado en `SettingsPage` | `app/pages/settings` | T20 y `settings-restore.test.tsx` en verde; mutantes a mano detectados (registra al cancelar, foco en "Borrar todo", borra sin confirmar) | Ídem | C | ☑ |
| T22 | Pruebas de `BackupNotice` en `today-backup.test.tsx`: los dos textos, orden dolor, descarga y respaldo, sin aviso con sesión en curso, "Hoy" espera la consulta, y con un fallo de lectura "Hoy" funciona sin aviso | `app` | Pruebas en rojo | AC-16 a 19, 21 a 23 | C | ☑ |
| T23 | `BackupNotice` y su lugar en `TodayPage` | `app/pages/today` | T22 en verde; mutantes a mano detectados | Ídem | C | ☑ |
| T24 | Revisión visual contra los tableros a 390 y 320 px en Chromium y WebKit: Ajustes, las dos hojas, el diálogo en sus estados y "Hoy" con los tres avisos; E2E actuales en local | `app` | Capturas sin desborde ni objetivos < 44 px; "Initial JS" < 200 kB; si no cabe, Ajustes se carga aparte (plan §9) | AC-36 (parte) | C | ☑ |

**Punto de control D:** PR "settings: screens". Visible: Ajustes completo y el recordatorio en "Hoy".

## E. Verificación y cierre

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T25 | `tests/e2e/settings.spec.ts`: cambiar un paso y verlo en la sesión; respaldar, borrar y restaurar; en `a11y.spec.ts`, las hojas, el diálogo y el aviso (axe, 320 px); en `pwa.spec.ts`, cambiar ajustes, respaldar y borrar sin conexión | `tests/e2e` | Chromium y WebKit en verde; un mutante E2E detectado tras reconstruir | AC-2, 4, 26, 31, 36, 37 | C | ☐ |
| T26 | **Texto del umbral con tu traumatólogo:** enseñarle el texto de la hoja y contarle qué cambia con 1, 2 o 3 | — | Su respuesta anotada aquí; si pide cambios, se corrigen spec, prueba y texto antes de T29 | Spec, decisión 3 | U | ☑ |
| T27 | Verificación en el iPhone, **solo en desarrollo**: las hojas, VoiceOver en − y +, compartir y cancelar el respaldo, borrar, restaurar y modo avión | — | Lista revisada y anotada aquí | AC-36, 37 (manual) | U | ☐ |
| T28 | Cierre: `CHANGELOG.md` `[Sin publicar]` (con el cambio de RN-PRG-27 y que `v0.7.0` no lee los respaldos nuevos); la 014 "Hecha" en `specs/README.md` con sus PR; `design-ajustes.md` "implementado"; `handoff.md` | docs | Revisión | — | C | ☐ |
| T29 | Release `v0.8.0` en su propio PR (`release.md`) | docs, `package.json` | T26 y T27 hechas; producción sirve la versión nueva | — | C | ☐ |

**Punto de control E:** PR "settings: e2e and close". T29 va después, en otro PR.

## Notas

- **T26 puede empezar ya:** el texto está en `design-ajustes.md` y en la spec §6. No frena el desarrollo, solo la publicación.
- **Las dos tablas en T3:** desarrollo se actualiza con cada PR. Si `dataMeta` llegara en C dentro de la v5, un teléfono que ya abrió la v5 de B podría quedarse sin la tabla.
- **Tarea `Q` (T17):** como la 012 T22 (worktree aparte desde el commit en rojo, hasta 3 intentos y después la hace C). Solo toca los dos componentes y sus `.module.css`. Reciben datos y funciones por props; no usan servicios, hooks de módulos ni el reloj. La regla de 1 a 3 la protege el servicio (T7), no la hoja.
- **Orden en D:** T15 y T16 primero; T17 corre mientras se escriben T20 a T23; T19 espera a T17.
- **Producción no se toca en las pruebas de borrar.** El reinicio del 4-ene-2027 no depende de esta spec: si `v0.8.0` no está publicada, se hace reinstalando (`handoff.md`).
- **T1 (22-dic-2026):** 14 pruebas en rojo, todas con pesos fuera de la rejilla. La tabla del caso (a), 12 pesos escritos a mano con los seis pasos, pasó con el código anterior a la spec. También cambia 9.5 kg en mancuerna: por rendimiento baja a 9, no a 8 (RN-PRG-27); por dolor sigue en 8.
- **T2 (22-dic-2026):** la rejilla, las mancuernas ligeras y la escalera comparten ahora el múltiplo siguiente y el anterior. Stryker: 100% antes y después. Dejó un sobreviviente, `< 12` por `<= 12`, que se mató con 12 kg y paso de 1 kg (→ 11, no 10).
- **Punto de control A:** "Initial JS" 187.68 kB de 200; "Progreso", 27.9 kB de 33. Los E2E no se corrieron en local (no se tocó nada compartido): los corre el CI.
- **T3 (22-dic-2026):** con la tabla dentro de `healthStores` (mutante), la base de prueba también sube a la v5 con la tabla creada: Dexie 4 compara con la base real, no con el código. Lo que detecta el mutante es la prueba que compara las tablas publicadas con el esquema literal de `v0.7.0`.
- **T4 y T5 (22-dic-2026):** elegir el valor vecino es una función pura (`movedSteps`), así que Stryker también la cubre: 100%, sin sobrevivientes. En un extremo devuelve el mismo objeto, y por eso `moveStep` sabe que no tiene que escribir.
- **T6 y T7 (22-dic-2026):** el código `health/invalid-threshold` usa el mensaje de error genérico (spec §6): la hoja solo ofrece 1, 2 y 3, así que no puede llegar desde la interfaz.
- **T8 y T9 (22-dic-2026):** la migración desde la versión 1 no transforma nada en `progression` (sin `steps` valen los de por defecto) y en `health` añade `settings: null`. El puerto de `health` busca `healthSettings` en cada llamada, porque las pruebas de migración lo crean sobre bases sin esa tabla.
- **T26 (22-dic-2026):** el traumatólogo aprobó el texto del umbral, sin pedir cambios. Ya no frena la publicación; para T29 falta T27.
- **Punto de control B:** "Initial JS" 188.33 kB de 200; "Progreso", 27.9 kB de 33. 2629 pruebas y los 194 E2E en verde en local (Chromium y WebKit).
- **T10 (22-dic-2026):** los hechos locales son una función pura (`localTrainingFacts`). Un `completed` sin `finishedAt` cuenta para la primera fecha, pero no para el último cierre. `current()` ya no cuenta por índice: lee los workouts, sin las series. Siete mutantes a mano, detectados.
- **T11 (22-dic-2026):** `compose` conecta el seed con `planPortWithSeed`, una función exportada para poder probarla sin `data`. `ensure-seeded.test.ts`, en verde sin tocarlo.
- **T12 (22-dic-2026):** la regla es una función pura (`backupStatus`); el servicio lee la fecha y las sesiones en una sola transacción. Ocho mutantes a mano, detectados.
- **T13 (22-dic-2026):** 14 pruebas en rojo, todas por el esqueleto: 9 con puertos falsos y 5 con los módulos reales (`wipe.test.ts`).
- **T14 (22-dic-2026):** seis mutantes a mano, detectados: `dataMeta` vaciada antes o después de la transacción, sin vaciar, sin la segunda comprobación, un puerto omitido y `prepareWipe` sin comprobar la sesión en curso. La prueba de AC-29 de T13 usaba un día sin entrenamiento; se corrigió aquí.
- **Punto de control C:** "Initial JS" 188.67 kB de 200; "Progreso", 27.9 kB de 33. 2689 pruebas y los 194 E2E en verde en local (Chromium y WebKit).
- **T15 (22-dic-2026):** las fechas de los textos salen de `app/format-date.ts`, que ya usaban otras páginas. "5 kg" lleva un espacio duro para que "kg" no quede solo en un renglón a 320 px (hallazgo de T24).
- **T16 y T17 (22-dic-2026):** 12 pruebas en rojo. Qwen (`qwen3.8-27b-splash`) terminó en el primer intento de 3: 258 s, 8 turnos, 22 llamadas a herramientas, solo los archivos permitidos y sin cambios del revisor en los componentes. Nueve mutantes a mano, detectados. Un ajuste de CSS posterior salió de T24.
- **T18 y T19 (22-dic-2026):** 10 pruebas en rojo y siete mutantes a mano, detectados; uno de ellos hubo que reescribirlo, porque no cambiaba nada.
- **T20 y T21 (22-dic-2026):** 25 pruebas en rojo, en un archivo propio (`settings-wipe.test.tsx`). El estado ocupado y el último mensaje, que comparten respaldo y borrar, están en `pages/settings/turn.ts`. Catorce mutantes a mano: dos sobrevivieron (el foco al cerrar el diálogo y una línea vacía cuando falla la lectura del último respaldo) y se mataron reforzando las pruebas. La del foco usa `.click()` nativo, porque WebKit no enfoca los botones que se tocan.
- **T22 y T23 (22-dic-2026):** 6 pruebas en rojo de 10, en `today-backup.test.tsx`; las otras 4 comprueban que no hay aviso y ya pasaban sin él. Cuatro mutantes a mano, detectados.
- **T24 (22-dic-2026):** con un E2E temporal, borrado después: 390 y 320 px en Chromium y WebKit, sin desbordes, sin objetivos < 44 px y sin fallos de axe ("Borrando…" solo se revisó en captura). Tres hallazgos corregidos: el estilo del título de sección alcanzaba a los títulos de las hojas y los diálogos (desalineados con "Listo" y más pequeños), "kg" suelto a 320 px, y las filas de dos renglones pegadas a la línea divisoria. El primero también cambia el título del diálogo de restaurar, que recupera el tamaño de los demás diálogos.
- **Punto de control D:** "Initial JS" 191.8 kB de 200; "Progreso", 27.9 kB de 33: Ajustes no necesita cargarse aparte. 2762 pruebas y los 194 E2E en verde en local (Chromium y WebKit).
