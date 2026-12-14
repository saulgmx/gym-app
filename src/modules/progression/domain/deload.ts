import type { LocalDate } from '@/shared/kernel';
import type { DeloadStatus, PrimarySession } from './types';

// Deload state (contract §3 and §6.2, plan of spec 011 §6.1): RN-PRG-20, 21 and 22. Pure: the
// application layer reads the plan position, the history of the `isPrimary` exercises, the pain
// summary and the manual deload, and passes them in.

/** RN-PRG-22: a manual deload lasts from `from` to `from` + 6, both included. */
export const manualWindow: (from: LocalDate) => { from: LocalDate; to: LocalDate } = () => {
  throw new Error('not implemented');
};

export interface StalledInput {
  today: LocalDate;
  /** Any order; the ones outside S1-S4 are ignored. */
  sessions: readonly PrimarySession[];
  /** Mondays of the ISO weeks that touch a deload week of the plan. */
  scheduledDeloadWeeks: readonly LocalDate[];
  manualDeloadFrom: LocalDate | null;
}

/** RN-PRG-21: the 3 last complete ISO weeks before today's are "without progress". */
export const isStalled: (input: StalledInput) => boolean = () => {
  throw new Error('not implemented');
};

export interface DeloadStatusInput {
  today: LocalDate;
  /** ProgramPosition.isDeloadWeek of today. */
  scheduled: boolean;
  manualDeloadFrom: LocalDate | null;
  stalled: boolean;
  /** PainSummary.overThresholdTwice (RN-HLT-17). */
  painOverThreshold2x: boolean;
}

/** RN-PRG-20 and 22. */
export const deloadStatus: (input: DeloadStatusInput) => DeloadStatus = () => {
  throw new Error('not implemented');
};
