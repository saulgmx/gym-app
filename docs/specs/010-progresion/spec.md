# Spec: Progresión de carga

**ID:** 010 · **Estado:** Aprobada (13-dic-2026; enmendada el mismo día al planear, decisión 12) · **Fecha:** 13-dic-2026
**Requerimientos cubiertos:** RF-12 (prellenado con la sugerencia), RF-30, RNF-01, RNF-05 · **Fase:** 4 (spec §13), segunda de seis specs (009 a 014)
**Fuente de diseño:** [`docs/design-sesion-activa.md`](../../design-sesion-activa.md), tablero "Sesión activa A3" (`SesionA3.dc.html`): el recuadro de sugerencia marcado "Fase 4". [`docs/design-hoy.md`](../../design-hoy.md), tablero "Hoy D" con `fases` = "Con fases 3 y 4": el recuadro "Hoy subes". Esta spec no construye "Última vez" (decisión 4)
**ADRs aplicados:** 0001, 0003, 0005, 0006, 0009, 0010, 0013, 0015; 0014 (propuesto) en `tasks.md`: el dominio de `progression` no se delega

## 1. Problema y objetivo

Hoy la sesión activa muestra la serie anterior, pero el usuario tiene que decidir cada vez qué peso cargar y si toca subir, mantener o bajar. Es una cuenta mental entre series, con el teléfono en una mano, y la regla para hacerla (spec §6.1) depende del rango, del RIR, del equipo y del dolor lumbar. Esta spec calcula esa decisión por ejercicio, prellena el peso al empezar la sesión y dice por qué. "Hoy" anticipa qué ejercicios suben. Así se cumple el objetivo 2 de la spec: que cada sesión muestre qué cargar hoy.

## 2. Alcance

La fase 4 (v1.0) se reparte en 009 (temporizador, hecha), 010 (progresión), 011 (deload), 012 (gráficas de progreso), 013 (peso corporal) y 014 (ajustes). Esta spec no depende de ninguna de las que faltan; la 011 y la 014 dependen de esta.

- **Incluye:**
  - **Dominio de `progression`** (pruebas primero, sin excepciones, P-5): la función pura `suggest` con las reglas RN-PRG-00 a 07 y 10 a 14 del [contrato](../../modules/progression.md), en su orden de precedencia. RN-PRG-02 (deload) entra en el dominio con su prueba, pero en esta spec la entrada `deload` siempre es `false` (decisión 1).
  - **Cálculo al leer** (decisión 12): `getSuggestion` y `getSuggestions` leen el historial del ejercicio (`training`) y el dolor (`health`) y llaman a `suggest` cada vez. No se guarda nada, así que la sugerencia siempre refleja lo que hay en la base, también después de cerrar una sesión o de restaurar un respaldo.
  - **Prellenado del peso** (RF-12): `progression` implementa el puerto `SuggestionProvider` de `training`, y `app/compose.ts` lo conecta en lugar del proveedor nulo. El prellenado defensivo de `training` (RN-TRN-02, 13 y 16) no cambia.
  - **`SuggestionBanner`** en la tarjeta del ejercicio de la sesión activa: el mensaje de la sugerencia del ejercicio elegido.
  - **"Hoy subes"** en la tarjeta "Tu sesión de hoy": los ejercicios de la sesión de hoy con sugerencia de subida y su valor.
- **No incluye:**
  - **"Para la próxima sesión" en el Cierre (RF-24):** pasa a una spec posterior, con su propio diseño (decisión 3). Se anota en `ideas/`.
  - **"Última vez"** en la tarjeta del ejercicio: la columna "Anterior" de la tabla de series ya cumple RF-12, y el banner repite la última sesión en su mensaje (decisión 4).
  - **Detección del deload** (RN-PRG-20 y 21), `getDeloadStatus`, el aviso en "Hoy" y el deload manual: spec 011.
  - **Tabla `progressionSettings`**, `getSettings`, `updateSettings` y el `dataPort` de `progression`: spec 014. Hasta entonces los incrementos y el paso de asistencia son constantes del dominio (contrato §2, decisión 2).
  - **Volumen semanal** (RN-PRG-30, RF-35): v1.1.
  - **Tabla `suggestions`, base v4, eventos y `rebuild()`** (decisión 12): la base sigue en v3, y ni el respaldo ni el CSV cambian.

## 3. Historias de usuario

