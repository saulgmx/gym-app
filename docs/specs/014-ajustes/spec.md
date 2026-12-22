# Spec: Ajustes

**ID:** 014 · **Estado:** Aprobada (22-dic-2026) · **Fecha:** 22-dic-2026
**Requerimientos cubiertos:** RF-50 (incrementos, solo en kg), RF-51, RF-42, RF-43 · **Fase:** 4 (spec §13), última de la v1.0 con la 013 aplazada
**Fuente de diseño:** [`docs/design-ajustes.md`](../../design-ajustes.md), tableros "Ajustes B: resumen y hojas", "Hoy: recordatorio de respaldo" y "Ajustes: borrar datos"

## 1. Problema y objetivo

Los pasos con los que la app sube o baja el peso y el umbral de dolor están fijos en el código: si el gimnasio tiene otros discos, o el usuario quiere ser más cauteloso con la espalda, no se puede cambiar. Los datos viven solo en el teléfono y nada recuerda respaldarlos. Y para empezar de cero hay que eliminar la app y volver a instalarla.

Esta spec hace configurables los incrementos y el umbral, avisa en "Hoy" cuando falta un respaldo y permite borrar todos los datos desde Ajustes.

## 2. Alcance

- **Incluye:**
  - Seis incrementos en kg: barra, mancuernas (desde 10 kg), máquina, polea, lastre y asistencia.
  - Umbral de dolor lumbar de 1 a 3.
  - Fecha del último respaldo en Ajustes y recordatorio en "Hoy" a los más de 30 días.
  - Borrar todos los datos, con confirmación.
  - Los ajustes en el respaldo JSON, con lectura de los respaldos anteriores (P-2).
- **No incluye:**
  - Libras ni unidad por ejercicio (design-ajustes §7).
  - Incrementos por ejercicio; el paso de 1 kg de las mancuernas de menos de 10 kg sigue fijo (RN-PRG-18).
  - Mover las bandas de dolor ni sus mensajes (RN-HLT-02).
  - Color de acento (RF-52), peso corporal (013) y notificaciones del sistema.
  - Borrar solo una parte de los datos.

## 3. Historias de usuario

- Como usuario, quiero poner los pasos de peso que tiene mi gimnasio, para que la app sugiera pesos que existen.
- Como usuario con espondilolistesis, quiero que la app reaccione a un dolor menor, para bajar la carga antes.
- Como usuario, quiero que la app me recuerde respaldar, para no perder meses de entrenamiento.
- Como usuario que reinicia el programa, quiero borrar todo sin reinstalar la app.

## 4. Criterios de aceptación

**Datos de ejemplo:** hoy es el martes 22-dic-2026. "Tope del rango" significa que la última sesión cumple RN-PRG-06 y nada la bloquea. Los textos están en §6.

### 4.1 Incrementos (RF-50)

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-1 | Instalación nueva, o una base v4 sin ajustes | Abro la hoja "Incrementos de peso" | Barra 2.5, Mancuernas 2, Máquina 5, Polea 2.5, Lastre 2.5 y Asistencia 5 kg; las sugerencias son las mismas que en `v0.7.0` para los pesos que son múltiplos de su paso |
| AC-2 | Máquina en 5 kg | Toco + y cierro la app sin tocar "Listo" | Al volver, Máquina está en 10 kg |
| AC-3 | Un paso en 1 kg o en 10 kg | Miro sus botones | En 1, − está deshabilitado; en 10, lo está + |
| AC-4 | Prensa de piernas al tope con 100 kg; Máquina en 10 kg | Empiezo la sesión | Prellena 110 kg y el banner dice "Sube a 110 kg."; "Hoy subes" muestra lo mismo |
| AC-5 | Mancuernas en 5 kg | Llego al tope con 8 kg y con 10 kg | Sugiere 9 kg (RN-PRG-18) y 15 kg |
| AC-6 | Dominadas al tope con 10 kg de asistencia; Asistencia en 2.5 kg | Empiezo la sesión | Sugiere 7.5 kg de asistencia |
| AC-7 | Máquina en 10 kg y un ejercicio con 45 kg | Llego al tope; o la app baja el peso por rendimiento | Sube a 50 kg, no a 60; baja a 40 kg, no a 30 (RN-PRG-27) |
| AC-8 | Mancuernas en 10 kg y un ejercicio con 12 kg | La app baja el peso, por rendimiento o por dolor | Baja a 10 kg, no a 0 (RN-PRG-27) |
| AC-9 | Una sesión en curso | Cambio un incremento | Las series ya prellenadas no cambian; el banner usa el paso nuevo |

