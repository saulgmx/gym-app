import { expect, test, type Page } from '@playwright/test';
import { doSet, installClockAt, startSession, storedCompletedAt, USER_TIME_ZONE } from './helpers';
import { PAGES } from './pages';

// Spec 000 AC-35: the production CSP (vite preview reuses vercel.json) is never violated.

declare global {
  interface Window {
    cspViolations?: string[];
    restTones?: number;
  }
}

/** Collects CSP violations from the console and from `securitypolicyviolation` events. */
async function watchCsp(page: Page): Promise<string[]> {
  const consoleViolations: string[] = [];
  page.on('console', (message) => {
    if (/content security policy/i.test(message.text())) consoleViolations.push(message.text());
  });
  // Injected by Playwright before any page script, so the CSP does not apply to it.
  await page.addInitScript(() => {
    window.cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      window.cspViolations?.push(`${event.violatedDirective}: ${event.blockedURI}`);
    });
  });
  return consoleViolations;
}

for (const { path, heading } of PAGES) {
  test(`AC-35: ${path} loads without CSP violations`, async ({ page }) => {
    const consoleViolations = await watchCsp(page);

    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    expect(await page.evaluate(() => window.cspViolations)).toEqual([]);
    expect(consoleViolations).toEqual([]);
  });
}

// Spec 009 AC-32: a whole rest with its tones under the production CSP. A spy around the real
// createOscillator counts the tones, so the test fails if none plays (1 at the minimum, 2 more at
// the maximum, RN-TRN-35); the Web Audio API itself is not replaced.
test.describe('spec 009 AC-32: un descanso completo', () => {
  test.use({ timezoneId: USER_TIME_ZONE });

  test('suena y termina sin violaciones de CSP', async ({ page }) => {
    const consoleViolations = await watchCsp(page);
    await page.addInitScript(() => {
      window.restTones = 0;
      const proto = BaseAudioContext.prototype;
      const original = Object.getOwnPropertyDescriptor(proto, 'createOscillator')?.value as (
        this: BaseAudioContext,
      ) => OscillatorNode;
      proto.createOscillator = function (this: BaseAudioContext) {
        window.restTones = (window.restTones ?? 0) + 1;
        return original.call(this);
      };
    });

    await installClockAt(page, '2026-11-16T18:10:00-06:00');
    await page.goto('/');
    await startSession(page);
    await doSet(page, 1, true); // the taps unlock the AudioContext
    const completedAt = await storedCompletedAt(page);
    await page.clock.pauseAt(completedAt + 60_000);
    await expect(page.getByRole('group', { name: 'Descanso', exact: true })).toBeVisible();

    await page.clock.runFor(60_000); // the minimum
    await expect(page.getByRole('group', { name: 'Ya puedes', exact: true })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.restTones)).toBe(1);

    await page.clock.runFor(60_000); // the maximum
    await expect(page.locator('[data-rest]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.restTones)).toBe(3);

    expect(await page.evaluate(() => window.cspViolations)).toEqual([]);
    expect(consoleViolations).toEqual([]);
  });
});
