import 'fake-indexeddb/auto';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Training from '@/modules/training';
import type { TrainingApi, Workout } from '@/modules/training';
import type { LocalDate } from '@/shared/kernel';
import type { AppServices } from '../context';
import { useSessionStore } from '../pages/session/session-store';
import {
  closeTestDatabases,
  createTestServices,
  fakeRestSound,
  renderRoute,
  tapToNavigate,
} from './test-app';
import { restTicking, restTicks, spyOnRestTicks } from './rest-ticks';
import { movableClock } from './test-sessions';

// The rest card in the active session (spec 009 AC-1 to AC-25, AC-34; plan §6.2 and §6.6, T12),
// with the real modules over the seed, a clock the test moves and a fake RestSound. Monday
// 2026-11-16 is Full body A: Prensa de piernas (item 1) rests [120, 180] and Curl femoral (item 4)
// [60, 90], the ranges of the spec 009 §4 example. "The 18:10 rest" is Prensa set 1 done at
// 18:10:00: minimum 18:12:00, maximum 18:13:00. Only setInterval is faked: IndexedDB and the
// router keep their real timers.

// AC-34: counts the renders of SetTable, which must not redraw on a rest tick.
const setTable = vi.hoisted(() => ({ renders: 0 }));
vi.mock('@/modules/training', async (importOriginal) => {
  const actual = await importOriginal<typeof Training>();
  function CountedSetTable(props: Parameters<typeof actual.SetTable>[0]) {
    setTable.renders++;
    return <actual.SetTable {...props} />;
  }
  return { ...actual, SetTable: CountedSetTable };
});

const MONDAY = '2026-11-16' as LocalDate;
const at = (time: string) => `${MONDAY}T${time}-06:00`;

const READY = 'Ya puedes hacer la siguiente serie.';
const ENDED = 'Descanso terminado.';

let visibility: DocumentVisibilityState = 'visible';

function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  spyOnRestTicks();
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  useSessionStore.setState({ restAdjustment: null }); // a reload starts without adjustments
  setTable.renders = 0;
});

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await closeTestDatabases();
});

/** A session started at 18:00; training and the page share the clock the test moves. */
async function withWorkout() {
  const time = movableClock(at('18:00:00'));
  const sound = fakeRestSound();
  const services = createTestServices({
    clock: time.clock,
    seedClock: time.clock,
    restSound: sound,
  });
  await services.ready;
  const result = await services.training.startWorkout(MONDAY);
  if (!result.ok) throw new Error(result.error.code);
  const set = (t: string) => {
    time.set(at(t));
  };
  return { services, workout: result.value, sound, set };
}

/** Logs and marks set `setNumber` of item `order` at the clock's time, as the API would. */
async function done(training: TrainingApi, workout: Workout, order: number, setNumber: number) {
  const view = await training.getWorkoutView(workout.id);
  const exerciseId = workout.items.find((i) => i.order === order)?.exerciseId;
  const set = view?.sets.find((s) => s.exerciseId === exerciseId && s.setNumber === setNumber);
  if (!set) throw new Error(`No set ${String(setNumber)} in item ${String(order)}`);
  await training.logSet(set.id, { weightKg: 60, reps: 10, rir: 3 });
  const marked = await training.toggleSetDone(set.id);
  if (!marked.ok) throw new Error(marked.error.code);
}

async function open(services: AppServices, workout: Workout, index = 1) {
  const router = await renderRoute(`/sesion/${workout.id}/${String(index)}`, services);
  await screen.findByRole('heading', { level: 1 });
  return { router, user: userEvent.setup() };
}

/** Moves the clock and lets one 250 ms tick fire. */
function tick(set: (t: string) => void, time: string) {
  set(time);
  act(() => {
    vi.advanceTimersByTime(250);
  });
}

const card = (name: 'Descanso' | 'Ya puedes' = 'Descanso') => screen.getByRole('group', { name });
const findCard = (name: 'Descanso' | 'Ya puedes' = 'Descanso') =>
  screen.findByRole('group', { name });
