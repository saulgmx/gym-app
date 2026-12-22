import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  sequentialIds,
  type Clock,
  type ID,
  type IdGenerator,
  type Instant,
  type LocalDate,
} from '@/shared/kernel';
import { createHealth, healthSettingsStores, healthStores } from '..';
import type { PainEntry } from '../domain/types';

// RN-HLT-09, 14, 16, 17, 18 (contract v1.6, decision 8): the health service over IndexedDB in
// memory, through the public API. Each test opens its own database, as app/db.ts will.

const id = (s: string) => s as ID;
const date = (s: string) => s as LocalDate;

const opened: Dexie[] = [];

function openDb(name: string = crypto.randomUUID()): Dexie {
  const db = new Dexie(name);
  db.version(1).stores({ ...healthStores, ...healthSettingsStores });
  opened.push(db);
  return db;
}

afterEach(async () => {
  vi.restoreAllMocks();
  const names = new Set(opened.map((db) => db.name));
  for (const db of opened.splice(0)) db.close();
  await Promise.all([...names].map((name) => Dexie.delete(name)));
});

// A clock the test moves by hand, so each recordPain gets the instant it is given.
function movableClock(start: string) {
  let now = start;
  const clock: Clock = { now: () => now as Instant, today: () => now.slice(0, 10) as LocalDate };
  return {
    clock,
    set: (instant: string) => {
      now = instant;
    },
  };
}

// An IdGenerator whose calls can be counted.
const countedIds = (prefix = 'pain') => {
  const inner = sequentialIds(prefix);
  return { next: vi.fn(() => inner.next()) } satisfies IdGenerator;
};

function setup(db: Dexie = openDb(), start = '2026-11-16T19:00:00-06:00', prefix = 'pain') {
  const time = movableClock(start);
  const ids = countedIds(prefix);
  const health = createHealth({ db, clock: time.clock, ids });
  return { db, health, ids, time };
}

const entries = (db: Dexie) => db.table<PainEntry, ID>('painEntries').toArray();

