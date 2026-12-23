import { Link } from 'react-router';
import { Note } from '@/shared/ui';
import styles from './BackupNotice.module.css';

// Backup reminder on "Hoy" (spec 014 §6, RF-42): a neutral note with the way to Ajustes. It has no
// close button: it goes away when a backup is made. Leaf: TodayPage picks the text and the place.
export function BackupNotice({ message }: { message: string }) {
  return (
    <Note tone="neutral" role="note">
      <p>{message}</p>
      <Link to="/ajustes" className={styles.link}>
        Ir a Ajustes
      </Link>
    </Note>
  );
}
