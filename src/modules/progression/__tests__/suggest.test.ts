import { describe, expect, it } from 'vitest';
import type { ID } from '@/shared/kernel';
import { suggest } from '../domain/suggest';
import type { Suggestion } from '../domain/types';
import {
  BENCH,
  DB_PRESS,
  DEAD_BUG,
  DEADLIFT,
  GLUTE_BRIDGE,
  LEG_PRESS,
  NOW,
  PLANK,
  PULL_UP,
  input,
  session,
  times,
} from './fixtures';

// suggest (contract §3, §6 and §6.1; plan of spec 010 §6.1 and §7): RN-PRG-00 to 07, 10 to 17 in
// order of precedence, the examples of contract §7 and the edge cases (a) to (r).

const ALARM =
  'No subas carga. Consulta a tu traumatólogo o fisioterapeuta antes de seguir con este ejercicio.';
const PAIN_5 = 'La última vez que hiciste este ejercicio la molestia lumbar fue de 5/10.';

/** AC-2: Press de banca 3 × 10 con 60 kg y RIR 1, 1 y 2. */
const benchTop = (id = 'w1') =>
  session(id, [
    [60, 10, 1],
    [60, 10, 1],
    [60, 10, 2],
  ]);
const benchLow = (id: string, weightKg = 60) => session(id, times(3, [weightKg, 5, 2]));

const pick = (s: Suggestion) => ({
  kind: s.kind,
  targetWeightKg: s.targetWeightKg,
  message: s.message,
  ruleId: s.reason.ruleId,
});

describe('RN-PRG-00: riesgo lumbar alto', () => {
  it('RN-PRG-00: blocked aunque haya llegado al tope, sin peso ni objetivos', () => {
    expect(suggest(input(DEADLIFT, [benchTop()]))).toEqual({
      exerciseId: DEADLIFT.id,
      kind: 'blocked',
      targetWeightKg: null,
      targetReps: null,
      targetRir: null,
      message: 'Este ejercicio no está permitido por tu espalda. La app no sugiere carga para él.',
      headline: 'Este ejercicio no está permitido por tu espalda.',
      detail: 'La app no sugiere carga para él.',
      reason: { basedOnWorkoutId: 'w1' as ID, ruleId: 'RN-PRG-00' },
      computedAt: NOW,
    });
  });

  it('RN-PRG-00 va antes que RN-PRG-01 y que RN-PRG-03', () => {
    const alarm = { level: 9, redFlags: ['numbness'] };
    expect(pick(suggest(input(DEADLIFT, [benchTop()], { latest: alarm }))).ruleId).toBe(
      'RN-PRG-00',
    );
    const empty = suggest(input(DEADLIFT, []));
    expect(empty.reason).toEqual({ basedOnWorkoutId: null, ruleId: 'RN-PRG-00' });
    expect(empty.kind).toBe('blocked');
  });
});

describe('RN-PRG-01: bandera roja o dolor en alerta', () => {
  it('AC-8: una señal de alarma bloquea aunque haya llegado al tope', () => {
    const s = suggest(input(BENCH, [benchTop()], { latest: { level: 2, redFlags: ['numbness'] } }));
    expect(pick(s)).toEqual({
      kind: 'blocked',
      targetWeightKg: null,
      message: ALARM,
      ruleId: 'RN-PRG-01',
    });
    expect(s.headline).toBe('No subas carga.');
    expect(s.targetReps).toBeNull();
    expect(s.targetRir).toBeNull();
  });

  it('AC-9: dolor 7 bloquea; 6 no', () => {
    expect(suggest(input(BENCH, [benchTop()], { latest: { level: 7, redFlags: [] } })).kind).toBe(
      'blocked',
    );
    expect(suggest(input(BENCH, [benchTop()], { latest: { level: 6, redFlags: [] } })).kind).toBe(
      'increase',
    );
  });

  it('§7 (n): sin historial y con alarma → blocked, no first_time', () => {
    const s = suggest(input(BENCH, [], { latest: { level: 8, redFlags: [] } }));
    expect(pick(s).ruleId).toBe('RN-PRG-01');
    expect(s.reason.basedOnWorkoutId).toBeNull();
  });

  it('RN-PRG-01 va antes que RN-PRG-02 (deload)', () => {
    const s = suggest(
      input(BENCH, [benchTop()], { deload: true, latest: { level: 0, redFlags: ['fever'] } }),
    );
    expect(s.kind).toBe('blocked');
  });
});

