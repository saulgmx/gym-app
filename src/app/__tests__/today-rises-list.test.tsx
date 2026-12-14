import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TodayRises, type Rise } from '../pages/today/TodayRises';

// "Hoy subes", the component (spec 010 §6.3, plan §6.4, T18). Presentation only: it gets the rows
// already filtered and formatted by TodayPage.

const RISES: Rise[] = [
  { name: 'Press de banca con barra', value: '62.5 kg' },
  { name: 'Dead bug', value: '9 reps' },
];

const heading = () => screen.getByRole('heading', { level: 3, name: 'Hoy subes' });

describe('TodayRises', () => {
  it('AC-21: un h3 "Hoy subes" y una lista con una fila por ejercicio, en el orden recibido', () => {
    render(<TodayRises rises={RISES} />);

    expect(heading()).toBeInTheDocument();
    const rows = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent)).toEqual([
      'Press de banca con barra, 62.5 kg',
      'Dead bug, 9 reps',
    ]);
  });

  it('spec §6.3: nombre y valor en elementos propios, con un ", " oculto a la vista entre los dos', () => {
    render(<TodayRises rises={RISES.slice(0, 1)} />);

    const [row] = within(screen.getByRole('list')).getAllByRole('listitem');
    if (!row) throw new Error('no row');
    expect(within(row).getByText('Press de banca con barra')).toBeInTheDocument();
    expect(within(row).getByText('62.5 kg')).toBeInTheDocument();
    const separator = [...row.querySelectorAll('*')].find((el) => el.textContent === ', ');
    expect(separator).toHaveClass('visually-hidden');
  });

  it('spec §6.3: la flecha del título es decorativa (aria-hidden) y no entra en el nombre', () => {
    render(<TodayRises rises={RISES} />);

    const hidden = heading().querySelectorAll('[aria-hidden="true"]');
    expect(hidden).toHaveLength(1);
    expect(hidden[0]?.textContent).toBe('↑');
    expect(heading()).toHaveAccessibleName('Hoy subes');
  });

  it('sin enlaces ni botones: no lleva a ningún lado en v1', () => {
    render(<TodayRises rises={RISES} />);

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('AC-22: con la lista vacía no pinta nada', () => {
    const { container } = render(<TodayRises rises={[]} />);

    expect(container).toBeEmptyDOMElement();
  });
});
