import type { PainEntry } from '@/modules/health';
import type { Exercise } from '@/modules/plan';
import { beats, type BestSet, type WeeklyBest } from '@/modules/progression';
import type { LocalDate } from '@/shared/kernel';
import type { ChartPoint } from '@/shared/ui/Chart';
import { formatLongDate } from '../../format-date';

// Computed texts of "Progreso" (spec 012 §6.2 and §6.3, plan §6.1 and §6.4). Pure; tested as the
// spec's acceptance criteria (progress-format.test.ts).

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

/** The minus sign of the spec ("−2.5 kg"), not a hyphen. */
const MINUS = '−';
/** RN-HLT-02: the "molestia alta" band starts at 4; the amber points, chips and band. */
export const PAIN_BAND = 4;

/** Two decimals at most, so 25.2 − 22.7 is 2.5 and not 2.4999999999999982. */
const round = (n: number) => Math.round(n * 100) / 100;

/** The chart's value: the signed load, or reps or seconds (spec §6.2, "Gráfica"). */
const valueOf = (best: BestSet) => best.weightKg ?? best.reps;

function signed(n: number, unit: string): string {
  const abs = String(Math.abs(n));
  return `${n > 0 ? '+' : MINUS}${abs} ${unit}`;
}

/** "52.5 kg × 7", "Asist. 5 kg × 6", "Peso corporal × 6", "Lastre 2.5 kg × 5", "12 reps", "50 s";
 *  without "× reps" when `withReps` is false (spec §6.2, table of formats). */
export function formatBest(
  best: BestSet,
  exercise: ExerciseKind,
  { withReps = true }: { withReps?: boolean } = {},
): string {
  if (exercise.metric === 'reps') return `${String(best.reps)} reps`;
  if (exercise.metric === 'time') return `${String(best.reps)} s`;
  const kg = best.weightKg ?? 0;
  let load: string;
  if (exercise.equipment !== 'bodyweight') load = `${String(kg)} kg`;
  else if (kg < 0) load = `Asist. ${String(-kg)} kg`;
  else if (kg === 0) load = 'Peso corporal';
  else load = `Lastre ${String(kg)} kg`;
  return withReps ? `${load} × ${String(best.reps)}` : load;
}

/** "+10 kg", "−2.5 kg", "+3 reps", "+10 s", "Sin cambio"; with assistance at both ends, the change
 *  of the assistance: "−15 kg asist." (spec §6.2, "Desde sem. N"). */
export function formatDelta(from: BestSet, to: BestSet, exercise: ExerciseKind): string {
  const delta = round(valueOf(to) - valueOf(from));
  if (delta === 0) return 'Sin cambio';
  if (exercise.metric === 'reps') return signed(delta, 'reps');
  if (exercise.metric === 'time') return signed(delta, 's');
  const assisted = (from.weightKg ?? 0) < 0 && (to.weightKg ?? 0) < 0;
  // Less assistance is a higher signed load: the assistance changes by −delta.
  return assisted ? `${signed(-delta, 'kg')} asist.` : signed(delta, 'kg');
}

/** The three figures and the summary (spec §6.2, AC-20 to AC-23). `weeks` is never empty. */
export function progressFigures(
  weeks: readonly WeeklyBest[],
  exercise: ExerciseKind,
): ProgressFigures {
  const first = weeks[0];
  const last = weeks.at(-1);
  if (!first || !last) throw new Error('progressFigures needs at least one week');
  // On a tie, the most recent week (spec §6.2, "Resumen").
  const best = weeks.reduce((top, w) => (beats(top, w) ? top : w));
  // "Desde sem. N": the first week that is not light; if all are, the first one (AC-23).
  const since = weeks.find((w) => !w.light) ?? first;
  const from = since === last ? first : since;
  const noReps = { withReps: false };
  return {
    last: formatBest(last, exercise, noReps),
    best: formatBest(best, exercise, noReps),
    since: {
      week: since.week,
      text: since === last ? '—' : formatDelta(since, last, exercise),
    },
    summary:
      first === last
        ? null
        : `De ${formatBest(from, exercise)} en la semana ${String(from.week)} a ${formatBest(last, exercise)} en la semana ${String(last.week)}. Mejor marca: semana ${String(best.week)}.`,
  };
}

