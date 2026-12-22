import type { HealthApi } from '@/modules/health';
import { lightWeeks, type PlanApi } from '@/modules/plan';
import type { PrefillSuggestion, SuggestionProvider, TrainingApi } from '@/modules/training';
import {
  addDays,
  err,
  ok,
  startOfIsoWeek,
  type Clock,
  type ID,
  type LocalDate,
  type Result,
} from '@/shared/kernel';
import { deloadStatus, isStalled } from '../domain/deload';
import { DEFAULT_STEPS, movedSteps } from '../domain/steps';
import { suggest } from '../domain/suggest';
import type {
  DeloadStatus,
  PrimarySession,
  ProgressionError,
  ProgressionSettings,
  ProgressionSteps,
  SessionInput,
  StepName,
  Suggestion,
  SuggestionKind,
} from '../domain/types';
import { defaultExerciseId, weeklyBest, type WeeklyBest } from '../domain/weekly-best';
import type { SettingsStore } from './ports';

// Use cases of `progression` (docs/modules/progression.md §4, plans of spec 010 §6.2 and spec 011
// §6.3). Suggestions and the deload state are computed when read (spec 010 decision 12); only the
// manual deload and the steps of Ajustes (spec 014) are stored. Errors are not caught here: training catches the prefill's
// (RN-TRN-16) and the hooks catch theirs (spec 010 §6.4).

export interface ProgressionDeps {
  clock: Clock;
  // listWorkouts and getBlocks: spec 012, for getProgress.
  training: Pick<TrainingApi, 'getExerciseHistory' | 'listWorkouts'>;
  // The original plan, not the one compose decorates (spec 011 plan §6.4).
  plan: Pick<PlanApi, 'getExercises' | 'listExercises' | 'getPosition' | 'getBlocks'>;
  health: Pick<HealthApi, 'getPainSummary' | 'getPainForWorkouts'>;
}

/**
 * `plannedSets`: the sets planned for today (RN-PRG-08), or null in a read without a session.
 * Required, so the prefill and the banner cannot differ by a forgotten argument (spec 010b).
 */
export interface SuggestionRequest {
  exerciseId: ID;
  plannedSets: number | null;
}

export interface ProgressionApi {
  /** null if the exercise is not in the catalog. */
  getSuggestion(exerciseId: ID, plannedSets: number | null): Promise<Suggestion | null>;
  /** Without the ids that are not in the catalog; with a repeated id, its first request counts. */
  getSuggestions(requests: readonly SuggestionRequest[]): Promise<Map<ID, Suggestion>>;
  /** Implements training's port (RN-PRG-16). */
  suggestionProvider: SuggestionProvider;
  /** RN-PRG-20, 21. */
  getDeloadStatus(today: LocalDate): Promise<DeloadStatus>;
  /** RN-PRG-22, for the plan compose decorates (RN-PRG-23). */
  isManualDeloadActive(date: LocalDate): Promise<boolean>;
  /** RN-PRG-22, case (o). */
  startManualDeload(today: LocalDate): Promise<Result<DeloadStatus, ProgressionError>>;
  /** RN-PRG-22, case (p). */
  endManualDeload(today: LocalDate): Promise<Result<DeloadStatus, ProgressionError>>;
  /** RN-PRG-28; DEFAULT_STEPS if none was saved (spec 014). */
  getSteps(): Promise<ProgressionSteps>;
  /** RN-PRG-28: to the next value of STEP_OPTIONS; at an end nothing changes. */
  moveStep(step: StepName, direction: 'up' | 'down'): Promise<ProgressionSteps>;
  /** RN-PRG-25, 26 (spec 012). */
  getProgress(today: LocalDate): Promise<Progress>;
}

type Exercise = Awaited<ReturnType<ProgressionDeps['plan']['listExercises']>>[number];

/** Contract §4: the progress of one exercise; `weeks` is never empty. */
export interface ExerciseProgress {
  exercise: Exercise;
  weeks: WeeklyBest[];
}

