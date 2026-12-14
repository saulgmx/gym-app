import type { HealthApi } from '@/modules/health';
import type { PlanApi } from '@/modules/plan';
import type { PrefillSuggestion, SuggestionProvider, TrainingApi } from '@/modules/training';
import type { Clock, ID } from '@/shared/kernel';
import type { Suggestion } from '../domain/types';

// Use cases of `progression` (docs/modules/progression.md §4, plan of spec 010 §6.2). Suggestions
// are computed when read (spec 010 decision 12): nothing is stored.

export interface ProgressionDeps {
  clock: Clock;
  training: Pick<TrainingApi, 'getExerciseHistory'>;
  plan: Pick<PlanApi, 'getExercises'>;
  health: Pick<HealthApi, 'getPainSummary' | 'getPainForWorkouts'>;
}

export interface ProgressionApi {
  /** null if the exercise is not in the catalog. */
  getSuggestion(exerciseId: ID): Promise<Suggestion | null>;
  /** Without the ids that are not in the catalog. */
  getSuggestions(exerciseIds: ID[]): Promise<Map<ID, Suggestion>>;
  /** Implements training's port (RN-PRG-16). */
  suggestionProvider: SuggestionProvider;
}

// RN-PRG-16: the prefill of one suggestion.
export function toPrefill(suggestion: Suggestion): PrefillSuggestion {
  throw new Error(`Not implemented (spec 010 T10): ${suggestion.kind}`);
}

export function createProgression(deps: ProgressionDeps): ProgressionApi {
  const notYet = () => Promise.reject(new Error(`Not implemented (spec 010 T10): ${typeof deps}`));
  return {
    getSuggestion: notYet,
    getSuggestions: notYet,
    suggestionProvider: { getPrefill: notYet },
  };
}
