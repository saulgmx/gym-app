import type { BackupStatus } from '@/modules/data';
import { displayMinutes, type Exercise } from '@/modules/plan';
import type { DeloadStatus, Suggestion } from '@/modules/progression';
import { localDateOf, type LocalDate } from '@/shared/kernel';
import { formatDayLong, formatLongDate, formatWeekday } from '../../format-date';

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

const START_LABEL = 'Empezar descarga';
const END_LABEL = 'Terminar descarga';

const RECOMMENDED: Record<'stalled' | 'pain' | 'both', string> = {
  stalled:
    'Llevas 3 semanas sin progresar en los ejercicios principales. Una semana de descarga te ayuda a recuperarte.',
  pain: 'Tu espalda pasó tu umbral en las 2 últimas sesiones. Una semana de descarga baja la carga mientras mejora.',
  both: 'Llevas 3 semanas sin progresar y tu espalda pasó tu umbral en las 2 últimas sesiones. Una semana de descarga te ayuda a recuperarte.',
};

/** "lunes 8 al domingo 14 de febrero", or "viernes 29 de enero al jueves 4 de febrero" when the
 *  month changes (spec 011 §6.1). */
function formatLongRange(from: LocalDate, to: LocalDate): string {
  const first =
    from.slice(0, 7) === to.slice(0, 7)
      ? `${formatWeekday(from)} ${String(Number(from.slice(8)))}`
      : formatLongDate(from);
  return `${first} al ${formatLongDate(to)}`;
}

/**
 * The notice of spec 011 §6.1, or null when there is none: a manual deload (current or upcoming)
 * offers to end it, also in the plan's deload week; a recommendation offers to start one; the
 * plan's deload week alone shows only the "Descarga" chip (AC-4).
 */
export function formatDeloadNotice(status: DeloadStatus): DeloadNoticeText | null {
  const { manual } = status;
  if (manual) {
    const message =
      manual.state === 'current'
        ? `Descarga hasta el ${formatLongDate(manual.to)}: la mitad de las series, el mismo peso y RIR 4.`
        : `Descarga programada del ${formatLongRange(manual.from, manual.to)}.`;
    return { message, action: 'end', actionLabel: END_LABEL };
  }
  if (!status.recommended) return null;
  const stalled = status.recommendedReasons.includes('stalled_3_weeks');
  const pain = status.recommendedReasons.includes('pain_2_sessions');
  const message = RECOMMENDED[stalled && pain ? 'both' : stalled ? 'stalled' : 'pain'];
  return { message, action: 'start', actionLabel: START_LABEL };
}

/** The texts of a ConfirmDialog (spec 011 §6.3). */
export interface DeloadDialogText {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
}

/** Starting a manual deload; `until` is its last day (manualWindow(today).to, RN-PRG-22). */
export function formatStartDeloadDialog(until: LocalDate): DeloadDialogText {
  return {
    title: '¿Empezar una semana de descarga?',
    message: `Hasta el ${formatLongDate(until)}, cada sesión tendrá la mitad de las series, con el mismo peso y RIR 4. Puedes terminarla antes.`,
    confirmLabel: START_LABEL,
    cancelLabel: 'Cancelar',
  };
}

/** "Terminar descarga", not "Cancelar", so it does not clash with the dialog's own button. */
export const END_DELOAD_DIALOG: DeloadDialogText = {
  title: '¿Terminar la descarga?',
  message: 'Las sesiones vuelven a las series y al RIR del plan desde hoy.',
  confirmLabel: END_LABEL,
  cancelLabel: 'Seguir con la descarga',
};

/** The backup reminder (spec 014 §6, RN-DAT-06), or null when none is due. */
export function formatBackupNotice(
  { reminder, lastExportAt }: BackupStatus,
  today: LocalDate,
): string | null {
  if (reminder === null) return null;
  return lastExportAt === null
    ? 'Llevas más de 30 días entrenando y no has hecho un respaldo en este teléfono.'
    : `Tu último respaldo es del ${formatDayLong(localDateOf(lastExportAt), today)}. Descarga uno nuevo para no perder tus datos.`;
}
