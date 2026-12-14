import 'fake-indexeddb/auto';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixedClock, type ID, type LocalDate } from '@/shared/kernel';
import { createTestServices, closeTestDatabases, lastTestDatabase, renderRoute } from './test-app';
import { putManualDeload } from './test-backup';
import { closeDay, movableClock, start, type Env, type Logged } from './test-sessions';

// The deload on "Hoy" (spec 011 §6.1 to §6.6, plan §6.5, T19) with the real modules, the seed and
// IndexedDB in memory. The program starts on Monday 4-jan-2027, so week N of the program is ISO
// week N of 2027, and "Hoy" opens on Monday 1-feb-2027 (week 5, Torso A). S1 to S4 are the weeks
// of 4, 11, 18 and 25 January; Full body A (with Press de banca) falls on Monday in weeks 1 and 3
// and on Wednesday in weeks 2 and 4.

const BENCH = '01a1e960-d60b-70b0-9bc5-86e186b54b58' as ID; // Press de banca con barra (isPrimary)
const FULL_BODY_A = ['2027-01-04', '2027-01-13', '2027-01-18', '2027-01-27'];
const FEB_1 = '2027-02-01' as LocalDate;

const STALLED =
  'Llevas 3 semanas sin progresar en los ejercicios principales. Una semana de descarga te ayuda a recuperarte.';
const PAIN =
  'Tu espalda pasó tu umbral en las 2 últimas sesiones. Una semana de descarga baja la carga mientras mejora.';
const BOTH =
  'Llevas 3 semanas sin progresar y tu espalda pasó tu umbral en las 2 últimas sesiones. Una semana de descarga te ayuda a recuperarte.';
const MANUAL =
  'Descarga hasta el domingo 7 de febrero: la mitad de las series, el mismo peso y RIR 4.';
const START_BUTTON = 'Hacer una semana de descarga';

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await closeTestDatabases();
});

/** Seeded on Monday 4-jan-2027; "Hoy" opens on `page` at 08:00. */
async function setup(page: string = FEB_1): Promise<Env> {
  const time = movableClock('2027-01-04T08:00:00-06:00');
  const services = createTestServices({
    clock: fixedClock(`${page}T08:00:00-06:00`),
    seedClock: time.clock,
  });
  await services.ready;
  return { services, time };
}

const twoSets = (set: Logged): Logged[] => [set, set];

/** AC-5: the same best set of Press de banca (60 kg × 8) in S1 to S4; pain levels per session. */
async function stalled(env: Env, levels = [0, 0, 0, 0]) {
  for (const [i, day] of FULL_BODY_A.entries()) {
    await closeDay(env, day, { [BENCH]: twoSets([60, 8, 1]) }, { level: levels[i] ?? 0 });
  }
}

/** AC-13: the 2 last sessions closed with pain 5 and 4 (threshold 3), with progress. */
async function painful(env: Env) {
  await closeDay(env, '2027-01-18', { [BENCH]: twoSets([60, 8, 1]) }, { level: 5 });
  await closeDay(env, '2027-01-27', { [BENCH]: twoSets([60, 9, 1]) }, { level: 4 });
}

async function activate(env: Env, on: LocalDate = FEB_1) {
  const started = await env.services.progression.startManualDeload(on);
  if (!started.ok) throw new Error(started.error.code);
}

async function openToday(env: Env) {
  await renderRoute('/', env.services);
  return screen.findByRole('region', { name: /Tu sesión de hoy|Sesión en curso/ });
}

/** The deload notice: the note with a deload button (the pain notice has none). */
const deloadNotice = () =>
  screen
    .queryAllByRole('note')
    .find((note) => within(note).queryByRole('button', { name: /descarga$/ }));

const startButton = () => screen.queryByRole('button', { name: START_BUTTON });
const dialog = () => screen.getByRole('dialog');

