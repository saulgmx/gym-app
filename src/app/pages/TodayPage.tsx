import { Suspense, use, useEffect, useRef, useState, type RefObject } from 'react';
import { useBackupStatus } from '@/modules/data';
import { useTodayPlan, useWeekPlan } from '@/modules/plan';
import { PainNotice, usePainSummary } from '@/modules/health';
import {
  manualWindow,
  useDeloadStatus,
  useSuggestions,
  type DeloadStatus,
  type Suggestion,
} from '@/modules/progression';
import { useActiveWorkoutView, useCompletedWorkouts, useWorkoutView } from '@/modules/training';
import type { PlannedItem } from '@/modules/plan';
import { addDays, startOfIsoWeek, type ID } from '@/shared/kernel';
import { ConfirmDialog } from '@/shared/ui';
import { useApp } from '../context';
import { useToday } from '../hooks/useToday';
import { ActiveSessionCard } from './today/ActiveSessionCard';
import { BackupNotice } from './today/BackupNotice';
import { DayCard } from './today/DayCard';
import { DeloadNotice } from './today/DeloadNotice';
import { DeloadStartButton } from './today/DeloadStartButton';
import { ExerciseDetails } from './today/ExerciseDetails';
import {
  END_DELOAD_DIALOG,
  formatBackupNotice,
  formatDeloadNotice,
  formatRiseValue,
  formatStartDeloadDialog,
} from './today/format';
import { OtherDays } from './today/OtherDays';
import { TodayHeader } from './today/TodayHeader';
import type { Rise } from './today/TodayRises';
import { WeekSection } from './today/WeekSection';
import noticeStyles from './today/TodayNotices.module.css';

// "Hoy" (spec 003 §6, plan §6.6). The container: it runs the queries and picks the state; the
// parts live in ./today. Nothing shows until every query answers, so "Empezar sesión" never
// flashes before "Continuar" (§6.7). A rejected `ready` is thrown by use() and shown by the
// route's ErrorFallback. The h1 stays for screen readers; the date is the first thing seen. It
// takes the focus when a deload dialog closes and neither deload button is left (spec 011 §6.3).
export function TodayPage() {
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <>
      <title>Hoy · Gym</title>
      <h1 ref={heading} tabIndex={-1} className="visually-hidden">
        Hoy
      </h1>
      <Suspense fallback={null}>
        <TodayContent heading={heading} />
      </Suspense>
    </>
  );
}

/** Spec 011 §6.2: the button at the end, only with no deload active, upcoming or recommended. */
const offersStart = (status: DeloadStatus) =>
  !status.active && !status.recommended && status.manual === null;

/** Whether the notice offers to end a manual deload (spec 011 §6.1). */
const offersEnd = (status: DeloadStatus | null) =>
  status !== null && formatDeloadNotice(status)?.action === 'end';

