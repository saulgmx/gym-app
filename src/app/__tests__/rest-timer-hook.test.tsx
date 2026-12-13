import { act, render, renderHook, screen } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Exercise } from '@/modules/plan';
import type { RestSignal, RestState, SetLog, WorkoutView } from '@/modules/training';
import type { Clock, ID, Instant, LocalDate } from '@/shared/kernel';
import { useSessionStore } from '../pages/session/session-store';
import { useRestTimer } from '../pages/session/useRestTimer';

// useRestTimer (spec 009 plan §6.2, T11): a 250 ms tick that reads restTimer, returns the same
// object while nothing changed (AC-34) and reports restSignal through onSignal. byTime is true only
// on a tick; a new view, a control or coming back to the foreground read with byTime = false.
// Example data of spec 009 §4: Hack squat rests [120, 180], Patada de glúteo [60, 90]; "the 18:10
// rest" is Hack squat set 1 done at 18:10:00 (minimum 18:12:00, maximum 18:13:00).

const id = (s: string) => s as ID;

/** '18:10:00' or '18:11:24.250' → that local time on Monday 23-nov-2026 (UTC−6). */
const at = (time: string) => `2026-11-23T${time}-06:00` as Instant;

function manualClock(start: string) {
  let now = at(start);
  const clock: Clock = { now: () => now, today: () => '2026-11-23' as LocalDate };
  return {
    clock,
    set: (time: string) => {
      now = at(time);
    },
  };
}

const exercise = (name: string, restSeconds: [number, number]): Exercise => ({
  id: id(name),
  name,
  muscleGroup: 'quads',
  equipment: 'machine',
  metric: 'weight',
  lumbarRisk: 'low',
  isPrimary: false,
  restSeconds,
});

/** Hack squat and Patada, two sets each; `done` maps a set ('hack-1') to its completedAt. */
function view(done: Record<string, string> = {}): WorkoutView {
  const route: [string, [number, number]][] = [
    ['hack', [120, 180]],
    ['patada', [60, 90]],
  ];
  const sets: SetLog[] = route.flatMap(([ex]) =>
    [1, 2].map((setNumber) => {
      const setId = `${ex}-${String(setNumber)}`;
      const time = done[setId];
      return {
        id: id(setId),
        workoutId: id('w'),
        exerciseId: id(ex),
        setNumber,
        weightKg: null,
        reps: null,
        rir: null,
        done: time !== undefined,
        isExtra: false,
        ...(time === undefined ? {} : { completedAt: at(time) }),
      };
    }),
  );
  return {
    workout: {
      id: id('w'),
      templateId: id('tpl-b'),
      name: 'Full body B',
      programWeek: 2,
      date: '2026-11-23' as LocalDate,
      plannedFor: '2026-11-23' as LocalDate,
      startedAt: at('18:00:00'),
      status: 'in_progress',
      items: route.map(([ex], index) => ({
        exerciseId: id(ex),
        options: [id(ex)],
        order: index + 1,
        plannedSets: 2,
        maxSets: 3,
        repRange: [8, 12],
        targetRir: [1, 2],
      })),
    },
    sets,
    exercises: Object.fromEntries(route.map(([ex, range]) => [id(ex), exercise(ex, range)])),
  };
}

const HACK_1 = { 'hack-1': '18:10:00' };

const rest = (
  setId: string,
  phase: RestState['phase'],
  remainingSeconds: number,
  range: [number, number] = [120, 180],
): RestState => ({ setId: id(setId), phase, remainingSeconds, range });

const signal = (tones: RestSignal['tones'], announce: RestSignal['announce']): RestSignal => ({
  tones,
  announce,
});

let visibility: DocumentVisibilityState = 'visible';

