import { describe, expect, it } from 'vitest';
import { addDays, type ID, type LocalDate } from '@/shared/kernel';
import type { ExerciseMetric } from '../domain/types';
import {
  defaultExerciseId,
  weeklyBest,
  type DefaultExerciseInput,
  type ProgressSession,
  type WeeklyBestInput,
} from '../domain/weekly-best';

// Weekly progress (contract §3 and §6.3, plan of spec 012 §6.1, §6.2 and §7): RN-PRG-25 with
// cases (a) to (l) and the examples of spec 012 AC-12 to AC-19 and AC-24; RN-PRG-26 with cases
// (u) to (y) and AC-7.
//
// Dates: the seed starts on Monday 4-ene-2027, so program week N starts on START + 7 × (N − 1).
// Week 6 starts on Monday 8-feb-2027; its Friday is the 12th (AC-13).

const d = (s: string) => s as LocalDate;
const id = (s: string) => s as ID;

const START = d('2027-01-04');
/** Seed: weeks 1, 5 and 9 have a factor below 1 and week 15 is the deload block (RN-PLN-31). */
const SEED_LIGHT = [1, 5, 9, 15];

/** Day of a program week: 0 = Monday … 6 = Sunday. */
const day = (week: number, weekday = 1) => addDays(START, 7 * (week - 1) + weekday);

type Set = [weightKg: number | null, reps: number | null];

let sequence = 0;
const session = (
  week: number | null,
  date: LocalDate,
  sets: readonly Set[],
  workoutId = `w${String(++sequence)}`,
): ProgressSession => ({
  workoutId: id(workoutId),
  date,
  programWeek: week,
  sets: sets.map(([weightKg, reps]) => ({ weightKg, reps })),
});
/** A session on the Tuesday of its program week. */
const inWeek = (week: number, sets: readonly Set[], workoutId?: string) =>
  session(week, day(week), sets, workoutId);

const run = (
  sessions: readonly ProgressSession[],
  options: Partial<WeeklyBestInput> & { metric?: ExerciseMetric } = {},
) =>
  weeklyBest({
    metric: 'weight',
    sessions,
    startDate: START,
    lightWeeks: [],
    manualDeloadFrom: null,
    ...options,
  });

/** week → "weight × reps", to read the results at a glance. */
const summary = (rows: ReturnType<typeof run>) =>
  rows.map((r) => `${String(r.week)}: ${String(r.weightKg ?? '-')} × ${String(r.reps)}`);
const lightOf = (rows: ReturnType<typeof run>) =>
  Object.fromEntries(rows.map((r) => [r.week, r.light]));

