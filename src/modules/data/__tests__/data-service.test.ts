import 'fake-indexeddb/auto';
import Dexie, { type Transaction } from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  err,
  fixedClock,
  ok,
  type DataDescription,
  type DataPort,
  type ID,
  type Instant,
  type LocalDate,
  type LocalFacts,
  type SeriesRow,
} from '@/shared/kernel';
import { createData, dataStores } from '..';
import { csvFilename, seriesCsv } from '../domain/csv';

// RN-DAT-01 to 07, 09, 10, 14 (contract v1.7, §6 "Detalle del servicio"): data's service over fake
// ports, each with its own table in IndexedDB in memory. The real ports are tested in their
// modules; the round trip with them lives in app (T13).

const clock = fixedClock('2026-11-19T22:30:00-06:00');
const MB10 = 10 * 1024 * 1024;

interface Row {
  id: string;
  ref?: string;
}
interface Rows {
  rows: Row[];
}

const opened: Dexie[] = [];

function openDb(): Dexie {
  const db = new Dexie(crypto.randomUUID());
  db.version(1).stores({
    planRows: 'id',
    trainingRows: 'id',
    active: 'id',
    healthRows: 'id',
    extraRows: 'id',
    ...dataStores,
  });
  opened.push(db);
  return db;
}

afterEach(async () => {
  vi.restoreAllMocks();
  const names = opened.map((db) => db.name);
  for (const db of opened.splice(0)) db.close();
  await Promise.all(names.map((name) => Dexie.delete(name)));
});

const calls: string[] = [];

// Dexie types currentTransaction as always present; outside a transaction it is null.
function transactionSeen(): { mode: string | undefined; stores: string[] } {
  const tx = Dexie.currentTransaction as Transaction | null;
  return { mode: tx?.mode, stores: tx ? [...tx.storeNames].sort() : [] };
}

/**
 * A port over one table. Its rows provide `kind` ids and require `ref` ids of `needs`.
 * `local` adds a table whose rows mean "a session in progress on this device".
 */
function fakePort(
  db: Dexie,
  opts: {
    name: string;
    order: number;
    table: string;
    kind?: string;
    needs?: string;
    facts?: (rows: Row[]) => DataDescription['facts'];
    local?: boolean;
  },
): DataPort<Rows> {
  const table = db.table<Row, string>(opts.table);
  const active = db.table<Row, string>('active');
  return {
    name: opts.name,
    version: 1,
    order: opts.order,
    tables: opts.local ? [opts.table, 'active'] : [opts.table],
    exportData: async () => ({ rows: await table.toArray() }),
    validate(raw) {
      const rows = (raw as { rows?: unknown } | null)?.rows;
      if (!Array.isArray(rows)) {
        return err({ code: `${opts.name}/invalid`, message: 'no rows', details: { why: 'rows' } });
      }
      return ok({ rows: rows as Row[] });
    },
    describe: ({ rows }) => ({
      facts: opts.facts?.(rows) ?? {},
      provides: opts.kind ? { [opts.kind]: rows.map((r) => r.id as ID) } : {},
      requires: opts.needs
        ? { [opts.needs]: rows.flatMap((r) => (r.ref ? [r.ref as ID] : [])) }
        : {},
    }),
    current: async (): Promise<LocalFacts> =>
      opts.local ? { hasActiveWorkout: (await active.count()) > 0 } : {},
    async importData({ rows }) {
      calls.push(opts.name);
      await table.clear();
      await table.bulkAdd(rows);
    },
  };
}

function setup() {
  calls.length = 0;
  const db = openDb();
  const data = createData({ db, clock });
  const plan = fakePort(db, {
    name: 'plan',
    order: 10,
    table: 'planRows',
    kind: 'exercise',
    facts: () => ({ programStartDate: '2026-11-16' as never }),
  });
  const training = fakePort(db, {
    name: 'training',
    order: 20,
    table: 'trainingRows',
    kind: 'workout',
    needs: 'exercise',
    facts: (rows) => ({ completedWorkouts: rows.length }),
    local: true,
  });
  const health = fakePort(db, {
    name: 'health',
    order: 30,
    table: 'healthRows',
    needs: 'workout',
    facts: (rows) => ({ painEntries: rows.length }),
  });
  // Registered out of order on purpose: they are used by `order`.
  data.registerDataPort(health);
  data.registerDataPort(plan);
  data.registerDataPort(training);
  return { db, data, ports: { plan, training, health } };
}

