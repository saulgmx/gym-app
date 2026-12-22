# Plan técnico: Ajustes

**Spec:** `specs/014-ajustes/spec.md` · **Estado:** Aprobado (22-dic-2026) · **Fecha:** 22-dic-2026

## 1. Resumen de la solución

Cada módulo guarda lo suyo: `progression` añade los pasos a la fila que ya tiene, `health` estrena `healthSettings` y `data`, `dataMeta`. Las sugerencias, las alertas y el deload ya reciben los pasos y el umbral como parámetros, así que basta con leerlos de la base en lugar de las constantes. Borrar todo reutiliza el camino de restaurar: `data` escribe en cada puerto el contenido de una instalación nueva. La UI añade dos secciones y dos hojas a Ajustes, un diálogo y un aviso en "Hoy".

## 2. Módulos afectados

| Módulo | Cambio | ¿Cambia el contrato? |
|---|---|---|
| `progression` | RN-PRG-27 en `domain/steps.ts`; `steps` en `progressionSettings`; `getSteps`, `moveStep`, `useSteps`; `DataPort` v2 | Sí: §2 a §4, §6, §6.5 |
| `health` | `healthSettings`; `getPainThreshold`, `setPainThreshold`, `usePainThreshold`; `getPainSummary` con el umbral guardado; `DataPort` v2 | Sí: §2 a §4, RN-HLT-17, 21 y 23 |
| `data` | `dataMeta`; `recordExport`, `getBackupStatus`, `prepareWipe`, `wipeAll`, `useBackupStatus` | Sí: §2, §3, §5, RN-DAT-06 y 07 |
| `training` | `initialData` y dos campos en `current()` | Sí: decisión 44 |
| `plan` | `seedSnapshot`, extraído de `ensureSeeded` | Sí: §4 y decisión 29 |
| `shared` | `DataPort.initialData`, dos campos en `LocalFacts`, `localDateOf` | Sí: §2 |
| `app` | Base v5; `compose` (seed como `initialData` de `plan`); Ajustes; `BackupNotice` en "Hoy" | `architecture.md` §7.3 |

## 3. Cambios de contrato

Escritos con este plan, antes del código, con su entrada en Decisiones: `progression.md` (18), `health.md` (21), `data.md` (10), `plan.md` (29), `training.md` (44), además de `shared.md` §2 y `architecture.md` §7.3. También se corrige `spec.md` (RF-42, 50 y 51; §6.1, §6.2 y §7.2).

## 4. Datos

- **Base v5:** `healthSettings: 'id'` y `dataMeta: 'id'`, sin `upgrade`.
- **Trampa:** `app/db.ts` arma las versiones 3 y 4 con `healthStores`. Si la tabla nueva entrara ahí, cambiaría versiones ya publicadas y Dexie no vería diferencia entre la 4 y la 5, con el riesgo de que no cree la tabla en un teléfono que ya tiene la 4. Por eso va en `healthSettingsStores`, que solo usa la versión 5. La prueba de migración abre una base v4 creada con el esquema literal de `v0.7.0`, no con las constantes del código.
- **`progressionSettings`** gana `steps?` sin cambio de esquema.
- **Respaldo:** `progression` y `health` pasan a la versión 2 y leen la 1. `plan` y `training` siguen en la 1, y `schemaVersion` también. `dataMeta` no viaja.
- **`v0.7.0` no puede restaurar un respaldo nuevo:** lo rechaza por versión, como está previsto (RN-DAT-02).

## 5. Flujo

```mermaid
sequenceDiagram
  participant S as Ajustes
  participant D as data
  participant P as DataPorts
  S->>D: prepareWipe()
  D->>P: current(), exportData() y describe()
  D-->>S: { completedWorkouts, doneSets } o workout-in-progress
  opt "Descargar respaldo antes"
    S->>D: exportAll()
    S->>S: deliverFile() → shared | downloaded | cancelled
    S->>D: recordExport(exportedAt), salvo cancelled
  end
  S->>D: wipeAll()
  D->>P: initialData() (plan: el seed con startDate)
  D->>P: transacción rw: current() otra vez, importData(inicial) en orden, dataMeta vacía
  D-->>S: ok → las pantallas se actualizan con useLiveQuery
```

