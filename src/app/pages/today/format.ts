import { displayMinutes, type Exercise } from '@/modules/plan';
import type { DeloadStatus, Suggestion } from '@/modules/progression';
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

/** The value of a "Hoy subes" row (spec 010 §6.3, plan §6.4): the target weight ("62.5 kg"; on a
 *  bodyweight lift "Asist. 5 kg", "Sin asistencia" or "Lastre 2.5 kg") or the target reps or
 *  seconds of an add_rep ("9 reps", "45 s"). Null when the suggestion lacks the target its metric
 *  needs, which the domain never produces: the row is then left out. */
export function formatRiseValue(
  suggestion: Suggestion,
  exercise: Pick<Exercise, 'equipment' | 'metric'>,
): string | null {
  if (exercise.metric !== 'weight') {
    const target = suggestion.targetReps?.[0];
    if (target === undefined) return null;
    return exercise.metric === 'time' ? `${String(target)} s` : `${String(target)} reps`;
  }
  const kg = suggestion.targetWeightKg;
  if (kg === null) return null;
  if (exercise.equipment !== 'bodyweight') return `${String(kg)} kg`;
  if (kg < 0) return `Asist. ${String(-kg)} kg`;
  return kg === 0 ? 'Sin asistencia' : `Lastre ${String(kg)} kg`;
}

/** The deload notice of "Hoy" (spec 011 §6.1): its text and its button. */
export interface DeloadNoticeText {
  message: string;
  action: 'start' | 'end';
  actionLabel: string;
}

export function formatDeloadNotice(_status: DeloadStatus): DeloadNoticeText | null {
  throw new Error('not implemented');
}

/** The texts of a ConfirmDialog (spec 011 §6.3). */
export interface DeloadDialogText {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
}

export function formatStartDeloadDialog(_until: LocalDate): DeloadDialogText {
  throw new Error('not implemented');
}

export const END_DELOAD_DIALOG: DeloadDialogText = {
  title: '',
  message: '',
  confirmLabel: '',
  cancelLabel: '',
};
