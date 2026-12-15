# Handoff: siguiente tarea

**Fecha:** 14-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.4.0`, publicada el 14-dic-2026 con el PR #122. El tag apunta a `9783374`. `CHANGELOG.md` tiene en `[Sin publicar]` la pestaña "Progreso" (spec 012).
- **Producción** (https://gym.saulgmx.com) sirve `v0.4.0`. **Desarrollo:** https://gym-dev-saulgmx.vercel.app sirve `main`.
- **Spec 012 (progreso): hecha.** PRs #124 (docs), #125 (A), #126 (B), #127 (C), #129 (D), #130 (E: E2E y dos arreglos) y #131 (cierre). Verificada en el iPhone en desarrollo con un respaldo de prueba (T27); el tiempo de abrir "Progreso" no se anotó.
- **ADR-0014 aceptado** (14-dic-2026): 0 de 7 tareas `Q` escaladas. Reglas en `docs/README.md`, "Ejecución delegada".
- **Presupuesto:** "Initial JS" 187.01 kB de 200 kB; el trozo de "Progreso" mide 27.87 kB, con límite de 33 kB.

## Siguiente tarea

1. **Release `v0.5.0`** con [`release.md`](release.md), después de fusionar el #131: PR `chore/release-v0.5.0`, tag y `production`. En el iPhone, después de actualizar producción: abrir "Progreso" con los datos reales (pocos o ninguno: el programa reinicia el 4-ene-2027) y anotar el tiempo de abrirla. Con la versión publicada, revisar de paso en el iPhone los dos arreglos de T26: al cerrar la hoja de ejercicios el foco vuelve al selector, y VoiceOver lee las filas de dolor como "Upper, Sáb 12 dic, dolor 2 de 10".
2. **Spec 013 (peso corporal, RF-34):** tabla `bodyMetrics` (base v5), registro y gráfica con meta semanal, respaldo. Empieza por el diseño y la spec (`docs/templates/`); reutiliza `shared/ui/Chart` desde una página cargada aparte (dependency-cruiser `chart-only-in-lazy-pages`).

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).
- **E2E con semanas de datos:** `putProgressWeeks` y `chartIsDrawn` en `tests/e2e/helpers.ts` (spec 012 T26). Un respaldo de prueba se genera con un E2E temporal que siembra, descarga con `downloadBackup` y se borra (nota de T27).
- **Pruebas que montan "Progreso" en jsdom** sustituyen `@/shared/ui/Chart` con `vi.mock` (uPlot pide `matchMedia` al importarse), y no pueden importar ni el tipo de `Chart` desde `app/__tests__`.
- **Nombres accesibles con partes ocultas:** Chromium añade espacios alrededor de un `span` `visually-hidden` dentro de una rejilla ("Pierna A , Jue 21 ene"); en los E2E se compara con una expresión que acepta ambos.
- **Inestable:** `settings-restore.test.tsx` AC-22 falló una vez bajo la carga de la suite completa y pasó 3/3 sola.

## Prompt sugerido para un chat nuevo

"Vamos con la release v0.5.0 (cierra la spec 012). Lee primero docs/README.md, docs/handoff.md y docs/release.md. Guíame paso a paso."