## 6. Decisiones

1. **`moveStep(paso, 'up' | 'down')` en vez de guardar un valor.** Con dos toques rápidos en +, la pantalla aún muestra el valor viejo y guardaría dos veces lo mismo. Moviendo al vecino dentro de la transacción no se pierde ninguno, y la UI no puede pedir un paso inválido.
2. **Borrar con `initialData()` e `importData`,** no con un `wipe` por módulo. No añade otro camino de escritura y hereda la transacción única y las pruebas de restaurar. Descartado: `db.delete()` y recargar la página, porque no es atómico con la siembra y otra pestaña abierta lo bloquea.
3. **El seed llega por `compose`:** `{ ...planned.dataPort, initialData }`, donde `initialData` usa `planned.seedSnapshot(seed)` y lanza si el seed no es válido. `data` sigue sin conocer `plan` (P-4) y la firma de `createPlan` no cambia.
4. **La app avisa del respaldo entregado** con `recordExport`. `exportAll` solo prepara el archivo; quien sabe si se compartió, se descargó o se canceló es `deliverFile`.
5. **Cifras del diálogo con `describe(exportData())`:** lee todo, pero solo al tocar el botón, y no añade campos al puerto. "Hoy" usa `current()`, que lee los workouts y no las series.
6. **Ajustes no se cae si falla una lectura:** `useSteps`, `usePainThreshold` y `useBackupStatus` registran el error y dan `null`. Sin ellos se oculta su parte, y descargar el respaldo sigue disponible (P-2). El umbral, en cambio, no se inventa: si falla su lectura, `getPainSummary` rechaza como hoy (RN-HLT-16).
7. **UI** en `app/pages/settings/`: `TrainingSection`, `StepsSheet`, `ThresholdSheet`, `WipeSection` y `WipeDialog`, sobre `shared/ui/Dialog`. `downloadBackup` (exportar, entregar y registrar) sale de `BackupSection` para usarla también en el diálogo. El estado "ocupado" sube a `SettingsPage`, para que respaldo y borrar se bloqueen entre sí.
8. **Controles:** el umbral usa `input type="radio"`. Los botones − y + usan `aria-disabled` en los extremos, no `disabled`, para no perder el foco al llegar al tope.
9. **"Hoy":** `BackupNotice` usa `Note` neutro debajo de los avisos de dolor y descarga, solo sin sesión en curso. "Hoy" espera a `useBackupStatus`, como a sus demás consultas.

No hace falta un ADR: no hay dependencias nuevas ni cambia la estructura.

## 7. Casos de borde por regla

