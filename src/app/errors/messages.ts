import type { DataError, DataErrorCode, InvalidModuleDataDetails } from '@/modules/data';
import type { HealthErrorCode } from '@/modules/health';
import type { PlanErrorCode } from '@/modules/plan';
import type {
  InvalidSetValuesDetails,
  SetErrorContext,
  TrainingError,
  TrainingErrorCode,
} from '@/modules/training';

// User-facing error texts (ADR-0010). Only app maps error codes to Spanish messages.

/** Generic text for unexpected errors (spec 000 §6). */
export const GENERIC_ERROR_MESSAGE =
  'Algo salió mal. Tus datos guardados no se han perdido. Recarga la app para continuar.';

/** Union of every module's error codes. */
export type ErrorCode = PlanErrorCode | TrainingErrorCode | HealthErrorCode | DataErrorCode;

/** Adding a code to ErrorCode without its message here breaks tsc. */
export const errorMessages: Record<ErrorCode, string> = {
  // Phase 1: none of these is a user mistake, so all use the generic text (spec 001 plan §6.8).
  'plan/invalid-seed': GENERIC_ERROR_MESSAGE,
  'plan/high-risk-exercise': GENERIC_ERROR_MESSAGE,
  'plan/template-not-found': GENERIC_ERROR_MESSAGE,
  'plan/week-out-of-range': GENERIC_ERROR_MESSAGE,
  // Phase 2 (spec 002 plan §6.6).
  'training/workout-not-found': 'Esta sesión ya no está disponible.',
  'training/workout-already-active': 'Ya hay una sesión en curso.',
  'training/workout-closed': 'Esta sesión ya terminó y no se puede cambiar.',
  'training/set-not-found': 'Esta serie ya no existe.',
  'training/invalid-set-values': 'Revisa los valores de la serie.',
  'training/no-plan-today': 'Hoy no toca pesas.',
  'training/planned-date-out-of-week': 'Solo puedes hacer sesiones de esta semana.',
  'training/max-sets-reached': 'Ya tienes el máximo de series de este ejercicio.',
  'training/set-not-removable': 'No puedes quitar una serie hecha ni la única del ejercicio.',
  'training/invalid-exercise-choice': GENERIC_ERROR_MESSAGE, // a bug, not a user mistake
  'training/item-has-done-sets': 'Para cambiar de ejercicio, desmarca las series hechas.',
  // Spec 005 (plan §6.10). Only nothing-done and already-done can come from the interface; the
  // others guard the API. pain-required repeats the help of AC-10.
  'training/pain-required': 'Elige el nivel de dolor para poder guardar.',
  'training/nothing-done': 'No hay series hechas para guardar.',
  'training/notes-too-long': 'Las notas pueden tener hasta 2000 caracteres.',
  'training/already-done': 'Ya hiciste esta sesión.',
  // Spec 005b (plan §6.5): also the notice of "Otra sesión" and the text of the day preview.
  'training/day-already-trained': 'Ya entrenaste hoy. Podrás empezar otra sesión mañana.',
  // Spec 007 §6.3: data wraps it in data/invalid-module-data; this is the same text.
  'training/invalid-backup': 'El respaldo está dañado o incompleto. No se cambió nada.',
  // health (spec 005 plan §6.10): they guard the API; the selector and checkboxes cannot send them.
  'health/pain-out-of-range': 'El dolor va de 0 a 10.',
  'health/invalid-red-flag': 'Revisa las señales de alarma marcadas.',
  // Spec 007 §6.3 (RN-HLT-21): data wraps it; the same text as data/invalid-module-data.
  'health/invalid-backup': 'El respaldo está dañado o incompleto. No se cambió nada.',
  // Spec 014 §6: it guards the API; the sheet only offers 1, 2 and 3.
  'health/invalid-threshold': GENERIC_ERROR_MESSAGE,
  // Spec 007 §6.3: reviewing or restoring a backup.
  'data/file-too-large': 'El archivo es demasiado grande para ser un respaldo de Gym.',
  'data/not-gym-app-file': 'Este archivo no es un respaldo de Gym.',
  'data/unsupported-version':
    'Este respaldo es de una versión más nueva de la app. Actualízala e inténtalo de nuevo.',
  'data/invalid-module-data': 'El respaldo está dañado o incompleto. No se cambió nada.',
  'data/workout-in-progress':
    'Tienes una sesión en curso. Termínala o descártala antes de restaurar un respaldo.',
};

// The detail of invalid-set-values, by field and reason (RN-TRN-04). Decimal comma, as typed.
export function setValueMessage(
  { field, reason }: InvalidSetValuesDetails,
  { metric, assisted }: SetErrorContext,
): string {
  if (reason === 'not-a-number') return 'Escribe un número.';
  const seconds = metric === 'time';

  if (field === 'weightKg') {
    if (reason === 'missing') return 'Falta el peso.';
    if (reason === 'not-allowed') {
      return metric === 'weight'
        ? 'El peso no puede ser negativo.'
        : 'Este ejercicio no lleva peso.';
    }
    return assisted
      ? 'La asistencia va de 0 a 100 kg, en pasos de 0,25.'
      : 'El peso va de 0 a 500 kg, en pasos de 0,25.';
  }

  const [name, missing, range] =
    field === 'rir'
      ? ['El RIR va', 'Falta el RIR.', 'El RIR va de 0 a 10.']
      : seconds
        ? ['Los segundos van', 'Faltan los segundos.', 'Los segundos van de 0 a 600.']
        : ['Las repeticiones van', 'Faltan las repeticiones.', 'Las repeticiones van de 0 a 100.'];
  if (reason === 'missing') return missing;
  if (reason === 'step') return `${name} en números enteros.`;
  return range; // out-of-range; 'not-allowed' only applies to the weight
}

/** Text for a training error; invalid-set-values gets its field detail. */
export function describeTrainingError(error: TrainingError, context: SetErrorContext): string {
  return error.code === 'training/invalid-set-values'
    ? setValueMessage(error.details, context)
    : errorMessages[error.code];
}

/** P-1: a backup with an exercise the app forbids says why, not only that it is damaged. */
const HIGH_RISK_BACKUP_MESSAGE =
  'Este respaldo incluye un ejercicio que la app no permite por tu espalda. No se cambió nada.';

/** Text for a backup error (spec 007 §6.3, decision 17 (e)). */
export function describeImportError(error: DataError): string {
  const cause = (error.details as Partial<InvalidModuleDataDetails> | undefined)?.cause;
  return error.code === 'data/invalid-module-data' && cause === 'plan/high-risk-exercise'
    ? HIGH_RISK_BACKUP_MESSAGE
    : errorMessages[error.code];
}

/** Text for a wipe that did not happen (spec 014 §6, RN-DAT-07). */
export function describeWipeError(error: DataError): string {
  return error.code === 'data/workout-in-progress'
    ? 'Tienes una sesión en curso. Termínala o descártala antes de borrar los datos.'
    : GENERIC_ERROR_MESSAGE;
}
