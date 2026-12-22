import type { ID, Instant } from '@/shared/kernel';
import { DEFAULT_STEPS } from '../domain/steps';
import type { SessionInput, SessionSet, SuggestInput } from '../domain/types';

// Builders for the domain tests of `progression` (spec 010 T6).

export const NOW = '2026-12-13T10:00:00.000-06:00' as Instant;

type Exercise = SuggestInput['exercise'];

const exercise = (
  id: string,
  equipment: Exercise['equipment'],
  metric: Exercise['metric'] = 'weight',
  lumbarRisk: Exercise['lumbarRisk'] = 'low',
): Exercise => ({ id: id as ID, equipment, metric, lumbarRisk });

// Spec 010 §4 (seed, Full body A).
export const BENCH = exercise('bench', 'barbell');
export const LEG_PRESS = exercise('leg-press', 'machine');
export const DB_PRESS = exercise('db-press', 'dumbbell');
export const PULL_UP = exercise('pull-up', 'bodyweight');
export const GLUTE_BRIDGE = exercise('glute-bridge', 'bodyweight', 'weight', 'medium');
export const DEAD_BUG = exercise('dead-bug', 'bodyweight', 'reps');
export const PLANK = exercise('plank', 'bodyweight', 'time');
export const DEADLIFT = exercise('deadlift', 'barbell', 'weight', 'high');

/** `[weightKg, reps, rir]` of a counted set. */
export type SetTuple = [weightKg: number | null, reps: number | null, rir: number | null];

export function session(
  workoutId: string,
  sets: readonly SetTuple[],
  options: { range?: [number, number]; planned?: number; extras?: readonly SetTuple[] } = {},
): SessionInput {
  const toSet =
    (isExtra: boolean) =>
    ([weightKg, reps, rir]: SetTuple): SessionSet => ({ weightKg, reps, rir, isExtra });
  return {
    workoutId: workoutId as ID,
    repRange: options.range ?? [6, 10],
    plannedSets: options.planned ?? sets.length,
    sets: [...sets.map(toSet(false)), ...(options.extras ?? []).map(toSet(true))],
  };
}

/** `n` equal sets. */
export const times = (n: number, set: SetTuple): SetTuple[] => Array.from({ length: n }, () => set);

export function input(
  ex: Exercise,
  history: readonly SessionInput[],
  options: {
    painLevel?: number | null;
    latest?: SuggestInput['pain']['latest'];
    deload?: boolean;
    /** RN-PRG-08; null = a read without a session. */
    plannedSetsToday?: number | null;
  } = {},
): SuggestInput {
  return {
    exercise: ex,
    history,
    pain: {
      lastSessionLevel:
        options.painLevel !== undefined ? options.painLevel : history.length > 0 ? 0 : null,
      latest:
        options.latest !== undefined
          ? options.latest
          : history.length > 0
            ? { level: 0, redFlags: [] }
            : null,
      threshold: 3,
    },
    steps: DEFAULT_STEPS,
    deload: options.deload ?? false,
    plannedSetsToday: options.plannedSetsToday ?? null,
    now: NOW,
  };
}
