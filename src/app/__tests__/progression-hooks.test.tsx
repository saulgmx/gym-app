import 'fake-indexeddb/auto';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RedFlag } from '@/modules/health';
import { createProgression, useSuggestion, useSuggestions } from '@/modules/progression';
import type { ID, LocalDate } from '@/shared/kernel';
import { closeTestDatabases, lastTestDatabase } from './test-app';
import { setup } from './test-sessions';

// Hooks of `progression` (contract §4, plan of spec 010 §6.2, spec §6.4) with the real modules,
// the seed and IndexedDB in memory. They live in `app` because a module's tests may not import
// other modules (ADR-0008), and the point is that useLiveQuery follows the tables of training and
// health through their APIs. 2026-11-16 is a Monday: Full body A, block 1.

const BENCH = '01a1e960-d60b-70b0-9bc5-86e186b54b58' as ID; // Press de banca con barra
const PRESS = '01a1e960-d600-7682-9716-3d427c486ef8' as ID; // Prensa de piernas
const MONDAY = '2026-11-16' as LocalDate;

afterEach(async () => {
  vi.restoreAllMocks();
  await closeTestDatabases();
});

async function world() {
  const ctx = await setup('2026-11-23T08:00:00-06:00');
  const { services } = ctx;
  const progression = createProgression({
    db: lastTestDatabase(),
    clock: services.clock,
    training: services.training,
    plan: services.plan,
    health: services.health,
  });
  return { ...ctx, progression };
}

type World = Awaited<ReturnType<typeof world>>;

/** Starts Full body A with Press de banca 60 kg × 10, RIR 1 on every planned set (AC-2). */
async function startWithBenchAtTop({ services, time }: World) {
  time.set('2026-11-16T18:00:00-06:00');
  const started = await services.training.startWorkout(MONDAY);
  if (!started.ok) throw new Error(started.error.code);
  const view = await services.training.getWorkoutView(started.value.id);
  for (const set of view?.sets.filter((s) => s.exerciseId === BENCH) ?? []) {
    await services.training.logSet(set.id, { weightKg: 60, reps: 10, rir: 1 });
    const marked = await services.training.toggleSetDone(set.id);
    if (!marked.ok) throw new Error(marked.error.code);
  }
  return started.value;
}

async function recordPain(
  { services, time }: World,
  workoutId: ID,
  level: number,
  redFlags: RedFlag[] = [],
) {
  time.set('2026-11-16T18:50:00-06:00');
  const recorded = await services.health.recordPain(workoutId, { level, redFlags, date: MONDAY });
  if (!recorded.ok) throw new Error(recorded.error.code);
}

async function finish({ services }: World, workoutId: ID) {
  const finished = await services.training.finishWorkout(workoutId, {});
  if (!finished.ok) throw new Error(finished.error.code);
}

/** The reads of a ProgressionApi, failing, to check that the hooks never throw (spec §6.4). */
function failing(): Parameters<typeof useSuggestion>[0] {
  const boom = () => Promise.reject(new Error('storage'));
  return {
    getSuggestion: boom,
    getSuggestions: boom,
    suggestionProvider: { getPrefill: boom },
    getDeloadStatus: boom,
    isManualDeloadActive: boom,
    startManualDeload: boom,
    endManualDeload: boom,
  };
}

