import { Fragment, Suspense, use, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { usePainThreshold } from '@/modules/health';
import { useSteps } from '@/modules/progression';
import { useApp } from '../../context';
import { GENERIC_ERROR_MESSAGE } from '../../errors/messages';
import { formatStepsSummary, formatThreshold } from './format';
import { StepsSheet } from './StepsSheet';
import { SETTINGS_TEXTS } from './texts';
import { ThresholdSheet } from './ThresholdSheet';
import styles from './TrainingSection.module.css';

// "Entrenamiento" (spec 014 §6, design-ajustes §1): one row per setting, each with its sheet. It
// waits for both values, so no row moves under the finger. A value that cannot be read hides its
// row; without both there is no section, and the backup is still there (plan §6.6).
export function TrainingSection() {
  return (
    <Suspense fallback={null}>
      <TrainingRows />
    </Suspense>
  );
}

type Sheet = 'steps' | 'threshold';

function TrainingRows() {
  const { progression, health, ready } = useApp();
  use(ready);
  const steps = useSteps(progression);
  const threshold = usePainThreshold(health);
  const titleId = useId();
  const [open, setOpen] = useState<Sheet | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const stepsRow = useRef<HTMLButtonElement>(null);
  const thresholdRow = useRef<HTMLButtonElement>(null);
  // The row of the sheet that just closed. The effect runs after Dialog gives the focus back,
  // which does nothing when a tap did not focus the row (WebKit), as in BackupSection.
  const [closed, setClosed] = useState<{ sheet: Sheet } | null>(null);

  useEffect(() => {
    if (closed) (closed.sheet === 'steps' ? stepsRow : thresholdRow).current?.focus();
  }, [closed]);

  if (steps === undefined || threshold === undefined) return null;
  if (steps === null && threshold === null) return null;

  // Every tap is saved at once (P-2). The sheets show the saved value, so after an error the
  // control is already back on it (spec §6).
  async function save(write: () => Promise<boolean>) {
    setProblem(null);
    const saved = await write().catch(() => false);
    if (!saved) setProblem(GENERIC_ERROR_MESSAGE);
  }

  const show = (sheet: Sheet) => () => {
    setProblem(null);
    setOpen(sheet);
  };
  const close = (sheet: Sheet) => () => {
    setOpen(null);
    setClosed({ sheet });
  };

  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <h2 id={titleId}>{SETTINGS_TEXTS.training}</h2>
      <div className={styles.card}>
        {steps && (
          <Row
            ref={stepsRow}
            name={SETTINGS_TEXTS.steps}
            lines={formatStepsSummary(steps)}
            onOpen={show('steps')}
          />
        )}
        {threshold && (
          <Row
            ref={thresholdRow}
            name={SETTINGS_TEXTS.threshold}
            lines={[formatThreshold(threshold)]}
            onOpen={show('threshold')}
          />
        )}
      </div>
      {steps && open === 'steps' && (
        <StepsSheet
          steps={steps}
          problem={problem}
          onMove={(step, direction) =>
            void save(() => progression.moveStep(step, direction).then(() => true))
          }
          onClose={close('steps')}
        />
      )}
      {threshold && open === 'threshold' && (
        <ThresholdSheet
          threshold={threshold}
          problem={problem}
          onChoose={(value) =>
            void save(() => health.setPainThreshold(value).then((result) => result.ok))
          }
          onClose={close('threshold')}
        />
      )}
    </section>
  );
}

function Row({
  ref,
  name,
  lines,
  onOpen,
}: {
  ref: RefObject<HTMLButtonElement | null>;
  name: string;
  lines: string[];
  onOpen: () => void;
}) {
  return (
    <button ref={ref} type="button" aria-haspopup="dialog" className={styles.row} onClick={onOpen}>
      <span className={styles.label}>
        <span className={styles.name}>{name}</span>
        {lines.map((line) => (
          // The space goes between the elements, for the accessible name (guía §8).
          <Fragment key={line}>
            {' '}
            <span className={styles.value}>{line}</span>
          </Fragment>
        ))}
      </span>
      <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" className={styles.chevron}>
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
  );
}
