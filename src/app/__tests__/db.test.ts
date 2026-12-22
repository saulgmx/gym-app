import 'fake-indexeddb/auto';
import { Dexie } from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { dataStores } from '@/modules/data';
import { createHealth, healthSettingsStores, healthStores } from '@/modules/health';
import { createPlan, planStores } from '@/modules/plan';
import { progressionStores } from '@/modules/progression';
import { createTraining, trainingStores, type SetLog } from '@/modules/training';
import { fixedClock, sequentialIds, type LocalDate } from '@/shared/kernel';
import { openDatabase } from '../db';
import planSeed from '../seed/plan-seed.json';

// RNF-09, P-2: a device on an older version opens the current one without losing data.
// Spec 002 AC-38: version 1 with the plan loaded. Spec 005 AC-46: version 2 with a workout in
// progress; version 3 adds health's painEntries. Spec 011 AC-23: version 3 with data; version 4
// adds progression's progressionSettings. Spec 014 AC-32: version 4 with data; version 5 adds
// health's healthSettings and data's dataMeta.

// The schema v0.7.0 published, written out: with the code's constants, moving a table into a
// published version would change both sides and the test would not see it (spec 014 plan §4).
const V1 = {
  exercises: 'id, name, muscleGroup, lumbarRisk',
  programs: 'id',
  blocks: 'id, programId',
  templates: 'id, blockId',
};
const V2 = {
  ...V1,
  workouts: 'id, date, status, templateId',
  sets: 'id, workoutId, exerciseId, [exerciseId+completedAt]',
};
const V3 = { ...V2, painEntries: 'id, &workoutId' };
const V4 = { ...V3, progressionSettings: 'id' };

const monday = fixedClock('2026-11-16T18:00:00-06:00');
const dump = (db: Dexie, tables: string[]) => Promise.all(tables.map((t) => db.table(t).toArray()));

const opened: Dexie[] = [];

afterEach(async () => {
  const names = new Set(opened.map((db) => db.name));
  for (const db of opened.splice(0)) db.close();
  await Promise.all([...names].map((name) => Dexie.delete(name)));
});