function setVisibility(state: DocumentVisibilityState) {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

/** Moves the clock and lets one 250 ms tick fire. */
function tick(set: (time: string) => void, time: string) {
  set(time);
  act(() => {
    vi.advanceTimersByTime(250);
  });
}

function setup(start: string, initial: WorkoutView = view(HACK_1)) {
  const { clock, set } = manualClock(start);
  const onSignal = vi.fn<(signal: RestSignal) => void>();
  const hook = renderHook(
    ({ v, report }: { v: WorkoutView; report: (signal: RestSignal) => void }) =>
      useRestTimer(v, clock, report),
    { initialProps: { v: initial, report: onSignal } },
  );
  return { ...hook, set, onSignal, clock };
}

beforeEach(() => {
  vi.useFakeTimers();
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  useSessionStore.setState({ restAdjustment: null });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('useRestTimer: lectura y tic', () => {
  it('AC-2: al montar devuelve el descanso ("0:36" a las 18:11:24) sin tonos ni anuncios', () => {
    const { result, onSignal } = setup('18:11:24');

    expect(result.current).toEqual(rest('hack-1', 'resting', 36));
    expect(onSignal).not.toHaveBeenCalled();
  });

  it('RN-TRN-35: montar ya en "Ya puedes" no suena ni anuncia (prev = null)', () => {
    const { result, onSignal } = setup('18:12:20');

    expect(result.current).toEqual(rest('hack-1', 'ready', 40));
    expect(onSignal).not.toHaveBeenCalled();
  });

  it('AC-2: cada tic vuelve a leer el reloj', () => {
    const { result, set } = setup('18:11:24');

    tick(set, '18:11:25');

    expect(result.current).toEqual(rest('hack-1', 'resting', 35));
  });

  it('AC-34: un tic sin cambio de segundo devuelve el mismo objeto (React no redibuja)', () => {
    const { result, set } = setup('18:11:24');
    const first = result.current;

    tick(set, '18:11:24.250');

    expect(result.current).toBe(first);
  });
});

describe('useRestTimer: tonos y anuncios (RN-TRN-35)', () => {
  it('AC-12: al llegar el mínimo por el paso del tiempo, 1 tono y anuncia "ready"', () => {
    const { result, set, onSignal } = setup('18:11:59.800');

    tick(set, '18:12:00');

    expect(result.current).toEqual(rest('hack-1', 'ready', 60));
    expect(onSignal).toHaveBeenCalledTimes(1);
    expect(onSignal).toHaveBeenCalledWith(signal(1, 'ready'));
  });

  it('AC-14: al llegar el máximo por el paso del tiempo, 2 tonos, anuncia "ended" y no hay descanso', () => {
    const { result, set, onSignal } = setup('18:12:59.900');

    tick(set, '18:13:00');

    expect(result.current).toBeNull();
    expect(onSignal).toHaveBeenCalledTimes(1);
    expect(onSignal).toHaveBeenCalledWith(signal(2, 'ended'));
  });

  it('AC-12: el tono suena una sola vez: los tics siguientes en "Ya puedes" no repiten', () => {
    const { set, onSignal } = setup('18:11:59.800');

    tick(set, '18:12:00');
    tick(set, '18:12:01');
    tick(set, '18:12:02');

    expect(onSignal).toHaveBeenCalledTimes(1);
  });

  it('usa el onSignal más reciente, no el del primer render', () => {
    const { rerender, set, onSignal } = setup('18:11:59.800');
    const latest = vi.fn<(signal: RestSignal) => void>();

    rerender({ v: view(HACK_1), report: latest });
    tick(set, '18:12:00');

    expect(onSignal).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledWith(signal(1, 'ready'));
  });
});

describe('useRestTimer: controles (lee al instante, sin tono)', () => {
  it('AC-17: "+15 s" a las 18:11:00 muestra "1:15" sin esperar al tic', () => {
    const { result } = setup('18:11:00');

    act(() => {
      useSessionStore.getState().shiftRest(id('hack-1'), 15);
    });

    expect(result.current).toEqual(rest('hack-1', 'resting', 75));
  });

  it('AC-19: "−15 s" que pasa a "Ya puedes" anuncia sin tono', () => {
    const { result, onSignal } = setup('18:11:50');

    act(() => {
      useSessionStore.getState().shiftRest(id('hack-1'), -15);
    });

    expect(result.current).toEqual(rest('hack-1', 'ready', 55));
    expect(onSignal).toHaveBeenCalledTimes(1);
    expect(onSignal).toHaveBeenCalledWith(signal(0, 'ready'));
  });

  it('AC-20: "−15 s" a 0:10 del máximo termina el descanso sin tonos ni anuncio', () => {
    const { result, onSignal } = setup('18:12:50');

    act(() => {
      useSessionStore.getState().shiftRest(id('hack-1'), -15);
    });

    expect(result.current).toBeNull();
    expect(onSignal).not.toHaveBeenCalled();
  });

  it('AC-22: "Saltar" termina el descanso sin tonos ni anuncio', () => {
    const { result, onSignal } = setup('18:11:00');

    act(() => {
      useSessionStore.getState().skipRest(id('hack-1'));
    });

    expect(result.current).toBeNull();
    expect(onSignal).not.toHaveBeenCalled();
  });

  it('AC-21: "+15 s" en "Ya puedes" vuelve a "Descanso" sin tono ni anuncio', () => {
    const { result, onSignal } = setup('18:12:05');

    act(() => {
      useSessionStore.getState().shiftRest(id('hack-1'), 15);
    });

    expect(result.current).toEqual(rest('hack-1', 'resting', 10));
    expect(onSignal).not.toHaveBeenCalled();
  });
});

describe('useRestTimer: vista nueva (lee al instante, sin tono)', () => {
  it('AC-5: marcar otra serie reinicia el descanso con la nueva, sin tonos', () => {
    const { result, rerender, set, onSignal } = setup('18:11:00');

    set('18:11:00');
    rerender({ v: view({ ...HACK_1, 'patada-1': '18:11:00' }), report: onSignal });

    expect(result.current).toEqual(rest('patada-1', 'resting', 60, [60, 90]));
    expect(onSignal).not.toHaveBeenCalled();
  });

  it('una vista nueva que llega justo al pasar el mínimo anuncia sin tono (byTime = false)', () => {
    const { result, rerender, set, onSignal } = setup('18:11:59.900');

    set('18:12:00.100');
    rerender({ v: view(HACK_1), report: onSignal });

    expect(result.current).toEqual(rest('hack-1', 'ready', 60));
    expect(onSignal).toHaveBeenCalledTimes(1);
    expect(onSignal).toHaveBeenCalledWith(signal(0, 'ready'));
  });

  it('AC-6: sin series pendientes no hay descanso', () => {
    const { result } = setup(
      '18:20:00',
      view({
        'hack-1': '18:05:00',
        'hack-2': '18:10:00',
        'patada-1': '18:15:00',
        'patada-2': '18:20:00',
      }),
    );

    expect(result.current).toBeNull();
  });
});

describe('useRestTimer: segundo plano', () => {
  it('AC-26: al volver ya en "Ya puedes" muestra "0:40" y anuncia sin tono', () => {
    const { result, set, onSignal } = setup('18:10:30');

    setVisibility('hidden');
    set('18:12:20');
    act(() => {
      vi.advanceTimersByTime(110_000);
    });
    expect(onSignal).not.toHaveBeenCalled();
    setVisibility('visible');

    expect(result.current).toEqual(rest('hack-1', 'ready', 40));
    expect(onSignal).toHaveBeenCalledTimes(1);
    expect(onSignal).toHaveBeenCalledWith(signal(0, 'ready'));
  });

  it('AC-27: al volver después del máximo no hay descanso, ni tonos ni anuncio', () => {
    const { result, set, onSignal } = setup('18:10:30');

    setVisibility('hidden');
    set('18:14:00');
    act(() => {
      vi.advanceTimersByTime(210_000);
    });
    setVisibility('visible');

    expect(result.current).toBeNull();
    expect(onSignal).not.toHaveBeenCalled();
  });
});

describe('useRestTimer: intervalo', () => {
  it('plan §6.2: el intervalo solo corre con descanso y la página visible', () => {
    const { rerender, set, onSignal } = setup('18:09:00', view());
    expect(vi.getTimerCount()).toBe(0); // no rest

    set('18:10:00');
    rerender({ v: view(HACK_1), report: onSignal });
    expect(vi.getTimerCount()).toBe(1); // rest, visible

    setVisibility('hidden');
    expect(vi.getTimerCount()).toBe(0);

    setVisibility('visible');
    expect(vi.getTimerCount()).toBe(1);

    tick(set, '18:13:00'); // the maximum: the rest ends
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('useRestTimer: dato roto (spec §6.4, RN-TRN-17)', () => {
  class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
    override state = { error: null as Error | null };
    static getDerivedStateFromError(error: Error) {
      return { error };
    }
    override render() {
      return this.state.error ? <p>Error: {this.state.error.message}</p> : this.props.children;
    }
  }

  function Probe({ v, clock }: { v: WorkoutView; clock: Clock }) {
    useRestTimer(v, clock, () => undefined);
    return null;
  }

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined); // React logs caught errors
  });

  it('un ejercicio que falta en la vista llega al límite de errores al montar', () => {
    const broken = view(HACK_1);
    Reflect.deleteProperty(broken.exercises, 'hack'); // mutates the view itself

    render(
      <Boundary>
        <Probe v={broken} clock={manualClock('18:11:00').clock} />
      </Boundary>,
    );

    expect(screen.getByText(/RN-TRN-32/)).toBeInTheDocument();
  });

  it('un error en un tic también llega al límite de errores, no se queda en el intervalo', () => {
    const broken = view(HACK_1);
    const { clock, set } = manualClock('18:11:00');
    render(
      <Boundary>
        <Probe v={broken} clock={clock} />
      </Boundary>,
    );

    Reflect.deleteProperty(broken.exercises, 'hack'); // mutates the view itself
    tick(set, '18:11:01');

    expect(screen.getByText(/RN-TRN-32/)).toBeInTheDocument();
  });
});
