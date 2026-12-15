import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeTestDatabases, renderRoute, tapToNavigate } from './test-app';

// Spec 000 AC-22, AC-24, AC-25 and §6 (empty pages, document titles), on the real route table.
// Spec 006 AC-1 to AC-3 (Historial) and spec 007 AC-1 and AC-2 (Ajustes).

// jsdom has no canvas nor matchMedia, which uPlot needs on import: Chart is replaced (spec 012
// plan §6.3), as in progress-page.test.tsx.
vi.mock('@/shared/ui/Chart', () => ({ Chart: () => null }));

// Pages read AppContext, so routes render with real test services (spec 001 plan §6.11).
const renderAt = (path: string) => renderRoute(path);

afterEach(async () => {
  await closeTestDatabases();
});

const tabBar = () => screen.queryByRole('navigation', { name: 'Principal' });

describe('app router', () => {
  beforeEach(() => {
    // Same static title as index.html, so page titles must replace it.
    document.head.innerHTML = '<title>Gym</title>';
  });

  it('shows Hoy with the TabBar at /', async () => {
    await renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Hoy' })).toBeInTheDocument();
    expect(tabBar()).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Hoy' })).toHaveAttribute('aria-current', 'page');
  });

  it('AC-22: tapping Progreso navigates to /progreso and marks only that tab as current', async () => {
    const router = await renderAt('/');
    // Wait for Hoy to finish loading: a click while its content is still suspended on use(ready)
    // leaves the navigation pending inside the click's act.
    await screen.findByRole('list', { name: 'Semana' });
    await tapToNavigate(userEvent.setup(), screen.getByRole('link', { name: 'Progreso' }));

    expect(router.state.location.pathname).toBe('/progreso');
    expect(screen.getByRole('heading', { level: 1, name: 'Progreso' })).toBeInTheDocument();
    // The page loads apart (spec 012 plan §6.3): its text arrives after the chunk.
    expect(await screen.findByText('Aún no hay series guardadas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Progreso' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Hoy' })).not.toHaveAttribute('aria-current');
  });

  it('spec 007 AC-1: four tabs in order, Hoy, Historial, Progreso and Ajustes, with decorative icons', async () => {
    await renderAt('/');
    const bar = tabBar();
    if (!bar) throw new Error('no TabBar');

    const links = within(bar).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['Hoy', 'Historial', 'Progreso', 'Ajustes']);
    for (const link of links) {
      expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('spec 007 AC-2: tapping Ajustes navigates to /ajustes and marks only that tab', async () => {
    const router = await renderAt('/');
    await screen.findByRole('list', { name: 'Semana' });
    await tapToNavigate(userEvent.setup(), screen.getByRole('link', { name: 'Ajustes' }));

    expect(router.state.location.pathname).toBe('/ajustes');
    expect(screen.getByRole('heading', { level: 1, name: 'Ajustes' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ajustes' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Hoy' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Progreso' })).not.toHaveAttribute('aria-current');
  });

  it('spec 006 AC-2: tapping Historial navigates to /historial and marks only that tab', async () => {
    const router = await renderAt('/');
    await screen.findByRole('list', { name: 'Semana' });
    await tapToNavigate(userEvent.setup(), screen.getByRole('link', { name: 'Historial' }));

    expect(router.state.location.pathname).toBe('/historial');
    expect(await screen.findByRole('heading', { level: 1, name: 'Historial' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Historial' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Hoy' })).not.toHaveAttribute('aria-current');
  });

  it('spec 006 AC-3: on a session detail, Historial stays the current tab', async () => {
    await renderAt('/historial/w1');

    expect(screen.getByRole('link', { name: 'Historial' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Hoy' })).not.toHaveAttribute('aria-current');
  });

  it('AC-24: /sesion/:workoutId/:exerciseIndex shows the session page without TabBar', async () => {
    await renderAt('/sesion/w1/0');
    // w1 does not exist, so the page says so (spec 002 AC-28).
    expect(await screen.findByRole('heading', { level: 1, name: 'Sesión' })).toBeInTheDocument();
    expect(screen.getByText('Esta sesión ya no está disponible.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a Hoy' })).toHaveAttribute('href', '/');
    expect(tabBar()).not.toBeInTheDocument();
  });

  it('AC-24: /sesion/:workoutId/cierre shows the close page, not an exercise index', async () => {
    await renderAt('/sesion/w1/cierre');
    // Since spec 005 the page reads the workout first (w1 does not exist: AC-29).
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cierre de sesión' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sesión' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver a Hoy' })).toHaveAttribute('href', '/');
    expect(tabBar()).not.toBeInTheDocument();
  });

  it('AC-25: an unknown route redirects to /', async () => {
    const router = await renderAt('/no-existe');
    expect(await screen.findByRole('heading', { level: 1, name: 'Hoy' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(router.state.historyAction).toBe('REPLACE');
  });

  it.each([
    ['/', 'Hoy · Gym'],
    ['/progreso', 'Progreso · Gym'],
    ['/historial', 'Historial · Gym'],
    ['/ajustes', 'Ajustes · Gym'], // spec 007 AC-2
    ['/sesion/w1/0', 'Sesión · Gym'],
    ['/sesion/w1', 'Sesión · Gym'], // "Continuar sesión" (spec 002 plan §6.7)
    ['/sesion/w1/cierre', 'Cierre de sesión · Gym'],
  ])('%s sets the document title to "%s"', async (path, title) => {
    await renderAt(path);
    expect(document.title).toBe(title);
  });
});
