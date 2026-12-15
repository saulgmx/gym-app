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

export const bestOf: (metric: ExerciseMetric, sets: readonly DoneSet[]) => BestSet | null = () => {
  throw new Error('Not implemented (spec 012 T2)');
};

export const beats: (a: BestSet, b: BestSet) => boolean = () => {
  throw new Error('Not implemented (spec 012 T2)');
};
