# Spec: Un cambio a la vez y pasos de mancuerna

**ID:** 010b · **Estado:** Aprobada (21-dic-2026) · **Fecha:** 21-dic-2026
**Requerimientos cubiertos:** RF-01, RF-12, RF-30 · **Fase:** 4 (spec §13), corrección de las specs 001 y 010
**Origen:** uso real en el iPhone (21-dic-2026), Remo con apoyo de pecho y Press de hombro con mancuernas
**Fuente de diseño:** sin tablero propio; reutiliza `SuggestionBanner`, "Hoy subes" (spec 010 §6.1 y §6.3) y el cambio a una alternativa (spec 002) sin cambios visuales
**ADRs aplicados:** 0001, 0003, 0012, 0015, 0020. No necesita ADR nuevo: amplía un puerto que ya existe

## 1. Problema y objetivo

La sesión anterior fue 2 × 12 con 14 kg (rango 8-12) y el plan pasa esta semana de 2 a 3 series. La app sugirió "Sube a 20 kg." (+6 kg, 43%) y prellenó 20 kg en las 3 series. El mismo día, el Press de hombro con mancuernas sugirió pasar de 8 a 10 kg (25%), aunque el gimnasio tiene mancuernas de 9. Son tres causas independientes:

1. **Dato equivocado en el catálogo.** `plan.md` no dice con qué equipo se hace el remo, y la spec 001 lo registró como `machine` (paso de 5 kg): 14 + 5 = 19, que RN-PRG-10 lleva al múltiplo siguiente, 20. El usuario lo hace con mancuernas (paso de 2 kg → 16) y solo a veces en máquina, porque no todos los gimnasios la tienen.
2. **`suggest` no sabe cuántas series tocan hoy.** Solo compara las series hechas con las planificadas de la sesión anterior (2 de 2), así que sube el peso la misma semana que sube el volumen.
3. **Las mancuernas no van siempre de 2 en 2.** En el gimnasio del usuario van de 1 en 1 desde 1 hasta 10 kg, y de 2 en 2 a partir de 10.

Objetivo: que cada variante del remo progrese con su propio paso e historial, y que de una sesión a la siguiente aumenten las series o el peso, nunca los dos.

## 2. Alcance

- **Incluye:**
  - **Catálogo:** el remo actual pasa a mancuernas y se añade el remo en máquina como alternativa, en las 4 plantillas que lo usan (Full body B, Torso A, Pull y Upper).
  - **RN-PRG-08:** más series que la última vez → mantener el peso. Las series de hoy llegan al prellenado, al banner y a "Hoy subes".
  - **RN-PRG-18:** pasos de mancuerna de 1 kg hasta 10 kg y de 2 kg a partir de ahí, para todos los ejercicios `dumbbell`.
  - **RN-PRG-13:** el mensaje de subida cuenta las series que de verdad se hicieron.
  - **Los datos del iPhone,** corregidos con un respaldo (§7).
- **No incluye:**
  - Cambios en la subida y la bajada de barra, máquina, polea y peso corporal, ni en mancuernas de 12 kg o más.
  - Incrementos por equipo o por ejercicio configurables (RF-50, spec 014).
  - Métricas `reps` y `time` (RN-PRG-12): no llevan peso.
  - Cambios en el esquema de Dexie, el formato del respaldo o el CSV.

## 3. Historias de usuario

- Como usuario que entrena en varios gimnasios, quiero elegir remo con mancuernas o en máquina, para que cada uno sugiera un peso según su propio historial.
- Como usuario que sigue un plan por bloques, quiero que la semana que añade series no añada también peso, para subir la carga de forma gradual.

## 4. Criterios de aceptación