- Como usuario en el gym, quiero que el peso de cada serie ya esté puesto al empezar, para registrar la serie solo con las reps y el RIR.
- Como usuario que entrena para hipertrofia, quiero saber si hoy toca subir, mantener o bajar, y por qué, para no tener que recordar ni calcular la regla.
- Como usuario con espondilolistesis, quiero que la app no me sugiera subir carga si tuve dolor alto o señales de alarma, y que me sugiera bajar si la última vez el ejercicio me dolió.
- Como usuario que hace dominadas con asistencia, quiero que la sugerencia me diga cuánta asistencia quitar o cuánto lastre añadir, no un porcentaje.
- Como usuario que abre la app antes de ir al gym, quiero ver en "Hoy" qué ejercicios suben, para llegar preparado.

## 4. Criterios de aceptación

**Datos de ejemplo:** seed real, bloque 1, sesión Full body A. Umbral de dolor 3 (constante hasta la spec 014). Incrementos por defecto: barra 2.5, mancuerna 2, máquina 5, polea 2.5, lastre 2.5; asistencia 5. "La sesión anterior" es la última sesión `completed` que incluyó el ejercicio, con su dolor registrado en 0 salvo que el criterio diga otra cosa.

| Ejercicio | Equipo y métrica | Rango (Full body A) |
|---|---|---|
| Prensa de piernas | máquina, peso | 8-12 |
| Press de banca con barra (alternativa: con mancuernas) | barra, peso | 6-10 |
| Dominadas (alternativa: Jalón al pecho) | peso corporal, peso (asistencia negativa) | 6-10 |
| Dead bug | peso corporal, reps | 8-10 |

Los textos exactos de los mensajes están en §6.2. Los criterios citan el resultado y el texto que se ve.

### 4.1 Prellenado y banner (RF-12, RF-30)

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-1 | Nunca hice Press de banca con barra | Empiezo Full body A | Sus series empiezan sin peso y el banner dice "Primera vez: elige un peso que te deje 3-4 repeticiones en reserva." (RN-PRG-03) |
| AC-2 | La sesión anterior: Press de banca 3 × 10 con 60 kg, RIR 1, 1 y 2 | Empiezo Full body A | Las 3 series empiezan con 62.5 kg y el banner dice "Sube a 62.5 kg. La última vez hiciste 3 × 10 con 60 kg, el tope del rango." (RN-PRG-06, 10, 13) |
| AC-3 | La sesión anterior: Press de banca 10, 10 y 8 con 60 kg | Empiezo Full body A | Las series empiezan con 60 kg y el banner dice "Mantén 60 kg hasta llegar a 3 × 10." (RN-PRG-07) |
| AC-4 | La sesión anterior: Press de banca 3 × 10 con 60 kg y RIR 0 en una serie | Empiezo Full body A | Mantener en 60 kg, como AC-3 (RN-PRG-06 pide RIR ≥ 1 en todas) |
| AC-5 | Las 2 sesiones anteriores: Press de banca 5, 5 y 5 con 60 kg | Empiezo Full body A | Las series empiezan con 57.5 kg y el banner sugiere bajar por rendimiento (RN-PRG-05, 11) |
| AC-6 | La sesión anterior: Press de banca con 60 kg, cerrada con dolor 5 | Empiezo Full body A | Las series empiezan con 52.5 kg y el banner sugiere bajar por dolor (RN-PRG-04, 11) |
| AC-7 | La sesión anterior: Prensa de piernas 3 × 12 con 100 kg, RIR 2 | Empiezo Full body A | Las series empiezan con 105 kg (RN-PRG-10: nunca menos de un paso) |
| AC-8 | Como AC-2, pero la última sesión, de cualquier ejercicio, se cerró con una señal de alarma marcada | Empiezo Full body A | Las series de Press de banca empiezan sin peso y el banner dice "No subas carga. Consulta a tu traumatólogo o fisioterapeuta antes de seguir con este ejercicio." (RN-PRG-01) |
| AC-9 | Como AC-2, pero la última sesión se cerró con dolor 7 | Empiezo Full body A | Igual que AC-8 (RN-PRG-01, nivel de alerta) |
| AC-10 | La sesión anterior: Dominadas 3 × 10 con 10 kg de asistencia (−10) | Empiezo Full body A | Las series empiezan con −5 y "Con asistencia" activada; el banner dice "Baja la asistencia a 5 kg. La última vez hiciste 3 × 10 con 10 kg de asistencia, el tope del rango." (RN-PRG-14) |
| AC-11 | La sesión anterior: Dominadas 3 × 10 sin asistencia (0) | Empiezo Full body A | Las series empiezan con 2.5 kg y el banner dice "Añade 2.5 kg de lastre. La última vez hiciste 3 × 10 sin asistencia, el tope del rango." (RN-PRG-14) |
| AC-12 | La sesión anterior: Dead bug 8 y 8 | Empiezo Full body A | Sin columna de kg, como hoy; el banner dice "Haz 9 reps por serie. La última vez hiciste 2 × 8." (RN-PRG-12) |
| AC-13 | La sesión anterior: Dead bug 10 y 10 | Empiezo Full body A | El banner dice "Mantén 10 reps por serie: ya estás en el tope del rango." (RN-PRG-12) |
| AC-14 | AC-2 y nunca hice Press de banca con mancuernas | En la sesión elijo "Cambiar a Press de banca con mancuernas" | Las series pasan a estar sin peso (RN-TRN-13) y el banner muestra la primera vez del ejercicio elegido |
| AC-15 | `progression` falla al calcular una sugerencia | Empiezo Full body A | La sesión empieza igual, sin peso en ese ejercicio y sin banner (RN-TRN-16) |
| AC-16 | Un ejercicio `lumbarRisk: 'high'` en un catálogo de prueba | Se calcula su sugerencia | `blocked`, nunca un peso (RN-PRG-00, P-1). Solo prueba de dominio: el seed no tiene ejercicios `high` |
| AC-28 | La sesión anterior: Press de banca 3 × 10 con 60 kg, sin anotar el RIR de una serie | Empiezo Full body A | Las series empiezan con 60 kg y el banner dice "Mantén 60 kg. Anota el RIR para saber si puedes subir." (plan §7 (e)) |

