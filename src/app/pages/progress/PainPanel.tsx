import { useMemo } from 'react';
import { formatShortDate } from '../../format-date';
import { PAIN_BAND, painPoints, painRowLabel, painSummary } from './format';
import type { PainSession } from './hooks';
import { PainSessionList, type PainRow } from './PainSessionList';
import { ProgressChart } from './ProgressChart';
import { formatSessionCount, PROGRESS_TEXTS } from './texts';
import pages from '../pages.module.css';
import styles from './PainPanel.module.css';

// The "Dolor lumbar" tab (spec 012 §6.3, plan §6.4): the chart of the last 12 sessions with the
// band of 4 or more (RN-HLT-02), the summary and "Por sesión". Not filtered by program
// (decision 8). The messages are orientative, never a diagnosis (P-1).

const Y_RANGE = [0, 10] as const;
const BAND = { from: PAIN_BAND, to: 10, label: PROGRESS_TEXTS.painBand };

export function PainPanel({ sessions }: { sessions: readonly PainSession[] }) {
  // Chart compares `points` by identity (shared.md §4).
  const points = useMemo(() => painPoints(sessions.map((s) => s.entry)), [sessions]);
  const latest = sessions[0];
  const oldest = sessions.at(-1);
  // Closed sessions without any pain entry: only a rare backup (spec §6.3).
  if (!latest || !oldest) return <p className={pages.empty}>{PROGRESS_TEXTS.noPain}</p>;
  const summary = painSummary(sessions.map((s) => s.entry));
  const rows: PainRow[] = sessions.map(({ entry, name }) => ({
    workoutId: entry.workoutId,
    name,
    date: formatShortDate(entry.date),
    level: entry.level,
    warn: entry.level >= PAIN_BAND,
    label: painRowLabel(name, entry.date, entry.level),
  }));
  return (
    <>
      <ProgressChart
        title={PROGRESS_TEXTS.painChart}
        count={formatSessionCount(sessions.length)}
        single={sessions.length === 1 ? [PROGRESS_TEXTS.painOnePoint] : null}
        points={points}
        line="muted"
        yRange={Y_RANGE}
        band={BAND}
        top="10"
        bottom="0"
        first={formatShortDate(oldest.entry.date)}
        last={formatShortDate(latest.entry.date)}
      />
      {summary !== null && <p className={styles.summary}>{summary}</p>}
      <PainSessionList rows={rows} />
    </>
  );
}