| Regla | Caso | Resultado esperado |
|---|---|---|
| RN-PRG-27 | (a) En la rejilla | El mismo resultado que antes de la spec 014, con cualquier paso. |
| RN-PRG-27 | (b) Subir fuera de la rejilla | Máquina 45, paso 10 → 50; máquina 14, paso 5 → 15; barra 62 → 62.5; mancuerna 21 → 22. |
| RN-PRG-27 | (c) Bajar fuera de la rejilla | Máquina 45, paso 10 → 40 por rendimiento y por dolor; mancuerna 21 → 20 por rendimiento y 18 por dolor. |
| RN-PRG-27 | (d) El porcentaje gana | Barra 241 → 247.5, como antes. |
| RN-PRG-27 | (e) Mínimo | Mancuerna 0.5 → 0; máquina 5, paso 10 → 0; nunca < 0. |
| RN-PRG-18 | (f) Cerca de 10 kg con pasos grandes | Mancuerna 12 con paso 5 o 10 → 10; desde 12 kg o más, ningún paso baja de 10. |
| RN-PRG-18 | (f′) Entre 10 y 12 kg | Baja como mucho a 10, porque 11 kg no existe con el paso por defecto: 11 → 10 y 9 por dolor; 11.5 → 10 y 10. |
| RN-PRG-18 | (g) Subir desde 10 | Paso 5 → 15; paso 10 → 20; paso 1.25 → 11.25. El paso no cambia nada por debajo de 10. |
| RN-PRG-14 | (h) Escalera | Asistencia en 2.5: −10 → −7.5; lastre en 5: 0 → 5; por dolor, 2 escalones con el paso de cada zona. |
| RN-PRG-28 | (i) Extremos | `moveStep` hacia abajo en 1 o hacia arriba en 10 → sin cambio y sin escribir. |
| RN-PRG-28 | (j) Dos toques rápidos | Cada `moveStep` lee y escribe en su transacción: 2 → 2.5 → 5, sin perder un toque. |
| RN-PRG-28 | (k) Con un deload manual | `moveStep` conserva `manualDeloadFrom`; activar y terminar conservan `steps`. |
| RN-PRG-24 | (l) Respaldo | Versión 1 → sin `steps`; versión 1 con `steps`, un paso de 3, un equipo de más o uno que falta → `progression/invalid-backup`. |
| RN-HLT-23 | (m) Valores | 1, 2 y 3 se guardan; 0, 4, 2.5 y `NaN` → `health/invalid-threshold`, sin escribir. |
| RN-HLT-17 | (n) Umbral guardado | Dolor [2, 2] con umbral 1 → `over_threshold_2x`, `overThresholdTwice: true` y `threshold: 1`; con 3, nada. |
| RN-HLT-21 | (o) Respaldo | Versión 1 → `settings: null`; versión 2 sin `settings`, o con umbral 5 → `health/invalid-backup`. |
| RN-DAT-06 | (p) Límite | 30 días → sin aviso; 31 → aviso. Igual desde la primera sesión, si nunca hubo respaldo. |
| RN-DAT-06 | (q) Medianoche y zona horaria | Cuenta el día escrito en `lastExportAt`, con su offset, contra `today`; no horas transcurridas. |
| RN-DAT-06 | (r) Fecha futura | `daysSince: 0`, sin aviso. |
| RN-DAT-06 | (s) Sin respaldo ni sesiones `completed` | `reminder: null`; las `discarded` y la `in_progress` no cuentan. |
| RN-DAT-06 | (t) `newerSessions` | Compara `finishedAt` con `compareInstants`; un `completed` sin `finishedAt` (dato tolerado) se ignora. |
| RN-DAT-06 | (u) Restaurar | No toca `dataMeta`. |
| RN-DAT-07 | (v) Orden y contenido | Después de borrar, exportar da lo mismo que una instalación nueva del mismo día, salvo `exportedAt`. |
| RN-DAT-07 | (w) Fallo a la mitad | Un `importData` que lanza → la promesa rechaza y todas las tablas, `dataMeta` incluida, quedan igual. |
| RN-DAT-07 | (x) Sesión en curso | `prepareWipe` y `wipeAll` → `data/workout-in-progress`; `wipeAll` lo comprueba dentro de la transacción. |
| RN-DAT-07 | (y) Puerto sin `initialData` | Lanza antes de abrir la transacción. |
| RN-DAT-07 | (z) Lunes y domingo | `startDate` = el lunes de la semana de `today` (RN-PLN-13): el domingo 27-dic da el 21; el lunes 4-ene, el 4. |

## 8. Estrategia de pruebas

Pruebas primero (P-5), sin excepciones en `progression` y `health`. Stryker cubre `progression/domain`.

