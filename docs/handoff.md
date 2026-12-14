# Handoff: siguiente tarea

**Fecha:** 13-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.2.0` (specs 000 a 009), publicada el 13-dic-2026 con el PR #104. El tag apunta a `9fb5ed2`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.2.0`, el primer despliegue desde la rama `production` (ADR-0017). Se verificó en el iPhone: aviso de versión nueva, datos intactos y temporizador funcionando. **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **ADR-0014** sigue en `Propuesto`: ya tiene las tres calibraciones (dominio, `application` y UI) y pasa a `Aceptado` después de la spec 012. La 010 suma dos tareas `Q` de UI (T15 y T19).
- **Spec 010 (progresión):** puntos de control A (dominio, PR #107, fusionado) y B (T8 a T13, rama `feat/spec-010-progression-suggestions`) hechos. B deja la API (`getSuggestion`, `getSuggestions`, `suggestionProvider`), los hooks `useSuggestion` y `useSuggestions`, `ExerciseSession.plannedSets` y el prellenado conectado en `compose`: el peso ya empieza prellenado, todavía sin banner. **ADR-0020** sigue en `Propuesto`; pasa a `Aceptado` en T23.

## Siguiente tarea

**Spec 010, T14** (punto de control C, rama nueva desde `main` cuando se fusione el PR del punto B): pruebas de `SuggestionBanner` con su esqueleto, según [`specs/010-progresion/tasks.md`](specs/010-progresion/tasks.md). Después, en olas (notas de `tasks.md`): T15 (Qwen, CSS del banner) en segundo plano, T17 y T18 mientras tanto, T19 (Qwen), T16 y T20. Detalle en el [plan](specs/010-progresion/plan.md) §6.3 y §6.4 y en el [contrato](modules/progression.md) §4.

- **Lo que ya existe para C:** `AppServices.progression` (T13); `useSuggestion(progression, id)` y `useSuggestions(progression, ids)` desde `@/modules/progression`, que nunca lanzan (`undefined` cargando, `null` o `Map` vacío si fallan). `Suggestion` trae `headline` y `detail` para el banner.
- **Pruebas de página:** `app/__tests__/session-suggestion.test.tsx` ya cubre el prellenado por la API sobre la composición real, con sus ayudantes (`closeDay`, `prefilled`; Full body A cae el 25-nov, 30-nov y 4-dic, con 3 series en Press de banca). T16 le suma el banner por la página. Las pruebas de hooks viven en `app/__tests__/progression-hooks.test.tsx`: las de un módulo no pueden importar otros (ADR-0008).
- **Flecha del banner:** se quitó del `SuggestionBanner` (plan §6.3) y se conserva en "Hoy subes" (§6.4). El dueño del producto la revisa en T22, con la app en el iPhone.
- **Para revisar en T22 con el uso real:** el caso (o) del contrato (decisión 11): sin asistencia en las dos sesiones evaluadas, la escalera no baja de 0, así que Dominadas en 0 sin llegar al mínimo dos veces dice "Sigue sin asistencia…" en vez de proponer asistencia. Y en Puente de glúteo (peso corporal con métrica de peso) los textos en 0 dicen "sin asistencia", como pide la spec §6.2.
- **Presupuesto:** 182.49 kB al cerrar B (tope de la 010, 185 kB); se mide otra vez en T20.

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Fallo pendiente:** a 320 px, los campos de `SetTable` miden 37 × 44 px ([`ideas/set-table-320.md`](ideas/set-table-320.md)). Va en su propio PR de corrección y se publica como *patch* (`v0.2.1`).
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md, nota de T1).

## Prompt sugerido para un chat nuevo

"Vamos a seguir con la spec 010 (progresión), punto de control C. Lee primero docs/README.md, docs/constitution.md y docs/handoff.md, y luego docs/specs/010-progresion/ (spec, plan y tareas), docs/modules/progression.md, docs/adr/0014-ejecucion-delegada-modelo-local.md y las notas de docs/specs/009-temporizador/tasks.md sobre las tareas Q. Guíame paso a paso, una tarea a la vez, empezando por T14."
