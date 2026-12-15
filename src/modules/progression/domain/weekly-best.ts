import type { ID, LocalDate } from '@/shared/kernel';
import type { BestSet, DoneSet } from './best-set';
import type { ExerciseMetric } from './types';

// Weekly progress (contract §3 and §6.3, plan of spec 012 §6.1 and §6.2): RN-PRG-25 and 26.

/** A closed session of the exercise. */
export interface ProgressSession {
  workoutId: ID;
  /** Workout.date. */
  date: LocalDate;
  /** Workout.programWeek. */
  programWeek: number | null;
  /** The done sets, extras included. */
  sets: readonly DoneSet[];
}

export interface WeeklyBest extends BestSet {
  week: number;
  /** The session of the best set; on a tie, the most recent one. */
  workoutId: ID;
  date: LocalDate;
  /** Light or deload week (RN-PRG-25). */
  light: boolean;
}

export interface WeeklyBestInput {
  metric: ExerciseMetric;
  /** Any order. */
  sessions: readonly ProgressSession[];
  /** Of the current program. */
  startDate: LocalDate;
  /** plan.lightWeeks(blocks), RN-PLN-31. */
  lightWeeks: readonly number[];
  manualDeloadFrom: LocalDate | null;
}

export interface DefaultExerciseInput {
  /** Items of the most recent closed session of the program; [] without it. */
  latest: readonly { exerciseId: ID; order: number }[];
  /** Exercises with done sets in that session. */
  doneInLatest: ReadonlySet<ID>;
  isPrimary: (id: ID) => boolean;
  /** The exercises of Progress.exercises, in their order. */
  candidates: readonly ID[];
}

export const weeklyBest: (input: WeeklyBestInput) => WeeklyBest[] = () => {
  throw new Error('Not implemented (spec 012 T4)');
};

export const defaultExerciseId: (input: DefaultExerciseInput) => ID | null = () => {
  throw new Error('Not implemented (spec 012 T4)');
};
