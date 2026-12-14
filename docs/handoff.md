# Handoff: siguiente tarea

**Fecha:** 13-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.2.0` (specs 000 a 009), publicada el 13-dic-2026 con el PR #104. El tag apunta a `9fb5ed2`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.2.0`, el primer despliegue desde la rama `production` (ADR-0017). Se verificó en el iPhone: aviso de versión nueva, datos intactos y temporizador funcionando. **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **ADR-0014** sigue en `Propuesto`: ya tiene las tres calibraciones (dominio, `application` y UI) y pasa a `Aceptado` después de la spec 012.

## Siguiente tarea

**Spec 010 (progresión):** empieza por su spec, plan y tareas (`specs/010-progresion/`, plantillas en [`templates/`](templates/)). Alcance en la fila de la 010 de [`specs/README.md`](specs/README.md): dominio RN-PRG-00 a 14, tabla `suggestions`, prellenado del peso, `SuggestionBanner`, "Para la próxima sesión" en el Cierre y "Hoy subes".

- **Fuente de diseño** (puerta Spec → Plan): "Hoy subes" está en [`design-hoy.md`](design-hoy.md) y el recuadro de sugerencia, en [`design-sesion-activa.md`](design-sesion-activa.md). "Para la próxima sesión" se quitó del tablero de [`design-cierre.md`](design-cierre.md), así que necesita un diseño elegido antes del plan.
- **Esquema:** la tabla `suggestions` sube la base a v4. Requiere migración con prueba de ida y vuelta (P-2) y, antes de publicar, probar la migración en desarrollo con un respaldo importado ([`release.md`](release.md), "Ojo con el esquema").
- Al planearla se decide S-4 (Stryker), de la [retrospectiva del MVP](retros/mvp-fases-0-3.md).

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Fallo pendiente:** a 320 px, los campos de `SetTable` miden 37 × 44 px ([`ideas/set-table-320.md`](ideas/set-table-320.md)). Va en su propio PR de corrección y se publica como *patch* (`v0.2.1`).
- **Qwen en la 010:** la restricción lumbar y el dominio de `progression` no se delegan (ADR-0014). Al escribir sus tareas, solo las hojas de UI pueden ser `Q`.

## Prompt sugerido para un chat nuevo

"Vamos a empezar la spec 010 (progresión). Lee primero docs/README.md, docs/constitution.md y docs/handoff.md, y luego docs/spec.md, docs/modules/progression.md y docs/templates/. Guíame paso a paso, una tarea a la vez."
