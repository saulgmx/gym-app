# Spec: Deload

**ID:** 011 · **Estado:** Aprobada (14-dic-2026) · **Fecha:** 14-dic-2026
**Requerimientos cubiertos:** RF-36, RF-05 · **Fase:** 4 (spec §13), tercera de seis specs (009 a 014)
**Fuente de diseño:** sin tablero propio; reutiliza piezas de [`docs/design-hoy.md`](../../design-hoy.md), tablero "Hoy D": la caja del aviso de dolor (con tono neutro), los botones secundarios de "Otra sesión de esta semana", el chip "Descarga" y `ConfirmDialog` de `shared/ui` (decisión 5, §6)
**ADRs aplicados:** 0001, 0002, 0003, 0005, 0006, 0008, 0009, 0010, 0012, 0013, 0015; 0014 (propuesto) en `tasks.md`: el dominio de `progression` no se delega

## 1. Problema y objetivo

El plan solo tiene una semana de descarga, la 15, y la app ya la aplica: 50% de series y RIR 4 (RN-PLN-04, 06). Pero la fatiga no sigue el calendario. Si los ejercicios principales llevan 3 semanas sin mejorar, o la espalda duele por encima del umbral 2 sesiones seguidas, hoy nadie lo nota hasta la semana 15. El usuario tampoco puede descargar cuando lo decide él (plan.md: "adelanta el deload"). Además, en la semana 15 la sugerencia de carga sigue proponiendo subir, porque `progression` recibe siempre `deload: false` (spec 010, decisión 1).

Esta spec detecta cuándo conviene descargar (spec §6.3, RN-PRG-20 y 21) y lo avisa en "Hoy". Permite activar un deload de 7 días o cancelarlo, y hace que, mientras dura, las series y la sugerencia de carga sean las de un deload: mitad de series, mismo peso, RIR 4 (RF-05, RF-36, RN-PRG-02).

## 2. Alcance

La fase 4 (v1.0) se reparte en 009 (temporizador, hecha), 010 (progresión, hecha), 011 (deload), 012 (gráficas de progreso), 013 (peso corporal) y 014 (ajustes). Esta spec depende de la 010, y la 014 amplía la tabla que esta crea (decisión 3).

- **Incluye:**
  - **Dominio de `progression`** (pruebas primero, sin excepciones, P-5): el estado de deload según RN-PRG-20 y el progreso semanal de los ejercicios `isPrimary` según RN-PRG-21. La condición de dolor reutiliza la alerta persistente `over_threshold_2x` de `health` (RN-HLT-04), sin regla nueva.
  - **Recomendado y activo** (decisión 1): el estancamiento y el dolor **recomiendan** el deload. La semana de deload del plan y el deload manual lo **activan**.
  - **`getDeloadStatus` y su hook:** el estado que leen "Hoy" y las sugerencias.
  - **Deload manual** (decisión 2): activarlo por 7 días desde hoy y cancelarlo antes, guardado en la tabla `progressionSettings` (decisión 3): base v4 con su migración, y el `dataPort` de `progression` en el respaldo JSON, con su versión (P-2, ADR-0013).
  - **Sugerencias en deload:** con el deload activo, `getSuggestions` pasa `deload: true` a `suggest` (RN-PRG-02): mismo peso, RIR 4. El prellenado y "Hoy subes" se corrigen solos, porque leen la sugerencia.
  - **50% de series en el deload manual** (decisión 4): con el deload manual activo, la tarjeta de "Hoy" y la sesión que se empieza llevan las mismas series y el mismo RIR que la semana de deload del plan (RN-PLN-04, 06). La semana 15 no cambia.
  - **Aviso en "Hoy":** con el deload recomendado, dice por qué y ofrece activarlo; con el deload manual activo, dice hasta cuándo y ofrece cancelarlo.
