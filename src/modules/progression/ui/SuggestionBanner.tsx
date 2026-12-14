import type { ReactElement } from 'react';
import type { Suggestion } from '../domain/types';

export interface SuggestionBannerProps {
  suggestion: Suggestion;
}

// The suggestion box in the session's exercise card (docs/modules/progression.md §4; spec 010
// §6.1, plan §6.3). Presentation only: the session picks the suggestion and places the box.
// Skeleton that fixes the interface (T14); the body comes in T15.
export const SuggestionBanner: (props: SuggestionBannerProps) => ReactElement = () => <div />;
