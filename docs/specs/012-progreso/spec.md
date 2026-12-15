# Spec: Progreso

**ID:** 012 · **Estado:** Aprobada (14-dic-2026) · **Fecha:** 14-dic-2026
**Requerimientos cubiertos:** RF-31, RF-33 · **Fase:** 4 (spec §13), cuarta de seis specs (009 a 014)
**Fuente de diseño:** [`docs/design-progreso.md`](../../design-progreso.md), tableros "Progreso B: línea y pestañas" y "Progreso: sin datos o una semana"
**ADRs aplicados:** 0001, 0003, 0004, 0005, 0006, 0008, 0009, 0010, 0015; 0014 (propuesto) en `tasks.md`

## 1. Problema y objetivo

La app guarda cada serie y el dolor lumbar de cada sesión, pero solo los muestra sesión por sesión en "Historial". Para saber si un ejercicio progresa hay que abrir semanas de sesiones, y para ver si la espalda va mejor o peor hay que leer chips sueltos.

Esta spec llena la pestaña "Progreso" (`/progreso`), que hoy está vacía. Muestra una gráfica por ejercicio con la mejor serie de cada semana del programa (RF-31) y una gráfica con la lista del dolor lumbar por sesión (RF-33). Trae `shared/ui/Chart` con uPlot cargado aparte, porque el bundle inicial va en 186.1 kB de 200 kB (ADR-0004, RNF-02).

## 2. Alcance

La fase 4 (v1.0) se reparte en 009 (temporizador), 010 (progresión), 011 (deload), 012 (gráficas de progreso), 013 (peso corporal) y 014 (ajustes). Las tres primeras están hechas. La 013 añade su gráfica a esta pantalla con el `Chart` de esta spec.

- **Incluye:**
  - **Pestaña "Ejercicio"** (RF-31): selector en una hoja, tres cifras, gráfica de línea por semana del programa y lista "Por semana" (§6.2).
  - **Pestaña "Dolor lumbar"** (RF-33): gráfica de las últimas 12 sesiones con la franja de 4 o más y lista "Por sesión" que lleva al detalle del Historial (§6.3).
  - **Estados vacíos:** sin sesiones cerradas y con un solo dato (§6.4).
  - **Mejor serie por semana** (RN-PRG-25) y **dolor por sesión** (RN-HLT-22): reglas nuevas, pruebas primero, sin excepciones (P-5).
  - **`shared/ui/Chart`:** envoltorio de uPlot con colores de las variables CSS, puntos huecos y una franja horizontal (ADR-0004). La página se carga con `React.lazy`.
- **No incluye:**
  - **Peso corporal** (RF-34): spec 013. La tarjeta del borrador original se quitó.
  - **Tocar un punto** para ver su detalle: la lista ya lo da (decisión 7).
  - **Volumen semanal, 1RM estimado** o comparación entre bloques o programas.
  - **Semanas de programas anteriores:** al reiniciar el programa, la gráfica empieza de cero (decisión 1). Las series siguen en "Historial" y en el CSV.
  - **Recordar el ejercicio elegido** al salir de la pantalla: vuelve al de por defecto (§6.2).
  - **Cambios a "Historial"**, salvo que su detalle es el destino de la lista de dolor.

## 3. Historias de usuario

- Como usuario que entrena por bloques, quiero ver la mejor serie de cada semana en un ejercicio, para saber si progreso o me estanqué.
- Como usuario que hace Dominadas con asistencia, quiero que bajar la asistencia se vea como progreso, no como una caída.
- Como usuario, quiero que las semanas ligeras y de descarga se distingan, para no leer su bajada de carga como un retroceso.
- Como usuario con espondilolistesis, quiero ver cómo evoluciona el dolor lumbar sesión a sesión y abrir la sesión de un pico, para entender qué lo provocó.

## 4. Criterios de aceptación

**Datos de ejemplo:** seed real con `startDate` el lunes 4-ene-2027, así que la semana N del programa empieza el lunes 4-ene + 7 × (N − 1). Semanas ligeras del plan: 1, 5 y 9 (`weekFactors` 0.7); semana de descarga: 15. "Mejor serie" según RN-PRG-25. Los textos están en §6.