- **No incluye:**
  - **Cambios a la semana de deload del plan** ni al cálculo de `plan`: ya cumple RF-05 para la semana 15.
  - **Incrementos, paso de asistencia y umbral de dolor configurables** (RF-50, 51): spec 014. Hasta entonces siguen como constantes del dominio.
  - **Volumen semanal** (RN-PRG-30, RF-35): v1.1.
  - **Historial de deloads**: la app no registra los deloads pasados ni los muestra en "Historial" o "Progreso".
  - **"Para la próxima sesión"** (RF-24): sigue en [`ideas/`](../../ideas/para-la-proxima-sesion.md).
  - **Notificaciones** fuera de la app: el aviso solo aparece en "Hoy".

## 3. Historias de usuario

- Como usuario que entrena por bloques, quiero que la app me avise cuando llevo semanas sin progresar en los ejercicios principales, para descargar antes de estancarme más o lesionarme.
- Como usuario con espondilolistesis, quiero que la app me proponga descargar si la espalda me dolió por encima del umbral 2 sesiones seguidas, para bajar la carga a tiempo.
- Como usuario que se siente agotado o duerme mal, quiero activar yo mismo una semana de descarga, sin esperar a la semana 15.
- Como usuario que activó un deload por error o se recuperó antes, quiero cancelarlo.
- Como usuario en una semana de descarga, quiero que las series ya vengan a la mitad y que la sugerencia me diga que mantenga el peso con RIR 4, no que suba.

## 4. Criterios de aceptación

**Datos de ejemplo:** seed real con `startDate` el lunes 4-ene-2027, así que la semana N del programa empieza el lunes de la semana ISO N de 2027. Umbral de dolor 3 (constante hasta la spec 014). Ejercicios `isPrimary` del seed: Prensa de piernas, Hack squat, Press de banca con barra y con mancuernas, Press inclinado con mancuernas y en máquina, Dominadas, Jalón al pecho y Remo con apoyo de pecho (contrato, decisión 2). "Mejor serie" de un ejercicio en una semana: la de más peso y, con el mismo peso, la de más reps (RN-PRG-21, §7). Las semanas van de lunes a domingo. Los textos de los avisos están en §6.

### 4.1 Semana de deload del plan (RF-05, RN-PRG-02)

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-1 | Semana 15. La sesión anterior: Press de banca 3 × 10 con 60 kg, RIR 1 | Empiezo la sesión de hoy | Press de banca lleva la mitad de las series, como hoy (RN-PLN-04); empiezan con 60 kg y el banner dice "Semana de descarga: mantén 60 kg, haz la mitad de las series con RIR 4." |
| AC-2 | Semana 15. Nunca hice Press de banca | Empiezo la sesión de hoy | Sus series empiezan sin peso y el banner dice "Semana de descarga: haz la mitad de las series con RIR 4." (RN-PRG-02 va antes que RN-PRG-03) |
| AC-3 | Como AC-1, pero la última sesión se cerró con una señal de alarma | Empiezo la sesión de hoy | Bloqueado, como en la 010 (spec 010 AC-8): RN-PRG-01 va antes que RN-PRG-02 (P-1) |
| AC-4 | Semana 15 | Abro "Hoy" | No aparece "Hoy subes", ni el aviso de deload recomendado, ni la opción de activar el deload manual: ya está activo. El chip "Descarga" sigue como hoy |

### 4.2 Recomendación por estancamiento (RN-PRG-20, 21)

