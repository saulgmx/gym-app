# Handoff: siguiente tarea

**Fecha:** 14-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.4.0`, publicada el 14-dic-2026 con el PR #122. El tag apunta a `9783374`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.4.0`, verificada en el iPhone: la base migró a v4 con los datos intactos y sin deload activo (AC-23). **Desarrollo:** https://gym-dev-saulgmx.vercel.app, igual que producción.
- **Spec 011 (deload): publicada.** PRs #117 a #121; release #122.
- **Spec 012 (progreso): en curso.** Diseño elegido (tablero "Progreso B", [`design-progreso.md`](design-progreso.md)), spec, plan, tareas y contratos aprobados el 14-dic-2026, en el PR #124 (solo docs). **Puntos de control A (dominio, PR #125), B (lecturas y hooks, PR #126) y C (`Chart` y carga aparte, PR #127) hechos**: `getProgress`, `useProgress`, `getRecentPain`, `useRecentPain`, `shared/ui/Chart` y la ruta `progreso` con `React.lazy`. Nada visible todavía: la página sigue vacía.
- **ADR-0014** sigue en `Propuesto`: pasa a `Aceptado` después de la spec 012.
- **Presupuesto:** "Initial JS" 186.8 kB de 200 kB; el trozo de "Progreso" mide 223 B (límite provisional 40 kB, que T25 fija con lo medido más 5 kB).

## Siguiente tarea

**Spec 012, punto de control D (la pantalla):** T19 a T25 de [`specs/012-progreso/tasks.md`](specs/012-progreso/tasks.md), empezando por **T19** (`progress/format.ts` y `texts.ts`). Requisito: el PR #127 fusionado. Diseño técnico: plan §6.4 de [`specs/012-progreso/plan.md`](specs/012-progreso/plan.md); textos en spec §6.2 y §6.3. Olas: T19, T20 y T21 primero; T22 (Qwen) en segundo plano desde el commit en rojo de T21 (notas de `tasks.md`). Rama: `feat/spec-012-screen`.

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).
- **E2E con datos de semanas:** `putRows` (`tests/e2e/helpers.ts`) escribe filas en IndexedDB y pide recargar; T26 de la 012 lo usa para sembrar semanas de series.
- **Lecturas del punto B que usa D:** `useProgress(progression, today)` y `useRecentPain(health, limit)` lanzan sus errores en el render (AC-36); los dos devuelven `undefined` mientras cargan o con el resultado de otra clave. Las de `useProgress`, con módulos reales, están en `app/__tests__/progress-hook.test.tsx` (ADR-0008); las de `useRecentPain`, en `health/__tests__/hooks.test.tsx`.
- **`Chart` (punto C) para D:** se importa de `@/shared/ui/Chart` y solo desde `src/app/pages/progress/` (dependency-cruiser). Otras props recrean la instancia de uPlot: `yRange` y `band` se comparan por valor, `points` por identidad, así que la página los memoriza (`useMemo`). Las pruebas de la página lo sustituyen con `vi.mock('@/shared/ui/Chart')` (jsdom no tiene canvas).
- **`ProgressPage` es `export default`** (`React.lazy`) y su `ProgressFallback` va en el bundle inicial: que no importe nada pesado. Las pruebas de la carga aparte están en `progress-route.test.tsx` y `progress-route-error.test.tsx`; si cambia el texto del vacío (AC-1), se actualizan junto con `router.test.tsx` (AC-22).
- **Presupuesto en D:** el código de la pantalla va en el trozo aparte, no en el inicial; si "Initial JS" sube de 187 kB, algo de `pages/progress/` se coló en un import estático.

## Prompt sugerido para un chat nuevo

"Vamos con el punto de control D de la spec 012 (la pantalla). Lee primero docs/README.md, docs/handoff.md y docs/specs/012-progreso/tasks.md. Guíame paso a paso, empezando por T19."
