import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STEPS,
  gridDown,
  gridUp,
  ladderDown,
  ladderUp,
  weightDown,
  weightUp,
} from '../domain/steps';
import type { Equipment, ProgressionSteps } from '../domain/types';

// Weight grid (RN-PRG-10, 11) and assistance/load ladder (RN-PRG-14), with the edge cases of the
// plan of spec 010 §7 (h), (i), (j), (p), (q), (r) and the examples of the contract §7.

describe('DEFAULT_STEPS (contract §2)', () => {
  it('§7 (r): barra 2.5, mancuerna 2, máquina 5, polea 2.5, lastre 2.5 y asistencia 5', () => {
    expect(DEFAULT_STEPS).toEqual({
      incrementsKg: { barbell: 2.5, dumbbell: 2, machine: 5, cable: 2.5, bodyweight: 2.5 },
      assistanceStepKg: 5,
    });
  });
});

describe('gridUp (RN-PRG-10)', () => {
  it('RN-PRG-10: barra 60 → 62.5 (60 × 1.025 = 61.5 redondea a 62.5)', () => {
    expect(gridUp(60, 2.5)).toBe(62.5);
  });

  it('RN-PRG-10: mancuerna 20 → 22 (nunca menos de un paso)', () => {
    expect(gridUp(20, 2)).toBe(22);
  });

  it('RN-PRG-10: el porcentaje gana al paso con pesos altos (barra 200 → 205)', () => {
    expect(gridUp(200, 2.5)).toBe(205);
  });

  it('§7 (h): fuera de la rejilla sube al múltiplo de arriba (mancuerna 21 → 24)', () => {
    expect(gridUp(21, 2)).toBe(24);
  });

  it('§7 (h): fuera de la rejilla con el porcentaje (barra 241 → 247.5)', () => {
    // max(arriba(243.5) = 245, redondear(247.025) = 247.5)
    expect(gridUp(241, 2.5)).toBe(247.5);
  });

  it('§7 (i): empate al redondear va arriba (máquina 100 → 105; barra 250 → 257.5)', () => {
    expect(gridUp(100, 5)).toBe(105);
    // 250 × 1.025 = 256.25, justo entre 255 y 257.5
    expect(gridUp(250, 2.5)).toBe(257.5);
  });

  it('centésimas enteras: mancuerna 120 → 124 (120 × 1.025 = 123 es un empate exacto)', () => {
    // En coma flotante 120 × 1.025 / 2 = 61.4999…, que redondea a 122.
    expect(gridUp(120, 2)).toBe(124);
    expect(gridUp(200, 2)).toBe(206);
  });

  it('RN-PRG-10: desde 0 sube un paso', () => {
    expect(gridUp(0, 2.5)).toBe(2.5);
  });
});