En estos criterios, "S1" a "S4" son las 4 semanas **completas** anteriores a la de hoy, de la más antigua a la más reciente, y hoy es un día de la semana S5.

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-5 | La mejor serie de Prensa de piernas es 100 kg × 10 y la de Press de banca 60 kg × 8 en S1, S2, S3 y S4 | Abro "Hoy" | Aviso de deload recomendado por estancamiento, con la opción de activarlo |
| AC-6 | Como AC-5, pero en S3 Press de banca llega a 60 kg × 9 | Abro "Hoy" | Sin aviso: hubo progreso en una de las 3 semanas |
| AC-7 | Como AC-5, pero en S4 Press de banca es 62.5 kg × 6 | Abro "Hoy" | Sin aviso: más peso es progreso aunque baje las reps (RN-PRG-21) |
| AC-8 | Como AC-5, pero en S4 Dominadas pasa de 10 kg de asistencia × 8 (S3) a 5 kg de asistencia × 6 | Abro "Hoy" | Sin aviso: menos asistencia es más peso (−5 > −10), así que es progreso |
| AC-9 | Los únicos `isPrimary` que hago son Dominadas en S1 y S3 y Jalón al pecho en S2 y S4 | Abro "Hoy" | Sin aviso: ningún ejercicio se hizo en dos semanas seguidas, así que no hay comparación (RN-PRG-21) |
| AC-10 | S2, S3 y S4 sin progreso respecto de la semana anterior, y hoy (S5) tampoco llevo progreso | Abro "Hoy" el lunes de S5 | El aviso aparece solo por S2, S3 y S4; la semana en curso no cuenta, ni para recomendar ni para dejar de hacerlo |
| AC-11 | Como AC-5, pero no entrené en S3 | Abro "Hoy" | Sin aviso: una semana sin comparación corta la racha |
| AC-12 | Como AC-5, pero S3 fue de deload (del plan o manual) | Abro "Hoy" | Sin aviso: una semana de deload no cuenta como estancada y corta la racha |

### 4.3 Recomendación por dolor (RN-PRG-20)

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-13 | Las 2 últimas sesiones se cerraron con dolor 5 y 4 | Abro "Hoy" | Aviso de deload recomendado por dolor, con la opción de activarlo (RN-HLT-04, `over_threshold_2x`) |
| AC-14 | Las 2 últimas sesiones se cerraron con dolor 5 y 2 | Abro "Hoy" | Sin recomendación de deload por dolor (el aviso de dolor de `health` sigue sus reglas, RN-HLT-12) |
| AC-15 | Se cumplen a la vez el estancamiento (AC-5) y el dolor (AC-13) | Abro "Hoy" | Un solo aviso, que nombra las dos causas |

### 4.4 Deload manual (RF-36, decisiones 1 y 2)

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-16 | Lunes 1-feb-2027 (semana 5), sin deload | Activo el deload desde "Hoy" | La tarjeta muestra la mitad de las series y RIR 4, con el chip "Descarga"; el aviso dice que dura hasta el domingo 7 de febrero |
| AC-17 | AC-16 | Empiezo la sesión de hoy | La sesión lleva las series de la tarjeta y las sugerencias son de deload, como AC-1 |
| AC-18 | AC-16 | Cierro la app y la vuelvo a abrir | El deload sigue activo |
| AC-19 | Deload activado el lunes 1-feb-2027 | Abro "Hoy" el domingo 7 y el lunes 8 | El 7 sigue activo; el 8 ya no: series, RIR y sugerencias vuelven a las del plan |
| AC-20 | AC-16 | Cancelo el deload desde "Hoy" | Series, RIR y sugerencias vuelven a las del plan ese mismo día |
| AC-21 | Hay un deload recomendado (AC-5) | Activo el deload desde el aviso | El aviso de recomendación se reemplaza por el de deload activo; al terminar los 7 días, la recomendación ya no cuenta la semana del deload (AC-12) |
| AC-22 | Una sesión en curso, empezada sin deload | Activo el deload | Las series de la sesión en curso no cambian; la siguiente sesión ya sale con el deload |

### 4.5 Base y respaldo (P-2)

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-23 | La versión anterior de la app con datos (base v3) | Abro la versión nueva | La base pasa a v4 sin perder nada y no hay deload manual activo |
| AC-24 | Deload manual activo | Exporto el respaldo y lo restauro en otro dispositivo | El deload sigue activo con la misma fecha de inicio; el respaldo lleva `progression` con su versión (ADR-0013) |
| AC-25 | Un respaldo exportado con la versión anterior, sin `progression` | Lo restauro | Se restaura sin error y sin deload manual |
| AC-26 | Deload manual activo | Restauro un respaldo sin deload manual | El deload deja de estar activo: el respaldo reemplaza todo, también `progression` |
| AC-27 | Cualquier dato | Exporto las series a CSV | El CSV no cambia, ni su versión |