describe('openDatabase', () => {
  it('AC-38: una base v1 con el plan sube a la versión actual sin perder el plan ni startDate', async () => {
    const name = crypto.randomUUID();
    const v1 = new Dexie(name);
    v1.version(1).stores(planStores);
    opened.push(v1);
    const seeded = await createPlan({
      db: v1,
      clock: fixedClock('2026-11-18T08:00:00-06:00'),
    }).ensureSeeded(planSeed);
    expect(seeded.ok).toBe(true);
    const before = await Promise.all(
      Object.keys(planStores).map((table) => v1.table(table).toArray()),
    );
    v1.close();

    const current = openDatabase({ name });
    opened.push(current);
    await current.open();

    expect(current.verno).toBe(5);
    expect(
      await Promise.all(Object.keys(planStores).map((table) => current.table(table).toArray())),
    ).toEqual(before);
    expect((await current.table('programs').toArray())[0]).toMatchObject({
      startDate: '2026-11-16',
    });
    expect(await current.table('workouts').count()).toBe(0);
    expect(await current.table('sets').count()).toBe(0);
    expect(await current.table('painEntries').count()).toBe(0);
  });

  it('AC-46: una base v2 con un workout en curso sube a la versión actual intacta y acepta el dolor de ese workout', async () => {
    const name = crypto.randomUUID();
    const v2 = new Dexie(name);
    v2.version(1).stores(planStores);
    v2.version(2).stores({ ...planStores, ...trainingStores });
    opened.push(v2);
    const plan = createPlan({ db: v2, clock: monday });
    expect((await plan.ensureSeeded(planSeed)).ok).toBe(true);
    const training = createTraining({
      db: v2,
      clock: monday,
      ids: sequentialIds('t'),
      plan,
      suggestions: { getPrefill: () => Promise.resolve(null) },
      painGate: { hasPainEntry: () => Promise.resolve(false) },
    });
    const started = await training.startWorkout('2026-11-16' as LocalDate);
    if (!started.ok) throw new Error(started.error.code);
    const workout = started.value;
    // One set done, so the workout has real data to keep (and could be closed, RN-TRN-22).
    const first = (await v2.table<SetLog>('sets').toArray()).find(
      (s) => s.exerciseId === workout.items[0]?.exerciseId && s.setNumber === 1,
    );
    if (!first) throw new Error('no first set');
    expect((await training.logSet(first.id, { weightKg: 60, reps: 10, rir: 2 })).ok).toBe(true);
    expect((await training.toggleSetDone(first.id)).ok).toBe(true);
    const tables = [...Object.keys(planStores), ...Object.keys(trainingStores)];
    const before = await dump(v2, tables);
    v2.close();

    const v3 = openDatabase({ name });
    opened.push(v3);
    await v3.open();

    expect(v3.verno).toBe(5);
    expect(await dump(v3, tables)).toEqual(before);
    expect(await v3.table('painEntries').count()).toBe(0);
    expect(Object.keys(healthStores)).toEqual(['painEntries']);

    const health = createHealth({ db: v3, clock: monday, ids: sequentialIds('p') });
    const recorded = await health.recordPain(workout.id, {
      level: 2,
      redFlags: [],
      date: workout.date,
    });
    expect(recorded.ok).toBe(true);
    expect(await health.hasPainEntry(workout.id)).toBe(true);
    expect(await v3.table('workouts').get(workout.id)).toMatchObject({ status: 'in_progress' });
  });

  it('spec 011 AC-23: una base v3 con datos sube a la versión actual sin perder nada y sin deload manual', async () => {
    const name = crypto.randomUUID();
    const v3 = new Dexie(name);
    v3.version(1).stores(planStores);
    v3.version(2).stores({ ...planStores, ...trainingStores });
    v3.version(3).stores({ ...planStores, ...trainingStores, ...healthStores });
    opened.push(v3);
    const plan = createPlan({ db: v3, clock: monday });
    expect((await plan.ensureSeeded(planSeed)).ok).toBe(true);
    const health = createHealth({ db: v3, clock: monday, ids: sequentialIds('p') });
    const training = createTraining({
      db: v3,
      clock: monday,
      ids: sequentialIds('t'),
      plan,
      suggestions: { getPrefill: () => Promise.resolve(null) },
      painGate: health.painGate,
    });
    const started = await training.startWorkout('2026-11-16' as LocalDate);
    if (!started.ok) throw new Error(started.error.code);
    const recorded = await health.recordPain(started.value.id, {
      level: 3,
      redFlags: [],
      date: started.value.date,
    });
    expect(recorded.ok).toBe(true);
    const tables = [
      ...Object.keys(planStores),
      ...Object.keys(trainingStores),
      ...Object.keys(healthStores),
    ];
    const before = await dump(v3, tables);
    v3.close();

    const v4 = openDatabase({ name });
    opened.push(v4);
    await v4.open();

    expect(v4.verno).toBe(5);
    expect(await dump(v4, tables)).toEqual(before);
    expect(Object.keys(progressionStores)).toEqual(['progressionSettings']);
    expect(await v4.table('progressionSettings').count()).toBe(0);
  });

  it('spec 014 AC-32: una base v4 de v0.7.0 con sesiones, dolor y descarga manual sube a v5 intacta, con las dos tablas nuevas vacías', async () => {
    const name = crypto.randomUUID();
    const v4 = new Dexie(name);
    v4.version(1).stores(V1);
    v4.version(2).stores(V2);
    v4.version(3).stores(V3);
    v4.version(4).stores(V4);
    opened.push(v4);
    const plan = createPlan({ db: v4, clock: monday });
    expect((await plan.ensureSeeded(planSeed)).ok).toBe(true);
    const health = createHealth({ db: v4, clock: monday, ids: sequentialIds('p') });
    const training = createTraining({
      db: v4,
      clock: monday,
      ids: sequentialIds('t'),
      plan,
      suggestions: { getPrefill: () => Promise.resolve(null) },
      painGate: health.painGate,
    });
    const started = await training.startWorkout('2026-11-16' as LocalDate);
    if (!started.ok) throw new Error(started.error.code);
    const workout = started.value;
    const [first] = await v4.table<SetLog>('sets').toArray();
    if (!first) throw new Error('no first set');
    expect((await training.logSet(first.id, { weightKg: 60, reps: 10, rir: 2 })).ok).toBe(true);
    expect((await training.toggleSetDone(first.id)).ok).toBe(true);
    const pain = { level: 4, redFlags: [], date: workout.date };
    expect((await health.recordPain(workout.id, pain)).ok).toBe(true);
    expect((await training.finishWorkout(workout.id, {})).ok).toBe(true);
    await v4.table('progressionSettings').put({ id: 'singleton', manualDeloadFrom: '2026-11-16' });
    const before = await dump(v4, Object.keys(V4));
    expect(before.every((rows) => rows.length > 0)).toBe(true);
    v4.close();

    const v5 = openDatabase({ name });
    opened.push(v5);
    await v5.open();

    expect(v5.verno).toBe(5);
    expect(await dump(v5, Object.keys(V4))).toEqual(before);
    expect(await v5.table('healthSettings').count()).toBe(0);
    const migrated = createHealth({ db: v5, clock: monday, ids: sequentialIds('q') });
    expect(await migrated.getPainThreshold()).toBe(3);
    expect(await v5.table('dataMeta').count()).toBe(0);
  });

  it('spec 014: las versiones publicadas no cambian; las tablas nuevas van aparte, en la v5', () => {
    expect({ ...planStores, ...trainingStores, ...healthStores, ...progressionStores }).toEqual(V4);
    expect(healthSettingsStores).toEqual({ healthSettings: 'id' });
    expect(dataStores).toEqual({ dataMeta: 'id' });
  });
});
