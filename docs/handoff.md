# Handoff: siguiente tarea

**Fecha:** 13-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.1.0` (MVP, specs 000 a 008). `CHANGELOG.md` ya tiene en `[Sin publicar]` la entrada de la spec 009.
- **Producción** (https://gym.saulgmx.com) sirve todavía el último despliegue hecho desde `main` antes de ADR-0017 (`5f6c7ff`), con el mismo código de la app que `v0.1.0`. **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **Spec 009 (temporizador de descanso): cerrada** al fusionar el PR #103 (punto de control D: E2E de T14, verificación en el iPhone de T15 y estos docs). Los cuatro puntos de control están en `main`: #98 (A), #99 (B), #102 (C) y #103 (D).
- **ADR-0014** sigue en `Propuesto`: ya tiene las tres calibraciones (dominio, `application` y UI) y pasa a `Aceptado` después de la spec 012.

## Siguiente tarea

**Publicar `v0.2.0`** siguiendo [`release.md`](release.md), después de fusionar el PR #103. Será el primer despliegue desde la rama `production` (ADR-0017).

- "Antes de empezar": el último commit de `main` con los checks requeridos en verde, y la versión usada en desarrollo. El flujo del temporizador ya se probó ahí en T15; no cambió `schemaVersion` ni ningún formato de exportación (AC-33), así que no hay migración que probar.
- En el PR de release, la entrada de `[Sin publicar]` pasa a `## [0.2.0] - AAAA-MM-DD`. En `specs/README.md`, la fila de la 009 anota "publicada como `v0.2.0`" con el PR de release.

Después del release toca la spec 010 (progresión), que empieza por su spec, plan y tareas.

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo del release: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Fallo pendiente:** a 320 px, los campos de `SetTable` miden 37 × 44 px ([`ideas/set-table-320.md`](ideas/set-table-320.md)). Ya estaba antes de la 009; no bloquea el release y va en su propio PR de corrección (un *patch*).
- **Qwen en la 010:** la restricción lumbar y el dominio de `progression` no se delegan (ADR-0014). Al escribir sus tareas, solo las hojas de UI pueden ser `Q`.

## Prompt sugerido para un chat nuevo

"Vamos a publicar v0.2.0, que cierra la spec 009 (temporizador de descanso). El PR #103 ya está fusionado. Lee primero docs/README.md, docs/constitution.md y docs/handoff.md, y luego docs/release.md y CHANGELOG.md. Guíame paso a paso, una tarea a la vez."
