import type { ReactNode, Ref } from 'react';

export interface DeloadStartButtonProps {
  onAction: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}

export function DeloadStartButton(props: DeloadStartButtonProps): ReactNode {
  throw new Error('not implemented', { cause: props });
}
