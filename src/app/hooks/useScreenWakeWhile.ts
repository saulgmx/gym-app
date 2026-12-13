import { useEffect } from 'react';
import { useApp } from '../context';
import { useDocumentVisible } from './useDocumentVisible';

// Keeps the screen on while `active` (a rest is on) and the page is visible (spec 009 plan §6.5,
// AC-35 to AC-38). The cleanup releases it: the end of the rest, leaving the session and closing
// it all go through there. The browser releases the lock when the page hides, so it is requested
// again when the page comes back, only if the rest is still on. `active` is a boolean, so the rest
// tick does not run the effect again.
export function useScreenWakeWhile(active: boolean): void {
  const { screenWake } = useApp();
  const visible = useDocumentVisible();

  useEffect(() => {
    if (!active || !visible || !screenWake) return;
    let cancelled = false;
    let lock: { release(): Promise<void> } | null = null;
    const release = (held: { release(): Promise<void> }) => {
      held.release().catch(() => undefined);
    };

    screenWake
      .request()
      .then((granted) => {
        // A grant that arrives after the cleanup is released at once.
        if (cancelled) release(granted);
        else lock = granted;
      })
      .catch(() => undefined); // AC-38: a refusal is ignored, without a notice

    return () => {
      cancelled = true;
      if (lock) release(lock);
    };
  }, [active, visible, screenWake]);
}
