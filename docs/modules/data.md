# Contrato del módulo `data`

**Depende de:** `shared` · **Lo usan:** `app`

## 1. Responsabilidad

Exportar e importar todos los datos (JSON) y exportar las series a CSV (RF-40, spec 008). Recuerda cuándo se hizo el último respaldo (RF-42) y borra todo (RF-43), desde la spec 014. No conoce los módulos: trabaja con los `DataPort` que `app/compose.ts` le registra.

## 2. Datos propios

| Tabla | Clave | Contenido |
|---|---|---|
| `dataMeta` | `id` (`'singleton'`) | `lastExportAt: Instant`, el `exportedAt` del último respaldo entregado (RN-DAT-06) |

Llega con la spec 014 (base v5; `dataStores`). No tiene `DataPort`: no viaja en el respaldo, restaurar no la toca y borrar todo la vacía.

## 3. Contrato `DataPort`

La interfaz vive en `shared/kernel/data-port.ts` (no en `data`), porque cada módulo la implementa y ningún módulo puede importar `data`.

```ts
export interface DataPort<T = unknown> {
  name: string;                         // 'plan', 'training', 'health', 'progression' (spec 011); más adelante 'app'
  version: number;                      // versión del formato de exportación de este módulo
  order: number;                        // orden de importación: plan 10, training 20, health 30, progression 35, app 40
  tables: string[];                     // tablas Dexie que toca (para la transacción única)
  exportData(): Promise<T>;             // filas tal como están guardadas
  validate(raw: unknown, fromVersion: number): Result<T>;   // migra y valida con Zod y las reglas del módulo
  describe(data: T): DataDescription;   // pura: facts de la vista previa y referencias (provides/requires)
  current(): Promise<LocalFacts>;       // estado local; solo lecturas Dexie, también dentro de la transacción
  importData(data: T): Promise<void>;   // vacía sus tablas y escribe las del archivo; dentro de la transacción
  seriesRows?(): Promise<SeriesRow[]>;  // solo training (RN-TRN-31): filas del CSV, ya en el orden de RN-DAT-14
  initialData?(): T;                    // contenido de una instalación nueva (RN-DAT-07, spec 014)
  missingData?: T;                      // contenido de un archivo que no trae el módulo (RN-DAT-02 paso 4); solo progression (spec 011)
}
```

`ImportFacts`, `LocalFacts`, `DataDescription` y `SeriesRow` están en [`shared.md`](shared.md) §2. Ningún puerto ve los datos de otro: las referencias entre módulos (RN-DAT-11) se cruzan en `data` con `describe`.

En la spec 007 hay tres puertos: `plan`, `training` y `health`. La spec 011 añade el de `progression` (`progressionSettings`, RN-PRG-24), con `missingData`, para que los respaldos anteriores, que no lo traen, se sigan restaurando. El de `app` (`uiPreferences`) entra cuando tenga datos.

## 4. Formato de exportación

```json
{
  "app": "gym-app",
  "schemaVersion": 1,
  "exportedAt": "2026-11-19T22:30:00-06:00",
  "modules": {
    "plan":     { "version": 1, "data": { "exercises": [], "program": {}, "blocks": [], "templates": [] } },
    "training": { "version": 1, "data": { "workouts": [], "sets": [] } },
    "health":   { "version": 1, "data": { "painEntries": [] } }
  }
}
```

- JSON con sangría de 2 espacios. Nombre: `gym-respaldo-<LocalDate de hoy>.json`, tipo `application/json`.
- `modules` tiene exactamente un elemento por puerto registrado, en orden de `order`. Cada `data` lo define su contrato: RN-PLN-29 (el formato del seed con `program.startDate`), RN-TRN-30 y RN-HLT-21; las filas son los objetos del dominio tal como están guardados.
- **CSV de series** (RF-40, spec 008, RN-DAT-14): una fila por serie hecha de cada sesión `completed`, para abrir en una hoja de cálculo; no se importa. Ejemplo (las líneas terminan en CRLF y el archivo empieza con el BOM de UTF-8):

  ```csv
  date,week,session,exercise,metric,setNumber,weightKg,reps,rir,isExtra,completedAt
  2026-11-16,1,Full body A,Prensa de piernas,weight,2,100,9,2,false,2026-11-16T18:06:00-06:00
  2026-11-16,1,Full body A,Dead bug,reps,1,,12,1,false,2026-11-16T18:47:00-06:00
  ```

  Nombre `gym-series-v1-<LocalDate de hoy>.csv`, tipo `text/csv`. `v1` es la versión del formato CSV, independiente de `schemaVersion` (ADR-0013).

