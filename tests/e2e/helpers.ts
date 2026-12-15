import { expect, type Download, type Page } from '@playwright/test';

// Helpers shared by the e2e specs.

/** Waits until a service worker controls the page. The first visit only installs it. */
export async function waitForControllingWorker(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (await page.evaluate(() => navigator.serviceWorker.controller === null)) {
    await page.reload();
  }
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
}

/** Device time zone of the user (ADR-0009), so dates in e2e do not depend on the machine. */
export const USER_TIME_ZONE = 'America/Mexico_City';

/** Freezes the page's clock before the first navigation; timers keep running. */
export async function freezeClockAt(page: Page, isoWithOffset: string) {
  await page.clock.setFixedTime(new Date(isoWithOffset));
}

/**
 * Opens "Hoy" on any date of the program, or outside it. A fresh database starts the program on
 * the Monday of the first visit's week (RN-PLN-13), so the first visit is on Monday 2026-11-16 and
 * then the clock moves to `isoWithOffset` and the page reloads.
 */
export async function openTodayOn(page: Page, isoWithOffset: string) {
  await freezeClockAt(page, '2026-11-16T08:00:00-06:00');
  await page.goto('/');
  await expect(page.getByText('Lunes 16 nov', { exact: true })).toBeVisible();
  await freezeClockAt(page, isoWithOffset);
  await page.reload();
}

/**
 * Fakes the page's timers from `isoWithOffset` (spec 003 AC-17). Unlike freezeClockAt, time keeps
 * flowing until the test calls `page.clock.pauseAt`, and then only `runFor` moves it. Only the
 * tests that need to see the elapsed time change use it; the others keep real timers.
 */
export async function installClockAt(page: Page, isoWithOffset: string) {
  await page.clock.install({ time: new Date(isoWithOffset) });
}

/**
 * Interactive elements smaller than 44 × 44 px (spec 002 AC-39). A checkbox or switch is tapped
 * through its <label>, so the label is what gets measured.
 */
export async function smallTouchTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const MIN = 44;
    const controls = document.querySelectorAll<HTMLElement>(
      'a[href], button, input, select, textarea',
    );
    const small: string[] = [];
    for (const control of controls) {
      if (control.getClientRects().length === 0) continue; // not rendered (closed dialog)
      const isToggle = control instanceof HTMLInputElement && control.type === 'checkbox';
      const target = (isToggle ? control.closest('label') : null) ?? control;
      const { width, height } = target.getBoundingClientRect();
      if (width < MIN || height < MIN) {
        const name = control.getAttribute('aria-label') ?? control.textContent.trim();
        small.push(
          `${control.tagName.toLowerCase()} "${name}": ${String(Math.round(width))} × ${String(Math.round(height))}`,
        );
      }
    }
    return small;
  });
}

/** Values of every stored set, read straight from IndexedDB (the app's `gym-app` database). */
async function storedSets(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ weightKg: number | null; reps: number | null }[]>((resolve, reject) => {
        const open = indexedDB.open('gym-app');
        open.onerror = () => {
          reject(new Error('Cannot open gym-app'));
        };
        open.onsuccess = () => {
          const request = open.result.transaction('sets').objectStore('sets').getAll();
          request.onsuccess = () => {
            open.result.close();
            resolve(request.result as { weightKg: number | null; reps: number | null }[]);
          };
        };
      }),
  );
}

/** `startedAt` of the only workout, read straight from IndexedDB (an Instant, in seconds). */
export async function storedStartedAt(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      new Promise<string>((resolve, reject) => {
        const open = indexedDB.open('gym-app');
        open.onerror = () => {
          reject(new Error('Cannot open gym-app'));
        };
        open.onsuccess = () => {
          const request = open.result.transaction('workouts').objectStore('workouts').getAll();
          request.onsuccess = () => {
            open.result.close();
            const [workout] = request.result as { startedAt: string }[];
            if (!workout) reject(new Error('No workout stored'));
            else resolve(workout.startedAt);
          };
        };
      }),
  );
}

