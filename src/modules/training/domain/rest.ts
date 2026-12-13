import type { ID, Instant } from '@/shared/kernel';
import type { SetLog, WorkoutState } from './types';

// Rest between sets (RN-TRN-32 to 34, spec 009, plan §6.1, contract decision 40). Pure: now and
// the adjustment come in as parameters (P-5) and nothing is stored. The domain cannot import
// `plan` (architecture §5.2), so the rest range of an exercise comes in as a function; the
// application builds it with view.exercises, as with progressOf.

/** RN-TRN-34: the adjustments of one set; ignored when setId is not the reference set. */
export interface RestAdjustment {
  setId: ID;
  offsetSeconds: number;
  skipped: boolean;
}

export interface RestState {
  setId: ID; // reference set (RN-TRN-32)
  phase: 'resting' | 'ready'; // RN-TRN-33
  remainingSeconds: number; // whole seconds, rounded up; until minAt (resting) or maxAt (ready)
  range: [number, number]; // restSeconds without adjustments, for "Rango 2:00–3:00"
}

type Completed = SetLog & { completedAt: Instant };

export function restOf(
  state: WorkoutState,
  restSeconds: (exerciseId: ID) => [number, number],
  now: Instant,
  adjustment: RestAdjustment | null,
): RestState | null {
  // RN-TRN-32: only in progress, and only while some set (planned or extra, of any item) is left.
  if (state.workout.status !== 'in_progress') return null;
  if (!state.sets.some((set) => !set.done)) return null;

  const reference = referenceOf(state);
  if (!reference) return null;
  const range = restSeconds(reference.exerciseId);

  // RN-TRN-34: an adjustment counts only for the set it was made on.
  const own = adjustment?.setId === reference.id ? adjustment : null;
  if (own?.skipped) return null;
  const offset = own?.offsetSeconds ?? 0;

  // ADR-0009: instants as numbers. AC-28: a clock that went back counts from completedAt.
  const completedAt = Date.parse(reference.completedAt);
  const at = Math.max(Date.parse(now), completedAt);
  const minAt = completedAt + (range[0] + offset) * 1000;
  const maxAt = completedAt + (range[1] + offset) * 1000;
  if (at >= maxAt) return null;

  // RN-TRN-33: resting until minAt, then ready until maxAt; whole seconds rounded up.
  const resting = at < minAt;
  return {
    setId: reference.id,
    phase: resting ? 'resting' : 'ready',
    remainingSeconds: Math.ceil(((resting ? minAt : maxAt) - at) / 1000),
    range,
  };
}

// RN-TRN-32: the done set with the latest completedAt; on a tie, the item with the higher order,
// then the higher setNumber. Decision 40: a done set without completedAt never competes (a), and
// one without an item throws only when it competes for the reference (b).
function referenceOf({ workout, sets }: WorkoutState): Completed | undefined {
  const candidates = sets.filter(
    (set): set is Completed => set.done && set.completedAt !== undefined,
  );
  if (candidates.length === 0) return undefined;

  const latest = Math.max(...candidates.map((set) => Date.parse(set.completedAt)));
  const tied = candidates
    .filter((set) => Date.parse(set.completedAt) === latest)
    .map((set) => {
      const item = workout.items.find((i) => i.exerciseId === set.exerciseId);
      if (!item) {
        throw new Error(`Set ${set.id} has no item in workout ${workout.id} (RN-TRN-32)`);
      }
      return { set, order: item.order };
    });

  tied.sort((a, b) => b.order - a.order || b.set.setNumber - a.set.setNumber);
  return tied[0]?.set;
}

/** RN-TRN-35: what to play and announce after a new reading. */
export interface RestSignal {
  tones: 0 | 1 | 2;
  announce: 'ready' | 'ended' | null;
}

const NOTHING: RestSignal = { tones: 0, announce: null };

// RN-TRN-35 (plan §6.3): tones only when the phase changed with time (byTime) and the app stayed in
// the foreground; a change to ready by a control or on coming back is announced without a tone.
// Anything else, including another setId, prev = null and an end without byTime, is silent.
export function restSignal(
  prev: RestState | null,
  next: RestState | null,
  byTime: boolean,
): RestSignal {
  if (!prev) return NOTHING;
  if (!next) return byTime ? { tones: 2, announce: 'ended' } : NOTHING;
  if (next.setId !== prev.setId) return NOTHING;
  if (prev.phase === 'resting' && next.phase === 'ready') {
    return byTime ? { tones: 1, announce: 'ready' } : { tones: 0, announce: 'ready' };
  }
  return NOTHING;
}
