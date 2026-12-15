import type { ExerciseMetric } from './types';

// Best set (contract §3, plan of spec 012 §6.1): the comparison of RN-PRG-21, shared with the
// weekly progress of RN-PRG-25.

/** `weightKg` is null in the reps and time metrics; `reps` holds reps or seconds. */
export interface BestSet {
  weightKg: number | null;
  reps: number;
}

export interface DoneSet {
  weightKg: number | null;
  reps: number | null;
}

/** RN-PRG-21 (b): the best set by `beats`; null counts as 0; `[]` → null. */
export function bestOf(metric: ExerciseMetric, sets: readonly DoneSet[]): BestSet | null {
  let best: BestSet | null = null;
  for (const set of sets) {
    const candidate: BestSet = {
      weightKg: metric === 'weight' ? (set.weightKg ?? 0) : null,
      reps: set.reps ?? 0,
    };
    if (best === null || beats(candidate, best)) best = candidate;
  }
  return best;
}

/** RN-PRG-21 (e): strictly better, by weight and then reps; without weight, only the reps. */
export function beats(a: BestSet, b: BestSet): boolean {
  // a − b is 0 only when a === b, so reps only decide with the same weight.
  return ((a.weightKg ?? 0) - (b.weightKg ?? 0) || a.reps - b.reps) > 0;
}
