import type { Dexie } from 'dexie';
import { createData } from '@/modules/data';
import { createHealth } from '@/modules/health';
import { applyDeload, createPlan, type PlanApi } from '@/modules/plan';
import { createProgression, type ProgressionApi } from '@/modules/progression';
import { createTraining, type SuggestionProvider } from '@/modules/training';
import { createUuidV7Generator, type Clock, type LocalDate } from '@/shared/kernel';
import { createRestSound } from './rest-sound';
import { browserScreenWake } from './wake-lock';

/** RN-DAT-07: plan's backup port, with the seed as what a fresh install holds, so data can wipe
 *  without knowing plan (spec 014 plan §6.3). An invalid seed throws: ensureSeeded saw it first. */
export function planPortWithSeed(planned: PlanApi, seed: unknown) {
  return {
    ...planned.dataPort,
    initialData() {
      const snapshot = planned.seedSnapshot(seed);
      if (!snapshot.ok) {
        throw new Error(`Plan seed rejected: ${snapshot.error.code}`, { cause: snapshot.error });
      }
      return snapshot.value;
    },
  };
}

// Composition root (architecture §5.3): instantiates modules and wires ports, DataPorts and
// subscriptions. `ready` settles when the plan seed is loaded (spec 001 plan §5).
export function compose({ db, clock, seed }: { db: Dexie; clock: Clock; seed: unknown }) {
  // `planned` is the plan module as is; `plan` below is the one with the manual deload applied.
  const planned = createPlan({ db, clock });

  // Rejects with the DomainError in `cause`, or with the storage error as is (ADR-0010).
  const ready = planned.ensureSeeded(seed).then((result) => {
    if (!result.ok) {
      throw new Error(`Plan seed rejected: ${result.error.code}`, { cause: result.error });
    }
  });
  // Marked handled: the error shows once, through use(ready) and ErrorFallback (T17), not also
  // as a notice from the global unhandledrejection handler.
  ready.catch(() => undefined);

  // One generator for every module, so IDs stay monotonic per device (ADR-0009).
  const ids = createUuidV7Generator();
  // health before training, which takes health.painGate (RN-TRN-06).
  const health = createHealth({ db, clock, ids });
  // training and progression need each other (spec 002 plan §6.2, spec 010 plan §6.2): training
  // gets a provider that delegates to progression, created right after it with training's API.
  let progression: ProgressionApi | null = null;

  // Spec 011 plan §6.4 (RN-PRG-23): the same PlanApi, but getTodayPlan applies plan.applyDeload
  // (RN-PLN-30) while a manual deload is current that day. training gets it as its PlanReader and
  // the pages as `plan`, so the session, "Hoy" and the day preview see the manual deload without
  // changing their code. Beware: it is no longer "just the plan". progression reads `planned`,
  // because it needs the deload week of the plan itself; getWeekPlan is not decorated (the strip
  // of days shows no sets). If the manual deload cannot be read, the day goes out unchanged and
  // the error is logged (spec AC-29): week 15 still comes from the plan.
  const isManualDeloadActive = async (date: LocalDate) => {
    try {
      return (await progression?.isManualDeloadActive(date)) ?? false;
    } catch (error) {
      console.error(error);
      return false;
    }
  };
  const plan: PlanApi = {
    ...planned,
    async getTodayPlan(date) {
      const [day, deload] = await Promise.all([
        planned.getTodayPlan(date),
        isManualDeloadActive(date),
      ]);
      return deload ? applyDeload(day) : day;
    },
  };
  const suggestions: SuggestionProvider = {
    getPrefill: (exerciseId, plannedSets) =>
      progression
        ? progression.suggestionProvider.getPrefill(exerciseId, plannedSets)
        : Promise.resolve(null),
  };
  const training = createTraining({
    db,
    clock,
    ids,
    plan,
    suggestions,
    painGate: health.painGate, // RN-TRN-06
  });
  progression = createProgression({ db, clock, training, plan: planned, health });

  // Spec 007: each module with data registers its backup port (architecture §7.4, RN-DAT-04).
  const data = createData({ db, clock });
  data.registerDataPort(planPortWithSeed(planned, seed));
  data.registerDataPort(training.dataPort);
  data.registerDataPort(health.dataPort);
  data.registerDataPort(progression.dataPort); // spec 011, RN-PRG-24

  return {
    ready,
    plan,
    training,
    progression,
    health,
    data,
    // Spec 009: the rest tone; its AudioContext waits for the first tap (plan §6.4).
    restSound: createRestSound(),
    screenWake: browserScreenWake, // plan §6.5; null without navigator.wakeLock
  };
}

export type App = ReturnType<typeof compose>;
