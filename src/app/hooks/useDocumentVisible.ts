import { useSyncExternalStore } from 'react';

// Whether the page is visible (visibilitychange), shared by the rest timer and the screen wake
// (spec 009 plan §6.2 and §6.5).

const subscribe = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange);
  return () => {
    document.removeEventListener('visibilitychange', onChange);
  };
};

const isVisible = () => document.visibilityState === 'visible';

export function useDocumentVisible(): boolean {
  return useSyncExternalStore(subscribe, isVisible);
}
