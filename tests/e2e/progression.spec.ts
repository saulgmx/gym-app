import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import {
  BENCH,
  closeMondayBench,
  freezeClockAt,
  goToBench,
  startSession,
  USER_TIME_ZONE,
  waitForControllingWorker,
} from './helpers';

// Spec 010 AC-17 and AC-25 on the production build. Week 1 has 2 sets of Press de banca (factor
// 0.7), so the test uses week 3, where Full body A has 3 sets on Monday 30-nov and again on
// Friday 4-dic. Each test starts with an empty IndexedDB; the program starts on Monday 16-nov.

test.use({ timezoneId: USER_TIME_ZONE });

async function goOffline(page: Page, context: BrowserContext) {
  await waitForControllingWorker(page);
  await context.setOffline(true);
}

for (const offline of [false, true]) {
  test(`AC-17${offline ? ', AC-25' : ''}: después de 3 × 10 con 60 kg y RIR 1, la siguiente Full body A sube a 62.5 kg${offline ? ', sin conexión' : ''}`, async ({
    page,
    context,
  }) => {
    await closeMondayBench(page, offline ? () => goOffline(page, context) : undefined);

    // Friday 4-dic: "Hoy subes" in "Tu sesión de hoy" (AC-21), only Press de banca.
    await freezeClockAt(page, '2026-12-04T18:00:00-06:00');
    await page.reload();
    const card = page.getByRole('region', { name: 'Tu sesión de hoy' });
    await expect(card.getByRole('heading', { level: 2, name: 'Full body A' })).toBeVisible();
    const rises = card.getByRole('heading', { level: 3, name: 'Hoy subes' });
    await expect(rises).toBeVisible();
    const rows = rises.locator('xpath=following-sibling::ul[1]').getByRole('listitem');
    await expect(rows).toHaveCount(1);
    await expect(rows).toHaveText(`${BENCH}, 62.5 kg`);

    // The session: 62.5 kg prefilled in the 3 sets (RF-12) and the banner (AC-2).
    await startSession(page);
    await goToBench(page);
    for (const n of [1, 2, 3]) {
      await expect(page.getByRole('textbox', { name: `Serie ${String(n)}, kilos` })).toHaveValue(
        '62,5',
      );
    }
    const banner = page.locator('[data-kind]');
    await expect(banner).toHaveAttribute('data-kind', 'increase');
    await expect(banner.getByText('Sube a 62.5 kg.', { exact: true })).toBeVisible();
    await expect(
      banner.getByText('La última vez hiciste 3 × 10 con 60 kg, el tope del rango.', {
        exact: true,
      }),
    ).toBeVisible();
  });
}