describe('gridDown (RN-PRG-11)', () => {
  it('RN-PRG-11: barra 60 → 57.5 por rendimiento y 52.5 por dolor', () => {
    expect(gridDown(60, 2.5, 'performance')).toBe(57.5);
    expect(gridDown(60, 2.5, 'pain')).toBe(52.5);
  });

  it('RN-PRG-11: máquina 40 → 35 por rendimiento y por dolor (al menos un paso)', () => {
    expect(gridDown(40, 5, 'performance')).toBe(35);
    expect(gridDown(40, 5, 'pain')).toBe(35);
  });

  it('RN-PRG-11: el porcentaje gana al paso con pesos altos (barra 100 → 95 y 90)', () => {
    expect(gridDown(100, 2.5, 'performance')).toBe(95);
    expect(gridDown(100, 2.5, 'pain')).toBe(90);
  });

  it('§7 (h): rendimiento redondea al más cercano; dolor, hacia abajo (barra 85)', () => {
    // 85 × 0.95 = 80.75 → 80; 85 × 0.90 = 76.5 → 75 (al más cercano sería 77.5)
    expect(gridDown(85, 2.5, 'performance')).toBe(80);
    expect(gridDown(85, 2.5, 'pain')).toBe(75);
  });

  it('§7 (h): fuera de la rejilla baja al múltiplo de abajo (mancuerna 21 → 18)', () => {
    // rendimiento: min(abajo(19) = 18, redondear(19.95) = 20); dolor: min(18, abajo(18.9) = 18)
    expect(gridDown(21, 2, 'performance')).toBe(18);
    expect(gridDown(21, 2, 'pain')).toBe(18);
  });

  it('§7 (i): empate al redondear por rendimiento va arriba (barra 75 → 72.5)', () => {
    // 75 × 0.95 = 71.25, justo entre 70 y 72.5; abajo(72.5) = 72.5
    expect(gridDown(75, 2.5, 'performance')).toBe(72.5);
    // con 150: 142.5 exacto
    expect(gridDown(150, 2.5, 'performance')).toBe(142.5);
  });

  it('§7 (j): nunca < 0 (barra 2.5 → 0; mancuerna 1 → 0)', () => {
    expect(gridDown(2.5, 2.5, 'performance')).toBe(0);
    expect(gridDown(2.5, 2.5, 'pain')).toBe(0);
    expect(gridDown(1, 2, 'performance')).toBe(0);
    expect(gridDown(1, 2, 'pain')).toBe(0);
  });

  it('§7 (j): con w = 0 se queda en 0', () => {
    expect(gridDown(0, 2.5, 'performance')).toBe(0);
    expect(gridDown(0, 5, 'pain')).toBe(0);
  });
});

// Spec 010b, cases (j) to (o) of the contract §6.4.
describe('weightUp y weightDown (RN-PRG-18)', () => {
  const up = (w: number, equipment: Equipment = 'dumbbell') =>
    weightUp(w, equipment, DEFAULT_STEPS);
  const down = (w: number, equipment: Equipment = 'dumbbell') => [
    weightDown(w, equipment, DEFAULT_STEPS, 'performance'),
    weightDown(w, equipment, DEFAULT_STEPS, 'pain'),
  ];

  it.each([
    // [weight, up, down by performance, down by pain]: the table of spec 010b §5
    [5, 6, 4, 4],
    [8, 9, 7, 7],
    [9, 10, 8, 8],
    [10, 12, 9, 9],
    [12, 14, 10, 10],
    [14, 16, 12, 12],
  ])(
    'RN-PRG-18: mancuerna de %s kg: sube a %s; baja a %s y, por dolor, a %s',
    (w, u, perf, pain) => {
      expect(up(w)).toBe(u);
      expect(down(w)).toEqual([perf, pain]);
    },
  );

  it('§6.4 (j): desde menos de 10, el siguiente entero (0 → 1, 5.5 → 6, 9.5 y 9.75 → 10)', () => {
    expect([0, 0.5, 5.5, 9.5, 9.75].map((w) => up(w))).toEqual([1, 1, 6, 10, 10]);
  });

  it('§6.4 (k): desde 10, RN-PRG-10 con paso 2 (11 → 14, 20 → 22, 120 → 124)', () => {
    expect([11, 20, 120].map((w) => up(w))).toEqual([14, 22, 124]);
  });

  it('§6.4 (l): desde menos de 12, paso 1; un peso que no existe nunca baja a 11', () => {
    expect(down(11)).toEqual([10, 9]);
    expect(down(11.5)).toEqual([10, 10]);
    expect(down(11.75)).toEqual([10, 10]);
    expect(down(9.5)).toEqual([8, 8]);
  });

  it('§6.4 (m): desde 12, RN-PRG-11 con paso 2 (13 → 10, 40 → 38 y 36)', () => {
    expect(down(13)).toEqual([10, 10]);
    expect(down(40)).toEqual([38, 36]);
  });

  it('§6.4 (n): nunca < 0 (1 → 0, 0.5 → 0, 0 → 0)', () => {
    expect([1, 0.5, 0].map((w) => down(w))).toEqual([
      [0, 0],
      [0, 0],
      [0, 0],
    ]);
  });

  it('§6.4 (o): los demás equipos no cambian por debajo de 10 kg', () => {
    expect(up(5, 'machine')).toBe(10);
    expect(up(5, 'barbell')).toBe(7.5);
    expect(up(5, 'cable')).toBe(7.5);
    expect(down(10, 'machine')).toEqual([5, 5]);
    expect(down(5, 'barbell')).toEqual([2.5, 2.5]);
  });

  it('desde 10 usa el incremento que recibe (spec 014)', () => {
    const wide: ProgressionSteps = {
      ...DEFAULT_STEPS,
      incrementsKg: { ...DEFAULT_STEPS.incrementsKg, dumbbell: 4 },
    };
    expect(weightUp(20, 'dumbbell', wide)).toBe(24);
    expect(weightDown(20, 'dumbbell', wide, 'performance')).toBe(16);
  });
});