describe('RN-PRG-02: deload', () => {
  it('RN-PRG-02: mismo peso, RIR 4 y el rango de la sesión anterior', () => {
    const s = suggest(input(BENCH, [benchTop()], { deload: true }));
    expect(pick(s)).toEqual({
      kind: 'deload',
      targetWeightKg: 60,
      message: 'Semana de descarga: mantén 60 kg, haz la mitad de las series con RIR 4.',
      ruleId: 'RN-PRG-02',
    });
    expect(s.targetReps).toEqual([6, 10]);
    expect(s.targetRir).toEqual([4, 4]);
    expect(s.detail).toBeNull();
  });

  it('RN-PRG-02 va antes que RN-PRG-03 y RN-PRG-04', () => {
    const empty = suggest(input(BENCH, [], { deload: true }));
    expect(pick(empty)).toEqual({
      kind: 'deload',
      targetWeightKg: null,
      message: 'Semana de descarga: haz la mitad de las series con RIR 4.',
      ruleId: 'RN-PRG-02',
    });
    expect(empty.targetReps).toBeNull();
    expect(empty.targetRir).toEqual([4, 4]);
    expect(suggest(input(BENCH, [benchTop()], { deload: true, painLevel: 5 })).kind).toBe('deload');
  });

  it('RN-PRG-02: sin peso en reps y con la zona en la escalera', () => {
    const deadBug = suggest(
      input(DEAD_BUG, [session('w1', times(2, [null, 8, null]), { range: [8, 10] })], {
        deload: true,
      }),
    );
    expect(deadBug.targetWeightKg).toBeNull();
    expect(deadBug.targetReps).toEqual([8, 10]);
    expect(deadBug.message).toBe('Semana de descarga: haz la mitad de las series con RIR 4.');
    const pullUp = suggest(
      input(PULL_UP, [session('w1', times(3, [-10, 8, 2]))], { deload: true }),
    );
    expect(pullUp.targetWeightKg).toBe(-10);
    expect(pullUp.message).toBe(
      'Semana de descarga: mantén 10 kg de asistencia, haz la mitad de las series con RIR 4.',
    );
  });
});

describe('RN-PRG-03: primera vez', () => {
  it('AC-1: sin historial, sin peso y RIR 3-4', () => {
    expect(suggest(input(BENCH, []))).toEqual({
      exerciseId: BENCH.id,
      kind: 'first_time',
      targetWeightKg: null,
      targetReps: null,
      targetRir: [3, 4],
      message: 'Primera vez: elige un peso que te deje 3-4 repeticiones en reserva.',
      headline: 'Primera vez',
      detail: 'Elige un peso que te deje 3-4 repeticiones en reserva.',
      reason: { basedOnWorkoutId: null, ruleId: 'RN-PRG-03' },
      computedAt: NOW,
    });
  });

  it('§7 (c): una sesión con solo extras no es válida → first_time, citando history[0]', () => {
    const onlyExtras = session('w1', [], { planned: 3, extras: [[60, 10, 1]] });
    const s = suggest(input(BENCH, [onlyExtras]));
    expect(s.kind).toBe('first_time');
    expect(s.reason.basedOnWorkoutId).toBe('w1');
  });

  it('§7 (c): se salta la sesión sin contadas y evalúa la siguiente', () => {
    const onlyExtras = session('w2', [], { planned: 3, extras: [[40, 3, 0]] });
    const s = suggest(input(BENCH, [onlyExtras, benchTop('w1')]));
    expect(pick(s).kind).toBe('increase');
    expect(s.targetWeightKg).toBe(62.5);
    expect(s.reason.basedOnWorkoutId).toBe('w2');
  });
});