### 4.1 Entrada, pestañas y vacíos

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-1 | Ninguna sesión cerrada | Abro "Progreso" | Sin pestañas: la tarjeta "Aún no hay series guardadas" y el botón "Ir a Hoy", que lleva a `/` |
| AC-2 | Sesiones cerradas | Abro "Progreso" | Pestaña "Ejercicio" elegida (`aria-selected`), con el ejercicio por defecto (AC-7) |
| AC-3 | Sesiones cerradas | Abro `/progreso?vista=dolor` | Pestaña "Dolor lumbar" elegida |
| AC-4 | Pestaña "Ejercicio" | Toco "Dolor lumbar" y luego "Ejercicio" | La URL pasa a `?vista=dolor` y luego vuelve a `/progreso`, sin añadir entradas al historial del navegador; el ejercicio elegido no cambia |
| AC-5 | Pestaña "Dolor lumbar" | Toco una sesión de la lista y luego "atrás" | Se abre `/historial/:workoutId` de esa sesión; al volver, la pestaña sigue en "Dolor lumbar" |
| AC-6 | `?vista=` con otro valor | Abro la URL | Pestaña "Ejercicio", sin error |

### 4.2 Selector de ejercicio

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-7 | La última sesión cerrada fue Full body A, con series hechas en Prensa de piernas (`isPrimary`, primer ítem) y Curl femoral | Abro "Progreso" | El selector dice "Prensa de piernas": el primer ítem `isPrimary` con series hechas de la sesión más reciente; si no tiene ninguno, su primer ítem con series hechas |
| AC-8 | Series hechas en el programa en curso de 5 ejercicios, 3 `isPrimary` | Abro la hoja | "Elige un ejercicio" con "Principales" (los 3) y "Otros" (los 2), en el orden del catálogo; un grupo sin ejercicios no se muestra |
| AC-9 | La hoja abierta | Elijo "Dominadas" | La hoja se cierra, el foco vuelve al selector y las cifras, la gráfica y la lista son de Dominadas |
| AC-10 | La hoja abierta | Toco "Cerrar" o pulso Escape | Se cierra sin cambiar de ejercicio y el foco vuelve al selector |
| AC-11 | Hice Press de banca con mancuernas en lugar de con barra (alternativa, RN-PLN-11) | Abro la hoja | Los dos aparecen por separado, cada uno con sus semanas |

### 4.3 Mejor serie, gráfica y lista (RN-PRG-25)

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-12 | Semana 6, Press de banca con barra: 50 kg × 8, 52.5 kg × 6 y 52.5 kg × 7 | Veo la lista | "Semana 6" con "52.5 kg × 7": más peso y, con el mismo peso, más reps |
| AC-13 | Semana 6 con dos sesiones de Press de banca: martes 52.5 kg × 6 y viernes 52.5 kg × 8 | Veo la lista | Una sola fila, "52.5 kg × 8", con la fecha del viernes 12 de febrero |
| AC-14 | Dominadas: semana 6 asistencia 10 kg × 8, semana 7 asistencia 5 kg × 6, semana 8 0 kg × 6, semana 10 lastre 2.5 kg × 5 | Veo la pestaña | La línea sube en cada semana; la lista dice "Asist. 10 kg × 8", "Asist. 5 kg × 6", "Peso corporal × 6" y "Lastre 2.5 kg × 5"; "Mejor marca": "Lastre 2.5 kg" |
| AC-15 | Plancha (`time`): semana 2 45 s y 50 s; Dead bug (`reps`): semana 2 10 y 12 | Veo cada ejercicio | "50 s" y "12 reps", sin "× reps" |
| AC-16 | Semana 3: 3 series de 50 kg × 8 y una extra de 52.5 kg × 6 | Veo la lista | "52.5 kg × 6": las series extra cuentan |
| AC-17 | Series hechas en las semanas 1, 5, 6, 7, 8, 9 y 15, y un deload manual activado el miércoles de la semana 7 (vigente hasta el martes de la 8) | Veo la gráfica y la lista | Punto hueco y "· ligera" en las semanas 1, 5, 7, 8, 9 y 15; punto lleno en la 6 |
| AC-18 | Series en las semanas 2 y 4, ninguna en la 3 | Veo la gráfica | La línea se corta entre la 2 y la 4 y no hay fila "Semana 3" |
| AC-19 | Sesiones de un programa anterior (`date` antes del `startDate` actual) y sesiones fuera del programa (`programWeek: null`) | Veo la pestaña | Ninguna entra en la hoja, la gráfica, la lista ni las cifras (decisión 1) |
| AC-20 | Un ejercicio con series solo en la semana 1 | Lo elijo | Las cifras y, en lugar de la gráfica, "Semana 1 · 30 kg × 8" y "La gráfica aparece desde tu segunda semana con este ejercicio."; la lista con su fila |
| AC-21 | Press de banca: semana 1 30 kg × 8 (ligera), semana 2 40 kg × 8, semana 10 50 kg × 8, la mejor | Veo las cifras | "Última semana" "50 kg", "Mejor marca" "50 kg", "Desde sem. 2" "+10 kg"; resumen "De 40 kg × 8 en la semana 2 a 50 kg × 8 en la semana 10. Mejor marca: semana 10." |
| AC-22 | Dominadas de asistencia 20 kg (semana 2) a asistencia 5 kg (semana 10) | Veo las cifras | "Desde sem. 2" "−15 kg asist." (§6.2) |
| AC-23 | Las únicas semanas con datos son ligeras (1 y 5) | Veo las cifras | "Desde sem. 1": sin semana normal, cuenta desde la primera con datos |
| AC-24 | Una sesión en curso con series hechas | Veo la pestaña | No entran: solo sesiones cerradas (RN-TRN-08) |

