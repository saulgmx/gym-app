import { STEP_OPTIONS, type Equipment, type ProgressionSteps, type StepName } from './types';

// Weight grid (RN-PRG-10, 11, 27), dumbbell steps (RN-PRG-18) and assistance/load ladder (RN-PRG-14):
// plans of specs 010, 010b and 014, §7.
// Every computation runs in integer hundredths of a kilo (RN-TRN-04 keeps weights on multiples of
// 0.25) and percentages are integer fractions, so no rounding depends on floating point.

export const DEFAULT_STEPS: ProgressionSteps = {
  incrementsKg: { barbell: 2.5, dumbbell: 2, machine: 5, cable: 2.5, bodyweight: 2.5 },
  assistanceStepKg: 5,
};

// RN-PRG-18: up to 10 kg dumbbells go 1 by 1, always; from there, by incrementsKg.dumbbell (10, 12,
// 14, … kg with the default step).
const LIGHT_DUMBBELL_STEP_KG = 1;
const LIGHT_DUMBBELL_MAX_KG = 10;
const HEAVY_DUMBBELL_MIN_KG = 12;

/** RN-PRG-28: `steps` with one of them moved to its neighbour in STEP_OPTIONS. */
export function movedSteps(
  steps: ProgressionSteps,
  name: StepName,
  direction: 'up' | 'down',
): ProgressionSteps {
  const current = name === 'assistance' ? steps.assistanceStepKg : steps.incrementsKg[name];
  const next = STEP_OPTIONS[STEP_OPTIONS.indexOf(current) + (direction === 'up' ? 1 : -1)];
  if (next === undefined) return steps; // at an end: the same object, so nothing is written
  return name === 'assistance'
    ? { ...steps, assistanceStepKg: next }
    : { ...steps, incrementsKg: { ...steps.incrementsKg, [name]: next } };
}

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

/** RN-PRG-27: the lowest multiple of `step` above `w`; on the grid, `w + step`. */
function nextMultiple(w: number, step: number): number {
  return floorMultiple(w, 1, step) + step;
}

/** RN-PRG-27: the highest multiple of `step` below `w`; on the grid, `w - step`. */
function previousMultiple(w: number, step: number): number {
  return ceilMultiple(w, 1, step) - step;
}

/** RN-PRG-10: `max(siguiente(w), redondear(w × 1.025))`. */
export function gridUp(weightKg: number, stepKg: number): number {
  const w = toHundredths(weightKg);
  const step = toHundredths(stepKg);
  return toKg(Math.max(nextMultiple(w, step), roundMultiple(w * 1025, 1000, step)));
}

/**
 * RN-PRG-11: at least one step down (RN-PRG-27) and never below 0. Performance (5%) rounds to the nearest
 * multiple; pain (10%) rounds down, because with pain the doubt goes to less load (P-1).
 */
export function gridDown(weightKg: number, stepKg: number, cause: DecreaseCause): number {
  const w = toHundredths(weightKg);
  const step = toHundredths(stepKg);
  const percent =
    cause === 'pain' ? floorMultiple(w * 900, 1000, step) : roundMultiple(w * 950, 1000, step);
  return toKg(Math.max(0, Math.min(previousMultiple(w, step), percent)));
}

/** The next weight up for the equipment (RN-PRG-10, 18). Not for assistance or load (RN-PRG-14). */
export function weightUp(
  weightKg: number,
  equipment: Equipment,
  { incrementsKg }: ProgressionSteps,
): number {
  if (equipment === 'dumbbell' && weightKg < LIGHT_DUMBBELL_MAX_KG) {
    // The next one available, also from a weight that is not (9.5 → 10).
    return toKg(nextMultiple(toHundredths(weightKg), toHundredths(LIGHT_DUMBBELL_STEP_KG)));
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
  if (equipment === 'dumbbell' && weightKg < HEAVY_DUMBBELL_MIN_KG) {
    // Between 10 and 12 kg, to 10 at most: 11 kg does not exist with the default step.
    const down = gridDown(weightKg, LIGHT_DUMBBELL_STEP_KG, cause);
    return Math.min(LIGHT_DUMBBELL_MAX_KG, down);
  }
  return gridDown(weightKg, incrementsKg[equipment], cause);
}

/**
 * RN-PRG-14: the next rung above `w` (… −10, −5, 0, 2.5, 5 …): assistance steps below 0, load steps
 * from 0 up. Off the ladder (−7.5), the nearest rung above.
 */
export function ladderUp(weightKg: number, steps: ProgressionSteps): number {
  const w = toHundredths(weightKg);
  const step = toHundredths(w < 0 ? steps.assistanceStepKg : steps.incrementsKg.bodyweight);
  return toKg(nextMultiple(w, step));
}

/** RN-PRG-14: `count` rungs below `w`; off the ladder, the first one is the nearest below. */
export function ladderDown(weightKg: number, steps: ProgressionSteps, count: 1 | 2): number {
  let w = toHundredths(weightKg);
  for (let i = 0; i < count; i++) {
    const step = toHundredths(w > 0 ? steps.incrementsKg.bodyweight : steps.assistanceStepKg);
    w = previousMultiple(w, step);
  }
  return toKg(w);
}
