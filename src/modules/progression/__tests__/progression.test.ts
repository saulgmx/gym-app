import { describe, expect, it } from 'vitest';
import { fixedClock, type Clock, type ID, type Instant, type LocalDate } from '@/shared/kernel';
import { createProgression, toPrefill, type ProgressionDeps } from '../application/service';
import type { Suggestion } from '../domain/types';

// Tests may not import other modules (ADR-0008): their types come from what the API takes.
type Exercise = Awaited<ReturnType<ProgressionDeps['plan']['getExercises']>>[number];
type ExerciseSession = Awaited<
  ReturnType<ProgressionDeps['training']['getExerciseHistory']>
>[number];
type SetLog = ExerciseSession['sets'][number];
type PainSummary = Awaited<ReturnType<ProgressionDeps['health']['getPainSummary']>>;
type PainEntry = NonNullable<PainSummary['latest']>;

// Contract of the `progression` API with in-memory fakes of `training`, `plan` and `health`
// (docs/modules/progression.md §4, plan of spec 010 §6.2 and §8). The domain is the real one.

const id = (s: string) => s as ID;
const NOW = '2026-12-13T10:00:00.000-06:00';

const exercise = (key: string, overrides: Partial<Exercise> = {}): Exercise => ({
  id: id(key),
  name: key,
  muscleGroup: 'chest',
  equipment: 'barbell',
  metric: 'weight',
  lumbarRisk: 'low',
  isPrimary: false,
  restSeconds: [90, 120],
  ...overrides,
});

const BENCH = exercise('bench');
const DEAD_BUG = exercise('dead-bug', { equipment: 'bodyweight', metric: 'reps' });
const PRESS = exercise('leg-press', { equipment: 'machine' });

/** `[weightKg, reps, rir]`, optionally an extra set. */
type SetTuple = [number | null, number | null, number | null, extra?: 'extra'];

function session(
  workoutId: string,
  exerciseId: ID,
  sets: SetTuple[],
  options: { range?: [number, number]; planned?: number } = {},
): ExerciseSession {
  const { range = [6, 10], planned = sets.filter((s) => s[3] !== 'extra').length } = options;
  return {
    workoutId: id(workoutId),
    date: '2026-12-10' as LocalDate,
    repRange: range,
    plannedSets: planned,
    sets: sets.map(([weightKg, reps, rir, extra], i): SetLog => ({
      id: id(`${workoutId}-${String(i + 1)}`),
      workoutId: id(workoutId),
      exerciseId,
      setNumber: i + 1,
      weightKg,
      reps,
      rir,
      done: true,
      isExtra: extra === 'extra',
    })),
  };
}

const pain = (
  workoutId: string,
  level: number,
  redFlags: PainEntry['redFlags'] = [],
): PainEntry => ({
  id: id(`pain-${workoutId}`),
  workoutId: id(workoutId),
  date: '2026-12-10' as LocalDate,
  recordedAt: '2026-12-10T11:00:00.000-06:00' as Instant,
  level,
  redFlags,
});

interface World {
  catalog?: Exercise[];
  history?: Record<string, ExerciseSession[]>;
  pains?: PainEntry[];
  latest?: PainEntry | null;
  threshold?: number;
  clock?: Clock;
}

