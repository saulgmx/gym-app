import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RedFlag } from '@/modules/health';
import type { SetLog, Workout } from '@/modules/training';
import type { ID, LocalDate } from '@/shared/kernel';
import type { AppServices } from '../context';
import { closeTestDatabases, lastTestDatabase } from './test-app';
import { exportText } from './test-backup';
import { setup } from './test-sessions';

// Spec 010 (RF-12): the weight starts prefilled with the suggestion when a session starts, with
// the real modules wired by compose, the seed and IndexedDB in memory (plan §8). Full body A falls
// on Wednesday 2026-11-25 (week 2), Monday 2026-11-30 and Friday 2026-12-04 (week 3); from week 2
// on, Press de banca and Dominadas are 3 × 6-10 and Dead bug 2 × 8-10 (spec §4).

const BENCH = '01a1e960-d60b-70b0-9bc5-86e186b54b58' as ID; // Press de banca con barra
const DB_BENCH = '01a1e960-d60c-7d09-a96d-43eca49308f7' as ID; // Press de banca con mancuernas
const PRESS = '01a1e960-d600-7682-9716-3d427c486ef8' as ID; // Prensa de piernas
const PULL_UP = '01a1e960-d612-7c22-8c83-fd934b7eb862' as ID; // Dominadas
const DEAD_BUG = '01a1e960-d620-7615-bdee-02d866d61be3' as ID; // Dead bug

const EARLIER = '2026-11-25';
const LAST = '2026-11-30';
const TODAY = '2026-12-04';

afterEach(async () => {
  vi.restoreAllMocks();
  await closeTestDatabases();
});

type Env = Awaited<ReturnType<typeof setup>>;
/** `[weightKg, reps, rir]` of one planned set, in setNumber order. */
type Logged = [number | null, number, number | null];

async function start(env: Env, on: string): Promise<Workout> {
  env.time.set(`${on}T18:00:00-06:00`);
  const started = await env.services.training.startWorkout(on as LocalDate);
  if (!started.ok) throw new Error(started.error.code);
  return started.value;
}

async function setsOf(services: AppServices, workoutId: ID, exerciseId: ID): Promise<SetLog[]> {
  const view = await services.training.getWorkoutView(workoutId);
  return (view?.sets ?? []).filter((s) => s.exerciseId === exerciseId);
}

/** Starts Full body A on `on`, logs and marks the given sets, records pain and closes it. */
async function closeDay(
  env: Env,
  on: string,
  logs: Partial<Record<ID, Logged[]>>,
  { level = 0, redFlags = [] as RedFlag[] } = {},
) {
  const workout = await start(env, on);
  for (const [exerciseId, values] of Object.entries(logs) as [ID, Logged[]][]) {
    const sets = await setsOf(env.services, workout.id, exerciseId);
    for (const [i, [weightKg, reps, rir]] of values.entries()) {
      const set = sets[i];
      if (!set) throw new Error(`no set ${String(i + 1)} of ${exerciseId}`);
      const logged = await env.services.training.logSet(
        set.id,
        weightKg === null ? { reps, rir } : { weightKg, reps, rir },
      );
      if (!logged.ok) throw new Error(logged.error.code);
      const marked = await env.services.training.toggleSetDone(set.id);
      if (!marked.ok) throw new Error(marked.error.code);
    }
  }
  env.time.set(`${on}T18:50:00-06:00`);
  const pain = await env.services.health.recordPain(workout.id, {
    level,
    redFlags,
    date: on as LocalDate,
  });
  if (!pain.ok) throw new Error(pain.error.code);
  const finished = await env.services.training.finishWorkout(workout.id, {});
  if (!finished.ok) throw new Error(finished.error.code);
}

/** The weights the sets of `exerciseId` start with in today's Full body A. */
async function prefilled(env: Env, exerciseId: ID, workout?: Workout) {
  const today = workout ?? (await start(env, TODAY));
  return (await setsOf(env.services, today.id, exerciseId)).map((s) => s.weightKg);
}

const top: Logged[] = [
  [60, 10, 1],
  [60, 10, 1],
  [60, 10, 2],
];

