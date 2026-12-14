# Handoff: siguiente tarea

**Fecha:** 13-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.2.0` (specs 000 a 009), publicada el 13-dic-2026 con el PR #104. El tag apunta a `9fb5ed2`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.2.0`, el primer despliegue desde la rama `production` (ADR-0017). Se verificó en el iPhone: aviso de versión nueva, datos intactos y temporizador funcionando. **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **ADR-0014** sigue en `Propuesto`: ya tiene las tres calibraciones (dominio, `application` y UI) y pasa a `Aceptado` después de la spec 012. En la 010, T15 y T19 (UI, `qwen3.8-27b-splash`) pasaron en el intento 1/3 sin ediciones del revisor; la evidencia está en el ADR.
- **Spec 010 (progresión):** puntos de control A (dominio, PR #107), B (sugerencias y prellenado, PR #108) y C (banner y "Hoy subes", T14 a T20, PR #109) hechos. Punto D en curso en la rama `feat/spec-010-e2e-close`, PR #110 en borrador: T21 (E2E y axe) hecha. C deja `SuggestionBanner` en la tarjeta del ejercicio (en los dos modos), `TodayRises` en "Tu sesión de hoy" y `formatRiseValue`. **ADR-0020** sigue en `Propuesto`; pasa a `Aceptado` en T23.

## Siguiente tarea

**Spec 010, T22** (tú, en el iPhone, en desarrollo), en dos días: la sugerencia sale del historial y solo se cierra una sesión por día (RN-TRN-27). Después T23 (cierre) en la misma rama, según [`specs/010-progresion/tasks.md`](specs/010-progresion/tasks.md).

- **Día 1 (13-dic), hecho:** en desarrollo (programa desde el lunes 7-dic) se cerró "Mié 9 · Full body B" con dolor 0: Press inclinado con mancuernas 2 × 8 con 14 kg, RIR 2; Fondos en paralelas 1 × 10 con 25 kg de asistencia, RIR 1 (1 serie planificada en la semana 1); Prensa de piernas elegida en lugar de Hack squat, sin series.
- **Día 2 (lunes 14-dic, semana 2, Full body B), esperado:** "Hoy subes" con una fila, "Fondos en paralelas, Asist. 20 kg". En la sesión, Fondos prellenado en −20 con "Con asistencia" y el banner "Baja la asistencia a 20 kg." / "La última vez hiciste 1 × 10 con 25 kg de asistencia, el tope del rango."; Press inclinado en 14 con "Mantén 14 kg hasta llegar a 2 × 12."; el resto sin peso y "Primera vez". Revisar en las dos tarjetas y en modo avión; el usuario manda capturas.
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

"Vamos a seguir con la spec 010 (progresión), punto de control D, rama feat/spec-010-e2e-close (PR #110). Lee primero docs/README.md, docs/constitution.md y docs/handoff.md, y luego docs/specs/010-progresion/ (spec, plan y tareas) y docs/modules/progression.md. T21 está hecha; estoy en T22 (día 2 en el iPhone). Guíame paso a paso, una tarea a la vez."