// Fakes that record each call, so the tests can count reads (contract §4, "Lecturas en lote").
function setup(world: World = {}) {
  const calls = {
    getExercises: [] as ID[][],
    getPainSummary: 0,
    getExerciseHistory: [] as [ID, unknown][],
    getPainForWorkouts: [] as ID[][],
  };
  const catalog = world.catalog ?? [BENCH, DEAD_BUG, PRESS];
  const deps: ProgressionDeps = {
    clock: world.clock ?? fixedClock(NOW),
    plan: {
      getExercises: (ids) => {
        calls.getExercises.push(ids);
        return Promise.resolve(ids.flatMap((i) => catalog.find((e) => e.id === i) ?? []));
      },
    },
    training: {
      getExerciseHistory: (exerciseId, opts) => {
        calls.getExerciseHistory.push([exerciseId, opts]);
        const all = world.history?.[exerciseId] ?? [];
        return Promise.resolve(opts?.limit === undefined ? all : all.slice(0, opts.limit));
      },
    },
    health: {
      getPainSummary: () => {
        calls.getPainSummary += 1;
        const summary: PainSummary = {
          latest: world.latest ?? null,
          latestAssessment: null,
          persistentAlert: null,
          overThresholdTwice: false,
          notice: null,
          threshold: world.threshold ?? 3,
        };
        return Promise.resolve(summary);
      },
      getPainForWorkouts: (ids) => {
        calls.getPainForWorkouts.push(ids);
        const found = (world.pains ?? []).filter((p) => ids.includes(p.workoutId));
        return Promise.resolve(new Map(found.map((p) => [p.workoutId, p])));
      },
    },
  };
  return { progression: createProgression(deps), calls };
}

// AC-2: Press de banca 3 × 10 con 60 kg, RIR 1, 1 y 2 → 62.5 kg.
const benchTop = (workoutId = 'w-bench') =>
  session(workoutId, BENCH.id, [
    [60, 10, 1],
    [60, 10, 1],
    [60, 10, 2],
  ]);

const get = async (p: ReturnType<typeof setup>['progression'], key: ID): Promise<Suggestion> => {
  const s = await p.getSuggestion(key);
  if (!s) throw new Error(`no suggestion for ${key}`);
  return s;
};

describe('getSuggestions: lecturas en lote (contrato §4)', () => {
  it('una lectura de catálogo, una de resumen de dolor, una de historial por ejercicio con limit 5 y una de dolor por workouts', async () => {
    const { progression, calls } = setup({
      history: {
        bench: [benchTop('w2'), benchTop('w1')],
        'dead-bug': [session('w3', DEAD_BUG.id, [[null, 8, 2]])],
      },
    });

    const result = await progression.getSuggestions([BENCH.id, DEAD_BUG.id, PRESS.id]);

    expect([...result.keys()]).toEqual([BENCH.id, DEAD_BUG.id, PRESS.id]);
    expect(calls.getExercises).toHaveLength(1);
    expect(calls.getPainSummary).toBe(1);
    expect(calls.getExerciseHistory).toEqual([
      [BENCH.id, { limit: 5 }],
      [DEAD_BUG.id, { limit: 5 }],
      [PRESS.id, { limit: 5 }],
    ]);
    // Only history[0] of each exercise with history (RN-PRG-04).
    expect(calls.getPainForWorkouts).toHaveLength(1);
    expect([...(calls.getPainForWorkouts[0] ?? [])].sort()).toEqual(['w2', 'w3']);
  });

  it('con [] devuelve un Map vacío sin leer nada', async () => {
    const { progression, calls } = setup();
    expect(await progression.getSuggestions([])).toEqual(new Map());
    expect(calls).toEqual({
      getExercises: [],
      getPainSummary: 0,
      getExerciseHistory: [],
      getPainForWorkouts: [],
    });
  });

  it('un ID desconocido queda fuera del Map y no lee su historial', async () => {
    const { progression, calls } = setup();
    const result = await progression.getSuggestions([id('unknown'), BENCH.id]);
    expect([...result.keys()]).toEqual([BENCH.id]);
    expect(calls.getExerciseHistory.map(([e]) => e)).toEqual([BENCH.id]);
  });

  it('los IDs repetidos se leen una vez', async () => {
    const { progression, calls } = setup({ history: { bench: [benchTop()] } });
    const result = await progression.getSuggestions([BENCH.id, BENCH.id]);
    expect(result.size).toBe(1);
    expect(calls.getExerciseHistory).toHaveLength(1);
  });

  it('sin historial en ningún ejercicio, getPainForWorkouts se llama una vez con []', async () => {
    const { progression, calls } = setup();
    await progression.getSuggestions([BENCH.id, PRESS.id]);
    expect(calls.getPainForWorkouts).toEqual([[]]);
  });

  it('un solo now por llamada: todo el lote tiene el mismo computedAt', async () => {
    let tick = 0;
    const clock: Clock = {
      now: () => `2026-12-13T10:00:0${String(tick++)}.000-06:00` as Instant,
      today: () => '2026-12-13' as LocalDate,
    };
    const { progression } = setup({ clock });
    const result = await progression.getSuggestions([BENCH.id, PRESS.id]);
    expect([...result.values()].map((s) => s.computedAt)).toEqual([
      '2026-12-13T10:00:00.000-06:00',
      '2026-12-13T10:00:00.000-06:00',
    ]);
  });

  it('los errores se propagan, no se atrapan', async () => {
    const boom = new Error('storage');
    const { progression } = setup();
    const failing = createProgression({
      clock: fixedClock(NOW),
      plan: { getExercises: () => Promise.reject(boom) },
      training: { getExerciseHistory: () => Promise.resolve([]) },
      health: {
        getPainSummary: () => Promise.reject(boom),
        getPainForWorkouts: () => Promise.resolve(new Map()),
      },
    });
    await expect(failing.getSuggestions([BENCH.id])).rejects.toBe(boom);
    await expect(failing.getSuggestion(BENCH.id)).rejects.toBe(boom);
    await expect(failing.suggestionProvider.getPrefill(BENCH.id)).rejects.toBe(boom);
    // The healthy instance still answers.
    await expect(progression.getSuggestion(BENCH.id)).resolves.not.toBeNull();
  });

  it('un error de historial también se propaga', async () => {
    const boom = new Error('history');
    const failing = createProgression({
      clock: fixedClock(NOW),
      plan: { getExercises: (ids) => Promise.resolve(ids.map((i) => exercise(i))) },
      training: { getExerciseHistory: () => Promise.reject(boom) },
      health: {
        getPainSummary: () =>
          Promise.resolve({
            latest: null,
            latestAssessment: null,
            persistentAlert: null,
            overThresholdTwice: false,
            notice: null,
            threshold: 3,
          }),
        getPainForWorkouts: () => Promise.resolve(new Map()),
      },
    });
    await expect(failing.getSuggestions([BENCH.id])).rejects.toBe(boom);
  });
});

