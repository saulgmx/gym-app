import { useLiveQuery } from 'dexie-react-hooks';
import type { ID, LocalDate } from '@/shared/kernel';
import type { Progress, ProgressionApi } from '../application/service';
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

// Spec 011 (contract §4, plan §6.3): the deload state of "Hoy", keyed by the date. It follows
// progressionSettings and the tables that plan's, training's and health's APIs read, so it changes
// by itself when the deload is started or ended, a session closes, pain is recorded or a backup is
// restored. An error gives null and "Hoy" shows nothing of the deload (spec AC-29).
export function useDeloadStatus(
  progression: ProgressionApi,
  today: LocalDate,
): DeloadStatus | null | undefined {
  const keyed = useLiveQuery(async () => {
    try {
      return { key: today, value: await progression.getDeloadStatus(today) };
    } catch (error) {
      console.error(error);
      return { key: today, value: null };
    }
  }, [progression, today]);
  return keyed?.key === today ? keyed.value : undefined;
}

// Spec 012 (contract §4, plan §6.2): the "Ejercicio" tab of "Progreso", keyed by the date. It
// follows the tables that plan's and training's APIs read and progressionSettings, so it changes
// by itself when a session closes (AC-34), a manual deload starts or a backup is restored.
// Unlike the hooks above it throws its errors in the render, for the route's error boundary
// (AC-36): the screen has nothing to show without it, while a failed suggestion must not block
// training.
export function useProgress(progression: ProgressionApi, today: LocalDate): Progress | undefined {
  const keyed = useLiveQuery(
    async () => ({ key: today, value: await progression.getProgress(today) }),
    [progression, today],
  );
  return keyed?.key === today ? keyed.value : undefined;
}
