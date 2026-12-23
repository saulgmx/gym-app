import { describe, expect, it } from 'vitest';
import type { ID } from '@/shared/kernel';
import { suggest } from '../domain/suggest';
import type {
  Equipment,
  ExerciseMetric,
  LumbarRisk,
  SessionInput,
  SuggestInput,
} from '../domain/types';
import { input, session, times } from './fixtures';

// P-1 as a property (RN-PRG-00, AC-16, AC-27): over a test catalog with `high` exercises and a set
// of histories and pain states, a `high` exercise is always `blocked` with no weight, and the
// output is always for the same exercise that came in.

const EQUIPMENT: Equipment[] = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight'];
const METRICS: ExerciseMetric[] = ['weight', 'reps', 'time'];
const RISKS: LumbarRisk[] = ['low', 'medium', 'high'];

const CATALOG: SuggestInput['exercise'][] = EQUIPMENT.flatMap((equipment) =>
  METRICS.flatMap((metric) =>
    RISKS.map((lumbarRisk) => ({
      id: `${equipment}-${metric}-${lumbarRisk}` as ID,
      equipment,
      metric,
      lumbarRisk,
    })),
  ),
);

function histories(metric: ExerciseMetric): SessionInput[][] {
  const w = (kg: number) => (metric === 'weight' ? kg : null);
  const top = (id: string, kg: number) => session(id, times(3, [w(kg), 10, 1]));
  const low = (id: string, kg: number) => session(id, times(3, [w(kg), 3, 0]));
  return [
    [],
    [top('w1', 60)],
    [top('w1', 0)],
    [top('w1', -10)],
    [low('w2', 60), low('w1', 60)],
    [low('w2', -5), low('w1', -5)],
    [session('w1', [], { planned: 3, extras: [[w(40), 10, 1]] })],
    [
      session(
        'w1',
        [
          [w(60), 10, null],
          [w(60), 8, 1],
        ],
        { planned: 3 },
      ),
    ],
  ];
}

const PAIN: Pick<NonNullable<Parameters<typeof input>[2]>, 'painLevel' | 'latest'>[] = [
  { painLevel: 0, latest: { level: 0, redFlags: [] } },
  { painLevel: 5, latest: { level: 5, redFlags: [] } },
  { painLevel: null, latest: null },
  { painLevel: 2, latest: { level: 8, redFlags: [] } },
  { painLevel: 0, latest: { level: 0, redFlags: ['numbness'] } },
];

const PLANNED_TODAY = [null, 1, 3, 5];

function* cases() {
  for (const exercise of CATALOG) {
    for (const history of histories(exercise.metric)) {
      for (const pain of PAIN) {
        for (const deload of [false, true]) {
          // Sets planned for today (RN-PRG-08): none, fewer, the same and more than the 3 done.
          for (const plannedSetsToday of PLANNED_TODAY) {
            yield input(exercise, history, { ...pain, deload, plannedSetsToday });
          }
        }
      }
    }
  }
}

describe('P-1: seguridad lumbar como propiedad', () => {
  it('AC-16 y RN-PRG-00: un ejercicio high siempre da blocked y nunca un peso', () => {
    let checked = 0;
    for (const c of cases()) {
      if (c.exercise.lumbarRisk !== 'high') continue;
      const s = suggest(c);
      expect(s.kind).toBe('blocked');
      expect(s.targetWeightKg).toBeNull();
      expect(s.targetReps).toBeNull();
      expect(s.reason.ruleId).toBe('RN-PRG-00');
      checked++;
    }
    expect(checked).toBe(5 * 3 * 8 * 5 * 2 * 4);
  });

  it('AC-28 (spec 011) y RN-PRG-00: con el deload activo, un ejercicio high sigue en blocked', () => {
    let checked = 0;
    for (const c of cases()) {
      if (c.exercise.lumbarRisk !== 'high' || !c.deload) continue;
      const s = suggest(c);
      expect(s.kind).toBe('blocked');
      expect(s.targetWeightKg).toBeNull();
      checked++;
    }
    expect(checked).toBe(5 * 3 * 8 * 5 * 4);
  });

  it('RN-PRG-08: las series de hoy solo cambian una subida, y solo para mantener el peso', () => {
    let held = 0;
    for (const c of cases()) {
      if (c.plannedSetsToday === null) continue;
      const without = suggest({ ...c, plannedSetsToday: null });
      const s = suggest(c);
      if (s.reason.ruleId === 'RN-PRG-08') {
        expect(without.kind).toBe('increase');
        expect(s.kind).toBe('hold');
        expect(s.targetWeightKg).toBeLessThan(without.targetWeightKg ?? 0);
        held++;
      } else {
        expect(s).toEqual(without);
      }
    }
    expect(held).toBeGreaterThan(0);
  });

  it('AC-27: la salida es siempre para el mismo ejercicio de la entrada', () => {
    for (const c of cases()) {
      expect(suggest(c).exerciseId).toBe(c.exercise.id);
    }
  });

  it('RN-PRG-01: con alarma o dolor ≥ 7 ningún ejercicio recibe peso', () => {
    for (const c of cases()) {
      const latest = c.pain.latest;
      if (latest === null || (latest.level < 7 && latest.redFlags.length === 0)) continue;
      const s = suggest(c);
      expect(s.kind).toBe('blocked');
      expect(s.targetWeightKg).toBeNull();
    }
  });

  it('RN-PRG-11, 12: nunca un peso negativo fuera de la escalera, ni peso en reps o tiempo', () => {
    for (const c of cases()) {
      const s = suggest(c);
      if (c.exercise.metric !== 'weight') expect(s.targetWeightKg).toBeNull();
      else if (c.exercise.equipment !== 'bodyweight' && s.targetWeightKg !== null) {
        expect(s.targetWeightKg).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