describe('RN-PRG-04: dolor sobre el umbral en la última sesión con el ejercicio', () => {
  it('AC-6: barra 60 con dolor 5 → 52.5, aunque llegara al tope', () => {
    const s = suggest(input(BENCH, [benchTop()], { painLevel: 5 }));
    expect(pick(s)).toEqual({
      kind: 'decrease',
      targetWeightKg: 52.5,
      message: `Baja a 52.5 kg. ${PAIN_5}`,
      ruleId: 'RN-PRG-04',
    });
    expect(s.targetReps).toEqual([6, 10]);
    expect(s.targetRir).toBeNull();
  });

  it('§7 (m): "superó el umbral" es nivel > 3; sin entrada, sin dolor', () => {
    expect(suggest(input(BENCH, [benchTop()], { painLevel: 3 })).kind).toBe('increase');
    expect(suggest(input(BENCH, [benchTop()], { painLevel: 4 })).kind).toBe('decrease');
    expect(suggest(input(BENCH, [benchTop()], { painLevel: null })).kind).toBe('increase');
  });

  it('RN-PRG-04 va antes que RN-PRG-05', () => {
    const s = suggest(input(BENCH, [benchLow('w2'), benchLow('w1')], { painLevel: 5 }));
    expect(pick(s).ruleId).toBe('RN-PRG-04');
    expect(s.targetWeightKg).toBe(52.5);
  });

  it('el dolor es el de history[0] aunque no sea válida; el peso, el de la sesión válida', () => {
    const onlyExtras = session('w2', [], { planned: 3, extras: [[40, 3, 0]] });
    const s = suggest(input(BENCH, [onlyExtras, benchTop('w1')], { painLevel: 5 }));
    expect(s.targetWeightKg).toBe(52.5);
  });

  it('RN-PRG-11: máquina 40 → 35 (al menos un paso)', () => {
    const s = suggest(input(LEG_PRESS, [session('w1', times(3, [40, 12, 2]))], { painLevel: 5 }));
    expect(s.targetWeightKg).toBe(35);
  });

  it('RN-PRG-18: mancuerna de 10 → 9 por dolor y por rendimiento', () => {
    const low = (id: string) => session(id, times(3, [10, 5, 2]));
    expect(suggest(input(DB_PRESS, [low('w1')], { painLevel: 5 })).targetWeightKg).toBe(9);
    expect(suggest(input(DB_PRESS, [low('w2'), low('w1')])).targetWeightKg).toBe(9);
  });

  it('§7 (j): con w = 0 no hay bajada posible → hold en 0 con el motivo', () => {
    const s = suggest(input(BENCH, [session('w1', times(3, [0, 10, 1]))], { painLevel: 5 }));
    expect(pick(s)).toEqual({
      kind: 'hold',
      targetWeightKg: 0,
      message: `Mantén 0 kg. ${PAIN_5}`,
      ruleId: 'RN-PRG-04',
    });
    expect(s.targetReps).toEqual([6, 10]);
  });

  it('RN-PRG-14: dos escalones; cruza el 0 si hubo asistencia en las sesiones evaluadas', () => {
    const assisted = session('w1', times(3, [-5, 8, 2]));
    const s = suggest(
      input(PULL_UP, [session('w2', times(3, [2.5, 8, 2])), assisted], { painLevel: 5 }),
    );
    expect(pick(s)).toEqual({
      kind: 'decrease',
      targetWeightKg: -5,
      message: `Usa 5 kg de asistencia. ${PAIN_5}`,
      ruleId: 'RN-PRG-04',
    });
    const more = suggest(input(PULL_UP, [session('w1', times(3, [-10, 8, 2]))], { painLevel: 5 }));
    expect(more.targetWeightKg).toBe(-20);
    expect(more.headline).toBe('Sube la asistencia a 20 kg.');
  });

  it('§7 (o): sin asistencia en las sesiones evaluadas, la escalera no baja de 0', () => {
    const fromLoad = suggest(
      input(PULL_UP, [session('w1', times(3, [2.5, 8, 2]))], { painLevel: 5 }),
    );
    expect(pick(fromLoad)).toEqual({
      kind: 'decrease',
      targetWeightKg: 0,
      message: `Quita el lastre. ${PAIN_5}`,
      ruleId: 'RN-PRG-04',
    });
    const bridge = suggest(
      input(GLUTE_BRIDGE, [session('w1', times(3, [0, 12, 2]), { range: [10, 15] })], {
        painLevel: 5,
      }),
    );
    expect(pick(bridge)).toEqual({
      kind: 'hold',
      targetWeightKg: 0,
      message: `Sigue sin asistencia. ${PAIN_5}`,
      ruleId: 'RN-PRG-04',
    });
  });

  it('§7 (o): basta una serie contada con asistencia', () => {
    const mixed = session('w1', [
      [-5, 8, 2],
      [0, 8, 2],
      [0, 8, 2],
    ]);
    const at0 = session('w2', times(3, [0, 8, 2]));
    expect(suggest(input(PULL_UP, [at0, mixed], { painLevel: 5 })).targetWeightKg).toBe(-10);
  });

  it('§7 (o): la asistencia de la segunda sesión válida cuenta; la de la tercera, no', () => {
    const at0 = session('w3', times(3, [0, 12, 2]));
    const assisted = session('w2', times(3, [-5, 12, 2]));
    const old = session('w1', times(3, [-5, 12, 2]));
    expect(suggest(input(GLUTE_BRIDGE, [at0, assisted], { painLevel: 5 })).targetWeightKg).toBe(
      -10,
    );
    const late = suggest(
      input(GLUTE_BRIDGE, [at0, session('w2', times(3, [0, 12, 2])), old], { painLevel: 5 }),
    );
    expect(late.targetWeightKg).toBe(0);
    expect(late.kind).toBe('hold');
  });

  it('RN-PRG-12: en reps o tiempo baja al mínimo del rango', () => {
    const deadBug = suggest(
      input(DEAD_BUG, [session('w1', times(2, [null, 10, 2]), { range: [8, 10] })], {
        painLevel: 5,
      }),
    );
    expect(pick(deadBug)).toEqual({
      kind: 'decrease',
      targetWeightKg: null,
      message: `Baja a 8 reps por serie. ${PAIN_5}`,
      ruleId: 'RN-PRG-04',
    });
    expect(deadBug.targetReps).toEqual([8, 8]);
    const plank = suggest(
      input(PLANK, [session('w1', times(2, [null, 40, 2]), { range: [30, 45] })], {
        painLevel: 5,
      }),
    );
    expect(plank.message).toBe(`Baja a 30 s por serie. ${PAIN_5}`);
    expect(plank.targetReps).toEqual([30, 30]);
  });
});

