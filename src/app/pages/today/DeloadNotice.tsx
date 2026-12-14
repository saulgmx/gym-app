import type { ReactNode, Ref } from 'react';

export interface DeloadNoticeProps {
  message: string;
  actionLabel: string;
  onAction: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}

export function DeloadNotice(props: DeloadNoticeProps): ReactNode {
  throw new Error('not implemented', { cause: props });
}