const fileModules = () => ({
  plan: { version: 1, data: { rows: [{ id: 'ex-1' }, { id: 'ex-2' }] } },
  training: { version: 1, data: { rows: [{ id: 'w-1', ref: 'ex-1' }] } },
  health: { version: 1, data: { rows: [{ id: 'p-1', ref: 'w-1' }] } },
});

const backup = (overrides: Record<string, unknown> = {}) => ({
  app: 'gym-app',
  schemaVersion: 1,
  exportedAt: '2026-11-18T08:00:00-06:00',
  modules: fileModules(),
  ...overrides,
});

const fileOf = (value: unknown) =>
  new File([typeof value === 'string' ? value : JSON.stringify(value)], 'gym-respaldo.json', {
    type: 'application/json',
  });

async function dump(db: Dexie) {
  const names = ['planRows', 'trainingRows', 'healthRows'];
  const rows = await Promise.all(names.map((n) => db.table(n).toArray()));
  return Object.fromEntries(names.map((n, i) => [n, rows[i]]));
}

async function seedDevice(db: Dexie) {
  await db.table('planRows').bulkAdd([{ id: 'old-ex' }]);
  await db.table('trainingRows').bulkAdd([{ id: 'old-w', ref: 'old-ex' }]);
  await db.table('healthRows').bulkAdd([{ id: 'old-p', ref: 'old-w' }]);
}

async function pending(data: ReturnType<typeof createData>, value: unknown = backup()) {
  const result = await data.previewImport(fileOf(value));
  if (!result.ok) throw new Error(`expected a preview, got ${result.error.code}`);
  return result.value;
}

describe('registerDataPort', () => {
  it('RN-DAT-04: un nombre repetido lanza', () => {
    const { db, data } = setup();
    expect(() => {
      data.registerDataPort(fakePort(db, { name: 'plan', order: 99, table: 'planRows' }));
    }).toThrow(/plan/);
  });

  it('RN-DAT-04: un order repetido lanza', () => {
    const { db, data } = setup();
    expect(() => {
      data.registerDataPort(fakePort(db, { name: 'other', order: 20, table: 'planRows' }));
    }).toThrow(/20/);
  });

  it('sin puertos, exportAll y previewImport lanzan (error de composición)', async () => {
    const data = createData({ db: openDb(), clock });
    await expect(data.exportAll()).rejects.toThrow(/port/i);
    await expect(data.previewImport(fileOf(backup()))).rejects.toThrow(/port/i);
  });
});

describe('exportAll', () => {
  it('RN-DAT-06: devuelve el mismo exportedAt que lleva el archivo, sin registrarlo', async () => {
    const { db, data } = setup();
    const { blob, exportedAt } = await data.exportAll();
    expect(exportedAt).toBe('2026-11-19T22:30:00-06:00');
    expect(JSON.parse(await blob.text())).toMatchObject({ exportedAt });
    expect(await db.table('dataMeta').count()).toBe(0);
  });

  it('RN-DAT-09: nombre con la fecha de hoy y tipo application/json', async () => {
    const { data } = setup();
    const { filename, blob } = await data.exportAll();
    expect(filename).toBe('gym-respaldo-2026-11-19.json');
    expect(blob.type).toBe('application/json');
  });

  it('RN-DAT-01, 09: sobre en orden, módulos en orden de order con su versión y sus filas', async () => {
    const { db, data } = setup();
    await seedDevice(db);
    const text = await (await data.exportAll()).blob.text();
    const parsed = JSON.parse(text) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual(['app', 'schemaVersion', 'exportedAt', 'modules']);
    expect(parsed).toEqual({
      app: 'gym-app',
      schemaVersion: 1,
      exportedAt: '2026-11-19T22:30:00-06:00',
      modules: {
        plan: { version: 1, data: { rows: [{ id: 'old-ex' }] } },
        training: { version: 1, data: { rows: [{ id: 'old-w', ref: 'old-ex' }] } },
        health: { version: 1, data: { rows: [{ id: 'old-p', ref: 'old-w' }] } },
      },
    });
    expect(Object.keys(parsed.modules as object)).toEqual(['plan', 'training', 'health']);
  });

  it('RN-DAT-09: sangría de 2 espacios y salto de línea al final (AC-12)', async () => {
    const { data } = setup();
    const text = await (await data.exportAll()).blob.text();
    expect(text).toBe(`${JSON.stringify(JSON.parse(text), null, 2)}\n`);
  });

  it('RN-DAT-09: lee todo en una transacción de lectura sobre la unión de las tablas', async () => {
    const { data, ports } = setup();
    const seen: { mode: string | undefined; stores: string[] }[] = [];
    for (const port of Object.values(ports)) {
      const original = port.exportData.bind(port);
      port.exportData = () => {
        seen.push(transactionSeen());
        return original();
      };
    }
    await data.exportAll();
    const union = ['active', 'healthRows', 'planRows', 'trainingRows'];
    expect(seen).toEqual([
      { mode: 'readonly', stores: union },
      { mode: 'readonly', stores: union },
      { mode: 'readonly', stores: union },
    ]);
  });
});

