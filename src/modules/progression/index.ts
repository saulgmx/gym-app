// Public API of the `progression` module (docs/modules/progression.md). The only file other modules may import.
// Phase 0 skeleton: dependencies and operations arrive with their features.

export type ProgressionApi = Record<string, never>;

export function createProgression(): ProgressionApi {
  return {};
}

// Domain types (contract §3), spec 010 T7.
export type { Suggestion, SuggestionKind } from './domain/types';
