import {
  ok,
  type Clock,
  type ID,
  type IdGenerator,
  type LocalDate,
  type Result,
} from '@/shared/kernel';
import {
  assessPain,
  checkPainInput,
  latestFirst,
  noticeOf,
  overThresholdTwice,
  persistentAlert,
  recentPain,
} from '../domain/pain';
import { checkPainThreshold, DEFAULT_PAIN_THRESHOLD } from '../domain/threshold';
import type {
  HealthError,
  PainAssessment,
  PainEntry,
  PainNoticeInfo,
  PainThreshold,
  PersistentAlert,
  RedFlag,
} from '../domain/types';
import type { PainGate, PainRepository, SettingsStore } from './ports';

// Use cases of the health module (docs/modules/health.md §4, contract v1.6). A storage failure
// rejects the promise as is (RN-HLT-16, ADR-0010).

export interface PainSummary {
  latest: PainEntry | null;
  latestAssessment: PainAssessment | null;
  persistentAlert: PersistentAlert | null;
  /** RN-HLT-04 without the priority of RN-HLT-08: true even when persistentAlert is red_flag (spec 011). */
  overThresholdTwice: boolean;
  notice: PainNoticeInfo | null;
  threshold: number;
}

export interface HealthApi {
  recordPain(
    workoutId: ID,
    input: { level: number; redFlags: RedFlag[]; date: LocalDate },
  ): Promise<Result<PainAssessment, HealthError>>;
  assessPain(level: number, redFlags: RedFlag[]): PainAssessment;
  getPainSummary(): Promise<PainSummary>;
  hasPainEntry(workoutId: ID): Promise<boolean>;
  // RN-HLT-20 (spec 006): the entry of each id that has one; [] answers without reading.
  getPainForWorkouts(workoutIds: ID[]): Promise<Map<ID, PainEntry>>;
  // RN-HLT-22 (spec 012): the `limit` most recent entries, latest first (RN-HLT-14).
  getRecentPain(limit: number): Promise<PainEntry[]>;
  painGate: PainGate;
  // RN-HLT-23 (spec 014): 3 if none was saved.
  getPainThreshold(): Promise<PainThreshold>;
  setPainThreshold(value: number): Promise<Result<void, HealthError>>;
}

export function createHealthService(deps: {
  repository: PainRepository;
  settings: SettingsStore;
  clock: Clock;
  ids: IdGenerator;
}): HealthApi {
  const { repository, settings, clock, ids } = deps;

  const getPainThreshold = async () =>
    (await settings.get())?.painThreshold ?? DEFAULT_PAIN_THRESHOLD;

  const hasPainEntry = (workoutId: ID) => repository.existsForWorkout(workoutId);

  return {
    // RN-HLT-09: validate first, without touching storage; replace everything but the id.
    async recordPain(workoutId, input) {
      const checked = checkPainInput(input.level, input.redFlags);
      if (!checked.ok) return checked;
      const { level, redFlags } = checked.value;
      const recordedAt = clock.now();
      await repository.upsertForWorkout(workoutId, (existing) => ({
        id: existing?.id ?? ids.next(),
        workoutId,
        date: input.date,
        recordedAt,
        level,
        redFlags,
      }));
      return ok(assessPain(level, redFlags));
    },

    assessPain,

    // RN-HLT-17. If the threshold cannot be read it rejects: assuming 3 would loosen a stricter one.
    async getPainSummary() {
      const [entries, threshold] = await Promise.all([repository.listAll(), getPainThreshold()]);
      const ordered = latestFirst(entries);
      const latest = ordered[0] ?? null;
      return {
        latest,
        latestAssessment: latest ? assessPain(latest.level, latest.redFlags) : null,
        persistentAlert: persistentAlert(ordered, threshold),
        overThresholdTwice: overThresholdTwice(ordered, threshold),
        notice: noticeOf(ordered, threshold),
        threshold,
      };
    },

    // RN-HLT-20
    async getPainForWorkouts(workoutIds) {
      if (workoutIds.length === 0) return new Map();
      const found = await repository.findByWorkoutIds(workoutIds);
      return new Map(found.map((entry) => [entry.workoutId, entry]));
    },

    // RN-HLT-22: every entry, as getPainSummary, because an Instant does not sort as text
    // (ADR-0009); recentPain orders them as RN-HLT-14.
    getRecentPain: async (limit) => recentPain(await repository.listAll(), limit),

    // RN-HLT-18: painGate is the same function.
    hasPainEntry,
    painGate: { hasPainEntry },

    getPainThreshold,

    // RN-HLT-23: validate first, without touching storage.
    async setPainThreshold(value) {
      const checked = checkPainThreshold(value);
      if (!checked.ok) return checked;
      await settings.put({ id: 'singleton', painThreshold: checked.value });
      return ok(undefined);
    },
  };
}
