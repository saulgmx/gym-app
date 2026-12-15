import { useLiveQuery } from 'dexie-react-hooks';
import { useRecentPain, type HealthApi, type PainEntry } from '@/modules/health';
import type { TrainingApi } from '@/modules/training';
import { PROGRESS_TEXTS } from './texts';

// Hooks of "Progreso" that join two modules (spec 012 plan §6.2), so they live in app.

/** "Progreso" shows the last 12 sessions (spec 012 decision 3). */
export const PAIN_SESSIONS = 12;

/** A pain entry with the name of its session ("Sesión" if the workout no longer exists). */
export interface PainSession {
  entry: PainEntry;
  name: string;
}

/** The last 12 pain entries, latest first, each with the name of its session (AC-25, AC-30).
 *  undefined while loading; errors are thrown in the render (AC-36), as useRecentPain's. Each
 *  result joins the entries with the names read for them, so while new entries are being named
 *  the previous result stays on screen instead of a blank page. */
export function usePainSessions(
  health: HealthApi,
  training: Pick<TrainingApi, 'getWorkout'>,
): PainSession[] | undefined {
  const entries = useRecentPain(health, PAIN_SESSIONS);
  return useLiveQuery(async () => {
    if (!entries) return undefined;
    const workouts = await Promise.all(entries.map((e) => training.getWorkout(e.workoutId)));
    return entries.map((entry, i) => ({
      entry,
      name: workouts[i]?.name ?? PROGRESS_TEXTS.unknownSession,
    }));
  }, [training, entries]);
}
