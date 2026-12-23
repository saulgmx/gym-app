import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STEPS,
  gridDown,
  gridUp,
  ladderDown,
  ladderUp,
  movedSteps,
  weightDown,
  weightUp,
} from '../domain/steps';
import {
  STEP_OPTIONS,
  type Equipment,
  type ProgressionSteps,
  type StepKg,
  type StepName,
} from '../domain/types';

// Weight grid (RN-PRG-10, 11) and assistance/load ladder (RN-PRG-14), with the edge cases of the
// plan of spec 010 §7 (h), (i), (j), (p), (q), (r) and the examples of the contract §7. Weights off
// the grid follow RN-PRG-27: cases (a) to (h) of the contract §6.5 (spec 014).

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

  it.each([
    // [weight, step, result]
    [45, 10, 50],
    [14, 5, 15],
    [62, 2.5, 62.5],
    [21, 2, 22],
  ])('RN-PRG-27 (b): fuera de la rejilla, %s kg con paso %s sube a %s', (w, step, up) => {
    expect(gridUp(w, step)).toBe(up);
  });

  it('RN-PRG-27 (d): fuera de la rejilla el porcentaje también gana (barra 241 → 247.5)', () => {
    // max(siguiente(241) = 242.5, redondear(247.025) = 247.5)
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

  it('RN-PRG-27 (c): fuera de la rejilla baja al múltiplo de abajo (máquina 45, paso 10 → 40)', () => {
    expect(gridDown(45, 10, 'performance')).toBe(40);
    expect(gridDown(45, 10, 'pain')).toBe(40);
  });

  it('RN-PRG-27 (c): mancuerna 21 → 20 por rendimiento y 18 por dolor', () => {
    // rendimiento: min(anterior(21) = 20, redondear(19.95) = 20); dolor: min(20, abajo(18.9) = 18)
    expect(gridDown(21, 2, 'performance')).toBe(20);
    expect(gridDown(21, 2, 'pain')).toBe(18);
  });

  it('RN-PRG-27 (c): aunque el porcentaje redondee por encima del peso, baja (barra 4 → 2.5)', () => {
    // redondear(3.8) = 5; anterior(4) = 2.5
    expect(gridDown(4, 2.5, 'performance')).toBe(2.5);
  });

  it('RN-PRG-27 (e): por debajo de un paso baja a 0 (máquina 5, paso 10; 0.5, paso 2)', () => {
    expect(gridDown(5, 10, 'performance')).toBe(0);
    expect(gridDown(5, 10, 'pain')).toBe(0);
    expect(gridDown(0.5, 2, 'performance')).toBe(0);
    expect(gridDown(0.5, 2, 'pain')).toBe(0);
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

// Written by hand, not computed: what the formulas before spec 014 gave for weights on the grid.
describe('RN-PRG-27 (a): en la rejilla, el mismo resultado que antes de la spec 014', () => {
  it.each([
    // [step, weight, up, down by performance, down by pain]
    [1, 9, 10, 8, 8],
    [1, 40, 41, 38, 36],
    [1.25, 20, 21.25, 18.75, 17.5],
    [1.25, 100, 102.5, 95, 90],
    [2, 20, 22, 18, 18],
    [2, 60, 62, 58, 54],
    [2.5, 60, 62.5, 57.5, 52.5],
    [2.5, 200, 205, 190, 180],
    [5, 40, 45, 35, 35],
    [5, 200, 205, 190, 180],
    [10, 50, 60, 40, 40],
    [10, 300, 310, 290, 270],
  ])('paso %s: %s kg sube a %s; baja a %s y, por dolor, a %s', (step, w, up, perf, pain) => {
    expect(gridUp(w, step)).toBe(up);
    expect(gridDown(w, step, 'performance')).toBe(perf);
    expect(gridDown(w, step, 'pain')).toBe(pain);
  });
});

// Spec 010b, cases (j) to (o) of the contract §6.4; spec 014, cases (e) to (g) of §6.5.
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

  it('§6.4 (k): desde 10, RN-PRG-10 y 27 con paso 2 (10 → 12, 11 → 12, 20 → 22, 120 → 124)', () => {
    expect([10, 11, 20, 120].map((w) => up(w))).toEqual([12, 12, 22, 124]);
  });

  it('§6.4 (l), §6.5 (f′): desde menos de 12, paso 1; entre 10 y 12 nunca baja a 11', () => {
    expect(down(10)).toEqual([9, 9]);
    expect(down(10.5)).toEqual([10, 9]);
    expect(down(11)).toEqual([10, 9]);
    expect(down(11.5)).toEqual([10, 10]);
    expect(down(11.75)).toEqual([10, 10]);
    // RN-PRG-27: anterior(9.5) = 9; por dolor, abajo(8.55) = 8
    expect(down(9.5)).toEqual([9, 8]);
  });

  it('§6.4 (m): desde 12, RN-PRG-11 y 27 con paso 2 (12 → 10, 13 → 12 y 10, 40 → 38 y 36)', () => {
    expect(down(12)).toEqual([10, 10]);
    expect(down(13)).toEqual([12, 10]);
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

  describe('con otro paso de mancuerna (spec 014)', () => {
    const withStep = (dumbbell: StepKg): ProgressionSteps => ({
      ...DEFAULT_STEPS,
      incrementsKg: { ...DEFAULT_STEPS.incrementsKg, dumbbell },
    });
    const upWith = (w: number, step: StepKg) => weightUp(w, 'dumbbell', withStep(step));
    const downWith = (w: number, step: StepKg) => [
      weightDown(w, 'dumbbell', withStep(step), 'performance'),
      weightDown(w, 'dumbbell', withStep(step), 'pain'),
    ];

    it('§6.5 (f): 12 kg con paso 5 o 10 baja a 10, no a 5 ni a 0', () => {
      expect(downWith(12, 5)).toEqual([10, 10]);
      expect(downWith(12, 10)).toEqual([10, 10]);
    });

    it('RN-PRG-18: desde 12 kg justos ya usa el paso configurado (1 → 11, 1.25 → 11.25)', () => {
      expect(downWith(12, 1)).toEqual([11, 10]);
      expect(downWith(12, 1.25)).toEqual([11.25, 10]);
    });

    it.each([...STEP_OPTIONS])('§6.5 (f): desde 12 kg, el paso %s no baja de 10', (step) => {
      for (const w of [12, 12.25, 12.5, 13, 14, 15, 17.5, 20]) {
        expect(Math.min(...downWith(w, step))).toBeGreaterThanOrEqual(10);
      }
    });

    it('§6.5 (g): desde 10 sube con el paso (5 → 15, 10 → 20, 1.25 → 11.25)', () => {
      expect(([5, 10, 1.25] as const).map((step) => upWith(10, step))).toEqual([15, 20, 11.25]);
    });

    it.each([...STEP_OPTIONS])('§6.5 (g): el paso %s no cambia nada por debajo de 10', (step) => {
      expect([5, 8, 9.5].map((w) => upWith(w, step))).toEqual([6, 9, 10]);
      expect([8, 10, 11].map((w) => downWith(w, step))).toEqual([
        [7, 7],
        [9, 9],
        [10, 9],
      ]);
    });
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

  it('§6.5 (h): asistencia en 2.5 (−10 → −7.5) y lastre en 5 (0 → 5)', () => {
    const custom: ProgressionSteps = {
      incrementsKg: { ...DEFAULT_STEPS.incrementsKg, bodyweight: 5 },
      assistanceStepKg: 2.5,
    };
    expect(ladderUp(-10, custom)).toBe(-7.5);
    expect(ladderUp(0, custom)).toBe(5);
    // Por dolor, dos escalones, cada uno con el paso de su zona.
    expect(ladderDown(5, custom, 2)).toBe(-2.5);
    expect(ladderDown(10, custom, 2)).toBe(0);
    expect(ladderDown(0, custom, 2)).toBe(-5);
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

describe('movedSteps (RN-PRG-28)', () => {
  const NAMES: StepName[] = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'assistance'];
  const valueOf = (steps: ProgressionSteps, name: StepName) =>
    name === 'assistance' ? steps.assistanceStepKg : steps.incrementsKg[name];

  it('las opciones son 1, 1.25, 2, 2.5, 5 y 10 kg', () => {
    expect(STEP_OPTIONS).toEqual([1, 1.25, 2, 2.5, 5, 10]);
  });

  it.each(NAMES)(
    '%s recorre las opciones hasta 10 y de vuelta hasta 1, sin tocar los demás',
    (name) => {
      const walk = (from: ProgressionSteps, direction: 'up' | 'down') => {
        const seen: ProgressionSteps[] = [from];
        for (let i = 0; i < 5; i++) {
          seen.push(movedSteps(seen.at(-1) ?? from, name, direction));
        }
        return seen;
      };
      const lowest = walk(DEFAULT_STEPS, 'down').at(-1) ?? DEFAULT_STEPS;
      const up = walk(lowest, 'up');
      const down = walk(up.at(-1) ?? lowest, 'down');

      expect(up.map((s) => valueOf(s, name))).toEqual([1, 1.25, 2, 2.5, 5, 10]);
      expect(down.map((s) => valueOf(s, name))).toEqual([10, 5, 2.5, 2, 1.25, 1]);
      for (const other of NAMES.filter((n) => n !== name)) {
        expect(up.map((s) => valueOf(s, other))).toEqual(
          up.map(() => valueOf(DEFAULT_STEPS, other)),
        );
      }
    },
  );

  it('(i) en un extremo devuelve los mismos pasos, sin copiarlos', () => {
    const ends: ProgressionSteps = {
      incrementsKg: { ...DEFAULT_STEPS.incrementsKg, barbell: 1, machine: 10 },
      assistanceStepKg: 10,
    };
    expect(movedSteps(ends, 'barbell', 'down')).toBe(ends);
    expect(movedSteps(ends, 'machine', 'up')).toBe(ends);
    expect(movedSteps(ends, 'assistance', 'up')).toBe(ends);
  });

  it('no modifica los pasos que recibe', () => {
    const before = structuredClone(DEFAULT_STEPS);
    movedSteps(DEFAULT_STEPS, 'cable', 'up');
    movedSteps(DEFAULT_STEPS, 'assistance', 'down');
    expect(DEFAULT_STEPS).toEqual(before);
  });
});
