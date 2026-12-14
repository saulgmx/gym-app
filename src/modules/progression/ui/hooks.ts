import { useLiveQuery } from 'dexie-react-hooks';
import type { ID, LocalDate } from '@/shared/kernel';
import type { ProgressionApi } from '../application/service';
import type { DeloadStatus, Suggestion } from '../domain/types';

// Reactive suggestion queries (docs/modules/progression.md §4, plan of spec 010 §6.2). They live in
// `ui` because useLiveQuery needs Dexie, and take the API as a parameter, as health's hooks do.
// useLiveQuery follows the tables that training's, plan's and health's APIs read, so a suggestion
// changes by itself when a session closes, pain is recorded or a backup is restored.
//
// Each result carries the key it belongs to, and another key reads as loading (undefined).
// Unlike RN-TRN-19 they never throw: a suggestion that fails must not block "Hoy" or the session
// (spec 010 §6.4), so the error is logged and the hook gives null or an empty Map.

export function useSuggestion(
  progression: ProgressionApi,
  exerciseId: ID,
): Suggestion | null | undefined {
  const keyed = useLiveQuery(async () => {
    try {
      return { key: exerciseId, value: await progression.getSuggestion(exerciseId) };
    } catch (error) {
      console.error(error);
      return { key: exerciseId, value: null };
    }
  }, [progression, exerciseId]);
  return keyed?.key === exerciseId ? keyed.value : undefined;
}

// The key is the ids joined, so a new array with the same ids does not query again (as
// usePainForWorkouts). A UUIDv7 never contains '|'. With [] it answers without querying.
export function useSuggestions(
  progression: ProgressionApi,
  exerciseIds: ID[],
): Map<ID, Suggestion> | undefined {
  const key = exerciseIds.join('|');
  const keyed = useLiveQuery(async () => {
    if (exerciseIds.length === 0) return { key, value: new Map<ID, Suggestion>() };
    try {
      return { key, value: await progression.getSuggestions(exerciseIds) };
    } catch (error) {
      console.error(error);
      return { key, value: new Map<ID, Suggestion>() };
    }
  }, [progression, key]);
  return keyed?.key === key ? keyed.value : undefined;
}

// Spec 011 (contract §4): the deload state of "Hoy". Skeleton until T13.
export function useDeloadStatus(
  progression: ProgressionApi,
  today: LocalDate,
): DeloadStatus | null | undefined {
  throw new Error(`Not implemented (spec 011 T13): ${typeof progression} ${today}`);
}
