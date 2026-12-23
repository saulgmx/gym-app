import 'fake-indexeddb/auto';
import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ID } from '@/shared/kernel';
import { closeTestDatabases, renderRoute } from './test-app';
import { closeDay, closeSession, setup, start, type Env, type Logged } from './test-sessions';

// "Hoy subes" on "Hoy" (spec 010 §6.3, AC-21 to AC-24; plan §6.4) with the real modules, the seed
// and IndexedDB in memory. Week 3 from Monday 2026-11-30: Mon Full body A, Tue cardio, Wed Full
// body B, Thu rest, Fri Full body A. The history is closed on Monday and "Hoy" opens on Friday.
// Full body A in template order: Prensa de piernas, Press de banca con barra, Dominadas, Curl
// femoral, Elevaciones laterales, Curl con barra Z, Dead bug.

const BENCH = '01a1e960-d60b-70b0-9bc5-86e186b54b58' as ID; // Press de banca con barra
const PRESS = '01a1e960-d600-7682-9716-3d427c486ef8' as ID; // Prensa de piernas
const PULL_UP = '01a1e960-d612-7c22-8c83-fd934b7eb862' as ID; // Dominadas
const DEAD_BUG = '01a1e960-d620-7615-bdee-02d866d61be3' as ID; // Dead bug

const LAST = '2026-11-30';
const TODAY = '2026-12-04';

afterEach(async () => {
  vi.restoreAllMocks();
  await closeTestDatabases();
});

const three = (set: Logged): Logged[] => [set, set, set];
/** 3 × 10 with 60 kg and RIR ≥ 1: Press de banca goes up to 62.5 kg (AC-2). */
const BENCH_TOP: Logged[] = [
  [60, 10, 1],
  [60, 10, 1],
  [60, 10, 2],
];

/** "Hoy" opens on `day` at 20:00, after anything closed that day. */
const atNight = (day: string) => setup(`${day}T20:00:00-06:00`);

async function openToday(env: Env) {
  await renderRoute('/', env.services);
  return screen.findByRole('region', { name: /Tu sesión de hoy|Sesión en curso/ });
}

const risesHeading = () => screen.queryByRole('heading', { level: 3, name: 'Hoy subes' });

/** The rows of "Hoy subes", once the suggestions are loaded. */
async function rows() {
  const heading = await screen.findByRole('heading', { level: 3, name: 'Hoy subes' });
  const box = heading.parentElement;
  if (!box) throw new Error('no box');
  return within(box)
    .getAllByRole('listitem')
    .map((row) => row.textContent);
}

/** Waits until the suggestions of the card would have loaded: the start button is there. */
async function settled() {
  await screen.findByRole('button', { name: 'Empezar sesión' });
  // useSuggestions answers after the other queries: let it run before asserting an absence.
  await new Promise((resolve) => setTimeout(resolve, 50));
}

