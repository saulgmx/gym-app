# Handoff: siguiente tarea

**Fecha:** 13-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.2.0` (specs 000 a 009), publicada el 13-dic-2026 con el PR #104. El tag apunta a `9fb5ed2`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.2.0`, el primer despliegue desde la rama `production` (ADR-0017). Se verificó en el iPhone: aviso de versión nueva, datos intactos y temporizador funcionando. **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **ADR-0014** sigue en `Propuesto`: ya tiene las tres calibraciones (dominio, `application` y UI) y pasa a `Aceptado` después de la spec 012. En la 010, T15 y T19 (UI, `qwen3.8-27b-splash`) pasaron en el intento 1/3 sin ediciones del revisor; la evidencia está en el ADR.
- **Spec 010 (progresión):** puntos de control A (dominio, PR #107), B (sugerencias y prellenado, PR #108) y C (banner y "Hoy subes", T14 a T20, PR del punto C) hechos. C deja `SuggestionBanner` en la tarjeta del ejercicio (en los dos modos), `TodayRises` en "Tu sesión de hoy" y `formatRiseValue`. **ADR-0020** sigue en `Propuesto`; pasa a `Aceptado` en T23.

## Siguiente tarea

**Spec 010, T21** (punto de control D, rama nueva desde `main` cuando se fusione el PR del punto C): E2E `tests/e2e/progression.spec.ts` y las dos pruebas de axe en `a11y.spec.ts`, según [`specs/010-progresion/tasks.md`](specs/010-progresion/tasks.md). Después T22 (tú, en el iPhone) y T23 (cierre).

- **Para T21:** `tests/e2e/helpers.ts` ya tiene `openTodayOn`, `startSession`, `doSet` (40 kg × 10, RIR 3) y `painLevel`. La revisión visual de C usó justo ese camino: cerrar el lunes 16 Press de banca (ejercicio 2) con `doSet` en sus 2 series y abrir el viernes 20 da "Sube a 42.5 kg." en el banner y "42.5 kg" en "Hoy subes". La tarea pide 3 × 10 con 60 kg y RIR 1: en la semana 1 Press de banca tiene 2 series, así que hace falta otra fecha o ajustar los datos al escribir la prueba. La sugerencia carga después de la página: esperar el `[data-kind]` antes de medir o capturar.
- **Para revisar en T22 con el uso real:**
  - La flecha del banner (plan §6.3).
  - El caso (o) del contrato (decisión 11): Dominadas en 0 sin llegar al mínimo dos veces dice "Sigue sin asistencia…" en vez de proponer asistencia; en Puente de glúteo los textos en 0 dicen "sin asistencia".
  - **Nuevo (revisión visual de C):** el banner y "Hoy subes" escriben "42.5 kg" con punto (spec §6.2, AC-21), y la tabla de series "42,5" con coma. Unificarlo es un cambio de spec.
  - **Nuevo:** con el radio de 16 px, el borde izquierdo de 3 px del banner se curva en las esquinas.
- **Presupuesto:** 183.13 kB al cerrar C (tope de la 010, 185 kB).

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Fallo pendiente:** a 320 px, los campos de `SetTable` miden 37 × 44 px ([`ideas/set-table-320.md`](ideas/set-table-320.md)). Va en su propio PR de corrección y se publica como *patch* (`v0.2.1`).
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md, nota de T1).

## Prompt sugerido para un chat nuevo

"Vamos a seguir con la spec 010 (progresión), punto de control D. Lee primero docs/README.md, docs/constitution.md y docs/handoff.md, y luego docs/specs/010-progresion/ (spec, plan y tareas) y docs/modules/progression.md. Guíame paso a paso, una tarea a la vez, empezando por T21."