### 4.2 Umbral de dolor (RF-51)

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-10 | Instalación nueva, o una base v4 | Abro la hoja del umbral | Está en 3; solo hay 1, 2 y 3; las alertas y sugerencias son las de `v0.7.0` |
| AC-11 | Última sesión cerrada con dolor 2 | Pongo el umbral en 1 | Los ejercicios de esa sesión pasan a bajar la carga (RN-PRG-04) |
| AC-12 | Las 2 últimas sesiones con dolor 2 | Pongo el umbral en 1 y abro "Hoy" | Aviso "Espalda baja por encima de 1/10 en las 2 últimas sesiones. …" y descarga recomendada por dolor (RN-HLT-04, RN-PRG-20) |
| AC-13 | AC-12 | Vuelvo a poner 3 | El aviso y la recomendación desaparecen: se calculan al leerlos |
| AC-14 | Umbral en 1 | Marco dolor 2 en el Cierre | El mensaje de la banda 0-3 no cambia (RN-HLT-02) |
| AC-15 | Cualquier umbral | La última sesión tiene dolor de 7 o más, o una señal de alarma | La progresión se bloquea igual (RN-PRG-01, P-1) |

### 4.3 Recordatorio de respaldo (RF-42)

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-16 | Último respaldo el 22-nov (30 días) y el 21-nov (31 días) | Abro "Hoy" | El primero no muestra el aviso; el segundo sí |
| AC-17 | Sin respaldos; primera sesión cerrada hace 30 y hace 31 días | Abro "Hoy" | Igual: solo a los 31 días, con el texto de "nunca" |
| AC-18 | Sin respaldos ni sesiones cerradas | Abro "Hoy" | Sin aviso |
| AC-19 | El aviso visible | Toco "Ir a Ajustes" y descargo el respaldo | Ajustes dice "Último respaldo: 22 dic 2026 (hoy)" y "Hoy" ya no muestra el aviso |
| AC-20 | El aviso visible | Cancelo la hoja de compartir, exporto el CSV o restauro un archivo | Sigue visible: nada de eso cuenta |
| AC-21 | También hay aviso de dolor y de descarga | Abro "Hoy" | Orden: dolor, descarga, respaldo |
| AC-22 | Una sesión en curso | Abro "Hoy" | Sin recordatorio |
| AC-23 | La fecha del último respaldo no se puede leer | Abro "Hoy" o Ajustes | Todo lo demás funciona, sin aviso ni línea de "Último respaldo"; el error se registra |

### 4.4 Borrar datos (RF-43)

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-24 | 18 sesiones cerradas con 312 series | Toco "Borrar todos los datos" | Diálogo con esas cifras, el último respaldo, "Descargar respaldo antes", "No se puede deshacer.", "Cancelar" (con el foco) y "Borrar todo" |
| AC-25 | AC-24 | Cancelo, toco fuera o uso Escape | No se borra nada y el foco vuelve al botón |
| AC-26 | AC-24 | Confirmo | No quedan sesiones, series, dolor, ajustes, descarga manual ni fecha de respaldo; el plan es el de esta versión y empieza el lunes 21-dic-2026; Ajustes lo dice y "Hoy" muestra "Semana 1 de 15", sin recargar |
| AC-27 | La escritura falla a la mitad | Confirmo | No cambia nada, y Ajustes muestra el error genérico |
| AC-28 | Una sesión en curso | Toco "Borrar todos los datos" | El diálogo no se abre y se explica por qué |
| AC-29 | El diálogo abierto y otra pestaña empieza una sesión | Confirmo | No se borra nada y se muestra el mismo mensaje |
| AC-30 | El diálogo abierto | Toco "Descargar respaldo antes" | Se entrega el respaldo, el diálogo sigue abierto y su línea de último respaldo se actualiza |
| AC-31 | Datos borrados | Restauro el respaldo de antes | Vuelven las sesiones, el dolor, el plan y los ajustes |

### 4.5 Base y respaldo (P-2)

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-32 | Una base v4 con sesiones, dolor y descarga manual | Abro la versión nueva | Todo sigue igual, con los ajustes por defecto |
| AC-33 | Ajustes cambiados | Exporto y restauro en otro dispositivo | Llegan los mismos incrementos y umbral; la fecha del último respaldo no viaja |
| AC-34 | Un respaldo de `v0.7.0` | Lo restauro | Entra sin error y los ajustes quedan por defecto, porque restaurar reemplaza todo (RN-DAT-10) |
| AC-35 | Un respaldo con un umbral de 5 o un paso de 3 kg | Lo reviso | Se rechaza y no cambia nada (P-1, P-8) |

