import { useId } from 'react';
import type { RestState } from '../domain/rest';
import { formatRestRange, formatRestTime } from './format';
import styles from './RestTimer.module.css';

export interface RestTimerProps {
  rest: RestState;
  /** −15 s or +15 s; the adjustment lives in app (RN-TRN-34). */
  onShift: (seconds: 15 | -15) => void;
  onSkip: () => void;
}

// The rest card in the session footer between two sets (docs/modules/training.md §4, RestTimer;
// spec 009 §6.1). Presentation only: it renders the phase, the time and the range plus the three
// controls; the tick, the tones, the status region and the focus belong to app.
export function RestTimer({ rest, onShift, onSkip }: RestTimerProps) {
  const titleId = useId();
  const ready = rest.phase === 'ready';
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      data-rest=""
      data-phase={rest.phase}
      className={styles.card}
    >
      <div className={styles.row1}>
        <div className={styles.row1Left}>
          <p id={titleId} className={styles.title}>
            {ready ? 'Ya puedes' : 'Descanso'}
          </p>
          <span className={styles.time}>{formatRestTime(rest.remainingSeconds)}</span>
        </div>
        <p className={styles.range}>Rango {formatRestRange(rest.range)}</p>
      </div>
      <div className={styles.controls}>
        <button
          type="button"
          className={styles.button}
          onClick={() => {
            onShift(-15);
          }}
        >
          {'−15 s'}
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={() => {
            onShift(15);
          }}
        >
          +15 s
        </button>
        <button type="button" className={styles.button} onClick={onSkip}>
          Saltar
        </button>
      </div>
    </div>
  );
}
