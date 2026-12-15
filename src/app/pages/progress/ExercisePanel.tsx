import { useEffect, useMemo, useRef, useState } from 'react';
import type { ExerciseProgress, Progress } from '@/modules/progression';
import type { ID } from '@/shared/kernel';
import { formatShortDate } from '../../format-date';
import { ExercisePicker } from './ExercisePicker';
import {
  exerciseAxis,
  exerciseChartTitle,
  exercisePoints,
  formatBest,
  progressFigures,
} from './format';
import { ProgressChart } from './ProgressChart';
import { formatSinceLabel, formatWeekAxis, formatWeekTitle, PROGRESS_TEXTS } from './texts';
import { WeekList, type WeekRow } from './WeekList';
import pages from '../pages.module.css';
import styles from './ExercisePanel.module.css';

// The "Ejercicio" tab (spec 012 §6.2, plan §6.4): the selector and its sheet, the three figures,
// the chart, the summary and "Por semana". The shown exercise is the chosen one while it still has
// weeks, otherwise the default one (spec §7).

export function ExercisePanel({
  progress,
  chosen,
  onChoose,
}: {
  progress: Progress;
  chosen: ID | null;
  onChoose: (id: ID) => void;
}) {
  const [picking, setPicking] = useState(false);
  const selectorRef = useRef<HTMLButtonElement>(null);
  const wasPicking = useRef(false);
  // Dialog gives the focus back to what had it on opening, but WebKit does not focus a button on
  // click, so that is the body there: the selector takes it back itself (AC-9, AC-10). It runs
  // after the sheet's own cleanup, which unmounts first.
  useEffect(() => {
    if (wasPicking.current && !picking) selectorRef.current?.focus();
    wasPicking.current = picking;
  }, [picking]);
  const { exercises, defaultExerciseId } = progress;
  const current =
    exercises.find((e) => e.exercise.id === chosen) ??
    exercises.find((e) => e.exercise.id === defaultExerciseId) ??
    exercises[0];
  // Sessions closed, but none in the current program (spec §6.4).
  if (!current) return <p className={pages.empty}>{PROGRESS_TEXTS.noProgramSets}</p>;
  const { exercise } = current;
  return (
    <>
      <button
        type="button"
        ref={selectorRef}
        className={styles.selector}
        aria-haspopup="dialog"
        onClick={() => {
          setPicking(true);
        }}
      >
        <span className={styles.selectorLabel}>{PROGRESS_TEXTS.selector}</span>{' '}
        <span className={styles.selectorName}>{exercise.name}</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className={styles.chevron}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {picking && (
        <ExercisePicker
          exercises={exercises}
          selectedId={exercise.id}
          onPick={(id) => {
            onChoose(id);
            setPicking(false);
          }}
          onClose={() => {
            setPicking(false);
          }}
        />
      )}
      <ExerciseDetail current={current} />
    </>
  );
}

/** The figures are narrow (a third of 320 px): a no-break space keeps "5 kg" together, so
 *  "Lastre 5 kg" wraps before the number and not before the unit (T25). */
const keepUnit = (text: string) => text.replace(/ (kg|reps|s)\b/g, '\u00a0$1');

function ExerciseDetail({ current }: { current: ExerciseProgress }) {
  const { exercise, weeks } = current;
  // Chart compares `points` by identity (shared.md §4): a new array would rebuild uPlot.
  const points = useMemo(() => exercisePoints(weeks), [weeks]);
  const figures = progressFigures(weeks, exercise);
  const axis = exerciseAxis(weeks, exercise);
  const first = weeks[0];
  const last = weeks.at(-1);
  if (!first || !last) return null; // weeks is never empty (contract §4)
  const rows: WeekRow[] = [...weeks].reverse().map((w) => ({
    week: w.week,
    title: formatWeekTitle(w.week),
    date: formatShortDate(w.date),
    light: w.light,
    value: formatBest(w, exercise),
  }));
  return (
    <>
      <dl className={styles.figures}>
        <div className={styles.figure}>
          <dt>{PROGRESS_TEXTS.lastWeek}</dt>
          <dd>{keepUnit(figures.last)}</dd>
        </div>
        <div className={styles.figure}>
          <dt>{PROGRESS_TEXTS.bestMark}</dt>
          <dd>{keepUnit(figures.best)}</dd>
        </div>
        <div className={styles.figure}>
          <dt>{formatSinceLabel(figures.since.week)}</dt>
          <dd data-accent="">{keepUnit(figures.since.text)}</dd>
        </div>
      </dl>
      <ProgressChart
        title={exerciseChartTitle(weeks, exercise)}
        single={
          first === last
            ? [
                `${formatWeekTitle(first.week)} · ${formatBest(first, exercise)}`,
                PROGRESS_TEXTS.exerciseOnePoint,
              ]
            : null
        }
        points={points}
        line="accent"
        yRange={axis.yRange}
        top={axis.top}
        bottom={axis.bottom}
        first={formatWeekAxis(first.week)}
        last={formatWeekAxis(last.week)}
        {...(weeks.some((w) => w.light) && { legend: PROGRESS_TEXTS.hollowLegend })}
      />
      {figures.summary !== null && <p className={styles.summary}>{figures.summary}</p>}
      <WeekList rows={rows} />
    </>
  );
}
