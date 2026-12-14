# Handoff: siguiente tarea

**Fecha:** 14-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.3.1` (corrección de `SetTable` a 320 px, PR #113), publicada el 14-dic-2026 con el PR #114. El tag apunta a `81f5094`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.3.1`: `production` apunta al tag y los assets servidos son los del build de `81f5094`. Verificada en el iPhone (aviso de versión nueva y datos intactos). **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **ADR-0014** sigue en `Propuesto`: pasa a `Aceptado` después de la spec 012.
- **Presupuesto:** 185.04 kB (punto de control B de la 011).
- **Spec 011, punto de control B** (T10 a T14, estado y deload manual): PR #119. `progression` calcula el estado de deload y activa o termina el deload manual; `compose` da a `training` y a las páginas un `plan` con el deload manual aplicado. Visible: en la semana 15 las sugerencias son de deload ("Semana de descarga…"). Todavía no hay aviso ni botón en "Hoy". Lo que se decidió en cada tarea está en las notas de [`tasks.md`](specs/011-deload/tasks.md).

## Siguiente tarea

**Punto de control C de la spec 011: T15 a T21** de [`specs/011-deload/tasks.md`](specs/011-deload/tasks.md), en la rama `feat/spec-011-deload-today`, desde `main` después de fusionar el PR #119. Empieza en paralelo con T15 (textos en `today/format.ts`), T16 (pruebas de `Note`) y T17 (pruebas de `DeloadNotice` y `DeloadStartButton`); con T17 en rojo se lanza T20 con Qwen (notas de `tasks.md`, "Olas en C").

- **Lo que B deja listo para C:** `progression` exporta `useDeloadStatus(progression, today)` (`undefined` mientras carga, `null` con error), `startManualDeload(today)` y `endManualDeload(today)` (`Result` con el estado nuevo, o `deload-already-active` y `no-manual-deload`). `app.plan.getTodayPlan` ya sale con el deload manual aplicado, así que la tarjeta de "Hoy" muestra la mitad de las series, "RIR 4" y el chip "Descarga" sin cambiar `DayCard`.
- **Semana 5 (y 1 y 9):** su factor es 0.7 y con el deload manual las series casi no cambian (3 × 0.7 y 3 × 0.5 dan 2); solo baja el RIR. Lo pide RN-PLN-30 (t); revisar los textos del aviso (T15) y la prueba en el iPhone (T23) con eso en mente.
- **Pruebas de `app` con el deload manual:** ya se puede usar `startManualDeload`; `putManualDeload` (`test-backup.ts`) sigue sirviendo para escribir una fila que la API no deja escribir (un manual que se solapa con la semana 15).

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).

## Prompt sugerido para un chat nuevo

"Vamos con el punto de control C de la spec 011 (deload). Lee primero docs/README.md, docs/constitution.md, docs/handoff.md y docs/specs/011-deload/ (spec, plan y tareas), y los contratos que toca C: docs/modules/progression.md, health.md y shared.md. Guíame paso a paso, una tarea a la vez, empezando por T15."
