import type { ReactElement } from 'react';
import type { RestState } from '../domain/rest';

export interface RestTimerProps {
  rest: RestState;
  /** −15 s or +15 s; the adjustment lives in app (RN-TRN-34). */
  onShift: (seconds: 15 | -15) => void;
  onSkip: () => void;
}

// The rest card in the session footer (docs/modules/training.md §4, RestTimer; spec 009 §6.1,
// plan §6.6). Presentation only: the tick, the adjustments, the tones, the status region and the
// focus belong to app. Skeleton that fixes the interface (T9); the body comes in T10.
export const RestTimer: (props: RestTimerProps) => ReactElement = () => <div />;