/**
 * `completedAt` of the only done set, read from IndexedDB once it is written (an Instant, in whole
 * seconds), in milliseconds. Spec 009 pauses the clock relative to it, like spec 003 does with
 * `startedAt`.
 */
export async function storedCompletedAt(page: Page): Promise<number> {
  const done = async () =>
    (await storedRows<{ completedAt?: string }>(page, 'sets')).find((s) => s.completedAt);
  await expect.poll(async () => Boolean(await done())).toBe(true);
  const set = await done();
  if (!set?.completedAt) throw new Error('No done set stored');
  return Date.parse(set.completedAt);
}

/** Every row of a table of the app's `gym-app` database, read straight from IndexedDB. */
export async function storedRows<Row>(page: Page, table: string): Promise<Row[]> {
  return page.evaluate(
    (name) =>
      new Promise<Row[]>((resolve, reject) => {
        const open = indexedDB.open('gym-app');
        open.onerror = () => {
          reject(new Error('Cannot open gym-app'));
        };
        open.onsuccess = () => {
          const request = open.result.transaction(name).objectStore(name).getAll();
          request.onsuccess = () => {
            open.result.close();
            resolve(request.result as Row[]);
          };
        };
      }),
    table,
  );
}

/**
 * Writes rows straight into a table of the app's `gym-app` database. The app's live queries do
 * not see a write from another connection, so the caller reloads the page afterwards.
 */
export async function putRows(page: Page, table: string, rows: object[]): Promise<void> {
  await page.evaluate(
    ([name, values]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('gym-app');
        open.onerror = () => {
          reject(new Error('Cannot open gym-app'));
        };
        open.onsuccess = () => {
          const tx = open.result.transaction(name, 'readwrite');
          for (const value of values) tx.objectStore(name).put(value);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => {
            reject(new Error(`Cannot write ${name}`));
          };
        };
      }),
    [table, rows] as const,
  );
}

// Spec 011: the deload, shared by deload.spec and a11y.spec. Monday 30-nov is week 3 (100%):
// Full body A with RIR 2-3 and 3 sets of Press de banca; a manual deload leaves 2 and RIR 4.

export const START_DELOAD = 'Hacer una semana de descarga';

/** Two closed sessions with pain 5 and 4: the deload is recommended by pain (spec 011 AC-13). */
export async function putPainOverThresholdTwice(page: Page) {
  await putRows(page, 'painEntries', [
    {
      id: '01a1e960-0000-7000-8000-000000000001',
      workoutId: '01a1e960-0000-7000-8000-000000000011',
      date: '2026-11-23',
      recordedAt: '2026-11-23T19:00:00.000Z',
      level: 5,
      redFlags: [],
    },
    {
      id: '01a1e960-0000-7000-8000-000000000002',
      workoutId: '01a1e960-0000-7000-8000-000000000012',
      date: '2026-11-27',
      recordedAt: '2026-11-27T19:00:00.000Z',
      level: 4,
      redFlags: [],
    },
  ]);
}

/**
 * Waits until a confirmed value is written (RN-TRN-03). A field is saved a few milliseconds after
 * Enter; a reload in between would abort the write, which no user can do that fast.
 */
export async function waitForStoredSet(
  page: Page,
  matches: (set: { weightKg: number | null; reps: number | null }) => boolean,
) {
  await expect.poll(async () => (await storedSets(page)).some(matches)).toBe(true);
}

// Spec 005: the session and the Cierre, shared by close.spec and a11y.spec.

const SESSION_URL = /\/sesion\/([^/]+)\/(\d+)$/;

/** Types a value and confirms it with Enter, as on the phone keyboard. */
async function type(page: Page, name: string, value: string) {
  const field = page.getByRole('textbox', { name });
  await field.fill(value);
  await field.press('Enter');
}

/** Logs set `n` of the exercise on screen and marks it done (RN-TRN-04: values first). */
export async function doSet(page: Page, n: number, withKilos: boolean) {
  await logSet(page, n, { kg: withKilos ? 40 : undefined, reps: 10, rir: 3 });
}

