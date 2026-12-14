# Handoff: siguiente tarea

**Fecha:** 14-dic-2026 · Este archivo solo lleva lo que necesita la siguiente tarea; lo demás está en su documento (`docs/README.md`, "El handoff"). Índice de specs y su estado: [`specs/README.md`](specs/README.md).

## Estado

- **Versión:** `v0.3.1` (corrección de `SetTable` a 320 px, PR #113), publicada el 14-dic-2026 con el PR #114. El tag apunta a `81f5094`. `CHANGELOG.md` tiene `[Sin publicar]` vacía.
- **Producción** (https://gym.saulgmx.com) sirve `v0.3.1`: `production` apunta al tag y los assets servidos son los del build de `81f5094`. Falta verla en el iPhone (paso 4 de [`release.md`](release.md): aviso de versión nueva y datos intactos). **Desarrollo:** https://gym-dev-saulgmx.vercel.app.
- **ADR-0014** sigue en `Propuesto`: pasa a `Aceptado` después de la spec 012.
- **Presupuesto:** 183.13 kB.

## Siguiente tarea

**La spec 011 (deload)**, que dependía de la 010. Según [`specs/README.md`](specs/README.md): RN-PRG-20 y 21, aviso en "Hoy", deload manual, 50% de series (RF-36, RF-05). Las reglas ya están en [`modules/progression.md`](modules/progression.md) (RN-PRG-02, 20 y 21); `getSuggestions` devuelve `deload: false` hasta esta spec. Toca `progression`, así que no cabe en la vía ligera: spec, plan y tareas por separado.

## Avisos

- **Checks requeridos en `main`:** `ci`, `Trivy Dependency Scan`, `Secrets Detection` y `Pinned Tool Advisories` (ADR-0019). Si un check de seguridad se pone rojo sin relación con el código, es un aviso de seguridad nuevo, no un fallo de la feature: se sube la versión en el `env` de `security.yml` o se acepta el riesgo en `.trivyignore` (ADR-0016 y ADR-0018), en un PR aparte.
- **Prueba intermitente:** AC-26 de la spec 009 falló una vez en el CI del PR #111 y pasó al volver a correr el job ([`ideas/ac-26-intermitente.md`](ideas/ac-26-intermitente.md)). Si vuelve a fallar sola, se vuelve a correr el job; el arreglo va en su propio PR, solo de pruebas.
- **Stryker:** `npm run mutate` corre solo el dominio de `progression` (unos 5 s). `package.json` lleva un `overrides` de `qs` a 6.17.2 por un aviso de `typed-rest-client` (dependencia de Stryker); se quita cuando Stryker suba esa versión (tasks.md de la 010, nota de T1).

## Prompt sugerido para un chat nuevo

"Vamos a escribir la spec 011 (deload). Lee primero docs/README.md, docs/constitution.md, docs/handoff.md, docs/specs/README.md y docs/modules/progression.md. Guíame paso a paso, una tarea a la vez."
