// Public API of the `progression` module (docs/modules/progression.md). The only file other modules may import.

import type { Dexie } from 'dexie';
import type { DataPort } from '@/shared/kernel';
import {
  createProgression as createProgressionService,
  type ProgressionApi as ProgressionServiceApi,
  type ProgressionDeps,
} from './application/service';
import type { ProgressionBackup } from './domain/types';
import { createProgressionDataPort } from './infrastructure/data-port';

// The service plus the backup port (RN-PRG-24, spec 011), which lives in infrastructure.
export interface ProgressionApi extends ProgressionServiceApi {
  dataPort: DataPort<ProgressionBackup>;
}

export function createProgression(deps: ProgressionDeps & { db: Dexie }): ProgressionApi {
  return { ...createProgressionService(deps), dataPort: createProgressionDataPort(deps.db) };
}

export type { ProgressionDeps };
export { progressionStores } from './infrastructure/schema';
export { useSuggestion, useSuggestions } from './ui/hooks';
export { SuggestionBanner, type SuggestionBannerProps } from './ui/SuggestionBanner';

// Domain types (contract §3), spec 010 T7.
export type {
  DeloadActiveReason,
  DeloadRecommendedReason,
  DeloadStatus,
  ProgressionBackup,
  ProgressionError,
  ProgressionErrorCode,
  ProgressionSettings,
  Suggestion,
  SuggestionKind,
} from './domain/types';
