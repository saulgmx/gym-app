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
            {/* The name is the visible text plus separators only heard, "Upper, Sáb 12 dic,
                dolor 2 de 10", so it contains what is seen (WCAG 2.5.3, spec §6.3). The spaces are
                text between elements: the name trims each element's edges. */}
            <Link to={`/historial/${row.workoutId}`} className={styles.row}>
              <span className={styles.name}>{row.name}</span>
              <span className="visually-hidden">,</span>{' '}
              <span className={styles.date}>{row.date}</span>
              <span className="visually-hidden">, dolor</span>{' '}
              <span
                className={styles.chip}
                data-level={row.level}
                data-warn={row.warn ? '' : undefined}
              >
                {row.level}
              </span>{' '}
              <span className="visually-hidden">de 10</span>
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
