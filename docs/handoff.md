# Handoff: siguiente tarea

**Fecha:** 13-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.2.0` (specs 000 a 009), publicada el 13-dic-2026 con el PR #104. El tag apunta a `9fb5ed2`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.2.0`, el primer despliegue desde la rama `production` (ADR-0017). Se verificó en el iPhone: aviso de versión nueva, datos intactos y temporizador funcionando. **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **ADR-0014** sigue en `Propuesto`: ya tiene las tres calibraciones (dominio, `application` y UI) y pasa a `Aceptado` después de la spec 012. La 010 suma dos tareas `Q` de UI (T15 y T19).
- **Spec 010 (progresión):** punto de control A hecho (T1 a T7) en la rama `feat/spec-010-progression-domain`: Stryker instalado y el dominio de `progression` (`steps.ts`, `messages.ts`, `suggest.ts`) con 0 mutantes sobrevivientes. **ADR-0020** sigue en `Propuesto`, pero ya pasó la prueba inicial (T3) y el uso en T5 y T7; pasa a `Aceptado` en T23.

## Siguiente tarea

**Spec 010, T8** (punto de control B, rama nueva desde `main` cuando se fusione el PR del punto A): `ExerciseSession.plannedSets` en `training`, pruebas primero, según [`specs/010-progresion/tasks.md`](specs/010-progresion/tasks.md). Después, T9 a T13: la API de `progression` (`createProgression`, `getSuggestion`, `getSuggestions`, `suggestionProvider`), los hooks y el prellenado en `compose.ts`. Firmas en el [contrato](modules/progression.md) §4 y en el [plan](specs/010-progresion/plan.md) §6.2.

- **El dominio ya existe:** `suggest(input)` en `progression/domain/suggest.ts` recibe tipos propios (`SuggestInput`, contrato §3); `application` los arma con `getExerciseHistory` (con `plannedSets`, T8), `getExercises`, `getPainSummary` y `getPainForWorkouts`. Los pasos son `DEFAULT_STEPS` de `domain/steps.ts`.
- **Sin esquema nuevo:** las sugerencias se calculan al leerlas (spec 010, decisión 12). La base sigue en v3, sin migración; la 013 (`bodyMetrics`) será la v4.
- **Flecha del banner:** se quitó del `SuggestionBanner` (plan §6.3) y se conserva en "Hoy subes" (§6.4). El dueño del producto la revisa en T22, con la app en el iPhone.
- **Para revisar en T22 con el uso real:** el caso (o) del contrato (decisión 11): sin asistencia en las dos sesiones evaluadas, la escalera no baja de 0, así que Dominadas en 0 sin llegar al mínimo dos veces dice "Sigue sin asistencia…" en vez de proponer asistencia. Y en Puente de glúteo (peso corporal con métrica de peso) los textos en 0 dicen "sin asistencia", como pide la spec §6.2.

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Fallo pendiente:** a 320 px, los campos de `SetTable` miden 37 × 44 px ([`ideas/set-table-320.md`](ideas/set-table-320.md)). Va en su propio PR de corrección y se publica como *patch* (`v0.2.1`).
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md, nota de T1).

## Prompt sugerido para un chat nuevo

"Vamos a seguir con la spec 010 (progresión), punto de control B. Lee primero docs/README.md, docs/constitution.md y docs/handoff.md, y luego docs/specs/010-progresion/ (spec, plan y tareas), docs/modules/progression.md y docs/adr/0020-pruebas-de-mutacion-con-stryker.md. Guíame paso a paso, una tarea a la vez, empezando por T8."