### 4.6 Transversales

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-36 | Ajustes, sus hojas, el diálogo y el aviso | Los reviso con axe, a 320 px y en el iPhone | Sin violaciones, objetivos ≥ 44 px, contraste AA y foco de vuelta al cerrar |
| AC-37 | Sin conexión | Cambio ajustes, respaldo y borro | Todo funciona (RNF-01); el plan sale del seed incluido en la app |

## 5. Reglas de negocio aplicables

**Sin cambios:** RN-PRG-01, 05, 06, 08, 12 y 20 a 23; RN-HLT-02 a 08 y 12 a 14; RN-PLN-13 a 15; RN-DAT-03, 05, 10 y 14.

**Cambian** (pasan al contrato con el plan, antes del código):

| ID | Cambio |
|---|---|
| RN-PRG-10, 11 | El paso sale de los ajustes, y un peso fuera de la rejilla se trata según RN-PRG-27 |
| RN-PRG-14 | Los dos escalones de la escalera salen de los ajustes |
| RN-PRG-18 | "2 kg" pasa a ser el paso configurado, desde 10 kg al subir y desde 12 kg al bajar; por debajo, 1 kg fijo (entre 10 y 12 kg baja como mucho a 10) |
| RN-PRG-24 | El respaldo de `progression` lleva los incrementos: versión 2, que también lee la 1 |
| RN-HLT-17, 21 | El umbral sale de los ajustes; el respaldo de `health` lo lleva: versión 2, que también lee la 1 |

**Nuevas:**

| ID | Regla |
|---|---|
| RN-PRG-27 | **Peso fuera de la rejilla.** Si el peso actual no es múltiplo del paso, "un paso" es ir al múltiplo más cercano en esa dirección: `subir = max(menor múltiplo > w, redondear(w × 1.025))`; por rendimiento, `bajar = min(mayor múltiplo < w, redondear(w × 0.95))`; por dolor, igual con `redondearAbajo(w × 0.90)`. Con un peso en la rejilla da lo mismo que hoy. Es el criterio que ya usa la escalera de RN-PRG-14. |
| RN-PRG-28 | **Incrementos:** cada uno es 1, 1.25, 2, 2.5, 5 o 10 kg. Sin guardar nada valen los de AC-1. Otro valor se rechaza al guardar y al importar. |
| RN-HLT-23 | **Umbral:** entero de 1 a 3; 3 si no se guardó nada. Otro valor se rechaza al guardar y al importar (P-1). |
| RN-DAT-06 | **Recordatorio:** se muestra si pasaron más de 30 días naturales desde el último respaldo o, sin ninguno, desde la fecha de la primera sesión `completed`. Cuenta un respaldo JSON compartido o descargado; no cuentan cancelar, el CSV ni restaurar. La fecha es la de este dispositivo: no viaja en el respaldo y se borra con RN-DAT-07. |
| RN-DAT-07 | **Borrar todo:** en una sola transacción vacía las tablas de todos los módulos y carga otra vez el seed, con RN-PLN-13. Todo o nada. Se rechaza con un workout `in_progress`, comprobado al tocar el botón y otra vez dentro de la transacción. |

RN-DAT-06 y 07 vuelven al contrato de `data`, de donde salieron "hasta su spec".

## 6. UX

El diseño fija la estructura y los textos. Aquí va lo que cambia o le falta; `design-ajustes.md` se actualiza en el mismo PR.

- **Hoja del umbral:** se añade al final "Los mensajes que ves al cerrar la sesión no cambian con este número." (AC-14).
- **Sin respaldo previo:** los textos hablan de este teléfono, porque al restaurar en uno nuevo sí existe un archivo:

| Dónde | Texto |
|---|---|
| "Hoy" | "Llevas más de 30 días entrenando y no has hecho un respaldo en este teléfono." |
| Ajustes | "Último respaldo: ninguno en este teléfono." |
| Diálogo | "No has hecho un respaldo en este teléfono." |

