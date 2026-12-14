import type { Dexie } from 'dexie';
import { createData } from '@/modules/data';
import { createHealth } from '@/modules/health';
import { createPlan } from '@/modules/plan';
import { createProgression, type ProgressionApi } from '@/modules/progression';
import { createTraining, type SuggestionProvider } from '@/modules/training';
import { createUuidV7Generator, type Clock } from '@/shared/kernel';
import { createRestSound } from './rest-sound';
import { browserScreenWake } from './wake-lock';

// Composition root (architecture §5.3): instantiates modules and wires ports, DataPorts and
// subscriptions. `ready` settles when the plan seed is loaded (spec 001 plan §5).
export function compose({ db, clock, seed }: { db: Dexie; clock: Clock; seed: unknown }) {
  const plan = createPlan({ db, clock });

  // Rejects with the DomainError in `cause`, or with the storage error as is (ADR-0010).
  const ready = plan.ensureSeeded(seed).then((result) => {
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
  const suggestions: SuggestionProvider = {
    getPrefill: (exerciseId) =>
      progression ? progression.suggestionProvider.getPrefill(exerciseId) : Promise.resolve(null),
  };
  const training = createTraining({
    db,
    clock,
    ids,
    plan,
    suggestions,
    painGate: health.painGate, // RN-TRN-06
  });
  progression = createProgression({ db, clock, training, plan, health });

  // Spec 007: each module with data registers its backup port (architecture §7.4, RN-DAT-04).
  const data = createData({ db, clock });
  data.registerDataPort(plan.dataPort);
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
