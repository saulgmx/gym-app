import { suggestionText, type DecreaseReason, type RepUnit, type TextInput } from './messages';
import { ladderDown, ladderUp, weightDown, weightUp } from './steps';
import type { SessionInput, SessionSet, Suggestion, SuggestInput, SuggestionKind } from './types';

// RN-PRG-00 to 08 and 10 to 18, in order of precedence (08 goes before 06): the first rule that
// applies wins (contract §6, edge cases in §6.1 and §6.4). Pure: the time and the steps come in as parameters (P-5).

const ALERT_LEVEL = 7; // RN-PRG-01: pain 7-10 is the alert band (RN-HLT-02)

interface Outcome {
  kind: SuggestionKind;
  ruleId: string;
  text: TextInput;
  targetWeightKg?: number | null;
  targetReps?: [number, number] | null;
  targetRir?: [number, number] | null;
}

/** A session as the rules read it: the counted sets (done, not extra) and its weight `w`. */
interface Evaluated {
  session: SessionInput;
  counted: readonly SessionSet[];
  /** §7 (a): the lowest weight of the counted sets (with assistance, the most help). */
  weightKg: number;
  /** Lowest reps of the counted sets. */
  lowestReps: number;
}

const repsOf = (set: SessionSet): number => set.reps ?? 0;

/** Tolerated data (contract §6.1): a null weight, or a negative one outside the ladder, is 0. */
function weightOf(set: SessionSet, ladder: boolean): number {
  const kg = set.weightKg ?? 0;
  return ladder ? kg : Math.max(0, kg);
}

function evaluate(session: SessionInput, ladder: boolean): Evaluated | null {
  const counted = session.sets.filter((set) => !set.isExtra);
  if (counted.length === 0) return null; // §7 (c): not a valid session
  return {
    session,
    counted,
    weightKg: Math.min(...counted.map((set) => weightOf(set, ladder))),
    lowestReps: Math.min(...counted.map(repsOf)),
  };
}

/** RN-PRG-05, §7 (f): some counted set under the minimum of that session's range. */
const underMin = (e: Evaluated): boolean =>
  e.counted.some((set) => repsOf(set) < e.session.repRange[0]);