## 5. API pública (`index.ts`)

```ts
export function createData(deps: { db: Dexie; clock: Clock }): DataApi;

export const dataStores: Record<'dataMeta', string>;   // { dataMeta: 'id' }; desde la base v5 (spec 014)

export type DataErrorCode =
  | 'data/file-too-large' | 'data/not-gym-app-file' | 'data/unsupported-version'
  | 'data/invalid-module-data' | 'data/workout-in-progress';

interface InvalidModuleDataDetails {
  module: string | null;                 // null: el sobre (módulos que faltan o sobran)
  cause: string;                         // código del puerto ('plan/high-risk-exercise'…), 'data/module-mismatch' o 'data/missing-reference'
  details?: unknown;                     // los details del puerto, o { kind, id } de la referencia rota
}

interface DataApi {
  registerDataPort<T>(port: DataPort<T>): void;                     // lanza con un name u order repetido
  exportAll(): Promise<{ filename: string; blob: Blob; exportedAt: Instant }>;   // RF-40, RN-DAT-01, 09
  exportSeriesCsv(): Promise<{ filename: string; blob: Blob }>;     // RF-40, RN-DAT-14 (spec 008)
  previewImport(file: Blob): Promise<Result<PendingImport, DataError>>;   // RF-41, RN-DAT-02, 05, 11, 12, 13
  recordExport(exportedAt: Instant): Promise<void>;                 // RN-DAT-06: la app la llama cuando el respaldo se entregó
  getBackupStatus(today: LocalDate): Promise<BackupStatus>;         // RN-DAT-06
  prepareWipe(): Promise<Result<WipeSummary, DataError>>;           // RN-DAT-07: cifras del diálogo; data/workout-in-progress
  wipeAll(): Promise<Result<void, DataError>>;                      // RN-DAT-07; data/workout-in-progress
}

interface BackupStatus {
  lastExportAt: Instant | null;
  daysSince: number | null;              // días naturales desde lastExportAt, nunca < 0; null sin respaldo
  reminder: 'overdue' | 'never' | null;  // RN-DAT-06
  newerSessions: boolean;                // alguna completed terminó después de lastExportAt; false sin respaldo
}
interface WipeSummary { completedWorkouts: number; doneSets: number }

// useLiveQuery, con `today` de clave. No lanza: registra el error y da null (spec 014 AC-23).
export function useBackupStatus(data: DataApi, today: LocalDate): BackupStatus | null | undefined;

interface PendingImport {
  preview: ImportPreview;
  commit: () => Promise<Result<void, DataError>>;   // RN-DAT-03, 04, 05, 10; una segunda llamada rechaza. Propiedad, no método (se pasa a la UI)
}

interface ImportPreview {                // RN-DAT-13
  exportedAt: Instant;
  schemaVersion: number;
  completedWorkouts: number;
  doneSets: number;                      // series hechas de las sesiones completed
  painEntries: number;
  dateRange: { from: LocalDate; to: LocalDate } | null;   // date de las completed
  hasActiveWorkout: boolean;             // el archivo trae un in_progress
  programStartDate: LocalDate;
  currentCompletedWorkouts: number;      // completed que hay hoy en el dispositivo
}
```

`previewImport` junta los `facts` de `describe` de cada puerto y el `current()` local (spec 007 plan §6.3). Los datos validados viven dentro de `commit`, que no se puede llamar con una vista previa inventada. La transacción sobre las tablas de todos los puertos la abre `data` con `db`. No hay `onImported`: `progression` calcula sus sugerencias al leerlas y no tiene nada que reconstruir (spec 010, decisión 12).

## 6. Reglas de negocio