### 4.2 Siempre al día

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-17 | Una sesión en curso con Press de banca 3 × 10 con 60 kg y RIR 1 | La cierro con dolor 0 y luego empiezo la siguiente Full body A | Press de banca empieza con 62.5 kg |
| AC-18 | Tengo historial guardado con la versión anterior de la app (base v3) | Abro la versión nueva | Las sugerencias aparecen sin hacer nada: en "Hoy subes" y al empezar la sesión |
| AC-19 | Tengo sugerencias calculadas | Restauro un respaldo con otro historial (spec 007) | Las sugerencias salen del historial restaurado; ninguna del anterior se queda |
| AC-20 | La versión anterior de la app con datos (base v3) | Abro la versión nueva | La base sigue en v3, sin migración, y el respaldo no cambia de formato (decisión 12) |

### 4.3 "Hoy subes"

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-21 | Hoy toca Full body A, sin sesión en curso; Press de banca y Dead bug tienen sugerencia de subida (AC-2 y AC-12) | Abro "Hoy" | La tarjeta muestra "Hoy subes" con dos filas, "Press de banca con barra" con "62.5 kg" y "Dead bug" con "9 reps", en el orden de la sesión, encima de "Empezar sesión" |
| AC-22 | Ningún ejercicio de hoy tiene sugerencia de subida | Abro "Hoy" | No aparece "Hoy subes" |
| AC-23 | Hay una sesión en curso; o hoy es día de descanso o de cardio; o la sesión de hoy ya está hecha; o hoy ya cerré otra sesión | Abro "Hoy" | No aparece "Hoy subes" (design-hoy.md, plan §6.4) |
| AC-24 | Dominadas sube de 10 a 5 kg de asistencia (AC-10) | Abro "Hoy" | La fila de Dominadas dice "Asist. 5 kg"; con lastre, "Lastre 2.5 kg"; en 0, "Sin asistencia" |

### 4.4 Transversales

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-25 | Sin conexión | Hago cualquiera de los flujos anteriores | Funcionan igual (RNF-01) |
| AC-26 | El banner y "Hoy subes" | Se revisan con axe y a mano | Contraste AA con los tokens existentes; el tipo de sugerencia no depende solo del color, porque el texto lo dice (RNF-05) |
| AC-27 | Cualquier ejercicio del seed y cualquier historial | Se calcula la sugerencia | La salida es una sugerencia para ese mismo ejercicio: `suggest` nunca propone otro ejercicio (P-1) |

