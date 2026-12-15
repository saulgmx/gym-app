import 'fake-indexeddb/auto';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HealthApi } from '@/modules/health';
import type { TrainingApi } from '@/modules/training';
import type { ID } from '@/shared/kernel';
import { usePainSessions, type PainSession } from '../pages/progress/hooks';
import { closeTestDatabases } from './test-app';
import { closeSession, setup } from './test-sessions';

// usePainSessions (spec 012 plan §6.2): the last 12 pain entries with the name of their session,
// with the real modules over IndexedDB in memory. The program starts on Monday 16-nov-2026:
// Full body A on Mondays, Full body B on Wednesdays.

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

const rows = (sessions: PainSession[] | undefined) =>
  sessions?.map(({ entry, name }) => ({ workoutId: entry.workoutId, level: entry.level, name }));

describe('usePainSessions', () => {
  it('AC-30: cada entrada con el nombre de su sesión, de la más reciente a la más antigua', async () => {
    const env = await setup();
    const monday = await closeSession(env, { on: '2026-11-16', level: 2 });
    const wednesday = await closeSession(env, { on: '2026-11-18', level: 5 });

    const { result } = renderHook(() =>
      usePainSessions(env.services.health, env.services.training),
    );

    expect(result.current).toBeUndefined();
    await waitFor(() => {
      expect(rows(result.current)).toEqual([
        { workoutId: wednesday.id, level: 5, name: 'Full body B' },
        { workoutId: monday.id, level: 2, name: 'Full body A' },
      ]);
    });
  });

  it('spec §6.1: mientras carga da undefined, nunca una lista vacía', async () => {
    const env = await setup();
    await closeSession(env, { on: '2026-11-16', level: 2 });
    const seen: (number | undefined)[] = [];

    const { result } = renderHook(() => {
      const sessions = usePainSessions(env.services.health, env.services.training);
      seen.push(sessions?.length);
      return sessions;
    });

    await waitFor(() => {
      expect(result.current).toHaveLength(1);
    });
    expect(seen).not.toContain(0);
  });

  it('AC-25: como mucho 12', async () => {
    const env = await setup();
    const days = ['2026-11-16', '2026-11-18', '2026-11-20', '2026-11-23', '2026-11-25'];
    const weeks = ['2026-11-30', '2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09'];
    const more = ['2026-12-11', '2026-12-14', '2026-12-15']; // block 2: Mon, Tue
    for (const on of [...days, ...weeks, ...more]) await closeSession(env, { on });

    const { result } = renderHook(() =>
      usePainSessions(env.services.health, env.services.training),
    );

    await waitFor(() => {
      expect(result.current).toHaveLength(12);
    });
    expect(result.current?.[0]?.entry.date).toBe('2026-12-15');
  });

  it('spec §7: un workout que ya no existe da la fila con "Sesión"', async () => {
    const env = await setup();
    const closed = await closeSession(env, { on: '2026-11-16', level: 3 });
    const training: Pick<TrainingApi, 'getWorkout'> = {
      getWorkout: (id: ID) =>
        id === closed.id ? Promise.resolve(undefined) : env.services.training.getWorkout(id),
    };

    const { result } = renderHook(() => usePainSessions(env.services.health, training));

    await waitFor(() => {
      expect(rows(result.current)).toEqual([{ workoutId: closed.id, level: 3, name: 'Sesión' }]);
    });
  });

  it('AC-34: se actualiza al cerrar otra sesión', async () => {
    const env = await setup();
    await closeSession(env, { on: '2026-11-16', level: 2 });
    const { result } = renderHook(() =>
      usePainSessions(env.services.health, env.services.training),
    );
    await waitFor(() => {
      expect(result.current).toHaveLength(1);
    });

    await closeSession(env, { on: '2026-11-18', level: 4 });

    await waitFor(() => {
      expect(result.current?.map((s) => s.name)).toEqual(['Full body B', 'Full body A']);
    });
  });

  it('AC-36: un error al leer el dolor se lanza en el render', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined); // React logs caught errors
    const { services } = await setup();
    const health: HealthApi = {
      ...services.health,
      getRecentPain: () => Promise.reject(new Error('disk failure')),
    };

    render(
      <TestBoundary>
        <Probe health={health} training={services.training} />
      </TestBoundary>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('disk failure');
  });

  it('AC-36: un error al leer un workout se lanza en el render', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const env = await setup();
    await closeSession(env, { on: '2026-11-16' });
    const training = { getWorkout: () => Promise.reject(new Error('workout failure')) };

    render(
      <TestBoundary>
        <Probe health={env.services.health} training={training} />
      </TestBoundary>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('workout failure');
  });
});

function Probe({
  health,
  training,
}: {
  health: HealthApi;
  training: Pick<TrainingApi, 'getWorkout'>;
}) {
  const sessions = usePainSessions(health, training);
  return <p>{sessions === undefined ? 'cargando' : String(sessions.length)}</p>;
}
