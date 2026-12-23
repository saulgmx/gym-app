import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { fixedClock, sequentialIds, type ID, type Instant, type LocalDate } from '@/shared/kernel';
import { createHealth, healthSettingsStores, healthStores } from '..';
import type { HealthBackup, HealthSettings, PainEntry } from '../domain/types';

// RN-HLT-21 (contract v1.14, decision 16): the health backup port, through the public API with
// IndexedDB in memory, as health-service.test.ts.

const uuid = (n: number) => `0196a000-0000-7000-8000-${String(n).padStart(12, '0')}` as ID;
const L16 = uuid(100);
const M18 = uuid(102);

const entry = (n: number, workoutId: ID, overrides: Partial<PainEntry> = {}): PainEntry => ({
  id: uuid(n),
  workoutId,
  date: '2026-11-16' as LocalDate,
  recordedAt: '2026-11-16T18:53:00-06:00' as Instant,
  level: 2,
  redFlags: [],
  ...overrides,
});

const STRICT: HealthSettings = { id: 'singleton', painThreshold: 1 };

const spec = (): HealthBackup => ({
  painEntries: [
    entry(500, L16),
    entry(501, M18, { date: '2026-11-18' as LocalDate, level: 5, redFlags: ['numbness'] }),
  ],
  settings: null,
});

const opened: Dexie[] = [];

function openDb(): Dexie {
  const db = new Dexie(crypto.randomUUID());
  db.version(1).stores({ ...healthStores, ...healthSettingsStores });
  opened.push(db);
  return db;
}

afterEach(async () => {
  const names = opened.map((db) => db.name);
  for (const db of opened.splice(0)) db.close();
  await Promise.all(names.map((name) => Dexie.delete(name)));
});

const portOf = (db: Dexie) =>
  createHealth({ db, clock: fixedClock('2026-11-19T22:30:00-06:00'), ids: sequentialIds() })
    .dataPort;

async function stored(data: HealthBackup) {
  const db = openDb();
  await db.table('painEntries').bulkAdd(data.painEntries);
  if (data.settings) await db.table('healthSettings').add(data.settings);
  return { db, port: portOf(db) };
}

const rows = (db: Dexie) => db.table('painEntries').toArray();
const settingsRows = (db: Dexie) => db.table('healthSettings').toArray();
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

function schemaFailure(raw: unknown, fromVersion = 2) {
  const result = portOf(openDb()).validate(raw, fromVersion);
  if (result.ok) throw new Error('expected a schema failure');
  return result.error;
}

describe('RN-HLT-21: el puerto', () => {
  it('se llama health, versión 2, orden 30, con painEntries y healthSettings', () => {
    const port = portOf(openDb());
    expect(port).toMatchObject({ name: 'health', version: 2, order: 30 });
    expect(port.tables).toEqual(['painEntries', 'healthSettings']);
  });
});

describe('RN-HLT-21: exportData', () => {
  it('(e) todas las entradas tal como están guardadas, por id', async () => {
    const data = spec();
    const { port } = await stored({ ...data, painEntries: [...data.painEntries].reverse() });
    expect(await port.exportData()).toStrictEqual(data);
  });

  it('una base vacía da una lista vacía y settings: null', async () => {
    await expect(portOf(openDb()).exportData()).resolves.toStrictEqual({
      painEntries: [],
      settings: null,
    });
  });

  it('la fila de healthSettings tal como está guardada (spec 014)', async () => {
    const { port } = await stored({ ...spec(), settings: STRICT });
    expect(await port.exportData()).toStrictEqual({ ...spec(), settings: STRICT });
  });
});