Salvo que se indique otra cosa: remo con mancuernas, rango 8-12, todas las series con RIR 2 y dolor 0.

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-1 | La sesión anterior: 2 × 12 con 14 kg, 2 series planificadas | Empiezo la sesión de hoy, con 3 series planificadas | Las 3 series empiezan con **14 kg** y el banner dice "Mantén 14 kg. Hoy pasas de 2 a 3 series: primero más series, después más peso." (RN-PRG-08) |
| AC-2 | La sesión anterior: 3 × 12 con 14 kg, 3 planificadas | Empiezo la sesión de hoy, con 3 series | Las 3 series empiezan con **16 kg** y el banner dice "Sube a 16 kg. La última vez hiciste 3 × 12 con 14 kg, el tope del rango." (RN-PRG-06, 10) |
| AC-3 | Después de AC-1, hice 3 × 12 con 14 kg | Empiezo la siguiente, con 3 series | Sube a 16 kg |
| AC-4 | La sesión anterior: 3 × 12 con 14 kg | Hoy tocan 2 series (primera semana de un bloque) | Sube a 16 kg: menos series no impide subir |
| AC-5 | AC-1, pero la sesión anterior se cerró con dolor 5 | Empiezo la sesión de hoy, con 3 series | Baja a 12 kg: RN-PRG-04 va antes que RN-PRG-08 |
| AC-6 | AC-1, pero la última entrada de dolor es 7 o tiene una señal de alarma | Empiezo la sesión de hoy | `blocked`, sin peso (RN-PRG-01) |
| AC-7 | AC-1 | Abro "Hoy" antes de empezar | "Hoy subes" no incluye el remo |
| AC-8 | Dominadas 2 × 10 con −10 kg, 2 planificadas | Hoy tocan 3 series | "Mantén 10 kg de asistencia. Hoy pasas de 2 a 3 series: primero más series, después más peso." |
| AC-9 | Tengo historial con mancuernas y nunca hice el remo en máquina | En la sesión cambio al remo en máquina | Las series quedan sin peso y el banner dice "Primera vez…" (RN-PRG-03) |
| AC-10 | La última vez en máquina: 3 × 12 con 40 kg; la última con mancuernas: 3 × 12 con 14 kg | Hoy, con 3 series, cambio al remo en máquina | Sugiere 45 kg; al volver a mancuernas, 16 kg |
| AC-11 | La última vez en máquina: 2 de 2 al tope con 40 kg | Hoy, con 3 series, cambio al remo en máquina | Mantiene 40 kg en las series y en el banner (RN-PRG-08 con el historial de la alternativa) |
| AC-12 | Una instalación nueva | Se carga el seed | Las 4 plantillas llevan el remo con mancuernas como principal y el de máquina como alternativa |
| AC-13 | El respaldo del iPhone, corregido según §7 | Lo restauro | Se conservan todas las sesiones, el remo ya registrado aparece como mancuernas y se puede cambiar a máquina |
| AC-14 | Press de hombro con mancuernas, 1 serie planificada; hice 2 × 12 con 8 kg (la segunda, extra) | Hoy tocan 2 series | Sube a **9 kg**: "Sube a 9 kg. La última vez hiciste 2 × 12 con 8 kg, el tope del rango." (RN-PRG-08, 13, 18) |
| AC-15 | El mismo ejercicio al tope con 9 kg, y después con 10 kg, sin cambio de series | Empiezo cada sesión siguiente | De 9 sube a 10, y de 10 sube a 12 |
| AC-16 | Elevaciones laterales al tope con 5 kg, sin cambio de series | Empiezo la siguiente | Sube a 6 kg |

## 5. Reglas de negocio

Al aprobar pasan al contrato [`modules/progression.md`](../../modules/progression.md), y la spec general §6.1 se actualiza en el mismo PR.

| ID | Regla |
|---|---|
| RN-PRG-08 (nueva) | **Un cambio a la vez.** Si se cumple RN-PRG-06 y las series planificadas de hoy son más que las **hechas** en la última sesión válida del ejercicio, extra incluidas → `hold` con el mismo peso. |
| RN-PRG-18 (nueva) | **Pasos de mancuerna.** Los pesos disponibles son 1, 2, … 10, 12, 14, … kg. **Subir** desde menos de 10: al siguiente peso disponible. **Bajar** desde 10 o menos: RN-PRG-11 con paso de 1 kg. Desde 10 hacia arriba al subir, y desde 12 hacia arriba al bajar, siguen RN-PRG-10 y 11 con paso de 2 kg, como hoy. |
| RN-PRG-13 (cambia) | En "La última vez hiciste N × M", N = series hechas que llegaron al tope, extra incluidas (antes, las planificadas). |

**Precedencia:** 00, 01, 02, 03, 04, 05, **08**, 06, 07. RN-PRG-08 solo sustituye una subida; nunca impide bajar ni bloquear.

Efecto en mancuernas:

| Peso | Subir: antes → ahora | Por rendimiento: antes → ahora | Por dolor: antes → ahora |
|---|---|---|---|
| 5 | 8 → **6** | 2 → **4** | 2 → **4** |
| 8 | 10 → **9** | 6 → **7** | 6 → **7** |
| 9 | 12 → **10** | 6 → **8** | 6 → **8** |
| 10 | 12 → 12 | 8 → **9** | 8 → **9** |
| 12 | 14 → 14 | 10 → 10 | 10 → 10 |
| 14 | 16 → 16 | 12 → 12 | 12 → 12 |

**Catálogo** (nombres propuestos):

| Ejercicio | ID | Equipo | Resto |
|---|---|---|---|
| Remo con mancuernas y apoyo de pecho | el actual, así que conserva el historial | `dumbbell` (antes `machine`) | sin cambios: espalda, peso, `low`, `isPrimary`, descanso 120-180 s |
| Remo en máquina con apoyo de pecho | nuevo | `machine` | igual que el anterior |

## 6. UX

- Sin piezas nuevas. El `hold` de RN-PRG-08 usa el tono de mantener.
- Texto (RN-PRG-17): `headline` "Mantén X." (en la escalera, con su zona); `detail` "Hoy pasas de N a M series: primero más series, después más peso."

## 7. Datos que ya están en el iPhone

