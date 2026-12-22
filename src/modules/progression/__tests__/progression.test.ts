import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addDays,
  daysBetween,
  fixedClock,
  type Clock,
  type ID,
  type Instant,
  type LocalDate,
} from '@/shared/kernel';
import { createProgression, progressionStores, type ProgressionDeps } from '..';
import { toPrefill } from '../application/service';
import { DEFAULT_STEPS } from '../domain/steps';
import type { ProgressionSettings, ProgressionSteps, Suggestion } from '../domain/types';

// Tests may not import other modules (ADR-0008): their types come from what the API takes.
type Exercise = Awaited<ReturnType<ProgressionDeps['plan']['getExercises']>>[number];
type ExerciseSession = Awaited<
  ReturnType<ProgressionDeps['training']['getExerciseHistory']>
>[number];
type SetLog = ExerciseSession['sets'][number];
type PainSummary = Awaited<ReturnType<ProgressionDeps['health']['getPainSummary']>>;
type PainEntry = NonNullable<PainSummary['latest']>;
type Position = Awaited<ReturnType<ProgressionDeps['plan']['getPosition']>>;
type Workout = Awaited<ReturnType<ProgressionDeps['training']['listWorkouts']>>[number];
type Block = Awaited<ReturnType<ProgressionDeps['plan']['getBlocks']>>[number];

// Contract of the `progression` API with in-memory fakes of `training`, `plan` and `health` and
// progressionSettings over IndexedDB in memory (docs/modules/progression.md §4, plan of spec 010
// §6.2 and of spec 011 §6.3). The domain is the real one.

const id = (s: string) => s as ID;
const date = (s: string) => s as LocalDate;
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
  options: { range?: [number, number]; planned?: number; on?: string } = {},
): ExerciseSession {
  const { range = [6, 10], planned = sets.filter((s) => s[3] !== 'extra').length } = options;
  return {
    workoutId: id(workoutId),
    date: date(options.on ?? '2026-12-10'),
    programWeek: 1,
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
  date: date('2026-12-10'),
  recordedAt: '2026-12-10T11:00:00.000-06:00' as Instant,
  level,
  redFlags,
});

// A program of 18 weeks from Monday 4-jan-2027 (plan.md); by default week 15 is the deload one.
const START = date('2027-01-04');
const weekOf = (d: LocalDate) => Math.floor(daysBetween(START, d) / 7) + 1;
const WEEK_15 = (d: LocalDate) => weekOf(d) === 15;

function position(d: LocalDate, isDeload: (d: LocalDate) => boolean): Position {
  const week = weekOf(d);
  const inside = daysBetween(START, d) >= 0 && week <= 18;
  const deload = inside && isDeload(d);
  return {
    status: daysBetween(START, d) < 0 ? 'not_started' : inside ? 'active' : 'finished',
    startDate: START,
    totalWeeks: 18,
    week: inside ? week : null,
    block: null,
    isDeloadWeek: deload,
    volumeFactor: deload ? 0.5 : 1,
  };
}

type Read =
  | 'getExercises'
  | 'listExercises'
  | 'getPosition'
  | 'getBlocks'
  | 'getExerciseHistory'
  | 'listWorkouts'
  | 'getPainSummary'
  | 'getPainForWorkouts';

interface World {
  catalog?: Exercise[];
  history?: Record<string, ExerciseSession[]>;
  pains?: PainEntry[];
  latest?: PainEntry | null;
  threshold?: number;
  overThresholdTwice?: boolean;
  /** Days of a deload week of the plan; week 15 by default. */
  deload?: (d: LocalDate) => boolean;
  /** What plan.getBlocks returns; [] by default. */
  blocks?: Block[];
  /** Closed workouts, as listWorkouts returns them: most recent first (RN-TRN-26). */
  workouts?: Workout[];
  clock?: Clock;
  /** Reads that reject with this error. */
  fail?: Partial<Record<Read, Error>>;
}

const opened: Dexie[] = [];

afterEach(async () => {
  const names = opened.map((db) => db.name);
  for (const db of opened.splice(0)) db.close();
  await Promise.all(names.map((name) => Dexie.delete(name)));
});

// Fakes that record each call, so the tests can count reads (contract §4, "Lecturas en lote").
function setup(world: World = {}) {
  const calls = {
    getExercises: [] as ID[][],
    listExercises: [] as unknown[],
    getPosition: [] as LocalDate[],
    getBlocks: 0,
    getPainSummary: 0,
    getExerciseHistory: [] as [ID, unknown][],
    listWorkouts: [] as { from: LocalDate; to: LocalDate }[],
    getPainForWorkouts: [] as ID[][],
  };
  const catalog = world.catalog ?? [BENCH, DEAD_BUG, PRESS];
  const fail = (read: Read) => world.fail?.[read];
  const db = new Dexie(crypto.randomUUID());
  db.version(1).stores(progressionStores);
  opened.push(db);

  const deps: ProgressionDeps = {
    db,
    clock: world.clock ?? fixedClock(NOW),
    plan: {
      getExercises: (ids) => {
        calls.getExercises.push(ids);
        const error = fail('getExercises');
        if (error) return Promise.reject(error);
        return Promise.resolve(ids.flatMap((i) => catalog.find((e) => e.id === i) ?? []));
      },
      listExercises: (...args) => {
        calls.listExercises.push(args[0]);
        const error = fail('listExercises');
        if (error) return Promise.reject(error);
        return Promise.resolve([...catalog]);
      },
      getPosition: (d) => {
        calls.getPosition.push(d);
        const error = fail('getPosition');
        if (error) return Promise.reject(error);
        return Promise.resolve(position(d, world.deload ?? WEEK_15));
      },
      getBlocks: () => {
        calls.getBlocks += 1;
        const error = fail('getBlocks');
        if (error) return Promise.reject(error);
        return Promise.resolve([...(world.blocks ?? [])]);
      },
    },
    training: {
      getExerciseHistory: (exerciseId, opts) => {
        calls.getExerciseHistory.push([exerciseId, opts]);
        const error = fail('getExerciseHistory');
        if (error) return Promise.reject(error);
        const all = (world.history?.[exerciseId] ?? []).filter(
          (s) => opts?.before === undefined || s.date < opts.before,
        );
        return Promise.resolve(opts?.limit === undefined ? all : all.slice(0, opts.limit));
      },
      listWorkouts: (range) => {
        calls.listWorkouts.push(range);
        const error = fail('listWorkouts');
        if (error) return Promise.reject(error);
        return Promise.resolve(
          (world.workouts ?? []).filter((w) => range.from <= w.date && w.date <= range.to),
        );
      },
    },
    health: {
      getPainSummary: () => {
        calls.getPainSummary += 1;
        const error = fail('getPainSummary');
        if (error) return Promise.reject(error);
        const summary: PainSummary = {
          latest: world.latest ?? null,
          latestAssessment: null,
          persistentAlert: null,
          overThresholdTwice: world.overThresholdTwice ?? false,
          notice: null,
          threshold: world.threshold ?? 3,
        };
        return Promise.resolve(summary);
      },
      getPainForWorkouts: (ids) => {
        calls.getPainForWorkouts.push(ids);
        const error = fail('getPainForWorkouts');
        if (error) return Promise.reject(error);
        const found = (world.pains ?? []).filter((p) => ids.includes(p.workoutId));
        return Promise.resolve(new Map(found.map((p) => [p.workoutId, p])));
      },
    },
  };
  const table = db.table<ProgressionSettings, 'singleton'>('progressionSettings');
  return {
    progression: createProgression(deps),
    calls,
    /** The row as startManualDeload leaves it (RN-PRG-22). */
    putManual: (from: string) => table.put({ id: 'singleton', manualDeloadFrom: date(from) }),
    putRow: (row: ProgressionSettings) => table.put(row),
    rows: () => table.toArray(),
    db,
  };
}

