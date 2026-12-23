import { useId, type JSX } from 'react';
import type { PainThreshold } from '@/modules/health';
import { Dialog } from '@/shared/ui';
import { formatThresholdText } from './format';
import { SETTINGS_TEXTS } from './texts';
import styles from './ThresholdSheet.module.css';

export interface ThresholdSheetProps {
  /** The saved threshold: the sheet always shows it, never a value still being saved. */
  threshold: PainThreshold;
  /** The error of the last save, or null. */
  problem: string | null;
  onChoose: (threshold: PainThreshold) => void;
  /** "Listo", Escape or the backdrop. */
  onClose: () => void;
}

const LEVELS: readonly PainThreshold[] = [1, 2, 3];

// The "Umbral de dolor lumbar" bottom sheet of Ajustes (spec 014 §6, design-ajustes §3). A leaf:
// it shows the saved threshold and reports the choice; TrainingSection saves and owns the hooks.
// The text and the 1 to 3 range are a safety rule (P-1): 3 or stricter, never looser.
export function ThresholdSheet({
  threshold,
  problem,
  onChoose,
  onClose,
}: ThresholdSheetProps): JSX.Element {
  const titleId = useId();
  const groupName = useId();

  return (
    <Dialog open placement="bottom" dismissOnBackdrop labelledBy={titleId} onClose={onClose}>
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {SETTINGS_TEXTS.threshold}
        </h2>
        <button type="button" className={styles.done} onClick={onClose}>
          {SETTINGS_TEXTS.done}
        </button>
      </div>
      <p className={styles.text}>{formatThresholdText(threshold)}</p>
      <div role="radiogroup" aria-labelledby={titleId} className={styles.levels}>
        {LEVELS.map((level) => (
          <label key={level} className={styles.level}>
            <input
              type="radio"
              name={groupName}
              value={level}
              checked={level === threshold}
              onChange={() => {
                onChoose(level);
              }}
              className={styles.input}
            />
            <span className={styles.number}>{level}</span>
          </label>
        ))}
      </div>
      <p className={styles.note}>{SETTINGS_TEXTS.thresholdMax}</p>
      <p className={styles.note}>{SETTINGS_TEXTS.thresholdBands}</p>
      {problem !== null && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
    </Dialog>
  );
}
