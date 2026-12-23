import type { JSX } from 'react';
import type { ProgressionSteps, StepName } from '@/modules/progression';

export interface StepsSheetProps {
  /** The saved steps: the sheet always shows them, never a value still being saved. */
  steps: ProgressionSteps;
  /** The error of the last save, or null. */
  problem: string | null;
  /** A tap on − or +. Not called at an end of STEP_OPTIONS. */
  onMove: (step: StepName, direction: 'up' | 'down') => void;
  /** "Listo", Escape or the backdrop. */
  onClose: () => void;
}

// Skeleton of T16; T17 writes the body.
export function StepsSheet(props: StepsSheetProps): JSX.Element {
  throw new Error(`StepsSheet (T17): ${String(props.problem)}`);
}