| ID | Regla | Origen |
|---|---|---|
| RN-DAT-01 | El respaldo JSON incluye siempre `schemaVersion`, `exportedAt` y la versión de cada módulo. El CSV lleva su versión en el nombre (RN-DAT-14). | RNF-09, ADR-0013 |
| RN-DAT-02 | **Revisar un archivo**, en este orden, y el primer fallo gana: tamaño ≤ 10 MB sin leerlo (`data/file-too-large`); JSON válido con `app === 'gym-app'` (`data/not-gym-app-file`); `schemaVersion` y la versión de cada módulo ≤ las actuales (`data/unsupported-version`); el sobre con exactamente los módulos registrados, salvo los que faltan y tienen `missingData`, que toman ese valor; cada parte se migra desde su versión y se valida con su puerto, en orden de `order` (`data/invalid-module-data` con `details.module` y la causa); sin sesión en curso local (`data/workout-in-progress`). Nada se escribe al revisar. | RF-41, RNF-10, spec 007, spec 011 |
| RN-DAT-03 | `commitImport` es todo o nada: una transacción; si un puerto falla, no cambia nada. | P-2 |
| RN-DAT-04 | El orden de importación sigue `order` ascendente. | spec §8.9 |
| RN-DAT-05 | Restaurar no se permite si en el dispositivo hay un workout `in_progress`: se comprueba al revisar y otra vez dentro de la transacción de `commitImport`. Exportar siempre se permite, también con una sesión en curso. | P-2, spec 007 |
| RN-DAT-06 | **Recordatorio de respaldo:** `overdue` si pasaron más de 30 días naturales desde el último respaldo; `never` si no hay ninguno y pasaron más de 30 desde el `date` de la primera sesión `completed`. Cuenta un respaldo JSON compartido o descargado; no cuentan cancelar la hoja de compartir, el CSV ni restaurar. | RF-42, spec 014 |
| RN-DAT-07 | **Borrar todo:** una transacción `rw` sobre las tablas de todos los puertos y `dataMeta`: comprueba RN-DAT-05, escribe en cada puerto su `initialData()` con `importData`, en orden de `order`, y vacía `dataMeta`. Todo o nada. El plan vuelve al seed de la versión instalada, con RN-PLN-13. | RF-43, P-2, spec 014 |
| RN-DAT-08 | Exportar e importar es ida y vuelta exacta: `import(export(db))` produce una base equivalente, y exportarla otra vez da el mismo contenido salvo `exportedAt`: los dos archivos son el mismo valor JSON, aunque el orden de las claves de una fila puede cambiar (al importar, cada fila sale con las claves en el orden del esquema; decisión 5). | CA-6, QS-04 |
| RN-DAT-09 | **Exportar** escribe todas las filas de cada tabla de cada puerto, tal como están guardadas, en un JSON con sangría de 2 espacios. `exportedAt` es `clock.now()`; el nombre es `gym-respaldo-<LocalDate de hoy>.json`. | RF-40, spec 007 |
| RN-DAT-10 | **Restaurar reemplaza todo:** dentro de una transacción `rw` sobre las tablas de todos los puertos, cada puerto vacía sus tablas y escribe las del archivo, en orden de `order`. Las tablas quedan exactamente con el contenido del archivo. | RF-41, spec 007 |
| RN-DAT-11 | **Referencias entre módulos:** un respaldo se rechaza si una serie apunta a un workout que no está, si un ítem de un workout o una serie usa un ejercicio que no está en el plan del archivo, o si una entrada de dolor apunta a un workout que no está. Se valida contra el contenido del archivo, no contra la base local. | P-2, spec 007 |
| RN-DAT-12 | **Datos tolerados:** al validar no se comprueban RN-TRN-27 ni RN-TRN-06: dos `completed` con el mismo `date` y un `completed` sin entrada de dolor se aceptan, como ya los muestra el historial. Lo que la app nunca tolera (dos `in_progress`, dos entradas de dolor por workout, ejercicios `high`) se rechaza. | spec 007 |
| RN-DAT-13 | **Vista previa** (`ImportPreview`): `exportedAt`, `schemaVersion`, sesiones `completed` y sus series hechas, entradas de dolor, rango de `date` de las `completed` (`null` sin ninguna), si trae un workout `in_progress`, `startDate` del programa y las sesiones `completed` que hay hoy en el dispositivo. | RF-41, P-2, spec 007 |
| RN-DAT-14 | **CSV de series:** una fila por serie hecha (`done`) de cada workout `completed`, ordenadas por `date`, luego `startedAt` (`compareInstants`), luego el `order` del ítem y luego `setNumber`. Columnas `date,week,session,exercise,metric,setNumber,weightKg,reps,rir,isExtra,completedAt`: `date` (`LocalDate`), `week` (`programWeek`, vacío si es `null`), `session` (`Workout.name`), `exercise` (nombre actual del ejercicio de la serie en el plan) y `metric` (del ejercicio); `weightKg`, `reps` y `rir` como números con punto decimal sin ceros de más, vacíos si son `null`; `isExtra` `true`/`false`; `completedAt` tal como está guardado. UTF-8 con BOM, separador coma, CRLF al final de cada línea, campos de texto entre comillas solo si llevan coma, comilla, CR o LF (RFC 4180). Nombre `gym-series-v<versión del formato>-<LocalDate de hoy>.csv` (hoy `v1`), tipo `text/csv`. La versión del formato CSV es una constante de `data`, independiente de `schemaVersion`: sube cuando cambian las columnas, su orden o su significado. Solo lectura. | RF-40, ADR-0013, spec 008 |

