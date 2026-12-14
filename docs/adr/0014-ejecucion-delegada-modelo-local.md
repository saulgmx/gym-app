# ADR-0014: Ejecución de tareas delegada a un modelo local

- **Estado:** Propuesto
- **Fecha:** 20-nov-2026
- **Relacionado:** docs/README.md (flujo SDD), templates/tasks.md, constitución (checklist), ADR-0008; spec 008 T5 (piloto)

## Contexto

Hasta la fase 3, Claude Code (Sonnet u Opus) escribió spec, plan, tareas y código. La v1.0 (fase 4) trae más trabajo: sugerencia de progresión, alertas de dolor, temporizador de descanso, peso corporal, plan editable y deload.

El dueño del producto tiene un modelo local, Qwen 3.6 35B-A3B (4 bits), en un MacBook de 48 GB, servido con LM Studio (contexto 131072) y usado con Qwen Code como agente. Escribir código con el modelo local no consume los límites de la suscripción de Claude ni crédito de API.

Las tareas del proyecto ya son pequeñas (≤ 1-2 h), citan los IDs de las reglas, listan los casos a probar y tienen verificación concreta, incluidas mutaciones. Pero dependen de contexto implícito ("ver plan §6.6", "las sesiones de la spec §4") que Opus resuelve solo y un modelo local probablemente no.

Riesgos: el modelo local se equivoca más en la lógica de dominio y en la integración entre módulos, puede debilitar una prueba para ponerla en verde y, sin supervisión, puede ejecutar comandos dañinos.

**Piloto (spec 008, T5, 20-nov):** Opus escribió las pruebas (T4) y un brief autocontenido; Qwen implementó `data/domain/csv.ts` en 1 intento (~3 min), incluida una trampa de tipos (`CSV_COLUMNS` como tupla `as const` de longitud 11), y aplicó en 1 ronda (~2 min) tres comentarios de revisión sin tocar nada más. 0 violaciones de reglas, 19/19 pruebas, 7/7 mutaciones detectadas. Commit `a75f659`.

**Segunda calibración (spec 008, T9, capa `application`, sin supervisión):** Claude lanzó Qwen Code en modo no interactivo (`--approval-mode auto-edit --exclude-tools run_shell_command --max-wall-time 20m --max-session-turns 40`). El intento 1 (119 s) falló en lint (`unbound-method`) por una línea de ejemplo del brief. El intento 2 (962 s, con un `ETIMEDOUT` y un reintento) pasó: 0 archivos fuera de lo permitido, 8/8 mutaciones; Claude solo retocó el orden de un import y un comentario. El `ETIMEDOUT` probablemente no fue de LM Studio: una petición generó sin parar unos 10 min, como en un bucle de razonamiento, y el cliente la cortó a los 600 s del timeout del SDK. Por eso no se subió el timeout: se limitó `max_tokens`. Briefs y logs en `~/qwen-calib/008-T9/`.

**Tercera calibración (spec 009, T10, UI, sin supervisión):** cuerpo y CSS de `RestTimer`, una hoja de `training/ui` sin hooks ni estado. Opus escribió antes las pruebas del componente y el esqueleto con sus props (T9). Qwen corrió con `qwen3.8-27b-splash` (27B, elegido por el dueño del producto en vez del 35B), con calentamiento previo (`cold_start=no`). El intento 1/3 pasó: 310 s, 5 turnos, 14 llamadas a herramientas y 0 errores, nada fuera de lo permitido. ESLint, stylelint y `tsc` salieron limpios y las 11 pruebas de T9 en verde, con 11/11 mutaciones detectadas. No hubo ediciones del revisor. La revisión visual de T12 (capturas en Chromium y WebKit, a tamaño normal y a 320 px) no encontró nada, así que no hubo ronda de revisión. Causa de fallos: ninguna. Escribió el U+2212 literal en vez del escape que pedía el brief, con el carácter correcto. **Desviación de esta decisión:** las pruebas de UI las escribió Opus (T9), no Qwen; que Qwen las escriba queda para la spec 012. Brief y logs en `~/qwen-calib/009-T10/`.

**Spec 010, punto C (T15 y T19, UI, en olas):** dos hojas de UI, el cuerpo y el CSS de `SuggestionBanner` (`progression/ui`) y de `TodayRises` (`app/pages/today`), lanzadas en segundo plano desde un worktree mientras Opus escribía otras tareas. Las dos con `qwen3.8-27b-splash`, calentado (`cold_start=no`), y en el intento 1/3: 86 s y 87 s, 4 y 5 turnos, 8 llamadas a herramientas cada una, 0 errores, nada fuera de lo permitido, ESLint limpio sin vueltas. Pruebas, stylelint y `tsc` en verde; 10/10 y 9/9 mutaciones detectadas; sin ediciones del revisor ni rondas de revisión. La revisión visual (Chromium y WebKit, 390 y 320 px) no encontró nada que volviera a Qwen. Causa de fallos: ninguna. Las pruebas de UI las escribió Opus, como en la 009 (la misma desviación). Tasa de escalamiento acumulada en UI: 0 de 3. Briefs y logs en `~/qwen-calib/010-T15/` y `~/qwen-calib/010-T19/`.

## Opciones

1. **Todo con Claude Code:** máxima calidad; cada tarea consume límites de uso.
2. **Qwen ejecuta y el usuario revisa:** sin consumo de límites, pero el usuario revisa cada diff y no hay segunda opinión sobre el dominio.
3. **Orquestación por la API de Anthropic:** automatización total, con costo por token.
4. **Opus planea, delega, verifica y revisa desde Claude Code (suscripción); Qwen ejecuta las tareas asignadas.**

## Decisión