| Criterio o regla | Tipo de prueba | Archivo |
|---|---|---|
| RN-PRG-27, 18, 14; AC-5 a AC-8 | Unitaria (dominio) | `modules/progression/__tests__/steps.test.ts` |
| RN-PRG-28, AC-1, 2, 4, 9; casos (i) a (k) | Integración (servicio con Dexie) | `modules/progression/__tests__/progression.test.ts` |
| RN-PRG-24, RN-HLT-21, AC-35 | Puerto | `modules/{progression,health}/__tests__/data-port.test.ts` |
| RN-HLT-23, 17; AC-10, 13 a 15 | Servicio | `modules/health/__tests__/health-service.test.ts` |
| AC-11, AC-12 | Integración entre módulos | `app/__tests__/compose.test.ts` |
| RN-DAT-06, 07; AC-16 a 18, 27, 29; casos (p) a (y) | Servicio con puertos falsos | `modules/data/__tests__/data-service.test.ts` |
| AC-26, 31, 33, 34; caso (z) | Integración con módulos reales | `app/__tests__/wipe.test.ts`, `backup-roundtrip.test.ts` |
| AC-32 (v4 → v5 con datos) | Integración | `app/__tests__/db.test.ts` |
| `seedSnapshot`, `localDateOf`, `current()` de `training` | Unitaria e integración | pruebas de cada módulo |
| AC-3, 19, 20, 24, 25, 28, 30; "una cosa a la vez" | Componente | `app/__tests__/settings-page.test.tsx` |
| AC-19, 21 a 23 | Componente | `app/__tests__/today-page.test.tsx` |
| Cambiar un paso y verlo en la sesión; borrar y restaurar; axe y 320 px (AC-36) | E2E (Chromium y WebKit) | `tests/e2e/settings.spec.ts` |
| AC-36 en el iPhone, AC-37 sin conexión | Manual | `tasks.md` |
| Texto del umbral (spec, decisión 3) | Dueño del producto con su traumatólogo, antes de publicar | `tasks.md` |

Las pruebas actuales que fijan el paso fuera de la rejilla (por ejemplo, 21 → 24, 21 → 18, 11 → 14 y 9.5 → 8) cambian con RN-PRG-27, en el commit en rojo.

## 9. Riesgos

- **Borrar es irreversible.** Mitigación: transacción única, prueba con un fallo a la mitad, respaldo ofrecido antes y foco en "Cancelar".
- **RN-PRG-27 cambia sugerencias con los pasos por defecto,** solo con pesos fuera de la rejilla. Se anota en `CHANGELOG.md`.
- **Migración con otra pestaña abierta:** Dexie espera a que se cierre, como en las versiones anteriores.
- **Presupuesto:** 187.44 kB de 200. Calculo entre 3 y 5 kB más; se mide en cada punto de control. Si no cabe, Ajustes se carga aparte, como "Progreso".
- **Fecha:** publicarla antes del 4-ene-2027 no es un requisito. Si no llega, el reinicio se hace reinstalando, como dice `handoff.md`.

## 10. Checklist de la constitución

- [x] **P-1:** umbral de 1 a 3 en el servicio y al importar; bandas y bloqueos no dependen de él; RN-PRG-27 no sube más de lo necesario; borrar vuelve a cargar el seed validado, sin ejercicios `high`.
- [x] **P-2:** cada toque se guarda en su transacción; v5 con prueba desde el esquema publicado; respaldos v1 aceptados; borrar es todo o nada y pide confirmación.
- [x] **P-3:** reglas y casos en los contratos antes del código.
- [x] **P-4:** cada tabla tiene un dueño; `data` solo ve puertos; `compose` conecta el seed.
- [x] **P-5:** dominio puro, pruebas primero y Stryker en `progression`.
- [x] **P-6:** 44 px, axe, "Hoy" sin saltos y bundle medido.
- [x] **P-7:** sin dependencias, sin `wipe` por módulo y sin campos nuevos para las cifras del diálogo.
- [x] **P-8:** respaldos validados con Zod; textos en español.
