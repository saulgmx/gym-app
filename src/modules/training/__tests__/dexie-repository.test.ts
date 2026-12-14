import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixedClock, sequentialIds, type ID, type Instant, type LocalDate } from '@/shared/kernel';
import { createTraining, trainingStores } from '..';
import type { SetLog, Workout } from '../domain/types';
import { dominadas, jalon, plan, prensa } from './fixtures/plan';

// Integration through the public API with IndexedDB in memory (AC-2, AC-4, AC-12, RN-TRN-03,
// RN-TRN-18, QS-03). Each test opens its own database, as app/db.ts will (plan §4).

const date = (s: string) => s as LocalDate;
const saturday = fixedClock('2026-11-21T09:30:00-06:00');

const noSuggestions = { getPrefill: () => Promise.resolve(null) };
const withPain = { hasPainEntry: () => Promise.resolve(true) }; // RN-TRN-06

const opened: Dexie[] = [];

function openDb(name: string = crypto.randomUUID()): Dexie {
  const db = new Dexie(name);
  db.version(1).stores(trainingStores);
  opened.push(db);
  return db;
}

afterEach(async () => {
  vi.restoreAllMocks();
  const names = new Set(opened.map((db) => db.name));
  for (const db of opened.splice(0)) db.close();
  await Promise.all([...names].map((name) => Dexie.delete(name)));
});

// Each instance gets its own ID prefix, as two devices or tabs would.
const training = (db: Dexie, prefix = 'id') =>
  createTraining({
    db,
    clock: saturday,
    ids: sequentialIds(prefix),
    plan,
    suggestions: noSuggestions,
    painGate: withPain,
  });

const ok = <T>(result: { ok: true; value: T } | { ok: false; error: { code: string } }) => {
  if (!result.ok) throw new Error(`Expected ok, got ${result.error.code}`);
  return result.value;
};

async function dump(db: Dexie) {
  const [workouts, sets] = await Promise.all([
    db.table<Workout>('workouts').toArray(),
    db.table<SetLog>('sets').toArray(),
  ]);
  return { workouts, sets };
}

async function setsOf(db: Dexie, exerciseId: string) {
  const sets = await db.table<SetLog>('sets').where('exerciseId').equals(exerciseId).toArray();
  return sets.sort((a, b) => a.setNumber - b.setNumber);
}

async function firstSet(db: Dexie, exerciseId: string, n = 1) {
  const found = (await setsOf(db, exerciseId)).find((s) => s.setNumber === n);
  if (!found) throw new Error(`${exerciseId} ${String(n)}`);
  return found.id;
}

describe('startWorkout', () => {
  it('AC-2: dos startWorkout a la vez desde dos conexiones dejan una sola sesión activa', async () => {
    const name = crypto.randomUUID();
    const [a, b] = [training(openDb(name), 'a'), training(openDb(name), 'b')];

    const results = await Promise.all([
      a.startWorkout(date('2026-11-21')),
      b.startWorkout(date('2026-11-21')),
    ]);

    const created = results.filter((r) => r.ok);
    const rejected = results.filter((r) => !r.ok);
    expect(created).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const winner = ok(created[0] ?? rejected[0] ?? results[0]);
    expect(rejected[0]).toMatchObject({
      error: { code: 'training/workout-already-active', details: { workoutId: winner.id } },
    });
    const { workouts, sets } = await dump(openDb(name));
    expect(workouts.map((w) => w.id)).toEqual([winner.id]);
    expect(sets).toHaveLength(3);
  });

  it('guarda el workout y sus series tal cual (objetos del dominio)', async () => {
    const db = openDb();
    const workout = ok(await training(db).startWorkout(date('2026-11-21')));
    const { workouts, sets } = await dump(db);
    expect(workouts).toEqual([workout]);
    expect(sets.map((s) => [s.exerciseId, s.setNumber, s.workoutId])).toEqual(
      expect.arrayContaining([
        ['prensa', 1, workout.id],
        ['prensa', 2, workout.id],
        ['dominadas', 1, workout.id],
      ]) as unknown,
    );
  });
});

