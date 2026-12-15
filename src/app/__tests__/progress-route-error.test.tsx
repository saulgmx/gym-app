import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GENERIC_ERROR_MESSAGE } from '../errors/messages';
import { closeTestDatabases, renderRoute } from './test-app';

// Spec 012 plan §6.3 (T18): if the "Progreso" chunk cannot be downloaded (offline without
// precache, or a deploy that removed the old chunk), the import() rejects and the route's error
// boundary shows ErrorFallback, as any read error (AC-36). Its own file: React.lazy keeps the
// rejection for the whole file.

vi.mock('../pages/progress/ProgressPage', () =>
  Promise.reject(new Error('Failed to fetch dynamically imported module')),
);

afterEach(async () => {
  await closeTestDatabases();
});

describe('ruta progreso con React.lazy', () => {
  it('un import() que rechaza llega a ErrorFallback', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await renderRoute('/progreso');

    expect(await screen.findByRole('alert')).toHaveTextContent(GENERIC_ERROR_MESSAGE);
    expect(screen.getByRole('button', { name: 'Recargar' })).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