describe('previewImport', () => {
  it('RN-DAT-13: un respaldo válido da la vista previa y valida cada parte con su versión', async () => {
    const { db, data, ports } = setup();
    await seedDevice(db);
    const validate = vi.spyOn(ports.training, 'validate');
    const { preview } = await pending(data);
    expect(validate).toHaveBeenCalledWith(fileModules().training.data, 1);
    expect(preview).toEqual({
      exportedAt: '2026-11-18T08:00:00-06:00',
      schemaVersion: 1,
      completedWorkouts: 1,
      doneSets: 0,
      painEntries: 1,
      dateRange: null,
      hasActiveWorkout: false,
      programStartDate: '2026-11-16',
      currentCompletedWorkouts: 0,
    });
  });

  it('RN-DAT-02: revisar no escribe nada', async () => {
    const { db, data } = setup();
    await seedDevice(db);
    const before = await dump(db);
    await pending(data);
    expect(await dump(db)).toEqual(before);
  });

  it('RN-DAT-02 (paso 1): más de 10 MB → data/file-too-large sin leer el archivo (AC-29)', async () => {
    const { data } = setup();
    const big = new File([new Uint8Array(MB10 + 1)], 'grande.json');
    const text = vi.spyOn(big, 'text');
    const result = await data.previewImport(big);
    expect(!result.ok && result.error.code).toBe('data/file-too-large');
    expect(text).not.toHaveBeenCalled();
  });

  it('RN-DAT-02 (paso 1): exactamente 10 MB pasa el tamaño (y falla después, en el JSON)', async () => {
    const { data } = setup();
    const result = await data.previewImport(new File([' '.repeat(MB10)], 'justo.json'));
    expect(!result.ok && result.error.code).toBe('data/not-gym-app-file');
  });

  it('RN-DAT-02 (pasos 2 a 4): no es JSON, versión más nueva, módulos que no cuadran', async () => {
    const { data } = setup();
    const code = async (value: unknown) => {
      const result = await data.previewImport(fileOf(value));
      return !result.ok && result.error.code;
    };
    expect(await code('no es json')).toBe('data/not-gym-app-file');
    expect(await code(backup({ schemaVersion: 2 }))).toBe('data/unsupported-version');
    const { plan, training } = fileModules();
    const twoModules = { plan, training };
    expect(await code(backup({ modules: twoModules }))).toBe('data/invalid-module-data');
  });

  it('RN-DAT-02 (paso 5): un puerto que rechaza → invalid-module-data con su módulo, su código y sus details', async () => {
    const { data } = setup();
    const modules = { ...fileModules(), training: { version: 1, data: { nope: true } } };
    const result = await data.previewImport(fileOf(backup({ modules })));
    expect(!result.ok && result.error).toMatchObject({
      code: 'data/invalid-module-data',
      details: { module: 'training', cause: 'training/invalid', details: { why: 'rows' } },
    });
  });

  it('RN-DAT-11 (paso 6): una referencia rota → invalid-module-data con data/missing-reference', async () => {
    const { data } = setup();
    const modules = {
      ...fileModules(),
      health: { version: 1, data: { rows: [{ id: 'p-1', ref: 'w-9' }] } },
    };
    const result = await data.previewImport(fileOf(backup({ modules })));
    expect(!result.ok && result.error).toMatchObject({
      code: 'data/invalid-module-data',
      details: {
        module: 'health',
        cause: 'data/missing-reference',
        details: { kind: 'workout', id: 'w-9' },
      },
    });
  });

  it('RN-DAT-05 (paso 7): una sesión en curso en el dispositivo → data/workout-in-progress (AC-33)', async () => {
    const { db, data } = setup();
    await db.table('active').add({ id: 'running' });
    const result = await data.previewImport(fileOf(backup()));
    expect(!result.ok && result.error.code).toBe('data/workout-in-progress');
  });

  it('RN-DAT-02: con un puerto que rechaza y una sesión en curso gana el paso 5', async () => {
    const { db, data } = setup();
    await db.table('active').add({ id: 'running' });
    const modules = { ...fileModules(), plan: { version: 1, data: {} } };
    const result = await data.previewImport(fileOf(backup({ modules })));
    expect(!result.ok && result.error).toMatchObject({ details: { module: 'plan' } });
  });

  it('RN-DAT-02: con un puerto que rechaza después y una referencia rota antes, gana el puerto (paso 5 antes que 6)', async () => {
    const { data } = setup();
    const modules = {
      ...fileModules(),
      training: { version: 1, data: { rows: [{ id: 'w-1', ref: 'ex-9' }] } },
      health: { version: 1, data: {} },
    };
    const result = await data.previewImport(fileOf(backup({ modules })));
    expect(!result.ok && result.error).toMatchObject({ details: { cause: 'health/invalid' } });
  });

  it('un validate que lanza (bug) rechaza la promesa', async () => {
    const { data, ports } = setup();
    vi.spyOn(ports.plan, 'validate').mockImplementation(() => {
      throw new Error('bug in plan');
    });
    await expect(data.previewImport(fileOf(backup()))).rejects.toThrow('bug in plan');
  });
});

