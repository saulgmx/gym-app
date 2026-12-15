import type { HealthApi, PainEntry } from '@/modules/health';
import type { TrainingApi } from '@/modules/training';

// Hooks of "Progreso" that join two modules (spec 012 plan §6.2), so they live in app. Skeleton of
// T20.

/** "Progreso" shows the last 12 sessions (spec 012 decision 3). */
export const PAIN_SESSIONS = 12;

/** A pain entry with the name of its session ("Sesión" if the workout no longer exists). */
export interface PainSession {
  entry: PainEntry;
  name: string;
}

export const usePainSessions: (
  health: HealthApi,
  training: Pick<TrainingApi, 'getWorkout'>,
) => PainSession[] | undefined = () => {
  throw new Error('spec 012 T20');
};