/** Logs set `n` with the given values and marks it done; `kg` is left out for reps-only exercises. */
export async function logSet(
  page: Page,
  n: number,
  { kg, reps, rir }: { kg?: number | undefined; reps: number; rir: number },
) {
  const set = `Serie ${String(n)}`;
  if (kg !== undefined) await type(page, `${set}, kilos`, String(kg));
  await type(page, `${set}, repeticiones`, String(reps));
  await type(page, `${set}, RIR`, String(rir));
  const check = page.getByRole('checkbox', { name: `${set} hecha` });
  await check.click();
  await expect(check).toBeChecked();
}

/** Starts Full body A from "Hoy" (already open) and returns the workout ID. */
export async function startSession(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Empezar sesión' }).click();
  await expect(page).toHaveURL(SESSION_URL);
  await expect(page.getByText('Ejercicio 1 de 7')).toBeVisible();
  const id = SESSION_URL.exec(page.url())?.[1];
  if (!id) throw new Error('No workout ID in the URL');
  return id;
}

/** From "Hoy" (already open): starts, does the first set and opens the Cierre from the sheet. */
export async function cierreWithOneSet(page: Page): Promise<string> {
  const id = await startSession(page);
  await doSet(page, 1, true);
  await page.getByRole('button', { name: 'Salir de la sesión' }).click();
  await page
    .getByRole('dialog', { name: '¿Salir de la sesión?' })
    .getByRole('link', { name: 'Terminar y guardar lo hecho' })
    .click();
  await expect(page).toHaveURL(`/sesion/${id}/cierre`);
  await expect(page.getByRole('heading', { level: 1, name: 'Sesión terminada' })).toBeVisible();
  return id;
}

export const painLevel = (page: Page, n: number) =>
  page
    .getByRole('group', { name: 'Dolor lumbar' })
    .getByRole('button', { name: String(n), exact: true });

// Spec 005b: one closed session per day (RN-TRN-27), shared by close.spec and a11y.spec.

export const TRAINED_TODAY = 'Ya entrenaste hoy. Podrás empezar otra sesión mañana.';

/** Opens "Hoy" on Wednesday 18 at 18:00 (Full body B, still to do). */
export async function openWednesday(page: Page) {
  await openTodayOn(page, '2026-11-18T18:00:00-06:00');
  await expect(page.getByRole('button', { name: 'Empezar sesión' })).toBeVisible();
}

/**
 * From "Hoy" on Wednesday (already open): opens Friday's preview from "Otra sesión de esta
 * semana", starts Full body A, does one set and saves it with pain 0. Ends on "Hoy" and returns
 * the workout ID. Only clicks, no page loads, so it also works offline.
 */
export async function closeFridayOnWednesday(page: Page): Promise<string> {
  await page
    .getByRole('region', { name: 'Otra sesión de esta semana' })
    .getByRole('link', { name: 'Vie 20 · Full body A' })
    .click();
  await expect(page).toHaveURL('/dia/2026-11-20');
  const id = await cierreWithOneSet(page);
  await painLevel(page, 0).click();
  await page.getByRole('button', { name: 'Guardar sesión' }).click();
  await expect(page).toHaveURL('/');
  return id;
}

// Spec 006: the history, shared by history.spec and a11y.spec.

/**
 * Opens "Hoy" on Monday 16 at 18:00 and closes Full body A with one set, pain 5, "Hormigueo o
 * adormecimiento" and a note. Ends on "Hoy" (Monday done) and returns the workout ID. After the
 * first page load only clicks, so it also works offline.
 */
