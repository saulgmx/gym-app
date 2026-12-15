import type { JSX } from 'react';
import { Link } from 'react-router';
import { PROGRESS_TEXTS } from './texts';
import styles from './ProgressEmpty.module.css';

// The card shown by "Progreso" when there is no closed session yet (spec 012 §6.4, AC-1).
// A leaf: no props, nothing interactive besides the main button that goes to "Hoy".

export function ProgressEmpty(): JSX.Element {
  return (
    <div className={styles.card}>
      <h2>{PROGRESS_TEXTS.emptyTitle}</h2>
      <p>{PROGRESS_TEXTS.emptyText}</p>
      <Link to="/" className={styles.button}>
        {PROGRESS_TEXTS.goToday}
      </Link>
    </div>
  );
}
