# Plan técnico: Un cambio a la vez y pasos de mancuerna

**Spec:** `specs/010b-un-cambio-a-la-vez/spec.md` · **Estado:** Aprobado (21-dic-2026) · **Fecha:** 21-dic-2026

## 1. Resumen de la solución

El dominio de `progression` recibe un dato más, las series planificadas de hoy, y con él mantiene el peso cuando la sesión añade series (RN-PRG-08). Los pasos de mancuerna pasan a una función propia (RN-PRG-18). El dato viaja por el puerto `SuggestionProvider` (prellenado) y por la API y los hooks de `progression` (banner y "Hoy subes"). El catálogo corrige el remo y añade su variante en máquina. Sin cambios de esquema, respaldo, CSV ni UI.

## 2. Módulos afectados

| Módulo | Cambio | ¿Cambia el contrato? |
|---|---|---|
| `progression` | Dominio (`steps.ts`, `suggest.ts`, `messages.ts`, `types.ts`), firmas de `getSuggestion`, `getSuggestions` y sus hooks | Sí: `modules/progression.md` §2, §3, §4, §6, §6.1, §6.4 (nueva), §7 y §9 |
| `training` | `getPrefill(exerciseId, plannedSets)`; `chooseExercise` lee el ítem antes de pedir la sugerencia | Sí: `modules/training.md` §4, RN-TRN-02, 13 y 16, y decisiones |
| `plan` | Ninguno: el código no cambia y RN-PLN-11 ya cubre la alternativa | No |
| `app` | `plan-seed.json` y su resumen; `compose`, `SessionPage` y `TodayPage` pasan las series de hoy | No |

## 3. Cambios de contrato

Escritos en esta rama, antes del código:

- **`progression.md`:** RN-PRG-08 y 18 nuevas; RN-PRG-10, 11 y 13 cambian; `plannedSetsToday` en `suggest`; `SuggestionRequest` en la API; casos de borde en §6.4; decisión 17.
- **`training.md`:** el puerto con `plannedSets`; decisión 43.
- **`spec.md` §6.1:** los pasos de mancuerna y la regla de un cambio a la vez.
- **`docs/plan.md`:** el remo con mancuernas, o en máquina, en sus 4 plantillas. Es el origen del seed.

RF-50 (`spec.md` §4) sigue diciendo "mancuernas 2": describe los incrementos configurables, y la spec 014 decidirá cómo conviven con RN-PRG-18.

## 4. Datos

- Sin tablas, índices ni versión nueva de Dexie. `DataPort.version` y el CSV no cambian.
- **Seed:** el remo actual conserva su ID y cambia `name` y `equipment`. El remo en máquina lleva el ID `01a1e960-d614-7846-83c2-5c38e0cacb1d`: UUIDv7 con la misma marca de tiempo que el actual, así que `listExercises` (por `id`) lo pone justo después y "Progreso" los lista juntos. El catálogo pasa de 36 a 37 ejercicios y los `isPrimary`, de 9 a 10.
- **iPhone:** respaldo corregido con un script fuera del repo (spec §7), que usa ese mismo ID.

## 5. Flujo

```mermaid
sequenceDiagram
  participant S as app: SessionPage
  participant T as training
  participant C as app: compose
  participant P as progression
  participant D as dominio: suggest

  Note over T: startWorkout: plannedSets de cada plannedItem
  T->>C: getPrefill(id, plannedSets)
  C->>P: getPrefill(id, plannedSets)
  P->>D: suggest({ …, plannedSetsToday })
  D-->>T: peso (hold, RN-PRG-08)
  Note over T: chooseExercise: plannedSets del ítem que cambia
  S->>P: useSuggestion(progression, id, item.plannedSets)
  P-->>S: la misma sugerencia, para el banner
```

"Hoy" hace lo mismo en lote: `useSuggestions(progression, [{ exerciseId, plannedSets }])` con `today.plannedItems`, que ya traen el deload aplicado (RN-PRG-23).

## 6. Decisiones