function outcome(input: SuggestInput): Outcome {
  const { exercise, history, pain, steps } = input;

  // RN-PRG-00 (P-1)
  if (exercise.lumbarRisk === 'high') {
    return { kind: 'blocked', ruleId: 'RN-PRG-00', text: { type: 'blocked_risk' } };
  }

  // RN-PRG-01: from the latest pain entry of any session (spec 010 decision 10)
  const latest = pain.latest;
  if (latest !== null && (latest.level >= ALERT_LEVEL || latest.redFlags.length > 0)) {
    return { kind: 'blocked', ruleId: 'RN-PRG-01', text: { type: 'blocked_alarm' } };
  }

  const byWeight = exercise.metric === 'weight';
  const zones = byWeight && exercise.equipment === 'bodyweight';
  const valid = history
    .map((session) => evaluate(session, zones))
    .filter((e): e is Evaluated => e !== null);
  const last = valid[0];
  const previous = valid[1];

  // RN-PRG-02
  if (input.deload) {
    const weightKg = last !== undefined && byWeight ? last.weightKg : null;
    return {
      kind: 'deload',
      ruleId: 'RN-PRG-02',
      text: { type: 'deload', weightKg, zones },
      targetWeightKg: weightKg,
      targetReps: last === undefined ? null : [...last.session.repRange],
      targetRir: [4, 4],
    };
  }

  // RN-PRG-03
  if (last === undefined) {
    return {
      kind: 'first_time',
      ruleId: 'RN-PRG-03',
      text: { type: 'first_time' },
      targetRir: [3, 4],
    };
  }

  const [min, max] = last.session.repRange; // RN-PRG-15
  const w = last.weightKg;
  const unit: RepUnit = exercise.metric === 'time' ? 'time' : 'reps';

  // RN-PRG-04: pain of history[0], valid or not (§7 (m): over the threshold, no entry = no pain)
  const painLevel = pain.lastSessionLevel ?? 0;
  const painReason: DecreaseReason | null =
    painLevel > pain.threshold ? { cause: 'pain', level: painLevel } : null;
  // RN-PRG-05: the two latest valid sessions, both under their minimum, with the same weight
  const performanceReason: DecreaseReason | null =
    previous !== undefined && underMin(last) && underMin(previous) && previous.weightKg === w
      ? { cause: 'performance', minReps: min }
      : null;
  const decrease = painReason ?? performanceReason;
  const decreaseRule = painReason !== null ? 'RN-PRG-04' : 'RN-PRG-05';

  if (!byWeight) return byRepsOrTime(last, decrease, decreaseRule, unit);

  if (decrease !== null) {
    let target: number;
    if (zones) {
      target = ladderDown(w, steps, decrease.cause === 'pain' ? 2 : 1);
      // §7 (o): below 0 only if a counted set of the evaluated sessions had assistance
      const assisted = [last, previous].some(
        (e) => e?.counted.some((set) => (set.weightKg ?? 0) < 0) === true,
      );
      if (!assisted) target = Math.max(0, target);
    } else {
      target = weightDown(w, exercise.equipment, steps, decrease.cause);
    }
    if (target === w) {
      // §7 (j), (o): no decrease possible
      return {
        kind: 'hold',
        ruleId: decreaseRule,
        text: { type: 'hold_floor', weightKg: w, reason: decrease, zones },
        targetWeightKg: w,
        targetReps: [min, max],
      };
    }
    return {
      kind: 'decrease',
      ruleId: decreaseRule,
      text: { type: 'decrease', fromKg: w, toKg: target, reason: decrease, zones },
      targetWeightKg: target,
      targetReps: [min, max],
    };
  }

  // RN-PRG-06: every planned set counted, all at the top with RIR ≥ 1 (§7 (d), (e))
  const { counted, session } = last;
  const complete = counted.length >= session.plannedSets && last.lowestReps >= max;
  if (complete && counted.every((set) => (set.rir ?? 0) >= 1)) {
    // RN-PRG-08: more sets today than done the last time, extras included → the weight waits.
    const doneSets = session.sets.length;
    const setsToday = input.plannedSetsToday ?? 0;
    if (setsToday > doneSets) {
      return {
        kind: 'hold',
        ruleId: 'RN-PRG-08',
        text: {
          type: 'hold_more_sets',
          weightKg: w,
          fromSets: doneSets,
          toSets: setsToday,
          zones,
        },
        targetWeightKg: w,
        targetReps: [min, max],
      };
    }
    const target = zones ? ladderUp(w, steps) : weightUp(w, exercise.equipment, steps);
    // RN-PRG-13: the sets at the top with the session's weight; every counted one is (§6.4 (p), (q)).
    const atTop = session.sets.filter((set) => repsOf(set) >= max && weightOf(set, zones) >= w);
    return {
      kind: 'increase',
      ruleId: 'RN-PRG-06',
      text: {
        type: 'increase',
        fromKg: w,
        toKg: target,
        sets: atTop.length,
        reps: Math.min(...atTop.map(repsOf)),
        zones,
      },
      targetWeightKg: target,
      targetReps: [min, max],
    };
  }

  // RN-PRG-07; §7 (e): when an empty RIR is the only thing that kept it from going up
  const missingRirOnly = complete && counted.every((set) => set.rir !== 0);
  return {
    kind: 'hold',
    ruleId: 'RN-PRG-07',
    text: missingRirOnly
      ? { type: 'hold_missing_rir', weightKg: w, zones }
      : { type: 'hold', weightKg: w, sets: session.plannedSets, maxReps: max, zones },
    targetWeightKg: w,
    targetReps: [min, max],
  };
}

/** RN-PRG-12: `reps` and `time` metrics, without weight. */
function byRepsOrTime(
  last: Evaluated,
  decrease: DecreaseReason | null,
  decreaseRule: string,
  unit: RepUnit,
): Outcome {
  const [min, max] = last.session.repRange;
  if (decrease?.cause === 'pain') {
    return {
      kind: 'decrease',
      ruleId: decreaseRule,
      text: { type: 'decrease_min', unit, min, level: decrease.level },
      targetReps: [min, min],
    };
  }
  if (decrease !== null) {
    return {
      kind: 'hold',
      ruleId: decreaseRule,
      text: { type: 'hold_min', unit, min },
      targetReps: [min, min],
    };
  }
  if (last.lowestReps >= max) {
    return {
      kind: 'hold',
      ruleId: 'RN-PRG-12',
      text: { type: 'hold_top', unit, target: max },
      targetReps: [max, max],
    };
  }
  // §7 (k): +1 rep or +5 s over the lowest counted, never past the top
  const target = Math.min(max, last.lowestReps + (unit === 'time' ? 5 : 1));
  return {
    kind: 'add_rep',
    ruleId: 'RN-PRG-12',
    text: { type: 'add_rep', unit, target, last: last.lowestReps, sets: last.counted.length },
    targetReps: [target, target],
  };
}

export function suggest(input: SuggestInput): Suggestion {
  const result = outcome(input);
  return {
    exerciseId: input.exercise.id,
    kind: result.kind,
    targetWeightKg: result.targetWeightKg ?? null,
    targetReps: result.targetReps ?? null,
    targetRir: result.targetRir ?? null,
    ...suggestionText(result.text),
    reason: {
      basedOnWorkoutId: input.history[0]?.workoutId ?? null,
      ruleId: result.ruleId,
    },
    computedAt: input.now,
  };
}
