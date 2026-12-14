import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ID, Instant } from '@/shared/kernel';
import { SuggestionBanner, type Suggestion, type SuggestionKind } from '..';

// SuggestionBanner (docs/modules/progression.md §4; spec 010 §6.1, plan §6.3, T14).
// Presentation only: it gets a Suggestion and shows `headline` and `detail` in two paragraphs. The
// texts are the ones of spec 010 §6.2 (AC-2, AC-1, AC-10); the domain builds them.

function suggestion(kind: SuggestionKind, headline: string, detail: string | null): Suggestion {
  return {
    exerciseId: 'bench' as ID,
    kind,
    targetWeightKg: null,
    targetReps: null,
    targetRir: null,
    message: detail === null ? headline : `${headline} ${detail}`,
    headline,
    detail,
    reason: { basedOnWorkoutId: null, ruleId: 'RN-PRG-06' },
    computedAt: '2026-12-13T10:00:00.000-06:00' as Instant,
  };
}

const INCREASE = suggestion(
  'increase',
  'Sube a 62.5 kg.',
  'La última vez hiciste 3 × 10 con 60 kg, el tope del rango.',
);
const HOLD_AT_TOP = suggestion(
  'hold',
  'Mantén 10 reps por serie: ya estás en el tope del rango.',
  null,
);

function renderBanner(s: Suggestion) {
  const { container } = render(<SuggestionBanner suggestion={s} />);
  const root = container.firstElementChild;
  if (!(root instanceof HTMLElement)) throw new Error('SuggestionBanner rendered nothing');
  return { container, root };
}

// Roles that are live regions by default (WAI-ARIA 1.2), besides an explicit aria-live.
const LIVE_ROLES = ['status', 'alert', 'log', 'timer', 'marquee'];

describe('SuggestionBanner: el texto', () => {
  it('AC-2: headline y detail en dos <p>, en ese orden', () => {
    const { root } = renderBanner(INCREASE);

    const paragraphs = root.querySelectorAll('p');
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0]).toHaveTextContent(/^Sube a 62\.5 kg\.$/);
    expect(paragraphs[1]).toHaveTextContent(
      /^La última vez hiciste 3 × 10 con 60 kg, el tope del rango\.$/,
    );
  });

  it('AC-13: sin detail, un solo <p> con el headline', () => {
    const { root } = renderBanner(HOLD_AT_TOP);

    const paragraphs = root.querySelectorAll('p');
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]).toHaveTextContent(
      /^Mantén 10 reps por serie: ya estás en el tope del rango\.$/,
    );
  });

  it('AC-1: first_time muestra "Primera vez" y el detail, no el message completo', () => {
    renderBanner(
      suggestion(
        'first_time',
        'Primera vez',
        'Elige un peso que te deje 3-4 repeticiones en reserva.',
      ),
    );

    expect(screen.getByText('Primera vez')).toBeInTheDocument();
    expect(
      screen.getByText('Elige un peso que te deje 3-4 repeticiones en reserva.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Primera vez: elige/)).not.toBeInTheDocument();
  });

  it('el texto sale de la sugerencia recibida (AC-10, asistencia)', () => {
    renderBanner(
      suggestion(
        'increase',
        'Baja la asistencia a 5 kg.',
        'La última vez hiciste 3 × 10 con 10 kg de asistencia, el tope del rango.',
      ),
    );

    expect(screen.getByText('Baja la asistencia a 5 kg.')).toBeInTheDocument();
    expect(
      screen.getByText('La última vez hiciste 3 × 10 con 10 kg de asistencia, el tope del rango.'),
    ).toBeInTheDocument();
  });
});

describe('SuggestionBanner: el tono por tipo', () => {
  const kinds: SuggestionKind[] = [
    'first_time',
    'increase',
    'hold',
    'decrease',
    'add_rep',
    'deload',
    'blocked',
  ];

  it.each(kinds)('spec §6.1: la raíz lleva data-kind="%s"', (kind) => {
    const { root } = renderBanner(suggestion(kind, 'Acción.', 'Motivo.'));

    expect(root).toHaveAttribute('data-kind', kind);
  });

  it('una sola raíz que contiene los dos párrafos', () => {
    const { container, root } = renderBanner(INCREASE);

    expect(container.children).toHaveLength(1);
    expect(root.querySelectorAll('p')).toHaveLength(2);
  });
});

describe('SuggestionBanner: accesibilidad (spec §6.1)', () => {
  it('sin región viva: ni aria-live ni roles vivos ni <output>', () => {
    const { container } = renderBanner(INCREASE);

    expect(container.querySelector('[aria-live]')).toBeNull();
    expect(container.querySelector('output')).toBeNull();
    for (const role of LIVE_ROLES) {
      expect(screen.queryByRole(role)).not.toBeInTheDocument();
    }
  });

  it('sin controles ni encabezados: es texto normal de la tarjeta', () => {
    const { container } = renderBanner(INCREASE);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(container.querySelector('[tabindex]')).toBeNull();
  });

  it('sin iconos ni flechas (plan §6.3): solo los dos textos', () => {
    const { root } = renderBanner(INCREASE);

    expect(root.querySelector('svg, img')).toBeNull();
    expect(root).toHaveTextContent(
      /^Sube a 62\.5 kg\.\s*La última vez hiciste 3 × 10 con 60 kg, el tope del rango\.$/,
    );
  });
});