1. **`plannedSets` es obligatorio** en la API y en los hooks (`number | null`), no opcional: si alguien lo olvida, falla `tsc`. Con un opcional, el banner y el prellenado podrían discrepar sin aviso. `null` queda para lecturas sin sesión asociada (spec §8).
2. **Un objeto por ejercicio** en `getSuggestions` (`SuggestionRequest`), en vez de dos listas paralelas que se puedan desalinear.
3. **Prellenado y banner usan la misma fuente:** el `plannedSets` del ítem. Las series extra que se añaden hoy no cambian la sugerencia a media sesión.
4. **`chooseExercise` lee el workout antes de pedir la sugerencia.** El `plannedSets` del ítem es una instantánea que no cambia, así que leerlo fuera de la transacción es seguro. Descartado: que la página lo pase como parámetro, porque `training` ya tiene el dato.
5. **Los pasos de mancuerna son constantes de `steps.ts`,** no un campo de `ProgressionSteps`: nadie los configura todavía (P-7). `incrementsKg.dumbbell` sigue en 2 y vale desde 10 kg.
6. **RN-PRG-08 se evalúa dentro de la rama de RN-PRG-06,** después de comprobar que tocaba subir. Es lo mismo que "antes que 06" en la precedencia, sin repetir su condición.
7. **Las extra cuentan en el mensaje solo si llegaron al tope con al menos el peso de la sesión**. Aprobado por el dueño del producto el 21-dic-2026. Precisa RN-PRG-13: con 1 × 12 a 14 kg y una extra de 12 a 8 kg, "hiciste 2 × 12 con 14 kg" sería falso. No cambia ningún AC de la spec.

## 7. Casos de borde por regla

| Regla | Caso | Resultado esperado |
|---|---|---|
| RN-PRG-08 | (a) Hoy más series que las hechas, y tocaba subir | `hold`, `ruleId` RN-PRG-08, mismo `w`, `targetReps` = el rango de la sesión evaluada, `targetRir` `null` |
| RN-PRG-08 | (b) Las mismas o menos | `increase` (AC-2, AC-4) |
| RN-PRG-08 | (c) Extras de la última vez | Cuentan todas las hechas, con cualquier peso y reps: 1 + 1 extra, hoy 2 → `increase` (AC-14); hoy 3 → `hold`, "de 2 a 3" |
| RN-PRG-08 | (d) `plannedSetsToday: null` | No aplica: `increase` |
| RN-PRG-08 | (e) No se cumple RN-PRG-06 (faltan reps, RIR 0 o RIR sin anotar) | El `hold` de siempre, con su texto y RN-PRG-07 |
| RN-PRG-08 | (f) Dolor, bajo rendimiento, deload, alarma, `high` o sin historial | Gana la regla anterior: 00 a 05 no miran las series de hoy (AC-5, AC-6) |
| RN-PRG-08 | (g) Métricas `reps` y `time` | No aplica: `add_rep` aunque haya más series (spec §2) |
| RN-PRG-08 | (h) `history[0]` solo con extras | Se compara con la sesión válida que se evalúa, no con `history[0]` |
| RN-PRG-08 | (i) Escalera | Nombra la zona: "Mantén 10 kg de asistencia.", "Sigue sin asistencia.", "Mantén 5 kg de lastre." |
| RN-PRG-18 | (j) Subir desde menos de 10 | El siguiente entero: 0 → 1, 5 → 6, 5.5 → 6, 9 → 10, 9.5 → 10 |
| RN-PRG-18 | (k) Subir desde 10 o más | RN-PRG-10 con paso 2, como hoy: 10 → 12, 20 → 22. Un 11 escrito a mano (no existe esa mancuerna) → 14 |
| RN-PRG-18 | (l) Bajar desde menos de 12 | RN-PRG-11 con paso 1: 10 → 9 y 9; 11 → 10 por rendimiento y 9 por dolor; 11.5 → 10 y 10. Nunca da 11 |
| RN-PRG-18 | (m) Bajar desde 12 o más | RN-PRG-11 con paso 2, como hoy: 12 → 10, 14 → 12 |
| RN-PRG-18 | (n) Mínimo | 1 → 0 y 0.5 → 0; con 0, `hold` en 0 (RN-PRG-11, como hoy) |
| RN-PRG-18 | (o) Otro equipo por debajo de 10 kg | Sin cambios: máquina 5 → 10, barra 5 → 7.5, polea 5 → 7.5 |
| RN-PRG-13 | (p) `N` | Contadas + extras con `reps ≥ max` y peso ≥ `w` (§6.7). `M` = la menor rep de esas mismas series |
| RN-PRG-13 | (q) Extra por debajo del tope o con menos peso | Fuera del mensaje; sí cuenta para (c) |
| API | (r) El mismo ID dos veces en `getSuggestions` | Se lee una vez y vale la primera petición. En una plantilla no pasa (RN-PLN-15 (i)) |
| Hooks | (s) Cambian las series con los mismos ejercicios (empieza o termina un deload) | La clave incluye las series: vuelve a consultar y no muestra el resultado anterior |
| RN-TRN-13 | (t) `chooseExercise` con un workout que no existe | `training/workout-not-found`, sin pedir sugerencia |
| RN-TRN-13 | (u) `fromExerciseId` que no es de ningún ítem | Lanza, como hoy (es un bug), sin pedir sugerencia |

