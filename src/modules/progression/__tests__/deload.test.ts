import { describe, expect, it } from 'vitest';
import type { ID, LocalDate } from '@/shared/kernel';
import { deloadStatus, isStalled, manualWindow, type StalledInput } from '../domain/deload';
import type { DeloadStatus, ExerciseMetric, PrimarySession } from '../domain/types';

// Deload state (contract §6 and §6.2, plan of spec 011 §6.1 and §7): RN-PRG-20, 21 and 22, the
// examples of spec 011 AC-5 to AC-15 and the edge cases (a) to (k).
//
// Dates: the seed starts on Monday 4-ene-2027, so program week N starts on the Monday of ISO week
// N of 2027. Today is Wednesday 3-feb-2027 (week 5) unless a test says otherwise, so S1 to S4 are
// the ISO weeks starting on 4, 11, 18 and 25 of January.

const d = (s: string) => s as LocalDate;

const TODAY = d('2027-02-03');
const S1 = d('2027-01-04');
const S2 = d('2027-01-11');
const S3 = d('2027-01-18');
const S4 = d('2027-01-25');
const WEEKS = [S1, S2, S3, S4];

type Set = [weightKg: number | null, reps: number | null];

const primary = (
  exerciseId: string,
  date: LocalDate,
  sets: readonly Set[],
  metric: ExerciseMetric = 'weight',
): PrimarySession => ({
  exerciseId: exerciseId as ID,
  metric,
  date,
  sets: sets.map(([weightKg, reps]) => ({ weightKg, reps })),
});

/** The same best set every week S1 to S4 (on the Tuesday of each week). */
const flat = (exerciseId: string, set: Set, metric: ExerciseMetric = 'weight') =>
  WEEKS.map((monday) => primary(exerciseId, addTo(monday, 1), [set, set, set], metric));

function addTo(date: LocalDate, days: number): LocalDate {
  const t = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) + days * 864e5;
  return new Date(t).toISOString().slice(0, 10) as LocalDate;
}

/** AC-5: Prensa de piernas 100 × 10 and Press de banca 60 × 8 in S1 to S4. */
const AC5 = () => [...flat('leg-press', [100, 10]), ...flat('bench', [60, 8])];

const stalled = (sessions: readonly PrimarySession[], options: Partial<StalledInput> = {}) =>
  isStalled({
    today: TODAY,
    sessions,
    scheduledDeloadWeeks: [],
    manualDeloadFrom: null,
    ...options,
  });

/** Replaces the sessions of `exerciseId` in the week starting on `monday`. */
const replaceWeek = (
  sessions: readonly PrimarySession[],
  exerciseId: string,
  monday: LocalDate,
  sets: readonly Set[],
) => [
  ...sessions.filter((s) => !(s.exerciseId === exerciseId && s.date === addTo(monday, 1))),
  primary(exerciseId, addTo(monday, 2), sets),
];

describe('RN-PRG-22: manualWindow', () => {
  it('RN-PRG-22: del lunes 1-feb-2027 al domingo 7 (AC-16)', () => {
    expect(manualWindow(d('2027-02-01'))).toEqual({ from: '2027-02-01', to: '2027-02-07' });
  });

  it('RN-PRG-22: cruza el fin de mes y de año', () => {
    expect(manualWindow(d('2026-12-28'))).toEqual({ from: '2026-12-28', to: '2027-01-03' });
  });
});

