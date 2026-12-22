# Spec, plan y tareas: Revisión del plan de entrenamiento

**ID:** 010c · **Estado:** Aprobada (21-dic-2026) · **Fecha:** 21-dic-2026
**Requerimientos cubiertos:** RF-01 · **Fase:** 4 (spec §13), revisión de `docs/plan.md` antes del reinicio del 4-ene-2027
**Fuente de diseño:** sin tablero propio; reutiliza las pantallas actuales sin cambios
**Vía ligera** (`docs/README.md`): sin reglas `RN-*` nuevas, sin cambio de esquema ni de formato, sin ADR ni dependencias, sin pantalla nueva y sin tocar `progression` ni `health`

# Spec

## 1. Problema y objetivo

Con RN-PLN-27, 9 de las 11 sesiones pasaban de 62 min (Push y Full body B, unos 75) y la meta es de unos 60. En el bloque 3, Legs juntaba prensa y hack squat, y el core bajaba a 3 series por semana. En el bloque 1, el pecho y el cuádriceps superaban a la espalda y a los isquios. Además, faltaban alternativas para entrenar en otros gimnasios.

Objetivo: sesiones de 70 min como máximo, un solo ejercicio pesado de pierna a dos piernas por sesión, volumen equilibrado y alternativas en los ejercicios que las admiten.

## 2. Alcance

- **Incluye:** `docs/plan.md`, `plan-seed.json`, su resumen y las pruebas que dependen del seed.
- **No incluye:** el redondeo de series de la descarga (RN-PLN-05: 3 × 0.5 → 2), la duración de los ejercicios por lado (RN-PLN-27 cuenta un solo lado), un RIR por ejercicio (el mínimo de prensa y hack va en la nota) ni cambios de calendario, bloques o factores.

## 3. Criterios de aceptación

| ID | Dado | Cuando | Entonces |
|---|---|---|---|
| AC-1 | Una instalación nueva | Se carga el seed | Las 11 plantillas son las de `docs/plan.md`, con 39 ejercicios y 10 `isPrimary` |
| AC-2 | El catálogo | Comparo los ID | "Curl femoral" conserva su ID como "Curl femoral acostado"; ningún ID anterior desaparece; hay dos ejercicios nuevos (§4) |
| AC-3 | Las 5 plantillas de antes con curl femoral y Full body B | Miro el ítem | El sentado es el principal y el acostado, la alternativa |
| AC-4 | Cualquier plantilla | Cuento prensa de piernas y hack squat como principales | Hay uno como máximo, y su nota dice "RIR 2 como mínimo" |
| AC-5 | Cualquier plantilla con todas sus series | Calculo la duración (RN-PLN-27) | Entre 55 y 70 min en pantalla |
| AC-6 | Una semana normal | Sumo las series directas | Bloque 1: pecho = espalda (10-11) e isquios 6. Bloque 2: 10, 11 y 7. Bloque 3: 14, 15 y 7 |
| AC-7 | El catálogo y todas las opciones de cada sesión | Reviso el riesgo | Ningún `high` (P-1, `training-safety.test.ts`) |

Sustituye, solo en los valores del seed, a la spec 001 AC-11 (nombre del curl) y a la spec 003 AC-5 y AC-6 (duración de Push y Full body B).

## 4. Lista exacta de cambios

**Catálogo** (37 → 39 ejercicios)

| Ejercicio | ID | Cambio |
|---|---|---|
| Curl femoral acostado | `01a1e960-d604-7a1e-9518-47742058fcb6` | Antes "Curl femoral". Mismo ID: el historial es de esa máquina |
| Curl femoral sentado | `01a1e960-d604-7c35-a6e2-91b7f04d3c58` | **Nuevo.** Isquios, máquina, peso, `low`, descanso 60-90 s |
| Press de pecho en máquina | `01a1e960-d611-7e49-b1d7-3f8a62c05e94` | **Nuevo.** Pecho, máquina, peso, `low`, descanso 120-180 s; no es `isPrimary`, como los fondos a los que sustituye |

**Plantillas** (series y repeticiones; "alt." = alternativa nueva)