describe('recuperar la sesión', () => {
  it('AC-4, QS-03: iniciar, registrar 3 series y abrir otra instancia → todo sigue', async () => {
    const name = crypto.randomUUID();
    const db = openDb(name);
    const service = training(db);
    const workout = ok(await service.startWorkout(date('2026-11-21')));
    for (const [exerciseId, n, values] of [
      ['prensa', 1, { weightKg: 60, reps: 10 }],
      ['prensa', 2, { reps: 9 }],
      ['dominadas', 1, { weightKg: -20, reps: 7 }],
    ] as const) {
      const setId = await firstSet(db, exerciseId, n);
      ok(await service.logSet(setId, values));
      ok(await service.toggleSetDone(setId));
    }
    db.close();

    const reopened = training(openDb(name), 'other');

    expect(await reopened.getActiveWorkout()).toEqual(workout);
    const view = await reopened.getWorkoutView(workout.id);
    expect(view?.sets.map((s) => [s.exerciseId, s.setNumber, s.weightKg, s.reps, s.done])).toEqual([
      ['prensa', 1, 60, 10, true],
      ['prensa', 2, 60, 9, true],
      ['dominadas', 1, -20, 7, true],
    ]);
  });
});

describe('escrituras', () => {
  it('RN-TRN-03: logSet escribe antes de devolver (AC-12)', async () => {
    const db = openDb();
    const service = training(db);
    ok(await service.startWorkout(date('2026-11-21')));
    const setId = await firstSet(db, 'prensa');

    ok(await service.logSet(setId, { weightKg: 60 }));

    expect((await db.table<SetLog>('sets').get(setId))?.weightKg).toBe(60);
  });

  it('RN-TRN-11: marcar y heredar el peso se escriben juntos', async () => {
    const db = openDb();
    const service = training(db);
    ok(await service.startWorkout(date('2026-11-21')));
    const setId = await firstSet(db, 'prensa');
    ok(await service.logSet(setId, { weightKg: 60, reps: 10 }));

    ok(await service.toggleSetDone(setId));

    expect((await setsOf(db, 'prensa')).map((s) => [s.done, s.weightKg])).toEqual([
      [true, 60],
      [false, 60],
    ]);
  });

  it('un error del dominio no escribe nada', async () => {
    const db = openDb();
    const service = training(db);
    ok(await service.startWorkout(date('2026-11-21')));
    const setId = await firstSet(db, 'prensa');
    const before = await dump(db);

    expect((await service.logSet(setId, { weightKg: 60.1 })).ok).toBe(false);
    expect((await service.toggleSetDone(setId)).ok).toBe(false);

    expect(await dump(db)).toEqual(before);
  });

  it('RN-TRN-13: elegir la alternativa cambia el workout y sus series en una transacción', async () => {
    const db = openDb();
    const service = training(db);
    const workout = ok(await service.startWorkout(date('2026-11-21')));

    ok(await service.chooseExercise(workout.id, dominadas.id, jalon.id));

    const { workouts } = await dump(db);
    expect(workouts[0]?.items[1]?.exerciseId).toBe('jalon');
    expect(await setsOf(db, 'dominadas')).toEqual([]);
    expect(await setsOf(db, 'jalon')).toHaveLength(1);
  });

  it('RN-TRN-10: quitar una serie la borra y renumera las siguientes', async () => {
    const db = openDb();
    const service = training(db);
    const workout = ok(await service.startWorkout(date('2026-11-21')));
    const extra = ok(await service.addExtraSet(workout.id, prensa.id));

    ok(await service.removeSet(await firstSet(db, 'prensa', 2)));

    expect((await setsOf(db, 'prensa')).map((s) => [s.setNumber, s.isExtra])).toEqual([
      [1, false],
      [2, true],
    ]);
    expect((await db.table<SetLog>('sets').get(extra.id))?.setNumber).toBe(2);
  });

  it('RN-TRN-15: descartar se guarda y deja iniciar otra', async () => {
    const db = openDb();
    const service = training(db);
    const workout = ok(await service.startWorkout(date('2026-11-21')));

    ok(await service.discardWorkout(workout.id));

    expect((await dump(db)).workouts[0]?.status).toBe('discarded');
    expect(await service.getActiveWorkout()).toBeUndefined();
    const second = ok(await service.startWorkout(date('2026-11-21')));
    // The discarded workout keeps its 3 sets; the new one only sees its own.
    expect((await dump(db)).sets).toHaveLength(6);
    expect((await service.getWorkoutView(second.id))?.sets).toHaveLength(3);
  });

  it('RN-TRN-18: si la base falla a mitad de un cambio, rechaza y no queda nada a medias', async () => {
    const db = openDb();
    const service = training(db);
    ok(await service.startWorkout(date('2026-11-21')));
    const [first, second] = [await firstSet(db, 'prensa', 1), await firstSet(db, 'prensa', 2)];
    ok(await service.logSet(first, { weightKg: 60, reps: 10 }));
    const before = await dump(db);
    // The inherited weight (RN-TRN-11) is the second write of the transaction: make it fail.
    db.table('sets').hook('updating', (_mods, key) => {
      if (key === second) throw new Error('disk failure');
    });

    await expect(service.toggleSetDone(first)).rejects.toThrow(/disk failure/);

    expect(await dump(db)).toEqual(before);
  });
});

