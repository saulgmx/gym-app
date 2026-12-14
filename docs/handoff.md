# Handoff: siguiente tarea

**Fecha:** 14-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.3.1` (corrección de `SetTable` a 320 px, PR #113), publicada el 14-dic-2026 con el PR #114. El tag apunta a `81f5094`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.3.1`: `production` apunta al tag y los assets servidos son los del build de `81f5094`. Verificada en el iPhone (aviso de versión nueva y datos intactos). **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **ADR-0014** sigue en `Propuesto`: pasa a `Aceptado` después de la spec 012.
- **Presupuesto:** 183.64 kB (punto de control A de la 011).
- **Spec 011, punto de control A** (T1 a T9, dominio y datos): PR #118, listo para revisión. La base pasa a v4 con `progressionSettings`; nada visible cambia. Lo que se decidió en cada tarea está en las notas de [`tasks.md`](specs/011-deload/tasks.md).

## Siguiente tarea

**Punto de control B de la spec 011: T10 a T14** de [`specs/011-deload/tasks.md`](specs/011-deload/tasks.md), en la rama `feat/spec-011-deload-status`, desde `main` después de fusionar el PR #118. T10 empieza con las pruebas de la API de `progression` en rojo (`getDeloadStatus`, `isManualDeloadActive`, `startManualDeload`, `endManualDeload` y el `deload` de `getSuggestions`; casos (o) a (r) del contrato §6.2).

- **Lo que A deja listo para B:** `domain/deload.ts` (`isStalled`, `deloadStatus`, `manualWindow`), `PainSummary.overThresholdTwice`, `plan.applyDeload` y `plan.listExercises`, y en `progression/infrastructure` el repositorio `createSettingsRepository(db)` (`get`, `put`, `replace`).
- **`createProgression` ya recibe `db`** en `index.ts`, que envuelve el servicio y añade `dataPort`; el servicio (`application/service.ts`) todavía no lo usa. En T11 el servicio recibe `db` (o el repositorio) y sus nuevas dependencias de `plan` (`listExercises`, `getPosition`).
- **Pruebas de `app` con el deload manual:** hasta T11 escriben la fila directamente (`putManualDeload` en `src/app/__tests__/test-backup.ts`); se pueden pasar a `startManualDeload` cuando exista.

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).

## Prompt sugerido para un chat nuevo

"Vamos con el punto de control B de la spec 011 (deload). Lee primero docs/README.md, docs/constitution.md, docs/handoff.md y docs/specs/011-deload/ (spec, plan y tareas), y los contratos que toca B: docs/modules/progression.md, plan.md, health.md y training.md, y docs/architecture.md §5.3. Guíame paso a paso, una tarea a la vez, empezando por T10."
