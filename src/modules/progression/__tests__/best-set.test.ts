import { describe, expect, it } from 'vitest';
import { beats, bestOf, type BestSet } from '../domain/best-set';

// Best set (contract §3 and §6.3, plan of spec 012 §6.1): RN-PRG-21 and RN-PRG-25, cases (b) and
// (f) to (h). The same comparison as the stall check of spec 011.

type Set = [weightKg: number | null, reps: number | null];
const sets = (...list: Set[]) => list.map(([weightKg, reps]) => ({ weightKg, reps }));
const best = (weightKg: number | null, reps: number): BestSet => ({ weightKg, reps });

describe('bestOf', () => {
  it('RN-PRG-25: without sets there is no best set', () => {
    expect(bestOf('weight', [])).toBeNull();
    expect(bestOf('reps', [])).toBeNull();
  });

  it('RN-PRG-21 (b): weight first and, with the same weight, more reps (spec 012 AC-12)', () => {
    expect(bestOf('weight', sets([50, 8], [52.5, 6], [52.5, 7]))).toEqual(best(52.5, 7));
    expect(bestOf('weight', sets([52.5, 7], [52.5, 6], [50, 8]))).toEqual(best(52.5, 7));
  });

  it('RN-PRG-21 (b): more weight wins with fewer reps', () => {
    expect(bestOf('weight', sets([60, 10], [62.5, 6]))).toEqual(best(62.5, 6));
  });

  it('RN-PRG-25 (g): null weight or reps counts as 0', () => {
    expect(bestOf('weight', sets([null, 12]))).toEqual(best(0, 12));
    expect(bestOf('weight', sets([40, null]))).toEqual(best(40, 0));
    expect(bestOf('weight', sets([null, null], [-5, 3]))).toEqual(best(0, 0));
  });

  it('RN-PRG-25 (h): assistance and load compare with their sign', () => {
    expect(bestOf('weight', sets([-10, 8], [-5, 6]))).toEqual(best(-5, 6));
    expect(bestOf('weight', sets([-5, 10], [0, 6]))).toEqual(best(0, 6));
    expect(bestOf('weight', sets([0, 10], [2.5, 5]))).toEqual(best(2.5, 5));
  });

  it('RN-PRG-25: extras count like any other set (spec 012 AC-16)', () => {
    // bestOf receives the done sets, extras included; the last one is the extra.
    expect(bestOf('weight', sets([50, 8], [50, 8], [50, 8], [52.5, 6]))).toEqual(best(52.5, 6));
  });

  it.each(['reps', 'time'] as const)(
    'RN-PRG-25 (f): %s keeps only the reps, with weightKg null (spec 012 AC-15)',
    (metric) => {
      expect(bestOf(metric, sets([null, 45], [null, 50]))).toEqual(best(null, 50));
      expect(bestOf(metric, sets([null, 12], [null, null]))).toEqual(best(null, 12));
      // A set with weight is broken data: the weight is ignored.
      expect(bestOf(metric, sets([20, 10], [null, 12]))).toEqual(best(null, 12));
      expect(bestOf(metric, sets([null, 12], [20, 10]))).toEqual(best(null, 12));
    },
  );

  it('RN-PRG-25 (l): does not change the input', () => {
    const input = Object.freeze(sets([50, 8], [52.5, 6]).map((s) => Object.freeze(s)));
    expect(() => bestOf('weight', input)).not.toThrow();
  });
});

describe('beats', () => {
  it('RN-PRG-21 (e): strictly better; a tie does not beat', () => {
    expect(beats(best(52.5, 7), best(52.5, 7))).toBe(false);
    expect(beats(best(null, 12), best(null, 12))).toBe(false);
  });

  it('RN-PRG-21 (b): more weight beats, whatever the reps', () => {
    expect(beats(best(62.5, 6), best(60, 10))).toBe(true);
    expect(beats(best(60, 10), best(62.5, 6))).toBe(false);
  });

  it('RN-PRG-21 (b): with the same weight, more reps beat', () => {
    expect(beats(best(60, 9), best(60, 8))).toBe(true);
    expect(beats(best(60, 8), best(60, 9))).toBe(false);
  });

  it('RN-PRG-25 (h): less assistance beats more, and load beats body weight', () => {
    expect(beats(best(-5, 6), best(-10, 8))).toBe(true);
    expect(beats(best(0, 1), best(-5, 10))).toBe(true);
    expect(beats(best(2.5, 1), best(0, 10))).toBe(true);
    expect(beats(best(-10, 8), best(-5, 6))).toBe(false);
  });

  it('RN-PRG-25 (f): without weight, only the reps decide', () => {
    expect(beats(best(null, 50), best(null, 45))).toBe(true);
    expect(beats(best(null, 45), best(null, 50))).toBe(false);
  });
});
