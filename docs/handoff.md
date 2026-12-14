# Handoff: siguiente tarea

**Fecha:** 14-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.4.0`, publicada el 14-dic-2026 con el PR #122. El tag apunta a `9783374`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.4.0`, verificada en el iPhone: la base migró a v4 con los datos intactos y sin deload activo (AC-23). **Desarrollo:** https://gym-dev-saulgmx.vercel.app, igual que producción.
- **Spec 011 (deload): publicada.** PRs #117 a #121; release #122.
- **ADR-0014** sigue en `Propuesto`: pasa a `Aceptado` después de la spec 012.
- **Presupuesto:** 186.1 kB de 200 kB.

## Siguiente tarea

**Spec 012** (gráficas de progreso, [`specs/README.md`](specs/README.md)). Tiene pantalla nueva, así que necesita un diseño elegido (`design-*.md`) antes del plan (puerta Spec → Plan): el primer paso es proponer y elegir ese diseño.

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).
- **E2E del deload:** `putRows` (`tests/e2e/helpers.ts`) escribe filas en IndexedDB y pide recargar; sirve para sembrar estados que la UI tarda semanas en producir.

## Prompt sugerido para un chat nuevo

"Vamos a empezar la spec 012 (gráficas de progreso). Lee primero docs/README.md, docs/handoff.md y docs/specs/README.md. Guíame paso a paso, empezando por el diseño de la pantalla."