## 5. Reglas de negocio aplicables

Del contrato [`modules/progression.md`](../../modules/progression.md): RN-PRG-00 a 07 y 10 a 14, con su precedencia. RN-PRG-20, 21 y 30 no entran (§2).

Del contrato [`modules/training.md`](../../modules/training.md): RN-TRN-02 (prellenado defensivo al iniciar), RN-TRN-04 (valores válidos y asistencia negativa), RN-TRN-08 (`getExerciseHistory`: solo `completed` y series `done`, de la más reciente a la más antigua), RN-TRN-11 (la siguiente serie vacía hereda el peso), RN-TRN-13 (al elegir una alternativa se vuelve a pedir el prellenado) y RN-TRN-16 (un fallo del proveedor nunca impide entrenar).

De [`modules/health.md`](../../modules/health.md): el umbral (`PainSummary.threshold`, 3) y las entradas de dolor por workout (`getPainForWorkouts`).

Las precisiones nuevas de esta spec (decisiones 1, 2, 8, 10 y 11 y los textos de §6.2) están en el contrato de `progression` desde la aprobación (RN-PRG-15 a 17). Los casos de borde de cada regla (sesiones con pesos distintos entre series, series extra, empates, rangos que cambian entre bloques, el objetivo de `add_rep`) se cierran en el plan §7, como pide la puerta Plan → Tareas.

## 6. UX

### 6.1 Banner de sugerencia (sesión activa)

- **Dónde:** en la tarjeta del ejercicio, **en los dos modos** (decisión 5): en la compacta, debajo de la línea "N × min-max · RIR a-b"; en la completa, donde lo pone el tablero, entre el nombre y los chips (plan §6.3). Es la pieza que responde "qué cargar hoy" y tiene que verse sin tocar "Ver detalles".
- **Contenido:** la sugerencia en dos partes, `headline` (la acción, "Sube a 62.5 kg.") y `detail` (el motivo, en `--text-muted`), que construye el dominio (§6.2). Estilo en el plan §6.3. Sin iconos ni flechas: el tablero dibuja una flecha hacia arriba, que solo encaja en las subidas (plan §6.3).
- **Tono** por tipo, sin colores nuevos: subir (`increase`, `add_rep`) con una barra recta de 3 px a la izquierda, dentro de la caja (T22), en `--accent`; bajar y bloqueado (`decrease`, `blocked`) en `--warn`; mantener, primera vez y deload en `--border`. El texto dice siempre la acción, así que el tono no es la única señal (WCAG 1.4.1).
- **Sin sugerencia** (fallo del proveedor, AC-15): no hay banner y la tarjeta queda como hoy.
- **Ejercicio elegido:** el banner es del `exerciseId` del ítem, el elegido si se cambió a la alternativa (RN-TRN-13).
- **Accesibilidad:** texto normal dentro de la tarjeta, sin región viva: el lector lo lee al recorrer la tarjeta. No es un control.

### 6.2 Mensajes

Aprobados con la spec (decisión 9); están en el contrato como RN-PRG-17. El banner los muestra en dos partes (plan §6.3): `headline` es la primera frase y `detail` el resto (`null` si no hay más). La excepción es `first_time`: `headline` "Primera vez" y `detail` "Elige un peso que te deje 3-4 repeticiones en reserva."; su `message` sigue siendo el de la tabla. `X`, `Y`: pesos con el formato de la app (`62.5 kg`); `N`: series planificadas; `M`: reps (o segundos con " s"); `L`: nivel de dolor.

