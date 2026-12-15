import 'fake-indexeddb/auto';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useProgress, type ProgressionApi } from '@/modules/progression';
import type { LocalDate } from '@/shared/kernel';
import { closeTestDatabases } from './test-app';
import { closeSession, setup } from './test-sessions';

// useProgress (contract §4, plan of spec 012 §6.2) with the real modules, the seed and IndexedDB
// in memory. It lives in `app` because a module's tests may not import other modules (ADR-0008),
// and the point is that useLiveQuery follows the tables of plan, training and progressionSettings
// through their APIs. The program starts on Monday 16-nov-2026 (Full body A); week 1 is light
// in the seed (RN-PLN-31), week 2 is not.

const WEEK_2_MONDAY = '2026-11-23';
const WEEK_2_WEDNESDAY = '2026-11-25' as LocalDate;
const EMPTY = { exercises: [], defaultExerciseId: null };

afterEach(async () => {
  vi.restoreAllMocks();
  await closeTestDatabases();
});

class TestBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  override render() {
    return this.state.error ? <p role="alert">{this.state.error.message}</p> : this.props.children;
  }
}

function Screen({ progression }: { progression: ProgressionApi }) {
  const progress = useProgress(progression, WEEK_2_WEDNESDAY);
  if (progress === undefined) return <p>cargando</p>;
  return <p>{String(progress.exercises.length)} ejercicios</p>;
}

describe('useProgress', () => {
  it('undefined mientras carga; después el progreso (vacío sin sesiones)', async () => {
    const { services } = await setup();
    const { result } = renderHook(() => useProgress(services.progression, WEEK_2_WEDNESDAY));
    expect(result.current).toBeUndefined();

    await waitFor(() => {
      expect(result.current).toEqual(EMPTY);
    });
  });

  it('con otra fecha da undefined hasta tener la suya, nunca el resultado de la anterior', async () => {
    const env = await setup();
    await closeSession(env, { on: WEEK_2_MONDAY, allSets: true });
    const { result, rerender } = renderHook(
      ({ today }: { today: LocalDate }) => useProgress(env.services.progression, today),
      { initialProps: { today: WEEK_2_WEDNESDAY } },
    );
    await waitFor(() => {
      expect(result.current?.exercises.length).toBeGreaterThan(0);
    });

    rerender({ today: '2026-11-26' as LocalDate });

    expect(result.current).toBeUndefined();
    await waitFor(() => {
      expect(result.current?.exercises.length).toBeGreaterThan(0);
    });
  });

  it('AC-34: se actualiza sola al cerrar una sesión en otra pestaña', async () => {
    const env = await setup();
    const { result } = renderHook(() => useProgress(env.services.progression, WEEK_2_WEDNESDAY));
    await waitFor(() => {
      expect(result.current).toEqual(EMPTY);
    });

    // The same database through another set of calls, as another tab writes it.
    const closed = await closeSession(env, { on: WEEK_2_MONDAY, allSets: true });

    await waitFor(() => {
      expect(result.current?.exercises.length).toBeGreaterThan(0);
    });
    const first = result.current?.exercises[0]?.weeks;
    expect(first).toEqual([expect.objectContaining({ week: 2, workoutId: closed.id })]);
    expect(result.current?.defaultExerciseId).not.toBeNull();
  });

  it('RN-PRG-25: se actualiza al activar un deload manual (la semana pasa a ligera)', async () => {
    const env = await setup();
    await closeSession(env, { on: WEEK_2_MONDAY, allSets: true });
    const { result } = renderHook(() => useProgress(env.services.progression, WEEK_2_WEDNESDAY));
    await waitFor(() => {
      expect(result.current?.exercises[0]?.weeks[0]).toMatchObject({ week: 2, light: false });
    });

    const started = await env.services.progression.startManualDeload(WEEK_2_WEDNESDAY);
    expect(started.ok).toBe(true);

    await waitFor(() => {
      expect(result.current?.exercises[0]?.weeks[0]).toMatchObject({ week: 2, light: true });
    });
  });

  it('AC-36: un error se lanza en el render y lo captura el boundary', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined); // React logs caught errors
    const { services } = await setup();
    const failing: ProgressionApi = {
      ...services.progression,
      getProgress: () => Promise.reject(new Error('disk failure')),
    };

    render(
      <TestBoundary>
        <Screen progression={failing} />
      </TestBoundary>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('disk failure');
  });
});