Se propone la opción 4, con estas reglas:

- **Responsables:** al escribir `tasks.md`, Opus asigna cada tarea a `Q` (Qwen), `C` (Claude Code) o `U` (usuario), y divide pensando en el ejecutor: la "hoja" (función pura, componente, sección de UI) puede ser `Q`; la conexión entre módulos, `compose` y los estados compartidos son `C`. No se divide una tarea solo para dar trabajo a Qwen. Cada tarea `Q` lista sus archivos permitidos. Dentro de cada punto de control se trabaja en olas: primero todas las pruebas de Opus y después la ola de Qwen, que corre en segundo plano.
- **Criterios para `Q`:** un solo objetivo; como máximo 3 archivos, listados en la tarea; sin conexiones entre módulos; verificación por comando. Además, la salida debe ser grande frente al contexto que necesita: UI, estilos, código repetitivo (como referencia, más de unas 50 líneas o varios archivos parecidos). Una tarea de ~15 líneas con mucho contexto no ahorra nada: T5 y T9 sirvieron para calibrar, no para ahorrar.
- **Pruebas:** Opus escribe las de dominio (`progression`, `health`, `data`) y los E2E críticos. En UI, Opus define los criterios y Qwen escribe las pruebas.
- **Riesgo alto** (revisión por tarea): dominio de `progression` y `health`, esquemas o migraciones de Dexie y todo lo que lea o escriba datos guardados. La restricción lumbar (P-1, RN-PRG-00) nunca se delega. **Riesgo bajo:** revisión al cerrar el punto de control.
- **Brief:** Opus lo arma justo antes de delegar, no al planear, porque depende de las pruebas y del código del momento. Es autocontenido: archivos permitidos, firmas y tipos, extractos de docs copiados, ejemplos de entrada y salida, errores comunes y comandos de verificación. El código de ejemplo pasa lint y typecheck antes de enviarse (en T9, una línea de ejemplo hizo fallar el intento 1). El brief apunta a las pruebas en lugar de copiarlas: Qwen las lee. Vive fuera del repo, con el log del intento.
- **Permisos de Qwen:** edita solo los archivos de la tarea y solo puede ejecutar `npx vitest run <ruta>`, `npm run typecheck`, `npm run lint` y `npx prettier --write <sus archivos>`. Nunca usa `git`, no instala dependencias, no borra y no edita `docs/` ni pruebas escritas por Opus. En T5, Qwen Code corrió en modo interactivo y el usuario aprobó cada comando. Desde T9 corre en modo no interactivo, lanzado por Opus con `~/qwen-calib/run-qwen.sh`: sin herramienta de shell (Opus ejecuta la verificación), con límites de tiempo, turnos y llamadas a herramientas, y con `--output-format stream-json` para contar los errores de herramienta.
- **Verificación (Opus):** la de la tarea, más mutaciones y que el diff toque solo los archivos permitidos. Un diff fuera de la lista cuenta como intento fallido.
- **Intentos:** hasta 3. El 2 lleva la salida del error y el 3, además, una pista de Opus. Si falla el tercero, la tarea se escala a Opus y se marca ⚠ en `tasks.md` con el motivo. [PROPUESTO: un escalamiento intermedio a Qwen 3.8 27B. Se había descartado porque fallaba al formatear llamadas a herramientas en LM Studio; en la spec 009 T10, `qwen3.8-27b-splash` hizo 14 llamadas sin errores.]
- **Git:** solo Opus hace commits, uno por tarea, con el trailer `Implemented-by: <modelo> (attempt n/3)` o `Escalated-to: opus`, además del `Co-Authored-By`. El código de Qwen se verifica con las mutaciones de la tarea. El PR de cada punto de control incluye una tabla de evidencia: tarea, responsable, intentos, revisión, mutaciones y la causa de cada fallo (brief, prueba, modelo o infraestructura).
- **Avisos:** notificación al celular solo al escalar, al abrir un PR o si el flujo se detiene [PROPUESTO: mecanismo].
- **Entorno:** LM Studio con carga JIT y un solo modelo en memoria; parámetros de muestreo en la configuración de Qwen Code, porque Qwen Code envía su propia temperatura (35B: temperature 0.6, top_p 0.95, top_k 20, `max_tokens` 16384 para cortar bucles de razonamiento). Sin servidores MCP ni memoria automática en las ejecuciones de tareas.

## Consecuencias

- (+) Menos consumo de límites de Claude: Opus planea, arma briefs, verifica y revisa; Qwen escribe el código.
- (+) Las reglas de dominio siguen protegidas por pruebas que Qwen no puede modificar, y las mutaciones detectan pruebas débiles.
- (+) La tabla de evidencia de cada PR mide qué tareas conviene delegar.
- (−) Más latencia por tarea y un paso extra: armar el brief.
- (−) Más piezas que mantener: `QWEN.md`, la configuración de Qwen Code y, más adelante, el comando de delegación.
- (−) Tres calibraciones, una por perfil (spec 008 T5 de dominio, spec 008 T9 de `application` y spec 009 T10 de UI), son poca evidencia: un solo dato de UI es poco, y una función pura con pruebas exhaustivas es el mejor caso.
- **Pasa a `Aceptado`** después de la spec 012 (progreso), con varias tareas `Q` en olas y la tasa de escalamiento real (criterio aprobado por el dueño del producto el 20-nov). Al aceptarse se agregan la sección "Ejecución delegada" de `docs/README.md`, `QWEN.md` y la columna `Q` en `templates/tasks.md`.
- **Revisar** si más del 30 % de las tareas `Q` de una spec se escalan [PROPUESTO], al cambiar de modelo local o al pasar de LM Studio a MLX.
