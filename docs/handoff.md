# Handoff: siguiente tarea

**Fecha:** 14-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.3.1`, publicada el 14-dic-2026 con el PR #114. El tag apunta a `81f5094`. `CHANGELOG.md` tiene en `[Sin publicar]` la entrada de la spec 011.
- **Producción** (https://gym.saulgmx.com) sirve `v0.3.1`. **Desarrollo:** https://gym-dev-saulgmx.vercel.app, con la spec 011 completa.
- **Spec 011 (deload): hecha.** PRs #117 a #121; el punto de control D (E2E y cierre) es el #121. Verificada en el iPhone en desarrollo (T23): "Hoy" carga en 1 s con los datos reales. Lo que se decidió en cada tarea está en las notas de [`tasks.md`](specs/011-deload/tasks.md).
- **ADR-0014** sigue en `Propuesto`: pasa a `Aceptado` después de la spec 012.
- **Presupuesto:** 186.1 kB de 200 kB.

## Siguiente tarea

**Publicar `v0.4.0`** (cierra la spec 011), con [`release.md`](release.md), desde `main` después de fusionar el PR #121: PR `chore/release-v0.4.0`, tag, `production` y verificación en el iPhone. Al terminar, la fila de la 011 en `specs/README.md` gana "publicada como `v0.4.0` (#PR)".

- **Antes del tag** (`release.md`, "Antes de empezar"): la 011 cambia la base (v3 → v4) y el respaldo (puerto `progression`). En desarrollo: restaurar un respaldo de `v0.3.1`, sin `progression` (AC-25), y exportar y restaurar uno con un deload activo (AC-24).
- **En producción:** la PWA migra la base a v4 al aceptar el aviso de versión nueva; revisar que los datos siguen ahí y que no hay deload activo (AC-23).

Después: la **spec 012** (gráficas de progreso, `specs/README.md`). Tiene pantalla nueva, así que necesita un diseño elegido (`design-*.md`) antes del plan (puerta Spec → Plan).

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).
- **E2E del deload:** `putRows` (`tests/e2e/helpers.ts`) escribe filas en IndexedDB y pide recargar; sirve para sembrar estados que la UI tarda semanas en producir.

## Prompt sugerido para un chat nuevo

"Vamos a publicar v0.4.0, que cierra la spec 011 (deload). Lee primero docs/README.md, docs/handoff.md y docs/release.md. Guíame paso a paso, empezando por probar en desarrollo la migración y el respaldo."
