import 'fake-indexeddb/auto';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrainingApi, Workout } from '@/modules/training';
import type { LocalDate } from '@/shared/kernel';
import { useSessionStore } from '../pages/session/session-store';
import type { ScreenWake } from '../wake-lock';
import {
  closeTestDatabases,
  createTestServices,
  fakeScreenWake,
  renderRoute,
  type FakeScreenWake,
} from './test-app';
import { restTicking, restTicks, spyOnRestTicks } from './rest-ticks';
import { movableClock } from './test-sessions';

// The screen stays on during a rest (spec 009 AC-35 to AC-38, plan §6.5, T12), in the session page
// with the real modules and a fake ScreenWake that counts requests and releases. Same data as
// session-rest.test.tsx: Prensa de piernas set 1 done at 18:10:00 rests until 18:13:00.

const MONDAY = '2026-11-16' as LocalDate;
const at = (time: string) => `${MONDAY}T${time}-06:00`;

let visibility: DocumentVisibilityState = 'visible';

function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

/** Lets the fake's promises settle. */
const settle = () =>
  act(async () => {
    await Promise.resolve();
  });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  spyOnRestTicks();
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  useSessionStore.setState({ restAdjustment: null });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await closeTestDatabases();
});

async function done(training: TrainingApi, workout: Workout, order: number, setNumber: number) {
  const view = await training.getWorkoutView(workout.id);
  const exerciseId = workout.items.find((i) => i.order === order)?.exerciseId;
  const set = view?.sets.find((s) => s.exerciseId === exerciseId && s.setNumber === setNumber);
  if (!set) throw new Error(`No set ${String(setNumber)} in item ${String(order)}`);
  await training.logSet(set.id, { weightKg: 60, reps: 10, rir: 3 });
  const marked = await training.toggleSetDone(set.id);
  if (!marked.ok) throw new Error(marked.error.code);
}

/** A session started at 18:00, opened on exercise 1 at `now`; `rest` marks Prensa set 1 at 18:10. */
async function session(
  screenWake: ScreenWake | null,
  { rest = true, now = '18:11:00' }: { rest?: boolean; now?: string } = {},
) {
  const time = movableClock(at('18:00:00'));
  const set = (t: string) => {
    time.set(at(t));
  };
  const services = createTestServices({ clock: time.clock, seedClock: time.clock, screenWake });
  await services.ready;
  const started = await services.training.startWorkout(MONDAY);
  if (!started.ok) throw new Error(started.error.code);
  const workout = started.value;
  if (rest) {
    set('18:10:00');
    await done(services.training, workout, 1, 1);
  }
  set(now);
  const router = await renderRoute(`/sesion/${workout.id}/1`, services);
  await screen.findByRole('heading', { level: 1 });
  if (rest) await restTicking(); // always before the maximum, 18:13:00
  await settle();
  return { services, workout, router, set, user: userEvent.setup() };
}

function tick(set: (t: string) => void, time: string) {
  set(time);
  act(() => {
    vi.advanceTimersByTime(250);
  });
}

const card = () => screen.getByRole('group', { name: 'Descanso' });

describe('pantalla encendida (AC-35 a AC-38)', () => {
  it('AC-35: con un descanso en curso se pide el Wake Lock, una sola vez aunque pase el tiempo', async () => {
    const wake = fakeScreenWake();
    const { set } = await session(wake);

    tick(set, '18:11:01');
    tick(set, '18:11:02');
    await settle();

    expect(wake.requests).toBe(1);
    expect(wake.held()).toBe(1);
  });

  it('AC-39: sin descanso no se pide', async () => {
    const wake = fakeScreenWake();
    await session(wake, { rest: false });

    expect(wake.requests).toBe(0);
  });

  it('AC-35: al marcar una serie en la página empieza el descanso y se pide', async () => {
    const wake = fakeScreenWake();
    const { services, workout, set } = await session(wake, { rest: false });

    set('18:10:00');
    const before = restTicks();
    await act(() => done(services.training, workout, 1, 1));
    await screen.findByRole('group', { name: 'Descanso' });
    await restTicking(before);
    await settle();

    expect(wake.held()).toBe(1);
  });

  it('AC-36: al terminar por tiempo se suelta', async () => {
    const wake = fakeScreenWake();
    const { set } = await session(wake, { now: '18:12:59' });

    tick(set, '18:13:00');
    await settle();

    expect(wake.releases).toBe(1);
    expect(wake.held()).toBe(0);
  });

  it('AC-36: con "Saltar" se suelta', async () => {
    const wake = fakeScreenWake();
    const { user } = await session(wake);

    await user.click(screen.getByRole('button', { name: 'Saltar' }));
    await settle();

    expect(wake.held()).toBe(0);
  });

  it('AC-36: con un "−15 s" que termina el descanso se suelta', async () => {
    const wake = fakeScreenWake();
    const { user } = await session(wake, { now: '18:12:50' });

    await user.click(screen.getByRole('button', { name: '−15 s' }));
    await settle();

    expect(wake.held()).toBe(0);
  });

  it('AC-36: al salir de la sesión activa (a "Hoy") se suelta', async () => {
    const wake = fakeScreenWake();
    const { router } = await session(wake);

    await act(() => router.navigate('/'));
    await screen.findByRole('navigation', { name: 'Principal' });
    await settle();

    expect(wake.held()).toBe(0);
  });

  it('AC-36: al ir al Cierre se suelta', async () => {
    const wake = fakeScreenWake();
    const { router, workout } = await session(wake);

    await act(() => router.navigate(`/sesion/${workout.id}/cierre`));
    await screen.findByRole('heading', { level: 1 });
    await settle();

    expect(wake.held()).toBe(0);
  });

  it('AC-37: al volver de segundo plano antes del máximo se pide otra vez', async () => {
    const wake = fakeScreenWake();
    const { set } = await session(wake, { now: '18:10:30' });

    setVisibility('hidden');
    await settle();
    expect(wake.held()).toBe(0);
    set('18:12:00');
    setVisibility('visible');
    await settle();

    expect(wake.requests).toBe(2);
    expect(wake.held()).toBe(1);
  });

  it('AC-37: al volver después del máximo no se pide', async () => {
    const wake = fakeScreenWake();
    const { set } = await session(wake, { now: '18:10:30' });

    setVisibility('hidden');
    set('18:14:00');
    setVisibility('visible');
    await settle();

    expect(wake.requests).toBe(1);
    expect(wake.held()).toBe(0);
  });

  it('AC-38: si el navegador lo rechaza, el temporizador funciona igual y sin errores', async () => {
    const { set } = await session(fakeScreenWake({ grant: 'reject' }));

    tick(set, '18:11:01');

    expect(within(card()).getByText('0:59')).toBeInTheDocument();
  });

  it('AC-38: sin la API (screenWake null), el temporizador funciona igual', async () => {
    const { set } = await session(null);

    tick(set, '18:11:01');

    expect(within(card()).getByText('0:59')).toBeInTheDocument();
  });

  it('carrera: un permiso que llega después de terminar el descanso se suelta en seguida', async () => {
    const wake: FakeScreenWake = fakeScreenWake({ grant: 'manual' });
    const { user } = await session(wake);

    await user.click(screen.getByRole('button', { name: 'Saltar' }));
    await act(async () => {
      wake.grantPending();
      await Promise.resolve();
    });

    expect(wake.held()).toBe(0);
  });
});
