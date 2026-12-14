// Domain types of `progression` (docs/modules/progression.md §3, plan of spec 010 §6.1). The domain
// does not import `plan`, `training` or `health` (architecture §5.2): it declares the minimal shape
// it needs, and `application` builds it from their APIs.

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight';

/** Default steps until Ajustes makes them configurable (spec 014): contract §2. */
export interface ProgressionSteps {
  incrementsKg: Readonly<Record<Equipment, number>>;
  /** Assistance step below 0 in Dominadas and Fondos (RN-PRG-14). */
  assistanceStepKg: number;
}