describe('"Hoy subes" (AC-21, AC-22, AC-24)', () => {
  it('AC-21: las subidas de hoy, con su valor y en el orden de la sesión', async () => {
    const env = await atNight(TODAY);
    await closeDay(env, LAST, {
      [PRESS]: three([100, 12, 2]), // AC-7: 105 kg
      [BENCH]: BENCH_TOP,
      [DEAD_BUG]: [
        [null, 8, 2],
        [null, 8, 2],
      ], // AC-12: 9 reps
    });

    await openToday(env);

    expect(await rows()).toEqual([
      'Prensa de piernas, 105 kg',
      'Press de banca con barra, 62.5 kg',
      'Dead bug, 9 reps',
    ]);
  });

  it('spec 014 AC-4: con Máquina en 10 kg, la Prensa sube a 110 kg', async () => {
    const env = await atNight(TODAY);
    await closeDay(env, LAST, { [PRESS]: three([100, 12, 2]) });
    await env.services.progression.moveStep('machine', 'up');

    await openToday(env);

    expect(await rows()).toEqual(['Prensa de piernas, 110 kg']);
  });

  it('AC-21: entre los chips y "Empezar sesión", dentro de la tarjeta', async () => {
    const env = await atNight(TODAY);
    await closeDay(env, LAST, { [BENCH]: BENCH_TOP });

    const card = await openToday(env);
    await rows();

    const heading = within(card).getByRole('heading', { level: 3, name: 'Hoy subes' });
    const chips = within(card).getByText('RIR 2-3');
    const cta = within(card).getByRole('button', { name: 'Empezar sesión' });
    expect(chips.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(heading.compareDocumentPosition(cta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('AC-22: sin subidas (mantener, primera vez) no aparece', async () => {
    const env = await atNight(TODAY);
    await closeDay(env, LAST, {
      [BENCH]: [
        [60, 10, 1],
        [60, 10, 1],
        [60, 8, 1],
      ], // AC-3: hold
    });

    await openToday(env);
    await settled();

    expect(risesHeading()).not.toBeInTheDocument();
  });

  it('AC-24: Dominadas con asistencia sube a "Asist. 5 kg"', async () => {
    const env = await atNight(TODAY);
    await closeDay(env, LAST, { [PULL_UP]: three([-10, 10, 1]) });

    await openToday(env);

    expect(await rows()).toEqual(['Dominadas, Asist. 5 kg']);
  });

  it('AC-24: de 5 kg de asistencia a "Sin asistencia"', async () => {
    const env = await atNight(TODAY);
    await closeDay(env, LAST, { [PULL_UP]: three([-5, 10, 1]) });

    await openToday(env);

    expect(await rows()).toEqual(['Dominadas, Sin asistencia']);
  });

  it('AC-24: sin asistencia sube a "Lastre 2.5 kg"', async () => {
    const env = await atNight(TODAY);
    await closeDay(env, LAST, { [PULL_UP]: three([0, 10, 1]) });

    await openToday(env);

    expect(await rows()).toEqual(['Dominadas, Lastre 2.5 kg']);
  });
});

// Spec 010b: Torso A on Mondays 14-dec (week 5) and 21-dec (week 6). The row goes from 2 to 3 sets
// and Press de hombro from 1 to 2.
describe('"Hoy subes" con más series que la última vez (RN-PRG-08)', () => {
  const ROW = '01a1e960-d614-76df-870e-8f81deb86789' as ID; // Remo con mancuernas
  const SHOULDER = '01a1e960-d618-77eb-9659-2fe6af478a0d' as ID; // Press de hombro

  it('spec 010b AC-7: el remo pasa de 2 a 3 series y no aparece; el que hizo una extra, sí', async () => {
    const env = await atNight('2026-12-21');
    await closeDay(
      env,
      '2026-12-14',
      {
        [ROW]: [
          [14, 12, 2],
          [14, 12, 2],
        ],
        [SHOULDER]: [[8, 12, 2]],
      },
      { extras: { [SHOULDER]: [[8, 12, 2]] } },
    );

    await openToday(env);

    expect(await rows()).toEqual(['Press de hombro con mancuernas, 9 kg']);
  });
});

describe('"Hoy subes" se oculta (AC-23)', () => {
  it('AC-23: con una sesión en curso', async () => {
    const env = await atNight(TODAY);
    await closeDay(env, LAST, { [BENCH]: BENCH_TOP });
    await start(env, TODAY);

    const query = vi.spyOn(env.services.progression, 'getSuggestions');
    await openToday(env);
    await screen.findByRole('region', { name: 'Sesión en curso' });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(risesHeading()).not.toBeInTheDocument();
    // Plan §6.4: useSuggestions gets [] and does not query.
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ['cardio', '2026-12-01'],
    ['descanso', '2026-12-03'],
  ])('AC-23: en un día de %s', async (_kind, day) => {
    const env = await atNight(day);
    await closeDay(env, LAST, { [BENCH]: BENCH_TOP });

    const query = vi.spyOn(env.services.progression, 'getSuggestions');
    const card = await openToday(env);
    await within(card).findByRole('heading', { level: 2 });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(risesHeading()).not.toBeInTheDocument();
    // Plan §6.4: useSuggestions gets [] and does not query.
    expect(query).not.toHaveBeenCalled();
  });

  it('AC-23: con la sesión de hoy ya hecha', async () => {
    const env = await atNight(TODAY);
    await closeDay(env, LAST, { [BENCH]: BENCH_TOP });
    await closeDay(env, TODAY, { [BENCH]: three([62.5, 10, 1]) });

    const query = vi.spyOn(env.services.progression, 'getSuggestions');
    const card = await openToday(env);
    await within(card).findByRole('link', { name: 'Ver detalle' });
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(risesHeading()).not.toBeInTheDocument();
    // Plan §6.4: useSuggestions gets [] and does not query.
    expect(query).not.toHaveBeenCalled();
  });

  it('AC-23: con otra sesión cerrada hoy (RN-TRN-27)', async () => {
    const env = await atNight(TODAY);
    await closeDay(env, LAST, { [BENCH]: BENCH_TOP });
    await closeSession(env, { on: TODAY, plannedFor: '2026-12-02' }); // Full body B

    const query = vi.spyOn(env.services.progression, 'getSuggestions');
    const card = await openToday(env);
    await within(card).findByText(/^Ya entrenaste hoy/);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(risesHeading()).not.toBeInTheDocument();
    // Plan §6.4: useSuggestions gets [] and does not query.
    expect(query).not.toHaveBeenCalled();
  });
});
