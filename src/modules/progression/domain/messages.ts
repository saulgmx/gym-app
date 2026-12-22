// Suggestion texts (RN-PRG-17, spec 010 §6.2, contract §6.1 "Textos sin fila"). They are rules, not
// errors, so they do not go through the ADR-0010 message map. `headline` is the action (the first
// sentence) and `detail` the reason (the rest, or null), so the banner never splits on a period
// that may belong to a number ("62.5").

export interface SuggestionText {
  message: string;
  headline: string;
  detail: string | null;
}

export type RepUnit = 'reps' | 'time';

/** Why a weight goes down: RN-PRG-05 (performance, with the range minimum) or RN-PRG-04 (pain). */
export type DecreaseReason =
  { cause: 'performance'; minReps: number } | { cause: 'pain'; level: number };

/**
 * One case per row of spec §6.2. `zones`: a `bodyweight` exercise measured by weight, whose load
 * is named by its zone (assistance, none, load; RN-PRG-14).
 */
export type TextInput =
  | { type: 'first_time' }
  | { type: 'blocked_risk' }
  | { type: 'blocked_alarm' }
  | { type: 'deload'; weightKg: number | null; zones: boolean }
  | { type: 'increase'; fromKg: number; toKg: number; sets: number; reps: number; zones: boolean }
  | { type: 'hold'; weightKg: number; sets: number; maxReps: number; zones: boolean }
  | { type: 'hold_missing_rir'; weightKg: number; zones: boolean }
  | { type: 'hold_more_sets'; weightKg: number; fromSets: number; toSets: number; zones: boolean }
  | { type: 'decrease'; fromKg: number; toKg: number; reason: DecreaseReason; zones: boolean }
  | { type: 'hold_floor'; weightKg: number; reason: DecreaseReason; zones: boolean }
  | { type: 'add_rep'; unit: RepUnit; target: number; last: number; sets: number }
  | { type: 'hold_top'; unit: RepUnit; target: number }
  | { type: 'hold_min'; unit: RepUnit; min: number }
  | { type: 'decrease_min'; unit: RepUnit; min: number; level: number };

const FIRST_TIME_MESSAGE = 'Primera vez: elige un peso que te deje 3-4 repeticiones en reserva.';
const FIRST_TIME_DETAIL = 'Elige un peso que te deje 3-4 repeticiones en reserva.';
const DELOAD_TAIL = 'haz la mitad de las series con RIR 4.';
const MISSING_RIR = 'Anota el RIR para saber si puedes subir.';

/** Weight with the app format, no trailing zeros: 62.5 kg, 60 kg. */
const kg = (weightKg: number): string => `${String(Math.round(weightKg * 100) / 100)} kg`;

/** Reps or seconds: "9 reps" / "45 s" in actions, "8" / "40 s" in counts. */
const UNIT_LABEL: Readonly<Record<RepUnit, string>> = { reps: 'reps', time: 's' };
const COUNT_SUFFIX: Readonly<Record<RepUnit, string>> = { reps: '', time: ' s' };
const amount = (unit: RepUnit, n: number): string => `${String(n)} ${UNIT_LABEL[unit]}`;
const count = (unit: RepUnit, n: number): string => `${String(n)}${COUNT_SUFFIX[unit]}`;

/** The load of a past session after a verb: "con 60 kg", "con 10 kg de asistencia", "sin asistencia". */
function withLoad(weightKg: number, zones: boolean): string {
  if (!zones) return `con ${kg(weightKg)}`;
  if (weightKg < 0) return `con ${kg(-weightKg)} de asistencia`;
  if (weightKg === 0) return 'sin asistencia';
  return `con ${kg(weightKg)} de lastre`;
}

/** Keeping a load: "Mantén 60 kg", "Mantén 10 kg de asistencia", "Sigue sin asistencia". */
function keep(weightKg: number, zones: boolean, verb: 'Mantén' | 'mantén'): string {
  const sigue = verb === 'Mantén' ? 'Sigue' : 'sigue';
  if (!zones) return `${verb} ${kg(weightKg)}`;
  if (weightKg < 0) return `${verb} ${kg(-weightKg)} de asistencia`;
  if (weightKg === 0) return `${sigue} sin asistencia`;
  return `${verb} ${kg(weightKg)} de lastre`;
}

