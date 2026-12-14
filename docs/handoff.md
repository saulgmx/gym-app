# Handoff: siguiente tarea

**Fecha:** 14-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.2.0` (specs 000 a 009), publicada el 13-dic-2026 con el PR #104. El tag apunta a `9fb5ed2`. `CHANGELOG.md` tiene en `[Sin publicar]` la progresión de carga (spec 010).
- **Producción** (https://gym.saulgmx.com) sirve `v0.2.0`. **Desarrollo:** https://gym-dev-saulgmx.vercel.app (ahí está el historial de prueba de T22: programa desde el lunes 7-dic).
- **Spec 010 (progresión): cerrada** con el PR #110 (punto D: E2E y axe, verificación en el iPhone, barra recta del banner y cierre), pendiente de fusionar. Decisiones de T22 en [`specs/010-progresion/tasks.md`](specs/010-progresion/tasks.md): banner sin flecha, caso (o) sin cambios, punto decimal en toda la app ([`ideas/punto-decimal.md`](ideas/punto-decimal.md)) y barra recta en vez del borde curvo.
- **ADR-0020** (Stryker) pasó a `Aceptado`. **ADR-0014** sigue en `Propuesto`: pasa a `Aceptado` después de la spec 012.
- **Presupuesto:** 183.13 kB al cerrar C (tope de la 010, 185 kB); D solo cambió CSS del banner.

## Siguiente tarea

1. **Fusionar el PR #110** con *Create a merge commit*, con el CI verde.
2. **Publicar `v0.3.0`** (cierra la spec 010) siguiendo [`release.md`](release.md): PR de release desde `main`, tag y despliegue a `production`. Verificar en el iPhone en producción que los datos siguen intactos y que aparece el aviso de versión nueva.
3. Después, la siguiente spec. Según [`specs/README.md`](specs/README.md), la 011 (deload) depende de la 010.

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Fallo pendiente:** a 320 px, los campos de `SetTable` miden 37 × 44 px ([`ideas/set-table-320.md`](ideas/set-table-320.md)). Va en su propio PR de corrección y se publica como *patch*: si sale después de `v0.3.0`, será `v0.3.1`.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).

## Prompt sugerido para un chat nuevo

"Vamos a publicar v0.3.0 (cierra la spec 010). Lee primero docs/README.md, docs/constitution.md, docs/handoff.md y docs/release.md. Guíame paso a paso, una tarea a la vez."
