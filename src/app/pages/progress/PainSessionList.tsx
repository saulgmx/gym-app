import type { JSX } from 'react';
import { Link } from 'react-router';
import type { ID } from '@/shared/kernel';
import { PROGRESS_TEXTS } from './texts';
import styles from './PainSessionList.module.css';

// "Por sesión" (spec 012 §6.3): the back pain of each closed session; each row opens it in
// "Historial". A leaf: the panels own the data; it gets the rows already formatted.

export interface PainRow {
  workoutId: ID;
  /** "Upper". */
  name: string;
  /** "Sáb 12 dic". */
  date: string;
  /** 0-10. */
  level: number;
  /** 4 or more: the amber chip (RN-HLT-02). */
  warn: boolean;
  /** "Upper, sábado 12 de diciembre, dolor 2 de 10": the link's accessible name (AC-30). */
  label: string;
}

export interface PainSessionListProps {
  /** Latest first. */
  rows: readonly PainRow[];
}

export function PainSessionList({ rows }: PainSessionListProps): JSX.Element {
  return (
    <section className={styles.section}>
      <h2>{PROGRESS_TEXTS.bySession}</h2>
      <ul className={styles.list}>
        {rows.map((row) => (
          <li key={row.workoutId}>
            <Link to={`/historial/${row.workoutId}`} aria-label={row.label} className={styles.row}>
              <span className={styles.name}>{row.name}</span>{' '}
              <span className={styles.date}>{row.date}</span>{' '}
              <span
                className={styles.chip}
                data-level={row.level}
                data-warn={row.warn ? '' : undefined}
              >
                {row.level}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/historial" className={styles.seeAll}>
        {PROGRESS_TEXTS.seeAll}
      </Link>
    </section>
  );
}