// AC-2: Press de banca 3 × 10 con 60 kg, RIR 1, 1 y 2 → 62.5 kg.
const benchTop = (workoutId = 'w-bench') =>
  session(workoutId, BENCH.id, [
    [60, 10, 1],
    [60, 10, 1],
    [60, 10, 2],
  ]);

/** Requests without today's sets: RN-PRG-08 does not apply. */
const asked = (...ids: ID[]) => ids.map((exerciseId) => ({ exerciseId, plannedSets: null }));

const get = async (
  p: ReturnType<typeof setup>['progression'],
  key: ID,
  plannedSets: number | null = null,
): Promise<Suggestion> => {
  const s = await p.getSuggestion(key, plannedSets);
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

    const result = await progression.getSuggestions(asked(BENCH.id, DEAD_BUG.id, PRESS.id));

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
    // (r) Only the active part of the deload: today's position, without the isPrimary reads.
    expect(calls.getPosition).toEqual(['2026-12-13']);
    expect(calls.listExercises).toEqual([]);
  });

  it('con [] devuelve un Map vacío sin leer nada', async () => {
    const { progression, calls } = setup();
    expect(await progression.getSuggestions([])).toEqual(new Map());
    expect(calls).toEqual({
      getExercises: [],
      listExercises: [],
      getPosition: [],
      getBlocks: 0,
      getPainSummary: 0,
      getExerciseHistory: [],
      listWorkouts: [],
      getPainForWorkouts: [],
    });
  });

  it('un ID desconocido queda fuera del Map y no lee su historial', async () => {
    const { progression, calls } = setup();
    const result = await progression.getSuggestions(asked(id('unknown'), BENCH.id));
    expect([...result.keys()]).toEqual([BENCH.id]);
    expect(calls.getExerciseHistory.map(([e]) => e)).toEqual([BENCH.id]);
  });

  it('los IDs repetidos se leen una vez', async () => {
    const { progression, calls } = setup({ history: { bench: [benchTop()] } });
    const result = await progression.getSuggestions(asked(BENCH.id, BENCH.id));
    expect(result.size).toBe(1);
    expect(calls.getExerciseHistory).toHaveLength(1);
  });

  it('sin historial en ningún ejercicio, getPainForWorkouts se llama una vez con []', async () => {
    const { progression, calls } = setup();
    await progression.getSuggestions(asked(BENCH.id, PRESS.id));
    expect(calls.getPainForWorkouts).toEqual([[]]);
  });

  it('un solo now por llamada: todo el lote tiene el mismo computedAt', async () => {
    let tick = 0;
    const clock: Clock = {
      now: () => `2026-12-13T10:00:0${String(tick++)}.000-06:00` as Instant,
      today: () => '2026-12-13' as LocalDate,
    };
    const { progression } = setup({ clock });
    const result = await progression.getSuggestions(asked(BENCH.id, PRESS.id));
    expect([...result.values()].map((s) => s.computedAt)).toEqual([
      '2026-12-13T10:00:00.000-06:00',
      '2026-12-13T10:00:00.000-06:00',
    ]);
  });

  it('los errores se propagan, no se atrapan', async () => {
    const boom = new Error('storage');
    const { progression } = setup();
    const failing = setup({ fail: { getExercises: boom, getPainSummary: boom } }).progression;
    await expect(failing.getSuggestions(asked(BENCH.id))).rejects.toBe(boom);
    await expect(failing.getSuggestion(BENCH.id, null)).rejects.toBe(boom);
    await expect(failing.suggestionProvider.getPrefill(BENCH.id, 3)).rejects.toBe(boom);
    // The healthy instance still answers.
    await expect(progression.getSuggestion(BENCH.id, null)).resolves.not.toBeNull();
  });

  it('un error de historial también se propaga', async () => {
    const boom = new Error('history');
    const { progression } = setup({ fail: { getExerciseHistory: boom } });
    await expect(progression.getSuggestions(asked(BENCH.id))).rejects.toBe(boom);
  });
});