describe('getSuggestion: entrada del dominio', () => {
  it('AC-2: 3 × 10 con 60 kg y RIR ≥ 1 → increase a 62.5 kg, con computedAt del reloj', async () => {
    const { progression } = setup({ history: { bench: [benchTop()] } });
    const s = await get(progression, BENCH.id);
    expect(s).toMatchObject({
      exerciseId: BENCH.id,
      kind: 'increase',
      targetWeightKg: 62.5,
      targetReps: [6, 10],
      message: 'Sube a 62.5 kg. La última vez hiciste 3 × 10 con 60 kg, el tope del rango.',
      reason: { basedOnWorkoutId: 'w-bench', ruleId: 'RN-PRG-06' },
      computedAt: NOW,
    });
  });

  it('ID desconocido → null', async () => {
    const { progression } = setup();
    expect(await progression.getSuggestion(id('unknown'))).toBeNull();
  });

  it('AC-1: sin historial → first_time', async () => {
    const { progression } = setup();
    expect((await get(progression, BENCH.id)).kind).toBe('first_time');
  });

  it('deload: false (spec 010 decisión 1): nunca da deload', async () => {
    const { progression } = setup({ history: { bench: [benchTop()] } });
    expect((await get(progression, BENCH.id)).kind).not.toBe('deload');
  });

  it('el equipo y la métrica salen del catálogo (máquina: 100 → 105; dead bug: add_rep)', async () => {
    const { progression } = setup({
      history: {
        'leg-press': [
          session(
            'w-press',
            PRESS.id,
            [
              [100, 12, 2],
              [100, 12, 2],
              [100, 12, 2],
            ],
            { range: [8, 12] },
          ),
        ],
        'dead-bug': [
          session(
            'w-db',
            DEAD_BUG.id,
            [
              [null, 8, 2],
              [null, 8, 2],
            ],
            { range: [8, 10] },
          ),
        ],
      },
    });
    expect((await get(progression, PRESS.id)).targetWeightKg).toBe(105); // AC-7
    expect(await get(progression, DEAD_BUG.id)).toMatchObject({
      kind: 'add_rep',
      targetReps: [9, 9],
    }); // AC-12
  });

  it('RN-PRG-00: lumbarRisk del catálogo → blocked', async () => {
    const deadlift = exercise('deadlift', { lumbarRisk: 'high' });
    const { progression } = setup({ catalog: [deadlift], history: { deadlift: [benchTop()] } });
    expect((await get(progression, deadlift.id)).kind).toBe('blocked');
  });

  it('las series extra pasan como extra (no cuentan para subir)', async () => {
    const { progression } = setup({
      history: {
        bench: [
          session('w', BENCH.id, [
            [60, 10, 1],
            [60, 10, 1],
            [60, 10, 1],
            [60, 4, 0, 'extra'],
          ]),
        ],
      },
    });
    expect((await get(progression, BENCH.id)).kind).toBe('increase');
  });

  it('el RIR pasa tal cual (RIR 0 → hold, AC-4)', async () => {
    const { progression } = setup({
      history: {
        bench: [
          session('w', BENCH.id, [
            [60, 10, 1],
            [60, 10, 0],
            [60, 10, 1],
          ]),
        ],
      },
    });
    expect((await get(progression, BENCH.id)).kind).toBe('hold');
  });

  it('plannedSets sale de la sesión: 3 de 4 planificadas → hold (caso (d))', async () => {
    const { progression } = setup({
      history: {
        bench: [
          session(
            'w',
            BENCH.id,
            [
              [60, 10, 1],
              [60, 10, 1],
              [60, 10, 1],
            ],
            { planned: 4 },
          ),
        ],
      },
    });
    expect((await get(progression, BENCH.id)).kind).toBe('hold');
  });

  it('AC-5: pasa hasta 5 sesiones, más reciente primero (RN-PRG-05 mira las dos primeras)', async () => {
    const low = (w: string) =>
      session(w, BENCH.id, [
        [60, 5, 2],
        [60, 5, 2],
        [60, 5, 2],
      ]);
    const { progression } = setup({ history: { bench: [low('w2'), low('w1')] } });
    expect(await get(progression, BENCH.id)).toMatchObject({
      kind: 'decrease',
      targetWeightKg: 57.5,
      reason: { basedOnWorkoutId: 'w2', ruleId: 'RN-PRG-05' },
    });
  });
});

