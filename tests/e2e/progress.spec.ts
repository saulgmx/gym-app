import { expect, test } from '@playwright/test';
import {
  chartIsDrawn,
  openTodayOn,
  PROGRESS_DAY,
  progressWorkoutId,
  putProgressWeeks,
  USER_TIME_ZONE,
} from './helpers';

// Spec 012 (T26): "Progreso" with ten weeks written into IndexedDB (putProgressWeeks): choose an
// exercise in the sheet, see the chart drawn, switch to "Dolor lumbar", open a session and come
// back to the tab (AC-4, AC-5, AC-9, AC-33). Unit tests cover the texts and states; this one the
// real uPlot canvas, the URL and the browser history.

test.use({ timezoneId: USER_TIME_ZONE });

test.beforeEach(async ({ page }) => {
  await openTodayOn(page, PROGRESS_DAY);
  await putProgressWeeks(page);
  await page.reload();
  await page.getByRole('link', { name: 'Progreso' }).click();
});

const selector = (page: import('@playwright/test').Page) =>
  page.getByRole('button', { name: /^Ejercicio/ });

test('AC-9 y AC-33: elegir un ejercicio en la hoja y ver su gráfica dibujada', async ({ page }) => {
  await expect(selector(page)).toContainText('Press de banca con barra');
  await expect(page.locator('canvas')).toBeVisible();
  await expect.poll(() => chartIsDrawn(page)).toBe(true);
  // AC-33: the canvas is hidden from assistive technology; the summary gives the data.
  await expect(page.locator('[aria-hidden="true"] canvas').first()).toBeAttached();
  await expect(
    page.getByText(/^De 40 kg × 8 en la semana 2 a 55 kg × 8 en la semana 10/),
  ).toBeVisible();

  await selector(page).click();
  const sheet = page.getByRole('dialog', { name: 'Elige un ejercicio' });
  await expect(sheet.getByRole('button', { name: 'Press de banca con barra' })).toBeFocused();
  await sheet.getByRole('button', { name: 'Dominadas' }).click();

  await expect(sheet).toBeHidden();
  await expect(selector(page)).toBeFocused();
  await expect(selector(page)).toContainText('Dominadas');
  await expect(page.getByText('Mejor serie por semana (arriba = menos asistencia)')).toBeVisible();
  await expect.poll(() => chartIsDrawn(page)).toBe(true);
  await expect(page.getByRole('listitem').filter({ hasText: 'Semana 1' })).toContainText(
    'Asist. 15 kg × 8',
  );
});

test('AC-4 y AC-5: "Dolor lumbar", abrir una sesión, volver a la pestaña; las pestañas no llenan el historial', async ({
  page,
}) => {
  await page.getByRole('tab', { name: 'Dolor lumbar' }).click();
  await expect(page).toHaveURL(/\/progreso\?vista=dolor$/);
  await expect(page.getByText('12 sesiones')).toBeVisible();
  await expect.poll(() => chartIsDrawn(page)).toBe(true);

  // The latest of the 15 seeded sessions: Pierna A on Thursday 21-ene, pain 3.
  // Browsers may put a space before the hidden commas (they sit in grid items): "Pierna A , …".
  await page.getByRole('link', { name: /^Pierna A ?, Jue 21 ene ?, dolor 3 de 10$/ }).click();
  await expect(page).toHaveURL(new RegExp(`/historial/${progressWorkoutId(15)}$`));

  await page.goBack();
  await expect(page).toHaveURL(/\/progreso\?vista=dolor$/);
  await expect(page.getByRole('tab', { name: 'Dolor lumbar' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // Switching tabs replaces the entry (AC-4): back leaves "Progreso" for "Hoy".
  await page.getByRole('tab', { name: 'Ejercicio' }).click();
  await expect(page).toHaveURL(/\/progreso$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
});