describe('las series de hoy (RN-PRG-08, spec 010b)', () => {
  const pressTop = session('w-press', PRESS.id, [
    [100, 10, 1],
    [100, 10, 1],
  ]);
  const world = { history: { bench: [benchTop()], [PRESS.id]: [pressTop] } };

  it('getSuggestions: cada ejercicio con las suyas', async () => {
    const { progression } = setup(world);
    const rules = async (bench: number | null, press: number | null) => {
      const result = await progression.getSuggestions([
        { exerciseId: BENCH.id, plannedSets: bench },
        { exerciseId: PRESS.id, plannedSets: press },
      ]);
      return [BENCH.id, PRESS.id].map((e) => result.get(e)?.reason.ruleId);
    };
    // Done: 3 of Press de banca and 2 of Prensa.
    expect(await rules(3, 3)).toEqual(['RN-PRG-06', 'RN-PRG-08']);
    expect(await rules(4, 2)).toEqual(['RN-PRG-08', 'RN-PRG-06']);
    expect(await rules(null, null)).toEqual(['RN-PRG-06', 'RN-PRG-06']);
  });

  it('(r): con un ID repetido vale la primera petición', async () => {
    const { progression, calls } = setup(world);
    const kind = async (first: number, second: number) => {
      const result = await progression.getSuggestions([
        { exerciseId: BENCH.id, plannedSets: first },
        { exerciseId: BENCH.id, plannedSets: second },
      ]);
      return result.get(BENCH.id)?.kind;
    };
    expect(await kind(4, 3)).toBe('hold');
    expect(await kind(3, 4)).toBe('increase');
    expect(calls.getExerciseHistory).toHaveLength(2);
  });

  it('getSuggestion y el prellenado las usan igual', async () => {
    const { progression } = setup(world);
    expect((await get(progression, BENCH.id, 3)).targetWeightKg).toBe(62.5);
    expect((await get(progression, BENCH.id, 4)).targetWeightKg).toBe(60);
    const prefill = (n: number) => progression.suggestionProvider.getPrefill(BENCH.id, n);
    expect(await prefill(3)).toMatchObject({ weightKg: 62.5, tone: 'up' });
    expect(await prefill(4)).toEqual({
      weightKg: 60,
      message: 'Mantén 60 kg. Hoy pasas de 3 a 4 series: primero más series, después más peso.',
      tone: 'hold',
    });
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
    expect(await progression.getSuggestion(id('unknown'), null)).toBeNull();
  });

  it('AC-1: sin historial → first_time', async () => {
    const { progression } = setup();
    expect((await get(progression, BENCH.id)).kind).toBe('first_time');
  });

  it('sin deload activo no da deload', async () => {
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
    const prefill = await progression.suggestionProvider.getPrefill(BENCH.id, 3);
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
    expect(await progression.suggestionProvider.getPrefill(BENCH.id, 3)).toMatchObject({
      weightKg: 60,
      tone: 'hold',
    });
  });

  it('decrease → tone down', async () => {
    const { progression } = setup({ history: { bench: [benchTop('w2')] }, pains: [pain('w2', 5)] });
    expect(await progression.suggestionProvider.getPrefill(BENCH.id, 3)).toMatchObject({
      weightKg: 52.5,
      tone: 'down',
    });
  });

  it('add_rep → tone up, sin peso', async () => {
    const { progression } = setup({
      history: { 'dead-bug': [session('w', DEAD_BUG.id, [[null, 8, 2]], { range: [8, 10] })] },
    });
    expect(await progression.suggestionProvider.getPrefill(DEAD_BUG.id, 3)).toMatchObject({
      weightKg: null,
      tone: 'up',
    });
  });

  it('first_time → sin peso y tone neutral', async () => {
    const { progression } = setup();
    expect(await progression.suggestionProvider.getPrefill(BENCH.id, 3)).toMatchObject({
      weightKg: null,
      tone: 'neutral',
    });
  });

  it('blocked → sin peso aunque haya historial con peso, tone blocked', async () => {
    const { progression } = setup({
      history: { bench: [benchTop()] },
      latest: pain('other', 8),
    });
    expect(await progression.suggestionProvider.getPrefill(BENCH.id, 3)).toMatchObject({
      weightKg: null,
      tone: 'blocked',
    });
  });

  it('ID desconocido → null', async () => {
    const { progression } = setup();
    expect(await progression.suggestionProvider.getPrefill(id('unknown'), 3)).toBeNull();
  });

  it('deload → tone neutral, con su peso', () => {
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

// Spec 011: deload state, manual deload and the deload of the suggestions (contract §4 and §6.2,
// plan §6.3). Wednesday 3-feb-2027 is in week 5: S1 to S4 are the ISO weeks from Monday 4-jan to
// Sunday 31-jan (weeks 1 to 4 of the program).

const WED = '2027-02-03';
const P_BENCH = exercise('p-bench', { isPrimary: true });
const P_PRESS = exercise('p-press', { equipment: 'machine', isPrimary: true });
const PULL_UP = exercise('pull-up', { equipment: 'bodyweight', isPrimary: true });
const PLANK = exercise('plank', { equipment: 'bodyweight', metric: 'time', isPrimary: true });
const S_WEDNESDAYS = ['2027-01-06', '2027-01-13', '2027-01-20', '2027-01-27'];

/** One session per week S1 to S4 with its best set, most recent first (RN-TRN-08). */
function weekly(e: Exercise, best: [number | null, number][]): ExerciseSession[] {
  return best
    .map(([w, r], i) =>
      session(`${e.id}-s${String(i + 1)}`, e.id, [[w, r, 2]], { on: S_WEDNESDAYS[i] ?? '' }),
    )
    .reverse();
}

/** AC-5: Prensa 100 × 10 and Press de banca 60 × 8 in S1 to S4. */
const STALLED = {
  catalog: [BENCH, P_BENCH, P_PRESS, PULL_UP, PLANK],
  history: {
    'p-press': weekly(P_PRESS, [
      [100, 10],
      [100, 10],
      [100, 10],
      [100, 10],
    ]),
    'p-bench': weekly(P_BENCH, [
      [60, 8],
      [60, 8],
      [60, 8],
      [60, 8],
    ]),
  },
} satisfies World;

const NONE = {
  active: false,
  activeReasons: [],
  recommended: false,
  recommendedReasons: [],
  manual: null,
};
const MANUAL_FEB_1 = { from: '2027-02-01', to: '2027-02-07', state: 'current' };

describe('getDeloadStatus: lecturas (contrato §4, plan §6.3)', () => {
  it('getPosition de hoy y del lunes y el domingo de S1-S4, una listExercises, un historial por isPrimary con before y sin limit, un resumen de dolor', async () => {
    const { progression, calls } = setup(STALLED);

    await progression.getDeloadStatus(date(WED));

    expect([...calls.getPosition].sort()).toEqual([
      '2027-01-04',
      '2027-01-10',
      '2027-01-11',
      '2027-01-17',
      '2027-01-18',
      '2027-01-24',
      '2027-01-25',
      '2027-01-31',
      '2027-02-03',
    ]);
    expect(calls.listExercises).toHaveLength(1);
    expect(calls.getExerciseHistory.map(([e]) => e).sort()).toEqual([
      'p-bench',
      'p-press',
      'plank',
      'pull-up',
    ]);
    for (const [, opts] of calls.getExerciseHistory) {
      expect(opts).toEqual({ before: '2027-02-01' });
    }
    expect(calls.getPainSummary).toBe(1);
    expect(calls.getExercises).toEqual([]);
    expect(calls.getPainForWorkouts).toEqual([]);
  });

  it('usa la fecha que recibe, no la del reloj', async () => {
    const { progression, calls } = setup({ clock: fixedClock(NOW) });
    await progression.getDeloadStatus(date(WED));
    expect(calls.getPosition).toContain('2027-02-03');
    expect(calls.getPosition).not.toContain('2026-12-13');
  });

  it('los errores se propagan, no se atrapan', async () => {
    const reads: Read[] = ['getPosition', 'listExercises', 'getExerciseHistory', 'getPainSummary'];
    for (const read of reads) {
      const boom = new Error(read);
      const { progression } = setup({ ...STALLED, fail: { [read]: boom } });
      await expect(progression.getDeloadStatus(date(WED))).rejects.toBe(boom);
    }
  });
});

describe('getDeloadStatus: recomendado (RN-PRG-20, 21)', () => {
  it('AC-5: estancamiento en S1-S4 → recomendado por estancamiento', async () => {
    const { progression } = setup(STALLED);
    expect(await progression.getDeloadStatus(date(WED))).toEqual({
      ...NONE,
      recommended: true,
      recommendedReasons: ['stalled_3_weeks'],
    });
  });

  it('AC-6: progreso por reps en S3 → sin recomendación', async () => {
    const { progression } = setup({
      ...STALLED,
      history: {
        ...STALLED.history,
        'p-bench': weekly(P_BENCH, [
          [60, 8],
          [60, 8],
          [60, 9],
          [60, 9],
        ]),
      },
    });
    expect(await progression.getDeloadStatus(date(WED))).toEqual(NONE);
  });

  it('AC-8: menos asistencia es progreso (el peso de cada serie llega al dominio)', async () => {
    const { progression } = setup({
      ...STALLED,
      history: {
        ...STALLED.history,
        'pull-up': weekly(PULL_UP, [
          [-10, 8],
          [-10, 8],
          [-10, 8],
          [-5, 6],
        ]),
      },
    });
    expect((await progression.getDeloadStatus(date(WED))).recommended).toBe(false);
  });

  it('la métrica sale del catálogo: en time solo cuentan los segundos', async () => {
    // A weight in a time exercise (data a backup could bring) is not progress (RN-PRG-21 (b)).
    const { progression } = setup({
      catalog: [PLANK],
      history: {
        plank: weekly(PLANK, [
          [0, 40],
          [5, 40],
          [10, 40],
          [15, 40],
        ]),
      },
    });
    expect((await progression.getDeloadStatus(date(WED))).recommended).toBe(true);
  });

  it('todas las series de la sesión cuentan, también las extra (d)', async () => {
    const extra = session('extra', P_BENCH.id, [
      [60, 8, 2],
      [60, 9, 1, 'extra'],
    ]);
    const { progression } = setup({
      ...STALLED,
      history: {
        ...STALLED.history,
        'p-bench': [{ ...extra, date: date('2027-01-27') }, ...STALLED.history['p-bench'].slice(1)],
      },
    });
    expect((await progression.getDeloadStatus(date(WED))).recommended).toBe(false);
  });

  it('AC-13: dolor sobre el umbral 2 veces → recomendado por dolor', async () => {
    const { progression } = setup({ overThresholdTwice: true });
    expect(await progression.getDeloadStatus(date(WED))).toEqual({
      ...NONE,
      recommended: true,
      recommendedReasons: ['pain_2_sessions'],
    });
  });

  it('AC-15: las dos causas a la vez, en su orden', async () => {
    const { progression } = setup({ ...STALLED, overThresholdTwice: true });
    expect((await progression.getDeloadStatus(date(WED))).recommendedReasons).toEqual([
      'stalled_3_weeks',
      'pain_2_sessions',
    ]);
  });

  it('AC-12: una semana de deload del plan en S3 corta la racha, por su lunes o por su domingo', async () => {
    for (const day of ['2027-01-18', '2027-01-24']) {
      const { progression } = setup({ ...STALLED, deload: (d) => d === day });
      expect(await progression.getDeloadStatus(date(WED))).toEqual(NONE);
    }
  });

  it('AC-12: un deload manual vencido que tocó S3 corta la racha', async () => {
    const { progression, putManual } = setup(STALLED);
    await putManual('2027-01-20');
    expect(await progression.getDeloadStatus(date(WED))).toEqual(NONE);
  });

  it('(q) sin isPrimary en el catálogo → no lee historial y no recomienda', async () => {
    const { progression, calls } = setup({
      catalog: [BENCH, PRESS],
      history: {
        bench: weekly(BENCH, [
          [60, 8],
          [60, 8],
          [60, 8],
          [60, 8],
        ]),
      },
    });
    expect(await progression.getDeloadStatus(date(WED))).toEqual(NONE);
    expect(calls.getExerciseHistory).toEqual([]);
  });

  it('(q) isPrimary sin sesiones → no recomienda', async () => {
    const { progression } = setup({ catalog: [P_BENCH, P_PRESS] });
    expect(await progression.getDeloadStatus(date(WED))).toEqual(NONE);
  });
});

describe('getDeloadStatus: activo (RN-PRG-20, 22)', () => {
  it('AC-4: semana 15 → activo por la semana del plan, sin recomendación', async () => {
    const { progression } = setup({ overThresholdTwice: true });
    expect(await progression.getDeloadStatus(date('2027-04-14'))).toEqual({
      ...NONE,
      active: true,
      activeReasons: ['scheduled'],
    });
  });

  it('deload manual vigente → activo por manual, con su ventana', async () => {
    const { progression, putManual } = setup(STALLED);
    await putManual('2027-02-01');
    expect(await progression.getDeloadStatus(date(WED))).toEqual({
      ...NONE,
      active: true,
      activeReasons: ['manual'],
      manual: MANUAL_FEB_1,
    });
  });

  it('semana 15 con un manual vigente → las dos causas, en su orden', async () => {
    const { progression, putManual } = setup();
    await putManual('2027-04-12');
    expect((await progression.getDeloadStatus(date('2027-04-14'))).activeReasons).toEqual([
      'scheduled',
      'manual',
    ]);
  });

  it('(k) un manual programado apaga la recomendación y no está activo', async () => {
    const { progression, putManual } = setup({ ...STALLED, overThresholdTwice: true });
    await putManual('2027-02-05');
    expect(await progression.getDeloadStatus(date(WED))).toEqual({
      ...NONE,
      manual: { from: '2027-02-05', to: '2027-02-11', state: 'upcoming' },
    });
  });

  it('una fila sin manualDeloadFrom es sin deload manual', async () => {
    const { progression, putRow } = setup({ overThresholdTwice: true });
    await putRow({ id: 'singleton' });
    expect((await progression.getDeloadStatus(date(WED))).recommended).toBe(true);
  });
});

describe('isManualDeloadActive (RN-PRG-22, RN-PRG-23)', () => {
  it('sin fila o sin el campo → false', async () => {
    const { progression, putRow } = setup();
    expect(await progression.isManualDeloadActive(date(WED))).toBe(false);
    await putRow({ id: 'singleton' });
    expect(await progression.isManualDeloadActive(date(WED))).toBe(false);
  });

  it('AC-19: vigente del lunes 1 al domingo 7; ni antes (programado) ni el 8', async () => {
    const { progression, putManual } = setup();
    await putManual('2027-02-01');
    const at = (d: string) => progression.isManualDeloadActive(date(d));
    expect(await at('2027-01-31')).toBe(false);
    expect(await at('2027-02-01')).toBe(true);
    expect(await at('2027-02-07')).toBe(true);
    expect(await at('2027-02-08')).toBe(false);
  });

  it('solo lee la fila: ni el plan ni el historial', async () => {
    const { progression, calls, putManual } = setup();
    await putManual('2027-04-12');
    expect(await progression.isManualDeloadActive(date('2027-04-14'))).toBe(true);
    expect(calls.getPosition).toEqual([]);
    expect(calls.getExerciseHistory).toEqual([]);
  });
});

describe('startManualDeload (RN-PRG-22, caso (o))', () => {
  it('AC-16 y AC-21: sin deload → guarda hoy y devuelve el estado activo, sin la recomendación', async () => {
    const { progression, rows } = setup(STALLED);
    expect(await progression.startManualDeload(date('2027-02-01'))).toEqual({
      ok: true,
      value: { ...NONE, active: true, activeReasons: ['manual'], manual: MANUAL_FEB_1 },
    });
    expect(await rows()).toEqual([{ id: 'singleton', manualDeloadFrom: '2027-02-01' }]);
  });

  it('en la semana 15 del plan → deload-already-active, sin escribir', async () => {
    const { progression, rows } = setup({ clock: fixedClock(NOW) });
    // The position is the one of the date it receives, not the clock's.
    expect(await progression.startManualDeload(date('2027-04-14'))).toMatchObject({
      ok: false,
      error: { code: 'progression/deload-already-active' },
    });
    expect(await rows()).toEqual([]);
  });

  it('con un manual vigente o programado → deload-already-active, sin escribir', async () => {
    for (const from of ['2027-02-01', '2027-02-05']) {
      const { progression, rows, putManual } = setup();
      await putManual(from);
      expect(await progression.startManualDeload(date(WED))).toMatchObject({
        ok: false,
        error: { code: 'progression/deload-already-active' },
      });
      expect(await rows()).toEqual([{ id: 'singleton', manualDeloadFrom: from }]);
    }
  });

  it('con un manual vencido → lo reemplaza por hoy', async () => {
    const { progression, rows, putManual } = setup();
    await putManual('2027-01-04');
    expect((await progression.startManualDeload(date(WED))).ok).toBe(true);
    expect(await rows()).toEqual([{ id: 'singleton', manualDeloadFrom: WED }]);
  });

  it('dos pestañas a la vez: solo una lo activa (transacción)', async () => {
    const { progression, rows } = setup();
    const results = await Promise.all([
      progression.startManualDeload(date(WED)),
      progression.startManualDeload(date(WED)),
    ]);
    expect(results.map((r) => r.ok).sort()).toEqual([false, true]);
    expect(await rows()).toEqual([{ id: 'singleton', manualDeloadFrom: WED }]);
  });

  it('un error de lectura se propaga, sin escribir', async () => {
    const boom = new Error('position');
    const { progression, rows } = setup({ fail: { getPosition: boom } });
    await expect(progression.startManualDeload(date(WED))).rejects.toBe(boom);
    expect(await rows()).toEqual([]);
  });
});

describe('endManualDeload (RN-PRG-22, caso (p))', () => {
  it('AC-20: con el manual vigente → reescribe la fila sin el campo y devuelve el estado sin deload', async () => {
    const { progression, rows, putManual } = setup();
    await putManual('2027-02-01');
    expect(await progression.endManualDeload(date(WED))).toEqual({ ok: true, value: NONE });
    expect(await rows()).toEqual([{ id: 'singleton' }]);
  });

  it('con un manual programado → también lo quita', async () => {
    const { progression, rows, putManual } = setup();
    await putManual('2027-02-05');
    expect((await progression.endManualDeload(date(WED))).ok).toBe(true);
    expect(await rows()).toEqual([{ id: 'singleton' }]);
  });

  it('el estado nuevo trae la recomendación, si se cumple', async () => {
    const { progression, putManual } = setup(STALLED);
    await putManual('2027-02-01');
    expect(await progression.endManualDeload(date(WED))).toMatchObject({
      ok: true,
      value: { active: false, recommendedReasons: ['stalled_3_weeks'] },
    });
  });

  it('en la semana 15, con un manual que se solapa → sigue activo por la semana del plan', async () => {
    const { progression, putManual } = setup();
    await putManual('2027-04-12');
    expect(await progression.endManualDeload(date('2027-04-14'))).toEqual({
      ok: true,
      value: { ...NONE, active: true, activeReasons: ['scheduled'] },
    });
  });

  it('sin fila, sin el campo o con el manual vencido → no-manual-deload, sin escribir', async () => {
    const noField = setup();
    expect(await noField.progression.endManualDeload(date(WED))).toMatchObject({
      ok: false,
      error: { code: 'progression/no-manual-deload' },
    });
    expect(await noField.rows()).toEqual([]);

    await noField.putRow({ id: 'singleton' });
    expect((await noField.progression.endManualDeload(date(WED))).ok).toBe(false);

    const expired = setup();
    await expired.putManual('2027-01-04');
    expect(await expired.progression.endManualDeload(date(WED))).toMatchObject({
      ok: false,
      error: { code: 'progression/no-manual-deload' },
    });
    expect(await expired.rows()).toEqual([{ id: 'singleton', manualDeloadFrom: '2027-01-04' }]);
  });

  it('dos pestañas a la vez: solo una lo termina (transacción)', async () => {
    const { progression, putManual } = setup();
    await putManual('2027-02-01');
    const results = await Promise.all([
      progression.endManualDeload(date(WED)),
      progression.endManualDeload(date(WED)),
    ]);
    expect(results.map((r) => r.ok).sort()).toEqual([false, true]);
  });
});

const withStep = (increments: Partial<ProgressionSteps['incrementsKg']>): ProgressionSteps => ({
  ...DEFAULT_STEPS,
  incrementsKg: { ...DEFAULT_STEPS.incrementsKg, ...increments },
});

describe('getSteps y moveStep (RN-PRG-28)', () => {
  it('AC-1: sin fila, o con una fila sin steps, los pasos por defecto', async () => {
    const { progression, putManual } = setup();
    expect(await progression.getSteps()).toEqual(DEFAULT_STEPS);
    await putManual('2027-02-01');
    expect(await progression.getSteps()).toEqual(DEFAULT_STEPS);
  });

  it('AC-2: el primer moveStep guarda los seis pasos y devuelve los nuevos', async () => {
    const { progression, rows } = setup();
    const moved = await progression.moveStep('machine', 'up');
    expect(moved).toEqual(withStep({ machine: 10 }));
    expect(await rows()).toEqual([{ id: 'singleton', steps: withStep({ machine: 10 }) }]);
    expect(await progression.getSteps()).toEqual(moved);
  });

  it('mueve la asistencia, también hacia abajo', async () => {
    const { progression } = setup();
    expect(await progression.moveStep('assistance', 'down')).toEqual({
      ...DEFAULT_STEPS,
      assistanceStepKg: 2.5,
    });
  });

  it('(i) en un extremo no cambia ni escribe', async () => {
    const { progression, putRow, rows, db } = setup();
    const steps = withStep({ barbell: 1, machine: 10 });
    await putRow({ id: 'singleton', steps });
    const written = vi.fn();
    db.table('progressionSettings').hook('updating', written);
    db.table('progressionSettings').hook('creating', written);

    expect(await progression.moveStep('barbell', 'down')).toEqual(steps);
    expect(await progression.moveStep('machine', 'up')).toEqual(steps);

    expect(written).not.toHaveBeenCalled();
    expect(await rows()).toEqual([{ id: 'singleton', steps }]);
  });

  it('(j) dos toques rápidos: 2 → 2.5 → 5, sin perder uno', async () => {
    const { progression } = setup();
    await Promise.all([
      progression.moveStep('dumbbell', 'up'),
      progression.moveStep('dumbbell', 'up'),
    ]);
    expect((await progression.getSteps()).incrementsKg.dumbbell).toBe(5);
  });

  it('(k) moveStep conserva el deload manual', async () => {
    const { progression, putManual, rows } = setup();
    await putManual('2027-02-01');
    await progression.moveStep('cable', 'up');
    expect(await rows()).toEqual([
      { id: 'singleton', manualDeloadFrom: '2027-02-01', steps: withStep({ cable: 5 }) },
    ]);
  });

  it('(k) activar y terminar el deload conservan los pasos', async () => {
    const { progression, putRow, rows } = setup();
    const steps = withStep({ machine: 10 });
    await putRow({ id: 'singleton', steps });
    expect((await progression.startManualDeload(date(WED))).ok).toBe(true);
    expect(await rows()).toEqual([{ id: 'singleton', manualDeloadFrom: WED, steps }]);
    expect((await progression.endManualDeload(date(WED))).ok).toBe(true);
    expect(await rows()).toEqual([{ id: 'singleton', steps }]);
  });

  it('un fallo de la base rechaza en las dos', async () => {
    const { progression, db } = setup();
    db.close();
    await expect(progression.getSteps()).rejects.toThrow(/closed/i);
    await expect(progression.moveStep('barbell', 'up')).rejects.toThrow(/closed/i);
  });
});

describe('getSuggestions con los pasos guardados (RN-PRG-28)', () => {
  const pressTop = session(
    'w-press',
    PRESS.id,
    [
      [100, 12, 2],
      [100, 12, 2],
    ],
    { range: [8, 12] },
  );

  it('AC-4: Máquina en 10 → Prensa de 100 a 110 kg, también en el prellenado', async () => {
    const { progression, putRow } = setup({ history: { [PRESS.id]: [pressTop] } });
    expect((await get(progression, PRESS.id)).targetWeightKg).toBe(105);
    await putRow({ id: 'singleton', steps: withStep({ machine: 10 }) });
    expect(await get(progression, PRESS.id)).toMatchObject({
      kind: 'increase',
      targetWeightKg: 110,
      headline: 'Sube a 110 kg.',
    });
    expect((await progression.suggestionProvider.getPrefill(PRESS.id, 2))?.weightKg).toBe(110);
  });

  it('una sola lectura de progressionSettings por llamada, con el deload manual y los pasos', async () => {
    const { progression, putRow, db } = setup({ history: { [PRESS.id]: [pressTop] } });
    await putRow({
      id: 'singleton',
      manualDeloadFrom: date('2027-02-01'),
      steps: withStep({ machine: 10 }),
    });
    const read = vi.fn((row: unknown) => row);
    db.table('progressionSettings').hook('reading', read);
    await progression.getSuggestions(asked(BENCH.id, PRESS.id));
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe('getSuggestions con deload (RN-PRG-02, caso (r))', () => {
  const at = (instant: string) => fixedClock(`${instant}T10:00:00.000-06:00`);

  it('AC-1: semana 15 → deload con el peso de la última sesión y RIR 4', async () => {
    const { progression } = setup({ clock: at('2027-04-14'), history: { bench: [benchTop()] } });
    expect(await get(progression, BENCH.id)).toMatchObject({
      kind: 'deload',
      targetWeightKg: 60,
      targetRir: [4, 4],
      message: 'Semana de descarga: mantén 60 kg, haz la mitad de las series con RIR 4.',
      reason: { ruleId: 'RN-PRG-02' },
    });
  });

  it('AC-2: semana 15 sin historial → deload sin peso', async () => {
    const { progression } = setup({ clock: at('2027-04-14') });
    expect(await get(progression, BENCH.id)).toMatchObject({
      kind: 'deload',
      targetWeightKg: null,
      message: 'Semana de descarga: haz la mitad de las series con RIR 4.',
    });
  });

  it('AC-3: semana 15 con una señal de alarma → blocked (RN-PRG-01 va antes)', async () => {
    const { progression } = setup({
      clock: at('2027-04-14'),
      history: { bench: [benchTop()] },
      latest: pain('other', 0, ['numbness']),
    });
    expect((await get(progression, BENCH.id)).kind).toBe('blocked');
  });

  it('AC-17: con el deload manual vigente → deload, también en el prellenado', async () => {
    const { progression, putManual } = setup({
      clock: at(WED),
      history: { bench: [benchTop()] },
    });
    await putManual('2027-02-01');
    expect((await get(progression, BENCH.id)).kind).toBe('deload');
    expect(await progression.suggestionProvider.getPrefill(BENCH.id, 3)).toEqual({
      weightKg: 60,
      message: 'Semana de descarga: mantén 60 kg, haz la mitad de las series con RIR 4.',
      tone: 'neutral',
    });
  });

  it('AC-19: el domingo 7 sigue en deload; el lunes 8 vuelve al plan', async () => {
    for (const [day, kind] of [
      ['2027-02-07', 'deload'],
      ['2027-02-08', 'increase'],
    ] as const) {
      const { progression, putManual } = setup({
        clock: at(day),
        history: { bench: [benchTop()] },
      });
      await putManual('2027-02-01');
      expect((await get(progression, BENCH.id)).kind).toBe(kind);
    }
  });

  it('un manual programado no cuenta', async () => {
    const { progression, putManual } = setup({ clock: at(WED), history: { bench: [benchTop()] } });
    await putManual('2027-02-05');
    expect((await get(progression, BENCH.id)).kind).toBe('increase');
  });

  it('sin estancamiento ni dolor: no lee el historial de los isPrimary ni el resto del estado', async () => {
    const { progression, calls } = setup({
      ...STALLED,
      clock: at(WED),
      overThresholdTwice: true,
    });
    expect((await get(progression, P_BENCH.id)).kind).not.toBe('deload');
    expect(calls.getPosition).toEqual(['2027-02-03']);
    expect(calls.listExercises).toEqual([]);
    expect(calls.getExerciseHistory).toEqual([[P_BENCH.id, { limit: 5 }]]);
  });

  it('un solo today por llamada', async () => {
    let todays = 0;
    const clock: Clock = {
      now: () => NOW as Instant,
      today: () => {
        todays += 1;
        return date(WED);
      },
    };
    const { progression, putManual } = setup({ clock });
    await putManual('2027-02-01');
    await progression.getSuggestions(asked(BENCH.id, PRESS.id));
    expect(todays).toBe(1);
  });

  it('si falla la posición, falla la sugerencia entera (RN-TRN-16 la atrapa en training)', async () => {
    const boom = new Error('position');
    const { progression } = setup({ fail: { getPosition: boom } });
    await expect(progression.getSuggestion(BENCH.id, null)).rejects.toBe(boom);
  });
});

// Spec 012: getProgress (contract §4 "Progreso", plan §6.2 and §7). The program starts on Monday
// 4-jan-2027 (START); today is Wednesday 10-feb-2027, in week 6.

const TODAY = date('2027-02-10');
const wednesday = (week: number) => addDays(START, 7 * (week - 1) + 2);

/** A closed session of `e` in program week `week` (Workout.programWeek), on its Wednesday. */
function weekSession(
  workoutId: string,
  e: Exercise,
  week: number | null,
  sets: SetTuple[],
  on: string = wednesday(week ?? 1),
): ExerciseSession {
  return { ...session(workoutId, e.id, sets, { on }), programWeek: week };
}

/** A closed workout with `items` in that order, as listWorkouts returns it. */
function workout(
  workoutId: string,
  on: string,
  items: Exercise[],
  startedAt = `${on}T18:00:00.000-06:00`,
): Workout {
  return {
    id: id(workoutId),
    templateId: null,
    name: 'Full body A',
    programWeek: weekOf(date(on)),
    date: date(on),
    plannedFor: date(on),
    startedAt: startedAt as Instant,
    finishedAt: startedAt as Instant,
    status: 'completed',
    items: items.map((e, i) => ({
      exerciseId: e.id,
      options: [e.id],
      order: i + 1,
      plannedSets: 3,
      maxSets: 3,
      repRange: [6, 10],
      targetRir: [1, 2],
    })),
  };
}

function block(startWeek: number, endWeek: number, overrides: Partial<Block> = {}): Block {
  return {
    id: id(`block-${String(startWeek)}`),
    programId: id('program'),
    name: `Bloque ${String(startWeek)}`,
    startWeek,
    endWeek,
    targetRir: [1, 2],
    weekFactors: {},
    isDeload: false,
    schedule: [],
    ...overrides,
  };
}

/** weeks of one exercise as [week, weightKg, reps, light]. */
const rows = (
  progress:
    | { weeks: { week: number; weightKg: number | null; reps: number; light: boolean }[] }
    | undefined,
) => progress?.weeks.map((w) => [w.week, w.weightKg, w.reps, w.light]);

const progressOf = async (p: ReturnType<typeof setup>['progression'], key: ID) =>
  (await p.getProgress(TODAY)).exercises.find((e) => e.exercise.id === key);

describe('getProgress: lecturas (contrato §4, plan §6.2)', () => {
  it('posición, bloques, catálogo y ajustes una vez; un historial sin limit por ejercicio del catálogo; una listWorkouts del programa', async () => {
    const { progression, calls } = setup({ catalog: [BENCH, P_BENCH, P_PRESS] });

    await progression.getProgress(TODAY);

    expect(calls.getPosition).toEqual([TODAY]);
    expect(calls.getBlocks).toBe(1);
    expect(calls.listExercises).toEqual([undefined]);
    expect(calls.getExerciseHistory).toEqual([
      [BENCH.id, undefined],
      [P_BENCH.id, undefined],
      [P_PRESS.id, undefined],
    ]);
    expect(calls.listWorkouts).toEqual([{ from: START, to: TODAY }]);
    // Nothing of the suggestions.
    expect(calls.getExercises).toEqual([]);
    expect(calls.getPainSummary).toBe(0);
    expect(calls.getPainForWorkouts).toEqual([]);
  });

  it('RN-PRG-25: todo el historial, sin limit: una fila por semana con su mejor serie', async () => {
    const { progression } = setup({
      catalog: [BENCH],
      history: {
        bench: [6, 5, 4, 3, 2, 1].map((week) =>
          weekSession(`w${String(week)}`, BENCH, week, [[50 + week, 8, 2]]),
        ),
      },
    });

    expect(rows(await progressOf(progression, BENCH.id))).toEqual([
      [1, 51, 8, false],
      [2, 52, 8, false],
      [3, 53, 8, false],
      [4, 54, 8, false],
      [5, 55, 8, false],
      [6, 56, 8, false],
    ]);
  });

  it('AC-13: la mejor serie de la semana, extras incluidas, con el workoutId y la fecha de su sesión', async () => {
    const { progression } = setup({
      catalog: [BENCH],
      history: {
        bench: [
          weekSession(
            'w6b',
            BENCH,
            6,
            [
              [52.5, 6, 2],
              [52.5, 8, 1, 'extra'],
            ],
            '2027-02-12',
          ),
          weekSession('w6a', BENCH, 6, [[52.5, 7, 2]], '2027-02-08'),
        ],
      },
    });

    expect((await progressOf(progression, BENCH.id))?.weeks).toEqual([
      { week: 6, weightKg: 52.5, reps: 8, workoutId: 'w6b', date: '2027-02-12', light: false },
    ]);
  });

  it('orden del catálogo (el de listExercises), solo los ejercicios con semanas, con su métrica', async () => {
    const { progression } = setup({
      catalog: [P_PRESS, BENCH, PLANK, P_BENCH],
      history: {
        'p-bench': [weekSession('w2', P_BENCH, 2, [[60, 8, 2]])],
        plank: [weekSession('w2', PLANK, 2, [[null, 45, null]])],
        'p-press': [weekSession('w1', P_PRESS, 1, [[100, 10, 2]])],
      },
    });

    const { exercises } = await progression.getProgress(TODAY);

    expect(exercises.map((e) => e.exercise)).toEqual([P_PRESS, PLANK, P_BENCH]);
    // time: the seconds, without weight (RN-PRG-25 (f)).
    expect(rows(exercises[1])).toEqual([[2, null, 45, false]]);
  });

  it('spec §7: un ejercicio fuera del catálogo no se lee ni aparece', async () => {
    const OLD = exercise('old-row', { isPrimary: true });
    const { progression, calls } = setup({
      catalog: [BENCH],
      history: {
        bench: [weekSession('w1', BENCH, 1, [[60, 8, 2]])],
        'old-row': [weekSession('w1', OLD, 1, [[40, 10, 2]])],
      },
      workouts: [workout('w1', wednesday(1), [OLD, BENCH])],
    });

    const progress = await progression.getProgress(TODAY);

    expect(progress.exercises.map((e) => e.exercise.id)).toEqual([BENCH.id]);
    expect(calls.getExerciseHistory.map(([e]) => e)).toEqual([BENCH.id]);
    // (x′) The isPrimary item outside the catalog is skipped.
    expect(progress.defaultExerciseId).toBe(BENCH.id);
  });

  it('AC-19: las sesiones de antes de startDate o con programWeek null no cuentan', async () => {
    const { progression } = setup({
      catalog: [BENCH],
      history: {
        bench: [
          weekSession('w3', BENCH, 3, [[60, 8, 2]]),
          weekSession('free', BENCH, null, [[90, 8, 2]], wednesday(2)),
          weekSession('old', BENCH, 2, [[80, 8, 2]], '2026-12-30'),
        ],
      },
    });

    expect(rows(await progressOf(progression, BENCH.id))).toEqual([[3, 60, 8, false]]);
  });

  it('sin series del programa: exercises vacío y defaultExerciseId null', async () => {
    const { progression } = setup({
      catalog: [BENCH, P_BENCH],
      history: { bench: [weekSession('old', BENCH, 2, [[80, 8, 2]], '2026-12-30')] },
    });

    expect(await progression.getProgress(TODAY)).toEqual({
      exercises: [],
      defaultExerciseId: null,
    });
  });
});

describe('getProgress: semanas ligeras (RN-PRG-25, AC-17)', () => {
  const benchWeeks = (weeks: number[]) => ({
    bench: weeks.map((week) => weekSession(`w${String(week)}`, BENCH, week, [[60, 8, 2]])),
  });

  it('las del plan: lightWeeks de getBlocks (factor < 1 y bloque de descarga)', async () => {
    const { progression } = setup({
      catalog: [BENCH],
      history: benchWeeks([1, 2, 5, 6]),
      blocks: [
        block(6, 8),
        block(1, 4, { weekFactors: { 1: 0.5 } }),
        block(5, 5, { isDeload: true }),
      ],
    });

    expect((await progressOf(progression, BENCH.id))?.weeks.map((w) => w.light)).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });

  it('las del deload manual de progressionSettings: uno del miércoles de la semana 3 marca la 3 y la 4', async () => {
    const { progression, putManual } = setup({
      catalog: [BENCH],
      history: benchWeeks([2, 3, 4, 5]),
    });
    await putManual(wednesday(3));

    expect((await progressOf(progression, BENCH.id))?.weeks.map((w) => w.light)).toEqual([
      false,
      true,
      true,
      false,
    ]);
  });
});

describe('getProgress: ejercicio por defecto (RN-PRG-26)', () => {
  it('AC-7: el primer isPrimary con series hechas en la sesión más reciente del programa', async () => {
    // Latest (week 6): Press de banca (not primary) and Prensa done; P_BENCH in the session but
    // without done sets (w). The previous one (week 5) opens with P_BENCH done.
    const { progression } = setup({
      catalog: [BENCH, P_BENCH, P_PRESS],
      history: {
        bench: [weekSession('w6', BENCH, 6, [[60, 8, 2]])],
        'p-bench': [weekSession('w5', P_BENCH, 5, [[60, 8, 2]])],
        'p-press': [
          weekSession('w6', P_PRESS, 6, [[100, 10, 2]]),
          weekSession('w5', P_PRESS, 5, [[100, 10, 2]]),
        ],
      },
      workouts: [
        workout('w6', wednesday(6), [BENCH, P_BENCH, P_PRESS]),
        workout('w5', wednesday(5), [P_BENCH, P_PRESS]),
      ],
    });

    expect((await progression.getProgress(TODAY)).defaultExerciseId).toBe(P_PRESS.id);
  });

  it('(v) sin isPrimary hecho en ella: el primer ítem con series hechas', async () => {
    const { progression } = setup({
      catalog: [BENCH, P_PRESS, PRESS],
      history: {
        bench: [weekSession('w6', BENCH, 6, [[60, 8, 2]])],
        'leg-press': [weekSession('w6', PRESS, 6, [[100, 10, 2]])],
        'p-press': [weekSession('w5', P_PRESS, 5, [[100, 10, 2]])],
      },
      workouts: [workout('w6', wednesday(6), [PRESS, P_PRESS, BENCH])],
    });

    expect((await progression.getProgress(TODAY)).defaultExerciseId).toBe(PRESS.id);
  });

  it('(z) dos sesiones el mismo día: la primera de listWorkouts (startedAt más reciente)', async () => {
    const day = wednesday(6);
    const { progression } = setup({
      catalog: [P_BENCH, P_PRESS],
      history: {
        'p-bench': [weekSession('late', P_BENCH, 6, [[60, 8, 2]])],
        'p-press': [weekSession('early', P_PRESS, 6, [[100, 10, 2]])],
      },
      workouts: [
        workout('late', day, [P_BENCH], `${day}T19:00:00.000-06:00`),
        workout('early', day, [P_PRESS], `${day}T07:00:00.000-06:00`),
      ],
    });

    expect((await progression.getProgress(TODAY)).defaultExerciseId).toBe(P_BENCH.id);
  });

  it('sin sesión cerrada del programa: el primero de exercises', async () => {
    const { progression } = setup({
      catalog: [BENCH, P_PRESS],
      history: { 'p-press': [weekSession('w1', P_PRESS, 1, [[100, 10, 2]])] },
    });

    expect((await progression.getProgress(TODAY)).defaultExerciseId).toBe(P_PRESS.id);
  });
});

describe('getProgress: fallos (caso (aa))', () => {
  const reads = ['getPosition', 'getBlocks', 'listExercises', 'getExerciseHistory', 'listWorkouts'];

  it.each(reads)('si %s rechaza, getProgress rechaza con ese error', async (read) => {
    const boom = new Error(read);
    const { progression } = setup({
      catalog: [BENCH],
      history: { bench: [weekSession('w1', BENCH, 1, [[60, 8, 2]])] },
      fail: { [read]: boom },
    });

    await expect(progression.getProgress(TODAY)).rejects.toBe(boom);
  });

  it('si la fila de progressionSettings no se puede leer, getProgress rechaza', async () => {
    const { progression, db } = setup({ catalog: [BENCH] });
    db.close();

    await expect(progression.getProgress(TODAY)).rejects.toMatchObject({
      name: 'DatabaseClosedError',
    });
  });
});
