# Diseño de la pantalla "Progreso" (para evaluar contra la spec 012)

Estado: **implementado** (spec 012, 14-dic-2026), con las decisiones de la sección 8 cerradas; lo construyó la spec 012 ([`specs/012-progreso/spec.md`](specs/012-progreso/spec.md)). Fuente visual: lienzo "App de seguimiento de entrenamiento: diseño" (https://claude.ai/artifact/4n7JmYVCDFjgH558Foi2Zk), tableros **"Progreso B: línea y pestañas"** (`ProgresoB.dc.html`) y **"Progreso: sin datos o una semana"** (`ProgresoVacio.dc.html`, ajuste `estado`). "Progreso A" (barras, todo en una pantalla) y el borrador "Progreso (fase 4)" están descartados. Ruta: `/progreso` (spec.md §7.2), pestaña ya prevista en la barra inferior. **Pantalla nueva.**

Requerimientos: RF-31 (gráfica por ejercicio, mejor serie por semana) y RF-33 (gráfica y lista del dolor lumbar por sesión). El peso corporal (RF-34) es de la spec 013 y no aparece aquí (P-7).

Documentos hermanos: `docs/design-hoy.md`, `docs/design-cierre.md`, `docs/modules/health.md`, [ADR-0004](adr/0004-graficas-uplot.md).

Restricción de producto: los mensajes de dolor son orientativos, no diagnóstico (P-1).

## 1. Estructura (de arriba a abajo)
1. **Título** "Progreso" y debajo la semana del programa con el texto de "Hoy" ("Semana 10 de 15"; fuera del programa, sin subtítulo). El tablero dice "Bloque 3 · Semana 10 de 15" (spec 012, decisión 12).
2. **Pestañas** "Ejercicio" y "Dolor lumbar" (`role="tablist"`, 44 px, la elegida con fondo `--accent`). Al entrar se abre "Ejercicio".
3. Contenido de la pestaña (secciones 2 y 3). Hace scroll; la barra inferior no.

## 2. Pestaña "Ejercicio" (RF-31)
1. **Selector:** un botón de 56 px con la etiqueta "Ejercicio" y el nombre, con un chevron. Abre una **hoja** "Elige un ejercicio" con dos grupos, "Principales" (`isPrimary`) y "Otros", **solo con los ejercicios que tienen series hechas**. Al elegir, la hoja se cierra. Por defecto: el último ejercicio principal que entrenaste.
2. **Tres cifras:** "Última semana", "Mejor marca" y "Desde sem. N" (el cambio entre la primera semana normal con datos y la última, en `--accent`).
3. **Gráfica** (tarjeta): una línea con un punto por semana del programa que tenga datos.
   - Encima, qué mide: "Peso de la mejor serie por semana", "Segundos…", "Repeticiones…" o, en los asistidos, "Mejor serie por semana (arriba = menos asistencia)".
   - Eje vertical con dos etiquetas (arriba y abajo) y tres líneas guía en `--border`; eje horizontal con la primera y la última semana.
   - **Semanas ligeras o de descarga** (las de `weekFactors` < 1, la semana de descarga del plan y un deload activo): punto **hueco**, con la leyenda "Punto hueco: semana ligera o de descarga". La forma distingue el punto, no solo el color.
   - **Resumen en texto** debajo: "De 40 kg × 8 en la semana 2 a 50 kg × 8 en la semana 10. Mejor marca: semana 10."
4. **Lista "Por semana"** (de la más reciente a la más antigua): "Semana N", la fecha de la sesión de la mejor serie y "· ligera" si aplica, y a la derecha la mejor serie ("50 kg × 8"). La última semana va en `--accent`. Es el detalle de la gráfica y su alternativa accesible (ADR-0004): los puntos no se tocan.

### Mejor serie y unidades
| `metric` / tipo | Mejor serie de la semana | Se muestra |
|---|---|---|
| `weight` | Mayor peso; si empata, más reps | "50 kg × 8" |
| `weight` en un ejercicio `bodyweight` (Dominadas, Fondos, Puente de glúteo) | Mayor carga con signo: asistencia negativa, 0 peso corporal, lastre positivo; si empata, más reps | "Asist. 5 kg × 6", "Peso corporal × 6", "Lastre 2.5 kg × 6" |
| `reps` | Más repeticiones | "12 reps" |
| `time` | Más segundos | "55 s" |

En los asistidos, la escala con signo hace que subir en la gráfica sea siempre progreso; la etiqueta superior del eje es "Peso corporal" cuando ningún dato la supera (el tablero aún dice "Sin asistencia"; spec 012, decisión 11). Solo cuentan series `done` de workouts `completed` (RN-TRN-08). Cada alternativa es su propio ejercicio en el selector (RN-PLN-11).

## 3. Pestaña "Dolor lumbar" (RF-33)
1. **Gráfica** (tarjeta): "Dolor lumbar al cerrar cada sesión (0-10)", un punto por sesión cerrada, unidos por una línea en `--text-muted`.
   - Franja de 4 a 10 en `--warn-tint`, con borde punteado en 4 y la etiqueta "4 o más". Los puntos de 4 o más en `--warn`; los demás en `--text-muted`. La banda es la de los mensajes del Cierre (RN-HLT-02), fija; no se mueve con el umbral.
   - Eje horizontal con la fecha de la primera y la última sesión.
   - **Resumen en texto:** "Última sesión: 2 de 10. Una de las últimas 12 llegó a 4 o más (ámbar). Promedio: 1.5."
2. **Lista "Por sesión"** (de la más reciente a la más antigua): nombre de la sesión, fecha y chip con el nivel (ámbar desde 4). Cada fila lleva al detalle de la sesión (`/historial/:workoutId`, spec 006). Es la alternativa accesible de la gráfica.

## 4. Estados vacíos (tablero "Progreso: sin datos o una semana")
- **Sin datos** (ninguna sesión cerrada): sin pestañas; una tarjeta "Aún no hay series guardadas" con el texto "Cuando cierres tu primera sesión, aquí verás la mejor serie de cada ejercicio por semana y tu dolor lumbar por sesión." y el botón "Ir a Hoy".
- **Un solo dato** (un ejercicio con una semana, o una sola sesión cerrada): la cifra y, en lugar de la gráfica, "Semana 1 · 70 kg × 10" y "La gráfica aparece desde tu segunda semana con este ejercicio." En dolor: "Una sesión hasta ahora. La gráfica aparece desde la segunda." y la lista con esa sesión.
- El tablero dibuja estos estados con el esquema de A (sin pestañas); con B se ven dentro de su pestaña. La spec decide si "Sin datos" oculta las pestañas.

## 5. Gráficas y carga (ADR-0004)
- Las dos gráficas usan `shared/ui/Chart` (uPlot), con los colores leídos de las variables CSS. La página se carga con `React.lazy` para que uPlot quede fuera del bundle inicial (186.1 kB de 200 kB).
- El canvas lleva `aria-hidden`; lo accesible es el resumen y la lista.
- Los puntos huecos y la franja ámbar son configuración del `Chart` (series y bandas), no código de cada página.

## 6. Accesibilidad
Controles de 44 px o más; las pestañas con `aria-selected`; la hoja con `role="dialog"`, `aria-modal` y foco atrapado, y se cierra con Escape; contraste AA (`--text-muted` sobre `--surface` ≈ 7:1); funciona a 320 px (los nombres largos se parten: "Extensión de tríceps sobre la cabeza en polea").

## 7. Fuera de alcance
- Peso corporal y su meta semanal: spec 013.
- Tocar un punto de la gráfica para ver su detalle: la lista ya lo da.
- Gráficas de volumen, 1RM estimado o comparación entre bloques.

## 8. Decisiones (cerradas el 14-dic-2026)
1. **Qué semanas entran:** solo las del programa en curso. Al reiniciar el programa (enero de 2027), la gráfica empieza de nuevo.
2. **Semanas sin datos** de un ejercicio dentro del rango: la línea se corta y no hay fila en la lista.
3. **Sesiones de dolor:** la gráfica y la lista muestran las últimas 12, y la lista termina con "Ver todas en Historial".
4. **"Desde sem. N":** desde la primera semana normal (no ligera) con datos, para que la semana 1 al 70% no infle el cambio.
5. **Pestaña recordada en la URL** (`/progreso?vista=dolor`): volver desde el detalle de una sesión regresa a "Dolor lumbar".
6. **Mejor serie:** la regla de la tabla de la sección 2 (la misma de RN-PRG-21: más peso y, con el mismo peso, más reps; en `reps` y `time`, el máximo).