describe('getExerciseHistory', () => {
  it('RN-TRN-08: encuentra las sesiones completadas del ejercicio en la base', async () => {
    const db = openDb();
    const service = training(db);
    const workout = ok(await service.startWorkout(date('2026-11-21')));
    const setId = await firstSet(db, 'prensa');
    ok(await service.logSet(setId, { weightKg: 60, reps: 10 }));
    ok(await service.toggleSetDone(setId));
    // Phase 2 cannot close a session; the test closes it in storage (phase 3 does it for real).
    await db.table<Workout>('workouts').update(workout.id, {
      status: 'completed',
      finishedAt: '2026-11-21T10:30:00-06:00' as Instant,
    });

    const [session] = await service.getExerciseHistory(prensa.id);

    expect(session).toMatchObject({
      workoutId: workout.id,
      date: '2026-11-21',
      repRange: [8, 12],
      plannedSets: 2, // the item's, not the one done set (spec 010 T8)
    });
    expect(session?.sets.map((s) => s.id)).toEqual([setId]);
    expect(await service.getExerciseHistory(jalon.id)).toEqual([]);
  });

  it('RN-TRN-08: plannedSets de cada workout guardado, con dos planificaciones distintas', async () => {
    const db = openDb();
    const service = training(db);
    const workout = ok(await service.startWorkout(date('2026-11-21')));
    const setId = await firstSet(db, 'prensa');
    ok(await service.logSet(setId, { weightKg: 60, reps: 10 }));
    ok(await service.toggleSetDone(setId));
    const stored = await db.table<Workout>('workouts').get(workout.id);
    if (!stored) throw new Error('workout not stored');
    await db.table<Workout>('workouts').update(workout.id, {
      status: 'completed',
      finishedAt: '2026-11-21T10:30:00-06:00' as Instant,
    });
    // A second, older session where the plan had 5 sets of prensa (another block).
    const older = 'older' as ID;
    await db.table<Workout>('workouts').add({
      ...stored,
      id: older,
      date: date('2026-11-14'),
      plannedFor: date('2026-11-14'),
      startedAt: '2026-11-14T09:00:00-06:00' as Instant,
      status: 'completed',
      items: stored.items.map((i) => (i.exerciseId === prensa.id ? { ...i, plannedSets: 5 } : i)),
    });
    await db.table<SetLog>('sets').add({
      id: 'older-1' as ID,
      workoutId: older,
      exerciseId: prensa.id,
      setNumber: 1,
      weightKg: 57.5,
      reps: 10,
      rir: 2,
      done: true,
      isExtra: false,
    });

    const sessions = await service.getExerciseHistory(prensa.id);

    expect(sessions.map((s) => [s.workoutId, s.plannedSets])).toEqual([
      [workout.id, 2],
      [older, 5],
    ]);
  });
});