describe('getSuggestion: dolor', () => {
  it('AC-6: dolor de history[0] sobre el umbral → decrease por dolor (52.5 kg)', async () => {
    const { progression } = setup({
      history: { bench: [benchTop('w2'), benchTop('w1')] },
      pains: [pain('w2', 5), pain('w1', 0)],
    });
    expect(await get(progression, BENCH.id)).toMatchObject({
      kind: 'decrease',
      targetWeightKg: 52.5,
      reason: { ruleId: 'RN-PRG-04' },
    });
  });

  it('el dolor de una sesión más antigua no cuenta (solo history[0])', async () => {
    const { progression } = setup({
      history: { bench: [benchTop('w2'), benchTop('w1')] },
      pains: [pain('w2', 0), pain('w1', 6)],
    });
    expect((await get(progression, BENCH.id)).kind).toBe('increase');
  });

  it('history[0] sin entrada de dolor → sin dolor (caso (m))', async () => {
    const { progression } = setup({
      history: { bench: [benchTop('w2'), benchTop('w1')] },
      pains: [pain('w1', 6)],
    });
    expect((await get(progression, BENCH.id)).kind).toBe('increase');
  });

  it('el umbral sale de PainSummary.threshold', async () => {
    const { progression } = setup({
      history: { bench: [benchTop('w2')] },
      pains: [pain('w2', 5)],
      threshold: 5,
    });
    expect((await get(progression, BENCH.id)).kind).toBe('increase');
  });

  it('AC-8: PainSummary.latest con señal de alarma → blocked', async () => {
    const { progression } = setup({
      history: { bench: [benchTop('w2')] },
      latest: pain('other', 0, ['numbness']),
    });
    expect((await get(progression, BENCH.id)).kind).toBe('blocked');
  });

  it('AC-9: PainSummary.latest con nivel 7 → blocked; con 6, no', async () => {
    const at = (level: number) =>
      setup({ history: { bench: [benchTop('w2')] }, latest: pain('other', level) }).progression;
    expect((await get(at(7), BENCH.id)).kind).toBe('blocked');
    expect((await get(at(6), BENCH.id)).kind).toBe('increase');
  });
});

