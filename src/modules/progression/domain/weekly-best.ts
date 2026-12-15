import { addDays, type ID, type LocalDate } from '@/shared/kernel';
import { beats, bestOf, type BestSet, type DoneSet } from './best-set';
import { manualWindow, touchesWindow } from './deload';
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

/** RN-PRG-25: the best set of each program week, ascending. */
export function weeklyBest(input: WeeklyBestInput): WeeklyBest[] {
  const byWeek = new Map<number, Omit<WeeklyBest, 'light'>>();

  for (const session of input.sessions) {
    // (b) Only sessions of the current program; (c) a session without sets has no best.
    if (session.programWeek === null || session.date < input.startDate) continue;
    const best = bestOf(input.metric, session.sets);
    if (best === null) continue;

    const week = session.programWeek;
    const previous = byWeek.get(week);
    // (d), (e) The best set; on a tie, the most recent date and then the last of the input.
    const wins =
      previous === undefined ||
      beats(best, previous) ||
      (!beats(previous, best) && session.date >= previous.date);
    if (wins) byWeek.set(week, { ...best, week, workoutId: session.workoutId, date: session.date });
  }

  // (i) to (k) Light by the plan, or by any of its 7 days inside the last manual deload.
  const manual = input.manualDeloadFrom === null ? null : manualWindow(input.manualDeloadFrom);
  const isLight = (week: number) => {
    if (input.lightWeeks.includes(week)) return true;
    if (manual === null) return false;
    return touchesWindow(manual, addDays(input.startDate, 7 * (week - 1)));
  };

  return [...byWeek.values()]
    .sort((a, b) => a.week - b.week)
    .map((row) => ({ ...row, light: isLight(row.week) }));
}

/** RN-PRG-26: the exercise "Progreso" opens with. */
export function defaultExerciseId(input: DefaultExerciseInput): ID | null {
  const done = [...input.latest]
    .sort((a, b) => a.order - b.order)
    .map((item) => item.exerciseId)
    .filter((exerciseId) => input.doneInLatest.has(exerciseId))
    // (x') An exercise outside the catalog has no progress to show.
    .filter((exerciseId) => input.candidates.includes(exerciseId));
  return done.find(input.isPrimary) ?? done[0] ?? input.candidates[0] ?? null;
}
