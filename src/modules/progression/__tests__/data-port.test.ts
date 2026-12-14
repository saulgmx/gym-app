import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import type { LocalDate } from '@/shared/kernel';
import { progressionStores } from '..';
import type { ProgressionBackup, ProgressionSettings } from '../domain/types';
import { createProgressionDataPort } from '../infrastructure/data-port';

// RN-PRG-24 (contract §4 and §6.2, plan of spec 011 §6.2): the progression backup port over
// IndexedDB in memory, with the cases (l) and (m). The port reaches the public API through
// createProgression in T11; until then it is tested from infrastructure.

const opened: Dexie[] = [];

function openDb(): Dexie {
  const db = new Dexie(crypto.randomUUID());
  db.version(1).stores(progressionStores);
  opened.push(db);
  return db;
}

afterEach(async () => {
  const names = opened.map((db) => db.name);
  for (const db of opened.splice(0)) db.close();
  await Promise.all(names.map((name) => Dexie.delete(name)));
});

const FEB_1 = '2027-02-01' as LocalDate;
const withDeload: ProgressionSettings = { id: 'singleton', manualDeloadFrom: FEB_1 };

async function stored(settings: ProgressionSettings | null) {
  const db = openDb();
  if (settings) await db.table('progressionSettings').add(settings);
  return { db, port: createProgressionDataPort(db) };
}

const rows = (db: Dexie) => db.table('progressionSettings').toArray();
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

function schemaFailure(raw: unknown) {
  const result = createProgressionDataPort(openDb()).validate(raw, 1);
  if (result.ok) throw new Error('expected a schema failure');
  return result.error;
}

describe('RN-PRG-24: el puerto', () => {
  it('progressionStores: una tabla progressionSettings con clave id', () => {
    expect(progressionStores).toEqual({ progressionSettings: 'id' });
  });

  it('se llama progression, versión 1, orden 35, con progressionSettings', () => {
    const port = createProgressionDataPort(openDb());
    expect(port).toMatchObject({
      name: 'progression',
      version: 1,
      order: 35,
      tables: ['progressionSettings'],
    });
  });

  it('RN-DAT-02: missingData es { settings: null } (un respaldo anterior, sin deload manual)', () => {
    expect(createProgressionDataPort(openDb()).missingData).toEqual({ settings: null });
  });
});

describe('RN-PRG-24: exportData', () => {
  it('(m) una tabla vacía da settings: null', async () => {
    const { port } = await stored(null);
    expect(await port.exportData()).toStrictEqual({ settings: null });
  });

  it('la fila tal como está guardada, con el deload manual', async () => {
    const { port } = await stored(withDeload);
    expect(await port.exportData()).toStrictEqual({ settings: withDeload });
  });

  it('una fila sin manualDeloadFrom sale sin el campo', async () => {
    const { port } = await stored({ id: 'singleton' });
    expect(await port.exportData()).toStrictEqual({ settings: { id: 'singleton' } });
  });

  it('lo exportado, pasado por JSON, vuelve igual', async () => {
    const { port } = await stored(withDeload);
    const exported = await port.exportData();
    expect(asJson(exported)).toStrictEqual(exported);
  });
});