### 4.6 Transversales

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-28 | Un ejercicio `lumbarRisk: 'high'` en un catálogo de prueba, con deload activo | Se calcula su sugerencia | `blocked`, nunca un peso (RN-PRG-00, P-1). Solo prueba de dominio |
| AC-29 | `progression` falla al calcular el estado de deload | Abro "Hoy" o empiezo la sesión | Todo funciona como sin deload manual ni recomendación; la semana 15 sigue a la mitad porque la aplica `plan` |
| AC-30 | El aviso de deload, en cualquiera de sus estados | Lo reviso con axe y en el iPhone | Sin violaciones; botones ≥ 44 px; contraste AA (RNF-05) |
| AC-31 | Sin conexión | Activo, uso y cancelo el deload | Todo funciona (RNF-01) |

## 5. Reglas de negocio aplicables

**Existentes, sin cambios:** RN-PRG-00 y 01 (van antes que el deload, P-1), RN-PRG-03 a 17 ([contrato](../../modules/progression.md)); RN-PLN-01, 04 y 06 (semana de deload del plan, [`plan.md`](../../modules/plan.md)); RN-HLT-04 y 14 (dolor sobre el umbral en las 2 últimas entradas, [`health.md`](../../modules/health.md)); RN-TRN-02 y 16 ([`training.md`](../../modules/training.md)).

**Cambian** (se mueven al contrato con el plan, antes del código):

| ID | Hoy | Con esta spec |
|---|---|---|
| RN-PRG-02 | "Deload activo (ver RN-PRG-20)" | Deload **activo** según RN-PRG-20 → `deload`: mismo peso de la última sesión, 50% de series, RIR 4. La API pasa `deload: true` a `suggest` mientras esté activo. |
| RN-PRG-20 | Recomendado si: semana del plan, o 3 semanas sin progreso, o dolor 2 sesiones, o manual | Dos estados (decisión 1). **Activo** si la semana de hoy es de deload en el plan (`ProgramPosition.isDeloadWeek`) **o** hay un deload manual vigente (RN-PRG-22). **Recomendado** si no está activo **y** hay estancamiento (RN-PRG-21) **o** el dolor superó el umbral en las 2 últimas entradas (RN-HLT-04). El estado lleva todas las causas que se cumplen. |
| RN-PRG-21 | "Progreso" en una semana, y que un ejercicio no hecho en las dos semanas no cuenta | **Progreso de un ejercicio** `isPrimary` en la semana W: se hizo en W y en W−1 y su mejor serie de W supera a la de W−1 en peso o, con el mismo peso, en reps. **Semana W:** "con progreso" si algún `isPrimary` progresó; "sin progreso" si al menos uno se hizo en W y W−1 y ninguno progresó; "sin comparación" si ninguno se hizo en las dos, o si W o W−1 fue de deload. **Estancamiento:** las 3 últimas semanas completas (sin contar la de hoy) son "sin progreso". Detalle en §7. |

**Nuevas** (al contrato con el plan):