- **Fechas:** "(hoy)", "(ayer)" o "(hace N días)". En "Hoy", el año solo si no es el actual.
- **Cifras del diálogo:** con singular ("1 sesión con 1 serie"). "Lo que hiciste después no está en él." solo aparece si se cerró una sesión después del respaldo.
- **Cargando:** las filas y los botones esperan a `ready`, como el respaldo hoy. "Hoy" espera también a la fecha del respaldo, para que el aviso no mueva "Empezar sesión" al aparecer (P-6).
- **Error al guardar un ajuste:** se muestra el error genérico y el control vuelve al valor guardado.
- **Una cosa a la vez:** mientras se descarga, restaura, exporta o borra, los demás botones de datos se deshabilitan.
- **Accesibilidad:** los botones − y + dicen el equipo ("Subir el paso de Barra"); el valor nuevo se anuncia; el resultado de borrar es `role="status"` y los rechazos, `role="alert"`.

## 7. Casos límite

- **Cambio de umbral:** se aplica también a los dolores ya registrados, porque las alertas se calculan al leer.
- **Estancamiento** (RN-PRG-21): no depende de los pasos.
- **Fecha de respaldo en el futuro** (se cambió el reloj): cuenta como hecho hoy; sin aviso.
- **Restaurar no toca la fecha del último respaldo:** sigue siendo la de este teléfono.
- **Sesiones descartadas:** se borran, pero no se cuentan en el diálogo. Si solo hay descartadas, el texto es el de "Sin sesiones".
- **Borrar tras actualizar la app:** carga el plan de la versión instalada, que puede ser más nuevo que el que había.
- **Borrar a mitad de semana:** el programa empieza el lunes de esa semana. Para empezar el 4-ene-2027 hay que borrar ese día o después.
- **Respaldo nuevo en una app anterior:** se rechaza por versión (RN-DAT-02).

## 8. Decisiones

Cerradas con el dueño del producto el 22-dic-2026:

1. Alcance y diseño: las seis de [`design-ajustes.md`](../../design-ajustes.md) §8.
2. Los mensajes de banda del Cierre no cambian con el umbral; la hoja lo explica.
3. El texto del umbral se enseña al traumatólogo **antes de publicar** la versión; no frena el desarrollo.
4. Compartir o descargar cuenta como respaldo; cancelar o restaurar, no.
5. La fecha del último respaldo no viaja en el archivo y se borra con "Borrar todo".
6. Sin recordatorio con una sesión en curso.
7. **RN-PRG-27:** un peso fuera de la rejilla va al múltiplo más cercano en la dirección del cambio. Las fórmulas anteriores sumaban un paso entero y luego redondeaban: con pasos configurables daban 45 → 60 kg (máquina, paso 10) y 12 → 0 kg (mancuerna, paso 10). También cambia algún caso con los pasos por defecto: 14 kg en máquina sube a 15 y no a 20; 62 kg en barra, a 62.5 y no a 65.

## 9. Preguntas abiertas

Ninguna. Lo que quedaba para el plan (tablas, recarga del seed y API) está en [`plan.md`](plan.md) §6.

## 10. Cambios en otros documentos

- **`spec.md`:** RF-50 (seis pasos, mancuernas desde 10 kg, libras fuera de v1.0), RF-51 (de 1 a 3), RF-42 (más de 30 días), §6.1 (RN-PRG-27), §6.2 (el umbral también decide la bajada de carga y la descarga recomendada, no solo el aviso) y §7.2.
- **`architecture.md`:** ajustes repartidos por dueño (deja de ser `[PROPUESTO]`) y base v5.
- **Contratos** de `progression`, `health`, `data` y `shared` (`DataPort`), con el plan.

## 11. Checklist de la constitución

- [x] **P-1:** el umbral solo puede ser más estricto (RN-HLT-23), también al importar (AC-35); los bloqueos no dependen de él (AC-15); RN-PRG-27 evita subidas de más de un paso por la rejilla.
- [x] **P-2:** cada ajuste se guarda al tocarlo; borrar confirma, muestra qué se pierde, ofrece un respaldo y es todo o nada; ida y vuelta y respaldos anteriores (AC-31 a AC-35).
- [x] **P-3:** sin `[POR DEFINIR]`; las reglas de §5 pasan a los contratos con el plan, antes del código.
- [x] **P-4:** cada módulo guarda sus ajustes; `data` no conoce a los demás.
- [x] **P-5:** todas las reglas con prueba previa; `progression` y `health`, sin excepciones.
- [x] **P-6:** ≥ 44 px, AA, bundle dentro del presupuesto; nada nuevo al registrar una serie.
- [x] **P-7:** lista corta de pasos, sin ajustes por ejercicio ni borrado parcial.
- [x] **P-8:** textos en español; ajustes importados validados con Zod.