describe('RN-PRG-05: bajo el mínimo en las 2 últimas sesiones con el mismo peso', () => {
  it('AC-5: 5, 5 y 5 con 60 kg dos veces → 57.5', () => {
    const s = suggest(input(BENCH, [benchLow('w2'), benchLow('w1')]));
    expect(pick(s)).toEqual({
      kind: 'decrease',
      targetWeightKg: 57.5,
      message: 'Baja a 57.5 kg. Las 2 últimas veces no llegaste a 6 reps con 60 kg.',
      ruleId: 'RN-PRG-05',
    });
    expect(s.reason.basedOnWorkoutId).toBe('w2');
    expect(s.targetReps).toEqual([6, 10]);
  });

  it('§7 (f): basta una serie bajo el mínimo en cada sesión', () => {
    const s0 = session('w2', [
      [60, 10, 1],
      [60, 10, 1],
      [60, 5, 0],
    ]);
    const s1 = session('w1', [
      [60, 5, 0],
      [60, 10, 1],
      [60, 10, 1],
    ]);
    expect(suggest(input(BENCH, [s0, s1])).kind).toBe('decrease');
  });

  it('§7 (f): con pesos distintos no aplica → hold', () => {
    const s = suggest(input(BENCH, [benchLow('w2', 60), benchLow('w1', 62.5)]));
    expect(pick(s)).toEqual({
      kind: 'hold',
      targetWeightKg: 60,
      message: 'Mantén 60 kg hasta llegar a 3 × 10.',
      ruleId: 'RN-PRG-07',
    });
  });

  it('§7 (f): justo en el mínimo no es "bajo el mínimo"', () => {
    const atMin = (id: string) => session(id, times(3, [60, 6, 2]));
    expect(suggest(input(BENCH, [atMin('w2'), atMin('w1')])).kind).toBe('hold');
  });

  it('§7 (g): con una sola sesión válida no aplica', () => {
    expect(suggest(input(BENCH, [benchLow('w1')])).kind).toBe('hold');
  });

  it('§7 (c): una sesión sin contadas en medio se salta', () => {
    const onlyExtras = session('w2', [], { planned: 3, extras: [[60, 10, 1]] });
    expect(suggest(input(BENCH, [benchLow('w3'), onlyExtras, benchLow('w1')])).kind).toBe(
      'decrease',
    );
  });

  it('§7 (b): las extras bajo el mínimo no cuentan', () => {
    const withExtra = (id: string) => session(id, times(3, [60, 8, 2]), { extras: [[60, 3, 0]] });
    expect(suggest(input(BENCH, [withExtra('w2'), withExtra('w1')])).kind).toBe('hold');
  });

  it('RN-PRG-15: cada sesión con el mínimo de su rango; el texto cita el de la última', () => {
    const s0 = session('w2', times(3, [60, 7, 2]), { range: [8, 12] });
    const s1 = session('w1', times(3, [60, 7, 2]), { range: [6, 10] });
    expect(pick(suggest(input(BENCH, [s0, s1])))).toEqual({
      kind: 'hold',
      targetWeightKg: 60,
      message: 'Mantén 60 kg hasta llegar a 3 × 12.',
      ruleId: 'RN-PRG-07',
    });
    const s1Low = session('w1', times(3, [60, 7, 2]), { range: [8, 12] });
    expect(suggest(input(BENCH, [s0, s1Low])).message).toBe(
      'Baja a 57.5 kg. Las 2 últimas veces no llegaste a 8 reps con 60 kg.',
    );
  });

  it('RN-PRG-14: un escalón; desde 0 solo con asistencia en las sesiones evaluadas (§7 (o))', () => {
    const low = (id: string, weightKg: number) => session(id, times(3, [weightKg, 5, 2]));
    const fromLoad = suggest(input(PULL_UP, [low('w2', 2.5), low('w1', 2.5)]));
    expect(pick(fromLoad)).toEqual({
      kind: 'decrease',
      targetWeightKg: 0,
      message: 'Quita el lastre. Las 2 últimas veces no llegaste a 6 reps con 2.5 kg de lastre.',
      ruleId: 'RN-PRG-05',
    });
    const assisted = suggest(input(PULL_UP, [low('w2', -5), low('w1', -5)]));
    expect(assisted.targetWeightKg).toBe(-10);
    expect(assisted.headline).toBe('Sube la asistencia a 10 kg.');
    const at0 = suggest(input(PULL_UP, [low('w2', 0), low('w1', 0)]));
    expect(pick(at0)).toEqual({
      kind: 'hold',
      targetWeightKg: 0,
      message: 'Sigue sin asistencia. Las 2 últimas veces no llegaste a 6 reps sin asistencia.',
      ruleId: 'RN-PRG-05',
    });
  });

  it('RN-PRG-12: en reps o tiempo se mantiene en el mínimo', () => {
    const deadBug = (id: string) => session(id, times(2, [null, 6, 2]), { range: [8, 10] });
    const s = suggest(input(DEAD_BUG, [deadBug('w2'), deadBug('w1')]));
    expect(pick(s)).toEqual({
      kind: 'hold',
      targetWeightKg: null,
      message: 'Mantén 8 reps por serie. Las 2 últimas veces no llegaste a 8.',
      ruleId: 'RN-PRG-05',
    });
    expect(s.targetReps).toEqual([8, 8]);
    const plank = (id: string) => session(id, times(2, [null, 20, 2]), { range: [30, 45] });
    expect(suggest(input(PLANK, [plank('w2'), plank('w1')])).message).toBe(
      'Mantén 30 s por serie. Las 2 últimas veces no llegaste a 30 s.',
    );
  });
});