describe('RN-PRG-21: isStalled', () => {
  it('AC-5: la misma mejor serie de S1 a S4 → estancado', () => {
    expect(stalled(AC5())).toBe(true);
  });

  it('AC-6: Press de banca llega a 60 × 9 en S3 → progreso por reps', () => {
    expect(stalled(replaceWeek(AC5(), 'bench', S3, [[60, 9]]))).toBe(false);
  });

  it('AC-7: Press de banca 62.5 × 6 en S4 → más peso es progreso aunque bajen las reps', () => {
    expect(stalled(replaceWeek(AC5(), 'bench', S4, [[62.5, 6]]))).toBe(false);
  });

  it('(e) un resultado peor o igual no es progreso: 57.5 × 12 después de 60 × 8', () => {
    expect(stalled(replaceWeek(AC5(), 'bench', S4, [[57.5, 12]]))).toBe(true);
  });

  it('AC-8: Dominadas de 10 kg de asistencia × 8 a 5 kg de asistencia × 6 → progreso', () => {
    const sessions = [
      ...flat('leg-press', [100, 10]),
      ...replaceWeek(flat('pull-up', [-10, 8]), 'pull-up', S4, [[-5, 6]]),
    ];
    expect(stalled(sessions)).toBe(false);
  });

  it('AC-8: más asistencia no es progreso aunque suban las reps (−10 < −5)', () => {
    const sessions = [
      ...flat('leg-press', [100, 10]),
      ...replaceWeek(flat('pull-up', [-5, 8]), 'pull-up', S4, [[-10, 10]]),
    ];
    expect(stalled(sessions)).toBe(true);
  });

  it('AC-9: alternar Dominadas (S1, S3) y Jalón al pecho (S2, S4) no compara → sin aviso', () => {
    const sessions = [
      primary('pull-up', addTo(S1, 1), [[-10, 8]]),
      primary('lat-pulldown', addTo(S2, 1), [[50, 10]]),
      primary('pull-up', addTo(S3, 1), [[-10, 8]]),
      primary('lat-pulldown', addTo(S4, 1), [[50, 10]]),
    ];
    expect(stalled(sessions)).toBe(false);
  });

  it('RN-PRG-21: un isPrimary hecho solo en una de las dos semanas no cuenta', () => {
    // Hack squat appears in S4 only: no comparison for it, and the week is still "without progress".
    const sessions = [...AC5(), primary('hack-squat', addTo(S4, 3), [[80, 10]])];
    expect(stalled(sessions)).toBe(true);
  });

  it('(g) basta con un par con progreso: progreso en S2 respecto de S1 → sin aviso', () => {
    expect(stalled(replaceWeek(AC5(), 'leg-press', S2, [[105, 8]]))).toBe(false);
  });

  it('(g) basta con un par con progreso: progreso en S3 y retroceso en S4 → sin aviso', () => {
    const sessions = replaceWeek(replaceWeek(AC5(), 'leg-press', S3, [[105, 8]]), 'leg-press', S4, [
      [100, 10],
    ]);
    expect(stalled(sessions)).toBe(false);
  });

  describe('(a) semanas', () => {
    it('AC-10: la semana en curso no cuenta para recomendar (lunes 1-feb, sin entrenar aún)', () => {
      expect(stalled(AC5(), { today: d('2027-02-01') })).toBe(true);
    });

    it('AC-10: la semana en curso no cuenta para dejar de recomendar (progreso hoy)', () => {
      const today = d('2027-02-01');
      const sessions = [...AC5(), primary('bench', today, [[70, 10]])];
      expect(stalled(sessions, { today })).toBe(true);
    });

    it('AC-10: el domingo de S4 es S4; el lunes siguiente es la semana en curso', () => {
      const sessions = [
        ...flat('bench', [60, 8]).filter((s) => s.date !== addTo(S4, 1)),
        primary('bench', d('2027-01-31'), [[60, 8]]),
        primary('bench', d('2027-02-01'), [[65, 8]]),
      ];
      expect(stalled(sessions)).toBe(true);
    });

    it('AC-10: el domingo de hoy también es la semana en curso', () => {
      const today = d('2027-02-07');
      const sessions = [...AC5(), primary('bench', today, [[70, 10]])];
      expect(stalled(sessions, { today })).toBe(true);
    });

    it('(a) lo anterior a S1 no cuenta: una semana previa más pesada no corta la racha', () => {
      const sessions = [...AC5(), primary('bench', d('2026-12-29'), [[80, 8]])];
      expect(stalled(sessions)).toBe(true);
    });

    it('(a) lo anterior a S1 no cuenta: S1 mejor que la semana previa no es progreso', () => {
      const sessions = [...AC5(), primary('bench', d('2027-01-03'), [[40, 8]])];
      expect(stalled(sessions)).toBe(true);
    });

    it('(a) hacen falta 4 semanas completas: con S2 a S4 iguales y sin S1 → sin aviso', () => {
      const sessions = AC5().filter((s) => s.date !== addTo(S1, 1));
      expect(stalled(sessions)).toBe(false);
    });

    it('(a) el orden de las sesiones no importa', () => {
      expect(stalled([...AC5()].reverse())).toBe(true);
      expect(stalled(replaceWeek(AC5(), 'bench', S3, [[60, 9]]).reverse())).toBe(false);
    });
  });

  describe('(b) mejor serie', () => {
    it('(b) se compara el peso antes que las reps: 60 × 10 en una semana de 60 × 8 y 62.5 × 3', () => {
      const sessions = replaceWeek(
        replaceWeek(flat('bench', [60, 8]), 'bench', S3, [
          [62.5, 3],
          [60, 8],
        ]),
        'bench',
        S4,
        [[60, 10]],
      );
      // S3's best is 62.5 × 3 (progress over S2); S4's best 60 × 10 is less than 62.5 × 3.
      expect(stalled(sessions)).toBe(false);
      // With 62.5 × 3 every week, a 60 × 10 in S4 does not beat it.
      const heavier = replaceWeek(flat('bench', [62.5, 3]), 'bench', S4, [
        [60, 10],
        [62.5, 3],
      ]);
      expect(stalled(heavier)).toBe(true);
    });

    it('(b) con el mismo peso, gana la de más reps dentro de la semana', () => {
      const sessions = replaceWeek(flat('bench', [60, 8]), 'bench', S4, [
        [60, 6],
        [60, 9],
        [60, 7],
      ]);
      expect(stalled(sessions)).toBe(false);
    });

    it('(b) null cuenta como 0: un peso null no supera a 60 × 8', () => {
      const sessions = replaceWeek(flat('bench', [60, 8]), 'bench', S4, [
        [60, 8],
        [null, 20],
        [60, null],
      ]);
      expect(stalled(sessions)).toBe(true);
    });

    it('(b) null cuenta como 0: 0 × 10 después de null × 8 es progreso por reps', () => {
      const sessions = replaceWeek(flat('bench', [null, 8]), 'bench', S4, [[0, 10]]);
      expect(stalled(sessions)).toBe(false);
    });

    it('(b) reps null cuentan como 0: 60 × 1 después de 60 × null es progreso', () => {
      const sessions = replaceWeek(flat('bench', [60, null]), 'bench', S4, [[60, 1]]);
      expect(stalled(sessions)).toBe(false);
    });

    it('(b) métrica time: solo cuentan los segundos (45 s después de 40 s es progreso)', () => {
      const sessions = [
        ...flat('plank', [null, 40], 'time').slice(0, 3),
        primary('plank', addTo(S4, 1), [[null, 45]], 'time'),
      ];
      expect(stalled(sessions)).toBe(false);
    });

    it('(b) métrica reps o time: el peso se ignora aunque venga', () => {
      const time = [
        ...flat('plank', [null, 40], 'time').slice(0, 3),
        primary('plank', addTo(S4, 1), [[5, 30]], 'time'),
      ];
      expect(stalled(time)).toBe(true);
      const reps = [
        ...flat('dead-bug', [null, 10], 'reps').slice(0, 3),
        primary('dead-bug', addTo(S4, 1), [[2.5, 10]], 'reps'),
      ];
      expect(stalled(reps)).toBe(true);
    });
  });

  it('(c) una sesión sin series se ignora: la semana queda sin ese ejercicio', () => {
    const sessions = [
      ...flat('bench', [60, 8]).filter((s) => s.date !== addTo(S3, 1)),
      primary('bench', addTo(S3, 1), []),
    ];
    expect(stalled(sessions)).toBe(false);
  });

  it('(c) una sesión sin series no rompe la comparación de los demás', () => {
    const sessions = [...AC5(), primary('bench', addTo(S3, 4), [])];
    expect(stalled(sessions)).toBe(true);
  });

  it('(d) varias sesiones en una semana: cuenta la mejor de todas', () => {
    const sessions = [...AC5(), primary('bench', addTo(S4, 3), [[60, 9]])];
    expect(stalled(sessions)).toBe(false);
  });

  it('(d) varias sesiones en una semana: una peor después no tapa a la mejor', () => {
    const sessions = [primary('bench', addTo(S4, 0), [[60, 9]]), ...AC5()];
    expect(stalled(sessions)).toBe(false);
  });

  it('AC-11: una semana sin entrenar corta la racha', () => {
    expect(stalled(AC5().filter((s) => s.date !== addTo(S3, 1)))).toBe(false);
  });

  it('(q) sin sesiones de isPrimary → sin estancamiento', () => {
    expect(stalled([])).toBe(false);
  });

  describe('(f) semanas de deload', () => {
    it.each([
      ['S1', S1],
      ['S2', S2],
      ['S3', S3],
      ['S4', S4],
    ])('AC-12: %s de deload en el plan corta la racha', (_name, monday) => {
      expect(stalled(AC5(), { scheduledDeloadWeeks: [monday] })).toBe(false);
    });

    it('AC-12: una semana de deload del plan fuera de S1-S4 no cuenta', () => {
      expect(stalled(AC5(), { scheduledDeloadWeeks: [d('2026-12-28'), d('2027-02-01')] })).toBe(
        true,
      );
    });

    it('AC-12: un deload manual que empieza el miércoles de S2 toca S2 y S3 y corta la racha', () => {
      expect(stalled(AC5(), { manualDeloadFrom: d('2027-01-13') })).toBe(false);
    });

    it('(f) un deload manual que solo toca S1 (empieza en la semana previa) corta la racha', () => {
      expect(stalled(AC5(), { manualDeloadFrom: d('2026-12-29') })).toBe(false);
    });

    it('(f) un deload manual que empieza en S4 y sigue en la semana en curso corta la racha', () => {
      expect(stalled(AC5(), { manualDeloadFrom: d('2027-01-27') })).toBe(false);
    });

    it('(f) un deload manual que empieza el domingo de S4 corta la racha', () => {
      expect(stalled(AC5(), { manualDeloadFrom: d('2027-01-31') })).toBe(false);
    });

    it('(f) un deload manual que termina el domingo antes de S1 no cuenta', () => {
      expect(stalled(AC5(), { manualDeloadFrom: d('2026-12-28') })).toBe(true);
    });

    it('(f) un deload manual de la semana en curso no cuenta', () => {
      expect(stalled(AC5(), { manualDeloadFrom: d('2027-02-01') })).toBe(true);
    });
  });
});

