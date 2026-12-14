# Handoff: siguiente tarea

**Fecha:** 14-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.3.1` (corrección de `SetTable` a 320 px, PR #113), publicada el 14-dic-2026 con el PR #114. El tag apunta a `81f5094`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.3.1`: `production` apunta al tag y los assets servidos son los del build de `81f5094`. Verificada en el iPhone (aviso de versión nueva y datos intactos). **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **ADR-0014** sigue en `Propuesto`: pasa a `Aceptado` después de la spec 012.
- **Presupuesto:** 186.1 kB (punto de control C de la 011).
- **Spec 011, punto de control C** (T15 a T21, "Hoy"): PR #120. "Hoy" muestra el aviso de deload (recomendado por estancamiento o dolor, o el manual vigente o programado) debajo del aviso de dolor, el botón "Hacer una semana de descarga" al final y los diálogos de activar y terminar. `SafetyNote` pasó a `shared/ui` como `Note`. Lo que se decidió en cada tarea está en las notas de [`tasks.md`](specs/011-deload/tasks.md).

## Siguiente tarea

**Punto de control D de la spec 011: T22 a T24** de [`specs/011-deload/tasks.md`](specs/011-deload/tasks.md), en la rama `feat/spec-011-deload-close`, desde `main` después de fusionar el PR #120. Empieza con T22 (E2E `deload.spec.ts` y "Hoy" con el deload en `a11y.spec.ts`).

- **Lo que C deja listo para D:** el botón del final ("Hacer una semana de descarga") y los diálogos (`role="dialog"`, "Empezar descarga" / "Cancelar" y "Terminar descarga" / "Seguir con la descarga"). En el diálogo y en el aviso hay dos botones "Empezar descarga" o "Terminar descarga": en el E2E, buscar el del diálogo con `getByRole('dialog')`.
- **Datos para el E2E:** el programa empieza el lunes de la primera visita (`openTodayOn`). Para el aviso recomendado sin cerrar sesiones, basta escribir dos `painEntries` (5 y 4) en IndexedDB y recargar, como hizo la revisión visual de T21.
- **Semana 1, 5 y 9:** con el deload manual las series casi no cambian (factor 0.7 contra 0.5); solo baja el RIR. Para ver "la tarjeta a la mitad" en el E2E, usar una semana al 100%.
- **T23 (iPhone):** revisar los textos del aviso con el uso real, y el Cierre con banderas rojas (su caja ahora es `Note`; no se capturó en T21).

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).

## Prompt sugerido para un chat nuevo

"Vamos con el punto de control D de la spec 011 (deload). Lee primero docs/README.md, docs/constitution.md, docs/handoff.md y docs/specs/011-deload/ (spec, plan y tareas), y docs/release.md (T24 publica v0.4.0). Guíame paso a paso, una tarea a la vez, empezando por T22."