describe('missingData (RN-DAT-02 paso 4, caso (n), spec 011)', () => {
  /** setup() plus an optional port at order 25, between training and health, with version 2. */
  function setupWithOptional(missingRows: Row[] = [{ id: 'default' }]) {
    const base = setup();
    const port = fakePort(base.db, {
      name: 'extra',
      order: 25,
      table: 'extraRows',
      needs: 'workout',
    });
    const extra: DataPort<Rows> = { ...port, version: 2, missingData: { rows: missingRows } };
    const validate = vi.spyOn(extra, 'validate');
    const describeSpy = vi.spyOn(extra, 'describe');
    base.data.registerDataPort(extra);
    return { ...base, extra, validate, describe: describeSpy };
  }

  it('RN-DAT-02: un archivo sin el módulo optional se revisa sin error', async () => {
    const { data } = setupWithOptional();
    const result = await data.previewImport(fileOf(backup()));
    expect(result.ok).toBe(true);
  });

  it('RN-DAT-02: missingData pasa por validate con la versión actual del puerto', async () => {
    const { data, validate } = setupWithOptional();
    await pending(data);
    expect(validate).toHaveBeenCalledTimes(1);
    expect(validate).toHaveBeenCalledWith({ rows: [{ id: 'default' }] }, 2);
  });

  it('RN-DAT-02: missingData pasa por describe (sus referencias se revisan, paso 6)', async () => {
    const { data, describe: described } = setupWithOptional([{ id: 'x-1', ref: 'w-nope' }]);
    const result = await data.previewImport(fileOf(backup()));
    expect(described).toHaveBeenCalledWith({ rows: [{ id: 'x-1', ref: 'w-nope' }] });
    expect(!result.ok && result.error.details).toEqual({
      module: 'extra',
      cause: 'data/missing-reference',
      details: { kind: 'workout', id: 'w-nope' },
    });
  });

  it('RN-DAT-10: al restaurar, missingData se importa en su lugar del orden y reemplaza lo local', async () => {
    const { db, data } = setupWithOptional();
    await db.table('extraRows').bulkAdd([{ id: 'local' }]);
    const { commit } = await pending(data);

    expect(await commit()).toEqual({ ok: true, value: undefined });
    expect(calls).toEqual(['plan', 'training', 'extra', 'health']);
    expect(await db.table('extraRows').toArray()).toEqual([{ id: 'default' }]);
  });

  it('RN-DAT-02: si el módulo viene, se usa el del archivo y no missingData', async () => {
    const { db, data, validate } = setupWithOptional();
    const modules = { ...fileModules(), extra: { version: 1, data: { rows: [{ id: 'file' }] } } };
    const { commit } = await pending(data, backup({ modules }));
    expect(validate).toHaveBeenCalledWith({ rows: [{ id: 'file' }] }, 1);
    await commit();
    expect(await db.table('extraRows').toArray()).toEqual([{ id: 'file' }]);
  });

  it('RN-DAT-02 (n): el módulo presente e inválido → invalid-module-data, no missingData', async () => {
    const { data } = setupWithOptional();
    const modules = { ...fileModules(), extra: { version: 1, data: {} } };
    const result = await data.previewImport(fileOf(backup({ modules })));
    expect(!result.ok && result.error).toMatchObject({
      code: 'data/invalid-module-data',
      details: { module: 'extra', cause: 'extra/invalid' },
    });
  });

  it('RN-DAT-02 (n): sin un módulo que no declara missingData → module-mismatch, sin el optional', async () => {
    const { data } = setupWithOptional();
    const { plan, health } = fileModules();
    const result = await data.previewImport(fileOf(backup({ modules: { plan, health } })));
    expect(!result.ok && result.error.details).toEqual({
      module: null,
      cause: 'data/module-mismatch',
      details: { missing: ['training'], unexpected: [] },
    });
  });
});

