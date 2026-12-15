# Handoff: siguiente tarea

**Fecha:** 14-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.4.0`, publicada el 14-dic-2026 con el PR #122. El tag apunta a `9783374`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.4.0`, verificada en el iPhone: la base migró a v4 con los datos intactos y sin deload activo (AC-23). **Desarrollo:** https://gym-dev-saulgmx.vercel.app, igual que producción.
- **Spec 011 (deload): publicada.** PRs #117 a #121; release #122.
- **Spec 012 (progreso): en curso.** Diseño elegido (tablero "Progreso B", [`design-progreso.md`](design-progreso.md)), spec, plan, tareas y contratos aprobados el 14-dic-2026, en el PR #124 (solo docs). **Punto de control A (dominio) hecho** en el PR #125: `bestOf`/`beats` en `best-set.ts`, `weeklyBest`, `defaultExerciseId`, `lightWeeks`, `recentPain` y `ExerciseSession.programWeek`. Nada visible todavía.
- **ADR-0014** sigue en `Propuesto`: pasa a `Aceptado` después de la spec 012.
- **Presupuesto:** 186.1 kB de 200 kB.

## Siguiente tarea

**Spec 012, punto de control B (lecturas y hooks):** T9 a T14 de [`specs/012-progreso/tasks.md`](specs/012-progreso/tasks.md), empezando por **T9**, las pruebas de `getProgress` en `progression.test.ts`. Requisito: el PR #125 fusionado. Contratos: §4 de [`modules/progression.md`](modules/progression.md) ("Progreso" y `useProgress`) y RN-HLT-22 de [`modules/health.md`](modules/health.md). Rama: `feat/spec-012-reads`.

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).
- **E2E con datos de semanas:** `putRows` (`tests/e2e/helpers.ts`) escribe filas en IndexedDB y pide recargar; T26 de la 012 lo usa para sembrar semanas de series.
- **Piezas del punto A que usa B:** `weeklyBest` y `defaultExerciseId` no salen por `index.ts` (solo sus tipos); `getProgress` las importa de `domain/weekly-best.ts`. `ExerciseSession.programWeek` ya viene en `getExerciseHistory`. `recentPain` está en `health/domain/pain.ts` junto a `latestFirst` (RN-HLT-14), que ya usa `getPainSummary`.
- **`size-limit` hoy mide todo `dist/assets/*.js`:** T15 lo parte en dos entradas antes de que exista el trozo de uPlot (plan §6.3).

## Prompt sugerido para un chat nuevo

"Vamos con el punto de control B de la spec 012 (lecturas y hooks de progreso). Lee primero docs/README.md, docs/handoff.md y docs/specs/012-progreso/tasks.md. Guíame paso a paso, empezando por T9."
