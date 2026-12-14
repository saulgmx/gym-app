// Public API of the `progression` module (docs/modules/progression.md). The only file other modules may import.

export {
  createProgression,
  type ProgressionApi,
  type ProgressionDeps,
} from './application/service';
export { useSuggestion, useSuggestions } from './ui/hooks';
export { SuggestionBanner, type SuggestionBannerProps } from './ui/SuggestionBanner';

// Domain types (contract §3), spec 010 T7.
export type {
  DeloadActiveReason,
  DeloadRecommendedReason,
  DeloadStatus,
  Suggestion,
  SuggestionKind,
} from './domain/types';
