import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyDeload, createPlan, type TodayPlan } from '@/modules/plan';
import * as kernel from '@/shared/kernel';
import { fixedClock, type Clock, type ID, type LocalDate } from '@/shared/kernel';
import { compose, planPortWithSeed } from '../compose';
import { openDatabase } from '../db';
import planSeed from '../seed/plan-seed.json';
import { closeTestDatabases } from './test-app';
import { putManualDeload } from './test-backup';
import { closeDay, setup, type Logged } from './test-sessions';

// Spec 001 plan §5 (startup): `ready` resolves with a valid seed and rejects with an invalid one
// or when the database does not open (AC-21, shown by use(ready) in T17).

// The real kernel, with the UUIDv7 factory counted (spec 005 T7: one generator per device).
vi.mock('@/shared/kernel', async (importOriginal) => {
  const actual = await importOriginal<typeof kernel>();
  return { ...actual, createUuidV7Generator: vi.fn(actual.createUuidV7Generator) };
});

const clock = fixedClock('2026-11-18T08:00:00-06:00');
const opened: Dexie[] = [];

function start(
  seed: unknown,
  db: Dexie = openDatabase({ name: crypto.randomUUID() }),
  appClock: Clock = clock,
) {
  if (!opened.includes(db)) opened.push(db);
  return compose({ db, clock: appClock, seed });
}

afterEach(async () => {
  vi.restoreAllMocks();
  const dbs = opened.splice(0);
  for (const db of dbs) db.close();
  await Promise.all(dbs.map((db) => Dexie.delete(db.name)));
});

// A factory whose open() always fails, as in a browser that blocks IndexedDB.
const brokenIndexedDB = {
  open: () => {
    throw new DOMException('IndexedDB blocked', 'InvalidStateError');
  },
} as unknown as IDBFactory;

describe('RN-DAT-07: el seed como initialData del puerto de plan', () => {
  const portOn = (now: string, seed: unknown) => {
    const db = openDatabase({ name: crypto.randomUUID() });
    opened.push(db);
    return planPortWithSeed(createPlan({ db, clock: fixedClock(now) }), seed);
  };

  it.each([
    ['2026-12-27T12:00:00-06:00', '2026-12-21'],
    ['2027-01-04T12:00:00-06:00', '2027-01-04'],
  ])('caso (z): el %s, el plan real empieza el %s y pasa su validate', (now, monday) => {
    const port = portOn(now, planSeed);
    const initial = port.initialData();
    expect(initial.program.startDate).toBe(monday);
    expect(initial.exercises).toHaveLength(planSeed.exercises.length);
    const asJson: unknown = JSON.parse(JSON.stringify(initial));
    expect(port.validate(asJson, port.version)).toEqual({ ok: true, value: initial });
  });

  it('un seed no válido lanza, con el DomainError en cause', () => {
    const port = portOn('2026-12-27T12:00:00-06:00', { exercises: [] });
    expect(() => port.initialData()).toThrow(
      expect.objectContaining({
        cause: expect.objectContaining({ code: 'plan/invalid-seed' }) as unknown,
      }),
    );
  });
});

