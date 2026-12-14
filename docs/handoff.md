# Handoff: siguiente tarea

**Fecha:** 14-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.3.1` (corrección de `SetTable` a 320 px, PR #113), publicada el 14-dic-2026 con el PR #114. El tag apunta a `81f5094`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.3.1`: `production` apunta al tag y los assets servidos son los del build de `81f5094`. Verificada en el iPhone (aviso de versión nueva y datos intactos). **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **ADR-0014** sigue en `Propuesto`: pasa a `Aceptado` después de la spec 012.
- **Presupuesto:** 183.13 kB.

## Siguiente tarea

**Punto de control A de la spec 011 (deload): T1 a T9** de [`specs/011-deload/tasks.md`](specs/011-deload/tasks.md), en la rama `feat/spec-011-deload-domain`, desde `main` después de fusionar el PR de docs de la 011. Spec, plan y tareas están aprobados (14-dic-2026) y los contratos ya están actualizados: `progression.md` (decisión 13, §6.2), `plan.md` (RN-PLN-30), `health.md` (`overThresholdTwice`), `data.md` y `shared.md` (`missingData`, `Note`), `training.md` y `architecture.md` §5.3. T1 empieza con las pruebas de `domain/deload.ts` en rojo (plan §6.1 y casos (a) a (k) del plan §7).

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).

## Prompt sugerido para un chat nuevo

"Vamos con el punto de control A de la spec 011 (deload). Lee primero docs/README.md, docs/constitution.md, docs/handoff.md y docs/specs/011-deload/ (spec, plan y tareas), y los contratos que toca A: docs/modules/progression.md, plan.md, health.md, data.md y shared.md. Guíame paso a paso, una tarea a la vez, empezando por T1."
