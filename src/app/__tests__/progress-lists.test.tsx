import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { ID } from '@/shared/kernel';
import { PainSessionList, type PainRow } from '../pages/progress/PainSessionList';
import { ProgressEmpty } from '../pages/progress/ProgressEmpty';
import { WeekList, type WeekRow } from '../pages/progress/WeekList';

// The leaves of "Progreso" (spec 012 §6.2 to §6.4, plan §6.4, T21): presentation only. They get
// the texts already formatted; the page and the panels own the data, the hooks and the clock.

/** Inside a router, since the leaves render <Link>. */
function renderInRouter(ui: ReactNode) {
  const router = createMemoryRouter([{ path: '*', element: ui }], {
    initialEntries: ['/progreso'],
  });
  render(<RouterProvider router={router} />);
}

const WEEKS: WeekRow[] = [
  { week: 10, title: 'Semana 10', date: 'Vie 12 mar', light: false, value: '50 kg × 8' },
  { week: 9, title: 'Semana 9', date: 'Lun 1 mar', light: true, value: '40 kg × 8' },
  { week: 2, title: 'Semana 2', date: 'Mié 13 ene', light: false, value: '40 kg × 8' },
];

const PAIN: PainRow[] = [
  {
    workoutId: 'w2' as ID,
    name: 'Upper',
    date: 'Sáb 12 dic',
    level: 2,
    warn: false,
  },
  {
    workoutId: 'w1' as ID,
    name: 'Lower',
    date: 'Vie 11 dic',
    level: 5,
    warn: true,
  },
];

describe('ProgressEmpty', () => {
  it('AC-1: título, texto y el enlace "Ir a Hoy" a "/"', () => {
    renderInRouter(<ProgressEmpty />);

    expect(
      screen.getByRole('heading', { level: 2, name: 'Aún no hay series guardadas' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Cuando cierres tu primera sesión, aquí verás la mejor serie de cada ejercicio por semana y tu dolor lumbar por sesión.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Hoy' })).toHaveAttribute('href', '/');
  });

  it('AC-1: sin pestañas ni otros controles', () => {
    renderInRouter(<ProgressEmpty />);

    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});

describe('WeekList', () => {
  it('spec §6.2: un h2 "Por semana" y una fila por semana, en el orden recibido', () => {
    renderInRouter(<WeekList rows={WEEKS} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Por semana' })).toBeInTheDocument();
    const rows = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Semana 10');
    expect(rows[1]).toHaveTextContent('Semana 9');
    expect(rows[2]).toHaveTextContent('Semana 2');
  });

  it('spec §6.2: cada fila con el título, la fecha y la mejor serie en elementos propios', () => {
    renderInRouter(<WeekList rows={WEEKS} />);

    const [row] = within(screen.getByRole('list')).getAllByRole('listitem');
    if (!row) throw new Error('no row');
    expect(within(row).getByText('Semana 10')).toBeInTheDocument();
    expect(within(row).getByText('Vie 12 mar')).toBeInTheDocument();
    expect(within(row).getByText('50 kg × 8')).toBeInTheDocument();
    // Read in order, with spaces between the parts.
    expect(row.textContent.replace(/\s+/g, ' ').trim()).toBe('Semana 10 Vie 12 mar 50 kg × 8');
  });

  it('AC-17: "· ligera" después de la fecha, solo en las semanas ligeras', () => {
    renderInRouter(<WeekList rows={WEEKS} />);

    const rows = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent.includes('· ligera'))).toEqual([false, true, false]);
    expect(rows[1]?.textContent.replace(/\s+/g, ' ').trim()).toBe(
      'Semana 9 Lun 1 mar · ligera 40 kg × 8',
    );
  });

  it('spec §6.2: la última semana (la primera fila) marcada con data-latest', () => {
    renderInRouter(<WeekList rows={WEEKS} />);

    const rows = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(rows.map((row) => row.hasAttribute('data-latest'))).toEqual([true, false, false]);
  });

  it('spec §6.2: no es interactiva', () => {
    renderInRouter(<WeekList rows={WEEKS} />);

    expect(screen.getByRole('list')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('PainSessionList', () => {
  it('spec §6.3: un h2 "Por sesión" y una fila por sesión, en el orden recibido', () => {
    renderInRouter(<PainSessionList rows={PAIN} />);

    expect(screen.getByRole('heading', { level: 2, name: 'Por sesión' })).toBeInTheDocument();
    const rows = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
  });

  it('AC-5 y AC-30: cada fila es un enlace a su sesión; su nombre es el texto visible con separadores ocultos (WCAG 2.5.3)', () => {
    renderInRouter(<PainSessionList rows={PAIN} />);

    const first = screen.getByRole('link', {
      name: 'Upper, Sáb 12 dic, dolor 2 de 10',
    });
    expect(first).toHaveAttribute('href', '/historial/w2');
    expect(screen.getByRole('link', { name: 'Lower, Vie 11 dic, dolor 5 de 10' })).toHaveAttribute(
      'href',
      '/historial/w1',
    );
  });

  it('AC-32: sin aria-label; los separadores ", ", ", dolor" y " de 10" solo se oyen', () => {
    renderInRouter(<PainSessionList rows={PAIN} />);

    const link = screen.getByRole('link', { name: /^Upper,/ });
    expect(link).not.toHaveAttribute('aria-label');
    const hidden = [...link.querySelectorAll('.visually-hidden')].map((el) => el.textContent);
    expect(hidden).toEqual([', ', ', dolor', ' de 10']);
  });

  it('AC-30: el nombre, la fecha y el chip con el nivel se ven en la fila', () => {
    renderInRouter(<PainSessionList rows={PAIN} />);

    const link = screen.getByRole('link', { name: /^Upper,/ });
    expect(within(link).getByText('Upper')).toBeInTheDocument();
    expect(within(link).getByText('Sáb 12 dic')).toBeInTheDocument();
    expect(within(link).getByText('2')).toHaveAttribute('data-level', '2');
  });

  it('AC-26: el chip ámbar desde 4 lleva data-warn; los demás no', () => {
    renderInRouter(<PainSessionList rows={PAIN} />);

    const low = within(screen.getByRole('link', { name: /^Upper,/ })).getByText('2');
    const high = within(screen.getByRole('link', { name: /^Lower,/ })).getByText('5');
    expect(low).not.toHaveAttribute('data-warn');
    expect(high).toHaveAttribute('data-warn');
    expect(high).toHaveAttribute('data-level', '5');
  });

  it('AC-25: al final, "Ver todas en Historial", que lleva a /historial', () => {
    renderInRouter(<PainSessionList rows={PAIN} />);

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(3);
    const last = links.at(-1);
    expect(last).toHaveAccessibleName('Ver todas en Historial');
    expect(last).toHaveAttribute('href', '/historial');
    // Outside the list: it is not a session.
    expect(within(screen.getByRole('list')).queryByText('Ver todas en Historial')).toBeNull();
  });
});