describe('RN-HLT-21: validate', () => {
  it('lo exportado, pasado por JSON, vuelve igual', async () => {
    const { port } = await stored(spec());
    const exported = await port.exportData();
    expect(port.validate(asJson(exported), 2)).toEqual({ ok: true, value: exported });
  });

  it('(a) acepta las banderas en cualquier orden, y los niveles 0 y 10', () => {
    const data = spec();
    data.painEntries.push(
      entry(502, uuid(103), { level: 0 }),
      entry(503, uuid(104), { level: 10, redFlags: ['bladder_bowel', 'radiating'] }),
    );
    const result = portOf(openDb()).validate(asJson(data), 2);
    expect(result.ok && result.value.painEntries[3]?.redFlags).toEqual([
      'bladder_bowel',
      'radiating',
    ]);
  });

  it.each<[string, Record<string, unknown>, string]>([
    ['nivel 11', { level: 11 }, 'painEntries.0.level'],
    ['nivel negativo', { level: -1 }, 'painEntries.0.level'],
    ['nivel decimal', { level: 2.5 }, 'painEntries.0.level'],
    ['bandera desconocida', { redFlags: ['dizziness'] }, 'painEntries.0.redFlags.0'],
    ['bandera repetida', { redFlags: ['numbness', 'numbness'] }, 'painEntries.0.redFlags'],
    ['recordedAt sin offset', { recordedAt: '2026-11-16T18:53:00' }, 'painEntries.0.recordedAt'],
    ['fecha imposible', { date: '2026-02-30' }, 'painEntries.0.date'],
    ['workoutId que no es UUIDv7', { workoutId: 'L16' }, 'painEntries.0.workoutId'],
    ['clave de más', { note: 'x' }, 'painEntries.0'],
  ])('(a) esquema: %s → health/invalid-backup con rule schema y la ruta', (_, patch, path) => {
    const data = spec();
    Object.assign(data.painEntries[0] ?? {}, patch);
    const error = schemaFailure(asJson(data));
    expect(error.code).toBe('health/invalid-backup');
    expect(error.details).toMatchObject({
      rule: 'schema',
      issues: expect.arrayContaining([expect.objectContaining({ path })]) as unknown,
    });
  });

  it('(a) sin painEntries → esquema', () => {
    expect(schemaFailure({}).details).toMatchObject({ rule: 'schema' });
  });

  it('después del esquema aplica las reglas (checkHealthBackup)', () => {
    const data = spec();
    data.painEntries.push(entry(502, M18, { level: 7 }));
    const result = portOf(openDb()).validate(asJson(data), 2);
    expect(!result.ok && result.error.details).toEqual({ rule: 'one-per-workout', workoutId: M18 });
  });

  it('solo acepta fromVersion 1 y 2', () => {
    for (const version of [0, 3]) {
      expect(() => portOf(openDb()).validate(asJson(spec()), version)).toThrow(/RN-HLT-21/);
    }
  });
});

// Contract RN-HLT-21 and spec 014 plan §7 (o): version 2 adds `settings`; version 1 is still read.
describe('RN-HLT-21 (o): versiones 1 y 2 (spec 014)', () => {
  const v1 = () => ({ painEntries: spec().painEntries });

  it('la versión 1 se migra a settings: null', () => {
    expect(portOf(openDb()).validate(asJson(v1()), 1)).toEqual({ ok: true, value: spec() });
  });

  it('la versión 1 con settings → esquema', () => {
    expect(schemaFailure(asJson({ ...v1(), settings: STRICT }), 1)).toMatchObject({
      code: 'health/invalid-backup',
      details: { rule: 'schema', issues: [{ code: 'unrecognized_keys' }] },
    });
  });

  it('la versión 1 también pasa por las reglas (checkHealthBackup)', () => {
    const data = v1();
    data.painEntries.push(entry(502, M18));
    const result = portOf(openDb()).validate(asJson(data), 1);
    expect(!result.ok && result.error.details).toEqual({ rule: 'one-per-workout', workoutId: M18 });
  });

  it('la versión 2 sin settings → esquema', () => {
    expect(schemaFailure(asJson(v1()), 2)).toMatchObject({
      code: 'health/invalid-backup',
      details: { rule: 'schema', issues: [{ path: 'settings' }] },
    });
  });

  it('la versión 2 acepta settings: null y los umbrales 1, 2 y 3', () => {
    for (const settings of [null, ...[1, 2, 3].map((t) => ({ ...STRICT, painThreshold: t }))]) {
      const data = { ...v1(), settings };
      expect(portOf(openDb()).validate(asJson(data), 2)).toEqual({ ok: true, value: data });
    }
  });

  it.each<[string, unknown, string]>([
    ['AC-35: umbral 5', { ...STRICT, painThreshold: 5 }, 'settings.painThreshold'],
    ['umbral 0', { ...STRICT, painThreshold: 0 }, 'settings.painThreshold'],
    ['umbral 2.5', { ...STRICT, painThreshold: 2.5 }, 'settings.painThreshold'],
    ['umbral como texto', { ...STRICT, painThreshold: '2' }, 'settings.painThreshold'],
    ['sin umbral', { id: 'singleton' }, 'settings.painThreshold'],
    ['otro id', { ...STRICT, id: 'other' }, 'settings.id'],
    ['clave de más', { ...STRICT, goal: 1 }, 'settings'],
  ])('%s → health/invalid-backup', (_, settings, path) => {
    const error = schemaFailure(asJson({ ...v1(), settings }));
    expect(error).toMatchObject({
      code: 'health/invalid-backup',
      details: { rule: 'schema', issues: [{ path }] },
    });
  });
});

