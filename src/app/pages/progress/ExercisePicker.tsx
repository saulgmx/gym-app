import { useId, useRef, type RefObject } from 'react';
import type { ExerciseProgress } from '@/modules/progression';
import type { ID } from '@/shared/kernel';
import { cx, Dialog } from '@/shared/ui';
import { PROGRESS_TEXTS } from './texts';
import styles from './ExercisePicker.module.css';

// The sheet "Elige un ejercicio" (spec 012 §6.2, plan §6.4), on Dialog: it traps the focus, closes
// with Escape and the backdrop, and gives the focus back to the selector (AC-9, AC-10). Mounted
// only while open. The focus starts on the chosen exercise. Only exercises with weeks, in the
// catalog's order, in "Principales" (isPrimary) and "Otros"; an empty group is not drawn (AC-8).

interface ExercisePickerProps {
  exercises: readonly ExerciseProgress[];
  selectedId: ID;
  onPick: (id: ID) => void;
  onClose: () => void;
}

export function ExercisePicker({ exercises, selectedId, onPick, onClose }: ExercisePickerProps) {
  const titleId = useId();
  const noteId = useId();
  const selected = useRef<HTMLButtonElement>(null);
  const group = { selectedId, selectedRef: selected, onPick };
  return (
    <Dialog
      open
      onClose={onClose}
      placement="bottom"
      dismissOnBackdrop
      labelledBy={titleId}
      describedBy={noteId}
      initialFocus={selected}
      className={cx(styles.sheet)}
    >
      <div className={styles.header}>
        <h2 id={titleId}>{PROGRESS_TEXTS.pickerTitle}</h2>
        <button type="button" className={styles.close} onClick={onClose}>
          {PROGRESS_TEXTS.pickerClose}
        </button>
      </div>
      <p id={noteId} className={styles.note}>
        {PROGRESS_TEXTS.pickerNote}
      </p>
      <Group
        title={PROGRESS_TEXTS.primary}
        items={exercises.filter((e) => e.exercise.isPrimary)}
        {...group}
      />
      <Group
        title={PROGRESS_TEXTS.others}
        items={exercises.filter((e) => !e.exercise.isPrimary)}
        {...group}
      />
    </Dialog>
  );
}

function Group({
  title,
  items,
  selectedId,
  selectedRef,
  onPick,
}: {
  title: string;
  items: readonly ExerciseProgress[];
  selectedId: ID;
  selectedRef: RefObject<HTMLButtonElement | null>;
  onPick: (id: ID) => void;
}) {
  const headingId = useId();
  if (items.length === 0) return null;
  return (
    <section className={styles.group} aria-labelledby={headingId}>
      <h3 id={headingId}>{title}</h3>
      <ul className={styles.list}>
        {items.map(({ exercise }) => {
          const isSelected = exercise.id === selectedId;
          return (
            <li key={exercise.id}>
              <button
                type="button"
                ref={isSelected ? selectedRef : undefined}
                aria-pressed={isSelected}
                className={styles.option}
                onClick={() => {
                  onPick(exercise.id);
                }}
              >
                {exercise.name}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
