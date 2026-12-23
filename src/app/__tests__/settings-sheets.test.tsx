import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { PainThreshold } from '@/modules/health';
import type { ProgressionSteps } from '@/modules/progression';
import { StepsSheet, type StepsSheetProps } from '../pages/settings/StepsSheet';
import { ThresholdSheet, type ThresholdSheetProps } from '../pages/settings/ThresholdSheet';

// The two sheets of Ajustes (spec 014 §6, design-ajustes §2, §3 and §6, T16): presentation only.
// They get the saved values by props; TrainingSection saves, and owns the hooks and the errors.

const STEPS: ProgressionSteps = {
  incrementsKg: { barbell: 2.5, dumbbell: 2, machine: 5, cable: 1.25, bodyweight: 1 },
  assistanceStepKg: 10,
};
const NAMES = ['Barra', 'Mancuernas', 'Máquina', 'Polea', 'Lastre', 'Asistencia'];

function openSteps(steps = STEPS) {
  const onMove = vi.fn<StepsSheetProps['onMove']>();
  const props = { steps, problem: null, onMove, onClose: vi.fn() };
  const view = render(<StepsSheet {...props} />);
  return { ...view, props, user: userEvent.setup() };
}

const row = (name: string) => screen.getByRole('group', { name });
const button = (name: string) => screen.getByRole('button', { name });