describe('commit', () => {
  it('RN-DAT-04, 10: importa en orden de order y deja exactamente lo del archivo (AC-22)', async () => {
    const { db, data } = setup();
    await seedDevice(db);
    const { commit } = await pending(data);
    calls.length = 0;
    expect(await commit()).toEqual({ ok: true, value: undefined });
    expect(calls).toEqual(['plan', 'training', 'health']);
    expect(await dump(db)).toEqual({
      planRows: [{ id: 'ex-1' }, { id: 'ex-2' }],
      trainingRows: [{ id: 'w-1', ref: 'ex-1' }],
      healthRows: [{ id: 'p-1', ref: 'w-1' }],
    });
  });

  it('RN-DAT-10: todo en una transacción rw sobre la unión de las tablas', async () => {
    const { data, ports } = setup();
    const seen: { mode: string | undefined; stores: string[] }[] = [];
    const original = ports.health.importData.bind(ports.health);
    ports.health.importData = (rows) => {
      seen.push(transactionSeen());
      return original(rows);
    };
    await (await pending(data)).commit();
    expect(seen).toEqual([
      { mode: 'readwrite', stores: ['active', 'healthRows', 'planRows', 'trainingRows'] },
    ]);
  });

  it('RN-DAT-03: un puerto que lanza a mitad no deja nada cambiado, tampoco lo del primero (AC-27)', async () => {
    const { db, data, ports } = setup();
    await seedDevice(db);
    const before = await dump(db);
    const { commit } = await pending(data);
    vi.spyOn(ports.health, 'importData').mockImplementation(() =>
      Promise.reject(new Error('health failed')),
    );
    await expect(commit()).rejects.toThrow('health failed');
    expect(await dump(db)).toEqual(before);
  });

  it('RN-DAT-05: una sesión empezada después de la vista previa → workout-in-progress y nada cambia (AC-28)', async () => {
    const { db, data } = setup();
    await seedDevice(db);
    const before = await dump(db);
    const { commit } = await pending(data);
    await db.table('active').add({ id: 'started-meanwhile' });
    const result = await commit();
    expect(!result.ok && result.error.code).toBe('data/workout-in-progress');
    expect(await dump(db)).toEqual(before);
  });

  it('se puede llamar una sola vez: la segunda rechaza, también si la primera no ha terminado', async () => {
    const { data } = setup();
    const { commit } = await pending(data);
    const first = commit();
    await expect(commit()).rejects.toThrow(/once/);
    await expect(first).resolves.toEqual({ ok: true, value: undefined });
    await expect(commit()).rejects.toThrow(/once/);
  });

  it('un commit que falló tampoco se puede repetir', async () => {
    const { db, data } = setup();
    const { commit } = await pending(data);
    await db.table('active').add({ id: 'running' });
    expect((await commit()).ok).toBe(false);
    await db.table('active').clear();
    await expect(commit()).rejects.toThrow(/once/);
  });
});