describe('compose', () => {
  it('ADR-0009: training y health comparten un solo IdGenerator (monótono por dispositivo)', () => {
    vi.mocked(kernel.createUuidV7Generator).mockClear();

    start(planSeed);

    expect(kernel.createUuidV7Generator).toHaveBeenCalledTimes(1);
  });

  it('AC-46: health guarda el dolor en la base de la app', async () => {
    const app = start(planSeed);
    await app.ready;
    const started = await app.training.startWorkout(clock.today());
    if (!started.ok) throw new Error(started.error.code);

    const recorded = await app.health.recordPain(started.value.id, {
      level: 3,
      redFlags: [],
      date: started.value.date,
    });

    expect(recorded.ok).toBe(true);
    expect(await app.health.hasPainEntry(started.value.id)).toBe(true);
  });

  it('RN-TRN-06: training cierra con el painGate de health (spec 005 T12)', async () => {
    const app = start(planSeed);
    await app.ready;
    const started = await app.training.startWorkout(clock.today());
    if (!started.ok) throw new Error(started.error.code);
    const workout = started.value;
    const view = await app.training.getWorkoutView(workout.id);
    const first = view?.sets.find((s) => s.exerciseId === workout.items[0]?.exerciseId);
    if (!first) throw new Error('no first set');
    expect((await app.training.logSet(first.id, { weightKg: 60, reps: 10 })).ok).toBe(true);
    expect((await app.training.toggleSetDone(first.id)).ok).toBe(true);

    expect(await app.training.finishWorkout(workout.id, {})).toMatchObject({
      ok: false,
      error: { code: 'training/pain-required' },
    });
    expect(
      (await app.health.recordPain(workout.id, { level: 2, redFlags: [], date: workout.date })).ok,
    ).toBe(true);
    expect(await app.training.finishWorkout(workout.id, {})).toMatchObject({
      ok: true,
      value: { status: 'completed' },
    });
  });

  it('RN-TRN-35: crea restSound sin crear el AudioContext, que espera al primer toque', () => {
    const AudioContext = vi.fn();
    vi.stubGlobal('AudioContext', AudioContext);
    try {
      const app = start(planSeed);
      expect(app.restSound).toBeDefined();
      expect(AudioContext).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('AC-38: sin navigator.wakeLock (jsdom), screenWake es null', () => {
    expect(start(planSeed).screenWake).toBeNull();
  });

  it('ready resuelve con el seed real y el plan queda cargado', async () => {
    const app = start(planSeed);

    await expect(app.ready).resolves.toBeUndefined();
    expect(await app.plan.getPosition(clock.today())).toMatchObject({ status: 'active', week: 1 });
  });

  it('ready rechaza con un seed inválido; el DomainError va en cause', async () => {
    const app = start({});

    const error: unknown = await app.ready.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).cause).toMatchObject({ code: 'plan/invalid-seed' });
  });

  it('ready rechaza con un ejercicio high (P-1)', async () => {
    const seed = structuredClone(planSeed);
    const [first] = seed.exercises;
    if (!first) throw new Error('The real seed has exercises');
    first.lumbarRisk = 'high';

    const error: unknown = await start(seed).ready.catch((e: unknown) => e);
    expect((error as Error).cause).toMatchObject({ code: 'plan/high-risk-exercise' });
  });

  it('ready rechaza si la base no abre', async () => {
    const db = openDatabase({ name: crypto.randomUUID(), indexedDB: brokenIndexedDB });

    await expect(start(planSeed, db).ready).rejects.toThrow();
  });

  it('el rechazo de ready queda manejado: no llega al manejador global', async () => {
    // jsdom never fires unhandledrejection, so the test checks that compose attaches a rejection
    // handler to `ready` itself: .catch(fn) calls then() with a function second. A vi.spyOn on
    // Promise.prototype.then recurses (Vitest uses promises), so then() is wrapped only while
    // compose runs.
    const calls: { promise: unknown; onRejected: unknown }[] = [];
    // eslint-disable-next-line @typescript-eslint/unbound-method -- only restored or invoked with .call(this)
    const originalThen = Promise.prototype.then;
    let app: ReturnType<typeof compose>;
    try {
      Promise.prototype.then = function (this: Promise<unknown>, onFulfilled, onRejected) {
        calls.push({ promise: this, onRejected });
        return originalThen.call(this, onFulfilled, onRejected);
      } as typeof originalThen;
      app = start({});
    } finally {
      Promise.prototype.then = originalThen;
    }

    expect(calls.some((c) => c.promise === app.ready && typeof c.onRejected === 'function')).toBe(
      true,
    );
    await app.ready.catch(() => undefined);
  });
});

describe('openDatabase', () => {
  it("abre 'gym-app' en la versión 5 con las tablas de plan, training, health, progression y data", async () => {
    const db = openDatabase();
    opened.push(db);
    await db.open();

    expect(db.name).toBe('gym-app');
    expect(db.verno).toBe(5);
    expect(db.tables.map((t) => t.name).sort()).toEqual([
      'blocks',
      'dataMeta',
      'exercises',
      'healthSettings',
      'painEntries',
      'programs',
      'progressionSettings',
      'sets',
      'templates',
      'workouts',
    ]);
  });
});

// Spec 011 plan §6.4 (RN-PRG-23): compose gives training and the pages a plan whose getTodayPlan
// applies plan.applyDeload while a manual deload is current. The program starts on Monday
// 4-jan-2027 (seeded that day), and the app opens on Monday 1-feb-2027, in week 5.
describe('plan decorado con el deload manual (RN-PRG-23)', () => {
  const day = (s: string) => s as LocalDate;
  const FEB_1 = day('2027-02-01');

  async function deloadWorld() {
    const db = openDatabase({ name: crypto.randomUUID() });
    await start(planSeed, db, fixedClock('2027-01-04T08:00:00-06:00')).ready;
    const app = start(planSeed, db, fixedClock('2027-02-01T08:00:00-06:00'));
    await app.ready;
    return { app, db };
  }

  type App = Awaited<ReturnType<typeof deloadWorld>>['app'];

  async function activate(app: App, on = FEB_1) {
    const started = await app.progression.startManualDeload(on);
    if (!started.ok) throw new Error(started.error.code);
  }

  const items = (plan: TodayPlan) => (plan.kind === 'workout' ? plan.plannedItems : []);

  it('AC-16: con el deload manual, getTodayPlan sale a la mitad y con RIR 4', async () => {
    const { app } = await deloadWorld();
    const before = await app.plan.getTodayPlan(FEB_1);
    expect(before).toMatchObject({ kind: 'workout', position: { week: 5, isDeloadWeek: false } });

    await activate(app);
    const after = await app.plan.getTodayPlan(FEB_1);

    expect(after).toEqual(applyDeload(before));
    expect(after.position.isDeloadWeek).toBe(true);
    expect(items(after).every((i) => i.targetRir[0] === 4 && i.targetRir[1] === 4)).toBe(true);
    // Week 5 has a factor of 0.7 (seed): 0.5 replaces it (RN-PLN-30 (t)). With 3 sets both give 2,
    // so the RIR is what changes the most this week.
    expect(after.position.volumeFactor).toBe(0.5);
  });

  it('AC-17: la sesión que se empieza lleva las series de la tarjeta', async () => {
    const { app } = await deloadWorld();
    const planned = items(applyDeload(await app.plan.getTodayPlan(FEB_1)));
    await activate(app);
    expect(items(await app.plan.getTodayPlan(FEB_1))).toEqual(planned);

    const started = await app.training.startWorkout(FEB_1);
    if (!started.ok) throw new Error(started.error.code);

    expect(started.value.items.map((i) => [i.order, i.plannedSets, i.targetRir]).sort()).toEqual(
      planned.map((i) => [i.order, i.plannedSets, i.targetRir]).sort(),
    );
  });

  it('AC-19: el domingo 7 sigue el deload; el lunes 8 vuelve al plan', async () => {
    const { app } = await deloadWorld();
    const monday8 = await app.plan.getTodayPlan(day('2027-02-08'));
    await activate(app);

    expect((await app.plan.getTodayPlan(day('2027-02-07'))).position.isDeloadWeek).toBe(true);
    expect(await app.plan.getTodayPlan(day('2027-02-08'))).toEqual(monday8);
  });

  it('AC-20: terminar el deload devuelve el plan ese mismo día', async () => {
    const { app } = await deloadWorld();
    const before = await app.plan.getTodayPlan(FEB_1);
    await activate(app);

    const ended = await app.progression.endManualDeload(FEB_1);

    expect(ended.ok).toBe(true);
    expect(await app.plan.getTodayPlan(FEB_1)).toEqual(before);
  });

  it('AC-22: una sesión en curso no cambia al activar el deload', async () => {
    const { app } = await deloadWorld();
    const started = await app.training.startWorkout(FEB_1);
    if (!started.ok) throw new Error(started.error.code);
    const sets = (await app.training.getWorkoutView(started.value.id))?.sets.length;

    await activate(app);

    const workout = await app.training.getWorkout(started.value.id);
    expect(workout?.items).toEqual(started.value.items);
    expect((await app.training.getWorkoutView(started.value.id))?.sets).toHaveLength(sets ?? -1);
  });

  it('AC-29: si isManualDeloadActive falla, el día sale sin cambios y el error se registra', async () => {
    const { app } = await deloadWorld();
    const before = await app.plan.getTodayPlan(FEB_1);
    await activate(app);
    const boom = new Error('settings');
    vi.spyOn(app.progression, 'isManualDeloadActive').mockRejectedValue(boom);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(await app.plan.getTodayPlan(FEB_1)).toEqual(before);
    expect(error).toHaveBeenCalledWith(boom);
  });

  it('AC-1: en la semana 15, un manual que se solapa no cambia nada', async () => {
    const { app, db } = await deloadWorld();
    const week15 = day('2027-04-12');
    const before = await app.plan.getTodayPlan(week15);
    expect(before.position).toMatchObject({ week: 15, isDeloadWeek: true });

    await putManualDeload(db, '2027-04-08');

    expect(await app.plan.getTodayPlan(week15)).toEqual(before);
  });

  it('getWeekPlan no se decora (la tira de días no muestra series)', async () => {
    const { app } = await deloadWorld();
    const before = await app.plan.getWeekPlan(FEB_1);
    await activate(app);

    const after = await app.plan.getWeekPlan(FEB_1);
    expect(after).toEqual(before);
    expect(after.map((d) => d.position.isDeloadWeek)).toEqual(Array(7).fill(false));
  });

  it('progression lee el plan original: con el deload manual, la causa es solo manual', async () => {
    const { app } = await deloadWorld();
    await activate(app);

    expect((await app.progression.getDeloadStatus(FEB_1)).activeReasons).toEqual(['manual']);
    expect(await app.progression.getSuggestions([])).toEqual(new Map());
  });

  it('el deload manual da sugerencias de deload en la sesión (AC-17, RN-PRG-02)', async () => {
    const { app } = await deloadWorld();
    await activate(app);
    const started = await app.training.startWorkout(FEB_1);
    if (!started.ok) throw new Error(started.error.code);
    const first = started.value.items[0]?.exerciseId;
    if (!first) throw new Error('no item');

    expect((await app.progression.getSuggestion(first, null))?.kind).toBe('deload');
  });
});

// Spec 014 §4.2 (RN-HLT-23): the threshold of health reaches progression and the notice of "Hoy"
// through compose. Full body A falls on Wednesday 2026-11-25 and Monday 2026-11-30.
describe('umbral de dolor configurado (spec 014, RN-HLT-17, RN-PRG-04, RN-PRG-20)', () => {
  const BENCH = '01a1e960-d60b-70b0-9bc5-86e186b54b58' as ID; // Press de banca con barra
  const TODAY = '2026-12-04' as LocalDate;
  const top: Logged[] = [
    [60, 10, 1],
    [60, 10, 1],
    [60, 10, 1],
  ];

  afterEach(closeTestDatabases);

  async function withPain2Twice() {
    const env = await setup();
    await closeDay(env, '2026-11-25', { [BENCH]: top }, { level: 2 });
    await closeDay(env, '2026-11-30', { [BENCH]: top }, { level: 2 });
    env.time.set('2026-12-04T08:00:00-06:00');
    const { health, progression } = env.services;
    const read = async () => ({
      suggestion: await progression.getSuggestion(BENCH, null),
      summary: await health.getPainSummary(),
      deload: await progression.getDeloadStatus(TODAY),
    });
    return { health, read };
  }

  it('AC-11, AC-12: con 1, dolor 2 baja la carga, avisa en "Hoy" y recomienda la descarga; AC-13: con 3, nada', async () => {
    const { health, read } = await withPain2Twice();
    const usual = await read();
    expect(usual).toMatchObject({
      suggestion: { kind: 'increase', targetWeightKg: 62.5 },
      summary: { notice: null },
      deload: { recommended: false },
    });

    expect((await health.setPainThreshold(1)).ok).toBe(true);
    const strict = await read();
    expect(strict).toMatchObject({
      suggestion: { kind: 'decrease', targetWeightKg: 52.5, reason: { ruleId: 'RN-PRG-04' } },
      summary: { notice: { cause: 'over_threshold_2x' } },
      deload: { active: false, recommended: true, recommendedReasons: ['pain_2_sessions'] },
    });
    expect(strict.summary.notice?.message).toMatch(
      /^Espalda baja por encima de 1\/10 en las 2 últimas sesiones\./,
    );

    expect((await health.setPainThreshold(3)).ok).toBe(true);
    expect((await read()).summary).toEqual(usual.summary);
    expect((await read()).deload).toEqual(usual.deload);
    expect((await read()).suggestion).toMatchObject({ kind: 'increase', targetWeightKg: 62.5 });
  });
});