describe('RN-HLT-21: describe y current', () => {
  it('describe es el del dominio', () => {
    expect(portOf(openDb()).describe(spec())).toEqual({
      facts: { painEntries: 2 },
      provides: {},
      requires: { workout: [L16, M18] },
    });
  });

  it('(e) current no aporta nada', async () => {
    const { port } = await stored(spec());
    await expect(port.current()).resolves.toEqual({});
  });
});

describe('RN-DAT-07: initialData', () => {
  it('no trae dolor ni ajustes y pasa su propio validate', () => {
    const port = portOf(openDb());
    const initial = port.initialData?.();
    expect(initial).toStrictEqual({ painEntries: [], settings: null });
    expect(port.validate(asJson(initial), port.version)).toEqual({ ok: true, value: initial });
  });

  it('importarlo vacía las dos tablas', async () => {
    const { db, port } = await stored({ ...spec(), settings: STRICT });
    const initial = port.initialData?.();
    if (!initial) throw new Error('no initialData');
    await port.importData(initial);
    expect(await rows(db)).toEqual([]);
    expect(await settingsRows(db)).toEqual([]);
  });
});

describe('RN-HLT-21: importData', () => {
  it('reemplaza la tabla: quedan exactamente las entradas del archivo', async () => {
    const before = spec();
    before.painEntries.push(entry(600, uuid(400), { level: 8 }));
    const { db, port } = await stored(before);
    const file = { painEntries: [entry(501, M18, { level: 3 })], settings: null };
    await port.importData(file);
    expect(await rows(db)).toStrictEqual(file.painEntries);
  });

  it('reemplaza el umbral: queda el del archivo; con settings: null, ninguno (AC-34)', async () => {
    const { db, port } = await stored({ ...spec(), settings: STRICT });
    const other: HealthSettings = { id: 'singleton', painThreshold: 2 };
    await port.importData({ ...spec(), settings: other });
    expect(await settingsRows(db)).toStrictEqual([other]);
    await port.importData(spec());
    expect(await settingsRows(db)).toStrictEqual([]);
  });

  it('ida y vuelta: exportar → JSON → validar → importar en otra base → exportar da lo mismo', async () => {
    const { port } = await stored({ ...spec(), settings: STRICT });
    const first = await port.exportData();
    const otherPort = portOf(openDb());
    const validated = otherPort.validate(asJson(first), 2);
    if (!validated.ok) throw new Error(validated.error.code);
    await otherPort.importData(validated.value);
    expect(await otherPort.exportData()).toStrictEqual(first);
  });

  it('(e) se anida en una transacción de fuera y, si esta aborta, no queda nada', async () => {
    const { db, port } = await stored({ ...spec(), settings: STRICT });
    const before = await rows(db);
    await expect(
      db.transaction('rw', ['painEntries', 'healthSettings'], async () => {
        await port.importData({ painEntries: [], settings: null });
        throw new Error('a later port failed');
      }),
    ).rejects.toThrow('a later port failed');
    expect(await rows(db)).toStrictEqual(before);
    expect(await settingsRows(db)).toStrictEqual([STRICT]);
  });

  it('RN-HLT-09: después de importar, el índice único por workout sigue funcionando', async () => {
    const db = openDb();
    const port = portOf(db);
    await port.importData(spec());
    await expect(db.table('painEntries').add(entry(700, L16))).rejects.toThrow();
  });
});