export async function closeMondayWithFlags(page: Page, offline?: () => Promise<void>) {
  await openTodayOn(page, '2026-11-16T18:00:00-06:00');
  await expect(page.getByRole('button', { name: 'Empezar sesión' })).toBeVisible();
  if (offline) await offline();
  const id = await cierreWithOneSet(page);
  await painLevel(page, 5).click();
  await page.getByRole('checkbox', { name: 'Hormigueo o adormecimiento' }).check();
  await page.getByRole('textbox', { name: 'Notas de la sesión (opcional)' }).fill('Buena sesión');
  await page.getByRole('button', { name: 'Guardar sesión' }).click();
  await expect(page).toHaveURL('/');
  return id;
}

// Spec 010: progression, shared by progression.spec and a11y.spec. Week 1 has 2 sets of Press
// de banca (factor 0.7); week 3 has 3, with Full body A on Monday 30-nov and Friday 4-dic.

export const BENCH = 'Press de banca con barra';

/** From the session's first exercise, moves to Press de banca (exercise 2). */
export async function goToBench(page: Page) {
  await page.getByRole('link', { name: 'Siguiente' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(BENCH);
}

/**
 * Opens "Hoy" on Monday 30-nov and closes Full body A with Press de banca 3 × 10 with 60 kg and
 * RIR 1, pain 0. Ends on "Hoy". `offline` runs after the first page load of week 3.
 */
export async function closeMondayBench(page: Page, offline?: () => Promise<void>) {
  await openTodayOn(page, '2026-11-30T18:00:00-06:00');
  await expect(page.getByRole('button', { name: 'Empezar sesión' })).toBeVisible();
  if (offline) await offline();
  await startSession(page);
  await goToBench(page);
  for (const n of [1, 2, 3]) await logSet(page, n, { kg: 60, reps: 10, rir: 1 });

  await page.getByRole('button', { name: 'Salir de la sesión' }).click();
  await page
    .getByRole('dialog', { name: '¿Salir de la sesión?' })
    .getByRole('link', { name: 'Terminar y guardar lo hecho' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Sesión terminada' })).toBeVisible();
  await painLevel(page, 0).click();
  await page.getByRole('button', { name: 'Guardar sesión' }).click();
  await expect(page).toHaveURL('/');
}

// Spec 007: the backup, shared by backup.spec and a11y.spec.

/**
 * Removes the Web Share API before any page script, so "Descargar respaldo" always downloads
 * (spec 007 §8, decision 18 (a)): whether the emulated device has `share` varies by browser.
 */
export async function withoutShare(page: Page) {
  await page.addInitScript(() => {
    for (const name of ['share', 'canShare'] as const) {
      Object.defineProperty(Navigator.prototype, name, { value: undefined, configurable: true });
    }
  });
}

/** Taps "Descargar respaldo" on Ajustes and returns the download, saved to disk. */
export async function downloadBackup(page: Page): Promise<Download> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Descargar respaldo' }).click(),
  ]);
  await download.path(); // waits until the file is complete
  return download;
}

/** Taps "Restaurar respaldo" and picks a file in the system picker that the tap opens. */
export async function chooseBackup(
  page: Page,
  file: string | { name: string; mimeType: string; buffer: Buffer },
) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Restaurar respaldo' }).click(),
  ]);
  await chooser.setFiles(file);
}

/** A file that is not JSON (spec 007 AC-30). */
export const NOT_A_BACKUP = {
  name: 'notas.json',
  mimeType: 'application/json',
  buffer: Buffer.from('esto no es json'),
};

// Spec 012: weeks of closed sessions for "Progreso", written straight into IndexedDB. Open the app
// on week 10 first (openTodayOn(page, PROGRESS_DAY)); the program starts on Monday 16-nov-2026.
// Torso A every Monday of weeks 1 to 10 (Press de banca 30 → 55 kg, light in weeks 1, 5 and 9;
// Dominadas from assistance 15 kg to ballast 5 kg, without week 5; Extensión de tríceps sobre la
// cabeza en polea in weeks 2 and 3; Plancha only in week 2), and Pierna A without sets every
// Thursday of weeks 6 to 10, so 15 sessions with pain. The latest is Thursday 21-ene-2027 (3/10).

export const PROGRESS_DAY = '2027-01-22T09:00:00-06:00';

