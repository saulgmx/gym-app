// Public API of the `progression` module (docs/modules/progression.md). The only file other modules may import.

import type { Dexie } from 'dexie';
import type { DataPort } from '@/shared/kernel';
import {
  createProgression as createProgressionService,
  type ProgressionApi as ProgressionServiceApi,
  type ProgressionDeps as ProgressionServiceDeps,
} from './application/service';
import type { ProgressionBackup } from './domain/types';
import { createProgressionDataPort } from './infrastructure/data-port';
import { createSettingsRepository } from './infrastructure/settings-repository';

// The service plus the backup port (RN-PRG-24, spec 011), which lives in infrastructure.
export interface ProgressionApi extends ProgressionServiceApi {
  dataPort: DataPort<ProgressionBackup>;
}

/** Contract §4: the reads of the other modules, plus the database for progressionSettings. */
export interface ProgressionDeps extends ProgressionServiceDeps {
  db: Dexie;
}

export function createProgression(deps: ProgressionDeps): ProgressionApi {
  const service = createProgressionService({
    ...deps,
    settings: createSettingsRepository(deps.db),
  });
  return { ...service, dataPort: createProgressionDataPort(deps.db) };
}

// RN-PRG-22: the 7 days of a manual deload, for the date of "Hoy"'s dialog (contract decision 14).
export { manualWindow } from './domain/deload';
// RN-PRG-21: the comparison of the best set, for "Mejor marca" in "Progreso" (spec 012 T19).
export { beats } from './domain/best-set';
// RN-PRG-28: for the ends of − and + in Ajustes (spec 014).
export { STEP_OPTIONS } from './domain/types';
export { progressionStores } from './infrastructure/schema';
export { useDeloadStatus, useProgress, useSteps, useSuggestion, useSuggestions } from './ui/hooks';
export { SuggestionBanner, type SuggestionBannerProps } from './ui/SuggestionBanner';

// Weekly progress types (contract §3 and §4), spec 012 T4 and T9.
export type { ExerciseProgress, Progress, SuggestionRequest } from './application/service';
export type { BestSet } from './domain/best-set';
export type { ProgressSession, WeeklyBest } from './domain/weekly-best';

// Domain types (contract §3), spec 010 T7.
export type {
  DeloadActiveReason,
  DeloadRecommendedReason,
  DeloadStatus,
  ProgressionBackup,
  ProgressionError,
  ProgressionErrorCode,
  ProgressionSettings,
  ProgressionSteps,
  StepKg,
  StepName,
  Suggestion,
  SuggestionKind,
} from './domain/types';
