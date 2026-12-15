import { addDays, startOfIsoWeek, type LocalDate } from '@/shared/kernel';
import { beats, bestOf, type BestSet } from './best-set';
import type {
  DeloadActiveReason,
  DeloadRecommendedReason,
  DeloadStatus,
  PrimarySession,
} from './types';

// Deload state (contract §3 and §6.2, plan of spec 011 §6.1): RN-PRG-20, 21 and 22. Pure: the
// application layer reads the plan position, the history of the `isPrimary` exercises, the pain
// summary and the manual deload, and passes them in. LocalDates compare as strings (YYYY-MM-DD).

const MANUAL_DAYS = 7;

/** RN-PRG-22: a manual deload lasts from `from` to `from` + 6, both included. */
export function manualWindow(from: LocalDate): { from: LocalDate; to: LocalDate } {
  return { from, to: addDays(from, MANUAL_DAYS - 1) };
}

/** The 7 days from `monday` share at least one day with the manual deload window (RN-PRG-21, 25). */
export function touchesWindow(
  window: { from: LocalDate; to: LocalDate },
  monday: LocalDate,
): boolean {
  return window.from <= addDays(monday, 6) && window.to >= monday;
}

export interface StalledInput {
  today: LocalDate;
  /** Any order; the ones outside S1-S4 are ignored. */
  sessions: readonly PrimarySession[];
  /** Mondays of the ISO weeks that touch a deload week of the plan. */
  scheduledDeloadWeeks: readonly LocalDate[];
  manualDeloadFrom: LocalDate | null;
}

/** RN-PRG-21: the 3 last complete ISO weeks before today's are "without progress". */
export function isStalled(input: StalledInput): boolean {
  // (a) S1 to S4: the 4 complete ISO weeks before today's, oldest first.
  const current = startOfIsoWeek(input.today);
  const week = (daysBefore: number) => ({
    monday: addDays(current, -daysBefore),
    best: new Map<string, BestSet>(),
  });
  const [s1, s2, s3, s4] = [week(28), week(21), week(14), week(7)] as const;
  const weeks = [s1, s2, s3, s4];

  // (c), (d) Best set per week and exercise; sessions without sets are ignored.
  for (const session of input.sessions) {
    const target = weeks.find((w) => w.monday === startOfIsoWeek(session.date));
    const candidate = bestOf(session.metric, session.sets);
    if (target === undefined || candidate === null) continue;
    const previous = target.best.get(session.exerciseId);
    if (previous === undefined || beats(candidate, previous)) {
      target.best.set(session.exerciseId, candidate);
    }
  }

  // (f) A week that touches a deload week of the plan or the last manual deload.
  const manual = input.manualDeloadFrom === null ? null : manualWindow(input.manualDeloadFrom);
  const isDeload = (monday: LocalDate) =>
    input.scheduledDeloadWeeks.includes(monday) ||
    (manual !== null && touchesWindow(manual, monday));

  // (g) Each pair (S1-S2, S2-S3, S3-S4) has to be "without progress".
  const pairs = [
    [s1, s2],
    [s2, s3],
    [s3, s4],
  ] as const;
  return pairs.every(([before, after]) => {
    if (isDeload(before.monday) || isDeload(after.monday)) return false;
    let compared = false;
    for (const [exerciseId, now] of after.best) {
      const previous = before.best.get(exerciseId);
      if (previous === undefined) continue;
      if (beats(now, previous)) return false;
      compared = true;
    }
    return compared;
  });
}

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
export function deloadStatus(input: DeloadStatusInput): DeloadStatus {
  const manual = manualState(input.today, input.manualDeloadFrom);

  const activeReasons: DeloadActiveReason[] = [];
  if (input.scheduled) activeReasons.push('scheduled');
  if (manual?.state === 'current') activeReasons.push('manual');
  const active = activeReasons.length > 0;

  // (j), (k) Only without an active or upcoming deload.
  const recommendedReasons: DeloadRecommendedReason[] = [];
  if (!active && manual === null) {
    if (input.stalled) recommendedReasons.push('stalled_3_weeks');
    if (input.painOverThreshold2x) recommendedReasons.push('pain_2_sessions');
  }

  return {
    active,
    activeReasons,
    recommended: recommendedReasons.length > 0,
    recommendedReasons,
    manual,
  };
}

/** (i) Current inside the window, upcoming before it, null after it. */
function manualState(today: LocalDate, from: LocalDate | null): DeloadStatus['manual'] {
  if (from === null) return null;
  const window = manualWindow(from);
  if (today > window.to) return null;
  return { ...window, state: today < window.from ? 'upcoming' : 'current' };
}
