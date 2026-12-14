import type { HTMLAttributes, ReactNode } from 'react';

export type NoteTone = 'warn' | 'neutral';

export type NoteProps = { tone: NoteTone; children: ReactNode } & Omit<
  HTMLAttributes<HTMLDivElement>,
  'className' | 'children'
>;

export function Note(props: NoteProps): ReactNode {
  throw new Error('not implemented', { cause: props });
}
