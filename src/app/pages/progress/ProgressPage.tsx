import { Suspense, use, useState } from 'react';
import { useTodayPlan } from '@/modules/plan';
import { useProgress } from '@/modules/progression';
import type { ID } from '@/shared/kernel';
import { useApp } from '../../context';
import { ExercisePanel } from './ExercisePanel';
import { usePainSessions } from './hooks';
import { PainPanel } from './PainPanel';
import { ProgressEmpty } from './ProgressEmpty';
import { ProgressTabs } from './ProgressTabs';
import { formatProgramWeek, PROGRESS_TEXTS } from './texts';
import styles from './ProgressPage.module.css';

// "Progreso" (spec 012 §6, plan §6.4). Loaded apart with React.lazy (plan §6.3), hence the default
// export. Nothing below the heading shows until the three reads answer, so the empty card never
// flashes while loading (spec §6.1); a rejected read goes to the route's ErrorFallback (AC-36).
export default function ProgressPage() {
  return (
    <>
      <title>Progreso · Gym</title>
      <h1>{PROGRESS_TEXTS.title}</h1>
      <Suspense fallback={null}>
        <ProgressContent />
      </Suspense>
    </>
  );
}

function ProgressContent() {
  const { plan, training, health, progression, clock, ready } = useApp();
  use(ready);
  const today = clock.today();
  const progress = useProgress(progression, today);
  const pain = usePainSessions(health, training);
  const todayPlan = useTodayPlan(plan, today);
  // Kept here, above the tabs, so switching tabs does not lose it (AC-4); not saved (decision 10).
  const [chosen, setChosen] = useState<ID | null>(null);
  if (!progress || !pain || !todayPlan) return null;
  const { position } = todayPlan;
  return (
    <>
      {position.status === 'active' && position.week !== null && (
        <p className={styles.subtitle}>{formatProgramWeek(position.week, position.totalWeeks)}</p>
      )}
      {progress.exercises.length === 0 && pain.length === 0 ? (
        <ProgressEmpty />
      ) : (
        <ProgressTabs
          exercise={<ExercisePanel progress={progress} chosen={chosen} onChoose={setChosen} />}
          pain={<PainPanel sessions={pain} />}
        />
      )}
    </>
  );
}