/** Contract §4: the "Ejercicio" tab of "Progreso". */
export interface Progress {
  /** Only those with weeks, in the catalog's order (by id, as listExercises). */
  exercises: ExerciseProgress[];
  /** RN-PRG-26; null only if exercises is empty. */
  defaultExerciseId: ID | null;
}

/** `suggest` evaluates the first two valid sessions; skipped ones need room (plan §6.1). */
const HISTORY_LIMIT = 5;

const TONE: Record<SuggestionKind, PrefillSuggestion['tone']> = {
  increase: 'up',
  add_rep: 'up',
  hold: 'hold',
  decrease: 'down',
  first_time: 'neutral',
  deload: 'neutral',
  blocked: 'blocked',
};

// RN-PRG-16: the weight is targetWeightKg, which the domain leaves null in blocked and first_time
// (contract §6.1). `reps` stays undefined: training does not use it.
export function toPrefill(suggestion: Suggestion): PrefillSuggestion {
  return {
    weightKg: suggestion.targetWeightKg,
    message: suggestion.message,
    tone: TONE[suggestion.kind],
  };
}

type History = Awaited<ReturnType<ProgressionDeps['training']['getExerciseHistory']>>;

const toSessionInput = (session: History[number]): SessionInput => ({
  workoutId: session.workoutId,
  repRange: session.repRange,
  plannedSets: session.plannedSets,
  sets: session.sets.map(({ weightKg, reps, rir, isExtra }) => ({ weightKg, reps, rir, isExtra })),
});

/** Contract §6.2 (o) and (p): the state of the manual deload alone, as the domain sees it. */
const manualOnly = (today: LocalDate, scheduled: boolean, row: ProgressionSettings | null) =>
  deloadStatus({
    today,
    scheduled,
    manualDeloadFrom: row?.manualDeloadFrom ?? null,
    stalled: false,
    painOverThreshold2x: false,
  });

/** S1 to S4 (RN-PRG-21 (a)): the Mondays of the 4 complete ISO weeks before today's. */
const previousMondays = (today: LocalDate) => {
  const current = startOfIsoWeek(today);
  return [28, 21, 14, 7].map((days) => addDays(current, -days));
};

