import { useId, useState } from 'react';
import { BackupSection } from './BackupSection';
import { SETTINGS_TEXTS } from './texts';
import { TrainingSection } from './TrainingSection';
import type { Activity, Turn, TurnOwner } from './turn';
import { WipeSection } from './WipeSection';
import styles from './settings.module.css';

// Ajustes (spec 007 §6.1, spec 014, design-ajustes §1): the backup, the training settings, wiping
// and the medical notice of P-1, always last.
export function SettingsPage() {
  const noticeId = useId();
  const [activity, setActivity] = useState<Activity | null>(null);
  const turnOf = (by: TurnOwner): Turn => ({
    busy: activity?.busy ?? false,
    last: activity?.by === by,
    setBusy: (busy) => {
      setActivity({ by, busy });
    },
  });
  return (
    <>
      <title>Ajustes · Gym</title>
      <h1>{SETTINGS_TEXTS.title}</h1>
      <BackupSection turn={turnOf('backup')} />
      <TrainingSection />
      <WipeSection turn={turnOf('wipe')} />
      <section className={styles.section} aria-labelledby={noticeId}>
        <h2 id={noticeId}>{SETTINGS_TEXTS.notice}</h2>
        <p className={styles.text}>{SETTINGS_TEXTS.noticeText}</p>
      </section>
    </>
  );
}
