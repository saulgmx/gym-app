import type { PainEntry } from '@/modules/health';
import type { Exercise } from '@/modules/plan';
import type { BestSet, WeeklyBest } from '@/modules/progression';
import type { ChartPoint } from '@/shared/ui/Chart';

// Computed texts of "Progreso" (spec 012 §6.2 and §6.3, plan §6.1 and §6.4). Pure; tested as the
// spec's acceptance criteria (progress-format.test.ts). Skeleton of T19.

/** What the texts need to know about an exercise. */
export type ExerciseKind = Pick<Exercise, 'metric' | 'equipment'>;

export interface ProgressFigures {
  last: string;
  best: string;
  /** "Desde sem. N": the week and its text ("+10 kg", "Sin cambio" or "—"). */
  since: { week: number; text: string };
  /** null with a single week. */
  summary: string | null;
}

export interface ExerciseAxis {
  yRange: [number, number];
  top: string;
  /** null when all the values are equal: a single label. */
  bottom: string | null;
}

const todo = (): never => {
  throw new Error('spec 012 T19');
};

export const formatBest: (
  best: BestSet,
  exercise: ExerciseKind,
  opts?: { withReps?: boolean },
) => string = todo;
export const formatDelta: (from: BestSet, to: BestSet, exercise: ExerciseKind) => string = todo;
export const progressFigures: (
  weeks: readonly WeeklyBest[],
  exercise: ExerciseKind,
) => ProgressFigures = todo;
export const exerciseAxis: (weeks: readonly WeeklyBest[], exercise: ExerciseKind) => ExerciseAxis =
  todo;
export const exercisePoints: (weeks: readonly WeeklyBest[]) => ChartPoint[] = todo;
export const exerciseChartTitle: (weeks: readonly WeeklyBest[], exercise: ExerciseKind) => string =
  todo;
export const painSummary: (entries: readonly Pick<PainEntry, 'level'>[]) => string = todo;
export const painPoints: (entries: readonly Pick<PainEntry, 'level'>[]) => ChartPoint[] = todo;
export const painRowLabel: (name: string, date: PainEntry['date'], level: number) => string = todo;
