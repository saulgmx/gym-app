import type { ReactNode, Ref } from 'react';
import styles from './DeloadStartButton.module.css';

export interface DeloadStartButtonProps {
  onAction: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}

// "Make a deload week" button at the end of "Hoy" (spec 011 §6.2): full width, secondary style.
// Leaf: TodayPage owns the dialog and the focus (buttonRef).
export function DeloadStartButton({ onAction, buttonRef }: DeloadStartButtonProps): ReactNode {
  return (
    <button type="button" ref={buttonRef} className={styles.button} onClick={onAction}>
      Hacer una semana de descarga
    </button>
  );
}
