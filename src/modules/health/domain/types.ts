import type { DomainError, ID, Instant, LocalDate } from '@/shared/kernel';

// Domain model of `health` (docs/modules/health.md §3). Pure TypeScript.

export const RED_FLAGS = ['radiating', 'numbness', 'weakness', 'bladder_bowel'] as const;
export type RedFlag = (typeof RED_FLAGS)[number];

/** The values of the threshold (RN-HLT-23): 3 or stricter (P-1). */
export const PAIN_THRESHOLDS = [1, 2, 3] as const;
export type PainThreshold = (typeof PAIN_THRESHOLDS)[number];

/** The only row of healthSettings (contract §2). An empty table is DEFAULT_PAIN_THRESHOLD. */
export interface HealthSettings {
  id: 'singleton';
  painThreshold: PainThreshold;
}

export type PainStatus = 'normal' | 'attention' | 'alert';

export interface PainAssessment {
  status: PainStatus;
  message: string;
  redFlagMessage?: string; // only with red flags; emergency text with bladder_bowel (RN-HLT-06)
  blocksProgression: boolean;
}

export interface PainEntry {
  id: ID;
  workoutId: ID;
  date: LocalDate;
  recordedAt: Instant;
  level: number; // integer 0-10 (RN-HLT-01)
  redFlags: RedFlag[];
}

/** A backup of the module's tables (RN-HLT-21, specs 007 and 014). */
export interface HealthBackup {
  painEntries: PainEntry[];
  /** The row of healthSettings, or null with an empty table. */
  settings: HealthSettings | null;
}

// What the alert rules read from an entry; lists of these go latest first (RN-HLT-14).
export type PainReading = Pick<PainEntry, 'level' | 'redFlags'>;

export interface PersistentAlert {
  reason: 'over_threshold_2x' | 'rising_3x' | 'red_flag';
}

export type NoticeCause =
  'bladder_bowel' | 'red_flag' | 'alert' | 'over_threshold_2x' | 'rising_3x' | 'attention';

export interface PainNoticeInfo {
  cause: NoticeCause;
  message: string;
}

export type HealthErrorCode =
  | 'health/pain-out-of-range'
  | 'health/invalid-red-flag'
  | 'health/invalid-backup' // RN-HLT-21 (spec 007)
  | 'health/invalid-threshold'; // RN-HLT-23 (spec 014)

/** details of health/invalid-backup (RN-HLT-21, contract v1.14 decision 16 (b)). */
export type InvalidBackupDetails =
  | { rule: 'schema'; issues: { path: string; code: string }[] }
  | { rule: 'unique-id'; id: ID }
  | { rule: 'one-per-workout'; workoutId: ID };
export type HealthError = DomainError<HealthErrorCode>;