describe('RN-PRG-20, 22: deloadStatus', () => {
  const NONE: DeloadStatus = {
    active: false,
    activeReasons: [],
    recommended: false,
    recommendedReasons: [],
    manual: null,
  };
  const status = (options: Partial<Parameters<typeof deloadStatus>[0]> = {}) =>
    deloadStatus({
      today: TODAY,
      scheduled: false,
      manualDeloadFrom: null,
      stalled: false,
      painOverThreshold2x: false,
      ...options,
    });

  it('RN-PRG-20: sin ninguna causa → ni activo ni recomendado', () => {
    expect(status()).toEqual(NONE);
  });

  it('(h) AC-4: semana de deload del plan → activo por scheduled', () => {
    expect(status({ scheduled: true })).toEqual({
      ...NONE,
      active: true,
      activeReasons: ['scheduled'],
    });
  });

  it('(h) AC-16: deload manual de hoy → activo por manual, vigente hasta hoy + 6', () => {
    expect(status({ manualDeloadFrom: TODAY })).toEqual({
      ...NONE,
      active: true,
      activeReasons: ['manual'],
      manual: { from: TODAY, to: '2027-02-09', state: 'current' },
    });
  });

  it('(h) con los dos → activeReasons en orden scheduled, manual', () => {
    const s = status({ scheduled: true, manualDeloadFrom: d('2027-02-01') });
    expect(s.active).toBe(true);
    expect(s.activeReasons).toEqual(['scheduled', 'manual']);
  });

  it('(i) AC-19: activado el lunes 1-feb, el domingo 7 sigue vigente y el lunes 8 ya no', () => {
    const from = d('2027-02-01');
    expect(status({ today: d('2027-02-07'), manualDeloadFrom: from })).toEqual({
      ...NONE,
      active: true,
      activeReasons: ['manual'],
      manual: { from, to: '2027-02-07', state: 'current' },
    });
    expect(status({ today: d('2027-02-08'), manualDeloadFrom: from })).toEqual(NONE);
  });

  it('(i) manualDeloadFrom en el futuro → upcoming, no activo', () => {
    expect(status({ manualDeloadFrom: d('2027-02-08') })).toEqual({
      ...NONE,
      manual: { from: '2027-02-08', to: '2027-02-14', state: 'upcoming' },
    });
    expect(status({ manualDeloadFrom: d('2027-02-04') }).manual?.state).toBe('upcoming');
  });

  it('(j) AC-5: estancamiento solo → recomendado por stalled_3_weeks', () => {
    expect(status({ stalled: true })).toEqual({
      ...NONE,
      recommended: true,
      recommendedReasons: ['stalled_3_weeks'],
    });
  });

  it('(j) AC-13: dolor solo → recomendado por pain_2_sessions', () => {
    expect(status({ painOverThreshold2x: true })).toEqual({
      ...NONE,
      recommended: true,
      recommendedReasons: ['pain_2_sessions'],
    });
  });

  it('(j) AC-15: las dos causas → una recomendación con las dos, en orden fijo', () => {
    expect(status({ stalled: true, painOverThreshold2x: true })).toEqual({
      ...NONE,
      recommended: true,
      recommendedReasons: ['stalled_3_weeks', 'pain_2_sessions'],
    });
  });

  it('(j) AC-4: con el deload activo no hay recomendación ni razones', () => {
    for (const active of [{ scheduled: true }, { manualDeloadFrom: d('2027-02-01') }]) {
      const s = status({ ...active, stalled: true, painOverThreshold2x: true });
      expect(s.active).toBe(true);
      expect(s.recommended).toBe(false);
      expect(s.recommendedReasons).toEqual([]);
    }
  });

  it('(k) un deload manual programado (upcoming) apaga la recomendación', () => {
    const s = status({
      manualDeloadFrom: d('2027-02-08'),
      stalled: true,
      painOverThreshold2x: true,
    });
    expect(s.recommended).toBe(false);
    expect(s.recommendedReasons).toEqual([]);
    expect(s.active).toBe(false);
  });

  it('(i) un deload manual vencido no apaga la recomendación', () => {
    expect(status({ manualDeloadFrom: d('2027-01-20'), stalled: true })).toEqual({
      ...NONE,
      recommended: true,
      recommendedReasons: ['stalled_3_weeks'],
    });
  });
});
