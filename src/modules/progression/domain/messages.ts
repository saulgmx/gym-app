// Suggestion texts (RN-PRG-17, spec 010 §6.2, contract §6.1). Skeleton: spec 010 T4.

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
  | { type: 'decrease'; fromKg: number; toKg: number; reason: DecreaseReason; zones: boolean }
  | { type: 'hold_floor'; weightKg: number; reason: DecreaseReason; zones: boolean }
  | { type: 'add_rep'; unit: RepUnit; target: number; last: number; sets: number }
  | { type: 'hold_top'; unit: RepUnit; target: number }
  | { type: 'hold_min'; unit: RepUnit; min: number }
  | { type: 'decrease_min'; unit: RepUnit; min: number; level: number };

export function suggestionText(input: TextInput): SuggestionText {
  throw new Error(`not implemented: ${input.type}`);
}
