# Índice de specs

Todas las specs, hechas y por hacer, con su estado. La hoja de ruta por fases está en [`spec.md` §13](../spec.md#13-hoja-de-ruta-sugerida); el detalle de cada spec, en su carpeta (spec, plan y tareas), y la lectura de conjunto del MVP, en la [retrospectiva](../retros/mvp-fases-0-3.md).

Al empezar o cerrar una spec se actualiza su fila: estado, PRs y versión publicada.

| Fase | Spec | Qué entrega | RF | Depende de | Estado | PRs |
|---|---|---|---|---|---|---|
| 0 | [`000-fase-0`](000-fase-0/) | Herramientas, fronteras en CI, kernel, PWA, Vercel y dominio | — | — | Hecha | #3 a #6 |
| 1 | [`001-fase-1`](001-fase-1/) | Módulo `plan`, seed, "Hoy" | — | — | Hecha | #7 a #10 |
| 2 | [`002-fase-2`](002-fase-2/) | Módulo `training`, sesión activa, base v2 | — | — | Hecha | #12 a #17 |
| 2.5 | [`003-rediseno-hoy`](003-rediseno-hoy/), [`004-rediseno-sesion`](004-rediseno-sesion/) | Rediseño de "Hoy" y de la sesión activa | — | — | Hecha | #20 a #30 |
| 3 | [`005-cierre`](005-cierre/) | Módulo `health`, Cierre con dolor lumbar, base v3 | — | — | Hecha | #37 a #45 |
| 3 | [`005b-una-sesion-por-dia`](005b-una-sesion-por-dia/) | Una sola sesión cerrada por día (RN-TRN-27) | — | — | Hecha | #46 a #50 |
| 3 | [`006-historial`](006-historial/) | Pestaña "Historial", lista y detalle | — | — | Hecha | #51 a #57 |
| 3 | [`007-respaldo`](007-respaldo/) | Módulo `data`, pestaña "Ajustes", respaldo JSON | — | — | Hecha | #58 a #65 |
| 3 | [`008-csv`](008-csv/) | "Exportar series (CSV)" en Ajustes; cierra la fase 3 (publicada como `v0.1.0`, #86) | — | — | Hecha | #66 a #68, #70, #73, #75 y el de cierre |
| 4 | [`009-temporizador`](009-temporizador/) | Temporizador de descanso al completar una serie; calibración de UI de Qwen (ADR-0014) | RF-15 | — | Hecha | #79, #80 (spec, plan y tareas), #98 (A), #99 (B), #102 (C), #103 (D); publicada como `v0.2.0` (#104) |
| 4 | [`010-progresion`](010-progresion/) | Dominio RN-PRG-00 a 17 (pruebas primero), sugerencias calculadas al leer (sin tabla, base sin cambios), prellenado del peso, `SuggestionBanner`, "Hoy subes". "Para la próxima sesión" pasa a [`ideas/`](../ideas/para-la-proxima-sesion.md) | RF-12, 30 | — | Hecha | #106 (spec, plan y tareas), #107 (A), #108 (B), #109 (C), #110 (D); publicada como `v0.3.0` (#111) |
| 4 | [`010b-un-cambio-a-la-vez`](010b-un-cambio-a-la-vez/) | RN-PRG-08 (más series → mismo peso) y RN-PRG-18 (mancuernas de 1 en 1 kg hasta 10); remo con mancuernas y su alternativa en máquina. Corrige las specs 001 y 010 | RF-01, 12, 30 | 010 | Hecha | #136 (spec, plan y tareas), #137 (A), #138 (B); publicada como `v0.6.0` (#139). El respaldo del iPhone (T14) ya no hace falta: la app se reinstala de cero (010c, decisión 5) |
| 4 | [`010c-revision-del-plan`](010c-revision-del-plan/) | Revisión de `docs/plan.md` y del seed: sesiones de 70 min como máximo, un solo ejercicio pesado de pierna a dos piernas por sesión, volumen equilibrado, alternativas por gimnasio y dos ejercicios nuevos. Vía ligera | RF-01 | 010b | Hecha | #141 (spec, plan, tareas y código); publicada como `v0.7.0` (#142). Falta reinstalar la app en el iPhone el 4-ene-2027 |
| 4 | [`011-deload`](011-deload/) | RN-PRG-20 a 24: deload recomendado (estancamiento, dolor) y activo (semana del plan, manual de 7 días); aviso y botón en "Hoy"; 50% de series y sugerencias de deload; `progressionSettings` (base v4) y su respaldo | RF-36, RF-05 | 010 | Hecha | #117 (spec, plan y tareas), #118 (A), #119 (B), #120 (C), #121 (D); publicada como `v0.4.0` (#122) |
| 4 | [`012-progreso`](012-progreso/) | Pestaña "Progreso": gráfica por ejercicio y de dolor; `shared/ui/Chart` con uPlot cargado aparte (el bundle inicial está cerca de su límite de 200 kB) | RF-31, RF-33 | — | Hecha | #124 (spec, plan y tareas), #125 (A), #126 (B), #127 (C), #129 (D), #130 (E), #131 (cierre) |
| 4 | `013-peso-corporal` | Tabla `bodyMetrics`, registro y gráfica con meta semanal, respaldo | RF-34 | 012 | Aplazada | — |
| 4 | [`014-ajustes`](014-ajustes/) | Incrementos por equipo y paso de asistencia, umbral de dolor, recordatorio de respaldo, borrar datos | RF-50, 51, 42, 43 | 010 | En curso (A, B y C fusionados, D en PR) | #145 (spec, plan y tareas), #146 (A), #147 (B), #148 (C) |

Notas de la fase 4 (acordada el 20-nov-2026):

- Al cerrar cada spec se publica un *minor*: la 009 será `v0.2.0` ([`release.md`](../release.md)).
- La 013 se aplazó el 21-dic-2026, antes de empezar su diseño: el peso corporal ya se registra en Salud (iPhone), que una app web no puede leer, y habría que anotarlo dos veces. RF-34 sigue en la spec, sin fecha. La siguiente es la 014.
- Hasta la 014, los incrementos, el paso de asistencia y el umbral de dolor son constantes del dominio.
- El plan editable (RF-04) queda en la fase 5 (v1.1). Las alertas de dolor ya llegaron con la spec 005.
- Pendientes de la [retrospectiva del MVP](../retros/mvp-fases-0-3.md) por decidir: S-3, S-4, S-6, S-7, S-8, X-2, X-4, F-3 y las preguntas abiertas de su §5. S-4 (Stryker) se decidió al planear la 010 (ADR-0020, aceptado al cerrarla); S-3, con la aceptación de ADR-0014. Cuándo toca cada uno, en la tabla de la retrospectiva.

La versión narrativa del historial (hasta el 21-nov-2026) está en git: `git show 752b848:docs/handoff-history.md`.
