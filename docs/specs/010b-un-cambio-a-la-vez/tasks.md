# Tareas: Un cambio a la vez y pasos de mancuerna

**Plan:** `specs/010b-un-cambio-a-la-vez/plan.md`

- **Prueba primero** (P-5, ADR-0015), sin excepciones en `progression`. El commit en rojo se queda local y se sube con la tarea que lo pone en verde.
- **Mutaciones:** Stryker (`npm run mutate`) en el dominio de `progression`; en el resto, a mano. Cada sobreviviente se mata con una prueba o se anota aquí como equivalente.
- **Al cerrar cada tarea:** `npx tsc -b --force`. **Antes de cada PR:** `npm run lint`, `npm test` y `npm run test:e2e` completos.
- **Sin prueba previa:** T3 (solo añade una prueba, sobre código que ya existe) y T12 a T14 (sin código de la app).

**Responsable:** C = Claude Code · U = dueño del producto. Nada va a Qwen: es dominio de `progression`, conexiones entre módulos y datos.

## A. Catálogo y pasos de mancuerna

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T1 | Pruebas del catálogo: `plan-seed.summary.md` a mano desde `docs/plan.md`, 37 ejercicios, 10 `isPrimary` y las 4 plantillas con el remo en máquina como alternativa; `backup-roundtrip` (37) y las filas del remo en `series-csv` | `app/seed`, `app` | Pruebas en rojo | AC-12 | C | ☑ |
| T2 | `plan-seed.json`: nombre y equipo del remo actual, ejercicio nuevo (ID del plan §4) y 4 alternativas | `app/seed` | T1 en verde; `training-safety.test.ts` en verde (P-1) | AC-12 | C | ☑ |
| T3 | Prueba de AC-13: respaldo con el catálogo anterior y una sesión de remo cerrada, corregido como en la spec §7 y restaurado: sesiones intactas, remo como mancuernas, `startDate` 2027-01-04 y cambio a máquina en una sesión | `app` | En verde; se pone roja si la corrección omite el ejercicio nuevo o cambia el ID | AC-13 | C | ☑ |
| T4 | Pruebas de RN-PRG-18: casos (j) a (o) y la tabla de la spec §5; en `suggest.test.ts`, AC-15 y AC-16 y las bajadas con mancuernas | `progression/domain` | Pruebas en rojo | RN-PRG-18; AC-15, 16 | C | ☑ |
| T5 | Implementar RN-PRG-18 en `steps.ts` y usarla en `suggest.ts` | `progression/domain` | T4 en verde; Stryker | Ídem | C | ☑ |

**Punto de control A:** PR "progression: dumbbell steps and chest-supported row". Visible: las mancuernas ligeras suben de 1 en 1.

## B. Un cambio a la vez

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T6 | Pruebas de RN-PRG-08 y 13: casos (a) a (i), (p) y (q), textos exactos de la spec §4 y la propiedad de RN-PRG-00 con cualquier `plannedSetsToday` | `progression/domain` | Pruebas en rojo | RN-PRG-00, 08, 13; AC-1 a 6, 8, 14 | C | ☑ |
| T7 | Implementar: `plannedSetsToday` en `SuggestInput`, texto `hold_more_sets` y `N × M` del mensaje de subida. El servicio pasa `null` hasta T11 | `progression/domain` | T6 en verde; Stryker; cobertura del dominio > 80% | Ídem | C | ☑ |
| T8 | Pruebas del puerto: `startWorkout` y `chooseExercise` envían el `plannedSets` de cada ítem; casos (t) y (u) | `training/application` | Pruebas en rojo | RN-TRN-02, 13 | C | ☑ |
| T9 | Implementar `getPrefill(exerciseId, plannedSets)` en el puerto y el servicio | `training/application` | T8 en verde; mutantes a mano (`plannedSets` de otro ítem, `maxSets` en su lugar) | Ídem | C | ☑ |
| T10 | Pruebas de extremo a extremo de los módulos: API con `SuggestionRequest` y caso (r); hooks y caso (s); prellenado y banner de AC-1 a 5, 9, 10, 11 y 14; "Hoy subes" de AC-7 | `progression`, `app` | Pruebas en rojo | AC-1 a 5, 7, 9 a 11, 14 | C | ☑ |
| T11 | Implementar la API y los hooks; `compose`, `SessionPage` y `TodayPage` pasan `plannedSets` | `progression`, `app` | T10 en verde; mutantes a mano (`compose` pasa `null`, clave del hook sin las series, banner con otras series que el prellenado); `npm run size` | Ídem | C | ☑ |

