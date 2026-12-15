import type { JSX } from 'react';
import { PROGRESS_TEXTS } from './texts';
import styles from './WeekList.module.css';

// "Por semana" (spec 012 §6.2): the best set of each week of an exercise.
// A leaf: the panels own the data; it gets the rows already formatted and is not interactive.

export interface WeekRow {
  week: number;
  /** "Semana 6". */
  title: string;
  /** "Vie 12 feb": the session of the best set. */
  date: string;
  /** Light or deload week: "· ligera" after the date. */
  light: boolean;
  /** "52.5 kg × 7". */
  value: string;
}

export interface WeekListProps {
  /** Latest first; the first row is the last week, marked in --accent. */
  rows: readonly WeekRow[];
}

export function WeekList({ rows }: WeekListProps): JSX.Element {
  return (
    <section className={styles.section}>
      <h2>{PROGRESS_TEXTS.byWeek}</h2>
      <ul className={styles.list}>
        {rows.map((row, i) => (
          <li key={row.week} className={styles.row} data-latest={i === 0 ? '' : undefined}>
            <span className={styles.title}>{row.title}</span>{' '}
            <span className={styles.meta}>
              <span>{row.date}</span>
              {row.light && (
                <>
                  {' '}
                  <span>{PROGRESS_TEXTS.light}</span>
                </>
              )}
            </span>{' '}
            <span className={styles.value}>{row.value}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