// RN-DAT-14 (spec 008, contract v1.7, §6 "exportSeriesCsv"): data writes the file from the rows of
// the only port with seriesRows (training's in the app). The text itself is csv.test.ts's.
describe('exportSeriesCsv', () => {
  const rows: SeriesRow[] = [
    {
      date: '2026-11-16' as LocalDate,
      week: 1,
      session: 'Full body A',
      exercise: 'Prensa de piernas',
      metric: 'weight',
      setNumber: 2,
      weightKg: 100,
      reps: 9,
      rir: 2,
      isExtra: false,
      completedAt: '2026-11-16T18:06:00-06:00' as Instant,
    },
    {
      date: '2026-11-16' as LocalDate,
      week: 1,
      session: 'Full body A',
      exercise: 'Jalón al pecho',
      metric: 'weight',
      setNumber: 1,
      weightKg: -20,
      reps: 8,
      rir: null,
      isExtra: false,
      completedAt: null,
    },
  ];

  /** Gives `port` the seriesRows of training, recording the transaction it runs in. */
  function withSeriesRows<T>(
    port: DataPort<T>,
    seriesRows: () => Promise<SeriesRow[]> = () => Promise.resolve(rows),
  ) {
    const seen: { mode: string | undefined; stores: string[] }[] = [];
    port.seriesRows = () => {
      seen.push(transactionSeen());
      return seriesRows();
    };
    return seen;
  }

  // As plain arrays: blob.arrayBuffer() comes from jsdom's realm and TextEncoder from Node's, so two
  // Uint8Array with the same bytes are not toEqual. blob.text() would drop the BOM.
  const bytes = async (blob: Blob) => [...new Uint8Array(await blob.arrayBuffer())];
  const utf8 = (text: string) => [...new TextEncoder().encode(text)];

  it('sin puertos lanza (error de composición)', async () => {
    const data = createData({ db: openDb(), clock });
    await expect(data.exportSeriesCsv()).rejects.toThrow(/seriesRows/);
  });

  it('ningún puerto con seriesRows lanza (error de composición)', async () => {
    const { data } = setup();
    await expect(data.exportSeriesCsv()).rejects.toThrow(/seriesRows/);
  });

  it('dos puertos con seriesRows lanza, sin leer ninguno', async () => {
    const { data, ports } = setup();
    const first = withSeriesRows(ports.plan);
    const second = withSeriesRows(ports.training);
    await expect(data.exportSeriesCsv()).rejects.toThrow(/seriesRows/);
    expect([...first, ...second]).toEqual([]);
  });

  it('usa el único puerto con seriesRows, aunque no sea el primero por order', async () => {
    const { data, ports } = setup();
    const seen = withSeriesRows(ports.health);
    await data.exportSeriesCsv();
    expect(seen).toHaveLength(1);
  });

  it('ADR-0010: si el puerto rechaza, rechaza con el mismo error', async () => {
    const { data, ports } = setup();
    const boom = new Error('training read failed');
    withSeriesRows(ports.training, () => Promise.reject(boom));
    await expect(data.exportSeriesCsv()).rejects.toBe(boom);
  });

  it('AC-2: nombre gym-series-v1-<hoy>.csv con la fecha local de hoy y tipo text/csv', async () => {
    const { data, ports } = setup();
    withSeriesRows(ports.training);
    const { filename, blob } = await data.exportSeriesCsv();
    expect(filename).toBe(`gym-series-v1-2026-11-19.csv`);
    expect(filename).toBe(csvFilename(clock.today()));
    expect(blob.type).toBe('text/csv');
  });

  it('AC-8: los bytes son el texto de seriesCsv en UTF-8, empezando por el BOM (EF BB BF)', async () => {
    const { data, ports } = setup();
    withSeriesRows(ports.training);
    const actual = await bytes((await data.exportSeriesCsv()).blob);
    expect(actual.slice(0, 3)).toEqual([0xef, 0xbb, 0xbf]);
    expect(actual).toEqual(utf8(seriesCsv(rows)));
  });

  it('AC-23: sin filas, el archivo trae el BOM y solo los encabezados', async () => {
    const { data, ports } = setup();
    withSeriesRows(ports.training, () => Promise.resolve([]));
    const actual = await bytes((await data.exportSeriesCsv()).blob);
    expect(actual).toEqual(utf8(seriesCsv([])));
  });

  it('no abre transacción: el puerto lee lo suyo (plan §6.3)', async () => {
    const { data, ports } = setup();
    const seen = withSeriesRows(ports.training);
    await data.exportSeriesCsv();
    expect(seen).toEqual([{ mode: undefined, stores: [] }]);
  });

  it('AC-26: no cambia ninguna tabla', async () => {
    const { db, data, ports } = setup();
    await seedDevice(db);
    withSeriesRows(ports.training);
    const before = await dump(db);
    await data.exportSeriesCsv();
    expect(await dump(db)).toEqual(before);
  });
});