/** The y range and its labels (plan §6.4): the smallest and largest values; on a bodyweight lift
 *  with assistance, the top is at least 0, "Peso corporal" (decision 11). */
export function exerciseAxis(weeks: readonly WeeklyBest[], exercise: ExerciseKind): ExerciseAxis {
  const values = weeks.map(valueOf);
  const min = Math.min(...values);
  let max = Math.max(...values);
  if (exercise.equipment === 'bodyweight' && exercise.metric === 'weight' && min < 0) {
    max = Math.max(max, 0);
  }
  const label = (value: number) =>
    formatBest(
      exercise.metric === 'weight' ? { weightKg: value, reps: 0 } : { weightKg: null, reps: value },
      exercise,
      { withReps: false },
    );
  if (min === max) return { yRange: [min - 1, max + 1], top: label(max), bottom: null };
  return { yRange: [min, max], top: label(max), bottom: label(min) };
}

/** One point per week from the first to the last; a week without data is a gap (AC-18), a light
 *  one a hollow point (AC-17). */
export function exercisePoints(weeks: readonly WeeklyBest[]): ChartPoint[] {
  const byWeek = new Map(weeks.map((w) => [w.week, w]));
  const first = weeks[0]?.week ?? 0;
  const last = weeks.at(-1)?.week ?? -1;
  const points: ChartPoint[] = [];
  for (let x = first; x <= last; x++) {
    const w = byWeek.get(x);
    points.push(
      w ? { x, y: valueOf(w), tone: 'accent', hollow: w.light } : { x, y: null, tone: 'accent' },
    );
  }
  return points;
}

/** What the chart measures (design §2). */
export function exerciseChartTitle(weeks: readonly WeeklyBest[], exercise: ExerciseKind): string {
  if (exercise.metric === 'reps') return 'Repeticiones de la mejor serie por semana';
  if (exercise.metric === 'time') return 'Segundos de la mejor serie por semana';
  return weeks.some((w) => (w.weightKg ?? 0) < 0)
    ? 'Mejor serie por semana (arriba = menos asistencia)'
    : 'Peso de la mejor serie por semana';
}

/** "Última sesión: 2 de 10. Una de las últimas 12 llegó a 4 o más. Promedio: 1.5." (spec §6.3);
 *  latest first. null with fewer than two entries: the one-point box says it (AC-28). */
export function painSummary(entries: readonly Pick<PainEntry, 'level'>[]): string | null {
  const latest = entries[0];
  if (!latest || entries.length < 2) return null;
  const m = String(entries.length);
  const high = entries.filter((e) => e.level >= PAIN_BAND).length;
  const count =
    high === 0
      ? `Ninguna de las últimas ${m} llegó a 4 o más.`
      : high === 1
        ? `Una de las últimas ${m} llegó a 4 o más.`
        : `${String(high)} de las últimas ${m} llegaron a 4 o más.`;
  const average = entries.reduce((sum, e) => sum + e.level, 0) / entries.length;
  return `Última sesión: ${String(latest.level)} de 10. ${count} Promedio: ${average.toFixed(1)}.`;
}

/** Oldest to latest, amber from 4 (AC-25, AC-26); the entries come latest first. */
export function painPoints(entries: readonly Pick<PainEntry, 'level'>[]): ChartPoint[] {
  return [...entries]
    .reverse()
    .map((e, x) => ({ x, y: e.level, tone: e.level >= PAIN_BAND ? 'warn' : 'muted' }));
}

/** "Upper, sábado 12 de diciembre, dolor 2 de 10" (AC-30). */
export function painRowLabel(name: string, date: LocalDate, level: number): string {
  return `${name}, ${formatLongDate(date)}, dolor ${String(level)} de 10`;
}