**Detalle de la revisión** (casos de borde, antes de T3 de la spec 007, decisión 3):

- Las funciones de la revisión son puras y reciben el texto del archivo y los puertos como `{ name, version, optional }` ordenados por `order`, no los puertos enteros; `optional` es `missingData !== undefined` (spec 011).
- **Paso 2, sobre** (forma con Zod, `infrastructure`, ADR-0012): es `data/not-gym-app-file` si el texto no es JSON, si no es un objeto, si `app ≠ 'gym-app'`, si tiene una clave de más, si `schemaVersion` no es entero ≥ 1, si `exportedAt` no es un `Instant` (`instantSchema`), si `modules` no es un objeto o si un módulo no es `{ version: entero ≥ 1, data }`.
- **Paso 3, versiones:** `schemaVersion > 1`, o la versión de un módulo **registrado** mayor que la de su puerto → `data/unsupported-version` con `details: { module: string | null, version, supported }` (`module: null` para `schemaVersion`). Un módulo no registrado no se mira aquí: lo atrapa el paso 4.
- **Paso 4, módulos:** si las claves de `modules` no son exactamente los puertos registrados → `data/invalid-module-data` con `module: null`, `cause: 'data/module-mismatch'` y `details: { missing, unexpected }` (nombres, en orden de puertos y del archivo). Un puerto `optional` que falta no cuenta en `missing`: el paso 5 usa su `missingData` como si viniera en la versión actual del puerto, y pasa por `validate`, `describe` e `importData` en su lugar del orden. Si la clave está y su contenido es inválido, es `data/invalid-module-data` como siempre (caso (n) del plan de la spec 011).
- **Paso 6, referencias:** se devuelve la primera rota: en orden de puertos, luego por tipo en el orden de su `requires` y luego por ID en el orden del arreglo. Un puerto puede ofrecer lo que él mismo requiere. Un tipo que nadie ofrece está roto.
- **Vista previa:** cada cifra la aporta un solo puerto (una clave con valor distinto de `undefined`). Si dos la aportan, o si falta `programStartDate`, `buildPreview` lanza: es un error de composición. `currentCompletedWorkouts` sale de `LocalFacts` (0 si nadie la da). `hasActiveWorkout` de la vista previa es el del archivo; el local solo decide el paso 7.

**Detalle del servicio** (casos de borde, antes de T11 de la spec 007, decisión 4):

- **Puertos:** `registerDataPort` lanza con un `name` o un `order` repetido; se pueden registrar en cualquier orden y se usan ordenados por `order`. Sin puertos, `exportAll` y `previewImport` lanzan (error de composición).
- **Exportar:** una transacción `r` sobre la unión de las tablas de todos los puertos; JSON con sangría de 2 y un salto de línea al final; `Blob` de tipo `application/json`; `exportedAt = clock.now()` y el nombre con `clock.today()`.
- **Leer el archivo:** `size ≤ 10 × 1024 × 1024` bytes pasa (un byte más no) y se lee con `file.text()`. Si la lectura falla, la promesa rechaza (ADR-0010).
- **Fallos que son bugs:** si un `validate` o un `importData` lanza, la promesa rechaza; no es un `Result`. En `commit()`, eso aborta la transacción y no cambia nada.
- **`commit()`:** una transacción `rw` sobre la unión de las tablas; dentro, `current()` de cada puerto (solo RN-DAT-05: cualquier otro cambio desde la vista previa da igual, porque se reemplaza todo) e `importData` en orden. Se puede llamar una sola vez: la segunda llamada rechaza, también si la primera no ha terminado.

**Detalle del CSV** (spec 008 plan §3 y §6.5):