describe('suggestionProvider.getPrefill (RN-PRG-16)', () => {
  it('increase → peso objetivo, el mensaje y tone up, sin reps', async () => {
    const { progression } = setup({ history: { bench: [benchTop()] } });
    const prefill = await progression.suggestionProvider.getPrefill(BENCH.id);
    expect(prefill).toEqual({
      weightKg: 62.5,
      message: 'Sube a 62.5 kg. La última vez hiciste 3 × 10 con 60 kg, el tope del rango.',
      tone: 'up',
    });
  });

  it('hold → el peso de la sesión y tone hold (AC-3)', async () => {
    const { progression } = setup({
      history: {
        bench: [
          session('w', BENCH.id, [
            [60, 10, 1],
            [60, 10, 1],
            [60, 8, 1],
          ]),
        ],
      },
    });
    expect(await progression.suggestionProvider.getPrefill(BENCH.id)).toMatchObject({
      weightKg: 60,
      tone: 'hold',
    });
  });

  it('decrease → tone down', async () => {
    const { progression } = setup({ history: { bench: [benchTop('w2')] }, pains: [pain('w2', 5)] });
    expect(await progression.suggestionProvider.getPrefill(BENCH.id)).toMatchObject({
      weightKg: 52.5,
      tone: 'down',
    });
  });

  it('add_rep → tone up, sin peso', async () => {
    const { progression } = setup({
      history: { 'dead-bug': [session('w', DEAD_BUG.id, [[null, 8, 2]], { range: [8, 10] })] },
    });
    expect(await progression.suggestionProvider.getPrefill(DEAD_BUG.id)).toMatchObject({
      weightKg: null,
      tone: 'up',
    });
  });

  it('first_time → sin peso y tone neutral', async () => {
    const { progression } = setup();
    expect(await progression.suggestionProvider.getPrefill(BENCH.id)).toMatchObject({
      weightKg: null,
      tone: 'neutral',
    });
  });

  it('blocked → sin peso aunque haya historial con peso, tone blocked', async () => {
    const { progression } = setup({
      history: { bench: [benchTop()] },
      latest: pain('other', 8),
    });
    expect(await progression.suggestionProvider.getPrefill(BENCH.id)).toMatchObject({
      weightKg: null,
      tone: 'blocked',
    });
  });

  it('ID desconocido → null', async () => {
    const { progression } = setup();
    expect(await progression.suggestionProvider.getPrefill(id('unknown'))).toBeNull();
  });

  it('deload → tone neutral, con su peso (toPrefill; la API no da deload hasta la spec 011)', () => {
    const deload: Suggestion = {
      exerciseId: BENCH.id,
      kind: 'deload',
      targetWeightKg: 60,
      targetReps: [6, 10],
      targetRir: [4, 4],
      message: 'Semana de descarga: mantén 60 kg, haz la mitad de las series con RIR 4.',
      headline: 'Semana de descarga: mantén 60 kg, haz la mitad de las series con RIR 4.',
      detail: null,
      reason: { basedOnWorkoutId: id('w'), ruleId: 'RN-PRG-02' },
      computedAt: NOW as Instant,
    };
    expect(toPrefill(deload)).toEqual({ weightKg: 60, message: deload.message, tone: 'neutral' });
  });
});
