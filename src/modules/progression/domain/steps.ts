import type { Equipment, ProgressionSteps } from './types';

// Weight grid (RN-PRG-10, 11), dumbbell steps (RN-PRG-18) and assistance/load ladder (RN-PRG-14):
// plan of spec 010 §7 and of spec 010b §7.
// Every computation runs in integer hundredths of a kilo (RN-TRN-04 keeps weights on multiples of
// 0.25) and percentages are integer fractions, so no rounding depends on floating point.

export const DEFAULT_STEPS: ProgressionSteps = {
  incrementsKg: { barbell: 2.5, dumbbell: 2, machine: 5, cable: 2.5, bodyweight: 2.5 },
  assistanceStepKg: 5,
};

// RN-PRG-18: the dumbbells available are 1, 2, … 10, 12, 14, … kg. Constants until spec 014 makes the
// steps configurable; from 10 kg up, incrementsKg.dumbbell applies.
const LIGHT_DUMBBELL_STEP_KG = 1;
const LIGHT_DUMBBELL_MAX_KG = 10;
const HEAVY_DUMBBELL_MIN_KG = 12;

export type DecreaseCause = 'performance' | 'pain';

const toHundredths = (kg: number): number => Math.round(kg * 100);
const toKg = (hundredths: number): number => hundredths / 100;

/** Multiple of `step` at or below `num / den` (integers, `den` and `step` > 0). */
function floorMultiple(num: number, den: number, step: number): number {
  return Math.floor(num / (den * step)) * step;
}

/** Multiple of `step` at or above `num / den`. */
function ceilMultiple(num: number, den: number, step: number): number {
  return Math.ceil(num / (den * step)) * step;
}

/** Nearest multiple of `step` to `num / den`; a tie goes up (plan §7 (i)). */
function roundMultiple(num: number, den: number, step: number): number {
  const scaled = den * step;
  const below = Math.floor(num / scaled);
  const rest = num - below * scaled;
  return (2 * rest >= scaled ? below + 1 : below) * step;
}

/** RN-PRG-10: `max(arriba(w + paso), redondear(w × 1.025))`. */
export function gridUp(weightKg: number, stepKg: number): number {
  const w = toHundredths(weightKg);
  const step = toHundredths(stepKg);
  return toKg(Math.max(ceilMultiple(w + step, 1, step), roundMultiple(w * 1025, 1000, step)));
}

/**
 * RN-PRG-11: at least one step down and never below 0. Performance (5%) rounds to the nearest
 * multiple; pain (10%) rounds down, because with pain the doubt goes to less load (P-1).
 */
export function gridDown(weightKg: number, stepKg: number, cause: DecreaseCause): number {
  const w = toHundredths(weightKg);
  const step = toHundredths(stepKg);
  const percent =
    cause === 'pain' ? floorMultiple(w * 900, 1000, step) : roundMultiple(w * 950, 1000, step);
  return toKg(Math.max(0, Math.min(floorMultiple(w - step, 1, step), percent)));
}

/** The next weight up for the equipment (RN-PRG-10, 18). Not for assistance or load (RN-PRG-14). */
export function weightUp(
  weightKg: number,
  equipment: Equipment,
  { incrementsKg }: ProgressionSteps,
): number {
  if (equipment === 'dumbbell' && weightKg < LIGHT_DUMBBELL_MAX_KG) {
    // The next one available, also from a weight that is not (9.5 → 10).
    const step = toHundredths(LIGHT_DUMBBELL_STEP_KG);
    return toKg(floorMultiple(toHundredths(weightKg), 1, step) + step);
  }
  return gridUp(weightKg, incrementsKg[equipment]);
}

/** The next weight down for the equipment (RN-PRG-11, 18). Not for assistance or load (RN-PRG-14). */
export function weightDown(
  weightKg: number,
  equipment: Equipment,
  { incrementsKg }: ProgressionSteps,
  cause: DecreaseCause,
): number {
  const light = equipment === 'dumbbell' && weightKg < HEAVY_DUMBBELL_MIN_KG;
  return gridDown(weightKg, light ? LIGHT_DUMBBELL_STEP_KG : incrementsKg[equipment], cause);
}

/**
 * RN-PRG-14: the next rung above `w` (… −10, −5, 0, 2.5, 5 …): assistance steps below 0, load steps
 * from 0 up. Off the ladder (−7.5), the nearest rung above.
 */
export function ladderUp(weightKg: number, steps: ProgressionSteps): number {
  const w = toHundredths(weightKg);
  const step = toHundredths(w < 0 ? steps.assistanceStepKg : steps.incrementsKg.bodyweight);
  return toKg(floorMultiple(w, 1, step) + step);
}

/** RN-PRG-14: `count` rungs below `w`; off the ladder, the first one is the nearest below. */
export function ladderDown(weightKg: number, steps: ProgressionSteps, count: 1 | 2): number {
  let w = toHundredths(weightKg);
  for (let i = 0; i < count; i++) {
    const step = toHundredths(w > 0 ? steps.incrementsKg.bodyweight : steps.assistanceStepKg);
    w = ceilMultiple(w, 1, step) - step;
  }
  return toKg(w);
}
