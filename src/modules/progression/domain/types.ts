import type { DomainError, ID, Instant, LocalDate } from '@/shared/kernel';

// Domain types of `progression` (docs/modules/progression.md §3, plan of spec 010 §6.1). The domain
// does not import `plan`, `training` or `health` (architecture §5.2): it declares the minimal shape
// it needs, and `application` builds it from their APIs.

export type Equipment = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight';

/** The values a step can take, in this order (RN-PRG-28). */
export const STEP_OPTIONS = [1, 1.25, 2, 2.5, 5, 10] as const;
export type StepKg = (typeof STEP_OPTIONS)[number];

/** The six steps of Ajustes; `bodyweight` is the added load. */
export type StepName = Equipment | 'assistance';

/** Configurable steps (RN-PRG-28): contract §3. */
export interface ProgressionSteps {
  incrementsKg: Readonly<Record<Equipment, StepKg>>;
  /** Assistance step below 0 in Dominadas and Fondos (RN-PRG-14). */
  assistanceStepKg: StepKg;
}

export type LumbarRisk = 'low' | 'medium' | 'high';
export type ExerciseMetric = 'weight' | 'reps' | 'time';

export type SuggestionKind =
  | 'first_time' // no history
  | 'increase'
  | 'hold'
  | 'decrease'
  | 'add_rep' // reps or time metric: +1 rep or +5 s per set (RN-PRG-12)
  | 'deload'
  | 'blocked'; // high lumbar risk, red flag or pain in alert

export interface Suggestion {
  exerciseId: ID;
  kind: SuggestionKind;
  targetWeightKg: number | null;
  targetReps: [number, number] | null;
  targetRir: [number, number] | null;
  /** In Spanish, ready to show: the full text of RN-PRG-17. */
  message: string;
  /** The action, for the banner ("Sube a 62.5 kg."; "Primera vez" in first_time). */
  headline: string;
  /** The reason: the rest of `message`, or null. */
  detail: string | null;
  reason: { basedOnWorkoutId: ID | null; ruleId: string };
  computedAt: Instant;
}

export interface SessionSet {
  weightKg: number | null;
  reps: number | null;
  rir: number | null;
  isExtra: boolean;
}

export interface SessionInput {
  workoutId: ID;
  /** The range of that session (RN-PRG-15). */
  repRange: [number, number];
  plannedSets: number;
  /** Only the done sets, by setNumber. */
  sets: readonly SessionSet[];
}

export interface SuggestInput {
  exercise: { id: ID; equipment: Equipment; metric: ExerciseMetric; lumbarRisk: LumbarRisk };
  /** Most recent first; application asks for up to 5. */
  history: readonly SessionInput[];
  pain: {
    /** Pain of history[0], the last session with the exercise; null = no entry. */
    lastSessionLevel: number | null;
    /** PainSummary.latest, from any session (RN-PRG-01). */
    latest: { level: number; redFlags: readonly string[] } | null;
    threshold: number;
  };
  steps: ProgressionSteps;
  /** Active deload (RN-PRG-02, 20): the API computes it since spec 011. */
  deload: boolean;
  /** Sets planned for today (RN-PRG-08); null = a read without a session. */
  plannedSetsToday: number | null;
  now: Instant;
}

// Deload (contract §3, plan of spec 011 §6.1).

export type DeloadActiveReason = 'scheduled' | 'manual';
export type DeloadRecommendedReason = 'stalled_3_weeks' | 'pain_2_sessions';

export interface DeloadStatus {
  active: boolean;
  /** In this order: scheduled, manual. */
  activeReasons: DeloadActiveReason[];
  /** Never true with `active` nor with an upcoming manual deload. */
  recommended: boolean;
  /** In this order: stalled_3_weeks, pain_2_sessions; empty when not recommended. */
  recommendedReasons: DeloadRecommendedReason[];
  /** null: no manual deload, or expired. */
  manual: { from: LocalDate; to: LocalDate; state: 'current' | 'upcoming' } | null;
}

/** A session of an `isPrimary` exercise (RN-PRG-21). */
export interface PrimarySession {
  exerciseId: ID;
  metric: ExerciseMetric;
  /** Workout.date (RN-TRN-09). */
  date: LocalDate;
  /** The done sets, extras included. */
  sets: readonly { weightKg: number | null; reps: number | null }[];
}

// Stored data and backup (contract §2 and §4, RN-PRG-22 and 24).

/** The only row of progressionSettings. Each operation changes its own field and keeps the other. */
export interface ProgressionSettings {
  id: 'singleton';
  /** RN-PRG-22; without the field there is no manual deload. */
  manualDeloadFrom?: LocalDate;
  /** RN-PRG-28; without the field, DEFAULT_STEPS. */
  steps?: ProgressionSteps;
}

/** The backup of progression (RN-PRG-24): the row as stored, or null with an empty table. */
export interface ProgressionBackup {
  settings: ProgressionSettings | null;
}

export type ProgressionErrorCode =
  | 'progression/deload-already-active' // RN-PRG-22
  | 'progression/no-manual-deload' // RN-PRG-22
  | 'progression/invalid-backup'; // RN-PRG-24

export type ProgressionError = DomainError<ProgressionErrorCode>;
