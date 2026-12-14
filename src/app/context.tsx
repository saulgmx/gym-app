import { createContext, use } from 'react';
import type { DataApi } from '@/modules/data';
import type { HealthApi } from '@/modules/health';
import type { PlanApi } from '@/modules/plan';
import type { ProgressionApi } from '@/modules/progression';
import type { TrainingApi } from '@/modules/training';
import type { Clock } from '@/shared/kernel';
import type { RestSound } from './rest-sound';
import type { ScreenWake } from './wake-lock';

// Dependency injection for pages (spec 001 plan §5, §6.11): the value never changes, so this is
// not state and does not compete with Zustand (ADR-0006).
export interface AppServices {
  plan: PlanApi;
  training: TrainingApi;
  health: HealthApi; // spec 005: the Cierre and "Hoy"
  progression: ProgressionApi; // spec 010: the suggestion banner and "Hoy subes"
  data: DataApi; // spec 007: the backup in Ajustes
  clock: Clock;
  restSound: RestSound; // spec 009: the rest tone in the session
  screenWake: ScreenWake | null; // spec 009: screen on during a rest; null without the API
  ready: Promise<void>;
}

export const AppContext = createContext<AppServices | null>(null);

export function useApp(): AppServices {
  const app = use(AppContext);
  if (!app) throw new Error('AppContext is missing: render pages inside <AppContext value={...}>');
  return app;
}
