import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Note, type NoteTone } from '..';

// modules/shared.md §4, Note (spec 011 plan §6.5, T16): the notice box that was health's
// SafetyNote, with a neutral tone for the deload notice. The tone goes in data-tone, so tests and
// styles never depend on class names; the icon is decorative.

describe('Note', () => {
  it('data-tone con el tono recibido', () => {
    const { container, rerender } = render(<Note tone="warn">Texto</Note>);
    expect(container.firstElementChild).toHaveAttribute('data-tone', 'warn');

    rerender(<Note tone="neutral">Texto</Note>);
    expect(container.firstElementChild).toHaveAttribute('data-tone', 'neutral');
  });

  it('un solo icono, decorativo (aria-hidden, sin foco), distinto por tono', () => {
    const icon = (tone: 'warn' | 'neutral') => {
      const { container, unmount } = render(<Note tone={tone}>Texto</Note>);
      const icons = container.querySelectorAll('svg');
      expect(icons).toHaveLength(1);
      const [svg] = icons;
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(svg).toHaveAttribute('focusable', 'false');
      const kind = svg?.getAttribute('data-icon');
      unmount();
      return kind;
    };

    expect(icon('warn')).toBe('warning');
    expect(icon('neutral')).toBe('info');
  });

  it('el icono no entra en el texto: solo el contenido', () => {
    render(
      <Note tone="neutral" role="note">
        Una semana de descarga te ayuda a recuperarte.
      </Note>,
    );

    expect(screen.getByRole('note').textContent).toBe(
      'Una semana de descarga te ayuda a recuperarte.',
    );
  });

  it('contenido libre: un párrafo y un botón', () => {
    render(
      <Note tone="neutral" role="note">
        <p>Descarga hasta el domingo 7 de febrero.</p>
        <button type="button">Terminar descarga</button>
      </Note>,
    );

    const note = screen.getByRole('note');
    expect(note).toContainElement(screen.getByText('Descarga hasta el domingo 7 de febrero.'));
    expect(note).toContainElement(screen.getByRole('button', { name: 'Terminar descarga' }));
  });

  it('pasa los atributos que recibe (role, data-*, aria-*) a la caja', () => {
    render(
      <Note tone="warn" role="note" data-cause="attention" aria-label="Aviso">
        Texto
      </Note>,
    );

    const note = screen.getByRole('note', { name: 'Aviso' });
    expect(note).toHaveAttribute('data-cause', 'attention');
    expect(note).toHaveAttribute('data-tone', 'warn');
  });

  it('sin role por defecto: lo pone quien la usa', () => {
    const { container } = render(<Note tone="warn">Texto</Note>);

    expect(container.firstElementChild).not.toHaveAttribute('role');
  });

  it('no acepta className ni un tono distinto (tipos)', () => {
    render(
      <Note
        tone="neutral"
        // @ts-expect-error className is not a prop: the look stays in shared/ui.
        className="x"
      >
        Texto
      </Note>,
    );
    // @ts-expect-error only 'warn' and 'neutral' (a type check: nothing is rendered).
    const tone: NoteTone = 'info';
    expect(tone).toBe('info');
    expect(document.querySelector('.x')).toBeNull();
  });
});