| Tipo | Regla | Mensaje |
|---|---|---|
| `first_time` | RN-PRG-03 | "Primera vez: elige un peso que te deje 3-4 repeticiones en reserva." (contrato) |
| `blocked` | RN-PRG-01 | "No subas carga. Consulta a tu traumatólogo o fisioterapeuta antes de seguir con este ejercicio." (contrato) |
| `blocked` | RN-PRG-00 | "Este ejercicio no está permitido por tu espalda. La app no sugiere carga para él." |
| `increase` | RN-PRG-06, 13 | "Sube a X. La última vez hiciste N × M con Y, el tope del rango." (spec §6.1.1) |
| `hold` | RN-PRG-07 | "Mantén X hasta llegar a N × max." (spec §6.1.2) |
| `hold` por RIR sin anotar | RN-PRG-06 | "Mantén X. Anota el RIR para saber si puedes subir." Solo cuando el RIR vacío es lo único que impide subir (plan §7 (e)) |
| `decrease` | RN-PRG-05 | "Baja a X. Las 2 últimas veces no llegaste a min reps con Y." |
| `decrease` | RN-PRG-04 | "Baja a X. La última vez que hiciste este ejercicio la molestia lumbar fue de L/10." |
| `add_rep` (reps) | RN-PRG-12 | "Haz M reps por serie. La última vez hiciste N × M′." |
| `add_rep` (tiempo) | RN-PRG-12 | "Aguanta M s por serie. La última vez hiciste N × M′ s." |
| `hold` en el tope (reps o tiempo) | RN-PRG-12 | "Mantén M reps por serie: ya estás en el tope del rango." / "Mantén M s por serie: …" |
| `hold` en el mínimo por rendimiento (reps o tiempo) | RN-PRG-12 | "Mantén min reps por serie. Las 2 últimas veces no llegaste a min." |
| `decrease` por dolor (reps o tiempo) | RN-PRG-12 | "Baja a min reps por serie. La última vez que hiciste este ejercicio la molestia lumbar fue de L/10." |
| `deload` | RN-PRG-02 | "Semana de descarga: mantén X, haz la mitad de las series con RIR 4." (no aparece hasta la spec 011) |

**Asistencia y lastre** (RN-PRG-14): el peso se nombra por su zona. Un peso `w` se dice "X kg de asistencia" si `w < 0`, "sin asistencia" si `w = 0` y "X kg de lastre" si `w > 0`; con "con" delante cuando es la carga de la última vez ("con 10 kg de asistencia", "sin asistencia"). La acción cambia según la zona de destino:

| Movimiento | Destino | Acción |
|---|---|---|
| Subir | asistencia | "Baja la asistencia a X kg." |
| Subir | 0 | "Hazlo sin asistencia." |
| Subir | lastre | "Añade X kg de lastre." (desde 0) / "Sube el lastre a X kg." |
| Mantener | cualquiera | "Mantén X kg de asistencia…", "Sigue sin asistencia…", "Mantén X kg de lastre…" + "hasta llegar a N × max." |
| Bajar | lastre | "Baja el lastre a X kg." |
| Bajar | 0 | "Quita el lastre." |
| Bajar | asistencia | "Usa X kg de asistencia." (desde 0 o desde lastre) / "Sube la asistencia a X kg." |

### 6.3 "Hoy subes" (Hoy)

- **Dónde:** en la tarjeta "Tu sesión de hoy", entre los chips y "Empezar sesión" (design-hoy.md, estado D).
- **Contenido:** el título "Hoy subes" y una fila por ejercicio de la sesión de hoy cuya sugerencia es `increase` o `add_rep` (decisión 6), en el orden de la plantilla, con el nombre a la izquierda y el valor a la derecha (tablero "Hoy D"). El valor es el peso objetivo ("62.5 kg"; "Asist. 5 kg", "Sin asistencia" o "Lastre 2.5 kg" en Dominadas y Fondos) o las reps o segundos objetivo ("9 reps", "45 s").
- **Qué ejercicio:** el que `startWorkout` pondría en el ítem, es decir, el principal de la plantilla (decisión 7).
- **Se oculta** si no hay subidas, con una sesión en curso, en días de descanso o de cardio, fuera del programa, si la sesión de hoy ya está hecha y si hoy ya se cerró otra sesión (RN-TRN-27): solo se ve junto a "Empezar sesión" (plan §6.4).
- **Semántica:** un título (`h3`) y una lista (`ul`); en cada fila, un separador ", " oculto a la vista para que el lector lea "Press de banca con barra, 62.5 kg". Sin enlaces: no lleva a ningún lado en v1.
- **Flecha:** la del tablero se conserva, decorativa (`aria-hidden`): aquí siempre es una subida, a diferencia del banner (plan §6.4).
- **Cargando:** mientras las sugerencias cargan, no se reserva espacio ni se muestra un esqueleto; el recuadro aparece cuando están (es corto y va antes del CTA).

### 6.4 Estados

- **Sin conexión:** funciona igual (RNF-01). No usa red.
- **Error al calcular** (un dato inconsistente, la base falla): sin banner ni prellenado en la sesión (RN-TRN-16) y sin "Hoy subes"; el error se registra con `console.error`. Nunca bloquea "Hoy" ni la sesión.
- **Textos** en español, contraste AA con los tokens existentes y sin colores nuevos.

