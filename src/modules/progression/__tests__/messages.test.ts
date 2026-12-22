import { describe, expect, it } from 'vitest';
import { suggestionText, type TextInput } from '../domain/messages';

// RN-PRG-13, 17: texts of spec 010 §6.2 and contract §6.1 ("Textos sin fila"). Written literally so
// a typo in domain/messages.ts fails here. `headline` is the first sentence and `detail` the rest
// (null when there is none); `message` joins them, except in first_time.

function expectText(input: TextInput, headline: string, detail: string | null) {
  expect(suggestionText(input)).toEqual({
    message: detail === null ? headline : `${headline} ${detail}`,
    headline,
    detail,
  });
}

const PAIN_5 = 'La última vez que hiciste este ejercicio la molestia lumbar fue de 5/10.';

describe('first_time y blocked', () => {
  it('RN-PRG-03, 17: first_time conserva el mensaje del contrato y parte en "Primera vez"', () => {
    expect(suggestionText({ type: 'first_time' })).toEqual({
      message: 'Primera vez: elige un peso que te deje 3-4 repeticiones en reserva.',
      headline: 'Primera vez',
      detail: 'Elige un peso que te deje 3-4 repeticiones en reserva.',
    });
  });

  it('RN-PRG-01: alarma o dolor en alerta', () => {
    expectText(
      { type: 'blocked_alarm' },
      'No subas carga.',
      'Consulta a tu traumatólogo o fisioterapeuta antes de seguir con este ejercicio.',
    );
  });

  it('RN-PRG-00: ejercicio de riesgo lumbar alto', () => {
    expectText(
      { type: 'blocked_risk' },
      'Este ejercicio no está permitido por tu espalda.',
      'La app no sugiere carga para él.',
    );
  });
});

describe('peso (RN-PRG-13, 17)', () => {
  it('RN-PRG-13: increase (AC-2)', () => {
    expectText(
      { type: 'increase', fromKg: 60, toKg: 62.5, sets: 3, reps: 10, zones: false },
      'Sube a 62.5 kg.',
      'La última vez hiciste 3 × 10 con 60 kg, el tope del rango.',
    );
  });

  it('RN-PRG-07: hold (AC-3), una sola frase', () => {
    expectText(
      { type: 'hold', weightKg: 60, sets: 3, maxReps: 10, zones: false },
      'Mantén 60 kg hasta llegar a 3 × 10.',
      null,
    );
  });

  it('§7 (e): hold por RIR sin anotar (AC-28)', () => {
    expectText(
      { type: 'hold_missing_rir', weightKg: 60, zones: false },
      'Mantén 60 kg.',
      'Anota el RIR para saber si puedes subir.',
    );
  });

  it('RN-PRG-08: hold porque hoy hay más series (spec 010b AC-1)', () => {
    expectText(
      { type: 'hold_more_sets', weightKg: 14, fromSets: 2, toSets: 3, zones: false },
      'Mantén 14 kg.',
      'Hoy pasas de 2 a 3 series: primero más series, después más peso.',
    );
  });

  it('RN-PRG-05: decrease por rendimiento', () => {
    expectText(
      {
        type: 'decrease',
        fromKg: 60,
        toKg: 57.5,
        reason: { cause: 'performance', minReps: 6 },
        zones: false,
      },
      'Baja a 57.5 kg.',
      'Las 2 últimas veces no llegaste a 6 reps con 60 kg.',
    );
  });

  it('RN-PRG-04: decrease por dolor', () => {
    expectText(
      {
        type: 'decrease',
        fromKg: 60,
        toKg: 52.5,
        reason: { cause: 'pain', level: 5 },
        zones: false,
      },
      'Baja a 52.5 kg.',
      PAIN_5,
    );
  });

  it('§7 (j): hold sin bajada posible, con el motivo', () => {
    expectText(
      { type: 'hold_floor', weightKg: 0, reason: { cause: 'pain', level: 5 }, zones: false },
      'Mantén 0 kg.',
      PAIN_5,
    );
    expectText(
      {
        type: 'hold_floor',
        weightKg: 0,
        reason: { cause: 'performance', minReps: 8 },
        zones: false,
      },
      'Mantén 0 kg.',
      'Las 2 últimas veces no llegaste a 8 reps con 0 kg.',
    );
  });

  it('RN-PRG-02: deload con peso y sin peso', () => {
    expectText(
      { type: 'deload', weightKg: 60, zones: false },
      'Semana de descarga: mantén 60 kg, haz la mitad de las series con RIR 4.',
      null,
    );
    expectText(
      { type: 'deload', weightKg: null, zones: false },
      'Semana de descarga: haz la mitad de las series con RIR 4.',
      null,
    );
  });

  it('formato del peso sin ceros de más (62.25, 105, 0.5)', () => {
    expect(
      suggestionText({ type: 'increase', fromKg: 100, toKg: 105, sets: 3, reps: 12, zones: false })
        .headline,
    ).toBe('Sube a 105 kg.');
    expect(
      suggestionText({ type: 'hold', weightKg: 62.25, sets: 4, maxReps: 8, zones: false }).headline,
    ).toBe('Mantén 62.25 kg hasta llegar a 4 × 8.');
    expect(suggestionText({ type: 'hold_missing_rir', weightKg: 0.5, zones: false }).headline).toBe(
      'Mantén 0.5 kg.',
    );
  });
});