**Punto de control B:** PR "progression: one change at a time". Visible: el banner nuevo.

## C. Cierre

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T12 | Probar en desarrollo, en el iPhone: el banner y el prellenado de un ejercicio que sube de series, y el cambio de remo a máquina en una instalación nueva | — | A mano | AC-1, 9 | U | ☑ |
| T13 | Publicar `v0.6.0` (`release.md`), antes del 4-ene-2027; `CHANGELOG.md`, `specs/README.md` y `handoff.md` | docs | Producción sirve la versión nueva | — | C y U | ☑ |
| T14 | Respaldo del iPhone (spec §7), con `v0.6.0` ya instalada: U lo descarga y guarda una copia intacta; C escribe el script fuera del repo; U restaura. Antes, U confirma si hay sesiones de remo hechas en máquina, y se incluyen los cambios que salgan de la revisión del plan | — | La vista previa cuadra con el original; "Historial" conserva todas las sesiones; el remo se puede cambiar a máquina | AC-13 | C y U | — |

## Notas

- **T3 (21-dic-2026):** la prueba parte del catálogo de `v0.5.0`, y tras la corrección el plan es igual al de una instalación nueva, salvo `startDate`. Dos correcciones mal hechas (sin el ejercicio nuevo; con otro ID para el remo actual) se rechazan en la vista previa con `data/invalid-module-data`.
- **T4 y T5 (21-dic-2026):** `weightUp` y `weightDown` eligen el paso por equipo; `gridUp` y `gridDown` no cambian. En rojo, 8 pruebas, todas de mancuernas. Stryker: 734 mutantes detectados y ningún sobreviviente.
- **T6 y T7 (21-dic-2026):** en rojo, 12 pruebas. Stryker encontró un sobreviviente equivalente (`!== null` antes de comparar), que desapareció al simplificar la condición; `suggest.ts` queda con 295 mutantes detectados y ninguno vivo. Cobertura del dominio: 100% de líneas.
- **T8 y T9 (21-dic-2026):** mueren los 4 mutantes a mano (`plannedSets` de otro ítem, `order` o `maxSets` en su lugar, series que hay hoy). `compose` reenvía `plannedSets` ya en T9, porque sin eso `tsc` falla; hasta T11 `progression` lo ignoraba.
- **T10 y T11 (21-dic-2026):** AC-6 y AC-8 se prueban en el dominio. "Las extra de hoy no cuentan" (plan §6.3) se prueba con el Press de banca en la semana 1, porque el Press de hombro no admite más de 2 series. Mueren los 7 mutantes a mano, también con `maxSets` o las series de hoy en el banner. "Initial JS": 187.44 kB.
- **T12 (21-dic-2026):** en el iPhone, en desarrollo, con un respaldo de prueba restaurado solo ahí (una sesión de Torso A del lunes 14-dic, semana 5, abierta el lunes 21, semana 6). Todo cuadró: press de banca, remo y dominadas mantienen el peso al pasar de 2 a 3 series; el press de hombro, con una extra la vez anterior, sube de 8 a 9 kg y es el único de "Hoy subes"; el remo en máquina queda sin peso, con "Primera vez". Sin instalación nueva: el respaldo lleva el catálogo nuevo.
- **T13 (21-dic-2026):** `v0.6.0` publicada con el PR #139; el tag y `production` apuntan a `23ad4e4`, y el bundle de gym.saulgmx.com trae el texto de RN-PRG-08.
- **T14 (21-dic-2026):** no se hace. El dueño del producto decidió empezar de cero el 4-ene-2027 y reinstalar la app, así que el catálogo y la fecha llegan con el seed (spec 010c, decisión 5). AC-13 queda cubierto por la prueba de T3.