describe('RN-PRG-06, 10 y 13: subir', () => {
  it('AC-2: 3 × 10 con 60 kg y RIR ≥ 1 → 62.5', () => {
    expect(suggest(input(BENCH, [benchTop()]))).toEqual({
      exerciseId: BENCH.id,
      kind: 'increase',
      targetWeightKg: 62.5,
      targetReps: [6, 10],
      targetRir: null,
      message: 'Sube a 62.5 kg. La última vez hiciste 3 × 10 con 60 kg, el tope del rango.',
      headline: 'Sube a 62.5 kg.',
      detail: 'La última vez hiciste 3 × 10 con 60 kg, el tope del rango.',
      reason: { basedOnWorkoutId: 'w1' as ID, ruleId: 'RN-PRG-06' },
      computedAt: NOW,
    });
  });

  it('AC-7 y RN-PRG-10: máquina 100 → 105; mancuerna 20 → 22; polea 30 → 32.5 (§7 (r))', () => {
    const top = (weightKg: number, range: [number, number] = [8, 12]) =>
      session('w1', times(3, [weightKg, range[1], 2]), { range });
    expect(suggest(input(LEG_PRESS, [top(100)])).targetWeightKg).toBe(105);
    expect(suggest(input(DB_PRESS, [top(20)])).targetWeightKg).toBe(22);
    const cable = { ...BENCH, id: 'cable-row' as ID, equipment: 'cable' as const };
    expect(suggest(input(cable, [top(30)])).targetWeightKg).toBe(32.5);
  });

  it('spec 010b AC-15, AC-16 y RN-PRG-18: mancuernas al tope, 5 → 6, 9 → 10 y 10 → 12', () => {
    const top = (weightKg: number) =>
      session('w1', times(3, [weightKg, 12, 2]), { range: [8, 12] });
    const target = (weightKg: number) => suggest(input(DB_PRESS, [top(weightKg)])).targetWeightKg;
    expect([5, 9, 10].map(target)).toEqual([6, 10, 12]);
  });

  it('RN-PRG-13: la M del texto es la menor rep contada', () => {
    const s = suggest(
      input(BENCH, [
        session('w1', [
          [60, 12, 1],
          [60, 11, 1],
          [60, 12, 2],
        ]),
      ]),
    );
    expect(s.detail).toBe('La última vez hiciste 3 × 11 con 60 kg, el tope del rango.');
  });

  it('AC-4: RIR 0 en una serie → hold', () => {
    const s = suggest(
      input(BENCH, [
        session('w1', [
          [60, 10, 1],
          [60, 10, 0],
          [60, 10, 2],
        ]),
      ]),
    );
    expect(pick(s)).toEqual({
      kind: 'hold',
      targetWeightKg: 60,
      message: 'Mantén 60 kg hasta llegar a 3 × 10.',
      ruleId: 'RN-PRG-07',
    });
  });

  it('§7 (d): menos series contadas que las planificadas → hold', () => {
    const s = suggest(input(BENCH, [session('w1', times(2, [60, 10, 1]), { planned: 3 })]));
    expect(s.kind).toBe('hold');
    expect(s.message).toBe('Mantén 60 kg hasta llegar a 3 × 10.');
  });

  it('§7 (b): una extra con pocas reps no impide subir', () => {
    const s = session('w1', times(3, [60, 10, 1]), { extras: [[60, 4, 0]] });
    expect(suggest(input(BENCH, [s])).kind).toBe('increase');
  });

  it('AC-28 y §7 (e): RIR sin anotar como único impedimento → hold con "Anota el RIR"', () => {
    const s = suggest(
      input(BENCH, [
        session('w1', [
          [60, 10, 1],
          [60, 10, null],
          [60, 10, 2],
        ]),
      ]),
    );
    expect(pick(s)).toEqual({
      kind: 'hold',
      targetWeightKg: 60,
      message: 'Mantén 60 kg. Anota el RIR para saber si puedes subir.',
      ruleId: 'RN-PRG-07',
    });
    expect(s.headline).toBe('Mantén 60 kg.');
  });

  it('§7 (e): RIR sin anotar con otro impedimento → el hold de siempre', () => {
    const plain = 'Mantén 60 kg hasta llegar a 3 × 10.';
    const withRir0 = session('w1', [
      [60, 10, null],
      [60, 10, 0],
      [60, 10, 2],
    ]);
    const below = session('w1', [
      [60, 10, null],
      [60, 9, 1],
      [60, 10, 2],
    ]);
    const missing = session(
      'w1',
      [
        [60, 10, null],
        [60, 10, 1],
      ],
      { planned: 3 },
    );
    expect(suggest(input(BENCH, [withRir0])).message).toBe(plain);
    expect(suggest(input(BENCH, [below])).message).toBe(plain);
    expect(suggest(input(BENCH, [missing])).message).toBe(plain);
  });

  it('§7 (a): con pesos distintos, w es el menor', () => {
    const s = suggest(
      input(BENCH, [
        session('w1', [
          [60, 10, 1],
          [62.5, 10, 1],
          [60, 10, 2],
        ]),
      ]),
    );
    expect(s.targetWeightKg).toBe(62.5);
    expect(s.detail).toBe('La última vez hiciste 3 × 10 con 60 kg, el tope del rango.');
    const hold = suggest(
      input(BENCH, [
        session('w1', [
          [62.5, 10, 1],
          [60, 9, 1],
          [62.5, 10, 2],
        ]),
      ]),
    );
    expect(hold.targetWeightKg).toBe(60);
  });

  it('§7 (a): en asistencia, w es la mayor ayuda', () => {
    const s = suggest(
      input(PULL_UP, [
        session('w1', [
          [-5, 10, 1],
          [-10, 10, 1],
        ]),
      ]),
    );
    expect(s.targetWeightKg).toBe(-5);
    expect(s.message).toBe(
      'Baja la asistencia a 5 kg. La última vez hiciste 2 × 10 con 10 kg de asistencia, el tope del rango.',
    );
  });

  it('AC-10, AC-11 y RN-PRG-14: la escalera al subir', () => {
    const top = (weightKg: number) => session('w1', times(3, [weightKg, 10, 1]));
    const from = (weightKg: number) => suggest(input(PULL_UP, [top(weightKg)]));
    expect(from(-10).targetWeightKg).toBe(-5);
    expect(from(-10).message).toBe(
      'Baja la asistencia a 5 kg. La última vez hiciste 3 × 10 con 10 kg de asistencia, el tope del rango.',
    );
    expect(from(-5).targetWeightKg).toBe(0);
    expect(from(-5).headline).toBe('Hazlo sin asistencia.');
    expect(from(0).targetWeightKg).toBe(2.5);
    expect(from(0).message).toBe(
      'Añade 2.5 kg de lastre. La última vez hiciste 3 × 10 sin asistencia, el tope del rango.',
    );
    expect(from(2.5).targetWeightKg).toBe(5);
    expect(from(2.5).headline).toBe('Sube el lastre a 5 kg.');
    expect(from(-7.5).targetWeightKg).toBe(-5);
  });

  it('RN-PRG-14: mantener en la escalera nombra la zona', () => {
    const s = suggest(input(PULL_UP, [session('w1', times(3, [-10, 8, 2]))]));
    expect(pick(s)).toEqual({
      kind: 'hold',
      targetWeightKg: -10,
      message: 'Mantén 10 kg de asistencia hasta llegar a 3 × 10.',
      ruleId: 'RN-PRG-07',
    });
  });

  it('RN-PRG-15: el rango y las series son los de la sesión anterior', () => {
    const s = suggest(input(BENCH, [session('w1', times(4, [60, 8, 2]), { range: [8, 12] })]));
    expect(s.message).toBe('Mantén 60 kg hasta llegar a 4 × 12.');
    expect(s.targetReps).toEqual([8, 12]);
    const up = suggest(input(BENCH, [session('w1', times(4, [60, 8, 2]), { range: [6, 8] })]));
    expect(up.kind).toBe('increase');
    expect(up.targetReps).toEqual([6, 8]);
  });

  it('datos tolerados: reps o peso null cuentan como 0, sin lanzar', () => {
    const noReps = session('w1', [
      [60, 10, 1],
      [60, null, 1],
      [60, 10, 1],
    ]);
    expect(suggest(input(BENCH, [noReps])).kind).toBe('hold');
    const noWeight = session('w1', [
      [null, 10, 1],
      [60, 10, 1],
      [60, 10, 1],
    ]);
    expect(suggest(input(BENCH, [noWeight])).targetWeightKg).toBe(2.5);
  });
});

