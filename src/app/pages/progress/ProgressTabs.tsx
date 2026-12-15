import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { PROGRESS_TEXTS } from './texts';
import styles from './ProgressTabs.module.css';

// The two tabs of "Progreso" (spec 012 §6.1, plan §6.4): WAI-ARIA tabs with automatic activation.
// The tab lives in the URL (`?vista=dolor`, decision 5), replaced and not pushed (AC-4); any other
// value is "Ejercicio" (AC-6). Only the chosen panel is mounted.

type View = 'exercise' | 'pain';

const VIEWS: readonly View[] = ['exercise', 'pain'];
const LABELS: Record<View, string> = {
  exercise: PROGRESS_TEXTS.exerciseTab,
  pain: PROGRESS_TEXTS.painTab,
};

export function ProgressTabs({ exercise, pain }: { exercise: ReactNode; pain: ReactNode }) {
  // useLocation and useNavigate, not useSearchParams: the router's search-params code would join
  // the initial bundle, since only this lazy page uses it (spec 012 AC-31, T24).
  const { search } = useLocation();
  const navigate = useNavigate();
  const view: View = new URLSearchParams(search).get('vista') === 'dolor' ? 'pain' : 'exercise';
  const id = useId();
  const tabs = useRef<Partial<Record<View, HTMLButtonElement | null>>>({});
  const tabId = (v: View) => `${id}-${v}`;
  const panelId = `${id}-panel`;

  const select = (next: View) => {
    if (next !== view) {
      void navigate({ search: next === 'pain' ? '?vista=dolor' : '' }, { replace: true });
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const keys: Record<string, View> = {
      ArrowRight: view === 'exercise' ? 'pain' : 'exercise',
      ArrowLeft: view === 'exercise' ? 'pain' : 'exercise',
      Home: 'exercise',
      End: 'pain',
    };
    const next = keys[event.key];
    if (!next) return;
    event.preventDefault();
    select(next);
    tabs.current[next]?.focus();
  };

  return (
    <>
      <div role="tablist" aria-label={PROGRESS_TEXTS.tablist} className={styles.tablist}>
        {VIEWS.map((v) => {
          const selected = v === view;
          return (
            <button
              key={v}
              ref={(el) => {
                tabs.current[v] = el;
              }}
              type="button"
              role="tab"
              id={tabId(v)}
              aria-selected={selected}
              // Only the chosen panel exists, so only its tab points at it.
              aria-controls={selected ? panelId : undefined}
              tabIndex={selected ? 0 : -1}
              className={styles.tab}
              onClick={() => {
                select(v);
              }}
              onKeyDown={onKeyDown}
            >
              {LABELS[v]}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={panelId} aria-labelledby={tabId(view)} className={styles.panel}>
        {view === 'exercise' ? exercise : pain}
      </div>
    </>
  );
}