const okValue = <T>(result: { ok: true; value: T } | { ok: false; error: { code: string } }) => {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error.code}`);
  return result.value;
};

describe('recordPain', () => {
  it('RN-HLT-09: guarda la entrada con recordedAt = ahora y devuelve la evaluación', async () => {
    const { db, health } = setup();

    const result = await health.recordPain(id('w1'), {
      level: 8,
      redFlags: ['numbness'],
      date: date('2026-11-16'),
    });

    expect(result).toEqual({
      ok: true,
      value: {
        status: 'alert',
        message:
          'Dolor alto. Detén el entrenamiento de esta zona y consulta a tu traumatólogo o fisioterapeuta.',
        redFlagMessage:
          'Consulta a un médico antes de seguir entrenando. No se sugerirá subir carga.',
        blocksProgression: true,
      },
    });
    expect(await entries(db)).toEqual([
      {
        id: 'pain-0001',
        workoutId: 'w1',
        date: '2026-11-16',
        recordedAt: '2026-11-16T19:00:00-06:00',
        level: 8,
        redFlags: ['numbness'],
      },
    ]);
  });

  it('RN-HLT-09: guarda el nivel normalizado (-0 → 0)', async () => {
    const { db, health } = setup();

    okValue(
      await health.recordPain(id('w1'), { level: -0, redFlags: [], date: date('2026-11-16') }),
    );

    const [stored] = await entries(db);
    expect(Object.is(stored?.level, 0)).toBe(true);
  });

  it('RN-HLT-09: un nivel inválido devuelve el error sin tocar la base ni gastar un ID', async () => {
    const { db, health, ids } = setup();
    // A closed database rejects any access (DatabaseClosedError): the call must not reach it.
    db.close();

    const result = await health.recordPain(id('w1'), {
      level: 11,
      redFlags: [],
      date: date('2026-11-16'),
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('health/pain-out-of-range');
    expect(result.error.message).toMatch(/RN-HLT-01/);
    expect(ids.next).not.toHaveBeenCalled();
  });

  it('RN-HLT-09: una bandera inválida devuelve el error sin tocar la base ni gastar un ID', async () => {
    const { db, health, ids } = setup();
    db.close();

    const result = await health.recordPain(id('w1'), {
      level: 2,
      redFlags: ['numbness', 'numbness'],
      date: date('2026-11-16'),
    });

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('health/invalid-red-flag');
    expect(result.error.message).toMatch(/RN-HLT-15/);
    expect(ids.next).not.toHaveBeenCalled();
  });

  it('RN-HLT-09: con la base abierta, una entrada inválida no escribe nada', async () => {
    const { db, health } = setup();

    await health.recordPain(id('w1'), { level: 2.5, redFlags: [], date: date('2026-11-16') });

    expect(await entries(db)).toEqual([]);
  });

  it('RN-HLT-09: registrar otra vez el mismo workout reemplaza todo salvo el id, sin gastar IDs', async () => {
    const { db, health, ids, time } = setup();
    okValue(
      await health.recordPain(id('w1'), {
        level: 4,
        redFlags: ['numbness'],
        date: date('2026-11-16'),
      }),
    );
    time.set('2026-11-17T00:10:00-06:00');

    const again = await health.recordPain(id('w1'), {
      level: 2,
      redFlags: [],
      date: date('2026-11-17'),
    });

    expect(again.ok).toBe(true);
    expect(await entries(db)).toEqual([
      {
        id: 'pain-0001',
        workoutId: 'w1',
        date: '2026-11-17',
        recordedAt: '2026-11-17T00:10:00-06:00',
        level: 2,
        redFlags: [],
      },
    ]);
    expect(ids.next).toHaveBeenCalledTimes(1);
  });

  it('RN-HLT-09: workouts distintos tienen entradas distintas', async () => {
    const { db, health } = setup();
    okValue(
      await health.recordPain(id('w1'), { level: 1, redFlags: [], date: date('2026-11-16') }),
    );
    okValue(
      await health.recordPain(id('w2'), { level: 2, redFlags: [], date: date('2026-11-18') }),
    );

    const stored = await entries(db);
    expect(stored.map((e) => [e.id, e.workoutId, e.level])).toEqual([
      ['pain-0001', 'w1', 1],
      ['pain-0002', 'w2', 2],
    ]);
  });

  it('RN-HLT-09: dos registros a la vez del mismo workout, desde dos conexiones, dejan una sola entrada', async () => {
    const name = crypto.randomUUID();
    // Each connection has its own ID prefix, as two tabs would: unserialized writes would collide.
    const [a, b] = [setup(openDb(name), undefined, 'a'), setup(openDb(name), undefined, 'b')];

    const results = await Promise.all([
      a.health.recordPain(id('w1'), { level: 3, redFlags: [], date: date('2026-11-16') }),
      b.health.recordPain(id('w1'), { level: 5, redFlags: [], date: date('2026-11-16') }),
    ]);

    expect(results.every((r) => r.ok)).toBe(true);
    const stored = await entries(a.db);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.workoutId).toBe('w1');
  });
});

describe('hasPainEntry y painGate', () => {
  it('RN-HLT-18: true tras registrar el dolor del workout, false con otro workout', async () => {
    const { health } = setup();
    expect(await health.hasPainEntry(id('w1'))).toBe(false);

    okValue(
      await health.recordPain(id('w1'), { level: 0, redFlags: [], date: date('2026-11-16') }),
    );

    expect(await health.hasPainEntry(id('w1'))).toBe(true);
    expect(await health.hasPainEntry(id('w-desconocido'))).toBe(false);
  });

  it('RN-HLT-18: painGate.hasPainEntry responde igual que hasPainEntry', async () => {
    const { health } = setup();
    expect(await health.painGate.hasPainEntry(id('w1'))).toBe(false);

    okValue(
      await health.recordPain(id('w1'), { level: 6, redFlags: [], date: date('2026-11-16') }),
    );

    expect(await health.painGate.hasPainEntry(id('w1'))).toBe(true);
    expect(await health.painGate.hasPainEntry(id('w2'))).toBe(false);
  });
});

describe('getPainSummary', () => {
  it('RN-HLT-17: sin entradas devuelve el resumen vacío con umbral 3', async () => {
    const { health } = setup();

    expect(await health.getPainSummary()).toEqual({
      latest: null,
      latestAssessment: null,
      persistentAlert: null,
      overThresholdTwice: false,
      notice: null,
      threshold: 3,
    });
  });

  it('RN-HLT-17: arma latest, latestAssessment, persistentAlert y notice con el dominio', async () => {
    const { health, time } = setup();
    okValue(
      await health.recordPain(id('w1'), { level: 1, redFlags: [], date: date('2026-11-16') }),
    );
    time.set('2026-11-18T19:00:00-06:00');
    okValue(
      await health.recordPain(id('w2'), { level: 2, redFlags: [], date: date('2026-11-18') }),
    );
    time.set('2026-11-20T19:00:00-06:00');
    okValue(
      await health.recordPain(id('w3'), { level: 3, redFlags: [], date: date('2026-11-20') }),
    );

    expect(await health.getPainSummary()).toEqual({
      latest: {
        id: 'pain-0003',
        workoutId: 'w3',
        date: '2026-11-20',
        recordedAt: '2026-11-20T19:00:00-06:00',
        level: 3,
        redFlags: [],
      },
      latestAssessment: {
        status: 'normal',
        message: 'Molestia leve, dentro de lo normal. Sigue con el plan.',
        blocksProgression: false,
      },
      persistentAlert: { reason: 'rising_3x' },
      overThresholdTwice: false,
      notice: {
        cause: 'rising_3x',
        message:
          'Tu dolor lumbar subió en las 3 últimas sesiones (1 → 2 → 3). Hoy prioriza la técnica y no añadas carga.',
      },
      threshold: 3,
    });
  });

  it('RN-HLT-17: usa el umbral 3 para la alerta persistente', async () => {
    const { health, time } = setup();
    okValue(
      await health.recordPain(id('w1'), { level: 4, redFlags: [], date: date('2026-11-16') }),
    );
    time.set('2026-11-18T19:00:00-06:00');
    okValue(
      await health.recordPain(id('w2'), { level: 4, redFlags: [], date: date('2026-11-18') }),
    );

    const summary = await health.getPainSummary();

    expect(summary.persistentAlert).toEqual({ reason: 'over_threshold_2x' });
    expect(summary.notice?.message).toMatch(/por encima de 3\/10/);
  });

  it('RN-HLT-17: overThresholdTwice coincide con el dominio (spec 011)', async () => {
    const { health, time } = setup();
    okValue(
      await health.recordPain(id('w1'), { level: 4, redFlags: [], date: date('2026-11-16') }),
    );
    expect((await health.getPainSummary()).overThresholdTwice).toBe(false);

    time.set('2026-11-18T19:00:00-06:00');
    okValue(
      await health.recordPain(id('w2'), { level: 5, redFlags: [], date: date('2026-11-18') }),
    );
    expect((await health.getPainSummary()).overThresholdTwice).toBe(true);

    time.set('2026-11-20T19:00:00-06:00');
    okValue(
      await health.recordPain(id('w3'), { level: 2, redFlags: [], date: date('2026-11-20') }),
    );
    expect((await health.getPainSummary()).overThresholdTwice).toBe(false);
  });

  it('RN-HLT-17: con red_flag en persistentAlert, overThresholdTwice sigue en true', async () => {
    const { health, time } = setup();
    okValue(
      await health.recordPain(id('w1'), { level: 4, redFlags: [], date: date('2026-11-16') }),
    );
    time.set('2026-11-18T19:00:00-06:00');
    okValue(
      await health.recordPain(id('w2'), {
        level: 5,
        redFlags: ['numbness'],
        date: date('2026-11-18'),
      }),
    );

    const summary = await health.getPainSummary();

    expect(summary.persistentAlert).toEqual({ reason: 'red_flag' });
    expect(summary.overThresholdTwice).toBe(true);
  });

  it('RN-HLT-14: una sesión del lunes cerrada después de la del martes es la última', async () => {
    const { health, time } = setup(openDb(), '2026-11-17T19:00:00-06:00');
    okValue(
      await health.recordPain(id('martes'), { level: 5, redFlags: [], date: date('2026-11-17') }),
    );
    time.set('2026-11-17T21:00:00-06:00');
    okValue(
      await health.recordPain(id('lunes'), { level: 2, redFlags: [], date: date('2026-11-16') }),
    );

    const summary = await health.getPainSummary();

    expect(summary.latest?.workoutId).toBe('lunes');
    expect(summary.notice).toBeNull();
  });

  it('RN-HLT-14: el reemplazo cuenta como el registro más reciente', async () => {
    const { health, time } = setup();
    okValue(
      await health.recordPain(id('w1'), { level: 5, redFlags: [], date: date('2026-11-16') }),
    );
    time.set('2026-11-18T19:00:00-06:00');
    okValue(
      await health.recordPain(id('w2'), { level: 2, redFlags: [], date: date('2026-11-18') }),
    );
    time.set('2026-11-18T20:00:00-06:00');
    okValue(
      await health.recordPain(id('w1'), { level: 6, redFlags: [], date: date('2026-11-16') }),
    );

    expect((await health.getPainSummary()).latest).toMatchObject({ workoutId: 'w1', level: 6 });
  });

  it('RN-HLT-14: con offsets distintos ordena por instante, no por string', async () => {
    // 10:00+01:00 is 09:00Z and comes BEFORE 09:30Z, though it sorts after it as a string.
    const { health, time } = setup(openDb(), '2026-11-17T10:00:00+01:00');
    okValue(
      await health.recordPain(id('madrid'), { level: 5, redFlags: [], date: date('2026-11-17') }),
    );
    time.set('2026-11-17T09:30:00+00:00');
    okValue(
      await health.recordPain(id('londres'), { level: 2, redFlags: [], date: date('2026-11-17') }),
    );

    expect((await health.getPainSummary()).latest?.workoutId).toBe('londres');
  });

  it('RN-HLT-14: con el mismo instante, primero el id mayor', async () => {
    const db = openDb();
    // IDs not in the order of creation (c, a, b), so the tie is broken by id and not by insertion.
    // By id, latest first is c (3), b (2), a (1): chronologically 1 → 2 → 3, so rising_3x.
    const queue = [id('pain-c'), id('pain-a'), id('pain-b')];
    const ids: IdGenerator = {
      next: () => {
        const next = queue.shift();
        if (!next) throw new Error('no more ids');
        return next;
      },
    };
    const { clock } = movableClock('2026-11-16T19:00:00-06:00');
    const health = createHealth({ db, clock, ids });
    okValue(
      await health.recordPain(id('w1'), { level: 3, redFlags: [], date: date('2026-11-16') }),
    );
    okValue(
      await health.recordPain(id('w2'), { level: 1, redFlags: [], date: date('2026-11-16') }),
    );
    okValue(
      await health.recordPain(id('w3'), { level: 2, redFlags: [], date: date('2026-11-16') }),
    );

    const summary = await health.getPainSummary();
    expect(summary.latest?.id).toBe('pain-c');
    expect(summary.persistentAlert).toEqual({ reason: 'rising_3x' });
  });
});

describe('getPainForWorkouts', () => {
  async function recordTwo(health: ReturnType<typeof setup>['health']) {
    okValue(
      await health.recordPain(id('w1'), { level: 2, redFlags: [], date: date('2026-11-16') }),
    );
    okValue(
      await health.recordPain(id('w2'), {
        level: 5,
        redFlags: ['numbness'],
        date: date('2026-11-18'),
      }),
    );
  }

  it('RN-HLT-20: la entrada guardada de cada id que tiene una; los demás no están', async () => {
    const { db, health } = setup();
    await recordTwo(health);
    const stored = await entries(db);

    const pain = await health.getPainForWorkouts([id('w2'), id('w-sin-dolor'), id('w1')]);

    expect(pain.size).toBe(2);
    expect(pain.get(id('w1'))).toEqual(stored.find((e) => e.workoutId === 'w1'));
    expect(pain.get(id('w2'))).toEqual(stored.find((e) => e.workoutId === 'w2'));
    expect(pain.has(id('w-sin-dolor'))).toBe(false);
  });

  it('RN-HLT-20: los ids repetidos cuentan una vez', async () => {
    const { health } = setup();
    await recordTwo(health);

    const pain = await health.getPainForWorkouts([id('w1'), id('w1'), id('w2'), id('w1')]);

    expect([...pain.keys()].sort()).toEqual(['w1', 'w2']);
  });

  it('RN-HLT-20: con la lista vacía devuelve un mapa vacío sin leer la base', async () => {
    const { db, health } = setup();
    await recordTwo(health);
    db.close(); // any read would now reject with DatabaseClosedError

    const pain = await health.getPainForWorkouts([]);

    expect(pain).toEqual(new Map());
  });
});

describe('getRecentPain (RN-HLT-22)', () => {
  /** Records one entry per workout, an hour apart, in this order: w1 is the oldest. */
  async function recordInOrder(workoutIds: string[]) {
    const ctx = setup();
    for (const [i, workoutId] of workoutIds.entries()) {
      ctx.time.set(`2026-11-${String(16 + i)}T19:00:00-06:00`);
      okValue(
        await ctx.health.recordPain(id(workoutId), {
          level: i,
          redFlags: [],
          date: date(`2026-11-${String(16 + i)}`),
        }),
      );
    }
    return ctx;
  }

  const workouts = (entries: PainEntry[]) => entries.map((e) => e.workoutId);

  it('(p) las limit más recientes, la más reciente primero, con la entrada guardada', async () => {
    const { db, health } = await recordInOrder(['w1', 'w2', 'w3', 'w4']);
    const stored = await entries(db);

    const recent = await health.getRecentPain(2);

    expect(workouts(recent)).toEqual(['w4', 'w3']);
    expect(recent[0]).toEqual(stored.find((e) => e.workoutId === 'w4'));
    expect(workouts(await health.getRecentPain(3))).toEqual(['w4', 'w3', 'w2']);
  });

  it('(p) con menos entradas que limit, todas', async () => {
    const { health } = await recordInOrder(['w1', 'w2']);
    expect(workouts(await health.getRecentPain(12))).toEqual(['w2', 'w1']);
  });

  it('(q) con offsets distintos ordena por instante, no por string', async () => {
    // 10:00+01:00 is 09:00Z and comes BEFORE 09:30Z, though it sorts after it as a string.
    const { health, time } = setup(openDb(), '2026-11-17T10:00:00+01:00');
    okValue(
      await health.recordPain(id('madrid'), { level: 5, redFlags: [], date: date('2026-11-17') }),
    );
    time.set('2026-11-17T09:30:00+00:00');
    okValue(
      await health.recordPain(id('londres'), { level: 2, redFlags: [], date: date('2026-11-17') }),
    );

    expect(workouts(await health.getRecentPain(2))).toEqual(['londres', 'madrid']);
  });

  it('(s) limit ≤ 0 o sin entradas → []', async () => {
    const { health } = await recordInOrder(['w1']);
    expect(await health.getRecentPain(0)).toEqual([]);
    expect(await health.getRecentPain(-1)).toEqual([]);
    expect(await setup().health.getRecentPain(5)).toEqual([]);
  });

  it('RN-HLT-16: si la base falla, rechaza', async () => {
    const { db, health } = setup();
    db.close();
    await expect(health.getRecentPain(5)).rejects.toMatchObject({ name: 'DatabaseClosedError' });
  });
});

const settingsRows = (db: Dexie) => db.table('healthSettings').toArray();

describe('getPainThreshold y setPainThreshold (RN-HLT-23)', () => {
  it('AC-10: sin guardar nada, 3', async () => {
    const { db, health } = setup();
    expect(await health.getPainThreshold()).toBe(3);
    expect(await settingsRows(db)).toEqual([]);
  });

  it('(m) 1, 2 y 3 se guardan, siempre en la misma fila', async () => {
    const { db, health } = setup();
    for (const value of [1, 2, 3]) {
      expect(await health.setPainThreshold(value)).toEqual({ ok: true, value: undefined });
      expect(await health.getPainThreshold()).toBe(value);
      expect(await settingsRows(db)).toEqual([{ id: 'singleton', painThreshold: value }]);
    }
  });

  it.each([0, 4, 2.5, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    '(m) %s → health/invalid-threshold, sin escribir',
    async (value) => {
      const { db, health } = setup();
      okValue(await health.setPainThreshold(2));

      const result = await health.setPainThreshold(value);

      expect(result).toMatchObject({ ok: false, error: { code: 'health/invalid-threshold' } });
      expect(!result.ok && result.error.message).toMatch(/RN-HLT-23/);
      expect(await settingsRows(db)).toEqual([{ id: 'singleton', painThreshold: 2 }]);
    },
  );

  it('un valor inválido se rechaza sin tocar la base', async () => {
    const { db, health } = setup();
    db.close();
    expect((await health.setPainThreshold(4)).ok).toBe(false);
  });

  it('RN-HLT-16: si la base falla, las dos rechazan', async () => {
    const { db, health } = setup();
    db.close();
    const closed = { name: 'DatabaseClosedError' };
    await expect(health.getPainThreshold()).rejects.toMatchObject(closed);
    await expect(health.setPainThreshold(2)).rejects.toMatchObject(closed);
  });
});

describe('getPainSummary con el umbral guardado (RN-HLT-17, caso (n))', () => {
  async function withPain(...levels: number[]) {
    const ctx = setup();
    for (const [i, level] of levels.entries()) {
      const day = `2026-11-${String(16 + i)}`;
      ctx.time.set(`${day}T19:00:00-06:00`);
      okValue(
        await ctx.health.recordPain(id(`w${String(i)}`), { level, redFlags: [], date: date(day) }),
      );
    }
    return ctx;
  }

  it('dolor [2, 2]: con 1 hay alerta y aviso; con 3 (AC-13), nada', async () => {
    const { health } = await withPain(2, 2);

    okValue(await health.setPainThreshold(1));
    const strict = await health.getPainSummary();
    expect(strict).toMatchObject({
      threshold: 1,
      overThresholdTwice: true,
      persistentAlert: { reason: 'over_threshold_2x' },
      notice: { cause: 'over_threshold_2x' },
    });
    expect(strict.notice?.message).toMatch(/^Espalda baja por encima de 1\/10 en las 2 últimas/);

    okValue(await health.setPainThreshold(3));
    expect(await health.getPainSummary()).toMatchObject({
      threshold: 3,
      overThresholdTwice: false,
      persistentAlert: null,
      notice: null,
    });
  });

  it('superar es estrictamente mayor: [2, 2] con umbral 2 no avisa', async () => {
    const { health } = await withPain(2, 2);
    okValue(await health.setPainThreshold(2));
    expect(await health.getPainSummary()).toMatchObject({ threshold: 2, notice: null });
  });

  it('sin entradas, el resumen vacío lleva el umbral guardado', async () => {
    const { health } = setup();
    okValue(await health.setPainThreshold(2));
    expect(await health.getPainSummary()).toMatchObject({ latest: null, threshold: 2 });
  });

  it.each([1, 2, 3])(
    'AC-14, AC-15: con umbral %s, las bandas y el bloqueo no cambian',
    async (threshold) => {
      const { health } = await withPain(2);
      okValue(await health.setPainThreshold(threshold));
      expect((await health.getPainSummary()).latestAssessment).toEqual({
        status: 'normal',
        message: 'Molestia leve, dentro de lo normal. Sigue con el plan.',
        blocksProgression: false,
      });
      expect(health.assessPain(6, []).blocksProgression).toBe(false);
      expect(health.assessPain(7, []).blocksProgression).toBe(true);
      expect(health.assessPain(0, ['numbness']).blocksProgression).toBe(true);
    },
  );

  it('RN-HLT-16: si falla la lectura del umbral, rechaza; no supone 3', async () => {
    const { db, health } = await withPain(2, 2);
    okValue(await health.setPainThreshold(1));
    db.table('healthSettings').hook('reading', () => {
      throw new Error('settings failure');
    });
    await expect(health.getPainSummary()).rejects.toThrow(/settings failure/);
  });
});

describe('fallos del almacenamiento', () => {
  it('RN-HLT-16: si la base falla, recordPain, getPainSummary, hasPainEntry y getPainForWorkouts rechazan', async () => {
    const { db, health } = setup();
    db.close();

    const closed = { name: 'DatabaseClosedError' };

    await expect(
      health.recordPain(id('w1'), { level: 2, redFlags: [], date: date('2026-11-16') }),
    ).rejects.toMatchObject(closed);
    await expect(health.getPainSummary()).rejects.toMatchObject(closed);
    await expect(health.hasPainEntry(id('w1'))).rejects.toMatchObject(closed);
    await expect(health.painGate.hasPainEntry(id('w1'))).rejects.toMatchObject(closed);
    await expect(health.getPainForWorkouts([id('w1')])).rejects.toMatchObject(closed);
  });

  it('RN-HLT-16: un fallo a mitad del reemplazo rechaza y deja la entrada anterior intacta', async () => {
    const { db, health, time } = setup();
    okValue(
      await health.recordPain(id('w1'), { level: 4, redFlags: [], date: date('2026-11-16') }),
    );
    const before = await entries(db);
    // Any write fails, whether the replacement updates the row or writes it again.
    const fail = () => {
      throw new Error('disk failure');
    };
    db.table('painEntries').hook('updating', fail);
    db.table('painEntries').hook('creating', fail);
    time.set('2026-11-17T08:00:00-06:00');

    await expect(
      health.recordPain(id('w1'), { level: 7, redFlags: ['weakness'], date: date('2026-11-17') }),
    ).rejects.toThrow(/disk failure/);

    expect(await entries(db)).toEqual(before);
  });
});
