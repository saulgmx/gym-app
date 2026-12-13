import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { ID } from '@/shared/kernel';
import { RestTimer, type RestState } from '..';

// RestTimer (docs/modules/training.md §4, RestTimer; spec 009 §6.1, plan §6.6, T9).
// Presentation only: it gets a RestState and two callbacks. The data is spec 009 §4: Hack squat
// rests [120, 180] and Patada de glúteo en polea [60, 90].

const hackSquat: [number, number] = [120, 180];
const patada: [number, number] = [60, 90];

const rest = (
  phase: RestState['phase'],
  remainingSeconds: number,
  range: [number, number] = hackSquat,
): RestState => ({ setId: 'set-1' as ID, phase, remainingSeconds, range });

function setup(state: RestState) {
  const onShift = vi.fn();
  const onSkip = vi.fn();
  const view = render(<RestTimer rest={state} onShift={onShift} onSkip={onSkip} />);
  return { onShift, onSkip, user: userEvent.setup(), ...view };
}

const card = (name: 'Descanso' | 'Ya puedes') => screen.getByRole('group', { name });

// Roles that are live regions by default (WAI-ARIA 1.2), besides an explicit aria-live.
const LIVE_ROLES = ['status', 'alert', 'log', 'timer', 'marquee'];

describe('RestTimer: la tarjeta', () => {
  it('AC-1: "Descanso", "2:00" y "Rango 2:00–3:00", en un grupo con data-rest y data-phase', () => {
    setup(rest('resting', 120));

    const group = card('Descanso');
    expect(group).toHaveAttribute('data-rest');
    expect(group).toHaveAttribute('data-phase', 'resting');
    expect(within(group).getByText('2:00')).toBeInTheDocument();
    // U+2013 between the two times (RN-TRN-33, formatRestRange).
    expect(within(group).getByText('Rango 2:00–3:00')).toBeInTheDocument();
  });

  it('AC-3: un aislamiento muestra "1:00" y "Rango 1:00–1:30"', () => {
    setup(rest('resting', 60, patada));

    const group = card('Descanso');
    expect(within(group).getByText('1:00')).toBeInTheDocument();
    expect(within(group).getByText('Rango 1:00–1:30')).toBeInTheDocument();
  });

  it('AC-2: el tiempo sale de remainingSeconds con m:ss ("0:36")', () => {
    setup(rest('resting', 36));

    expect(within(card('Descanso')).getByText('0:36')).toBeInTheDocument();
  });

  it('AC-12: en ready el nombre es "Ya puedes", data-phase="ready" y cuenta hasta el máximo', () => {
    setup(rest('ready', 60));

    const group = card('Ya puedes');
    expect(group).toHaveAttribute('data-rest');
    expect(group).toHaveAttribute('data-phase', 'ready');
    expect(within(group).getByText('1:00')).toBeInTheDocument();
    // The range never moves: it is restSeconds without adjustments.
    expect(within(group).getByText('Rango 2:00–3:00')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Descanso' })).not.toBeInTheDocument();
  });

  it('AC-21: al volver de ready a resting el nombre y data-phase cambian con la misma tarjeta', () => {
    const { rerender, onShift, onSkip } = setup(rest('ready', 55));

    rerender(<RestTimer rest={rest('resting', 10)} onShift={onShift} onSkip={onSkip} />);

    const group = card('Descanso');
    expect(group).toHaveAttribute('data-phase', 'resting');
    expect(within(group).getByText('0:10')).toBeInTheDocument();
  });

  it('el título no es un encabezado: el h1 de la página es el ejercicio (spec 004 §6.1)', () => {
    setup(rest('resting', 120));

    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });
});

describe('RestTimer: los controles', () => {
  it('AC-29: tres botones, "−15 s" (U+2212), "+15 s" y "Saltar", con su texto como nombre y sin aria-label', () => {
    setup(rest('resting', 120));

    const buttons = within(card('Descanso')).getAllByRole('button');
    expect(buttons.map((button) => button.textContent)).toEqual(['−15 s', '+15 s', 'Saltar']);
    for (const name of ['−15 s', '+15 s', 'Saltar']) {
      const button = screen.getByRole('button', { name });
      expect(button).not.toHaveAttribute('aria-label');
      expect(button).not.toHaveAttribute('aria-labelledby');
    }
    // A hyphen-minus would read differently and break the exact name.
    expect(screen.queryByRole('button', { name: '-15 s' })).not.toBeInTheDocument();
  });

  it('AC-18: "−15 s" llama a onShift(-15) y a nada más', async () => {
    const { onShift, onSkip, user } = setup(rest('resting', 60));

    await user.click(screen.getByRole('button', { name: '−15 s' }));

    expect(onShift).toHaveBeenCalledTimes(1);
    expect(onShift).toHaveBeenCalledWith(-15);
    expect(onSkip).not.toHaveBeenCalled();
  });

  it('AC-17: "+15 s" llama a onShift(15) y a nada más', async () => {
    const { onShift, onSkip, user } = setup(rest('resting', 60));

    await user.click(screen.getByRole('button', { name: '+15 s' }));

    expect(onShift).toHaveBeenCalledTimes(1);
    expect(onShift).toHaveBeenCalledWith(15);
    expect(onSkip).not.toHaveBeenCalled();
  });

  it('AC-22: "Saltar" llama a onSkip() y a nada más, también en ready', async () => {
    const { onShift, onSkip, user } = setup(rest('ready', 40));

    await user.click(screen.getByRole('button', { name: 'Saltar' }));

    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(onShift).not.toHaveBeenCalled();
  });
});

describe('RestTimer: lector de pantalla', () => {
  it('AC-15: el tiempo no está en una región viva (solo se anuncian los cambios de fase, en app)', () => {
    setup(rest('resting', 120));

    const group = card('Descanso');
    let node: HTMLElement | null = within(group).getByText('2:00');
    while (node) {
      expect(node).not.toHaveAttribute('aria-live');
      expect(LIVE_ROLES).not.toContain(node.getAttribute('role'));
      if (node === group) break;
      node = node.parentElement;
    }
    // Nor anywhere else inside the card.
    expect(group.querySelector('[aria-live]')).toBeNull();
    for (const role of LIVE_ROLES) {
      expect(within(group).queryByRole(role)).not.toBeInTheDocument();
    }
  });
});