describe('RN-PRG-24: validate', () => {
  const valid = (raw: unknown) => createProgressionDataPort(openDb()).validate(raw, 1);

  it('(m) settings: null es válido', () => {
    expect(valid({ settings: null })).toEqual({ ok: true, value: { settings: null } });
  });

  it('una fila sin el campo es válida', () => {
    expect(valid({ settings: { id: 'singleton' } })).toEqual({
      ok: true,
      value: { settings: { id: 'singleton' } },
    });
  });

  it('(l) una fecha pasada o futura es válida', () => {
    for (const date of ['2020-01-06', '2027-02-01', '2099-12-31']) {
      expect(valid({ settings: { id: 'singleton', manualDeloadFrom: date } })).toEqual({
        ok: true,
        value: { settings: { id: 'singleton', manualDeloadFrom: date } },
      });
    }
  });

  it('(l) una clave de más en la fila → invalid-backup por esquema', () => {
    const error = schemaFailure({ settings: { ...withDeload, incrementsKg: {} } });
    expect(error.code).toBe('progression/invalid-backup');
    expect(error.details).toEqual({
      rule: 'schema',
      issues: [{ path: 'settings', code: 'unrecognized_keys' }],
    });
  });

  it('(l) un id distinto de singleton → esquema', () => {
    const error = schemaFailure({ settings: { id: 'other' } });
    expect(error).toMatchObject({
      code: 'progression/invalid-backup',
      details: { rule: 'schema', issues: [{ path: 'settings.id' }] },
    });
  });

  it('(l) un manualDeloadFrom que no es LocalDate → esquema', () => {
    for (const bad of ['2027-2-1', '2027-02-30', 20270201, null, '2027-02-01T00:00:00Z']) {
      const error = schemaFailure({ settings: { id: 'singleton', manualDeloadFrom: bad } });
      expect(error).toMatchObject({
        code: 'progression/invalid-backup',
        details: { rule: 'schema', issues: [{ path: 'settings.manualDeloadFrom' }] },
      });
    }
  });

  it('sin settings, con una clave de más arriba o sin objeto → esquema', () => {
    for (const raw of [{}, { settings: null, extra: 1 }, null, [], 'x']) {
      expect(schemaFailure(raw)).toMatchObject({
        code: 'progression/invalid-backup',
        details: { rule: 'schema' },
      });
    }
  });

  it('el mensaje cita la regla', () => {
    expect(schemaFailure({}).message).toMatch(/RN-PRG-24/);
  });

  it('solo acepta fromVersion 1', () => {
    const port = createProgressionDataPort(openDb());
    expect(() => port.validate({ settings: null }, 2)).toThrow(/RN-PRG-24/);
    expect(() => port.validate({ settings: null }, 0)).toThrow(/RN-PRG-24/);
  });
});

describe('RN-PRG-24: describe y current', () => {
  it('describe no aporta cifras ni referencias (la vista previa no muestra el deload)', () => {
    const port = createProgressionDataPort(openDb());
    const empty = { facts: {}, provides: {}, requires: {} };
    expect(port.describe({ settings: withDeload })).toEqual(empty);
    expect(port.describe({ settings: null })).toEqual(empty);
  });

  it('current no aporta nada', async () => {
    const { port } = await stored(withDeload);
    expect(await port.current()).toEqual({});
  });
});

describe('RN-PRG-24: importData', () => {
  it('reemplaza la tabla: queda exactamente la fila del archivo', async () => {
    const { db, port } = await stored({ id: 'singleton' });
    await port.importData({ settings: withDeload });
    expect(await rows(db)).toStrictEqual([withDeload]);
  });

  it('(m) settings: null vacía la tabla (AC-26: restaurar sin deload quita el activo)', async () => {
    const { db, port } = await stored(withDeload);
    await port.importData({ settings: null });
    expect(await rows(db)).toStrictEqual([]);
  });

  it.each<[string, ProgressionSettings | null]>([
    ['con deload', withDeload],
    ['sin fila', null],
  ])(
    'ida y vuelta %s: exportar → JSON → validar → importar en otra base → exportar da lo mismo',
    async (_name, settings) => {
      const { port } = await stored(settings);
      const first = await port.exportData();
      const other = createProgressionDataPort(openDb());
      const validated = other.validate(asJson(first), 1);
      if (!validated.ok) throw new Error(validated.error.code);
      await other.importData(validated.value);
      expect(await other.exportData()).toStrictEqual(first);
    },
  );

  it('se anida en una transacción de fuera y, si esta aborta, no queda nada', async () => {
    const { db, port } = await stored(withDeload);
    await expect(
      db.transaction('rw', ['progressionSettings'], async () => {
        await port.importData({ settings: null } satisfies ProgressionBackup);
        throw new Error('a later port failed');
      }),
    ).rejects.toThrow('a later port failed');
    expect(await rows(db)).toStrictEqual([withDeload]);
  });
});