| ID | Regla |
|---|---|
| RN-PRG-22 | **Deload manual** (decisión 2): activarlo guarda `manualDeloadFrom` = hoy y está vigente de hoy a hoy + 6 días, ambos incluidos. Cancelarlo borra `manualDeloadFrom`. Solo se ofrece activarlo sin deload activo, y cancelarlo con un deload manual vigente. Al vencer, `manualDeloadFrom` se conserva (RN-PRG-21 lo usa para saber qué semanas fueron de deload). |
| RN-PRG-23 | **Series y RIR del deload manual** (decisión 4): con un deload manual vigente, la tarjeta de "Hoy" y la sesión que se empieza llevan las series y el RIR de la semana de deload del plan: `volumeFactor` 0.5 **en lugar** del factor de la semana (RN-PLN-04) y RIR `[4, 4]` (RN-PLN-06). Una sesión ya empezada no cambia (AC-22). |
| RN-PRG-24 | **Respaldo** (decisión 3, P-2): `progression` registra su `DataPort` con `progressionSettings` y su versión (ADR-0013). Un respaldo sin `progression`, de una versión anterior, se restaura como sin deload manual (AC-25); el contrato de `data` (RN-DAT-02, módulos exactos) cambia con el plan para aceptarlo. |

## 6. UX

Sin tablero nuevo (decisión 5): reutiliza piezas de "Hoy" ([`design-hoy.md`](../../design-hoy.md), tablero "Hoy D"), que se actualiza en este PR con lo de esta sección.

### 6.1 Aviso de deload (Hoy)

- **Dónde:** arriba de la tarjeta "Tu sesión de hoy", como el aviso de dolor. Si están los dos, el de dolor va primero y el de deload debajo: el de dolor es la señal de seguridad (P-1).
- **Forma:** la caja del aviso de dolor (borde, radio, relleno e icono a la izquierda), con tono **neutro** (`--border`, sin ámbar): una recomendación de descarga no es una alarma. Debajo del texto, un botón secundario de 48 px con borde neutro, como los de "Otra sesión de esta semana". La caja pasa de `health` a `shared/ui` (`Note`, con tono `warn` o `neutral`; plan §6.5), para no importar `SafetyNote` de `health` (P-4); el tono neutro lleva un icono de información, no el triángulo de alerta.
- **Cuándo y qué dice:**

| Estado | Texto | Botón |
|---|---|---|
| Recomendado por estancamiento | "Llevas 3 semanas sin progresar en los ejercicios principales. Una semana de descarga te ayuda a recuperarte." | "Empezar descarga" |
| Recomendado por dolor | "Tu espalda pasó tu umbral en las 2 últimas sesiones. Una semana de descarga baja la carga mientras mejora." | "Empezar descarga" |
| Recomendado por las dos | "Llevas 3 semanas sin progresar y tu espalda pasó tu umbral en las 2 últimas sesiones. Una semana de descarga te ayuda a recuperarte." | "Empezar descarga" |
| Deload manual vigente | "Descarga hasta el domingo 7 de febrero: la mitad de las series, el mismo peso y RIR 4." (la fecha es `manualDeloadFrom` + 6, con el formato largo de "El plan empieza el lunes 16 de noviembre.") | "Terminar descarga" |
| `manualDeloadFrom` en el futuro (§7) | "Descarga programada del lunes 8 al domingo 14 de febrero." (si cruza de mes, el mes en las dos partes: "del viernes 29 de enero al jueves 4 de febrero.") | "Terminar descarga" |
| Semana de deload del plan | Sin aviso: solo el chip "Descarga" (AC-4). Si además hay un deload manual vigente o programado, el aviso de ese deload manual, para poder terminarlo | — |

- **Sin botón de descartar** la recomendación: sigue mientras se cumpla la condición, como el aviso de dolor (RN-HLT-08). Activar el deload la quita (AC-21).

### 6.2 "Hacer una semana de descarga" (Hoy)

- **Dónde:** al final de la pantalla, después de "Otra sesión de esta semana": un botón secundario de 48 px con borde neutro, de ancho completo, con el texto "Hacer una semana de descarga". No compite con "Empezar sesión".
- **Cuándo:** solo sin deload activo y sin recomendación; con recomendación, el botón del aviso hace lo mismo y este no se repite. Aparece en días de pesas, de cardio y de descanso (§7), también fuera del programa.

### 6.3 Diálogos (`ConfirmDialog`)

Activar y terminar cambian 7 días de volumen, así que piden confirmación para que un toque accidental no lo haga:

| Acción | Título | Texto | Botones |
|---|---|---|---|
| Activar (desde el aviso o desde §6.2) | "¿Empezar una semana de descarga?" | "Hasta el domingo 7 de febrero, cada sesión tendrá la mitad de las series, con el mismo peso y RIR 4. Puedes terminarla antes." | "Empezar descarga" / "Cancelar" |
| Terminar | "¿Terminar la descarga?" | "Las sesiones vuelven a las series y al RIR del plan desde hoy." | "Terminar descarga" / "Seguir con la descarga" |

La acción se llama "Terminar descarga", no "Cancelar", para no confundirla con el botón "Cancelar" del diálogo. Al confirmar, el diálogo se cierra y "Hoy" se actualiza sola (`useLiveQuery`); el foco vuelve a un elemento que exista, como en los demás diálogos.

### 6.4 Tarjeta y sesión

- **Chip "Descarga"** también con el deload manual vigente, y el chip de RIR dice "RIR 4". Si coinciden la semana 15 y el deload manual, un solo chip.
- **Resumen** "N ejercicios · ~M min" y "Ver los N ejercicios" con las series del deload (RN-PRG-23).
- **"Hoy subes"** desaparece solo: con deload activo no hay sugerencias de subida.
- **Banner de la sesión:** los textos de deload de la spec 010 §6.2 y del contrato (§6.1, "Textos sin fila"), con tono neutro (`--border`). No hay textos nuevos.

### 6.5 Estados

- **Cargando:** "Hoy" espera al estado de deload, como ya espera a sus demás consultas (plan §6.5): el aviso va arriba de la tarjeta, y si apareciera después movería "Empezar sesión" bajo el dedo (P-6). Un error no bloquea: da `null` (abajo).
- **Error** (AC-29): sin aviso ni botón de §6.2, sin mensaje de error; se registra con `console.error`.
- **Sesión en curso (D2):** no se muestra nada del deload, como el aviso de dolor. AC-22 cubre el caso de otra pestaña o de una semana 15 que empieza a media sesión.
- **Sin conexión:** todo funciona (AC-31).

### 6.6 Accesibilidad

- El aviso es `role="note"`, como el de dolor, sin `aria-live`: está ahí al cargar "Hoy", no aparece después de una acción. Al activar o terminar, el cambio lo anuncia el foco al volver del diálogo, no el aviso.
- Botones ≥ 44 px (48 px), con su texto como nombre accesible; contraste AA del texto y del borde del botón sobre el fondo de la caja (RNF-05, AC-30).
- El tono neutro no lleva significado: el texto dice siempre el estado (WCAG 1.4.1).

## 7. Casos límite

**Estancamiento (RN-PRG-21):**

- **Semana:** semana ISO, de lunes a domingo, de `Workout.date` (el día en que empezó la sesión, RN-TRN-09). La de hoy no cuenta (AC-10), así que hacen falta 4 semanas completas con datos (S1 a S4) para recomendar.
- **Qué entra:** workouts `completed` y series hechas, también las extra: la mejor serie es lo mejor que se hizo, a diferencia de `suggest`, que ignora las extras. Un `reps` o `weightKg` `null` en una serie hecha cuenta como 0, como en la 010 (§6.1 del contrato).
- **Mejor serie:** la de más peso y, con el mismo peso, la de más reps. En asistencia, más peso es menos ayuda (−5 > −10, AC-8). Si un `isPrimary` tuviera métrica `reps` o `time` (el seed no tiene ninguno), solo cuentan las reps o los segundos.
- **Cada ejercicio cuenta por separado:** Press de banca con barra y con mancuernas son dos ejercicios; alternarlos no compara uno con otro (AC-9).
- **Semana de deload:** una semana ISO es de deload si alguno de sus días cae en una semana de deload del plan (RN-PLN-01: la semana del programa no coincide con la ISO si `startDate` no es lunes) o en el periodo de un deload manual (RN-PRG-22). Basta con el último `manualDeloadFrom`: un deload más antiguo queda antes del último, y el último ya corta la racha.
- **Deload cancelado:** cancelar borra `manualDeloadFrom` (RN-PRG-22), así que los días que alcanzó a durar no cuentan como deload. Es lo simple (P-7); si en la semana hubo progreso, igual corta la racha.
- **Sin historial suficiente,** con el programa sin empezar o terminado: se evalúa igual, por semanas ISO, sin mirar la posición del programa salvo para saber qué semanas fueron de deload.