### 4.4 Dolor lumbar (RN-HLT-22)

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-25 | 15 sesiones cerradas | Abro "Dolor lumbar" | Gráfica y lista con las 12 últimas; la gráfica de la más antigua a la más reciente, la lista al revés; al final, "Ver todas en Historial", que lleva a `/historial` |
| AC-26 | Niveles 2, 5 y 3 | Veo la gráfica y la lista | El 5 en ámbar (`--warn`), el 2 y el 3 en `--text-muted`; la franja de 4 a 10 con la etiqueta "4 o más" |
| AC-27 | Las 12 últimas, una con 5 y la última con 2, promedio 1.5 | Veo el resumen | "Última sesión: 2 de 10. Una de las últimas 12 llegó a 4 o más. Promedio: 1.5." (con 0 y con varias, §6.3) |
| AC-28 | Una sola sesión cerrada | Abro "Dolor lumbar" | "Una sesión hasta ahora. La gráfica aparece desde la segunda." y la lista con esa sesión |
| AC-29 | Sesiones del programa anterior con dolor | Abro "Dolor lumbar" | Entran: la espalda no se reinicia con el programa (decisión 8) |
| AC-30 | Una fila de la lista | La leo | Nombre de la sesión, fecha ("Sáb 12 dic") y chip con el nivel; el nombre accesible incluye "dolor 2 de 10" |

### 4.5 Transversales

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-31 | El build de producción | Corro `npm run size` | uPlot y la página no están en el bundle inicial, que sigue bajo 200 kB gzip (ADR-0004, RNF-02) |
| AC-32 | Las dos pestañas, la hoja y los vacíos | Los reviso con axe y a 320 px | Sin violaciones; controles ≥ 44 px; contraste AA; los nombres largos se parten sin desbordar (RNF-05) |
| AC-33 | Las gráficas | Las reviso con lector de pantalla | El canvas no se anuncia (`aria-hidden`); el resumen y la lista dan los mismos datos |
| AC-34 | "Progreso" abierto en una pestaña | Cierro una sesión en otra | La pantalla se actualiza sola (`useLiveQuery`) |
| AC-35 | Sin conexión, con la app ya instalada | Abro "Progreso" por primera vez en la sesión | Carga, también el trozo de uPlot (precache del service worker, RNF-01) |
| AC-36 | Una lectura de la base falla | Abro "Progreso" | El *error boundary* de la ruta, como "Historial" (ADR-0010) |

## 5. Reglas de negocio aplicables

**Existentes, sin cambios:** RN-TRN-08 (solo `completed` y series `done`), RN-TRN-04 (asistencia negativa), RN-PLN-01, 04, 11 y 28 (semana del programa, factor de volumen, alternativas, bloque de una semana), RN-PRG-21 (definición de mejor serie, que esta spec reutiliza), RN-PRG-22 (`manualDeloadFrom`), RN-HLT-02 (bandas fijas: la franja de 4 o más es la de "molestia alta").

**Nuevas** (se mueven al contrato con el plan, antes del código; el plan confirma en qué módulo vive cada una):

