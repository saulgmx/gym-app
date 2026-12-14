# Handoff: siguiente tarea

**Fecha:** 13-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.2.0` (specs 000 a 009), publicada el 13-dic-2026 con el PR #104. El tag apunta a `9fb5ed2`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.2.0`, el primer despliegue desde la rama `production` (ADR-0017). Se verificó en el iPhone: aviso de versión nueva, datos intactos y temporizador funcionando. **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **ADR-0014** sigue en `Propuesto`: ya tiene las tres calibraciones (dominio, `application` y UI) y pasa a `Aceptado` después de la spec 012. La 010 suma dos tareas `Q` de UI (T15 y T19).
- **Spec 010 (progresión):** spec, plan y tareas aprobados el 13-dic-2026 en el PR de docs de la rama `docs/spec-010-progression`. **ADR-0020** (Stryker para el dominio de `progression`) está en `Propuesto` hasta probarlo en T3 y T7.

## Siguiente tarea

**Spec 010, T1** (punto de control A, rama nueva desde `main` cuando se fusione el PR de docs): instalar Stryker según [`specs/010-progresion/tasks.md`](specs/010-progresion/tasks.md) y [ADR-0020](adr/0020-pruebas-de-mutacion-con-stryker.md). Después, T2 a T7: el dominio de `progression`, pruebas primero y sin excepciones. Firma y casos de borde en el [plan](specs/010-progresion/plan.md) §6.1 y §7, y en el [contrato](modules/progression.md) §3 y §6.1.

- **Sin esquema nuevo:** las sugerencias se calculan al leerlas (spec 010, decisión 12). La base sigue en v3, sin migración; la 013 (`bodyMetrics`) será la v4.
- **Flecha del banner:** se quitó del `SuggestionBanner` (plan §6.3) y se conserva en "Hoy subes" (§6.4). El dueño del producto la revisa en T22, con la app en el iPhone.

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Fallo pendiente:** a 320 px, los campos de `SetTable` miden 37 × 44 px ([`ideas/set-table-320.md`](ideas/set-table-320.md)). Va en su propio PR de corrección y se publica como *patch* (`v0.2.1`).
- **Stryker y Trivy:** T1 añade dos dependencias de desarrollo. Si `Trivy Dependency Scan` se pone rojo en su PR, es un aviso de esas dependencias: se evalúa como en ADR-0016 antes de seguir, y si no tiene salida, cuenta como fallo de la prueba de ADR-0020.

## Prompt sugerido para un chat nuevo

"Vamos a seguir con la spec 010 (progresión), punto de control A. Lee primero docs/README.md, docs/constitution.md y docs/handoff.md, y luego docs/specs/010-progresion/ (spec, plan y tareas), docs/modules/progression.md y docs/adr/0020-pruebas-de-mutacion-con-stryker.md. Guíame paso a paso, una tarea a la vez, empezando por T1."
