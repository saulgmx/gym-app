import { expect, test, type Page } from '@playwright/test';
import {
  doSet,
  freezeClockAt,
  installClockAt,
  startSession,
  storedCompletedAt,
  USER_TIME_ZONE,
  waitForControllingWorker,
} from './helpers';

// Spec 009, the rest timer on the production build (AC-1, AC-12, AC-14, AC-24, AC-30; plan §7).
// Each test starts with an empty IndexedDB on Monday 2026-11-16, Full body A: the first exercise,
// Prensa de piernas, rests [120, 180] like the spec's Hack squat, so the numbers are the spec's.

test.use({ timezoneId: USER_TIME_ZONE });

const MONDAY_18_10 = '2026-11-16T18:10:00-06:00';

const restCard = (page: Page, title: 'Descanso' | 'Ya puedes') =>
  page.getByRole('group', { name: title, exact: true });

const announced = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });

/** From an empty database: starts Full body A from "Hoy" and marks set 1 of Prensa de piernas. */
async function restAfterFirstSet(page: Page) {
  await page.goto('/');
  await startSession(page);
  await doSet(page, 1, true);
}

test('AC-1: al marcar una serie aparece el descanso con "2:00" y su rango', async ({ page }) => {
  await freezeClockAt(page, MONDAY_18_10);
  await restAfterFirstSet(page);

  const card = restCard(page, 'Descanso');
  await expect(card).toBeVisible();
  await expect(card.getByText('2:00', { exact: true })).toBeVisible();
  await expect(card.getByText('Rango 2:00–3:00', { exact: true })).toBeVisible();
});

test('AC-12, AC-14: "Ya puedes" en el mínimo y fin en el máximo, con sus anuncios', async ({
  page,
}) => {
  // Timers flow while the session loads; then the clock is paused relative to the stored
  // completedAt, not at a fixed time (spec 003 T16), and only runFor moves it.
  await installClockAt(page, MONDAY_18_10);
  await restAfterFirstSet(page);
  const completedAt = await storedCompletedAt(page);

  await page.clock.pauseAt(completedAt + 60_000);
  await expect(restCard(page, 'Descanso').getByText('1:00', { exact: true })).toBeVisible();

  await page.clock.runFor(60_000); // the minimum
  const ready = restCard(page, 'Ya puedes');
  await expect(ready).toBeVisible();
  await expect(ready.getByText('1:00', { exact: true })).toBeVisible();
  await expect(announced(page, 'Ya puedes hacer la siguiente serie.')).toHaveCount(1);

  await page.clock.runFor(60_000); // the maximum
  await expect(page.locator('[data-rest]')).toHaveCount(0);
  await expect(announced(page, 'Descanso terminado.')).toHaveCount(1);
});

test('AC-24: al recargar a mitad del descanso, la tarjeta vuelve con el tiempo correcto', async ({
  page,
}) => {
  await installClockAt(page, MONDAY_18_10);
  await restAfterFirstSet(page);
  const completedAt = await storedCompletedAt(page);

  // A paused clock leaves the reloaded page in its loading state (docs/guia-de-desarrollo.md §4):
  // the time is fixed instead, so Date stays at 18:10:00 + 60 s and timers keep running.
  await page.clock.setFixedTime(completedAt + 60_000);
  await page.reload();

  const card = restCard(page, 'Descanso');
  await expect(card.getByText('1:00', { exact: true })).toBeVisible();
  await expect(card.getByText('Rango 2:00–3:00', { exact: true })).toBeVisible();
});

test('AC-30: sin conexión, el temporizador funciona igual', async ({ page, context }) => {
  await freezeClockAt(page, MONDAY_18_10);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Empezar sesión' })).toBeVisible();
  await waitForControllingWorker(page);

  await context.setOffline(true);
  await startSession(page);
  await doSet(page, 1, true);

  const card = restCard(page, 'Descanso');
  await expect(card.getByText('2:00', { exact: true })).toBeVisible();
  await expect(card.getByText('Rango 2:00–3:00', { exact: true })).toBeVisible();
});

test.describe('a 320 px de ancho', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('plan §6.6: con la tarjeta, el final de la tabla no queda tapado por el pie', async ({
    page,
  }) => {
    await freezeClockAt(page, MONDAY_18_10);
    await restAfterFirstSet(page);
    await expect(restCard(page, 'Descanso')).toBeVisible();

    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    // The fixed footer holds the card and the navigation (SessionFooter).
    const footerTop = await page
      .getByRole('navigation', { name: 'Ejercicios' })
      .evaluate((nav) => nav.parentElement?.getBoundingClientRect().top ?? 0);
    const lastRow = await page.getByRole('row').last().boundingBox();
    const lastButton = await page.getByRole('button', { name: 'Quitar serie' }).boundingBox();
    if (!lastRow || !lastButton) throw new Error('The table is not on screen');

    expect(lastRow.y + lastRow.height).toBeLessThanOrEqual(footerTop);
    expect(lastButton.y + lastButton.height).toBeLessThanOrEqual(footerTop);
  });
});