| ID | Regla |
|---|---|
| RN-PRG-25 | **Mejor serie por semana del programa** (RF-31). Entrada: las series `done` de workouts `completed` del ejercicio, con `programWeek` no nulo y `date ≥ startDate` del programa actual. Por cada `programWeek` con series: la mejor serie según RN-PRG-21 (más peso y, con el mismo peso, más reps; en `reps` y `time`, más reps o segundos; un `null` cuenta como 0; las extra cuentan), la fecha del workout de esa serie (si empatan, la más reciente) y si la semana es **ligera**: el factor de volumen de esa semana en su bloque es < 1, el bloque es de deload, o algún día de la semana cae en el periodo del último `manualDeloadFrom` (RN-PRG-22). Salida ordenada por semana. Sin series, vacía. |
| RN-HLT-22 | **Dolor por sesión** (RF-33). Las últimas `n` entradas de dolor por `recordedAt` (12 en "Progreso"), de la más reciente a la más antigua, cada una con su `workoutId`, `date` y `level`. Sin filtro por programa (decisión 8). |

Las cifras, el resumen y los textos (§6) son de presentación y se prueban como criterios de aceptación de `app`, no como reglas.

## 6. UX

Fuente: [`design-progreso.md`](../../design-progreso.md), tablero "Progreso B". Esta sección fija lo que el tablero no dice.

### 6.1 Pantalla

- **Encabezado:** "Progreso" y la semana del programa con el texto de "Hoy" ("Semana 10 de 15"); fuera del programa, sin subtítulo (decisión 12).
- **Pestañas:** `role="tablist"` con dos `role="tab"`; flechas izquierda y derecha mueven entre ellas. La elegida va en la URL: sin parámetro, "Ejercicio"; `?vista=dolor`, "Dolor lumbar". Cambiar de pestaña usa `replace` (AC-4).
- **Cargando:** solo el encabezado, como "Historial"; no se muestra el vacío mientras carga.

### 6.2 Pestaña "Ejercicio"

- **Selector:** botón de 56 px, "Ejercicio" y el nombre; abre la hoja (`role="dialog"`, `aria-modal`, foco dentro, Escape cierra) con "Elige un ejercicio", "Cerrar", "Solo los ejercicios con series guardadas." y los grupos "Principales" y "Otros". El elegido lleva `aria-pressed`.
- **Ejercicio por defecto** (AC-7): de la sesión cerrada más reciente, el primer ítem `isPrimary` con series hechas, por `order`; si no hay, el primer ítem con series hechas. No se guarda: al volver a la pantalla, otra vez el de por defecto.
- **Formato de una serie:**

| Caso | Texto |
|---|---|
| `weight`, peso ≥ 0 en un ejercicio que no es `bodyweight` | "52.5 kg × 7" |
| Asistencia (peso < 0) | "Asist. 5 kg × 6" |
| 0 kg en un ejercicio `bodyweight` (Dominadas, Fondos, Puente de glúteo) | "Peso corporal × 6" |
| Lastre (peso > 0 en un ejercicio `bodyweight`) | "Lastre 2.5 kg × 5" |
| `reps` | "12 reps" |
| `time` | "50 s" |

  "Última semana" y "Mejor marca" usan el mismo texto sin "× reps". Los decimales, como en la sesión ("52.5").
- **"Desde sem. N":** la diferencia de la carga con signo (o de reps o segundos) entre la primera semana **no ligera** con datos (N) y la última semana; si todas son ligeras, desde la primera (AC-23). Texto: "+10 kg", "−2.5 kg", "+3 reps", "+10 s"; "Sin cambio" si es 0. Con asistencia en los dos extremos: "−15 kg asist." si la asistencia bajó y "+5 kg asist." si subió. Si N es la última semana, la tarjeta dice "—".
- **Gráfica:** el texto de encima según §2 del diseño ("Peso de la mejor serie por semana", "Mejor serie por semana (arriba = menos asistencia)", "Segundos…", "Repeticiones…"). Valor del eje: la carga con signo, o reps o segundos. Etiquetas del eje con el formato de la tabla; en un ejercicio `bodyweight` con asistencia, la de arriba es "Peso corporal" si ningún dato pasa de 0.
- **Resumen:** "De {primera} en la semana {N} a {última} en la semana {M}. Mejor marca: semana {K}." N es la de "Desde sem. N"; si es la última semana (las anteriores son ligeras), el resumen empieza en la primera semana con datos (aclaración del punto de control D). Con un solo dato no hay resumen (AC-20). Si la mejor marca se repite, la semana más reciente.
- **Lista "Por semana":** de la más reciente a la más antigua; "Semana N", la fecha corta de la sesión de la mejor serie ("Vie 12 feb") y "· ligera"; la última semana en `--accent`. No es interactiva.