## 8. Estrategia de pruebas

| Criterio o regla | Tipo de prueba | Archivo |
|---|---|---|
| RN-PRG-18, (j) a (o); la tabla de la spec §5 completa | Unitaria (dominio) | `modules/progression/__tests__/steps.test.ts` |
| RN-PRG-08 y 13, (a) a (i), (p) y (q); AC-1 a 6, 8, 14 a 16 | Unitaria (dominio) | `modules/progression/__tests__/suggest.test.ts`, `messages.test.ts` |
| RN-PRG-00 con cualquier `plannedSetsToday` | Propiedad (dominio) | `modules/progression/__tests__/safety.test.ts` |
| Las series de hoy llegan al dominio; (r) | Servicio | `modules/progression/__tests__/progression.test.ts` |
| Puerto con `plannedSets`; (t) y (u) | Servicio | `modules/training/__tests__/training-service.test.ts` |
| (s) | Hook | `app/__tests__/progression-hooks.test.tsx` |
| AC-1 a 5, 9, 10, 11 y 14: prellenado y banner juntos | Integración (seed y módulos reales) | `app/__tests__/session-suggestion.test.tsx` |
| AC-7 | Integración | `app/__tests__/today-rises.test.tsx` |
| AC-12 | Seed real | `app/seed/__tests__/plan-seed.test.ts` y su resumen |
| AC-13 | Integración: respaldo con el catálogo anterior, corregido como en la spec §7 y restaurado | `app/__tests__/backup-roundtrip.test.ts` |

- **Días de prueba:** el seed da los casos sin datos artificiales. Full body B cae el miércoles 18-nov (semana 1: remo 2 series, press de hombro 1) y el lunes 23 y viernes 27-nov (semana 2: 3 y 2).
- **Stryker** (`npm run mutate`) al poner el dominio en verde.
- **Sin E2E nuevo:** no hay pantalla ni flujo nuevo, y la integración usa los módulos y el seed reales. Los existentes se corren completos, porque cambian "Hoy" y la sesión.

## 9. Riesgos

- **Pruebas que cambian de resultado:** las que cuentan 36 ejercicios, las 3 filas del remo en `series-csv.test.ts` y las llamadas con la firma anterior. Cualquier otra que se ponga roja se revisa antes de tocarla.
- **El iPhone sigue con el catálogo viejo hasta restaurar el respaldo:** el remo sube de 5 en 5, pero RN-PRG-08 ya actúa con la versión nueva.
- **Una sesión empezada antes de actualizar** conserva su prellenado, mientras que el banner usa la regla nueva. Se resuelve sola al cerrarla.
- **El `hold` de RN-PRG-07 cita las series de la última vez:** "Mantén 14 kg hasta llegar a 2 × 12" aunque hoy toquen 3. Ya era así y la spec no lo cambia.
- **Presupuesto:** 187.01 kB de 200; se espera menos de 1 kB más.

## 10. Checklist de la constitución

- [x] **P-1:** los dos remos son `low` y con apoyo de pecho; RN-PRG-08 solo sustituye una subida; 00 a 05 van antes.
- [x] **P-2:** sin cambios de esquema ni de formato; AC-13 prueba que el respaldo corregido conserva las sesiones.
- [x] **P-3:** contratos actualizados antes del código; §6.7 confirmada.
- [x] **P-4:** las series de hoy llegan por el puerto y las API públicas; sin dependencias nuevas.
- [x] **P-5:** dominio puro; cada tarea con comportamiento tiene su rojo antes. Sin excepciones en `progression`.
- [x] **P-6:** sin controles nuevos.
- [x] **P-7:** sin ajustes, tablas, E2E ni ADR nuevos.
- [x] **P-8:** textos en español; el respaldo se valida con Zod, como siempre.
