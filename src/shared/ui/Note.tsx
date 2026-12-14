import type { HTMLAttributes, ReactNode } from 'react';
import styles from './Note.module.css';

// Notice box (modules/shared.md §4, Note; spec 011 plan §6.5). It was health's SafetyNote and moved
// here when "Hoy" needed it for the deload notice (P-7). `warn`: amber, with a warning triangle
// (health notices); `neutral`: the --border colour, with an information icon (deload). The icon is
// decorative; the role is the caller's. No className: the look stays here.

export type NoteTone = 'warn' | 'neutral';

export type NoteProps = { tone: NoteTone; children: ReactNode } & Omit<
  HTMLAttributes<HTMLDivElement>,
  'className' | 'children'
>;

const ICONS: Record<NoteTone, { name: string; d: string }> = {
  warn: { name: 'warning', d: 'M12 3 2 20h20L12 3Zm0 6v5m0 3v.5' },
  neutral: { name: 'info', d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 8v6m0-9.5v.5' },
};

export function Note({ tone, children, ...rest }: NoteProps) {
  const icon = ICONS[tone];
  return (
    <div {...rest} className={styles.note} data-tone={tone}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" data-icon={icon.name}>
        <path
          d={icon.d}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