describe('useSuggestion', () => {
  it('undefined mientras carga; después la sugerencia (AC-1: primera vez)', async () => {
    const w = await world();
    const { result } = renderHook(() => useSuggestion(w.progression, BENCH));
    expect(result.current).toBeUndefined();
    await waitFor(() => {
      expect(result.current?.kind).toBe('first_time');
    });
  });

  it('null con un ejercicio fuera del catálogo', async () => {
    const w = await world();
    const { result } = renderHook(() => useSuggestion(w.progression, 'no-existe' as ID));
    await waitFor(() => {
      expect(result.current).toBeNull();
    });
  });

  it('AC-17: se actualiza sola al cerrar una sesión', async () => {
    const w = await world();
    const { result } = renderHook(() => useSuggestion(w.progression, BENCH));
    await waitFor(() => {
      expect(result.current?.kind).toBe('first_time');
    });

    const workout = await startWithBenchAtTop(w);
    await recordPain(w, workout.id, 0);
    await finish(w, workout.id);

    await waitFor(() => {
      expect(result.current).toMatchObject({ kind: 'increase', targetWeightKg: 62.5 });
    });
  });

  it('se actualiza sola al registrar dolor (RN-PRG-01: nivel de alerta → blocked)', async () => {
    const w = await world();
    const first = await startWithBenchAtTop(w);
    await recordPain(w, first.id, 0);
    await finish(w, first.id);
    const { result } = renderHook(() => useSuggestion(w.progression, BENCH));
    await waitFor(() => {
      expect(result.current?.kind).toBe('increase');
    });

    // The next session's pain is recorded before closing it (RN-TRN-06): it is the latest entry.
    w.time.set('2026-11-23T18:00:00-06:00');
    const next = await w.services.training.startWorkout('2026-11-23' as LocalDate);
    if (!next.ok) throw new Error(next.error.code);
    w.time.set('2026-11-23T18:50:00-06:00');
    const recorded = await w.services.health.recordPain(next.value.id, {
      level: 7,
      redFlags: [],
      date: '2026-11-23' as LocalDate,
    });
    if (!recorded.ok) throw new Error(recorded.error.code);

    await waitFor(() => {
      expect(result.current?.kind).toBe('blocked');
    });
  });

  it('al cambiar de ejercicio nunca devuelve la sugerencia del anterior', async () => {
    const w = await world();
    const seen: [ID, ID | null | undefined][] = [];
    const { result, rerender } = renderHook(
      ({ id }: { id: ID }) => {
        const suggestion = useSuggestion(w.progression, id);
        seen.push([id, suggestion === undefined ? undefined : (suggestion?.exerciseId ?? null)]);
        return suggestion;
      },
      { initialProps: { id: BENCH } },
    );
    await waitFor(() => {
      expect(result.current?.exerciseId).toBe(BENCH);
    });

    rerender({ id: PRESS });

    await waitFor(() => {
      expect(result.current?.exerciseId).toBe(PRESS);
    });
    expect(seen.filter(([id]) => id === PRESS).map(([, got]) => got)).not.toContain(BENCH);
  });

  it('un error se registra con console.error y da null, sin lanzar', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { result } = renderHook(() => useSuggestion(failing(), BENCH));
    await waitFor(() => {
      expect(result.current).toBeNull();
    });
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ message: 'storage' }));
  });
});

describe('useSuggestions', () => {
  it('undefined mientras carga; después un Map con los del catálogo', async () => {
    const w = await world();
    const { result } = renderHook(() =>
      useSuggestions(w.progression, [BENCH, PRESS, 'no-existe' as ID]),
    );
    expect(result.current).toBeUndefined();
    await waitFor(() => {
      expect(result.current ? [...result.current.keys()] : undefined).toEqual([BENCH, PRESS]);
    });
  });

  it('AC-17: se actualiza sola al cerrar una sesión', async () => {
    const w = await world();
    const { result } = renderHook(() => useSuggestions(w.progression, [BENCH]));
    await waitFor(() => {
      expect(result.current?.get(BENCH)?.kind).toBe('first_time');
    });

    const workout = await startWithBenchAtTop(w);
    await recordPain(w, workout.id, 0);
    await finish(w, workout.id);

    await waitFor(() => {
      expect(result.current?.get(BENCH)?.kind).toBe('increase');
    });
  });

  it('con otra lista de IDs da undefined hasta tener la suya; un arreglo nuevo con los mismos IDs no vuelve a consultar', async () => {
    const w = await world();
    const spy = vi.spyOn(w.progression, 'getSuggestions');
    const seen: [string, string | undefined][] = [];
    const { result, rerender } = renderHook(
      ({ ids }: { ids: ID[] }) => {
        const map = useSuggestions(w.progression, ids);
        seen.push([ids.join(), map ? [...map.keys()].join() : undefined]);
        return map;
      },
      { initialProps: { ids: [BENCH] } },
    );
    await waitFor(() => {
      expect(result.current?.has(BENCH)).toBe(true);
    });
    rerender({ ids: [BENCH] }); // a new array, the same key
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    rerender({ ids: [PRESS] });
    await waitFor(() => {
      expect(result.current?.has(PRESS)).toBe(true);
    });
    expect(spy.mock.calls.filter(([ids]) => ids.join() === BENCH)).toHaveLength(1);
    expect(seen.filter(([ids]) => ids === PRESS).map(([, got]) => got)).not.toContain(BENCH);
  });

  it('con [] da un Map vacío sin consultar', async () => {
    const w = await world();
    const spy = vi.spyOn(w.progression, 'getSuggestions');
    const { result } = renderHook(() => useSuggestions(w.progression, []));
    await waitFor(() => {
      expect(result.current).toEqual(new Map());
    });
    expect(spy).not.toHaveBeenCalled();
  });

  it('un error se registra con console.error y da un Map vacío, sin lanzar', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { result } = renderHook(() => useSuggestions(failing(), [BENCH]));
    await waitFor(() => {
      expect(result.current).toEqual(new Map());
    });
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ message: 'storage' }));
  });
});