### 6.3 Pestaña "Dolor lumbar"

- **Gráfica:** "Dolor lumbar al cerrar cada sesión (0-10)" y "N sesiones"; eje de 0 a 10; franja de 4 a 10 en `--warn-tint` con borde punteado en 4 y "4 o más"; puntos ≥ 4 en `--warn`, los demás en `--text-muted`; abajo, la fecha corta de la primera y la última.
- **Resumen:** "Última sesión: {n} de 10." y luego, según cuántas de las mostradas llegaron a 4 o más: "Ninguna de las últimas {M} llegó a 4 o más.", "Una de las últimas {M} llegó a 4 o más." o "{K} de las últimas {M} llegaron a 4 o más."; al final "Promedio: {x}." con un decimal ("1.5", "2.0").
- **Lista "Por sesión":** filas de 52 px que son enlaces a `/historial/:workoutId`, con el nombre de la sesión, la fecha corta y el chip del nivel (ámbar desde 4, con texto oscuro). Nombre accesible: el texto visible con separadores ocultos a la vista, "Upper, Sáb 12 dic, dolor 2 de 10", para que contenga lo que se ve (WCAG 2.5.3, AC-32; corregido en el punto de control E: el ejemplo anterior, con la fecha larga, no lo contenía y axe lo marcó). Al final, "Ver todas en Historial".
- **Sin entradas de dolor** con sesiones cerradas (solo posible con un respaldo raro): "Aún no hay sesiones cerradas. El nivel que eliges al cerrar cada sesión aparecerá aquí."

### 6.4 Vacíos

- **Sin sesiones cerradas** (AC-1): sin pestañas. Título "Aún no hay series guardadas", texto "Cuando cierres tu primera sesión, aquí verás la mejor serie de cada ejercicio por semana y tu dolor lumbar por sesión." y el enlace "Ir a Hoy" con forma de botón principal.
- **Un solo dato** (AC-20, AC-28): en lugar de la gráfica, una caja de la misma altura con borde punteado y el texto del criterio.
- **Sesiones cerradas pero ninguna del programa en curso** (por ejemplo, justo después de reiniciar el programa): la pestaña "Ejercicio" dice "Aún no hay series en este programa. Las de programas anteriores siguen en Historial."; "Dolor lumbar" funciona normal (decisión 8).

### 6.5 Accesibilidad

- El canvas de uPlot lleva `aria-hidden`; el resumen y la lista dan los datos (ADR-0004, AC-33). Los puntos huecos no dependen del color (WCAG 1.4.1), y la lista dice "· ligera".
- Controles ≥ 44 px; contraste AA (`--text-muted` sobre `--surface`, unos 7:1); funciona a 320 px.

## 7. Casos límite

- **Programa en curso** (decisión 1): `date ≥ startDate` actual y `programWeek` no nulo. Tras `jumpToWeek` (RF-03), `startDate` se mueve hacia atrás y las semanas ya entrenadas conservan su `programWeek` (RN-PLN-28), así que siguen dentro. Un workout guardado con `programWeek` mayor que `totalWeeks` no existe (fuera del programa es `null`, RN-PLN-01).
- **Dos sesiones en la misma semana** (AC-13): una fila; la fecha es la del workout de la mejor serie, y si empatan, la más reciente.
- **Semana ligera:** se decide con el bloque de esa `programWeek` (RN-PLN-28) y no con la fecha, salvo el deload manual, que es por fecha: una semana del programa es ligera si alguno de sus 7 días (`startDate + 7 × (semana − 1)` en adelante) cae en `manualDeloadFrom` … `+ 6`. Como solo se guarda el último deload manual (RN-PRG-22), uno anterior ya no marca su semana: se acepta (P-7). Un deload cancelado tampoco marca nada, como en RN-PRG-21.
- **Asistencia y lastre en la misma gráfica** (AC-14): la carga con signo es continua; el 0 es "Peso corporal" (decisión 11). Un ejercicio que no admite asistencia nunca tiene peso negativo (RN-TRN-04).
- **Peso `null` en una serie hecha de `weight`:** cuenta como 0, como en RN-PRG-21; la app no lo produce (RN-TRN-04).
- **Ejercicio borrado del catálogo** o que `plan` no devuelve (un respaldo raro): no aparece en la hoja; sus series se ignoran sin error.
- **Ejercicio de la URL o del estado** que deja de tener series (otra pestaña restaura un respaldo): vuelve al de por defecto.
- **Workout de la lista de dolor** que ya no existe: la fila se muestra igual y el detalle dice lo que ya dice "Historial" para un workout inexistente.
- **Muchas semanas:** como mucho 15 por programa; la gráfica no hace scroll.