describe('weeklyBest', () => {
  it('RN-PRG-25 (a): without sessions there are no weeks', () => {
    expect(run([])).toEqual([]);
  });

  it('RN-PRG-25 (b): sessions before startDate or without programWeek are ignored (AC-19)', () => {
    const before = session(3, addDays(START, -1), [[100, 10]]);
    const outside = session(null, day(2), [[100, 10]]);
    expect(run([before, outside])).toEqual([]);
    expect(summary(run([before, outside, inWeek(2, [[40, 8]])]))).toEqual(['2: 40 × 8']);
  });

  it('RN-PRG-25 (b): a session on startDate counts', () => {
    expect(summary(run([session(1, START, [[30, 8]])]))).toEqual(['1: 30 × 8']);
  });

  it('RN-PRG-25 (c): a session without sets is ignored, and so is its week (AC-18)', () => {
    const rows = run([inWeek(2, [[40, 8]]), inWeek(3, []), inWeek(4, [[42.5, 8]])]);
    expect(summary(rows)).toEqual(['2: 40 × 8', '4: 42.5 × 8']);
  });

  it('RN-PRG-25 (c): a week whose only session has no sets does not hide the others', () => {
    const rows = run([inWeek(3, []), inWeek(3, [[45, 6]], 'real')]);
    expect(rows).toEqual([
      { week: 3, weightKg: 45, reps: 6, workoutId: id('real'), date: day(3), light: false },
    ]);
  });

  it('AC-12: the best set of the week, by weight and then reps', () => {
    const rows = run([
      inWeek(
        6,
        [
          [50, 8],
          [52.5, 6],
          [52.5, 7],
        ],
        'bench',
      ),
    ]);
    expect(rows).toEqual([
      { week: 6, weightKg: 52.5, reps: 7, workoutId: id('bench'), date: day(6), light: false },
    ]);
  });

  it('RN-PRG-25 (d): two sessions in a week give one entry, with the date of the best (AC-13)', () => {
    const tuesday = session(6, day(6, 1), [[52.5, 6]], 'tue');
    const friday = session(6, day(6, 4), [[52.5, 8]], 'fri');
    const expected = {
      week: 6,
      weightKg: 52.5,
      reps: 8,
      workoutId: id('fri'),
      date: d('2027-02-12'),
      light: false,
    };
    expect(run([tuesday, friday])).toEqual([expected]);
    expect(run([friday, tuesday])).toEqual([expected]);
  });

  it('RN-PRG-25 (d): the earlier session keeps the week when its set is better', () => {
    const tuesday = session(6, day(6, 1), [[55, 5]], 'tue');
    const friday = session(6, day(6, 4), [[52.5, 8]], 'fri');
    for (const sessions of [
      [tuesday, friday],
      [friday, tuesday],
    ]) {
      const [row] = run(sessions);
      expect(row).toMatchObject({ weightKg: 55, reps: 5, workoutId: id('tue'), date: day(6, 1) });
    }
  });

  it('RN-PRG-25 (e): on an exact tie, the most recent date wins in any order', () => {
    const tuesday = session(6, day(6, 1), [[52.5, 8]], 'tue');
    const friday = session(6, day(6, 4), [[52.5, 8]], 'fri');
    expect(run([tuesday, friday])[0]?.workoutId).toBe('fri');
    expect(run([friday, tuesday])[0]?.workoutId).toBe('fri');
  });

  it('RN-PRG-25 (e): on an exact tie on the same date, the last one of the input wins', () => {
    const first = session(6, day(6), [[52.5, 8]], 'first');
    const second = session(6, day(6), [[52.5, 8]], 'second');
    expect(run([first, second])[0]?.workoutId).toBe('second');
    expect(run([second, first])[0]?.workoutId).toBe('first');
  });

  it.each(['reps', 'time'] as const)(
    'RN-PRG-25 (f): %s keeps only the reps, with weightKg null (AC-15)',
    (metric) => {
      const rows = run([inWeek(2, [[null, 45]]), inWeek(2, [[null, 50]])], { metric });
      expect(rows).toMatchObject([{ week: 2, weightKg: null, reps: 50 }]);
      // Broken data: a set with weight does not win by its weight.
      const broken = run([inWeek(2, [[20, 10]]), inWeek(2, [[null, 12]], 'twelve')], { metric });
      expect(broken).toMatchObject([{ weightKg: null, reps: 12, workoutId: id('twelve') }]);
    },
  );

  it('RN-PRG-25 (g): null weight or reps counts as 0', () => {
    expect(summary(run([inWeek(2, [[null, 12]]), inWeek(3, [[40, null]])]))).toEqual([
      '2: 0 × 12',
      '3: 40 × 0',
    ]);
  });

  it('RN-PRG-25 (h): assistance and load compare with their sign (AC-14)', () => {
    const rows = run([
      inWeek(6, [[-10, 8]]),
      inWeek(7, [[-5, 6]]),
      inWeek(8, [[0, 6]]),
      inWeek(10, [[2.5, 5]]),
    ]);
    expect(summary(rows)).toEqual(['6: -10 × 8', '7: -5 × 6', '8: 0 × 6', '10: 2.5 × 5']);
    expect(
      summary(
        run([
          inWeek(6, [
            [-10, 10],
            [-5, 6],
          ]),
          inWeek(6, [[0, 3]]),
        ]),
      ),
    ).toEqual(['6: 0 × 3']);
  });

  it('AC-16: extra sets count', () => {
    const rows = run([
      inWeek(3, [
        [50, 8],
        [50, 8],
        [50, 8],
        [52.5, 6],
      ]),
    ]);
    expect(summary(rows)).toEqual(['3: 52.5 × 6']);
  });

  it('RN-PRG-25: weeks come out ascending whatever the input order', () => {
    const rows = run([inWeek(10, [[50, 8]]), inWeek(2, [[40, 8]]), inWeek(1, [[30, 8]])]);
    expect(rows.map((r) => r.week)).toEqual([1, 2, 10]);
  });

  it('RN-PRG-25: the week is programWeek, not the date', () => {
    // A session recorded on a later day still belongs to its program week.
    expect(run([session(4, day(5, 2), [[40, 8]])])).toMatchObject([{ week: 4, date: day(5, 2) }]);
  });

  it('RN-PRG-25 (i): a week in lightWeeks is light', () => {
    const rows = run([inWeek(1, [[30, 8]]), inWeek(2, [[40, 8]])], { lightWeeks: [1] });
    expect(lightOf(rows)).toEqual({ 1: true, 2: false });
  });

  it('RN-PRG-25 (j): a manual deload from the Wednesday of week 7 marks weeks 7 and 8', () => {
    const sessions = [6, 7, 8, 9].map((w) => inWeek(w, [[50, 8]]));
    const rows = run(sessions, { manualDeloadFrom: day(7, 2) });
    expect(lightOf(rows)).toEqual({ 6: false, 7: true, 8: true, 9: false });
  });

  it('RN-PRG-25 (j): the window is 7 days, both ends included', () => {
    const sessions = [5, 6, 7, 8].map((w) => inWeek(w, [[50, 8]]));
    // From Monday: only its own week.
    expect(lightOf(run(sessions, { manualDeloadFrom: day(7, 0) }))).toEqual({
      5: false,
      6: false,
      7: true,
      8: false,
    });
    // From Sunday: that week and the next one.
    expect(lightOf(run(sessions, { manualDeloadFrom: day(6, 6) }))).toEqual({
      5: false,
      6: true,
      7: true,
      8: false,
    });
    // From Tuesday: up to the Monday of the next week.
    expect(lightOf(run(sessions, { manualDeloadFrom: day(5, 1) }))).toEqual({
      5: true,
      6: true,
      7: false,
      8: false,
    });
  });

  it('AC-17: seed light weeks and a manual deload from the Wednesday of week 7', () => {
    const sessions = [1, 5, 6, 7, 8, 9, 15].map((w) => inWeek(w, [[50, 8]]));
    const rows = run(sessions, { lightWeeks: SEED_LIGHT, manualDeloadFrom: day(7, 2) });
    expect(lightOf(rows)).toEqual({
      1: true,
      5: true,
      6: false,
      7: true,
      8: true,
      9: true,
      15: true,
    });
  });

  it('RN-PRG-25 (k): a manual deload before startDate marks only the weeks it crosses', () => {
    const sessions = [1, 2].map((w) => inWeek(w, [[50, 8]]));
    // Friday before the start: its window ends on the Thursday of week 1.
    expect(lightOf(run(sessions, { manualDeloadFrom: addDays(START, -3) }))).toEqual({
      1: true,
      2: false,
    });
    // A week before the start: its window ends on the Sunday before week 1.
    expect(lightOf(run(sessions, { manualDeloadFrom: addDays(START, -7) }))).toEqual({
      1: false,
      2: false,
    });
  });

  it('RN-PRG-25 (k): a manual deload in the future marks no week with sets', () => {
    const sessions = [1, 2].map((w) => inWeek(w, [[50, 8]]));
    expect(lightOf(run(sessions, { manualDeloadFrom: day(10, 2) }))).toEqual({
      1: false,
      2: false,
    });
  });

  it('RN-PRG-25 (l): does not change the input', () => {
    const sessions = Object.freeze(
      [inWeek(3, [[50, 8]]), inWeek(1, [[40, 8]])].map((s) =>
        Object.freeze({ ...s, sets: Object.freeze(s.sets.map((set) => Object.freeze(set))) }),
      ),
    );
    const lightWeeks = Object.freeze([1]);
    expect(summary(run(sessions, { lightWeeks }))).toEqual(['1: 40 × 8', '3: 50 × 8']);
  });
});