const follows = (a: Element, b: Element) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('aviso de deload recomendado (spec §6.1)', () => {
  it('AC-5: por estancamiento, arriba de la tarjeta, con "Empezar descarga" y sin el botón del final', async () => {
    const env = await setup();
    await stalled(env);

    const card = await openToday(env);

    const notice = deloadNotice();
    expect(notice).toHaveTextContent(STALLED);
    expect(notice).toHaveAttribute('data-tone', 'neutral');
    expect(within(notice ?? card).getByRole('button')).toHaveAccessibleName('Empezar descarga');
    expect(follows(notice ?? card, card)).toBe(true);
    expect(startButton()).not.toBeInTheDocument();
  });

  it('AC-13: por dolor, debajo del aviso de dolor (P-1)', async () => {
    const env = await setup();
    await painful(env);

    const card = await openToday(env);

    const notes = screen.getAllByRole('note');
    expect(notes).toHaveLength(2);
    const [pain, deload] = notes;
    expect(pain).toHaveAttribute('data-cause');
    expect(deload).toHaveTextContent(PAIN);
    expect(follows(pain ?? card, deload ?? card)).toBe(true);
    expect(follows(deload ?? card, card)).toBe(true);
  });

  it('AC-15: con las dos causas, un solo aviso que nombra las dos', async () => {
    const env = await setup();
    await stalled(env, [0, 0, 5, 4]);

    await openToday(env);

    const notes = screen.getAllByRole('note').filter((n) => !n.hasAttribute('data-cause'));
    expect(notes).toHaveLength(1);
    expect(notes[0]).toHaveTextContent(BOTH);
  });

  it('AC-4: en la semana 15 no hay aviso ni botón; el chip "Descarga" sigue', async () => {
    const env = await setup('2027-04-12');

    const card = await openToday(env);

    expect(within(card).getByText('Descarga')).toBeInTheDocument();
    expect(deloadNotice()).toBeUndefined();
    expect(startButton()).not.toBeInTheDocument();
  });
});

describe('"Hacer una semana de descarga" (spec §6.2)', () => {
  it('sin deload ni recomendación: al final, después de "Otra sesión de esta semana"', async () => {
    const env = await setup();

    await openToday(env);

    const button = startButton();
    expect(button).toBeInTheDocument();
    const others = screen.getByRole('heading', { name: 'Otra sesión de esta semana' });
    expect(follows(others, button ?? others)).toBe(true);
    const buttons = screen.getAllByRole('button');
    expect(buttons.at(-1)).toBe(button);
    expect(deloadNotice()).toBeUndefined();
  });

  it('también en un día de descanso y fuera del programa', async () => {
    const rest = await setup('2027-02-04');
    await openToday(rest);
    expect(startButton()).toBeInTheDocument();
    cleanup();

    const before = await setup('2026-12-28');
    await openToday(before);
    expect(startButton()).toBeInTheDocument();
  });
});