describe('RN-PRG-12: reps y tiempo', () => {
  const deadBug = (reps: number[], rir: number | null = null) =>
    session(
      'w1',
      reps.map((r) => [null, r, rir]),
      { range: [8, 10] },
    );

  it('AC-12: 8 y 8 → add_rep a 9', () => {
    expect(suggest(input(DEAD_BUG, [deadBug([8, 8])]))).toEqual({
      exerciseId: DEAD_BUG.id,
      kind: 'add_rep',
      targetWeightKg: null,
      targetReps: [9, 9],
      targetRir: null,
      message: 'Haz 9 reps por serie. La última vez hiciste 2 × 8.',
      headline: 'Haz 9 reps por serie.',
      detail: 'La última vez hiciste 2 × 8.',
      reason: { basedOnWorkoutId: 'w1' as ID, ruleId: 'RN-PRG-12' },
      computedAt: NOW,
    });
  });

  it('§7 (k): objetivo = menor rep + 1; N = las series hechas', () => {
    const s = suggest(input(DEAD_BUG, [deadBug([9, 8, 9])]));
    expect(s.targetReps).toEqual([9, 9]);
    expect(s.message).toBe('Haz 9 reps por serie. La última vez hiciste 3 × 8.');
    const short = session('w1', [[null, 8, null]], { range: [8, 10], planned: 3 });
    expect(suggest(input(DEAD_BUG, [short])).detail).toBe('La última vez hiciste 1 × 8.');
  });

  it('AC-13: en el tope → hold en el tope, también por encima', () => {
    const s = suggest(input(DEAD_BUG, [deadBug([10, 10])]));
    expect(pick(s)).toEqual({
      kind: 'hold',
      targetWeightKg: null,
      message: 'Mantén 10 reps por serie: ya estás en el tope del rango.',
      ruleId: 'RN-PRG-12',
    });
    expect(s.targetReps).toEqual([10, 10]);
    expect(suggest(input(DEAD_BUG, [deadBug([11, 12])])).kind).toBe('hold');
  });

  it('§7 (l): mezcla de tope y debajo → add_rep sin pasar del tope', () => {
    const s = suggest(input(DEAD_BUG, [deadBug([10, 9])]));
    expect(s.kind).toBe('add_rep');
    expect(s.targetReps).toEqual([10, 10]);
    expect(s.message).toBe('Haz 10 reps por serie. La última vez hiciste 2 × 9.');
  });

  it('RN-PRG-12: el RIR no cuenta', () => {
    expect(suggest(input(DEAD_BUG, [deadBug([8, 8], 0)])).kind).toBe('add_rep');
    expect(suggest(input(DEAD_BUG, [deadBug([10, 10], 0)])).kind).toBe('hold');
  });

  it('RN-PRG-12: tiempo +5 s sin pasar del tope', () => {
    const plank = (secs: number) =>
      session('w1', times(2, [null, secs, null]), { range: [30, 45] });
    const s = suggest(input(PLANK, [plank(40)]));
    expect(pick(s)).toEqual({
      kind: 'add_rep',
      targetWeightKg: null,
      message: 'Aguanta 45 s por serie. La última vez hiciste 2 × 40 s.',
      ruleId: 'RN-PRG-12',
    });
    expect(s.targetReps).toEqual([45, 45]);
    expect(suggest(input(PLANK, [plank(42)])).targetReps).toEqual([45, 45]);
    expect(suggest(input(PLANK, [plank(35)])).targetReps).toEqual([40, 40]);
    expect(suggest(input(PLANK, [plank(45)])).message).toBe(
      'Mantén 45 s por serie: ya estás en el tope del rango.',
    );
  });
});

