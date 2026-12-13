// The screen stays on during a rest (spec 009 §6.3, plan §6.5): the Screen Wake Lock API, behind
// a small port so pages get it from AppServices and tests pass a fake or null (AC-38).

export interface ScreenWake {
  request(): Promise<{ release(): Promise<void> }>;
}

/** null when the browser has no navigator.wakeLock (iOS before 18.4 in the installed app). */
export function screenWakeOf(nav: Navigator | undefined): ScreenWake | null {
  const wakeLock = (nav as { wakeLock?: WakeLock } | undefined)?.wakeLock;
  if (!wakeLock) return null;
  return { request: () => wakeLock.request('screen') };
}

export const browserScreenWake: ScreenWake | null = screenWakeOf(
  typeof navigator === 'undefined' ? undefined : navigator,
);
