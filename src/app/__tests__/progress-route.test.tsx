import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeTestDatabases, renderRoute } from './test-app';

// Spec 012 plan §6.3 and §6.4 (T18): "Progreso" loads apart with React.lazy, so uPlot stays out of
// the initial bundle (AC-31). While its chunk downloads, the Suspense fallback shows only the
// heading (spec §6.1, "Cargando"). The chunk is held behind a gate. React.lazy keeps the first
// result for the whole file, so the rejected import has its own file (progress-route-error).

const gate = vi.hoisted(() => {
  const opener: { resolve?: (value: undefined) => void } = {};
  const promise = new Promise<undefined>((resolve) => {
    opener.resolve = resolve;
  });
  return {
    promise,
    open: () => {
      opener.resolve?.(undefined);
    },
  };
});

// jsdom has no canvas nor matchMedia, which uPlot needs on import: Chart is replaced (spec 012
// plan §6.3), as in progress-page.test.tsx.
vi.mock('@/shared/ui/Chart', () => ({ Chart: () => null }));

vi.mock('../pages/progress/ProgressPage', async (importOriginal) => {
  await gate.promise;
  return importOriginal();
});

beforeEach(() => {
  document.head.innerHTML = '<title>Gym</title>';
});

afterEach(async () => {
  await closeTestDatabases();
});

describe('ruta progreso con React.lazy', () => {
  it('primero el fallback (solo el h1 y el título), luego la página', async () => {
    await renderRoute('/progreso');

    expect(screen.getByRole('heading', { level: 1, name: 'Progreso' })).toBeInTheDocument();
    expect(document.title).toBe('Progreso · Gym');
    expect(screen.queryByText('Aún no hay series guardadas')).not.toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Principal' })).toBeInTheDocument();

    await act(async () => {
      gate.open();
      await gate.promise;
    });

    expect(await screen.findByText('Aún no hay series guardadas')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.title).toBe('Progreso · Gym');
  });
});
