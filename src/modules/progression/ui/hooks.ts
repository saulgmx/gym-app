import { useLiveQuery } from 'dexie-react-hooks';
import type { ID, LocalDate } from '@/shared/kernel';
import type { Progress, ProgressionApi, SuggestionRequest } from '../application/service';
import type { DeloadStatus, ProgressionSteps, Suggestion } from '../domain/types';

// Reactive suggestion queries (docs/modules/progression.md §4, plan of spec 010 §6.2). They live in
// `ui` because useLiveQuery needs Dexie, and take the API as a parameter, as health's hooks do.
// useLiveQuery follows the tables that training's, plan's and health's APIs read, so a suggestion
// changes by itself when a session closes, pain is recorded or a backup is restored.
//
// Each result carries the key it belongs to, and another key reads as loading (undefined).
// Unlike RN-TRN-19 they never throw: a suggestion that fails must not block "Hoy" or the session
// (spec 010 §6.4), so the error is logged and the hook gives null or an empty Map.

// The sets are part of the key: when a deload starts or ends they change with the same exercises,
// and the suggestion has to be read again (contract §6.4 (s)).
const keyOf = ({ exerciseId, plannedSets }: SuggestionRequest) =>
  `${exerciseId}:${String(plannedSets)}`;

export function useSuggestion(
  progression: ProgressionApi,
  exerciseId: ID,
  plannedSets: number | null,
): Suggestion | null | undefined {
  const key = keyOf({ exerciseId, plannedSets });
  const keyed = useLiveQuery(async () => {
    try {
      return { key, value: await progression.getSuggestion(exerciseId, plannedSets) };
    } catch (error) {
      console.error(error);
      return { key, value: null };
    }
  }, [progression, key]);
  return keyed?.key === key ? keyed.value : undefined;
}

// The key is the requests joined, so a new array with the same content does not query again (as
// usePainForWorkouts). A UUIDv7 never contains '|' nor ':'. With [] it answers without querying.
export function useSuggestions(
  progression: ProgressionApi,
  requests: readonly SuggestionRequest[],
): Map<ID, Suggestion> | undefined {
  const key = requests.map(keyOf).join('|');
  const keyed = useLiveQuery(async () => {
    if (requests.length === 0) return { key, value: new Map<ID, Suggestion>() };
    try {
      return { key, value: await progression.getSuggestions(requests) };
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

// Spec 014 (contract §4): the steps of Ajustes. No key: there are no parameters to go stale. An
// error gives null, so Ajustes hides this part and keeps the backup (plan §6.6).
export function useSteps(progression: ProgressionApi): ProgressionSteps | null | undefined {
  return useLiveQuery(async () => {
    try {
      return await progression.getSteps();
    } catch (error) {
      console.error(error);
      return null;
    }
  }, [progression]);
}