function TodayContent({ heading }: { heading: RefObject<HTMLHeadingElement | null> }) {
  const { plan, training, health, progression, data, clock, ready } = useApp();
  use(ready);
  const date = useToday(clock);
  const weekStart = startOfIsoWeek(date);
  const today = useTodayPlan(plan, date);
  const week = useWeekPlan(plan, weekStart);
  // The view, not only the workout: the discard dialog counts its sets (spec 003 plan §6.4).
  const active = useActiveWorkoutView(training);
  // Spec 005 (plan §6.7): days done this week, the pain summary and, if today is done, its view.
  const completed = useCompletedWorkouts(training, { from: weekStart, to: addDays(weekStart, 6) });
  const pain = usePainSummary(health);
  // Latest first (RN-TRN-26): with two for one day (broken data), the most recent (spec §7).
  const doneToday = completed?.find((w) => w.plannedFor === date);
  // Queried here, with an empty id when there is none, so the done card never shows half-loaded.
  const doneView = useWorkoutView(training, (doneToday?.id ?? '') as ID);
  // Spec 010 §6.3 ("Hoy subes"): only next to "Empezar sesión", so only for a workout day with no
  // session in progress, not done and with no other session closed today (plan §6.4). Hooks cannot
  // be called conditionally, so otherwise it asks for [] and gets an empty Map without querying.
  // The main exercise of each item, the one startWorkout puts there (spec 010 decision 7).
  const pendingWorkout =
    today?.kind === 'workout' &&
    active === null &&
    completed !== undefined &&
    !completed.some((w) => w.plannedFor === date || w.date === date);
  const riseRequests = pendingWorkout
    ? today.plannedItems.map(({ exercise, plannedSets }) => ({
        exerciseId: exercise.id,
        plannedSets, // RN-PRG-08; with the deload already applied (RN-PRG-23)
      }))
    : [];
  const suggestions = useSuggestions(progression, riseRequests);
  // Spec 011 (plan §6.5): "Hoy" waits for the deload state too, since the notice goes above the
  // card; an error gives null and shows nothing of the deload (AC-29).
  const deload = useDeloadStatus(progression, date);
  // Spec 014 (plan §6.9): waited for too, so the reminder never moves "Empezar sesión" when it
  // appears (P-6). null: it could not be read, and "Hoy" shows no reminder (AC-23).
  const backup = useBackupStatus(data, date);
  const [dialog, setDialog] = useState<{ open: boolean; kind: 'start' | 'end' }>({
    open: false,
    kind: 'start',
  });
  const noticeButton = useRef<HTMLButtonElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  // After confirming, the focus waits for useLiveQuery to show the new state (plan §6.5): the
  // notice's button, else the button at the end, else the h1. Cancelling gives it back to the
  // button that opened the dialog (Dialog does that).
  const pendingFocus = useRef<'start' | 'end' | null>(null);
  // No dependencies: it checks a ref on every render, and the guard waits for the new state.
  // The notice and the button at the end never show together.
  useEffect(() => {
    const pending = pendingFocus.current;
    if (pending === null || deload === undefined) return;
    if (offersEnd(deload) !== (pending === 'start')) return;
    pendingFocus.current = null;
    (noticeButton.current ?? startButton.current ?? heading.current)?.focus();
  });

  if (
    !today ||
    !week ||
    active === undefined ||
    !completed ||
    !pain ||
    doneView === undefined ||
    deload === undefined ||
    backup === undefined
  ) {
    return null;
  }

  async function confirmDeload() {
    const { kind } = dialog;
    setDialog({ open: false, kind });
    pendingFocus.current = kind;
    try {
      // deload-already-active and no-manual-deload only happen when another tab changed the state
      // (plan §6.5): no message; nothing was written and the screen already shows the real state,
      // so the effect above moves the focus on the render that closes the dialog.
      await (kind === 'start'
        ? progression.startManualDeload(date)
        : progression.endManualDeload(date));
    } catch (error) {
      // Unexpected: the generic notice (ADR-0010), through the global handler.
      pendingFocus.current = null;
      throw error;
    }
  }

  // D2 shows nothing of the deload, as the pain notice (spec 011 §6.5).
  const notice = deload ? formatDeloadNotice(deload) : null; // only drawn outside D2
  const reminder = backup ? formatBackupNotice(backup, date) : null; // the same
  const showStart = !active && deload !== null && offersStart(deload);
  const dialogText =
    dialog.kind === 'end' ? END_DELOAD_DIALOG : formatStartDeloadDialog(manualWindow(date).to);

  const inProgram = today.position.status === 'active';
  const done = new Set(completed.map((w) => w.plannedFor));
  // Other workout days of this week, past or future (RN-TRN-14, spec 002 AC-9).
  const others = week.flatMap((day, i) => {
    const dayDate = addDays(weekStart, i);
    return day.kind === 'workout' && dayDate !== date
      ? [
          {
            date: dayDate,
            name: day.template.name,
            // Latest first (RN-TRN-26): with two for one day (broken data), the most recent (AC-35).
            doneId: completed.find((w) => w.plannedFor === dayDate)?.id ?? null,
          },
        ]
      : [];
  });
  const isDone = today.kind === 'workout' && doneToday !== undefined;
  // Spec 005b (RN-TRN-27): a session closed today, by date (not plannedFor, unlike doneToday). The
  // week range filters by date (RN-TRN-26), so it is in `completed`; the latest first if two.
  const closedToday = completed.find((w) => w.date === date);

  return (
    <>
      <TodayHeader date={date} position={today.position} />
      {active ? (
        // D2: the session in progress takes the place of the day card; never both (§6.3). It
        // can always be continued, even from a day outside the program. No pain notice nor
        // back chip in D2 (spec 005 AC-44).
        <ActiveSessionCard view={active} today={date} />
      ) : (
        <>
          {(pain.notice ?? notice ?? reminder) && (
            <div className={noticeStyles.notices}>
              {pain.notice && <PainNotice notice={pain.notice} />}
              {/* Spec 011 §6.1: below the pain notice, which is the safety signal (P-1). */}
              {notice && (
                <DeloadNotice
                  message={notice.message}
                  actionLabel={notice.actionLabel}
                  buttonRef={noticeButton}
                  onAction={() => {
                    setDialog({ open: true, kind: notice.action });
                  }}
                />
              )}
              {/* Spec 014 AC-21: the last one, since it is not about today's training. */}
              {reminder && <BackupNotice message={reminder} />}
            </div>
          )}
          <DayCard
            today={today}
            date={date}
            back={pain.latest?.level ?? null}
            done={isDone ? { workoutId: doneToday.id, view: doneView, now: clock.now() } : null}
            trained={
              !isDone && closedToday
                ? { name: closedToday.name, plannedFor: closedToday.plannedFor }
                : null
            }
            rises={
              today.kind === 'workout' && suggestions ? rises(today.plannedItems, suggestions) : []
            }
          />
          {today.kind === 'workout' && !isDone && <ExerciseDetails items={today.plannedItems} />}
        </>
      )}
      {inProgram && <WeekSection days={week} weekStart={weekStart} today={date} done={done} />}
      {!active && inProgram && others.length > 0 && (
        <OtherDays days={others} trainedToday={closedToday !== undefined} />
      )}
      {/* Spec 011 §6.2: at the end, so it does not compete with "Empezar sesión". */}
      {showStart && (
        <DeloadStartButton
          buttonRef={startButton}
          onAction={() => {
            setDialog({ open: true, kind: 'start' });
          }}
        />
      )}
      <ConfirmDialog
        open={dialog.open}
        {...dialogText}
        onConfirm={() => void confirmDeload()}
        onCancel={() => {
          setDialog({ open: false, kind: dialog.kind });
        }}
      />
    </>
  );
}

/** The rows of "Hoy subes": items whose suggestion goes up (increase or add_rep, spec 010 decision
 *  6), in template order. An item without a suggestion has no row (plan §6.4). */
function rises(items: PlannedItem[], suggestions: Map<ID, Suggestion>): Rise[] {
  return items.flatMap(({ exercise }) => {
    const suggestion = suggestions.get(exercise.id);
    if (suggestion?.kind !== 'increase' && suggestion?.kind !== 'add_rep') return [];
    const value = formatRiseValue(suggestion, exercise);
    return value === null ? [] : [{ name: exercise.name, value }];
  });
}
