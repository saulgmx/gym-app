import type { Suggestion } from '../domain/types';
import styles from './SuggestionBanner.module.css';

export interface SuggestionBannerProps {
  suggestion: Suggestion;
}

// The suggestion box in the session's exercise card (spec 010 §6.1, plan §6.3): the headline
// and the detail in two paragraphs, the tone from `data-kind`. Presentation only.
export function SuggestionBanner({ suggestion }: SuggestionBannerProps) {
  return (
    <div data-kind={suggestion.kind} className={styles.banner}>
      <p className={styles.headline}>{suggestion.headline}</p>
      {suggestion.detail !== null && <p className={styles.detail}>{suggestion.detail}</p>}
    </div>
  );
}
