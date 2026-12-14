import { act } from '@testing-library/react';
import { expect, vi } from 'vitest';

// The rest tick of the session page (useRestTimer, a 250 ms setInterval), for the tests that fake
// setInterval. A card or a heading can show before React runs the page's effects, and on a slow
// runner a tick, a visibilitychange or a check sent in between is lost (spec 009 AC-12 and AC-26
// failed that way in CI). The visibility subscription, the screen wake and the focus handling are
// effects of the same component (RestSlot), so once the tick runs they are in place too.

const TICK_MS = 250;

/** Counts the page's setInterval calls; call it after vi.useFakeTimers, in beforeEach. */
export function spyOnRestTicks() {
  vi.spyOn(globalThis, 'setInterval');
}

/** How many times the page started the rest tick. */
export function restTicks(): number {
  return vi.mocked(setInterval).mock.calls.filter(([, ms]) => ms === TICK_MS).length;
}

/**
 * Waits until the page starts the rest tick, a new one if `before` (restTicks()) is given. Not
 * waitFor: it polls with setInterval, which these tests fake, so it only checks again when the DOM
 * changes, and starting an interval does not change it.
 */
export async function restTicking(before = 0) {
  for (let i = 0; i < 100 && restTicks() <= before; i++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
  }
  expect(restTicks()).toBeGreaterThan(before);
}