describe('asistencia y lastre por zona (RN-PRG-14, 17)', () => {
  const up = (fromKg: number, toKg: number) => ({
    type: 'increase' as const,
    fromKg,
    toKg,
    sets: 3,
    reps: 10,
    zones: true,
  });

  it('subir a asistencia (AC-10)', () => {
    expectText(
      up(-10, -5),
      'Baja la asistencia a 5 kg.',
      'La última vez hiciste 3 × 10 con 10 kg de asistencia, el tope del rango.',
    );
  });

  it('subir a 0', () => {
    expectText(
      up(-5, 0),
      'Hazlo sin asistencia.',
      'La última vez hiciste 3 × 10 con 5 kg de asistencia, el tope del rango.',
    );
  });

  it('subir a lastre desde 0 (AC-11) y desde lastre', () => {
    expectText(
      up(0, 2.5),
      'Añade 2.5 kg de lastre.',
      'La última vez hiciste 3 × 10 sin asistencia, el tope del rango.',
    );
    expectText(
      up(2.5, 5),
      'Sube el lastre a 5 kg.',
      'La última vez hiciste 3 × 10 con 2.5 kg de lastre, el tope del rango.',
    );
  });

  it('mantener en cada zona', () => {
    const hold = (weightKg: number) =>
      suggestionText({ type: 'hold', weightKg, sets: 3, maxReps: 10, zones: true });
    expect(hold(-10)).toEqual({
      message: 'Mantén 10 kg de asistencia hasta llegar a 3 × 10.',
      headline: 'Mantén 10 kg de asistencia hasta llegar a 3 × 10.',
      detail: null,
    });
    expect(hold(0).message).toBe('Sigue sin asistencia hasta llegar a 3 × 10.');
    expect(hold(2.5).message).toBe('Mantén 2.5 kg de lastre hasta llegar a 3 × 10.');
  });

  it('mantener por RIR sin anotar en cada zona', () => {
    const rir = (weightKg: number) =>
      suggestionText({ type: 'hold_missing_rir', weightKg, zones: true });
    expect(rir(-10).message).toBe(
      'Mantén 10 kg de asistencia. Anota el RIR para saber si puedes subir.',
    );
    expect(rir(0).message).toBe('Sigue sin asistencia. Anota el RIR para saber si puedes subir.');
    expect(rir(5).message).toBe('Mantén 5 kg de lastre. Anota el RIR para saber si puedes subir.');
  });

  it('RN-PRG-08: mantener por más series en cada zona (spec 010b AC-8, §7 (i))', () => {
    const more = (weightKg: number) =>
      suggestionText({ type: 'hold_more_sets', weightKg, fromSets: 2, toSets: 3, zones: true });
    const why = 'Hoy pasas de 2 a 3 series: primero más series, después más peso.';
    expect(more(-10).message).toBe(`Mantén 10 kg de asistencia. ${why}`);
    expect(more(0).message).toBe(`Sigue sin asistencia. ${why}`);
    expect(more(5).message).toBe(`Mantén 5 kg de lastre. ${why}`);
  });

  it('bajar: a lastre, a 0, a asistencia desde 0 o lastre, y más asistencia', () => {
    const perf = { cause: 'performance' as const, minReps: 6 };
    const down = (fromKg: number, toKg: number) =>
      suggestionText({ type: 'decrease', fromKg, toKg, reason: perf, zones: true });
    expect(down(5, 2.5)).toEqual({
      message:
        'Baja el lastre a 2.5 kg. Las 2 últimas veces no llegaste a 6 reps con 5 kg de lastre.',
      headline: 'Baja el lastre a 2.5 kg.',
      detail: 'Las 2 últimas veces no llegaste a 6 reps con 5 kg de lastre.',
    });
    expect(down(2.5, 0).headline).toBe('Quita el lastre.');
    expect(down(0, -5)).toEqual({
      message: 'Usa 5 kg de asistencia. Las 2 últimas veces no llegaste a 6 reps sin asistencia.',
      headline: 'Usa 5 kg de asistencia.',
      detail: 'Las 2 últimas veces no llegaste a 6 reps sin asistencia.',
    });
    expect(down(2.5, -5).headline).toBe('Usa 5 kg de asistencia.');
    expect(down(-5, -10)).toEqual({
      message:
        'Sube la asistencia a 10 kg. Las 2 últimas veces no llegaste a 6 reps con 5 kg de asistencia.',
      headline: 'Sube la asistencia a 10 kg.',
      detail: 'Las 2 últimas veces no llegaste a 6 reps con 5 kg de asistencia.',
    });
  });

  it('bajar por dolor nombra la zona y el nivel', () => {
    expectText(
      { type: 'decrease', fromKg: 2.5, toKg: -5, reason: { cause: 'pain', level: 5 }, zones: true },
      'Usa 5 kg de asistencia.',
      PAIN_5,
    );
  });

  it('§7 (o): hold sin bajada posible en 0', () => {
    expectText(
      { type: 'hold_floor', weightKg: 0, reason: { cause: 'pain', level: 4 }, zones: true },
      'Sigue sin asistencia.',
      'La última vez que hiciste este ejercicio la molestia lumbar fue de 4/10.',
    );
  });

  it('deload en cada zona', () => {
    const deload = (weightKg: number) => suggestionText({ type: 'deload', weightKg, zones: true });
    expect(deload(-10).message).toBe(
      'Semana de descarga: mantén 10 kg de asistencia, haz la mitad de las series con RIR 4.',
    );
    expect(deload(0).message).toBe(
      'Semana de descarga: sigue sin asistencia, haz la mitad de las series con RIR 4.',
    );
    expect(deload(2.5).message).toBe(
      'Semana de descarga: mantén 2.5 kg de lastre, haz la mitad de las series con RIR 4.',
    );
  });
});

