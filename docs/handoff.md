# Handoff: siguiente tarea

**Fecha:** 22-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.7.0`, publicada el 21-dic-2026 con el PR #142. El tag apunta a `eb687c6`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.7.0` (comprobado: `sw.js` lista `index-Cxi_yxhR.js`, el mismo archivo que construye el tag). **Desarrollo:** https://gym-dev-saulgmx.vercel.app, con los mismos archivos; ahí una instalación nueva carga Full body B con "Curl femoral sentado".
- **Pendiente en el iPhone (tuyo):** aceptar el aviso de versión nueva y ver que los datos siguen ahí; comprobar los dos arreglos de T26: al cerrar la hoja de ejercicios el foco vuelve al selector, y VoiceOver lee las filas de dolor como "Upper, Sáb 12 dic, dolor 2 de 10".
- **Spec 012 (progreso): publicada.** PRs #124 (docs), #125 (A), #126 (B), #127 (C), #129 (D), #130 (E) y #131 (cierre); release #132.
- **ADR-0014 aceptado** (14-dic-2026): 0 de 7 tareas `Q` escaladas. Reglas en `docs/README.md`, "Ejecución delegada".
- **Presupuesto:** "Initial JS" 188.67 kB de 200 kB; el trozo de "Progreso" mide 27.9 kB, con límite de 33 kB.

## Siguiente tarea

**Spec 014 (ajustes; RF-50, 51, 42 y 43), punto de control D:** T15 a T24 de [`specs/014-ajustes/tasks.md`](specs/014-ajustes/tasks.md): las pantallas. Antes de empezar, fusionar el PR del punto de control C (T10 a T14, hechas: último respaldo y borrar todo).

- **Orden** (notas de `tasks.md`): T15 y T16 primero; T17 la hace Qwen (ADR-0014) mientras se escriben T20 a T23; T19 espera a T17.
- **Hooks listos:** `useSteps`, `usePainThreshold` y `useBackupStatus(data, today)`. Los tres dan `undefined` mientras cargan y `null` si falla la lectura (el error ya queda registrado).
- **`exportAll()` devuelve `exportedAt`, pero no registra nada:** `downloadBackup` (T21) llama a `recordExport(exportedAt)` solo si `deliverFile` compartió o descargó el archivo. Si `recordExport` falla, el respaldo ya está entregado: se registra el error y se sigue.
- **Borrar:** `prepareWipe()` da `{ completedWorkouts, doneSets }`, y `wipeAll()` borra. Los dos pueden devolver `data/workout-in-progress`; un fallo de la base rechaza.
- `dump()` de `app/__tests__/test-backup.ts` no incluye `dataMeta`: las pruebas de borrar la miran aparte, como `wipe.test.ts`.
- Un respaldo hecho en desarrollo (desde el punto de control B) no se puede restaurar en producción hasta publicar `v0.8.0`.
- **T26, hecha:** el traumatólogo aprobó el texto del umbral de dolor. Para publicar `v0.8.0` falta la verificación en el iPhone (T27).

**Aplazada, spec 013 (peso corporal, RF-34):** el peso ya se registra en Salud (iPhone); el motivo, en las notas de `specs/README.md`.

**Reinicio del 4-ene-2027 (tuyo):** la app empieza de cero, sin respaldo corregido; la T14 de la 010b no se hace. La versión con el plan nuevo (spec 010c, `v0.7.0`) ya está en producción:

1. Antes de borrar, descargar un respaldo normal, solo como archivo, y anotar los últimos pesos. No se restaura: traería el plan anterior.
2. El lunes 4, eliminar la app y reinstalarla desde Safari. El programa empieza el lunes de la semana en que se abre por primera vez (RN-PLN-13): antes del 4 empezaría el 28-dic.
3. Comprobar "Semana 1 de 15" y Full body A.

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).
- **E2E con semanas de datos:** `putProgressWeeks` y `chartIsDrawn` en `tests/e2e/helpers.ts` (spec 012 T26). Un respaldo de prueba se genera con un E2E temporal que siembra, descarga con `downloadBackup` y se borra (nota de T27).
- **Pruebas que montan "Progreso" en jsdom** sustituyen `@/shared/ui/Chart` con `vi.mock` (uPlot pide `matchMedia` al importarse), y no pueden importar ni el tipo de `Chart` desde `app/__tests__`.
- **Nombres accesibles con partes ocultas:** Chromium añade espacios alrededor de un `span` `visually-hidden` dentro de una rejilla ("Pierna A , Jue 21 ene"); en los E2E se compara con una expresión que acepta ambos.
- **Inestable:** `settings-restore.test.tsx` AC-22 falló una vez bajo la carga de la suite completa y pasó 3/3 sola. `today-deload.test.tsx` dejó una vez en el CI (PR #148) un `DatabaseClosedError` sin capturar: una consulta seguía viva al cerrar la base de prueba. Pasó 3/3 en local; si se repite, hay que esperar a esa consulta antes de `closeTestDatabases`.

## Prompt sugerido para un chat nuevo

"Vamos con el punto de control D de la spec 014 (ajustes). Lee primero CLAUDE.md, docs/README.md, docs/constitution.md, docs/handoff.md y docs/specs/014-ajustes/. Empecemos por T15. Guíame paso a paso."