// RN-DAT-06 (spec 014 plan §7, cases (p) to (u)). Today is Tuesday 2026-12-22, as in the spec.
describe('getBackupStatus y recordExport', () => {
  const today = '2026-12-22' as LocalDate;
  const instant = (s: string) => s as Instant;

  function setupWithFacts(facts: Partial<LocalFacts> = {}) {
    const base = setup();
    base.ports.training.current = () =>
      Promise.resolve({
        completedWorkouts: 0,
        hasActiveWorkout: false,
        firstCompletedDate: null,
        lastFinishedAt: null,
        ...facts,
      });
    return base;
  }

  it.each([
    ['2026-11-22T12:00:00-06:00', 30, null],
    ['2026-11-21T12:00:00-06:00', 31, 'overdue'],
  ])('(p) AC-16: último respaldo el %s → %i días, %s', async (at, daysSince, reminder) => {
    const { data } = setupWithFacts();
    await data.recordExport(instant(at));
    expect(await data.getBackupStatus(today)).toEqual({
      lastExportAt: at,
      daysSince,
      reminder,
      newerSessions: false,
    });
  });

  it.each([
    ['2026-11-22', null],
    ['2026-11-21', 'never'],
  ])('(p) AC-17: sin respaldo y primera sesión el %s → %s', async (first, reminder) => {
    const { data } = setupWithFacts({
      firstCompletedDate: first as LocalDate,
      lastFinishedAt: instant('2026-12-20T18:52:00-06:00'),
    });
    expect(await data.getBackupStatus(today)).toEqual({
      lastExportAt: null,
      daysSince: null,
      reminder,
      newerSessions: false,
    });
  });

  it('con un respaldo reciente no importa que la primera sesión sea antigua', async () => {
    const { data } = setupWithFacts({ firstCompletedDate: '2026-01-05' as LocalDate });
    await data.recordExport(instant('2026-12-01T12:00:00-06:00'));
    expect(await data.getBackupStatus(today)).toMatchObject({ daysSince: 21, reminder: null });
  });

  it.each([
    // Barely 30 days in hours, but the 31st calendar day.
    ['2026-11-21T23:59:00-06:00', 31, 'overdue'],
    // The 22nd where it was written, although it is still the 21st in UTC.
    ['2026-11-22T00:30:00+09:00', 30, null],
    // The 21st where it was written, although it is already the 22nd in UTC.
    ['2026-11-21T23:30:00-06:00', 31, 'overdue'],
  ])('(q) %s: cuenta el día escrito, no las horas → %i, %s', async (at, daysSince, reminder) => {
    const { data } = setupWithFacts();
    await data.recordExport(instant(at));
    expect(await data.getBackupStatus(today)).toMatchObject({ daysSince, reminder });
  });

  it('(r) una fecha futura cuenta como hecha hoy', async () => {
    const { data } = setupWithFacts();
    await data.recordExport(instant('2027-03-01T12:00:00-06:00'));
    expect(await data.getBackupStatus(today)).toMatchObject({ daysSince: 0, reminder: null });
  });

  it('(s) AC-18: sin respaldo ni sesiones cerradas, sin aviso', async () => {
    const { data } = setupWithFacts();
    expect(await data.getBackupStatus(today)).toEqual({
      lastExportAt: null,
      daysSince: null,
      reminder: null,
      newerSessions: false,
    });
  });

  it('(s) sin ningún puerto que dé las fechas, tampoco hay aviso', async () => {
    const { data } = setup();
    expect(await data.getBackupStatus(today)).toMatchObject({ reminder: null });
  });

  it.each([
    // 22:30 at -06:00 is 04:30Z; the backup at 23:00 -05:00 is 04:00Z.
    ['2026-12-20T22:30:00-06:00', true],
    ['2026-12-20T21:30:00-06:00', false],
    ['2026-12-20T22:00:00-06:00', false], // the same moment is not after
  ])('(t) newerSessions compara instantes: sesión cerrada a las %s → %s', async (at, newer) => {
    const { data } = setupWithFacts({ lastFinishedAt: instant(at) });
    await data.recordExport(instant('2026-12-20T23:00:00-05:00'));
    expect(await data.getBackupStatus(today)).toMatchObject({ newerSessions: newer });
  });

  it('recordExport reemplaza la fecha: queda una sola fila', async () => {
    const { db, data } = setupWithFacts();
    await data.recordExport(instant('2026-11-01T12:00:00-06:00'));
    await data.recordExport(instant('2026-12-22T09:00:00-06:00'));
    expect(await db.table('dataMeta').toArray()).toEqual([
      { id: 'singleton', lastExportAt: '2026-12-22T09:00:00-06:00' },
    ]);
  });

  it('(u) AC-20: restaurar no toca la fecha del último respaldo', async () => {
    const { db, data } = setup();
    await data.recordExport(instant('2026-11-01T12:00:00-06:00'));
    const before = await db.table('dataMeta').toArray();
    expect((await (await pending(data)).commit()).ok).toBe(true);
    expect(await db.table('dataMeta').toArray()).toEqual(before);
  });

  it('un fallo al leer rechaza (ADR-0010)', async () => {
    const { data, ports } = setup();
    const boom = new Error('training read failed');
    ports.training.current = () => Promise.reject(boom);
    await expect(data.getBackupStatus(today)).rejects.toThrow('training read failed');
  });
});

