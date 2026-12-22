# Handoff: siguiente tarea

**Fecha:** 21-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.5.0`, publicada el 14-dic-2026 con el PR #132. El tag apunta a `4f69f67`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.5.0` (comprobado: el bundle trae `/progreso` y el trozo de "Progreso" trae el arreglo de las filas de dolor). **Desarrollo:** https://gym-dev-saulgmx.vercel.app, igual que producción.
- **Pendiente en el iPhone (tuyo):** aceptar el aviso de versión nueva y ver que los datos siguen ahí; comprobar los dos arreglos de T26: al cerrar la hoja de ejercicios el foco vuelve al selector, y VoiceOver lee las filas de dolor como "Upper, Sáb 12 dic, dolor 2 de 10".
- **Spec 012 (progreso): publicada.** PRs #124 (docs), #125 (A), #126 (B), #127 (C), #129 (D), #130 (E) y #131 (cierre); release #132.
- **ADR-0014 aceptado** (14-dic-2026): 0 de 7 tareas `Q` escaladas. Reglas en `docs/README.md`, "Ejecución delegada".
- **Presupuesto:** "Initial JS" 187.44 kB de 200 kB; el trozo de "Progreso" mide 27.9 kB, con límite de 33 kB.

## Siguiente tarea

**Spec 010b (un cambio a la vez y pasos de mancuerna):** [`spec.md`](specs/010b-un-cambio-a-la-vez/spec.md) aprobada el 21-dic-2026, con su [`plan.md`](specs/010b-un-cambio-a-la-vez/plan.md) y [`tasks.md`](specs/010b-un-cambio-a-la-vez/tasks.md). Puntos de control A (T1 a T5, PR #137) y B (T6 a T11, rama `feat/010b-one-change-at-a-time`) hechos. Al fusionar el B, sigue el C: T12 (tuya: probar en desarrollo, en el iPhone), T13 (publicar `v0.6.0`, antes del 4-ene-2027) y T14 (respaldo corregido).

**Respaldo de fin de mes:** el 4-ene-2027 reinicia el programa. En el mismo archivo se cambian `startDate` a `2027-01-04` y el remo (010b §7). Pregunta abierta para el dueño del producto, que solo afecta a este paso: ¿hay sesiones del remo hechas en máquina ya registradas, y de qué fecha? Aparte, va a revisar el plan de entrenamiento en otro chat; si cambia ejercicios, van en este mismo respaldo.

**Después, spec 013 (peso corporal, RF-34):** tabla `bodyMetrics` (base v5), registro y gráfica con meta semanal, respaldo. Empieza por el diseño y la spec (`docs/templates/`); reutiliza `shared/ui/Chart` desde una página cargada aparte (dependency-cruiser `chart-only-in-lazy-pages`).

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).
- **E2E con semanas de datos:** `putProgressWeeks` y `chartIsDrawn` en `tests/e2e/helpers.ts` (spec 012 T26). Un respaldo de prueba se genera con un E2E temporal que siembra, descarga con `downloadBackup` y se borra (nota de T27).
- **Pruebas que montan "Progreso" en jsdom** sustituyen `@/shared/ui/Chart` con `vi.mock` (uPlot pide `matchMedia` al importarse), y no pueden importar ni el tipo de `Chart` desde `app/__tests__`.
- **Nombres accesibles con partes ocultas:** Chromium añade espacios alrededor de un `span` `visually-hidden` dentro de una rejilla ("Pierna A , Jue 21 ene"); en los E2E se compara con una expresión que acepta ambos.
- **Inestable:** `settings-restore.test.tsx` AC-22 falló una vez bajo la carga de la suite completa y pasó 3/3 sola.

## Prompt sugerido para un chat nuevo

"Seguimos con la spec 010b (docs/specs/010b-un-cambio-a-la-vez/). Lee primero CLAUDE.md, docs/README.md, docs/constitution.md y docs/handoff.md, y después su plan.md y tasks.md. Continúa en la primera tarea sin hacer."