describe('cerrar y días hechos (spec 005, contrato v1.22)', () => {
  // Starts a session on `day`, marks Prensa 1 and closes it.
  async function closeOn(service: ReturnType<typeof training>, db: Dexie, day: string) {
    const workout = ok(await service.startWorkout(date(day)));
    const setId = (await setsOf(db, 'prensa')).find(
      (s) => s.workoutId === workout.id && s.setNumber === 1,
    )?.id;
    if (!setId) throw new Error('no Prensa set');
    ok(await service.logSet(setId, { weightKg: 60, reps: 10 }));
    ok(await service.toggleSetDone(setId));
    return ok(await service.finishWorkout(workout.id, { notes: 'Bien' }));
  }

  it('RN-TRN-22: el cierre se guarda y otra conexión lo ve completed (AC-18)', async () => {
    const name = crypto.randomUUID();
    const closed = await closeOn(training(openDb(name)), openDb(name), '2026-11-21');

    const { workouts } = await dump(openDb(name));

    expect(workouts).toEqual([closed]);
    expect(closed).toMatchObject({
      status: 'completed',
      finishedAt: saturday.now(),
      notes: 'Bien',
    });
  });

  it('RN-TRN-26: listWorkouts lee de la base solo los completed del rango, en orden', async () => {
    const db = openDb();
    const service = training(db);
    const first = await closeOn(service, db, '2026-11-20');
    const discarded = ok(await service.startWorkout(date('2026-11-21')));
    ok(await service.discardWorkout(discarded.id));
    const last = await closeOn(service, db, '2026-11-22');
    ok(await service.startWorkout(date('2026-11-21'))); // in progress, inside the range

    const listed = await service.listWorkouts({ from: date('2026-11-20'), to: date('2026-11-22') });

    expect(listed.map((w) => w.id)).toEqual([last.id, first.id]);
  });

  it('RN-TRN-24: dos startWorkout a la vez de un día ya hecho, desde dos conexiones, no crean nada', async () => {
    const name = crypto.randomUUID();
    const db = openDb(name);
    await closeOn(training(db, 'x'), db, '2026-11-21');
    const [a, b] = [training(openDb(name), 'a'), training(openDb(name), 'b')];

    const results = await Promise.all([
      a.startWorkout(date('2026-11-21')),
      b.startWorkout(date('2026-11-21')),
    ]);

    expect(results).toEqual([
      expect.objectContaining({
        ok: false,
        error: expect.objectContaining({ code: 'training/already-done' }) as unknown,
      }),
      expect.objectContaining({
        ok: false,
        error: expect.objectContaining({ code: 'training/already-done' }) as unknown,
      }),
    ]);
    expect((await dump(openDb(name))).workouts).toHaveLength(1);
  });
});

