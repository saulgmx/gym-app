import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import {
  BENCH,
  goToBench,
  openTodayOn,
  START_DELOAD,
  startSession,
  USER_TIME_ZONE,
  waitForControllingWorker,
} from './helpers';

// Spec 011 AC-16, AC-17, AC-18, AC-20 and AC-31 on the production build. Week 1 (and 5 and 9)
// has a factor of 0.7, where a manual deload barely changes the sets (tasks.md, note of T14), so
// the test uses Monday 30-nov, week 3 at 100%: Full body A with RIR 2-3 and 3 sets of each
// exercise; with the deload, 2 sets and RIR 4. Each test starts with an empty IndexedDB.

test.use({ timezoneId: USER_TIME_ZONE });

const ACTIVE =
  'Descarga hasta el domingo 6 de diciembre: la mitad de las series, el mismo peso y RIR 4.';

async function goOffline(page: Page, context: BrowserContext) {
  await waitForControllingWorker(page);
  await context.setOffline(true);
}

/** The card of "Hoy": its RIR chip, whether it has "Descarga", and the sets of Press de banca. */
async function expectCard(page: Page, { rir, sets }: { rir: string; sets: number }) {
  const card = page.getByRole('region', { name: 'Tu sesión de hoy' });
  await expect(card.getByRole('heading', { level: 2, name: 'Full body A' })).toBeVisible();
  await expect(card.getByText(rir, { exact: true })).toBeVisible();
  await expect(card.getByText('Descarga', { exact: true })).toHaveCount(sets === 2 ? 1 : 0);
  const details = page.locator('details').filter({ hasText: 'Ver los 7 ejercicios' });
  if ((await details.getAttribute('open')) === null) {
    await details.getByText('Ver los 7 ejercicios').click();
  }
  const bench: Locator = details.getByRole('listitem').filter({ hasText: BENCH });
  await expect(bench.getByText(`${String(sets)} × 6-10`, { exact: true })).toBeVisible();
}

/** The sets of the exercise on screen: `n` rows and no more. */
async function expectSetRows(page: Page, n: number) {
  await expect(page.getByRole('checkbox', { name: `Serie ${String(n)} hecha` })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: `Serie ${String(n + 1)} hecha` })).toHaveCount(0);
}

for (const offline of [false, true]) {
  test(`AC-16, AC-17, AC-18, AC-20${offline ? ', AC-31' : ''}: activo la descarga, la sesión sale a la mitad y la termino${offline ? ', sin conexión' : ''}`, async ({
    page,
    context,
  }) => {
    await openTodayOn(page, '2026-11-30T18:00:00-06:00');
    await expectCard(page, { rir: 'RIR 2-3', sets: 3 });
    if (offline) await goOffline(page, context);

    // AC-16: from the button at the end of "Hoy", with confirmation.
    await page.getByRole('button', { name: START_DELOAD }).click();
    const start = page.getByRole('dialog', { name: '¿Empezar una semana de descarga?' });
    await expect(
      start.getByText(
        'Hasta el domingo 6 de diciembre, cada sesión tendrá la mitad de las series, con el mismo peso y RIR 4. Puedes terminarla antes.',
        { exact: true },
      ),
    ).toBeVisible();
    await start.getByRole('button', { name: 'Empezar descarga' }).click();
    await expect(start).toBeHidden();

    const notice = page.getByRole('note').filter({ hasText: ACTIVE });
    await expect(notice.getByRole('button', { name: 'Terminar descarga' })).toBeFocused();
    await expect(page.getByRole('button', { name: START_DELOAD })).toHaveCount(0);
    await expectCard(page, { rir: 'RIR 4', sets: 2 });

    // AC-18: it survives closing and opening the app (the service worker serves it offline).
    await page.reload();
    await expect(notice).toBeVisible();
    await expectCard(page, { rir: 'RIR 4', sets: 2 });

    // AC-17: the session has the sets of the card. Then it is discarded: with a session in
    // progress "Hoy" shows nothing of the deload (spec §6.5, D2).
    await startSession(page);
    await expectSetRows(page, 2);
    await goToBench(page);
    await expectSetRows(page, 2);
    await page.getByRole('button', { name: 'Salir de la sesión' }).click();
    await page
      .getByRole('dialog', { name: '¿Salir de la sesión?' })
      .getByRole('button', { name: 'Descartar sesión' })
      .click();
    await page
      .getByRole('dialog', { name: '¿Descartar la sesión?' })
      .getByRole('button', { name: 'Sí, descartar' })
      .click();
    await expect(page).toHaveURL('/');

    // AC-20: ending it, with confirmation, brings back the plan's sets and RIR the same day.
    await notice.getByRole('button', { name: 'Terminar descarga' }).click();
    const end = page.getByRole('dialog', { name: '¿Terminar la descarga?' });
    await end.getByRole('button', { name: 'Terminar descarga' }).click();
    await expect(end).toBeHidden();
    await expect(notice).toHaveCount(0);
    await expect(page.getByRole('button', { name: START_DELOAD })).toBeFocused();
    await expectCard(page, { rir: 'RIR 2-3', sets: 3 });

    await startSession(page);
    await expectSetRows(page, 3);
  });
}