describe('RN-PRG-07: mantener', () => {
  it('AC-3: 10, 10 y 8 → hold en 60', () => {
    const s = suggest(
      input(BENCH, [
        session('w1', [
          [60, 10, 1],
          [60, 10, 1],
          [60, 8, 2],
        ]),
      ]),
    );
    expect(s).toMatchObject({
      kind: 'hold',
      targetWeightKg: 60,
      targetReps: [6, 10],
      targetRir: null,
      message: 'Mantén 60 kg hasta llegar a 3 × 10.',
      headline: 'Mantén 60 kg hasta llegar a 3 × 10.',
      detail: null,
      reason: { basedOnWorkoutId: 'w1', ruleId: 'RN-PRG-07' },
    });
  });
});

describe('RN-PRG-08: un cambio a la vez (spec 010b, contrato §6.4)', () => {
  const RANGE = { range: [8, 12] as [number, number] };
  /** AC-1: 2 × 12 con 14 kg y RIR 2. */
  const row = (n: number, id = 'w1') => session(id, times(n, [14, 12, 2]), RANGE);
  const why = (from: number, to: number) =>
    `Hoy pasas de ${String(from)} a ${String(to)} series: primero más series, después más peso.`;

  it('(a) y AC-1: 2 × 12 con 14 kg y hoy 3 series → hold en 14', () => {
    expect(suggest(input(DB_PRESS, [row(2)], { plannedSetsToday: 3 }))).toEqual({
      exerciseId: DB_PRESS.id,
      kind: 'hold',
      targetWeightKg: 14,
      targetReps: [8, 12],
      targetRir: null,
      message: `Mantén 14 kg. ${why(2, 3)}`,
      headline: 'Mantén 14 kg.',
      detail: why(2, 3),
      reason: { basedOnWorkoutId: 'w1' as ID, ruleId: 'RN-PRG-08' },
      computedAt: NOW,
    });
  });

  it('(b), AC-2, AC-3 y AC-4: con las mismas series o menos, sube a 16', () => {
    for (const plannedSetsToday of [3, 2]) {
      expect(pick(suggest(input(DB_PRESS, [row(3)], { plannedSetsToday })))).toEqual({
        kind: 'increase',
        targetWeightKg: 16,
        message: 'Sube a 16 kg. La última vez hiciste 3 × 12 con 14 kg, el tope del rango.',
        ruleId: 'RN-PRG-06',
      });
    }
  });

  it('(c), AC-14 y RN-PRG-13: la extra cuenta: 1 + 1 extra y hoy 2 → sube a 9; hoy 3 → hold', () => {
    const last = session('w1', [[8, 12, 2]], { ...RANGE, extras: [[8, 12, 2]] });
    expect(pick(suggest(input(DB_PRESS, [last], { plannedSetsToday: 2 })))).toEqual({
      kind: 'increase',
      targetWeightKg: 9,
      message: 'Sube a 9 kg. La última vez hiciste 2 × 12 con 8 kg, el tope del rango.',
      ruleId: 'RN-PRG-06',
    });
    expect(pick(suggest(input(DB_PRESS, [last], { plannedSetsToday: 3 })))).toEqual({
      kind: 'hold',
      targetWeightKg: 8,
      message: `Mantén 8 kg. ${why(2, 3)}`,
      ruleId: 'RN-PRG-08',
    });
  });

  it('(c) y (q): una extra floja cuenta como hecha para RN-PRG-08', () => {
    const last = session('w1', [[14, 12, 2]], { ...RANGE, extras: [[6, 4, 0]] });
    expect(suggest(input(DB_PRESS, [last], { plannedSetsToday: 2 })).kind).toBe('increase');
    expect(suggest(input(DB_PRESS, [last], { plannedSetsToday: 3 })).detail).toBe(why(2, 3));
  });

  it('se compara con las hechas, no con las planificadas de la última vez', () => {
    const last = session('w1', times(3, [14, 12, 2]), { ...RANGE, planned: 2 });
    expect(suggest(input(DB_PRESS, [last], { plannedSetsToday: 3 })).kind).toBe('increase');
  });

  it('(d): sin las series de hoy no aplica', () => {
    expect(suggest(input(DB_PRESS, [row(2)], { plannedSetsToday: null })).kind).toBe('increase');
  });

  it('(e): si no tocaba subir, queda el hold de RN-PRG-07 con su texto', () => {
    const message = (set: [number, number, number | null]) => {
      const last = session('w1', times(2, set), RANGE);
      const s = suggest(input(DB_PRESS, [last], { plannedSetsToday: 3 }));
      expect(s.reason.ruleId).toBe('RN-PRG-07');
      return s.message;
    };
    expect(message([14, 10, 2])).toBe('Mantén 14 kg hasta llegar a 2 × 12.');
    expect(message([14, 12, 0])).toBe('Mantén 14 kg hasta llegar a 2 × 12.');
    expect(message([14, 12, null])).toBe('Mantén 14 kg. Anota el RIR para saber si puedes subir.');
  });

  it('(f), AC-5 y AC-6: las reglas 00 a 05 van antes', () => {
    const more = { plannedSetsToday: 3 };
    const pain = suggest(input(DB_PRESS, [row(2)], { ...more, painLevel: 5 }));
    expect(pick(pain)).toEqual({
      kind: 'decrease',
      targetWeightKg: 12,
      message: `Baja a 12 kg. ${PAIN_5}`,
      ruleId: 'RN-PRG-04',
    });
    for (const latest of [
      { level: 7, redFlags: [] },
      { level: 0, redFlags: ['numbness'] },
    ]) {
      const alarm = suggest(input(DB_PRESS, [row(2)], { ...more, latest }));
      expect(pick(alarm)).toEqual({
        kind: 'blocked',
        targetWeightKg: null,
        message: ALARM,
        ruleId: 'RN-PRG-01',
      });
    }
    const rule = (...args: Parameters<typeof input>) => suggest(input(...args)).reason.ruleId;
    expect(rule(DEADLIFT, [row(2)], more)).toBe('RN-PRG-00');
    expect(rule(DB_PRESS, [row(2)], { ...more, deload: true })).toBe('RN-PRG-02');
    expect(rule(DB_PRESS, [], more)).toBe('RN-PRG-03');
    const low = (id: string) => session(id, times(2, [14, 5, 2]), RANGE);
    expect(rule(DB_PRESS, [low('w2'), low('w1')], more)).toBe('RN-PRG-05');
  });

  it('(g): en reps y tiempo no aplica', () => {
    const reps = session('w1', times(2, [null, 8, null]), { range: [8, 10] });
    const secs = session('w1', times(2, [null, 40, null]), { range: [30, 45] });
    expect(suggest(input(DEAD_BUG, [reps], { plannedSetsToday: 3 })).kind).toBe('add_rep');
    expect(suggest(input(PLANK, [secs], { plannedSetsToday: 3 })).kind).toBe('add_rep');
  });

  it('(h): con history[0] solo de extras, se compara con la sesión que se evalúa', () => {
    const onlyExtras = session('w2', [], {
      ...RANGE,
      planned: 3,
      extras: times(3, [14, 12, 2]),
    });
    const s = suggest(input(DB_PRESS, [onlyExtras, row(2)], { plannedSetsToday: 3 }));
    expect(s.detail).toBe(why(2, 3));
    expect(s.reason).toEqual({ basedOnWorkoutId: 'w2' as ID, ruleId: 'RN-PRG-08' });
  });

  it('(i) y AC-8: en la escalera nombra la zona', () => {
    const hold = (weightKg: number) =>
      suggest(
        input(PULL_UP, [session('w1', times(2, [weightKg, 10, 2]))], { plannedSetsToday: 3 }),
      );
    expect(hold(-10).message).toBe(`Mantén 10 kg de asistencia. ${why(2, 3)}`);
    expect(hold(-10).targetWeightKg).toBe(-10);
    expect(hold(0).message).toBe(`Sigue sin asistencia. ${why(2, 3)}`);
    expect(hold(5).message).toBe(`Mantén 5 kg de lastre. ${why(2, 3)}`);
  });
});