- **`exportSeriesCsv`:** usa el único puerto con `seriesRows`; ninguno o más de uno lanza (error de composición). No abre transacción: el puerto lee lo suyo. Si el puerto rechaza, la promesa rechaza (ADR-0010). `Blob` de tipo `text/csv`.
- **Dominio puro** (`domain/csv.ts`): `CSV_VERSION = 1`; `CSV_COLUMNS` con las claves de `SeriesRow` en el orden de RN-DAT-14 (una prueba de tipos exige que sean exactamente esas); `seriesCsv(rows)` = `'﻿'` + encabezados + una línea por fila, cada una con `\r\n`; `csvFilename(today)` = `gym-series-v${CSV_VERSION}-${today}.csv`.
- **Campos:** `null` → vacío; número → `String(n)` (`62.5`, `100`, `-20`; `-0` da `0`); `boolean` → `true`/`false`; texto tal cual, o entre comillas con las comillas duplicadas si lleva `,`, `"`, CR o LF.

**Detalle del recordatorio y de borrar todo** (plan de la spec 014 §7):

- **Días:** `daysBetween(localDateOf(lastExportAt), today)`; el día 30 no avisa y el 31 sí. Un respaldo con fecha futura cuenta como 0 días.
- **Primera sesión y última terminada:** salen de `LocalFacts` (`firstCompletedDate`, `lastFinishedAt`), que da el puerto de `training`.
- **`recordExport`** reemplaza la fecha. Si falla, el respaldo ya está entregado: la app lo registra y el recordatorio sigue.
- **`prepareWipe`:** `describe(await exportData()).facts` de cada puerto, sin campos nuevos; con un workout `in_progress`, `data/workout-in-progress`. Solo lee al tocar el botón.
- **`wipeAll`:** los `initialData()` se calculan antes de abrir la transacción. Un puerto sin `initialData` lanza sin tocar nada (error de composición). Si un puerto falla, la promesa rechaza y no cambia nada.

## 7. Errores

`data/file-too-large`, `data/not-gym-app-file` (no es JSON o el sobre no tiene la forma de §4), `data/unsupported-version`, `data/invalid-module-data` (`InvalidModuleDataDetails`: `module`, `cause` y los `details` del puerto, por ejemplo `plan/high-risk-exercise`), `data/workout-in-progress`.

Un fallo de la base al leer o escribir no es un `Result`: la promesa rechaza y lo muestra el aviso genérico (ADR-0010), como RN-TRN-18 y RN-HLT-16.

## 8. Pruebas

- QS-04: base con datos de prueba → exportar → base vacía → importar → comparación profunda (RN-DAT-08).
- Import con `training` inválido → nada cambia (ni siquiera `plan`) (RN-DAT-03).
- Un puerto que lanza a mitad de `commit()` → nada cambia.
- Cada error de RN-DAT-02 en su orden, con un archivo que falla en dos puntos a la vez.
- Referencias rotas (RN-DAT-11) y datos tolerados (RN-DAT-12).
- `schemaVersion` o versión de módulo mayor que la actual → `data/unsupported-version`. La migración desde una versión anterior se prueba cuando exista una versión 2.

## 9. Trazabilidad

RF-40 (JSON y CSV), RF-41, RF-42, RF-43 (spec 014), RNF-09, RNF-10, CA-6, ADR-0013.

## 10. Decisiones (19-nov-2026)

