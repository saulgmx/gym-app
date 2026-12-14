import { displayMinutes, type Exercise } from '@/modules/plan';
import type { Suggestion } from '@/modules/progression';
import type { LocalDate } from '@/shared/kernel';
import { formatWeekday } from '../../format-date';

// Texts of "Hoy" (spec 003 plan §6.7). Durations come in seconds and are rounded here with
// plan's displayMinutes (RN-PLN-27), so a page cannot show an unrounded value. Every count
// agrees with its number ("1 ejercicio", "0 de 1 sesión").

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** "7 ejercicios · ~50 min" (AC-1). */
export function formatSessionSummary(exercises: number, seconds: number): string {
  const noun = plural(exercises, 'ejercicio', 'ejercicios');
  return `${String(exercises)} ${noun} · ~${String(displayMinutes(seconds))} min`;
}

/** "1 de 7 ejercicios hechos" (AC-16, RN-TRN-21). */
export function formatItemsDone(done: number, total: number): string {
  return `${String(done)} de ${String(total)} ${plural(total, 'ejercicio hecho', 'ejercicios hechos')}`;
}

/** "Faltan ~25 min" (AC-16, RN-TRN-20). */
export function formatRemaining(seconds: number): string {
  return `Faltan ~${String(displayMinutes(seconds))} min`;
}

/** "Vas en: Press de banca con barra · serie 2" (AC-16). */
export function formatCurrent(exerciseName: string, setNumber: number): string {
  return `Vas en: ${exerciseName} · serie ${String(setNumber)}`;
}

/** "0 de 3 sesiones" (AC-10). */
export function formatWeekSessions(done: number, total: number): string {
  return `${String(done)} de ${String(total)} ${plural(total, 'sesión', 'sesiones')}`;
}

/** "52 min · 10 series", the card of a day already done (spec 005 AC-34). */
export function formatDoneSummary(minutes: number, sets: number): string {
  return `${String(minutes)} min · ${String(sets)} ${plural(sets, 'serie', 'series')}`;
}

/** "Ya entrenaste hoy (Full body A del viernes).": a workout day still pending when another
 *  session was already closed today (spec 005b §6.1, RN-TRN-27). plannedFor is in the same week
 *  (RN-TRN-14), so the weekday alone is enough. */
export function formatTrainedToday(name: string, plannedFor: LocalDate): string {
  return `Ya entrenaste hoy (${name} del ${formatWeekday(plannedFor)}).`;
}

/** The value of a "Hoy subes" row (spec 010 §6.3, plan §6.4). Skeleton (T17, red). */
export function formatRiseValue(
  _suggestion: Suggestion,
  _exercise: Pick<Exercise, 'equipment' | 'metric'>,
): string | null {
  return '';
}
