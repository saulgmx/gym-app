# Handoff: siguiente tarea

**Fecha:** 12-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.1.0` (MVP, specs 000 a 008); `CHANGELOG.md` con `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve todavía el último despliegue hecho desde `main` antes de ADR-0017 (`5f6c7ff`), con el mismo código de la app que `v0.1.0`. El primer despliegue desde `production` será `v0.2.0`, al cerrar la spec 009. **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **Spec en curso:** 009, temporizador de descanso. Puntos de control A ("rest: domain", #98) y B ("rest: app services", #99) fusionados: `restTimer`, `restSignal`, los formatos, `useSessionStore`, `RestSound`, `ScreenWake` y `useScreenWakeWhile` existen, pero ninguna pantalla los usa. Falta C (la tarjeta en la sesión) y D (verificación y cierre).

## Siguiente tarea

**T9 de la spec 009:** pruebas de `RestTimer` y el esqueleto que fija su interfaz (`RestTimerProps`, cuerpo vacío, exportado por `index.ts`). Abre el punto de control C ("rest: session card"), en una rama nueva desde `main`. Pruebas primero: el commit en rojo, con el esqueleto, se queda en local.

Después, por olas (notas de `tasks.md`): con T9 en rojo se lanza T10 (Qwen, cuerpo y CSS de `RestTimer`) en un worktree aparte y en segundo plano, y mientras tanto se hace T11 (`useRestTimer`). T12 (`RestSlot` en la sesión) espera a T10 y T11.

Leer antes: `docs/specs/009-temporizador/plan.md` (§6.2 y §6.6), `docs/specs/009-temporizador/tasks.md` (C y notas), `docs/specs/009-temporizador/spec.md` (§6.1) y `docs/modules/training.md` (§4, `RestTimer`).

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la tarea: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte. CodeQL aparece en los PR, pero no es requerido.
- **Qwen en esta spec:** T10 es la calibración de UI de ADR-0014, en un worktree aparte; detalle y evidencia que anotar en las notas de `tasks.md`. Entorno y script: `~/qwen-calib/README.md`.
- **Falsos para T11 y T12:** `createTestServices` ya pasa `fakeRestSound()` (registra `unlocks` y `played`) y `fakeScreenWake()` (cuenta peticiones y liberaciones; modos `manual` y `reject`), en `src/app/__tests__/test-app.tsx`.
- **E2E antes del PR de C:** T12 cambia el pie de la sesión, que es compartido; correr `npm run test:e2e` en local antes de abrir el PR (`docs/README.md`, "Al implementar una tarea").
- **Dependabot:** 3 alertas abiertas de dependencias de desarrollo (`glob`, media; `minimatch`, media y baja). Van en un PR aparte, no en el de C.

## Prompt sugerido para un chat nuevo

"Seguimos con la spec 009 (temporizador de descanso), punto de control C. Lee primero docs/README.md, docs/constitution.md y docs/handoff.md, y luego docs/specs/009-temporizador/plan.md (§6.2 y §6.6), docs/specs/009-temporizador/tasks.md (C y notas), docs/specs/009-temporizador/spec.md (§6.1) y docs/modules/training.md (§4, RestTimer). Empezamos por T9. Guíame paso a paso, una tarea a la vez."