// RN-DAT-07 (spec 014 plan §7, cases (v) to (y)); with the real ports, app/__tests__/wipe.test.ts.
describe('prepareWipe y wipeAll', () => {
  const FRESH = { plan: [{ id: 'seed-ex' }], training: [], health: [] };
  const exportedAt = '2026-11-01T12:00:00-06:00' as Instant;

  /** A device with data and a backup date, whose ports know their fresh content. */
  async function setupWipe() {
    const base = setup();
    for (const name of ['plan', 'training', 'health'] as const) {
      base.ports[name].initialData = () => ({ rows: FRESH[name] });
    }
    await seedDevice(base.db);
    await base.data.recordExport(exportedAt);
    return base;
  }
  const everything = async (db: Dexie) => ({
    ...(await dump(db)),
    dataMeta: await db.table('dataMeta').toArray(),
  });

  it('prepareWipe: las cifras salen de describe, y no escribe', async () => {
    const { db, data, ports } = await setupWipe();
    ports.training.describe = ({ rows }) => ({
      facts: { completedWorkouts: rows.length, doneSets: 12 },
      provides: {},
      requires: {},
    });
    const before = await everything(db);
    expect(await data.prepareWipe()).toEqual({
      ok: true,
      value: { completedWorkouts: 1, doneSets: 12 },
    });
    expect(await everything(db)).toEqual(before);
  });

  it('prepareWipe: 0 si ningún puerto da las cifras', async () => {
    const { data, ports } = await setupWipe();
    ports.training.describe = () => ({ facts: {}, provides: {}, requires: {} });
    expect(await data.prepareWipe()).toEqual({
      ok: true,
      value: { completedWorkouts: 0, doneSets: 0 },
    });
  });

  it('(v) wipeAll escribe el contenido inicial en orden de order y vacía dataMeta', async () => {
    const { db, data } = await setupWipe();
    calls.length = 0;
    expect(await data.wipeAll()).toEqual({ ok: true, value: undefined });
    expect(calls).toEqual(['plan', 'training', 'health']);
    expect(await everything(db)).toEqual({
      planRows: FRESH.plan,
      trainingRows: [],
      healthRows: [],
      dataMeta: [],
    });
  });

  it('(v) una transacción rw sobre todas las tablas y dataMeta; initialData, antes de abrirla', async () => {
    const { data, ports } = await setupWipe();
    const seen: Record<string, ReturnType<typeof transactionSeen>> = {};
    const importData = ports.training.importData.bind(ports.training);
    const current = ports.training.current.bind(ports.training);
    ports.training.importData = (rows) => {
      seen.importData = transactionSeen();
      return importData(rows);
    };
    ports.training.current = () => {
      seen.current = transactionSeen();
      return current();
    };
    ports.health.initialData = () => {
      seen.initialData = transactionSeen();
      return { rows: [] };
    };
    await data.wipeAll();
    const rw = {
      mode: 'readwrite',
      stores: ['active', 'dataMeta', 'healthRows', 'planRows', 'trainingRows'],
    };
    expect(seen).toEqual({
      initialData: { mode: undefined, stores: [] },
      current: rw,
      importData: rw,
    });
  });

  it('(w) AC-27: un puerto que falla a la mitad → rechaza y nada cambia, tampoco dataMeta', async () => {
    const { db, data, ports } = await setupWipe();
    const before = await everything(db);
    ports.health.importData = () => Promise.reject(new Error('health failed'));
    await expect(data.wipeAll()).rejects.toThrow('health failed');
    expect(await everything(db)).toEqual(before);
  });

  it('(w) si lo que falla es vaciar dataMeta, tampoco cambia nada', async () => {
    const { db, data } = await setupWipe();
    const before = await everything(db);
    db.table('dataMeta').hook('deleting', () => {
      throw new Error('meta failed');
    });
    await expect(data.wipeAll()).rejects.toThrow('meta failed');
    expect(await everything(db)).toEqual(before);
  });

  it('(x) AC-28, 29: con una sesión en curso los dos dan workout-in-progress y nada cambia', async () => {
    const { db, data } = await setupWipe();
    expect((await data.prepareWipe()).ok).toBe(true);
    await db.table('active').add({ id: 'started-meanwhile' });
    const before = await everything(db);
    for (const result of [await data.prepareWipe(), await data.wipeAll()]) {
      expect(!result.ok && result.error.code).toBe('data/workout-in-progress');
    }
    expect(await everything(db)).toEqual(before);
  });

  it('(y) un puerto sin initialData lanza con su nombre, sin tocar nada', async () => {
    const { db, data, ports } = await setupWipe();
    delete ports.health.initialData;
    const before = await everything(db);
    calls.length = 0;
    await expect(data.wipeAll()).rejects.toThrow(/health.*initialData/);
    expect(calls).toEqual([]);
    expect(await everything(db)).toEqual(before);
  });

  it('sin puertos, los dos rechazan (error de composición)', async () => {
    const data = createData({ db: openDb(), clock });
    await expect(data.prepareWipe()).rejects.toThrow(/No DataPort/);
    await expect(data.wipeAll()).rejects.toThrow(/No DataPort/);
  });
});