const noCard = () => {
  expect(screen.queryByRole('group', { name: 'Descanso' })).not.toBeInTheDocument();
  expect(screen.queryByRole('group', { name: 'Ya puedes' })).not.toBeInTheDocument();
};
const region = () => screen.getByRole('status');
const button = (name: '−15 s' | '+15 s' | 'Saltar') => screen.getByRole('button', { name });

/** The 18:10 rest, with the page opened at `now` (always before the maximum) and ticking. */
async function rest1810(now = '18:10:00', index = 1) {
  const session = await withWorkout();
  session.set('18:10:00');
  await done(session.services.training, session.workout, 1, 1);
  session.set(now);
  const page = await open(session.services, session.workout, index);
  await restTicking();
  return { ...session, ...page };
}

describe('arranque (RN-TRN-32)', () => {
  it('AC-1: al marcar la serie 1 en la página aparece "Descanso", "2:00" y "Rango 2:00–3:00"; el toque desbloquea el sonido', async () => {
    const { services, workout, sound, set } = await withWorkout();
    const { user } = await open(services, workout);
    noCard();
    const before = sound.unlocks;

    set('18:10:00');
    await user.type(screen.getByRole('textbox', { name: 'Serie 1, kilos' }), '60');
    await user.type(screen.getByRole('textbox', { name: 'Serie 1, repeticiones' }), '10');
    await user.type(screen.getByRole('textbox', { name: 'Serie 1, RIR' }), '3');
    await user.click(screen.getByRole('checkbox', { name: 'Serie 1 hecha' }));

    const rest = await findCard();
    expect(within(rest).getByText('2:00')).toBeInTheDocument();
    expect(within(rest).getByText('Rango 2:00–3:00')).toBeInTheDocument();
    // RN-TRN-35: the tap that marks the set creates or resumes the AudioContext (plan §6.4).
    expect(sound.unlocks).toBeGreaterThan(before);
  });

  it('plan §6.6: la tarjeta va en el pie, fuera de la navegación y encima de ella', async () => {
    await rest1810();

    const nav = screen.getByRole('navigation', { name: 'Ejercicios' });
    expect(within(nav).queryByRole('group')).not.toBeInTheDocument();
    expect(card().compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('sin series hechas no hay tarjeta, pero la región de estado ya está montada y vacía', async () => {
    const { services, workout } = await withWorkout();
    await open(services, workout);

    noCard();
    expect(region()).toHaveTextContent('');
    expect(region()).toHaveClass('visually-hidden');
  });

  it('AC-2: a las 18:11:24 muestra "0:36", y baja cada segundo', async () => {
    const { set } = await rest1810('18:11:24');
    expect(within(card()).getByText('0:36')).toBeInTheDocument();

    tick(set, '18:11:25');

    expect(within(card()).getByText('0:35')).toBeInTheDocument();
  });

  it('AC-3: un aislamiento muestra "1:00" y "Rango 1:00–1:30"', async () => {
    const { services, workout, set } = await withWorkout();
    set('18:30:00');
    await done(services.training, workout, 4, 1);
    await open(services, workout, 4);

    expect(within(card()).getByText('1:00')).toBeInTheDocument();
    expect(within(card()).getByText('Rango 1:00–1:30')).toBeInTheDocument();
  });

  it('AC-5: a las 18:11:00 marcar Curl femoral reinicia el descanso con el suyo, sin tonos', async () => {
    const { services, workout, sound, set } = await rest1810('18:11:00');

    set('18:11:00');
    await act(() => done(services.training, workout, 4, 1));

    await waitFor(() => {
      expect(within(card()).getByText('Rango 1:00–1:30')).toBeInTheDocument();
    });
    expect(within(card()).getByText('1:00')).toBeInTheDocument();
    expect(sound.played).toEqual([]);
  });

  it('AC-10: "Siguiente" pasa al ejercicio 2 y la tarjeta sigue con el mismo tiempo', async () => {
    const { user } = await rest1810('18:11:00');

    await tapToNavigate(user, screen.getByRole('link', { name: 'Siguiente' }));

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'Press de banca con barra',
    );
    expect(within(card()).getByText('1:00')).toBeInTheDocument();
  });

  it('AC-11: "Hoy" y el Cierre no muestran la tarjeta; al volver antes del máximo sigue con el tiempo correcto', async () => {
    const { router, workout, set } = await rest1810('18:11:00');

    await act(() => router.navigate('/'));
    await screen.findByRole('navigation', { name: 'Principal' });
    noCard();

    await act(() => router.navigate(`/sesion/${workout.id}/cierre`));
    await screen.findByRole('heading', { level: 1 });
    noCard();

    set('18:11:30');
    await act(() => router.navigate(`/sesion/${workout.id}/1`));
    expect(within(await findCard()).getByText('0:30')).toBeInTheDocument();
  });
});

describe('fases y aviso (RN-TRN-33, RN-TRN-35)', () => {
  it('AC-12: al llegar el mínimo, "Ya puedes" con "1:00", un tono y el anuncio', async () => {
    const { sound, set } = await rest1810('18:11:59');

    tick(set, '18:12:00');

    expect(within(card('Ya puedes')).getByText('1:00')).toBeInTheDocument();
    expect(sound.played).toEqual([1]);
    expect(region()).toHaveTextContent(READY);
  });

  it('AC-13: a las 18:12:40, "0:20"', async () => {
    await rest1810('18:12:40');

    expect(within(card('Ya puedes')).getByText('0:20')).toBeInTheDocument();
  });

  it('AC-14: al llegar el máximo, dos tonos, sin tarjeta y "Descanso terminado."', async () => {
    const { sound, set } = await rest1810('18:11:59');
    tick(set, '18:12:00');

    tick(set, '18:13:00');

    noCard();
    expect(sound.played).toEqual([1, 2]);
    expect(region()).toHaveTextContent(ENDED);
  });

  it('AC-15: mientras corre el tiempo no se anuncia nada', async () => {
    const { set } = await rest1810('18:11:00');

    tick(set, '18:11:01');
    tick(set, '18:11:02');

    expect(region()).toHaveTextContent('');
  });

  it('plan §6.6: un descanso nuevo vacía la región, para que su "Ya puedes" se vuelva a oír', async () => {
    const { services, workout, set, user } = await rest1810('18:11:59');
    tick(set, '18:12:00');
    expect(region()).toHaveTextContent(READY);
    await user.click(button('Saltar')); // no announcement

    set('18:12:30');
    const before = restTicks();
    await act(() => done(services.training, workout, 1, 2));
    await findCard();
    await restTicking(before);
    expect(region()).toHaveTextContent('');

    tick(set, '18:14:30');
    expect(region()).toHaveTextContent(READY);
  });
});

describe('controles (RN-TRN-34)', () => {
  it('AC-17: "+15 s" a las 18:11:00 muestra "1:15"', async () => {
    const { user } = await rest1810('18:11:00');

    await user.click(button('+15 s'));

    expect(within(card()).getByText('1:15')).toBeInTheDocument();
  });

  it('AC-18: "−15 s" a las 18:11:00 muestra "0:45"', async () => {
    const { user } = await rest1810('18:11:00');

    await user.click(button('−15 s'));

    expect(within(card()).getByText('0:45')).toBeInTheDocument();
  });

  it('AC-19: "−15 s" a 0:10 del mínimo pasa a "Ya puedes" con "0:55", sin tono y con anuncio', async () => {
    const { user, sound } = await rest1810('18:11:50');

    await user.click(button('−15 s'));

    expect(within(card('Ya puedes')).getByText('0:55')).toBeInTheDocument();
    expect(sound.played).toEqual([]);
    expect(region()).toHaveTextContent(READY);
  });

  it('AC-20: "−15 s" a 0:10 del máximo termina sin tonos ni anuncio', async () => {
    const { user, sound } = await rest1810('18:12:50');

    await user.click(button('−15 s'));

    noCard();
    expect(sound.played).toEqual([]);
    expect(region()).toHaveTextContent('');
  });

  it('AC-21: "+15 s" a las 18:12:05 vuelve a "Descanso" con "0:10"', async () => {
    const { user } = await rest1810('18:12:05');

    await user.click(button('+15 s'));

    expect(within(card('Descanso')).getByText('0:10')).toBeInTheDocument();
  });

  it('AC-22: "Saltar" quita la tarjeta sin tonos; el foco pasa al primer campo de la serie pendiente', async () => {
    const { user, sound } = await rest1810('18:11:00');

    await user.click(button('Saltar'));

    noCard();
    expect(sound.played).toEqual([]);
    expect(screen.getByRole('textbox', { name: 'Serie 2, kilos' })).toHaveFocus();
  });

  it('AC-22: sin series pendientes en el ejercicio, el foco pasa al primer enlace del pie', async () => {
    const { services, workout, set } = await withWorkout();
    set('18:08:00');
    await done(services.training, workout, 1, 1);
    set('18:10:00');
    await done(services.training, workout, 1, 2);
    set('18:11:00');
    const { user } = await open(services, workout, 1);
    await restTicking();

    await user.click(button('Saltar'));

    expect(screen.getByRole('link', { name: 'Siguiente' })).toHaveFocus();
  });

  it('spec §6.1: si la tarjeta desaparece por tiempo con el foco dentro, el foco no se pierde', async () => {
    const { set } = await rest1810('18:12:59');
    act(() => {
      button('Saltar').focus();
    });

    tick(set, '18:13:00');

    noCard();
    expect(screen.getByRole('textbox', { name: 'Serie 2, kilos' })).toHaveFocus();
  });

  it('spec §6.1: un blur sin destino (el que dan algunos navegadores al quitar la tarjeta) no cuenta como salir', async () => {
    const { set } = await rest1810('18:12:59');
    act(() => {
      button('Saltar').focus();
    });

    fireEvent.blur(button('Saltar'), { relatedTarget: null });
    tick(set, '18:13:00');

    expect(screen.getByRole('textbox', { name: 'Serie 2, kilos' })).toHaveFocus();
  });

  it('spec §6.1: si el foco estaba fuera de la tarjeta, no se mueve', async () => {
    const { set, user } = await rest1810('18:12:59');
    const reps = screen.getByRole('textbox', { name: 'Serie 2, repeticiones' });
    await user.click(reps);

    tick(set, '18:13:00');

    noCard();
    expect(reps).toHaveFocus();
  });

  it('AC-23: tras "Saltar", marcar la serie siguiente empieza un descanso nuevo', async () => {
    const { services, workout, set, user } = await rest1810('18:11:00');
    await user.click(button('Saltar'));

    set('18:11:30');
    await act(() => done(services.training, workout, 1, 2));

    expect(within(await findCard()).getByText('2:00')).toBeInTheDocument();
  });
});

describe('recarga y segundo plano', () => {
  it('AC-24: al abrir la página a las 18:11:00, la tarjeta está en "1:00"', async () => {
    await rest1810('18:11:00');

    expect(within(card()).getByText('1:00')).toBeInTheDocument();
  });

  it('AC-26: al volver a las 18:12:20, "Ya puedes" con "0:40", sin tono y con anuncio', async () => {
    const { set, sound } = await rest1810('18:10:30');

    setVisibility('hidden');
    set('18:12:20');
    act(() => {
      vi.advanceTimersByTime(110_000);
    });
    setVisibility('visible');

    expect(within(card('Ya puedes')).getByText('0:40')).toBeInTheDocument();
    expect(sound.played).toEqual([]);
    expect(region()).toHaveTextContent(READY);
  });

  it('AC-27: al volver a las 18:14:00 no hay tarjeta, ni tonos ni anuncio', async () => {
    const { set, sound } = await rest1810('18:10:30');

    setVisibility('hidden');
    set('18:14:00');
    act(() => {
      vi.advanceTimersByTime(210_000);
    });
    setVisibility('visible');

    noCard();
    expect(sound.played).toEqual([]);
    expect(region()).toHaveTextContent('');
  });
});

describe('rendimiento (AC-34, ADR-0006)', () => {
  it('AC-34: pasan los segundos y la tabla de series no se vuelve a dibujar', async () => {
    const { set } = await rest1810('18:11:00');
    const before = setTable.renders;

    tick(set, '18:11:01');
    tick(set, '18:11:02');
    tick(set, '18:11:03');

    expect(within(card()).getByText('0:57')).toBeInTheDocument();
    expect(setTable.renders).toBe(before);
  });
});