## 8. Decisiones

Cerradas con el dueño del producto el 14-dic-2026: 1 a 6 en el diseño (`design-progreso.md` §8), 7 al elegir el tablero y 8 a 10 al revisar esta spec.

1. **Solo el programa en curso** en la pestaña "Ejercicio"; al reiniciarlo, la gráfica empieza de nuevo.
2. **Semanas sin datos:** la línea se corta y no hay fila.
3. **Últimas 12 sesiones de dolor** en la gráfica y la lista, con "Ver todas en Historial".
4. **"Desde sem. N"** desde la primera semana normal con datos.
5. **Pestaña en la URL** (`?vista=dolor`).
6. **Mejor serie** de RN-PRG-21, con la carga con signo en los asistidos.
7. **Diseño B** (línea y pestañas) sobre A (barras, todo en una pantalla). Los puntos no se tocan: la lista es el detalle y la alternativa accesible.
8. **El dolor no se filtra por programa:** la espalda no se reinicia con el plan, y la lista de 12 ya limita la cantidad. Es lo que más se parece a "Historial".
9. **La fecha de cada semana** en la lista es la de la sesión de la mejor serie, no el lunes de la semana: tras "saltar a la semana N" (RF-03) el lunes calculado ya no coincide con lo entrenado.
10. **El ejercicio elegido no se recuerda** al salir de la pantalla (P-7); la pestaña sí, por la vuelta desde el detalle.

11. **"Peso corporal" para 0 kg** en cualquier ejercicio `bodyweight`, también en el eje, en lugar de "Sin asistencia": Puente de glúteo también es `bodyweight` (RN-TRN-04) y "Sin asistencia × 12" no tiene sentido ahí (plan §6.1, aprobado el 14-dic-2026).

12. **Subtítulo "Semana 10 de 15"**, el mismo de "Hoy", sin el bloque: "Hoy" nunca mostró "Bloque 3 · …" y `Block.name` ya lleva su propio texto (plan §6.4, aprobado el 14-dic-2026).

## 9. Preguntas abiertas

Ninguna `[POR DEFINIR]`. Quedan para el plan técnico, porque son de diseño y no cambian qué hace la app:

- En qué módulo vive RN-PRG-25: `progression` ya define la mejor serie (RN-PRG-21) y conoce `manualDeloadFrom`; `training` es dueño de las series. Y cómo se leen los bloques y `startDate` (API de `plan`).
- La API de RN-HLT-22 en `health` (el `series` que `PainSummary` dejó pendiente, o una consulta aparte) y cómo `app` junta cada entrada con el nombre del workout.
- La API de `shared/ui/Chart` (series, puntos huecos, franja, ejes con formato propio) y cómo lee los colores de las variables CSS.
- Cómo entra el trozo de uPlot en el precache del service worker (AC-35) y la medición del presupuesto (AC-31).
- Si la hoja reutiliza `shared/ui/Dialog`.

## 10. Checklist de la constitución

- [x] **P-1:** la pantalla solo muestra datos; no sugiere ejercicios ni cargas. El dolor de 4 o más se marca en ámbar, con las bandas fijas del Cierre (RN-HLT-02), sin mensajes de diagnóstico.
- [x] **P-2:** solo lectura; sin tablas, esquema, respaldo ni CSV nuevos.
- [x] **P-3:** diseño elegido antes de la spec; sin `[POR DEFINIR]`; las reglas nuevas (§5) pasan al contrato con el plan, antes del código.
- [x] **P-4:** la página vive en `app/pages` y usa las API públicas de `plan`, `training`, `progression` y `health`; ningún módulo importa `uplot`, solo `shared/ui/Chart` (ADR-0004).
- [x] **P-5:** RN-PRG-25 y RN-HLT-22 con su prueba en rojo antes del código, sin excepciones; los criterios de `app`, pruebas primero salvo las excepciones que declare `tasks.md`.
- [x] **P-6:** uPlot fuera del bundle inicial (AC-31); "Progreso" no está en el flujo de registrar una serie.
- [x] **P-7:** dos pestañas, sin tocar puntos, sin recordar el ejercicio, sin historial de deloads; el peso corporal espera a la 013.
- [x] **P-8:** textos en español; nada entra por importación.