function increaseAction(fromKg: number, toKg: number, zones: boolean): string {
  if (!zones) return `Sube a ${kg(toKg)}.`;
  if (toKg < 0) return `Baja la asistencia a ${kg(-toKg)}.`;
  if (toKg === 0) return 'Hazlo sin asistencia.';
  return fromKg > 0 ? `Sube el lastre a ${kg(toKg)}.` : `Añade ${kg(toKg)} de lastre.`;
}

function decreaseAction(fromKg: number, toKg: number, zones: boolean): string {
  if (!zones) return `Baja a ${kg(toKg)}.`;
  if (toKg > 0) return `Baja el lastre a ${kg(toKg)}.`;
  if (toKg === 0) return 'Quita el lastre.';
  return fromKg < 0 ? `Sube la asistencia a ${kg(-toKg)}.` : `Usa ${kg(-toKg)} de asistencia.`;
}

const painDetail = (level: number): string =>
  `La última vez que hiciste este ejercicio la molestia lumbar fue de ${String(level)}/10.`;

function decreaseDetail(reason: DecreaseReason, fromKg: number, zones: boolean): string {
  switch (reason.cause) {
    case 'pain':
      return painDetail(reason.level);
    case 'performance':
      return `Las 2 últimas veces no llegaste a ${String(reason.minReps)} reps ${withLoad(fromKg, zones)}.`;
  }
}

function parts(input: TextInput): [headline: string, detail: string | null] {
  switch (input.type) {
    case 'first_time':
      return ['Primera vez', FIRST_TIME_DETAIL];
    case 'blocked_alarm':
      return [
        'No subas carga.',
        'Consulta a tu traumatólogo o fisioterapeuta antes de seguir con este ejercicio.',
      ];
    case 'blocked_risk':
      return [
        'Este ejercicio no está permitido por tu espalda.',
        'La app no sugiere carga para él.',
      ];
    case 'deload':
      return [
        input.weightKg === null
          ? `Semana de descarga: ${DELOAD_TAIL}`
          : `Semana de descarga: ${keep(input.weightKg, input.zones, 'mantén')}, ${DELOAD_TAIL}`,
        null,
      ];
    case 'increase':
      return [
        increaseAction(input.fromKg, input.toKg, input.zones),
        `La última vez hiciste ${String(input.sets)} × ${String(input.reps)} ${withLoad(input.fromKg, input.zones)}, el tope del rango.`,
      ];
    case 'hold':
      return [
        `${keep(input.weightKg, input.zones, 'Mantén')} hasta llegar a ${String(input.sets)} × ${String(input.maxReps)}.`,
        null,
      ];
    case 'hold_missing_rir':
      return [`${keep(input.weightKg, input.zones, 'Mantén')}.`, MISSING_RIR];
    case 'hold_more_sets':
      return [
        `${keep(input.weightKg, input.zones, 'Mantén')}.`,
        `Hoy pasas de ${String(input.fromSets)} a ${String(input.toSets)} series: primero más series, después más peso.`,
      ];
    case 'decrease':
      return [
        decreaseAction(input.fromKg, input.toKg, input.zones),
        decreaseDetail(input.reason, input.fromKg, input.zones),
      ];
    case 'hold_floor':
      return [
        `${keep(input.weightKg, input.zones, 'Mantén')}.`,
        decreaseDetail(input.reason, input.weightKg, input.zones),
      ];
    case 'add_rep':
      return [
        `${input.unit === 'time' ? 'Aguanta' : 'Haz'} ${amount(input.unit, input.target)} por serie.`,
        `La última vez hiciste ${String(input.sets)} × ${count(input.unit, input.last)}.`,
      ];
    case 'hold_top':
      return [
        `Mantén ${amount(input.unit, input.target)} por serie: ya estás en el tope del rango.`,
        null,
      ];
    case 'hold_min':
      return [
        `Mantén ${amount(input.unit, input.min)} por serie.`,
        `Las 2 últimas veces no llegaste a ${count(input.unit, input.min)}.`,
      ];
    case 'decrease_min':
      return [`Baja a ${amount(input.unit, input.min)} por serie.`, painDetail(input.level)];
  }
}

/** RN-PRG-17: `message` = `headline` + `detail`, except first_time, which keeps the contract text. */
export function suggestionText(input: TextInput): SuggestionText {
  const [headline, detail] = parts(input);
  const message =
    input.type === 'first_time'
      ? FIRST_TIME_MESSAGE
      : detail === null
        ? headline
        : `${headline} ${detail}`;
  return { message, headline, detail };
}