describe('ladderUp y ladderDown (RN-PRG-14)', () => {
  const steps: ProgressionSteps = DEFAULT_STEPS;

  it('RN-PRG-14: sube un escalón: −10 → −5 → 0 → 2.5 → 5', () => {
    expect(ladderUp(-10, steps)).toBe(-5);
    expect(ladderUp(-5, steps)).toBe(0);
    expect(ladderUp(0, steps)).toBe(2.5);
    expect(ladderUp(2.5, steps)).toBe(5);
  });

  it('RN-PRG-14: baja un escalón: 5 → 2.5 → 0 → −5 → −10', () => {
    expect(ladderDown(5, steps, 1)).toBe(2.5);
    expect(ladderDown(2.5, steps, 1)).toBe(0);
    expect(ladderDown(0, steps, 1)).toBe(-5);
    expect(ladderDown(-5, steps, 1)).toBe(-10);
  });

  it('§7 (q): por dolor, dos escalones y cruza el 0 (2.5 → −5; 5 → 0; −5 → −15)', () => {
    expect(ladderDown(2.5, steps, 2)).toBe(-5);
    expect(ladderDown(5, steps, 2)).toBe(0);
    expect(ladderDown(-5, steps, 2)).toBe(-15);
  });

  it('§7 (p): fuera de la escalera (−7.5) sube a −5, baja a −10 y por dolor a −15', () => {
    expect(ladderUp(-7.5, steps)).toBe(-5);
    expect(ladderDown(-7.5, steps, 1)).toBe(-10);
    expect(ladderDown(-7.5, steps, 2)).toBe(-15);
  });

  it('§7 (p): fuera de la escalera cerca del 0 y en el lastre (−2.5, 3.75)', () => {
    expect(ladderUp(-2.5, steps)).toBe(0);
    expect(ladderDown(-2.5, steps, 1)).toBe(-5);
    expect(ladderUp(3.75, steps)).toBe(5);
    expect(ladderDown(3.75, steps, 1)).toBe(2.5);
    expect(ladderDown(3.75, steps, 2)).toBe(0);
  });

  it('RN-PRG-14: usa los pasos que recibe (asistencia 10, lastre 5)', () => {
    const wide: ProgressionSteps = { ...DEFAULT_STEPS, assistanceStepKg: 10 };
    const load: ProgressionSteps = {
      incrementsKg: { ...DEFAULT_STEPS.incrementsKg, bodyweight: 5 },
      assistanceStepKg: 5,
    };
    expect(ladderUp(-20, wide)).toBe(-10);
    expect(ladderDown(0, wide, 1)).toBe(-10);
    expect(ladderUp(0, load)).toBe(5);
    expect(ladderDown(10, load, 1)).toBe(5);
  });

  it('centésimas enteras: pasos de 1.25 sin errores de coma flotante', () => {
    const fine: ProgressionSteps = {
      incrementsKg: { ...DEFAULT_STEPS.incrementsKg, bodyweight: 1.25 },
      assistanceStepKg: 2.5,
    };
    expect(ladderUp(3.75, fine)).toBe(5);
    expect(ladderDown(3.75, fine, 2)).toBe(1.25);
    expect(ladderDown(-7.5, fine, 1)).toBe(-10);
  });
});
