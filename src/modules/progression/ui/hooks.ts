import type { ID } from '@/shared/kernel';
import type { ProgressionApi } from '../application/service';
import type { Suggestion } from '../domain/types';

// Reactive suggestion queries (docs/modules/progression.md §4, plan of spec 010 §6.2).

export function useSuggestion(
  progression: ProgressionApi,
  exerciseId: ID,
): Suggestion | null | undefined {
  throw new Error(`Not implemented (spec 010 T12): ${typeof progression} ${exerciseId}`);
}

export function useSuggestions(
  progression: ProgressionApi,
  exerciseIds: ID[],
): Map<ID, Suggestion> | undefined {
  throw new Error(`Not implemented (spec 010 T12): ${typeof progression} ${exerciseIds.join()}`);
}