export function createProgression(
  deps: ProgressionDeps & { settings: SettingsStore },
): ProgressionApi {
  const { clock, training, plan, health, settings } = deps;

  const manualFrom = async () => (await settings.get())?.manualDeloadFrom ?? null;

  /**
   * What a suggestion takes from the plan's position and the stored row, read once: the active
   * part of the deload (RN-PRG-20, case (r)) and the steps (RN-PRG-28).
   */
  async function readSettings(today: LocalDate) {
    const [position, row] = await Promise.all([plan.getPosition(today), settings.get()]);
    return {
      deload: manualOnly(today, position.isDeloadWeek, row).active,
      steps: row?.steps ?? DEFAULT_STEPS,
    };
  }

  // Contract §4, "Lecturas en lote" and "Detalle de las lecturas".
  async function getSuggestions(
    requests: readonly SuggestionRequest[],
  ): Promise<Map<ID, Suggestion>> {
    const plannedSets = new Map<ID, number | null>();
    for (const request of requests) {
      if (!plannedSets.has(request.exerciseId)) {
        plannedSets.set(request.exerciseId, request.plannedSets); // §6.4 (r)
      }
    }
    const ids = [...plannedSets.keys()];
    if (ids.length === 0) return new Map();
    const [exercises, summary, { deload, steps }] = await Promise.all([
      plan.getExercises(ids),
      health.getPainSummary(),
      readSettings(clock.today()),
    ]);
    const histories = await Promise.all(
      exercises.map((e) => training.getExerciseHistory(e.id, { limit: HISTORY_LIMIT })),
    );
    const lastIds = histories.flatMap((h) => (h[0] ? [h[0].workoutId] : []));
    const pains = await health.getPainForWorkouts(lastIds);

    const now = clock.now();
    const latest = summary.latest
      ? { level: summary.latest.level, redFlags: summary.latest.redFlags }
      : null;
    return new Map(
      exercises.map((exercise, i) => {
        const history = histories[i] ?? [];
        const last = history[0];
        const suggestion = suggest({
          exercise: {
            id: exercise.id,
            equipment: exercise.equipment,
            metric: exercise.metric,
            lumbarRisk: exercise.lumbarRisk,
          },
          history: history.map(toSessionInput),
          pain: {
            lastSessionLevel: last ? (pains.get(last.workoutId)?.level ?? null) : null,
            latest,
            threshold: summary.threshold,
          },
          steps, // RN-PRG-28
          deload, // RN-PRG-02
          plannedSetsToday: plannedSets.get(exercise.id) ?? null, // RN-PRG-08
          now,
        });
        return [exercise.id, suggestion];
      }),
    );
  }

  /** The ISO weeks among S1-S4 that touch a deload week of the plan (RN-PRG-21 (f)). */
  async function scheduledDeloadWeeks(mondays: LocalDate[]): Promise<LocalDate[]> {
    // A program week that touches an ISO week contains its Monday or its Sunday (plan §6.3).
    const touched = await Promise.all(
      mondays.map(async (monday) => {
        const ends = await Promise.all([
          plan.getPosition(monday),
          plan.getPosition(addDays(monday, 6)),
        ]);
        return ends.some((p) => p.isDeloadWeek);
      }),
    );
    return mondays.filter((_, i) => touched[i]);
  }

  /** Sessions of the isPrimary exercises before this week; the domain ignores those before S1. */
  async function primarySessions(before: LocalDate): Promise<PrimarySession[]> {
    const primary = (await plan.listExercises()).filter((e) => e.isPrimary);
    const histories = await Promise.all(
      primary.map((e) => training.getExerciseHistory(e.id, { before })),
    );
    return primary.flatMap((exercise, i) =>
      (histories[i] ?? []).map((session) => ({
        exerciseId: exercise.id,
        metric: exercise.metric,
        date: session.date,
        // Only done sets (RN-TRN-08), extras included (RN-PRG-21 (d)).
        sets: session.sets.map(({ weightKg, reps }) => ({ weightKg, reps })),
      })),
    );
  }

  // Contract §4, "Estado de deload".
  async function getDeloadStatus(today: LocalDate): Promise<DeloadStatus> {
    const mondays = previousMondays(today);
    const [position, weeks, sessions, summary, from] = await Promise.all([
      plan.getPosition(today),
      scheduledDeloadWeeks(mondays),
      primarySessions(startOfIsoWeek(today)),
      health.getPainSummary(),
      manualFrom(),
    ]);
    return deloadStatus({
      today,
      scheduled: position.isDeloadWeek,
      manualDeloadFrom: from,
      stalled: isStalled({ today, sessions, scheduledDeloadWeeks: weeks, manualDeloadFrom: from }),
      painOverThreshold2x: summary.overThresholdTwice,
    });
  }

  // RN-PRG-22 (o): only without an active or upcoming deload. The position is read before the
  // transaction, which cannot wait on other modules.
  async function startManualDeload(
    today: LocalDate,
  ): Promise<Result<DeloadStatus, ProgressionError>> {
    const { isDeloadWeek } = await plan.getPosition(today);
    const started = await settings.update((row) => {
      const status = manualOnly(today, isDeloadWeek, row);
      if (status.active || status.manual !== null) return { write: null, result: false };
      return { write: { ...row, id: 'singleton', manualDeloadFrom: today }, result: true };
    });
    if (!started) {
      return err({
        code: 'progression/deload-already-active',
        message: 'A deload is already active or scheduled (RN-PRG-22)',
      });
    }
    return ok(await getDeloadStatus(today));
  }

  // RN-PRG-22 (p): with a current or upcoming manual deload; rewrites the row without the field.
  async function endManualDeload(
    today: LocalDate,
  ): Promise<Result<DeloadStatus, ProgressionError>> {
    const ended = await settings.update((row) => {
      if (row === null || manualOnly(today, false, row).manual === null) {
        return { write: null, result: false };
      }
      const rest: ProgressionSettings = { ...row };
      delete rest.manualDeloadFrom;
      return { write: rest, result: true };
    });
    if (!ended) {
      return err({
        code: 'progression/no-manual-deload',
        message: 'There is no current or upcoming manual deload (RN-PRG-22)',
      });
    }
    return ok(await getDeloadStatus(today));
  }

  const getSteps = async () => (await settings.get())?.steps ?? DEFAULT_STEPS;

  // RN-PRG-28: the neighbour is chosen inside the transaction, from the stored value, so two quick
  // taps move twice (j) and the manual deload stays (k).
  const moveStep = (step: StepName, direction: 'up' | 'down') =>
    settings.update((row) => {
      const current = row?.steps ?? DEFAULT_STEPS;
      const steps = movedSteps(current, step, direction);
      const write = steps === current ? null : { ...row, id: 'singleton' as const, steps };
      return { write, result: steps };
    });

  // Contract §4, "Progreso" (plan of spec 012 §6.2). Every read in one Promise.all chain, so a
  // rejection rejects getProgress with that error and nothing half done (case (aa)).
  async function getProgress(today: LocalDate): Promise<Progress> {
    const [position, blocks, catalog, from] = await Promise.all([
      plan.getPosition(today),
      plan.getBlocks(),
      plan.listExercises(),
      manualFrom(),
    ]);
    const { startDate } = position;
    // The whole history, without limit: every week of the program. Only the catalog's exercises
    // are read, so one no longer in it does not appear (spec §7).
    const [histories, workouts] = await Promise.all([
      Promise.all(catalog.map((e) => training.getExerciseHistory(e.id))),
      training.listWorkouts({ from: startDate, to: today }),
    ]);

    const light = lightWeeks(blocks); // RN-PLN-31
    const exercises = catalog.flatMap((exercise, i): ExerciseProgress[] => {
      const weeks = weeklyBest({
        metric: exercise.metric,
        sessions: (histories[i] ?? []).map(({ workoutId, date, programWeek, sets }) => ({
          workoutId,
          date,
          programWeek,
          sets: sets.map(({ weightKg, reps }) => ({ weightKg, reps })),
        })),
        startDate,
        lightWeeks: light,
        manualDeloadFrom: from,
      });
      return weeks.length > 0 ? [{ exercise, weeks }] : [];
    });

    // RN-PRG-26: the most recent closed session of the program, first in RN-TRN-26's order (z).
    // An exercise has done sets in it if its history has a session with its workoutId.
    const latest = workouts[0];
    const doneInLatest = new Set(
      catalog
        .filter((_, i) => histories[i]?.some((s) => s.workoutId === latest?.id))
        .map((e) => e.id),
    );
    return {
      exercises,
      defaultExerciseId: defaultExerciseId({
        latest: latest?.items ?? [],
        doneInLatest,
        isPrimary: (id) => catalog.some((e) => e.id === id && e.isPrimary),
        candidates: exercises.map((e) => e.exercise.id),
      }),
    };
  }

  async function getSuggestion(
    exerciseId: ID,
    plannedSets: number | null,
  ): Promise<Suggestion | null> {
    return (await getSuggestions([{ exerciseId, plannedSets }])).get(exerciseId) ?? null;
  }

  return {
    getSuggestion,
    getSuggestions,
    suggestionProvider: {
      async getPrefill(exerciseId, plannedSets) {
        const suggestion = await getSuggestion(exerciseId, plannedSets);
        return suggestion ? toPrefill(suggestion) : null;
      },
    },
    getDeloadStatus,
    async isManualDeloadActive(date) {
      return manualOnly(date, false, await settings.get()).manual?.state === 'current';
    },
    startManualDeload,
    endManualDeload,
    getSteps,
    moveStep,
    getProgress,
  };
}
