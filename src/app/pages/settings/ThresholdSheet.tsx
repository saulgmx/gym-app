import type { JSX } from 'react';
import type { PainThreshold } from '@/modules/health';

export interface ThresholdSheetProps {
  /** The saved threshold: the sheet always shows it, never a value still being saved. */
  threshold: PainThreshold;
  /** The error of the last save, or null. */
  problem: string | null;
  onChoose: (threshold: PainThreshold) => void;
  /** "Listo", Escape or the backdrop. */
  onClose: () => void;
}

// Skeleton of T16; T17 writes the body.
export function ThresholdSheet(props: ThresholdSheetProps): JSX.Element {
  throw new Error(`ThresholdSheet (T17): ${String(props.problem)}`);
}
