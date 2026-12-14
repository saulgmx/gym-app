import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DeloadNotice } from '../pages/today/DeloadNotice';
import { DeloadStartButton } from '../pages/today/DeloadStartButton';

// The deload pieces of "Hoy" (spec 011 §6.1, §6.2, §6.6; plan §6.5; T17). Leaves: they get their
// texts and a callback; TodayPage picks the state, owns the dialog and moves the focus.

const MESSAGE =
  'Llevas 3 semanas sin progresar en los ejercicios principales. Una semana de descarga te ayuda a recuperarte.';

describe('DeloadNotice', () => {
  it('spec §6.1, §6.6: role="note" con el texto y tono neutro, sin aria-live', () => {
    render(<DeloadNotice message={MESSAGE} actionLabel="Empezar descarga" onAction={vi.fn()} />);

    const note = screen.getByRole('note');
    expect(note).toHaveAttribute('data-tone', 'neutral');
    expect(screen.getByText(MESSAGE)).toBeInTheDocument();
    expect(note).toContainElement(screen.getByText(MESSAGE));
    expect(note).not.toHaveAttribute('aria-live');
    expect(note.querySelector('[aria-live]')).toBeNull();
  });

  it('spec §6.1: un solo botón, dentro del aviso, con la etiqueta como nombre', () => {
    render(<DeloadNotice message={MESSAGE} actionLabel="Terminar descarga" onAction={vi.fn()} />);

    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName('Terminar descarga');
    expect(buttons[0]).toHaveAttribute('type', 'button');
    expect(screen.getByRole('note')).toContainElement(buttons[0] ?? null);
  });

  it('el botón llama a onAction una vez por toque', async () => {
    const onAction = vi.fn();
    render(<DeloadNotice message={MESSAGE} actionLabel="Empezar descarga" onAction={onAction} />);

    await userEvent.click(screen.getByRole('button', { name: 'Empezar descarga' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('plan §6.5: buttonRef apunta al botón, para devolverle el foco al cerrar el diálogo', () => {
    const ref = createRef<HTMLButtonElement>();
    render(
      <DeloadNotice
        message={MESSAGE}
        actionLabel="Empezar descarga"
        onAction={vi.fn()}
        buttonRef={ref}
      />,
    );

    expect(ref.current).toBe(screen.getByRole('button', { name: 'Empezar descarga' }));
  });
});

describe('DeloadStartButton', () => {
  it('spec §6.2: un botón "Hacer una semana de descarga", fuera de cualquier aviso', () => {
    render(<DeloadStartButton onAction={vi.fn()} />);

    const button = screen.getByRole('button', { name: 'Hacer una semana de descarga' });
    expect(button).toHaveAttribute('type', 'button');
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(document.querySelector('[aria-live]')).toBeNull();
  });

  it('el botón llama a onAction una vez por toque', async () => {
    const onAction = vi.fn();
    render(<DeloadStartButton onAction={onAction} />);

    await userEvent.click(screen.getByRole('button', { name: 'Hacer una semana de descarga' }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('plan §6.5: buttonRef apunta al botón', () => {
    const ref = createRef<HTMLButtonElement>();
    render(<DeloadStartButton onAction={vi.fn()} buttonRef={ref} />);

    expect(ref.current).toBe(screen.getByRole('button', { name: 'Hacer una semana de descarga' }));
  });
});