describe('prellenado al empezar la sesión (RF-12, RN-PRG-16)', () => {
  it('AC-1: sin historial, Press de banca empieza sin peso', async () => {
    const env = await setup();
    expect(await prefilled(env, BENCH)).toEqual([null, null, null]);
  });

  it('AC-2 y AC-17: después de cerrar 3 × 10 con 60 kg y RIR ≥ 1, empieza con 62.5 kg', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top });
    expect(await prefilled(env, BENCH)).toEqual([62.5, 62.5, 62.5]);
  });

  it('AC-3: 10, 10 y 8 → mantiene 60 kg', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [BENCH]: [
        [60, 10, 1],
        [60, 10, 1],
        [60, 8, 1],
      ],
    });
    expect(await prefilled(env, BENCH)).toEqual([60, 60, 60]);
  });

  it('AC-4: 3 × 10 con RIR 0 en una serie → mantiene 60 kg', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [BENCH]: [
        [60, 10, 1],
        [60, 10, 0],
        [60, 10, 1],
      ],
    });
    expect(await prefilled(env, BENCH)).toEqual([60, 60, 60]);
  });

  it('AC-5: 5, 5 y 5 con 60 kg en las dos sesiones anteriores → 57.5 kg', async () => {
    const env = await setup();
    const low: Logged[] = [
      [60, 5, 2],
      [60, 5, 2],
      [60, 5, 2],
    ];
    await closeDay(env, EARLIER, { [BENCH]: low });
    await closeDay(env, LAST, { [BENCH]: low });
    expect(await prefilled(env, BENCH)).toEqual([57.5, 57.5, 57.5]);
  });

  it('AC-6: la sesión anterior se cerró con dolor 5 → 52.5 kg', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top }, { level: 5 });
    expect(await prefilled(env, BENCH)).toEqual([52.5, 52.5, 52.5]);
  });

  it('AC-7: Prensa 3 × 12 con 100 kg y RIR 2 → 105 kg', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [PRESS]: [
        [100, 12, 2],
        [100, 12, 2],
        [100, 12, 2],
      ],
    });
    expect(await prefilled(env, PRESS)).toEqual([105, 105, 105]);
  });

  it('AC-8: como AC-2, pero cerrada con una señal de alarma → sin peso', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top }, { redFlags: ['numbness'] });
    expect(await prefilled(env, BENCH)).toEqual([null, null, null]);
  });

  it('AC-9: como AC-2, pero cerrada con dolor 7 → sin peso', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top }, { level: 7 });
    expect(await prefilled(env, BENCH)).toEqual([null, null, null]);
  });

  it('AC-10: Dominadas 3 × 10 con 10 kg de asistencia → −5', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [PULL_UP]: [
        [-10, 10, 2],
        [-10, 10, 2],
        [-10, 10, 2],
      ],
    });
    expect(await prefilled(env, PULL_UP)).toEqual([-5, -5, -5]);
  });

  it('AC-11: Dominadas 3 × 10 sin asistencia → 2.5 kg de lastre', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [PULL_UP]: [
        [0, 10, 2],
        [0, 10, 2],
        [0, 10, 2],
      ],
    });
    expect(await prefilled(env, PULL_UP)).toEqual([2.5, 2.5, 2.5]);
  });

  it('AC-12: Dead bug 8 y 8 → sin peso (métrica reps)', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [DEAD_BUG]: [
        [null, 8, 2],
        [null, 8, 2],
      ],
    });
    expect(await prefilled(env, DEAD_BUG)).toEqual([null, null]);
  });

  it('AC-28: 3 × 10 con 60 kg sin anotar el RIR de una serie → mantiene 60 kg', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [BENCH]: [
        [60, 10, 1],
        [60, 10, null],
        [60, 10, 1],
      ],
    });
    expect(await prefilled(env, BENCH)).toEqual([60, 60, 60]);
  });

  it('AC-14: al cambiar a Press de banca con mancuernas, sin historial, las series quedan sin peso', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top });
    const today = await start(env, TODAY);
    expect(await prefilled(env, BENCH, today)).toEqual([62.5, 62.5, 62.5]);

    const chosen = await env.services.training.chooseExercise(today.id, BENCH, DB_BENCH);
    if (!chosen.ok) throw new Error(chosen.error.code);

    expect(await prefilled(env, DB_BENCH, today)).toEqual([null, null, null]);
  });

  it('AC-14: al volver al principal, recupera su prellenado', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top });
    const today = await start(env, TODAY);
    await env.services.training.chooseExercise(today.id, BENCH, DB_BENCH);
    const back = await env.services.training.chooseExercise(today.id, DB_BENCH, BENCH);
    if (!back.ok) throw new Error(back.error.code);
    expect(await prefilled(env, BENCH, today)).toEqual([62.5, 62.5, 62.5]);
  });

  it('AC-15: si progression falla en un ejercicio, la sesión empieza igual y ese queda sin peso', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [BENCH]: top,
      [PRESS]: [
        [100, 12, 2],
        [100, 12, 2],
        [100, 12, 2],
      ],
    });
    const provider = env.services.progression.suggestionProvider;
    const real = provider.getPrefill.bind(provider);
    vi.spyOn(provider, 'getPrefill').mockImplementation((id) =>
      id === BENCH ? Promise.reject(new Error('storage')) : real(id),
    );
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const today = await start(env, TODAY);

    expect(await prefilled(env, BENCH, today)).toEqual([null, null, null]);
    expect(await prefilled(env, PRESS, today)).toEqual([105, 105, 105]);
    expect(error).toHaveBeenCalled();
  });
});

describe('siempre al día (spec 010 §4.2)', () => {
  it('AC-18: un historial guardado por la versión anterior (base v3) se usa sin hacer nada', async () => {
    // A device that closed AC-2 with v0.2.0: its rows, copied as they are into a new database.
    const old = await setup();
    await closeDay(old, LAST, { [BENCH]: top });
    const oldDb = lastTestDatabase();
    const rows = await Promise.all(
      (['workouts', 'sets', 'painEntries'] as const).map((t) => oldDb.table(t).toArray()),
    );

    const env = await setup();
    const db = lastTestDatabase();
    await Promise.all(
      (['workouts', 'sets', 'painEntries'] as const).map((t, i) =>
        db.table(t).bulkAdd(rows[i] ?? []),
      ),
    );

    expect(db.verno).toBe(3); // AC-20: no migration
    expect(await prefilled(env, BENCH)).toEqual([62.5, 62.5, 62.5]);
  });

  it('AC-19: después de restaurar un respaldo, la sugerencia sale del historial restaurado', async () => {
    const source = await setup();
    await closeDay(source, LAST, { [BENCH]: top });
    const text = await exportText(source.services);

    const holdLog: Logged[] = [
      [70, 10, 1],
      [70, 10, 1],
      [70, 8, 1],
    ];
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: holdLog });
    expect((await env.services.progression.getSuggestion(BENCH))?.targetWeightKg).toBe(70);

    const preview = await env.services.data.previewImport(new File([text], 'gym-respaldo.json'));
    if (!preview.ok) throw new Error(preview.error.code);
    const committed = await preview.value.commit();
    if (!committed.ok) throw new Error(committed.error.code);

    expect(await prefilled(env, BENCH)).toEqual([62.5, 62.5, 62.5]);
  });
});
