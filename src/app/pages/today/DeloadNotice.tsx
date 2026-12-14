import { Note } from '@/shared/ui';
import type { ReactNode, Ref } from 'react';
import styles from './DeloadNotice.module.css';

export interface DeloadNoticeProps {
  message: string;
  actionLabel: string;
  onAction: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}

// Deload notice on "Hoy" (spec 011 §6.1): a neutral note with the message and one action button.
// Leaf: TodayPage picks the texts and the state, owns the dialog and the focus (buttonRef).
export function DeloadNotice({
  message,
  actionLabel,
  onAction,
  buttonRef,
}: DeloadNoticeProps): ReactNode {
  return (
    <Note tone="neutral" role="note">
      <p>{message}</p>
      <button type="button" ref={buttonRef} className={styles.action} onClick={onAction}>
        {actionLabel}
      </button>
    </Note>
  );
}