describe('StepsSheet', () => {
  it('design-ajustes §2: un diálogo con su título y el texto completo', () => {
    openSteps();
    const dialog = screen.getByRole('dialog', { name: 'Incrementos de peso' });
    expect(within(dialog).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Incrementos de peso',
    );
    expect(
      within(dialog).getByText(
        'Cuánto sube o baja la app cada vez que sugiere un peso. Pon el paso que tiene tu gimnasio. Las mancuernas de menos de 10 kg van de 1 en 1.',
      ),
    ).toBeInTheDocument();
  });

  it('AC-1: los seis pasos en orden, cada uno con su valor y su nota', () => {
    openSteps();
    const rows = screen.getAllByRole('group');
    expect(rows).toHaveLength(6);
    const values = ['2.5 kg', '2 kg', '5 kg', '1.25 kg', '1 kg', '10 kg'];
    for (const [i, name] of NAMES.entries()) {
      expect(rows[i]).toBe(row(name));
      expect(within(row(name)).getByText(name)).toBeInTheDocument();
      expect(within(row(name)).getByText(values[i] ?? '')).toBeInTheDocument();
    }
    expect(within(row('Mancuernas')).getByText('Desde 10 kg')).toBeInTheDocument();
    expect(within(row('Lastre')).getByText('Dominadas y fondos')).toBeInTheDocument();
    expect(within(row('Asistencia')).getByText('Dominadas y fondos')).toBeInTheDocument();
    expect(screen.getAllByText('Dominadas y fondos')).toHaveLength(2);
  });

  it('design-ajustes §6: − y + dicen el equipo en su nombre y avisan del paso y la dirección', async () => {
    const { props, user } = openSteps({
      incrementsKg: { barbell: 2, dumbbell: 2, machine: 2, cable: 2, bodyweight: 2 },
      assistanceStepKg: 2,
    });
    for (const name of NAMES) {
      await user.click(button(`Bajar el paso de ${name}`));
      await user.click(button(`Subir el paso de ${name}`));
    }
    expect(props.onMove.mock.calls).toEqual(
      ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'assistance'].flatMap((step) => [
        [step, 'down'],
        [step, 'up'],
      ]),
    );
  });

  it('AC-3: en 1 kg el − y en 10 kg el + van con aria-disabled, sin disabled, y no avisan', async () => {
    const { props, user } = openSteps();
    const down = button('Bajar el paso de Lastre'); // 1 kg
    const up = button('Subir el paso de Asistencia'); // 10 kg
    for (const end of [down, up]) {
      expect(end).toHaveAttribute('aria-disabled', 'true');
      expect(end).not.toHaveAttribute('disabled'); // it keeps the focus (plan §6.8)
      await user.click(end);
      expect(end).toHaveFocus();
    }
    expect(props.onMove).not.toHaveBeenCalled();

    // Every other button is enabled.
    const enabled = screen
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-disabled') !== 'true');
    expect(enabled).toHaveLength(6 * 2 - 2 + 1); // and "Listo"
  });

  it('design-ajustes §6: el valor nuevo se anuncia, completo, en su fila', () => {
    const { rerender, props } = openSteps();
    const value = within(row('Barra')).getByText('2.5 kg');
    expect(value).toHaveAttribute('aria-live', 'polite');
    expect(value).toHaveAttribute('aria-atomic', 'true');

    rerender(
      <StepsSheet
        {...props}
        steps={{ ...STEPS, incrementsKg: { ...STEPS.incrementsKg, barbell: 5 } }}
      />,
    );
    // The same element, or a screen reader says nothing.
    expect(value).toHaveTextContent('5 kg');
    expect(value).toBeInTheDocument();
  });

  it('"Listo" cierra y es lo único que lo hace', async () => {
    const { props, user } = openSteps();
    await user.click(button('Subir el paso de Barra'));
    expect(props.onClose).not.toHaveBeenCalled();
    await user.click(button('Listo'));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('§6: el error al guardar sale como alerta dentro de la hoja; sin error, ninguna', () => {
    const { rerender, props } = openSteps();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    rerender(<StepsSheet {...props} problem="Algo salió mal." />);
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent(
      'Algo salió mal.',
    );
  });
});

function openThreshold(threshold: PainThreshold = 3) {
  const onChoose = vi.fn<ThresholdSheetProps['onChoose']>();
  const props = { threshold, problem: null, onChoose, onClose: vi.fn() };
  const view = render(<ThresholdSheet {...props} />);
  return { ...view, props, user: userEvent.setup() };
}

describe('ThresholdSheet', () => {
  it('AC-10: solo 1, 2 y 3, como radio nativos de un mismo grupo, con el guardado marcado', () => {
    openThreshold(3);
    const group = screen.getByRole('radiogroup', { name: 'Umbral de dolor lumbar' });
    const radios = within(group).getAllByRole<HTMLInputElement>('radio');
    expect(radios).toHaveLength(3);
    for (const [i, radio] of radios.entries()) {
      expect(radio).toBe(within(group).getByRole('radio', { name: String(i + 1) }));
      expect(radio.tagName).toBe('INPUT');
      expect(radio.name).toBe(radios[0]?.name);
    }
    expect(radios[0]?.name).not.toBe('');
    expect(radios.map((r) => r.checked)).toEqual([false, false, true]);
  });

  it('AC-10, AC-14: el diálogo con los textos completos, con el número elegido', () => {
    openThreshold(2);
    const dialog = within(screen.getByRole('dialog', { name: 'Umbral de dolor lumbar' }));
    expect(dialog.getByRole('heading', { level: 2 })).toHaveTextContent('Umbral de dolor lumbar');
    for (const text of [
      'Con más de 2 de 10, la app baja la carga de los ejercicios de esa sesión. Si pasa en 2 sesiones seguidas, te avisa en Hoy y recomienda una descarga.',
      'El máximo es 3. Un número menor es más cauteloso.',
      'Los mensajes que ves al cerrar la sesión no cambian con este número.',
    ]) {
      expect(dialog.getByText(text)).toBeInTheDocument();
    }
  });

  it('elegir avisa del número, y lo marcado sigue siendo lo guardado hasta que cambie', async () => {
    const { props, user, rerender } = openThreshold(3);
    await user.click(screen.getByRole('radio', { name: '1' }));
    expect(props.onChoose.mock.calls).toEqual([[1]]);
    expect(screen.getByRole('radio', { name: '3' })).toBeChecked();

    rerender(<ThresholdSheet {...props} threshold={1} />);
    expect(screen.getByRole('radio', { name: '1' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: '2' }));
    expect(props.onChoose).toHaveBeenLastCalledWith(2);
  });

  it('"Listo" cierra y elegir no', async () => {
    const { props, user } = openThreshold();
    await user.click(screen.getByRole('radio', { name: '2' }));
    expect(props.onClose).not.toHaveBeenCalled();
    await user.click(button('Listo'));
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });

  it('§6: el error al guardar sale como alerta dentro de la hoja; sin error, ninguna', () => {
    const { rerender, props } = openThreshold();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    rerender(<ThresholdSheet {...props} problem="Algo salió mal." />);
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent(
      'Algo salió mal.',
    );
  });
});
