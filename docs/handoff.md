# Handoff: siguiente tarea

**Fecha:** 14-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.4.0`, publicada el 14-dic-2026 con el PR #122. El tag apunta a `9783374`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.4.0`, verificada en el iPhone: la base migró a v4 con los datos intactos y sin deload activo (AC-23). **Desarrollo:** https://gym-dev-saulgmx.vercel.app, igual que producción.
- **Spec 011 (deload): publicada.** PRs #117 a #121; release #122.
- **Spec 012 (progreso): en curso.** Diseño elegido (tablero "Progreso B", [`design-progreso.md`](design-progreso.md)), spec, plan, tareas y contratos aprobados el 14-dic-2026, en el PR #124 (solo docs). **Puntos de control A (PR #125), B (PR #126), C (PR #127) y D (la pantalla, PR #129) hechos**: la pestaña "Progreso" ya se ve completa. T22 lo escribió Qwen en el intento 1/3 (evidencia en `tasks.md`).
- **ADR-0014** sigue en `Propuesto`: pasa a `Aceptado` después de la spec 012.
- **Presupuesto:** "Initial JS" 187.01 kB de 200 kB (la meta de 187 de T25 queda 0.01 kB por encima; causa en la nota de T24 de `tasks.md`); el trozo de "Progreso" mide 27.87 kB, con límite de 33 kB.

## Siguiente tarea

**Spec 012, punto de control E (verificación y cierre):** T26 a T28 de [`specs/012-progreso/tasks.md`](specs/012-progreso/tasks.md), empezando por **T26** (E2E: `tests/e2e/progress.spec.ts`, las pestañas, la hoja y el vacío en `a11y.spec.ts`, y "Progreso" sin conexión en `pwa.spec.ts`). Requisito: el PR #129 fusionado. T27 es tuya (iPhone, en desarrollo, con un respaldo de prueba de varias semanas); T28 cierra la spec, pasa ADR-0014 a "Aceptado" con la evidencia de T22 y publica `v0.5.0`. Rama: `feat/spec-012-close`.

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).
- **E2E con datos de semanas:** `putRows` (`tests/e2e/helpers.ts`) escribe filas en IndexedDB y pide recargar; T26 de la 012 lo usa para sembrar semanas de series.
- **Pantalla para T26:** las pestañas son `role="tab"` ("Ejercicio", "Dolor lumbar") dentro de la `tablist` "Qué ver"; el selector es el botón cuyo nombre empieza por "Ejercicio" y abre el `dialog` "Elige un ejercicio"; las filas de dolor son enlaces con nombre "Upper, sábado 12 de diciembre, dolor 2 de 10". Un E2E temporal de T25 sembró 10 semanas con `putRows` (`workouts`, `sets` y `painEntries` con `items` completos); está descrito en la nota de T25 y sirve de base para `progress.spec.ts`.
- **Pruebas que montan "Progreso" en jsdom** sustituyen `@/shared/ui/Chart` con `vi.mock` (uPlot pide `matchMedia` al importarse), y no pueden importar ni el tipo de `Chart` desde `app/__tests__` (dependency-cruiser `chart-only-in-lazy-pages`).
- **Presupuesto en E:** si "Initial JS" sube de 187.1 kB, algo de `pages/progress/` se coló en un import estático (sus textos solo deben estar en el trozo `ProgressPage-*.js`).
- **Inestable:** `settings-restore.test.tsx` AC-22 falló una vez bajo la carga de la suite completa y pasó 3/3 sola.

## Prompt sugerido para un chat nuevo

"Vamos con el punto de control E de la spec 012 (verificación y cierre). Lee primero docs/README.md, docs/handoff.md y docs/specs/012-progreso/tasks.md. Guíame paso a paso, empezando por T26."