describe('reps y tiempo (RN-PRG-12, 17)', () => {
  it('add_rep en reps (AC-12) y en tiempo', () => {
    expectText(
      { type: 'add_rep', unit: 'reps', target: 9, last: 8, sets: 2 },
      'Haz 9 reps por serie.',
      'La última vez hiciste 2 × 8.',
    );
    expectText(
      { type: 'add_rep', unit: 'time', target: 45, last: 40, sets: 2 },
      'Aguanta 45 s por serie.',
      'La última vez hiciste 2 × 40 s.',
    );
  });

  it('hold en el tope (AC-13), una sola frase', () => {
    expectText(
      { type: 'hold_top', unit: 'reps', target: 10 },
      'Mantén 10 reps por serie: ya estás en el tope del rango.',
      null,
    );
    expectText(
      { type: 'hold_top', unit: 'time', target: 45 },
      'Mantén 45 s por serie: ya estás en el tope del rango.',
      null,
    );
  });

  it('hold en el mínimo por rendimiento', () => {
    expectText(
      { type: 'hold_min', unit: 'reps', min: 8 },
      'Mantén 8 reps por serie.',
      'Las 2 últimas veces no llegaste a 8.',
    );
    expectText(
      { type: 'hold_min', unit: 'time', min: 30 },
      'Mantén 30 s por serie.',
      'Las 2 últimas veces no llegaste a 30 s.',
    );
  });

  it('decrease al mínimo por dolor', () => {
    expectText(
      { type: 'decrease_min', unit: 'reps', min: 8, level: 5 },
      'Baja a 8 reps por serie.',
      PAIN_5,
    );
    expectText(
      { type: 'decrease_min', unit: 'time', min: 30, level: 5 },
      'Baja a 30 s por serie.',
      PAIN_5,
    );
  });
});