1. **Spec 007, respaldo (contrato v1.1):** el contrato se recorta a lo que entra en la spec 007: sin `dataMeta`, `exportCsv`, `wipeAll` ni `getBackupStatus`; tres puertos (`plan`, `training`, `health`); RN-DAT-02 y 05 sin `[PROPUESTO]` (10 MB; restaurar bloqueado con una sesión en curso, exportar siempre); restaurar reemplaza todo (RN-DAT-10); referencias entre módulos validadas sobre el archivo (RN-DAT-11); datos tolerados (RN-DAT-12); vista previa (RN-DAT-13). Las firmas exactas las fija el plan técnico.
2. **Plan de la spec 007 (contrato v1.2):** `DataPort` gana `describe` y `current` y pierde `wipe`; `createData({ db, clock })` sin `TransactionRunner`, `DataDb` ni `onImported`; `previewImport` devuelve un `PendingImport` con `commit()` en lugar de `commitImport(preview)`; `registerDataPort` lanza con un nombre u orden repetido; el plan va como `program` (RN-PLN-29); `InvalidModuleDataDetails`. Orden de la revisión: spec 007 plan §6.9.
3. **Casos de borde de la revisión, antes de T3 de la spec 007 (contrato v1.3, 19-nov-2026):** entradas de las funciones puras, qué es un sobre inválido, `details` de versiones y de módulos que faltan o sobran (`data/module-mismatch`), orden de la primera referencia rota, y que `buildPreview` lance si dos puertos aportan la misma cifra (§6, "Detalle de la revisión"). El sobre se valida con Zod en `infrastructure` (ADR-0012), como el esquema del seed; versiones, módulos, referencias y vista previa son dominio.
4. **Casos de borde del servicio, antes de T11 de la spec 007 (contrato v1.4, 19-nov-2026):** registro y orden de los puertos, sin puertos lanza, transacciones sobre la unión de tablas, formato del archivo, límite exacto de 10 MB, lectura solo con `file.text()` (en jsdom `new Response(file)` da `"[object File]"`, así que no sirve de respaldo), fallos de puertos como rechazo y `commit()` de una sola vez (§6, "Detalle del servicio").
5. **Ida y vuelta por contenido, durante T13 de la spec 007 (contrato v1.5, 19-nov-2026):** al importar, Zod construye cada fila en el orden de su esquema, así que una fila cuyo `finishedAt` se añadió al cerrar (la última clave) vuelve con `finishedAt` junto a `startedAt`. Los datos son idénticos; el texto no. RN-DAT-08 compara el contenido (el valor JSON sin `exportedAt`), no el texto. Se descartaron devolver el JSON crudo en `validate` (ignoraría en silencio un futuro valor por defecto o transformación del esquema) y ordenar las claves al exportar (código en cada exportación solo para el texto). Una segunda ida y vuelta ya da el mismo texto.
6. **Spec 008, CSV de series (contrato v1.6, 20-nov-2026):** RN-DAT-14 fija el contenido, el orden y el formato del CSV, que reemplaza el borrador de columnas de §4 (sin `workoutId`; con `week`, `session` y `metric`; el nombre del ejercicio en lugar de su ID). La versión del formato va en el nombre del archivo (ADR-0013, constitución v1.1). La firma en la API (`exportCsv` o similar) y quién arma las filas (`csv?()` de `training` o un cruce en `data`) los fija el plan técnico; hasta entonces `csv?()` de §3 es un borrador.
7. **Plan de la spec 008 (contrato v1.7, 20-nov-2026):** `training` da las filas tipadas (`SeriesRow` del kernel, por `DataPort.seriesRows?()`, que reemplaza el borrador `csv?()`; RN-TRN-31) y `data` escribe el archivo con funciones puras (`domain/csv.ts`) en `exportSeriesCsv()`. Las columnas, su orden y `CSV_VERSION` viven juntos en `data`, y un cambio de `SeriesRow` obliga a revisarlos. Se descartaron que `training` lo hiciera todo (formato y versión fuera de `data`) y que lo armara `app`.
8. **Fin de la numeración (21-nov-2026):** el contrato deja de llevar número de versión (último: v1.7); el historial es git (`docs/README.md`, "Versiones y registro de cambios"; retro X-1).
9. **Plan de la spec 011 (14-dic-2026):** `DataPort` gana `missingData?`, y RN-DAT-02 acepta que falte un módulo que lo declare: el puerto nuevo de `progression` (orden 35) no rompe los respaldos anteriores (spec 011 AC-25). Es opcional por puerto: `plan`, `training` y `health` no lo declaran, así que un archivo sin ellos sigue siendo `data/module-mismatch` y nunca borra el historial (P-2). Se descartaron aceptar cualquier módulo que falte y subir la versión del sobre con una migración del archivo.
10. **Plan de la spec 014 (22-dic-2026):** vuelven RN-DAT-06 y RN-DAT-07, con `dataMeta` (base v5), `recordExport`, `getBackupStatus`, `prepareWipe`, `wipeAll` y `useBackupStatus`. Borrar no usa un `wipe` por módulo: escribe `initialData()` con el `importData` que ya existe y está probado. `exportAll` devuelve también `exportedAt`, y es la app la que avisa con `recordExport`, porque solo ella sabe si el archivo se entregó. Sale `data/wrong-confirmation`: se confirma con un botón. `LocalFacts` gana `firstCompletedDate` y `lastFinishedAt`.
