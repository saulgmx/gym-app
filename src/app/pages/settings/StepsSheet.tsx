import { useId, type JSX } from 'react';
import { STEP_OPTIONS, type ProgressionSteps, type StepName } from '@/modules/progression';
import { Dialog } from '@/shared/ui';
import { SETTINGS_TEXTS, STEP_ROWS } from './texts';
import styles from './StepsSheet.module.css';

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

// The "Incrementos de peso" bottom sheet of Ajustes (spec 014 §6, design-ajustes §2). A leaf:
// it shows the saved steps and reports taps; TrainingSection saves and owns the hooks.
export function StepsSheet({ steps, problem, onMove, onClose }: StepsSheetProps): JSX.Element {
  const titleId = useId();

  return (
    <Dialog open placement="bottom" dismissOnBackdrop labelledBy={titleId} onClose={onClose}>
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {SETTINGS_TEXTS.steps}
        </h2>
        <button type="button" className={styles.done} onClick={onClose}>
          {SETTINGS_TEXTS.done}
        </button>
      </div>
      <p className={styles.text}>{SETTINGS_TEXTS.stepsText}</p>
      {STEP_ROWS.map(({ step, name, hint }) => {
        const value = step === 'assistance' ? steps.assistanceStepKg : steps.incrementsKg[step];
        const atMin = value === STEP_OPTIONS[0];
        const atMax = value === STEP_OPTIONS.at(-1);
        return (
          <div key={step} role="group" aria-label={name} className={styles.row}>
            <span className={styles.label}>
              <span className={styles.name}>{name}</span>
              {hint !== undefined && <span className={styles.hint}>{hint}</span>}
            </span>
            <span className={styles.controls}>
              <button
                type="button"
                className={styles.step}
                aria-label={`Bajar el paso de ${name}`}
                aria-disabled={atMin}
                onClick={() => {
                  if (!atMin) onMove(step, 'down');
                }}
              >
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  className={styles.icon}
                >
                  <path d="M6 12h12" />
                </svg>
              </button>
              <span aria-live="polite" aria-atomic="true" className={styles.value}>
                {`${String(value)} kg`}
              </span>
              <button
                type="button"
                className={styles.step}
                aria-label={`Subir el paso de ${name}`}
                aria-disabled={atMax}
                onClick={() => {
                  if (!atMax) onMove(step, 'up');
                }}
              >
                <svg
                  aria-hidden="true"
                  focusable="false"
                  viewBox="0 0 24 24"
                  className={styles.icon}
                >
                  <path d="M6 12h12M12 6v12" />
                </svg>
              </button>
            </span>
          </div>
        );
      })}
      {problem !== null && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
    </Dialog>
  );
}