describe('defaultExerciseId', () => {
  const item = (exerciseId: string, order: number) => ({ exerciseId: id(exerciseId), order });

  const pick = (input: Partial<DefaultExerciseInput> & { primary?: readonly string[] }) => {
    const { primary = [], ...rest } = input;
    return defaultExerciseId({
      latest: [],
      doneInLatest: new Set(),
      isPrimary: (exerciseId) => primary.includes(exerciseId),
      candidates: [],
      ...rest,
    });
  };

  it('AC-7: the first isPrimary item with done sets of the latest session', () => {
    expect(
      pick({
        latest: [item('leg-press', 1), item('leg-curl', 2)],
        doneInLatest: new Set([id('leg-press'), id('leg-curl')]),
        primary: ['leg-press'],
        candidates: [id('leg-curl'), id('leg-press')],
      }),
    ).toBe('leg-press');
  });

  it('RN-PRG-26 (u): an isPrimary in item 3 wins over items 1 and 2 without it', () => {
    expect(
      pick({
        latest: [item('a', 1), item('b', 2), item('c', 3)],
        doneInLatest: new Set([id('a'), id('b'), id('c')]),
        primary: ['c'],
        candidates: [id('a'), id('b'), id('c')],
      }),
    ).toBe('c');
  });

  it('RN-PRG-26: items go by order, not by their position in the input', () => {
    expect(
      pick({
        latest: [item('c', 3), item('b', 2), item('a', 1)],
        doneInLatest: new Set([id('a'), id('b'), id('c')]),
        primary: ['b', 'c'],
        candidates: [id('c'), id('b'), id('a')],
      }),
    ).toBe('b');
  });

  it('RN-PRG-26 (v): without an isPrimary with done sets, the first item with done sets', () => {
    expect(
      pick({
        latest: [item('c', 3), item('a', 1), item('b', 2)],
        doneInLatest: new Set([id('b'), id('c')]),
        candidates: [id('a'), id('b'), id('c')],
      }),
    ).toBe('b');
  });

  it('RN-PRG-26 (w): an isPrimary without done sets in the latest session is skipped', () => {
    expect(
      pick({
        latest: [item('primary', 1), item('other', 2)],
        doneInLatest: new Set([id('other')]),
        primary: ['primary'],
        candidates: [id('other'), id('primary')],
      }),
    ).toBe('other');
  });

  it("RN-PRG-26 (x'): an item outside candidates is skipped, even if isPrimary", () => {
    expect(
      pick({
        latest: [item('gone', 1), item('primary', 2), item('other', 3)],
        doneInLatest: new Set([id('gone'), id('primary'), id('other')]),
        primary: ['gone', 'primary'],
        candidates: [id('other'), id('primary')],
      }),
    ).toBe('primary');
    expect(
      pick({
        latest: [item('gone', 1), item('other', 2)],
        doneInLatest: new Set([id('gone'), id('other')]),
        candidates: [id('x'), id('other')],
      }),
    ).toBe('other');
  });

  it('RN-PRG-26 (x): none of its exercises in candidates → the first candidate', () => {
    expect(
      pick({
        latest: [item('gone', 1)],
        doneInLatest: new Set([id('gone')]),
        primary: ['gone'],
        candidates: [id('first'), id('second')],
      }),
    ).toBe('first');
  });

  it('RN-PRG-26 (x): without a latest session → the first candidate', () => {
    expect(pick({ candidates: [id('first'), id('second')] })).toBe('first');
  });

  it('RN-PRG-26 (x): items without done sets fall back to the first candidate', () => {
    expect(
      pick({
        latest: [item('a', 1)],
        doneInLatest: new Set(),
        primary: ['a'],
        candidates: [id('b'), id('a')],
      }),
    ).toBe('b');
  });

  it('RN-PRG-26 (y): without candidates → null', () => {
    expect(pick({})).toBeNull();
    expect(
      pick({ latest: [item('a', 1)], doneInLatest: new Set([id('a')]), primary: ['a'] }),
    ).toBeNull();
  });
});