## 7. Casos límite

- **Sesión de otro día** (`plannedFor ≠ date`, spec 002): la sugerencia es por ejercicio, no por día, así que es la misma.
- **Varias sesiones sin cerrar el dolor:** no existen: cerrar exige dolor (RN-TRN-06), así que al publicarse `WorkoutCompleted` el dolor ya está guardado.
- **Sesiones descartadas:** no cuentan (RN-TRN-08).
- **Rango que cambia entre bloques** (Press de banca 6-10 en el bloque 1 y otro rango en el bloque 2): la sugerencia se evalúa con el rango de la sesión anterior (`ExerciseSession.repRange`), que es contra el que se midió el rendimiento (decisión 8). En la primera sesión de un bloque, el mensaje cita el rango anterior. Los casos de borde los cierra el plan §7.
- **Pesos distintos entre series de una misma sesión** (una serie con 60 y otra con 62.5), **series extra** y **series hechas de más o de menos** que las planificadas: se cierran en el plan §7 (RN-PRG-05, 06, 07).
- **Semana de deload del plan** (semana 15): hasta la spec 011, la sugerencia no sabe del deload y puede decir "Sube". El chip "Descarga" de Hoy ya existe; la 011 lo conecta con RN-PRG-02.
- **Ejercicio que solo se hace como alternativa** (siempre Jalón en vez de Dominadas): "Hoy subes" mira el principal (decisión 7), así que el Jalón no aparece ahí; en la sesión, al elegirlo, el banner y el prellenado sí son los suyos (RN-TRN-13).
- **Dos pestañas:** cada una calcula de la misma base; como el cálculo es determinista, dan lo mismo.
- **Respaldo:** no hay nada de `progression` que respaldar en esta spec; después de restaurar, la sugerencia se calcula del historial restaurado (AC-19). `DataPort.version`, `schemaVersion` y la versión del CSV no cambian.
- **Peso prellenado inválido** (por ejemplo, un decremento que dejaría fuera de RN-TRN-04): el prellenado defensivo de `training` lo ignora (RN-TRN-02). El dominio no debe producirlo (RN-PRG-11: nunca < 0, salvo en asistencia).

## 8. Decisiones

Cerradas con el dueño del producto el 13-dic-2026:

1. **Deload en el dominio, no en la API:** `suggest` recibe `deload` y RN-PRG-02 se prueba en esta spec; la API pasa siempre `false` hasta que la 011 conecte `getDeloadStatus`.
2. **Sin `progressionSettings`:** la tabla y su API quedan para la 014; los valores por defecto son constantes del dominio. (Esta decisión conservaba la tabla `suggestions`; la decisión 12 la quitó.)
3. **"Para la próxima sesión" fuera de la 010:** va en otra spec con su diseño; se anota en `ideas/`.
4. **Sin "Última vez":** la columna "Anterior" y el mensaje del banner cubren RF-12.

Propuestas por Claude y aprobadas con la spec el 13-dic-2026:

5. **Banner en los dos modos de la tarjeta** (compacta y completa). Cambia la nota de design-sesion-activa.md §5 ("Compacta: sin flecha ni sugerencia").
6. **"Hoy subes" incluye `add_rep`:** también es subir. La alternativa es mostrar solo subidas de peso.
7. **"Hoy subes" usa el ejercicio principal del ítem**, el mismo que prellena `startWorkout`. Mirar el último ejercicio usado en ese ítem obligaría a `progression` a leer qué alternativa se eligió, y la sesión ya corrige el banner al cambiar.
8. **Rango de la sesión anterior** para evaluar RN-PRG-05, 06, 07 y 12 (y para los textos), no el de la plantilla de hoy.
9. **Textos de §6.2**, en especial los de asistencia y los de dolor, que tienen que ser cautelosos (P-1).
10. **Fuente de RN-PRG-01:** "bandera roja activa" y "nivel de alerta" se leen de la **última entrada de dolor de cualquier sesión** (`PainSummary.latest`), no solo de las sesiones con el ejercicio: una alarma afecta a toda la zona. RN-PRG-04, en cambio, mira la última sesión que incluyó el ejercicio (contrato).
11. **Prellenado vacío en `blocked` y `first_time`:** sin peso, para no proponer carga cuando no se debe (P-1). La columna "Anterior" sigue mostrando la última serie.