**Dolor (RN-PRG-20):**

- **Fuente:** las 2 últimas entradas de dolor por `recordedAt` superan el umbral (RN-HLT-04, 14). `PainSummary.persistentAlert` da una sola razón, y `red_flag` le gana a `over_threshold_2x` (RN-HLT-08). Con una bandera roja en la última entrada, la razón visible es `red_flag` aunque las dos últimas superen el umbral, pero la recomendación de deload tiene que salir igual. Cómo lo lee `progression` (otro campo de `PainSummary` o el dominio de `health`) se decide en el plan.
- **Con bandera roja o dolor en alerta** las sugerencias siguen bloqueadas (RN-PRG-01 va antes que RN-PRG-02); el deload no las desbloquea.

**Deload manual (RN-PRG-22, 23):**

- **"Hoy"** es la fecha local del `Clock` (ADR-0009). Vigente si `manualDeloadFrom ≤ hoy ≤ manualDeloadFrom + 6`.
- **`manualDeloadFrom` en el futuro** (un respaldo de un dispositivo con otra fecha): no está vigente hasta que llegue ese día. Se ofrece cancelarlo igual, para no dejar al usuario sin salida.
- **Se activa durante la semana de deload del plan:** no se ofrece (AC-4). Si se activó antes y se solapa con la semana 15, las dos dan el mismo resultado; la tarjeta no repite el chip.
- **Factor de volumen:** 0.5 reemplaza al de la semana, no se multiplica. En la primera semana de un bloque, que lleva el 70%, el deload deja el 50%, no el 35%. Mínimo una serie, como RN-PLN-04.
- **Sesión en curso** (AC-22): sus series no cambian. El banner de la sugerencia sí pasa a deload, porque se lee en vivo: dice "mantén X, haz la mitad de las series con RIR 4", y el usuario puede quitar series no hechas (RN-TRN-10).
- **Día sin pesas** (cardio o descanso): el deload se puede activar igual y el aviso se muestra; solo cambia las sesiones de pesas.

**Fallo** (AC-29): si el estado de deload no se puede calcular, "Hoy", el prellenado y la sesión siguen como sin deload manual ni recomendación, y el error se registra con `console.error`, como RN-TRN-16 y los hooks de la 010. La semana 15 sigue a la mitad, porque la aplica `plan`. La sugerencia no sabrá que es semana 15 si el fallo es justo en esa lectura: el plan técnico decide si la semana del plan se lee aparte para que no dependa del resto.

## 8. Decisiones

Cerradas con el dueño del producto el 14-dic-2026:

1. **Recomendado no es activo:** el estancamiento (RN-PRG-21) y el dolor sobre el umbral en 2 sesiones seguidas solo **recomiendan** el deload: "Hoy" muestra un aviso con un botón para activarlo. Activarlo es un deload manual (50% de series y sugerencias `deload`). La semana de deload del plan sigue activa sin que haga nada, como hoy (RN-PLN-04, 06). La app no reduce el volumen por su cuenta con datos que pueden ser raros, por ejemplo una semana sin los ejercicios principales.
2. **El deload manual dura 7 días** desde que se activa, y se puede cancelar antes. Sin fecha de fin que recordar.
3. **`progressionSettings` llega con esta spec**, solo con `manualDeloadFrom`: base v4 y `dataPort` de `progression` en el respaldo (P-2). La spec 014 le añade los incrementos y el paso de asistencia. Guardar el deload en otro módulo rompería la regla de que cada módulo es dueño de sus datos (P-4).
4. **`plan` no aplica el deload manual:** no puede depender de `progression`. Lo combina `app` en "Hoy" (`getTodayPlan` con el estado de deload). Como `training.startWorkout` lee `plan.getTodayPlan` por su cuenta (RN-TRN-02), la sesión recibe el deload por un puerto o una opción de `training`. Cuál de los dos se decide en el plan técnico.
5. **Sin tablero nuevo:** el aviso y el botón reutilizan piezas de "Hoy" (caja del aviso de dolor con tono neutro, botones de "Otra sesión de esta semana", chip "Descarga", `ConfirmDialog`), y `design-hoy.md` se actualiza en el mismo PR. La alternativa era dibujar un tablero antes del plan.
6. **El deload manual se activa en "Hoy",** desde el aviso de recomendación o desde un botón al final de la pantalla, no en Ajustes: está donde se ve el efecto, y Ajustes no tiene preferencias de entrenamiento hasta la 014.
7. **Activar y terminar piden confirmación,** y los textos de §6 son los aprobados. "Terminar descarga" en lugar de "Cancelar", para no chocar con el botón del diálogo.

## 9. Preguntas abiertas

Ninguna. Quedan para el plan técnico, porque son de diseño y no cambian qué hace la app:

- Cómo recibe la sesión el deload manual: puerto o opción de `training.startWorkout` (decisión 4, AC-17).
- Cómo lee `progression` el dolor sobre el umbral en las 2 últimas entradas cuando una bandera roja tapa `over_threshold_2x` (§7).
- Cómo acepta `data` un respaldo sin `progression` (RN-DAT-02, RN-PRG-24, AC-25).
- Si la semana de deload del plan se lee aparte del resto del estado, para que un fallo no quite el deload a la sugerencia en la semana 15 (§7, AC-29).
- Si la caja del aviso pasa de `health` a `shared/ui` (§6.1).
- La forma de `DeloadStatus` y la API (`getDeloadStatus`, `useDeloadStatus`, activar y terminar), y su entrada en el contrato.

## 10. Checklist de la constitución

- [x] **P-1:** el deload no produce ejercicios, solo cambia series, RIR y la sugerencia de los que ya están; un `high` sigue en `blocked` (AC-28); bandera roja y dolor en alerta van antes que el deload (AC-3); el dolor sobre el umbral recomienda descargar (AC-13) y el aviso de dolor va primero (§6.1).
- [x] **P-2:** el deload manual se guarda al confirmarlo; base v4 con migración (AC-23); el respaldo lleva `progression` con su versión y hace ida y vuelta (AC-24); un respaldo anterior sigue restaurándose (AC-25); el CSV no cambia (AC-27); activar y terminar piden confirmación (§6.3).
- [x] **P-3:** sin `[POR DEFINIR]`; las reglas nuevas y cambiadas (§5) pasan al contrato con el plan, antes del código; lo que queda para el plan está en §9.
- [x] **P-4:** `progression` usa las API de `plan`, `training` y `health` (dependencias permitidas); es dueño de `progressionSettings`; `plan` no depende de `progression` (decisión 4); el aviso no importa `SafetyNote` de `health` (§6.1).
- [x] **P-5:** `progression` sin excepciones: RN-PRG-02, 20 a 24 con su prueba en rojo antes del código; los criterios de `app` y `data`, pruebas primero salvo las excepciones que declare `tasks.md`.
- [x] **P-6:** botones de 48 px, contraste AA y axe (AC-30); el aviso no añade pasos para registrar una serie; nada pesado en el bundle inicial.
- [x] **P-7:** un solo campo en `progressionSettings`; sin historial de deloads (basta el último `manualDeloadFrom`, §7), sin descartar la recomendación, sin notificaciones y sin tablero nuevo.
- [x] **P-8:** textos en español; el respaldo de `progression` se valida con Zod al importarlo (ADR-0012).