El seed solo se carga con la base vacía (RN-PLN-14), así que cambiarlo no toca la app instalada. Se corrige con un respaldo, aprovechando el que ya hace falta para `startDate` 2027-01-04 (handoff):

1. Descargar el respaldo, sin una sesión en curso, y guardar una copia intacta.
2. Editar la copia con un script de un solo uso, fuera del repo: equipo y nombre del remo actual, ejercicio nuevo, la alternativa en las 4 plantillas y `startDate`.
3. Restaurarla. La vista previa y la validación de la spec 007 la rechazan completa si algo no cuadra.

Hasta entonces, el remo del iPhone sigue como máquina y su peso se corrige a mano.

## 8. Casos límite

- **Sesiones pasadas en máquina guardadas con el ID actual:** quedarían como mancuernas. Antes de editar el respaldo se confirma con el dueño del producto si hay alguna.
- **Series extra la última vez** (1 planificada + 1 extra, hoy 2): cuentan para RN-PRG-08, porque el volumen no aumenta. Siguen sin contar para decidir si se llegó al tope (contrato §6.1).
- **Mancuerna fuera de los pesos disponibles:** 9.5 sube a 10. Entre 10 y 12 (11 kg) baja a 10 por rendimiento y a 9 por dolor.
- **Otro gimnasio con otras mancuernas:** la sugerencia puede no existir; se carga lo más cercano y la siguiente parte del peso registrado. Los pasos configurables son de la spec 014.
- **RIR sin anotar y más series:** no se cumple RN-PRG-06, así que queda el mensaje "Anota el RIR…".
- **Después de un deload:** las series vuelven del 50% al 100% → se mantiene el peso en la primera sesión.
- **Sin las series de hoy** (una lectura sin sesión asociada): RN-PRG-08 no aplica.
- **Estancamiento (RN-PRG-21):** una semana que mantiene cuenta como "sin progreso", pero hacen falta 3 seguidas. No cambia.
- **"Hoy subes"** sigue mirando el ejercicio principal, el de mancuernas (spec 010, decisión 7).

## 9. Decisiones

Aprobadas por el dueño del producto el 21-dic-2026:

1. **En el caso del 21-dic, la app mantiene 14 kg; no sugiere 16.** Gana "un cambio a la vez"; los 16 kg salen cuando las series no cambian (AC-2).
2. **Mancuernas como principal y máquina como alternativa,** con historiales separados (RN-PLN-11): 14 kg en mancuernas y en máquina no son comparables.
3. **El ID actual se queda con las mancuernas,** porque el historial registrado es de mancuernas.
4. **Respaldo en vez de migración:** evita una versión de la base solo para corregir un dato.
5. **La regla es de las mancuernas, no del hombro:** depende de los pesos que hay en el gimnasio, así que vale para todos los ejercicios `dumbbell`.
6. **Comparar con las series hechas, no con las planificadas:** el 21-dic, el Press de hombro tenía 1 planificada y 2 hechas; con las planificadas se habría mantenido el peso sin motivo.
7. **Máquina, polea y barra no cambian.** Si una máquina real sube demasiado, se resuelve con incrementos por ejercicio en la spec 014.

## 10. Impacto previsto (se detalla en `plan.md`)

| Módulo | Cambio |
|---|---|
| `progression` (dominio) | `steps.ts` (RN-PRG-18), `suggest.ts` (`plannedSetsToday: number \| null`, RN-PRG-08) y `messages.ts` (RN-PRG-13) |
| `progression` (API) | `getSuggestion`, `getSuggestions` y los hooks reciben las series de hoy de cada ejercicio |
| `training` | El puerto pasa a `getPrefill(exerciseId, plannedSets)`; `startWorkout` y `chooseExercise` envían las del ítem |
| `app` | `compose`, `SessionPage` y `TodayPage` pasan `plannedSets`; `plan-seed.json` y su resumen |
| Docs | Contratos de `progression` (los `isPrimary` pasan de 9 a 10) y `training`, spec general §6.1 y `plan.md` |

Pruebas primero (P-5, sin excepciones en `progression`): AC-1, AC-2 y AC-14 en el dominio y en `app` (prellenado y banner), luego los demás. `npm run mutate` al poner el dominio en verde.

## 11. Checklist de la constitución

- [x] **P-1:** los dos remos llevan apoyo de pecho y son `low`; `blocked` y las bajadas por dolor van antes que RN-PRG-08.
- [x] **P-2:** sin cambios de esquema ni de formatos; el respaldo original se conserva intacto.
- [x] **P-3:** sin `[POR DEFINIR]`; §5 y §9 aprobadas.
- [x] **P-4:** las series de hoy llegan por el puerto y las API públicas.
- [x] **P-5:** pruebas primero, sin excepciones en `progression`.
- [x] **P-6:** sin controles nuevos.
- [x] **P-7:** una comparación, una lista de pasos y un dato; lo configurable espera a la 014.
- [x] **P-8:** textos en español, código en inglés; el respaldo se valida con Zod.