Enmienda al planear (13-dic-2026), aprobada por el dueño del producto:

12. **Calcular al leer, sin caché:** ningún módulo publica eventos todavía (`DomainEvents` está vacío y `compose` no crea el bus). La caché obligaba a publicar `WorkoutCompleted`, `PainRecorded` y `PlanChanged` (tres contratos), a conectar el bus, a migrar a v4, a escribir `rebuild()` y a llamarlo después de migrar y de restaurar, y aun así podía quedar desactualizada. Calcular al leer cuesta unas 3 lecturas de IndexedDB por ejercicio, y `useLiveQuery` sigue solo las tablas que lee. Se quitan la tabla `suggestions`, la base v4, los eventos y `rebuild()`; AC-18 y AC-19 se cumplen sin código propio y AC-20 pasa a comprobar que la base no cambia. Si un día hace falta una caché, se añade con su spec (P-7).

## 9. Preguntas abiertas

Ninguna.

## 10. Cambios de documentos hechos al aprobar (13-dic)

| Documento | Cambio |
|---|---|
| `modules/progression.md` | §1, §2, §4 y §5: sin `suggestions`, eventos ni `rebuild` (decisión 12); lo que entra en la 010 y lo que espera a la 011 y la 014 (decisiones 1 y 2). RN-PRG-15 (rango, decisión 8), RN-PRG-16 (prellenado, decisión 11), RN-PRG-17 (textos de §6.2); RN-PRG-01 precisa su fuente (decisión 10); entrada en Decisiones. El plan añade los casos de borde |
| `architecture.md` | §3 (tablas de `progression`), §6.3 (cerrar sesión sin eventos), §6.5 (sin `rebuild` tras importar), §7.2 (quién escucha) y §7.3 (sin caché ni tabla `suggestions`) (decisión 12) |
| `modules/data.md` | El puerto de `progression` ya no menciona `suggestions` ni `rebuild()` (decisión 12) |
| `modules/training.md` | Ninguno previsto: el puerto `SuggestionProvider` ya existe. El plan confirma la correspondencia `Suggestion` → `PrefillSuggestion` (`tone`, `reps`) |
| `design-sesion-activa.md` | §1 y §5: recuadro de sugerencia en la spec 010, en los dos modos (decisión 5); "Última vez" no se construye (decisión 4) |
| `design-hoy.md` | "Hoy subes": spec 010, con `add_rep` (decisión 6) |
| `design-cierre.md` | "Para la próxima sesión": pasa a una spec posterior (decisión 3) |
| `ideas/` | Nueva idea: "Para la próxima sesión" en el Cierre (RF-24) |
| `specs/README.md` | Fila de la 010: sin "Para la próxima sesión" ni RF-24, sin tabla ni base v4; estado "En curso". Fila de la 013: `bodyMetrics` sube la base a v4, no a v5 |
| `spec.md` | §7.2, fila "Cierre": "Fase 4: 'Para la próxima sesión'" pasa a "Para la próxima sesión (spec posterior a la 010)" |

## 11. Checklist de la constitución

- [x] **P-1:** `suggest` nunca devuelve otro ejercicio (AC-27) y devuelve `blocked` para `high` (AC-16); bandera roja o dolor en alerta bloquean la subida (AC-8, AC-9); con dolor se baja hacia abajo (RN-PRG-11) y sin prellenado en `blocked` (decisión 11).
- [x] **P-2:** no cambia el esquema ni ningún formato de exportación (AC-20); las sugerencias no se guardan, así que no se pierden ni se desactualizan (AC-18, AC-19).
- [x] **P-3:** sin `[POR DEFINIR]`; las decisiones están en el contrato.
- [x] **P-4:** `progression` usa las API de `training`, `plan` y `health`; `training` lo ve solo por su puerto; "Hoy subes" vive en `app/pages`.
- [x] **P-5:** `progression` sin excepciones: cada RN-PRG con su prueba en rojo antes del código.
- [x] **P-6:** prellenar ahorra escribir el peso; banner y lista sin controles nuevos; nada en el bundle inicial que el plan no mida.
- [x] **P-7:** sin `progressionSettings`, sin deload real, sin "Última vez" ni "Para la próxima sesión".
- [x] **P-8:** textos en español; no entra nada nuevo desde fuera (el respaldo no cambia).