const PROGRESS_EXERCISES = {
  banca: '01a1e960-d60b-70b0-9bc5-86e186b54b58',
  dominadas: '01a1e960-d612-7c22-8c83-fd934b7eb862',
  triceps: '01a1e960-d61f-79df-95a8-a040b4a14991',
  plancha: '01a1e960-d621-748b-8f0c-7a19b5fadecf',
};
const BANCA_KG = [30, 40, 42.5, 45, 35, 47.5, 50, 52.5, 40, 55];
const DOMINADAS_KG: Partial<Record<number, number>> = { 1: -15, 2: -10, 3: -5, 4: 0, 6: 2.5, 7: 5 };
const PAIN_LEVELS = [1, 2, 0, 3, 5, 2, 1, 4, 2, 6, 3, 2, 1, 2, 3];

/** The id of the n-th seeded workout (1-based, in date order). */
export const progressWorkoutId = (n: number) =>
  `01a1e960-0000-7000-8000-${String(n).padStart(12, '0')}`;

export async function putProgressWeeks(page: Page) {
  const day = (week: number, weekday: number) =>
    new Date(Date.UTC(2026, 10, 16 + 7 * (week - 1) + weekday)).toISOString().slice(0, 10);
  const workouts: object[] = [];
  const sets: object[] = [];
  const pain: object[] = [];
  const add = (
    week: number,
    date: string,
    name: string,
    logs: [string, number | null, number][],
  ) => {
    const n = workouts.length + 1;
    const id = progressWorkoutId(n);
    workouts.push({
      id,
      templateId: null,
      name,
      programWeek: week,
      date,
      plannedFor: date,
      startedAt: `${date}T18:00:00-06:00`,
      finishedAt: `${date}T18:50:00-06:00`,
      status: 'completed',
      items: logs.map(([exerciseId], i) => ({
        exerciseId,
        options: [exerciseId],
        order: i + 1,
        plannedSets: 1,
        maxSets: 3,
        repRange: [6, 10],
        targetRir: [1, 2],
      })),
    });
    logs.forEach(([exerciseId, weightKg, reps], i) => {
      sets.push({
        id: `01a1e960-0001-7000-8000-${String(n * 10 + i).padStart(12, '0')}`,
        workoutId: id,
        exerciseId,
        setNumber: 1,
        weightKg,
        reps,
        rir: 2,
        done: true,
        isExtra: false,
        completedAt: `${date}T18:20:00-06:00`,
      });
    });
    pain.push({
      id: `01a1e960-0002-7000-8000-${String(n).padStart(12, '0')}`,
      workoutId: id,
      date,
      recordedAt: `${date}T18:50:00-06:00`,
      level: PAIN_LEVELS[n - 1] ?? 1,
      redFlags: [],
    });
  };
  const { banca, dominadas, triceps, plancha } = PROGRESS_EXERCISES;
  for (let week = 1; week <= 10; week++) {
    const logs: [string, number | null, number][] = [[banca, BANCA_KG[week - 1] ?? 0, 8]];
    const assisted = DOMINADAS_KG[week];
    if (assisted !== undefined) logs.push([dominadas, assisted, week < 4 ? 8 : 6]);
    if (week === 2 || week === 3) logs.push([triceps, 20 + week * 2.5, 12]);
    if (week === 2) logs.push([plancha, null, 50]);
    add(week, day(week, 0), 'Torso A', logs);
    if (week >= 6) add(week, day(week, 3), 'Pierna A', []);
  }
  await putRows(page, 'workouts', workouts);
  await putRows(page, 'sets', sets);
  await putRows(page, 'painEntries', pain);
}

/** True once the canvas of the chart has painted pixels (uPlot draws after mounting). */
export async function chartIsDrawn(page: Page): Promise<boolean> {
  return page
    .locator('canvas')
    .first()
    .evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d');
      if (!ctx || canvas.width === 0) return false;
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 0) return true;
      return false;
    });
}