| Plantilla | Cambios |
|---|---|
| Full body A | Prensa: alt. hack squat. Curl femoral → sentado, alt. acostado |
| Full body B | Press inclinado 3 → 2, alt. máquina. Remo 3 → 4. Patada 3 → 2. **Añade** curl femoral sentado 2 × 10-12, alt. acostado. **Quita** press de hombro. Fondos: alt. press de pecho en máquina. Talones 3 → 2, alt. pantorrilla sentado |
| Torso A | Press de banca: alt. mancuernas. Press de hombro 3 → 2, alt. máquina. Fondos: alt. press de pecho en máquina |
| Pierna A | Prensa: alt. hack squat. Curl femoral → sentado 3 → 4, alt. acostado. Patada: alt. máquina de glúteo. Talones: alt. pantorrilla sentado. Plancha 2 → 3 |
| Torso B | Press inclinado: alt. máquina. Jalón: alt. dominadas. Remo en polea baja 3 → 2, alt. remo en máquina. Tríceps sobre la cabeza: alt. cuerda |
| Pierna B | Hack squat: alt. prensa. Prensa a una pierna 3 → 2. Curl femoral → sentado, alt. acostado. Pantorrilla sentado: alt. talones |
| Push | Press inclinado: alt. máquina. Fondos: alt. press de pecho en máquina. **Quita** press de hombro |
| Pull | **Quita** remo en polea baja. **Añade** pallof press 2 × 10-12 por lado |
| Legs | Prensa: alt. hack squat. **Quita** hack squat. Curl femoral → sentado, 3-4 → 4, alt. acostado. Extensión 2-3 → 3. Talones: alt. pantorrilla sentado. **Añade** plancha 2 × 30-45 s |
| Upper | Press de hombro: mancuernas como principal y máquina como alternativa (antes, solo máquina). Curl en banco inclinado → elevaciones laterales 2 × 12-15. Tríceps sobre la cabeza: alt. cuerda |
| Lower | Prensa 3 × 10-12 → hack squat 3 × 8-12, alt. prensa. Prensa a una pierna 3 → 2. Curl femoral → sentado, alt. acostado. Pantorrilla sentado: alt. talones. Plancha 3 → 2 |

**Notas**

- Prensa y hack squat, en todas: añaden "RIR 2 como mínimo". En Lower: "Con prensa: pies altos o separados. Faja solo si la carga es pesada. RIR 2 como mínimo".
- Curl femoral, en todas: "Acostado: pelvis pegada al banco, sin arquear la lumbar".
- Elevación de talones, en todas: "En calf extension, con la espalda pegada al respaldo, o en prensa. No de pie con carga en los hombros".
- Pantorrilla sentado, en Pierna B y Lower: "Con elevación de talones: en calf extension o en prensa, no de pie con carga en los hombros".
- Pull-over: "Dorsal. Face pull al menos la mitad de las semanas, para el hombro posterior".
- Press de hombro en Upper: "Sentado, con respaldo".

## 5. Decisiones

Aprobadas por el dueño del producto el 21-dic-2026:

1. **Los fondos y la patada de glúteo se quedan en Full body B,** aunque sea la sesión más larga (68 min).
2. **Prensa y hack squat, en días distintos** en el bloque 3: Legs y Lower.
3. **Curl femoral sentado como principal.** En su gimnasio hay una máquina de sentado y dos de acostado; si está ocupada, se cambia en la sesión.
4. **"Elevación de talones" es la máquina calf extension** (piernas casi estiradas) y "Pantorrilla sentado", la de rodillas dobladas.
5. **El 4-ene-2027 la app empieza de cero:** se reinstala con la versión nueva, así que el plan llega con el seed y no con un respaldo corregido. Sustituye al paso de datos de la spec 010b §7 y a su T14.
6. **Tríceps sin series directas en el bloque 1:** trabaja en la banca, el press inclinado y los fondos.

## 6. Casos límite

- **App ya instalada:** no cambia (RN-PLN-14). Si al final no se empieza de cero, estos cambios van en un respaldo corregido. En ese caso, las series de "Elevación de talones" ya registradas se hicieron en la máquina de "Pantorrilla sentado" y habría que moverlas.
- **Reinstalar antes del 4-ene-2027:** el programa empezaría el lunes anterior (RN-PLN-13).
- **Un ejercicio por sesión** (RN-PLN-15 (i)): prensa y hack squat son alternativas uno del otro solo donde el otro no es un ítem.

# Plan

- **Módulos:** solo `app/seed` y pruebas. Sin cambios de contrato, API, tablas ni eventos.
- **Riesgo:** pruebas que usan nombres, posiciones o duraciones del seed; se actualizan sin cambiar lo que comprueban.
- **Constitución:** P-1, sin `high`, menos carga lumbar por sesión y prueba sobre todas las opciones; P-2, ningún ID existente cambia; P-3, sin `[POR DEFINIR]`; P-5, pruebas en rojo antes del seed; P-7, sin código nuevo; P-8, el seed se valida con Zod. P-4 y P-6: no aplican.

# Tareas

| # | Tarea | Módulo / capa | Verificación | Cubre | Resp. | Estado |
|---|---|---|---|---|---|---|
| T1 | `docs/plan.md` y esta spec | docs | Revisión | — | C | ☑ |
| T2 | Pruebas del seed: resumen a mano desde `docs/plan.md`, AC-1 a AC-6 y duraciones | `app/seed` | En rojo | AC-1 a 6 | C | ☐ |
| T3 | `plan-seed.json`, y las pruebas de `app` y E2E que usan sus valores | `app/seed`, `app` | T2 y `training-safety` en verde; suite, lint y tipos | AC-1 a 7 | C | ☐ |
| T4 | `specs/README.md`, `handoff.md` y `CHANGELOG.md`, después de fusionar `docs/record-v0.6.0`, que toca los mismos archivos | docs | — | — | C | ☐ |
| T5 | Publicar antes del 4-ene-2027 y reinstalar la app ese lunes | — | "Semana 1 de 15" y Full body A | AC-1 | C y U | ☐ |