describe('RN-PRG-13: las series del mensaje de subida (spec 010b §7 (p) y (q))', () => {
  const RANGE = { range: [8, 12] as [number, number] };
  const detail = (...args: Parameters<typeof session>) =>
    suggest(input(DB_PRESS, [session(...args)])).detail;

  it('(p): suma las extras al tope con al menos el peso de la sesión', () => {
    expect(
      detail('w1', [[14, 12, 2]], {
        ...RANGE,
        extras: [
          [14, 12, 0],
          [16, 12, null],
        ],
      }),
    ).toBe('La última vez hiciste 3 × 12 con 14 kg, el tope del rango.');
  });

  it('(p): más contadas que planificadas cuentan todas', () => {
    expect(detail('w1', times(3, [14, 12, 2]), { ...RANGE, planned: 2 })).toBe(
      'La última vez hiciste 3 × 12 con 14 kg, el tope del rango.',
    );
  });

  it('(p): M es la menor rep de esas mismas series, extra incluidas', () => {
    expect(detail('w1', [[14, 14, 2]], { ...RANGE, extras: [[14, 13, 2]] })).toBe(
      'La última vez hiciste 2 × 13 con 14 kg, el tope del rango.',
    );
  });

  it('(q): fuera las extras con menos peso, sin peso o por debajo del tope', () => {
    expect(
      detail('w1', [[14, 13, 2]], {
        ...RANGE,
        extras: [
          [8, 12, 2],
          [null, 12, 2],
          [14, 11, 2],
          [14, null, 2],
        ],
      }),
    ).toBe('La última vez hiciste 1 × 13 con 14 kg, el tope del rango.');
  });

  it('(q): en la escalera, una extra con más asistencia tampoco cuenta', () => {
    const s = suggest(
      input(PULL_UP, [
        session('w1', [[-5, 10, 2]], {
          extras: [
            [-10, 10, 2],
            [-5, 10, 2],
          ],
        }),
      ]),
    );
    expect(s.detail).toBe(
      'La última vez hiciste 2 × 10 con 5 kg de asistencia, el tope del rango.',
    );
  });
});
