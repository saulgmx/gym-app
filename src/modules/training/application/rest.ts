import type { ID, Instant } from '@/shared/kernel';
import { restOf, type RestAdjustment, type RestState } from '../domain/rest';
import type { WorkoutView } from './ports';

// Rest of the workout in progress (RN-TRN-32 to 34, spec 009 plan §6.1). The domain gets the rest
// range as a function; it reads the chosen exercise of the item (RN-TRN-13) from the view, and
// only when there is a reference set (decision 40 (c)).

export function restTimer(
  view: WorkoutView,
  now: Instant,
  adjustment: RestAdjustment | null,
): RestState | null {
  const rangeOf = (exerciseId: ID): [number, number] => {
    const exercise = view.exercises[exerciseId];
    if (!exercise) {
      throw new Error(`Exercise ${exerciseId} missing from the workout view (RN-TRN-32)`);
    }
    return exercise.restSeconds;
  };
  return restOf(view, rangeOf, now, adjustment);
}
