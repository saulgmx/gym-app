import styles from './TodayRises.module.css';

/** One row of "Hoy subes": the exercise and its formatted target (formatRiseValue). */
export interface Rise {
  name: string;
  value: string;
}

/**
 * "Hoy subes" in the "Tu sesión de hoy" card (spec 010 §6.3, plan §6.4): the exercises of
 * today's session whose suggestion goes up, in the order received. Presentation only:
 * TodayPage filters and formats the rows.
 */
export function TodayRises({ rises }: { rises: Rise[] }) {
  if (rises.length === 0) return null;
  return (
    <div className={styles.box}>
      <h3 className={styles.title}>
        <span aria-hidden="true" className={styles.arrow}>
          {'↑'}
        </span>
        Hoy subes
      </h3>
      <ul className={styles.list}>
        {rises.map((rise) => (
          <li key={rise.name} className={styles.row}>
            <span className={styles.name}>{rise.name}</span>
            <span className="visually-hidden">{', '}</span>
            <span className={styles.value}>{rise.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
