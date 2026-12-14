import type { HealthApi } from '@/modules/health';
import type { PlanApi } from '@/modules/plan';
import type { PrefillSuggestion, SuggestionProvider, TrainingApi } from '@/modules/training';
import type { Clock, ID, LocalDate, Result } from '@/shared/kernel';
import { DEFAULT_STEPS } from '../domain/steps';
import { suggest } from '../domain/suggest';
import type {
  DeloadStatus,
  ProgressionError,
  SessionInput,
  Suggestion,
  SuggestionKind,
} from '../domain/types';

// Use cases of `progression` (docs/modules/progression.md §4, plan of spec 010 §6.2). Suggestions
// are computed when read (spec 010 decision 12): nothing is stored. Errors are not caught here:
// training catches the prefill's (RN-TRN-16) and the hooks catch theirs (spec 010 §6.4).

export interface ProgressionDeps {
  clock: Clock;
  training: Pick<TrainingApi, 'getExerciseHistory'>;
  // The original plan, not the one compose decorates (spec 011 plan §6.4).
  plan: Pick<PlanApi, 'getExercises' | 'listExercises' | 'getPosition'>;
  health: Pick<HealthApi, 'getPainSummary' | 'getPainForWorkouts'>;
}

export interface ProgressionApi {
  /** null if the exercise is not in the catalog. */
  getSuggestion(exerciseId: ID): Promise<Suggestion | null>;
  /** Without the ids that are not in the catalog. */
  getSuggestions(exerciseIds: ID[]): Promise<Map<ID, Suggestion>>;
  /** Implements training's port (RN-PRG-16). */
  suggestionProvider: SuggestionProvider;
  /** RN-PRG-20, 21. */
  getDeloadStatus(today: LocalDate): Promise<DeloadStatus>;
  /** RN-PRG-22, for the plan compose decorates (RN-PRG-23). */
  isManualDeloadActive(date: LocalDate): Promise<boolean>;
  /** RN-PRG-22, case (o). */
  startManualDeload(today: LocalDate): Promise<Result<DeloadStatus, ProgressionError>>;
  /** RN-PRG-22, case (p). */
  endManualDeload(today: LocalDate): Promise<Result<DeloadStatus, ProgressionError>>;
}

/** `suggest` evaluates the first two valid sessions; skipped ones need room (plan §6.1). */
const HISTORY_LIMIT = 5;

const TONE: Record<SuggestionKind, PrefillSuggestion['tone']> = {
  increase: 'up',
  add_rep: 'up',
  hold: 'hold',
  decrease: 'down',
  first_time: 'neutral',
  deload: 'neutral',
  blocked: 'blocked',
};

// RN-PRG-16: the weight is targetWeightKg, which the domain leaves null in blocked and first_time
// (contract §6.1). `reps` stays undefined: training does not use it.
export function toPrefill(suggestion: Suggestion): PrefillSuggestion {
  return {
    weightKg: suggestion.targetWeightKg,
    message: suggestion.message,
    tone: TONE[suggestion.kind],
  };
}

type History = Awaited<ReturnType<ProgressionDeps['training']['getExerciseHistory']>>;

const toSessionInput = (session: History[number]): SessionInput => ({
  workoutId: session.workoutId,
  repRange: session.repRange,
  plannedSets: session.plannedSets,
  sets: session.sets.map(({ weightKg, reps, rir, isExtra }) => ({ weightKg, reps, rir, isExtra })),
});

export function createProgression(deps: ProgressionDeps): ProgressionApi {
  const { clock, training, plan, health } = deps;

  // Contract §4, "Lecturas en lote" and "Detalle de las lecturas".
  async function getSuggestions(exerciseIds: ID[]): Promise<Map<ID, Suggestion>> {
    const ids = [...new Set(exerciseIds)];
    if (ids.length === 0) return new Map();
    const [exercises, summary] = await Promise.all([
      plan.getExercises(ids),
      health.getPainSummary(),
    ]);
    const histories = await Promise.all(
      exercises.map((e) => training.getExerciseHistory(e.id, { limit: HISTORY_LIMIT })),
    );
    const lastIds = histories.flatMap((h) => (h[0] ? [h[0].workoutId] : []));
    const pains = await health.getPainForWorkouts(lastIds);

    const now = clock.now();
    const latest = summary.latest
      ? { level: summary.latest.level, redFlags: summary.latest.redFlags }
      : null;
    return new Map(
      exercises.map((exercise, i) => {
        const history = histories[i] ?? [];
        const last = history[0];
        const suggestion = suggest({
          exercise: {
            id: exercise.id,
            equipment: exercise.equipment,
            metric: exercise.metric,
            lumbarRisk: exercise.lumbarRisk,
          },
          history: history.map(toSessionInput),
          pain: {
            lastSessionLevel: last ? (pains.get(last.workoutId)?.level ?? null) : null,
            latest,
            threshold: summary.threshold,
          },
          steps: DEFAULT_STEPS,
          deload: false, // until spec 011 (spec 010 decision 1)
          now,
        });
        return [exercise.id, suggestion];
      }),
    );
  }

  async function getSuggestion(exerciseId: ID): Promise<Suggestion | null> {
    return (await getSuggestions([exerciseId])).get(exerciseId) ?? null;
  }

  return {
    getSuggestion,
    getSuggestions,
    suggestionProvider: {
      async getPrefill(exerciseId) {
        const suggestion = await getSuggestion(exerciseId);
        return suggestion ? toPrefill(suggestion) : null;
      },
    },
    getDeloadStatus: () => Promise.reject(new Error('Not implemented (spec 011 T11)')),
    isManualDeloadActive: () => Promise.reject(new Error('Not implemented (spec 011 T11)')),
    startManualDeload: () => Promise.reject(new Error('Not implemented (spec 011 T11)')),
    endManualDeload: () => Promise.reject(new Error('Not implemented (spec 011 T11)')),
  };
}