describe('historial con Dexie (RN-TRN-28)', () => {
  // Starts a session on `day` and marks the first `n` Prensa sets done; closes it if asked.
  async function sessionOn(
    service: ReturnType<typeof training>,
    db: Dexie,
    day: string,
    n: number,
    end: 'close' | 'discard' | 'keep',
  ) {
    const workout = ok(await service.startWorkout(date(day)));
    const own = (await setsOf(db, 'prensa'))
      .filter((s) => s.workoutId === workout.id)
      .sort((a, b) => a.setNumber - b.setNumber)
      .slice(0, n);
    for (const set of own) {
      ok(await service.logSet(set.id, { weightKg: 60, reps: 10 }));
      ok(await service.toggleSetDone(set.id));
    }
    if (end === 'close') return ok(await service.finishWorkout(workout.id, {}));
    if (end === 'discard') ok(await service.discardWorkout(workout.id));
    return workout;
  }

  it('RN-TRN-28: lee de la base solo los completed, cada uno con sus propias series', async () => {
    const db = openDb();
    const service = training(db);
    const first = await sessionOn(service, db, '2026-11-18', 1, 'close');
    await sessionOn(service, db, '2026-11-19', 2, 'discard');
    const last = await sessionOn(service, db, '2026-11-20', 2, 'close');
    await sessionOn(service, db, '2026-11-21', 1, 'keep'); // in progress

    const history = await service.listWorkoutHistory();

    expect(history.map((e) => [e.workout.id, e.summary.setsDone])).toEqual([
      [last.id, 2],
      [first.id, 1],
    ]);
    expect(history[0]?.workout).toEqual(last);
  });
});

describe('días hechos con Dexie (RN-TRN-23, 24)', () => {
  async function closeStarted(service: ReturnType<typeof training>, db: Dexie, workoutId: ID) {
    const setId = (await setsOf(db, 'prensa')).find(
      (s) => s.workoutId === workoutId && s.setNumber === 1,
    )?.id;
    if (!setId) throw new Error('no Prensa set');
    ok(await service.logSet(setId, { weightKg: 60, reps: 10 }));
    ok(await service.toggleSetDone(setId));
    return ok(await service.finishWorkout(workoutId, {}));
  }

  // Since spec 005b the Wednesday is blocked too, but as a day already trained (RN-TRN-27), not
  // as a plan day already done: the error code tells the two rules apart.
  it('RN-TRN-23: el viernes hecho el miércoles marca el viernes, no el miércoles (AC-33)', async () => {
    const db = openDb();
    const service = training(db);
    const friday = ok(
      await service.startWorkout(date('2026-11-18'), { plannedFor: date('2026-11-20') }),
    );
    await closeStarted(service, db, friday.id);

    expect(
      await service.startWorkout(date('2026-11-21'), { plannedFor: date('2026-11-20') }),
    ).toMatchObject({ ok: false, error: { code: 'training/already-done' } });
    expect(await service.startWorkout(date('2026-11-18'))).toMatchObject({
      ok: false,
      error: { code: 'training/day-already-trained' },
    });
  });

  it('RN-TRN-24: con un día hecho y una sesión activa, gana workout-already-active', async () => {
    const db = openDb();
    const service = training(db);
    const done = ok(await service.startWorkout(date('2026-11-20')));
    await closeStarted(service, db, done.id);
    ok(await service.startWorkout(date('2026-11-16')));

    expect(await service.startWorkout(date('2026-11-20'))).toMatchObject({
      ok: false,
      error: { code: 'training/workout-already-active' },
    });
  });
});