describe('activar y terminar (spec §6.3, AC-16 a AC-21)', () => {
  it('AC-16: activar desde el botón del final, con confirmación; el foco va a "Terminar descarga"', async () => {
    const user = userEvent.setup();
    const env = await setup();
    const card = await openToday(env);

    await user.click(startButton() ?? card);
    const sheet = dialog();
    expect(sheet).toHaveAccessibleName('¿Empezar una semana de descarga?');
    expect(sheet).toHaveAccessibleDescription(
      'Hasta el domingo 7 de febrero, cada sesión tendrá la mitad de las series, con el mismo peso y RIR 4. Puedes terminarla antes.',
    );
    await user.click(within(sheet).getByRole('button', { name: 'Empezar descarga' }));

    await waitFor(() => {
      expect(deloadNotice()).toHaveTextContent(MANUAL);
    });
    const end = screen.getByRole('button', { name: 'Terminar descarga' });
    await waitFor(() => {
      expect(end).toHaveFocus();
    });
    expect(startButton()).not.toBeInTheDocument();
    const live = screen.getByRole('region', { name: 'Tu sesión de hoy' });
    expect(within(live).getByText('Descarga')).toBeInTheDocument();
    expect(within(live).getByText('RIR 4')).toBeInTheDocument();
    expect((await env.services.progression.getDeloadStatus(FEB_1)).manual?.from).toBe(FEB_1);
  });

  it('cancelar no cambia nada y devuelve el foco al botón que abrió el diálogo', async () => {
    const user = userEvent.setup();
    const env = await setup();
    const card = await openToday(env);

    await user.click(startButton() ?? card);
    await user.click(within(dialog()).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(startButton()).toHaveFocus();
    expect(deloadNotice()).toBeUndefined();
    expect((await env.services.progression.getDeloadStatus(FEB_1)).manual).toBeNull();
  });

  it('AC-18: el deload sigue activo al volver a abrir la app', async () => {
    const env = await setup();
    await activate(env);

    await openToday(env);

    expect(deloadNotice()).toHaveTextContent(MANUAL);
    expect(startButton()).not.toBeInTheDocument();
  });

  it('AC-20: terminar con confirmación devuelve el plan; el foco va al botón del final', async () => {
    const user = userEvent.setup();
    const env = await setup();
    await activate(env);
    const card = await openToday(env);
    expect(within(card).getByText('RIR 4')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Terminar descarga' }));
    const sheet = dialog();
    expect(sheet).toHaveAccessibleName('¿Terminar la descarga?');
    expect(sheet).toHaveAccessibleDescription(
      'Las sesiones vuelven a las series y al RIR del plan desde hoy.',
    );
    await user.click(within(sheet).getByRole('button', { name: 'Terminar descarga' }));

    await waitFor(() => {
      expect(startButton()).toHaveFocus();
    });
    expect(deloadNotice()).toBeUndefined();
    const live = screen.getByRole('region', { name: 'Tu sesión de hoy' });
    expect(within(live).queryByText('RIR 4')).not.toBeInTheDocument();
    expect((await env.services.progression.getDeloadStatus(FEB_1)).manual).toBeNull();
  });

  it('"Seguir con la descarga" no cambia nada y devuelve el foco a "Terminar descarga"', async () => {
    const user = userEvent.setup();
    const env = await setup();
    await activate(env);
    await openToday(env);

    const end = screen.getByRole('button', { name: 'Terminar descarga' });
    await user.click(end);
    await user.click(within(dialog()).getByRole('button', { name: 'Seguir con la descarga' }));

    expect(end).toHaveFocus();
    expect(deloadNotice()).toHaveTextContent(MANUAL);
  });

  it('AC-21: activar desde el aviso de recomendación lo reemplaza por el del deload activo', async () => {
    const user = userEvent.setup();
    const env = await setup();
    await painful(env);
    await openToday(env);

    await user.click(screen.getByRole('button', { name: 'Empezar descarga' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Empezar descarga' }));

    await waitFor(() => {
      expect(deloadNotice()).toHaveTextContent(MANUAL);
    });
    expect(screen.queryByText(PAIN)).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Terminar descarga' })).toHaveFocus();
    });
  });

  it('terminar en la semana 15 un manual que se solapa: sin aviso ni botón, el foco va al título "Hoy"', async () => {
    const user = userEvent.setup();
    const env = await setup('2027-04-12');
    await putManualDeload(lastTestDatabase(), '2027-04-08');
    await openToday(env);
    expect(deloadNotice()).toHaveTextContent('Descarga hasta el miércoles 14 de abril');

    await user.click(screen.getByRole('button', { name: 'Terminar descarga' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Terminar descarga' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Hoy' })).toHaveFocus();
    });
    expect(deloadNotice()).toBeUndefined();
    expect(startButton()).not.toBeInTheDocument();
  });

  it('plan §6.5: deload-already-active de otra pestaña cierra el diálogo sin mensaje', async () => {
    const user = userEvent.setup();
    const env = await setup();
    const error = vi.spyOn(console, 'error');
    const card = await openToday(env);

    await user.click(startButton() ?? card);
    await act(() => activate(env)); // the other tab
    await user.click(within(dialog()).getByRole('button', { name: 'Empezar descarga' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => {
      expect(deloadNotice()).toHaveTextContent(MANUAL);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(error).not.toHaveBeenCalled();
    // Nothing was written, so the state does not change again: the focus goes there at once.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Terminar descarga' })).toHaveFocus();
    });
  });
});

describe('estados de "Hoy" (spec §6.5)', () => {
  it('D2: sin recomendación tampoco está el botón del final', async () => {
    const env = await setup();
    await start(env, FEB_1);

    await openToday(env);

    expect(screen.getByRole('region', { name: 'Sesión en curso' })).toBeInTheDocument();
    expect(startButton()).not.toBeInTheDocument();
  });

  it('D2: con una sesión en curso no hay nada del deload', async () => {
    const env = await setup();
    await painful(env);
    await start(env, FEB_1);

    await openToday(env);

    expect(screen.getByRole('region', { name: 'Sesión en curso' })).toBeInTheDocument();
    expect(deloadNotice()).toBeUndefined();
    expect(startButton()).not.toBeInTheDocument();
  });

  it('"Hoy" no pinta hasta tener el estado de deload', async () => {
    const env = await setup();
    vi.spyOn(env.services.progression, 'getDeloadStatus').mockReturnValue(
      new Promise(() => undefined),
    );

    await renderRoute('/', env.services);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.queryByRole('region', { name: 'Tu sesión de hoy' })).not.toBeInTheDocument();
  });

  it('AC-29: un error da "Hoy" sin aviso ni botón, y se registra', async () => {
    const env = await setup();
    await painful(env);
    const boom = new Error('deload');
    vi.spyOn(env.services.progression, 'getDeloadStatus').mockRejectedValue(boom);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await openToday(env);

    expect(screen.getByRole('button', { name: 'Empezar sesión' })).toBeInTheDocument();
    expect(deloadNotice()).toBeUndefined();
    expect(startButton()).not.toBeInTheDocument();
    expect(error).toHaveBeenCalledWith(boom);
  });
});