// Spec 005b: a real day (the workout's date) has at most one completed session. Checked in
// createIfAllowed after RN-TRN-01 and RN-TRN-24, in the same transaction.
describe('un día ya entrenado con Dexie (RN-TRN-27)', () => {
  async function closeStarted(service: ReturnType<typeof training>, db: Dexie, workoutId: ID) {
    const setId = (await setsOf(db, 'prensa')).find(
      (s) => s.workoutId === workoutId && s.setNumber === 1,
    )?.id;
    if (!setId) throw new Error('no Prensa set');
    ok(await service.logSet(setId, { weightKg: 60, reps: 10 }));
    ok(await service.toggleSetDone(setId));
    return ok(await service.finishWorkout(workoutId, {}));
  }

  it('RN-TRN-27: con una sesión cerrada el sábado, otro día del plan ese sábado → day-already-trained, sin crear nada (AC-1)', async () => {
    const db = openDb();
    const service = training(db);
    const closed = ok(await service.startWorkout(date('2026-11-21')));
    await closeStarted(service, db, closed.id);

    const result = await service.startWorkout(date('2026-11-21'), {
      plannedFor: date('2026-11-20'),
    });

    expect(result).toMatchObject({ ok: false, error: { code: 'training/day-already-trained' } });
    expect((await dump(db)).workouts).toHaveLength(1);
  });

  it('RN-TRN-27: cuenta el date, no el plannedFor: el viernes hecho el miércoles bloquea el miércoles y no el sábado', async () => {
    const db = openDb();
    const service = training(db);
    const friday = ok(
      await service.startWorkout(date('2026-11-18'), { plannedFor: date('2026-11-20') }),
    );
    await closeStarted(service, db, friday.id);

    expect(
      await service.startWorkout(date('2026-11-18'), { plannedFor: date('2026-11-16') }),
    ).toMatchObject({ ok: false, error: { code: 'training/day-already-trained' } });
    expect(
      (await service.startWorkout(date('2026-11-21'), { plannedFor: date('2026-11-16') })).ok,
    ).toBe(true);
  });

  it('RN-TRN-27: el mismo día del plan sigue dando already-done (RN-TRN-24 va antes) (AC-2)', async () => {
    const db = openDb();
    const service = training(db);
    const closed = ok(await service.startWorkout(date('2026-11-21')));
    await closeStarted(service, db, closed.id);

    expect(await service.startWorkout(date('2026-11-21'))).toMatchObject({
      ok: false,
      error: { code: 'training/already-done' },
    });
  });

  it('RN-TRN-27: con una sesión activa gana workout-already-active (AC-3)', async () => {
    const db = openDb();
    const service = training(db);
    const closed = ok(await service.startWorkout(date('2026-11-21')));
    await closeStarted(service, db, closed.id);
    // Broken data: a session in progress although the day is trained (RN-TRN-27 forbids it).
    const active = { ...closed, id: 'activo' as ID, status: 'in_progress' as const };
    delete active.finishedAt;
    await db.table<Workout>('workouts').add(active);

    expect(
      await service.startWorkout(date('2026-11-21'), { plannedFor: date('2026-11-20') }),
    ).toMatchObject({ ok: false, error: { code: 'training/workout-already-active' } });
  });

  it('RN-TRN-27: una sesión descartada ese día no lo impide (AC-4)', async () => {
    const db = openDb();
    const service = training(db);
    const discarded = ok(await service.startWorkout(date('2026-11-21')));
    ok(await service.discardWorkout(discarded.id));

    expect(
      (await service.startWorkout(date('2026-11-21'), { plannedFor: date('2026-11-20') })).ok,
    ).toBe(true);
  });

  it('RN-TRN-27: dos startWorkout a la vez en un día ya entrenado, desde dos conexiones, no crean nada (AC-7)', async () => {
    const name = crypto.randomUUID();
    const db = openDb(name);
    const service = training(db, 'x');
    const closed = ok(await service.startWorkout(date('2026-11-21')));
    await closeStarted(service, db, closed.id);
    const [a, b] = [training(openDb(name), 'a'), training(openDb(name), 'b')];

    const results = await Promise.all([
      a.startWorkout(date('2026-11-21'), { plannedFor: date('2026-11-20') }),
      b.startWorkout(date('2026-11-21'), { plannedFor: date('2026-11-20') }),
    ]);

    expect(results).toEqual([
      expect.objectContaining({
        ok: false,
        error: expect.objectContaining({ code: 'training/day-already-trained' }) as unknown,
      }),
      expect.objectContaining({
        ok: false,
        error: expect.objectContaining({ code: 'training/day-already-trained' }) as unknown,
      }),
    ]);
    expect((await dump(openDb(name))).workouts).toHaveLength(1);
  });
});
