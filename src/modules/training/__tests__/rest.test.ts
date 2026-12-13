import { describe, expect, it } from 'vitest';
import type { ID, Instant, LocalDate } from '@/shared/kernel';
import {
  restSignal,
  restTimer,
  type RestAdjustment,
  type RestSignal,
  type RestState,
  type WorkoutView,
} from '..';
import type { Exercise } from '../application/ports';
import { restOf } from '../domain/rest';
import type { SetLog, WorkoutItem, WorkoutState, WorkoutStatus } from '../domain/types';

// Rest between sets (RN-TRN-32 to 34, spec 009 §4, plan §6.1, contract decision 40). Example data
// of spec 009 §4: Full body B on Monday 23-nov-2026 (UTC−6), started at 18:00. Hack squat (item 1)
// rests [120, 180] and Patada de glúteo en polea (item 4) [60, 90], as in the spec; the rest of
// the items get their own fake ranges, so a swapped lookup changes the result. "The 18:10 rest" is
// the one of Hack squat set 1, done at 18:10:00: minimum at 18:12:00, maximum at 18:13:00.

const id = (s: string) => s as ID;

/** '18:10:00' → that local time on the example day; a full ISO string is kept as it is. */
const at = (time: string) => (time.includes('T') ? time : `2026-11-23T${time}-06:00`) as Instant;

const REST: Record<string, [number, number]> = {
  hack: [120, 180],
  press: [100, 150],
  remo: [110, 170],
  patada: [60, 90],
  hombro: [80, 130],
  fondos: [130, 190],
  talones: [70, 100],
  plancha: [90, 90], // min = max (RN-PLN-24 allows it)
};

const restSeconds = (exerciseId: ID): [number, number] => {
  const range = REST[exerciseId];
  if (!range) throw new Error(`unexpected exercise ${exerciseId}`);
  return range;
};

/** Full body B, in route order: [exercise, planned sets]. */
const ROUTE: [string, number][] = [
  ['hack', 3],
  ['press', 3],
  ['remo', 3],
  ['patada', 3],
  ['hombro', 2],
  ['fondos', 2],
  ['talones', 3],
];

const ALL_SETS = ROUTE.flatMap(([ex, n]) =>
  Array.from({ length: n }, (_, i) => `${ex}-${String(i + 1)}`),
);

interface SessionOptions {
  status?: WorkoutStatus;
  route?: [string, number][];
  extra?: string[]; // one extra set, not done, per exercise listed
  orphan?: { setId: string; time: string }; // a done set whose exercise has no item (RN-TRN-12)
  setOrder?: 'route' | 'reversed'; // position of the sets in the array, not their order
}

/**
 * The example session. `done` maps a set ID ('hack-1') to its completedAt ('18:10:00' or a full
 * instant); null = done without completedAt (tolerated data, RN-TRN-30 (b)). Sets not in `done`
 * are not done.
 */
function session(
  done: Record<string, string | null> = {},
  options: SessionOptions = {},
): WorkoutState {
  const route = options.route ?? ROUTE;
  const items: WorkoutItem[] = route.map(([ex, n], index) => ({
    exerciseId: id(ex),
    options: [id(ex)],
    order: index + 1,
    plannedSets: n,
    maxSets: n + 1,
    repRange: [8, 12],
    targetRir: [1, 2],
  }));

  const makeSet = (ex: string, setNumber: number, isExtra: boolean): SetLog => {
    const setId = `${ex}-${String(setNumber)}`;
    const time = done[setId];
    return {
      id: id(setId),
      workoutId: id('w'),
      exerciseId: id(ex),
      setNumber,
      weightKg: null,
      reps: null,
      rir: null,
      done: time !== undefined,
      isExtra,
      ...(typeof time === 'string' ? { completedAt: at(time) } : {}),
    };
  };

  const sets = route.flatMap(([ex, n]) => {
    const planned = Array.from({ length: n }, (_, i) => makeSet(ex, i + 1, false));
    const extra = options.extra?.includes(ex) ? [makeSet(ex, n + 1, true)] : [];
    return [...planned, ...extra];
  });
  if (options.orphan) {
    sets.push({
      ...makeSet('ghost', 1, false),
      id: id(options.orphan.setId),
      done: true,
      completedAt: at(options.orphan.time),
    });
  }
  if (options.setOrder === 'reversed') sets.reverse();

  return {
    workout: {
      id: id('w'),
      templateId: id('tpl-b'),
      name: 'Full body B',
      programWeek: 2,
      date: '2026-11-23' as LocalDate,
      plannedFor: '2026-11-23' as LocalDate,
      startedAt: at('18:00:00'),
      status: options.status ?? 'in_progress',
      items,
    },
    sets,
  };
}

/** Every set done at 18:05:00 except the ones listed, which stay not done. */
function allDoneExcept(...notDone: string[]): Record<string, string> {
  return Object.fromEntries(
    ALL_SETS.filter((setId) => !notDone.includes(setId)).map((setId) => [setId, '18:05:00']),
  );
}

const rest = (
  setId: string,
  phase: RestState['phase'],
  remainingSeconds: number,
  range: [number, number],
): RestState => ({ setId: id(setId), phase, remainingSeconds, range });

const shift = (setId: string, offsetSeconds: number, skipped = false): RestAdjustment => ({
  setId: id(setId),
  offsetSeconds,
  skipped,
});

const HACK_1 = { 'hack-1': '18:10:00' };

describe('restOf: serie de referencia y arranque (RN-TRN-32)', () => {
  it('RN-TRN-32: AC-1, al marcar la serie 1 de Hack squat empieza en el mínimo, "2:00" con rango 2:00–3:00', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:10:00'), null)).toEqual(
      rest('hack-1', 'resting', 120, [120, 180]),
    );
  });

  it('RN-TRN-32: AC-2, a las 18:11:24 quedan 36 s hasta el mínimo', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:11:24'), null)).toEqual(
      rest('hack-1', 'resting', 36, [120, 180]),
    );
  });

  it('RN-TRN-32: AC-3, un aislamiento usa su propio rango, "1:00" con rango 1:00–1:30', () => {
    expect(restOf(session({ 'patada-1': '18:30:00' }), restSeconds, at('18:30:00'), null)).toEqual(
      rest('patada-1', 'resting', 60, [60, 90]),
    );
  });

  it('RN-TRN-32: sin series hechas no hay descanso', () => {
    expect(restOf(session(), restSeconds, at('18:10:00'), null)).toBeNull();
  });

  it.each<WorkoutStatus>(['completed', 'discarded'])(
    'RN-TRN-32: un workout %s no tiene descanso',
    (status) => {
      expect(restOf(session(HACK_1, { status }), restSeconds, at('18:10:30'), null)).toBeNull();
    },
  );

  it('RN-TRN-32: AC-5, otra serie marcada reemplaza la referencia y su rango', () => {
    const state = session({ 'hack-1': '18:10:00', 'patada-1': '18:11:00' });
    expect(restOf(state, restSeconds, at('18:11:00'), null)).toEqual(
      rest('patada-1', 'resting', 60, [60, 90]),
    );
  });

  it('RN-TRN-32: la referencia es la hecha más recientemente, no la última en la ruta', () => {
    // Hack squat (item 1) was done after Patada (item 4).
    const state = session({ 'patada-1': '18:10:00', 'hack-1': '18:11:00' });
    expect(restOf(state, restSeconds, at('18:11:00'), null)).toEqual(
      rest('hack-1', 'resting', 120, [120, 180]),
    );
  });

  it('RN-TRN-32: AC-6, sin ninguna serie pendiente en el workout no hay descanso', () => {
    const done = { ...allDoneExcept(), 'talones-3': '18:50:00' };
    expect(restOf(session(done), restSeconds, at('18:50:00'), null)).toBeNull();
  });

  it('RN-TRN-32: AC-7, una serie extra pendiente devuelve el descanso con el tiempo ya contado', () => {
    const done = { ...allDoneExcept(), 'talones-3': '18:50:00' };
    const state = session(done, { extra: ['talones'] });
    expect(restOf(state, restSeconds, at('18:50:30'), null)).toEqual(
      rest('talones-3', 'resting', 40, [70, 100]),
    );
  });

  it('RN-TRN-32: una serie pendiente de otro ejercicio basta para que haya descanso', () => {
    // Every Hack squat set is done; only Talones set 3 is left, in another item.
    const done = { ...allDoneExcept('talones-3'), 'hack-3': '18:50:00' };
    expect(restOf(session(done), restSeconds, at('18:50:00'), null)).toEqual(
      rest('hack-3', 'resting', 120, [120, 180]),
    );
  });

  it('RN-TRN-32: AC-8, al desmarcar la referencia cuenta la anterior, que ya pasó su máximo', () => {
    // Hack squat set 2 (18:13:30) was undone at 18:14:00: only set 1 is left done.
    expect(restOf(session(HACK_1), restSeconds, at('18:14:00'), null)).toBeNull();
  });

  it('RN-TRN-32: AC-9, desmarcar otra serie no cambia la referencia', () => {
    // Hack squat set 1 was undone at 18:14:00: set 2 (18:13:30) is still the reference.
    expect(restOf(session({ 'hack-2': '18:13:30' }), restSeconds, at('18:14:00'), null)).toEqual(
      rest('hack-2', 'resting', 90, [120, 180]),
    );
  });

  it.each(['route', 'reversed'] as const)(
    'RN-TRN-32: con el mismo completedAt gana el ítem de mayor order (series en orden %s)',
    (setOrder) => {
      const state = session({ 'hack-1': '18:10:00', 'patada-1': '18:10:00' }, { setOrder });
      expect(restOf(state, restSeconds, at('18:10:00'), null)).toEqual(
        rest('patada-1', 'resting', 60, [60, 90]),
      );
    },
  );

  it.each(['route', 'reversed'] as const)(
    'RN-TRN-32: con el mismo completedAt y el mismo ítem gana el mayor setNumber (series en orden %s)',
    (setOrder) => {
      const state = session({ 'hack-1': '18:10:00', 'hack-2': '18:10:00' }, { setOrder });
      expect(restOf(state, restSeconds, at('18:10:00'), null)?.setId).toBe(id('hack-2'));
    },
  );

  it('RN-TRN-32: compara instantes, no textos, con offsets distintos (ADR-0009)', () => {
    // Patada at 00:09Z of the 24th is 18:09 local: earlier than Hack squat, though its text sorts later.
    const state = session({ 'hack-1': '18:10:00', 'patada-1': '2026-11-24T00:09:00Z' });
    expect(restOf(state, restSeconds, at('2026-11-24T00:11:24Z'), null)).toEqual(
      rest('hack-1', 'resting', 36, [120, 180]),
    );
  });

  it('RN-TRN-32: AC-28, si el reloj retrocede el tiempo no pasa del mínimo', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:09:00'), null)).toEqual(
      rest('hack-1', 'resting', 120, [120, 180]),
    );
  });

  it('RN-TRN-32: AC-28, si el reloj retrocede el tiempo no pasa del mínimo más los ajustes', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:09:00'), shift('hack-1', 15))).toEqual(
      rest('hack-1', 'resting', 135, [120, 180]),
    );
  });

  it('RN-TRN-32: con min = max no pasa por "Ya puedes" y termina en el máximo', () => {
    const route: [string, number][] = [
      ['plancha', 3],
      ['hack', 3],
    ];
    const state = session({ 'plancha-1': '18:10:00' }, { route });
    expect(restOf(state, restSeconds, at('18:11:29'), null)).toEqual(
      rest('plancha-1', 'resting', 1, [90, 90]),
    );
    expect(restOf(state, restSeconds, at('18:11:30'), null)).toBeNull();
  });
});

describe('restOf: fases y tiempo restante (RN-TRN-33)', () => {
  it('RN-TRN-33: redondea hacia arriba, al marcar se ve "2:00" y no "1:59"', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:10:00.200'), null)?.remainingSeconds).toBe(
      120,
    );
  });

  it('RN-TRN-33: un segundo antes del mínimo sigue en "Descanso" con 1 s', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:11:59'), null)).toEqual(
      rest('hack-1', 'resting', 1, [120, 180]),
    );
  });

  it('RN-TRN-33: AC-12, en el mínimo pasa a "Ya puedes" y cuenta hasta el máximo', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:12:00'), null)).toEqual(
      rest('hack-1', 'ready', 60, [120, 180]),
    );
  });

  it('RN-TRN-33: AC-13, a las 18:12:40 quedan 20 s hasta el máximo', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:12:40'), null)).toEqual(
      rest('hack-1', 'ready', 20, [120, 180]),
    );
  });

  it('RN-TRN-32: un segundo antes del máximo queda 1 s', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:12:59'), null)).toEqual(
      rest('hack-1', 'ready', 1, [120, 180]),
    );
  });

  it('RN-TRN-32: AC-14, en el máximo el descanso termina', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:13:00'), null)).toBeNull();
  });
});

describe('restOf: ajustes (RN-TRN-34)', () => {
  it('RN-TRN-34: AC-17, "+15 s" mueve el mínimo y el máximo 15 s; el rango no cambia', () => {
    const state = session(HACK_1);
    const plus = shift('hack-1', 15);
    expect(restOf(state, restSeconds, at('18:11:00'), plus)).toEqual(
      rest('hack-1', 'resting', 75, [120, 180]),
    );
    expect(restOf(state, restSeconds, at('18:12:14'), plus)?.phase).toBe('resting');
    expect(restOf(state, restSeconds, at('18:12:15'), plus)).toEqual(
      rest('hack-1', 'ready', 60, [120, 180]),
    );
    expect(restOf(state, restSeconds, at('18:13:14'), plus)?.remainingSeconds).toBe(1);
    expect(restOf(state, restSeconds, at('18:13:15'), plus)).toBeNull();
  });

  it('RN-TRN-34: AC-18, "−15 s" adelanta el mínimo y el máximo 15 s', () => {
    const state = session(HACK_1);
    const minus = shift('hack-1', -15);
    expect(restOf(state, restSeconds, at('18:11:00'), minus)).toEqual(
      rest('hack-1', 'resting', 45, [120, 180]),
    );
    expect(restOf(state, restSeconds, at('18:11:45'), minus)).toEqual(
      rest('hack-1', 'ready', 60, [120, 180]),
    );
    expect(restOf(state, restSeconds, at('18:12:45'), minus)).toBeNull();
  });

  it('RN-TRN-34: AC-19, "−15 s" a 0:10 del mínimo pasa a "Ya puedes" con 0:55', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:11:50'), shift('hack-1', -15))).toEqual(
      rest('hack-1', 'ready', 55, [120, 180]),
    );
  });

  it('RN-TRN-34: AC-20, "−15 s" a 0:10 del máximo termina el descanso', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:12:50'), shift('hack-1', -15))).toBeNull();
  });

  it('RN-TRN-34: AC-21, "+15 s" en "Ya puedes" puede volver a "Descanso"', () => {
    expect(restOf(session(HACK_1), restSeconds, at('18:12:05'), shift('hack-1', 15))).toEqual(
      rest('hack-1', 'resting', 10, [120, 180]),
    );
  });

  it('RN-TRN-34: el offset es la suma de los ajustes', () => {
    // "+15 s" three times and "−15 s" once.
    expect(restOf(session(HACK_1), restSeconds, at('18:11:00'), shift('hack-1', 30))).toEqual(
      rest('hack-1', 'resting', 90, [120, 180]),
    );
  });

  it.each([
    ['en "Descanso"', '18:11:00'],
    ['en "Ya puedes"', '18:12:30'],
  ])('RN-TRN-34: AC-22, "Saltar" termina el descanso %s', (_, time) => {
    expect(restOf(session(HACK_1), restSeconds, at(time), shift('hack-1', 0, true))).toBeNull();
  });

  it('RN-TRN-34: "Saltar" gana aunque haya offset', () => {
    expect(
      restOf(session(HACK_1), restSeconds, at('18:11:00'), shift('hack-1', 30, true)),
    ).toBeNull();
  });

  it('RN-TRN-34: AC-23, tras "Saltar", marcar la serie siguiente empieza un descanso nuevo', () => {
    const state = session({ 'hack-1': '18:10:00', 'hack-2': '18:11:30' });
    expect(restOf(state, restSeconds, at('18:11:30'), shift('hack-1', 0, true))).toEqual(
      rest('hack-2', 'resting', 120, [120, 180]),
    );
  });

  it('RN-TRN-34: AC-5, un ajuste de otra serie se ignora (offset 0)', () => {
    const state = session({ 'hack-1': '18:10:00', 'patada-1': '18:11:00' });
    expect(restOf(state, restSeconds, at('18:11:00'), shift('hack-1', 45))).toEqual(
      rest('patada-1', 'resting', 60, [60, 90]),
    );
  });

  it('RN-TRN-34: AC-8, al desmarcar la referencia su ajuste se olvida', () => {
    // "+15 s" was on Hack squat set 2, which was undone: set 1 is the reference again.
    expect(restOf(session(HACK_1), restSeconds, at('18:11:00'), shift('hack-2', 15))).toEqual(
      rest('hack-1', 'resting', 60, [120, 180]),
    );
  });

  it('RN-TRN-34: un "Saltar" de otra serie se ignora', () => {
    const state = session({ 'hack-1': '18:10:00', 'patada-1': '18:11:00' });
    expect(restOf(state, restSeconds, at('18:11:00'), shift('hack-1', 0, true))).toEqual(
      rest('patada-1', 'resting', 60, [60, 90]),
    );
  });
});

describe('restOf: datos rotos o tolerados (RN-TRN-32, decisión 40)', () => {
  it('RN-TRN-32 (a): una serie hecha sin completedAt no es la referencia', () => {
    const state = session({ 'hack-1': '18:10:00', 'hack-2': null });
    expect(restOf(state, restSeconds, at('18:10:00'), null)).toEqual(
      rest('hack-1', 'resting', 120, [120, 180]),
    );
  });

  it('RN-TRN-32 (a): una serie hecha sin completedAt no cuenta como pendiente', () => {
    const done = { ...allDoneExcept('talones-3'), 'talones-2': '18:50:00', 'talones-3': null };
    expect(restOf(session(done), restSeconds, at('18:50:00'), null)).toBeNull();
  });

  it('RN-TRN-32 (a): si la única serie hecha no tiene completedAt, no hay descanso y no lanza', () => {
    expect(restOf(session({ 'hack-1': null }), restSeconds, at('18:10:00'), null)).toBeNull();
  });

  it('RN-TRN-32 (b): una serie hecha sin ítem que sería la referencia lanza', () => {
    const state = session(HACK_1, { orphan: { setId: 'ghost-1', time: '18:11:00' } });
    expect(() => restOf(state, restSeconds, at('18:11:00'), null)).toThrow(
      /RN-TRN-32.*ghost-1|ghost-1.*RN-TRN-32/,
    );
  });

  it('RN-TRN-32 (b): una serie hecha sin ítem que empata con la referencia lanza', () => {
    const state = session(HACK_1, { orphan: { setId: 'ghost-1', time: '18:10:00' } });
    expect(() => restOf(state, restSeconds, at('18:10:00'), null)).toThrow(
      /RN-TRN-32.*ghost-1|ghost-1.*RN-TRN-32/,
    );
  });

  it('RN-TRN-32 (b): una serie hecha sin ítem más antigua se ignora', () => {
    const state = session(HACK_1, { orphan: { setId: 'ghost-1', time: '18:05:00' } });
    expect(restOf(state, restSeconds, at('18:10:00'), null)).toEqual(
      rest('hack-1', 'resting', 120, [120, 180]),
    );
  });
});

// restTimer(view, now, adjustment): the application builds restSeconds from view.exercises.

const exercise = (key: string, restSecondsOf: [number, number]): Exercise => ({
  id: id(key),
  name: key,
  muscleGroup: 'quads',
  equipment: 'machine',
  metric: 'weight',
  lumbarRisk: 'low',
  isPrimary: true,
  restSeconds: restSecondsOf,
});

function viewOf(state: WorkoutState, exercises: Exercise[]): WorkoutView {
  return { ...state, exercises: Object.fromEntries(exercises.map((e) => [e.id, e])) };
}

const ROUTE_EXERCISES = ROUTE.map(([ex]) => exercise(ex, restSeconds(id(ex))));

describe('restTimer: el rango sale de la vista (RN-TRN-32)', () => {
  it('RN-TRN-32: AC-1 con la vista, "2:00" y rango 2:00–3:00', () => {
    expect(restTimer(viewOf(session(HACK_1), ROUTE_EXERCISES), at('18:10:00'), null)).toEqual(
      rest('hack-1', 'resting', 120, [120, 180]),
    );
  });

  it('RN-TRN-32: AC-4, usa el restSeconds del ejercicio elegido, no el del original (RN-TRN-13)', () => {
    // Item 1 switched from Hack squat to Prensa de piernas, which rests [90, 150].
    const route: [string, number][] = [
      ['prensa', 3],
      ['patada', 3],
    ];
    const state = session({ 'prensa-1': '18:10:00' }, { route });
    const first = state.workout.items[0];
    if (!first) throw new Error('missing item');
    first.options = [id('hack'), id('prensa')];
    const view = viewOf(state, [
      exercise('hack', [120, 180]),
      exercise('prensa', [90, 150]),
      exercise('patada', [60, 90]),
    ]);
    expect(restTimer(view, at('18:10:00'), null)).toEqual(
      rest('prensa-1', 'resting', 90, [90, 150]),
    );
  });

  it('RN-TRN-34: pasa el ajuste a restOf', () => {
    expect(
      restTimer(viewOf(session(HACK_1), ROUTE_EXERCISES), at('18:11:00'), shift('hack-1', 15)),
    ).toEqual(rest('hack-1', 'resting', 75, [120, 180]));
  });

  const withoutHack = ROUTE_EXERCISES.filter((e) => e.id !== id('hack'));

  it('RN-TRN-32 (c): lanza si el ejercicio de la serie de referencia falta en la vista', () => {
    expect(() => restTimer(viewOf(session(HACK_1), withoutHack), at('18:10:00'), null)).toThrow(
      /RN-TRN-32/,
    );
  });

  it('RN-TRN-32 (c): lanza aunque el descanso ya haya terminado, porque necesita el rango', () => {
    expect(() => restTimer(viewOf(session(HACK_1), withoutHack), at('18:20:00'), null)).toThrow(
      /RN-TRN-32/,
    );
  });

  it('RN-TRN-32 (c): sin series hechas devuelve null sin leer exercises', () => {
    expect(restTimer(viewOf(session(), []), at('18:10:00'), null)).toBeNull();
  });

  it('RN-TRN-32 (c): sin series pendientes devuelve null sin leer exercises', () => {
    const done = { ...allDoneExcept(), 'talones-3': '18:50:00' };
    expect(restTimer(viewOf(session(done), []), at('18:50:00'), null)).toBeNull();
  });

  it('RN-TRN-32 (c): con el workout cerrado devuelve null sin leer exercises', () => {
    const state = session(HACK_1, { status: 'completed' });
    expect(restTimer(viewOf(state, []), at('18:10:00'), null)).toBeNull();
  });
});

// restSignal(prev, next, byTime): tones and announcements from two readings (RN-TRN-35, plan §6.3).
// byTime = the phase changed with the passing of time, with the app in the foreground since the
// previous reading; a control, a new view, loading or coming back to the foreground read without it.

const resting = (setId = 'hack-1', remaining = 10) => rest(setId, 'resting', remaining, [120, 180]);
const ready = (setId = 'hack-1', remaining = 50) => rest(setId, 'ready', remaining, [120, 180]);
const signal = (tones: RestSignal['tones'], announce: RestSignal['announce']): RestSignal => ({
  tones,
  announce,
});
const NOTHING = signal(0, null);

describe('restSignal: tonos y anuncios (RN-TRN-35)', () => {
  it('RN-TRN-35: AC-12, pasar de "Descanso" a "Ya puedes" con el tiempo da 1 tono y anuncia ready', () => {
    expect(restSignal(resting('hack-1', 1), ready('hack-1', 60), true)).toEqual(signal(1, 'ready'));
  });

  it('RN-TRN-35: AC-14, llegar al máximo con el tiempo da 2 tonos y anuncia ended', () => {
    expect(restSignal(ready('hack-1', 1), null, true)).toEqual(signal(2, 'ended'));
  });

  it('RN-TRN-35: con min = max, terminar desde "Descanso" con el tiempo da 2 tonos y anuncia ended', () => {
    const plancha = rest('plancha-1', 'resting', 1, [90, 90]);
    expect(restSignal(plancha, null, true)).toEqual(signal(2, 'ended'));
  });

  it('RN-TRN-35: AC-19, pasar a "Ya puedes" por un control anuncia ready sin tono', () => {
    expect(restSignal(resting('hack-1', 10), ready('hack-1', 55), false)).toEqual(
      signal(0, 'ready'),
    );
  });

  it('RN-TRN-35: AC-26, volver de segundo plano ya en "Ya puedes" anuncia ready sin tono', () => {
    expect(restSignal(resting('hack-1', 90), ready('hack-1', 40), false)).toEqual(
      signal(0, 'ready'),
    );
  });

  it.each<[string, RestState | null, RestState | null, boolean]>([
    ['AC-22, "Saltar" en "Descanso"', resting(), null, false],
    ['AC-22, "Saltar" en "Ya puedes"', ready(), null, false],
    ['AC-20, "−15 s" que termina el descanso', ready('hack-1', 10), null, false],
    ['AC-27, volver de segundo plano después del máximo', resting('hack-1', 90), null, false],
    ['un dato que cambió (se desmarcó la referencia)', resting(), null, false],
    ['AC-21, "+15 s" que vuelve de "Ya puedes" a "Descanso"', ready(), resting(), false],
    ['"Ya puedes" a "Descanso" con el tiempo', ready(), resting(), true],
    ['al montar (prev = null) en "Descanso"', null, resting('hack-1', 120), false],
    ['al montar (prev = null) en "Ya puedes"', null, ready(), false],
    ['prev = null con el tiempo', null, ready(), true],
    [
      'AC-5, otra serie marcada (setId distinto) en "Descanso"',
      ready('hack-1'),
      resting('patada-1', 60),
      false,
    ],
    [
      'un setId distinto que llega en "Ya puedes" con el tiempo',
      resting('hack-1'),
      ready('patada-1'),
      true,
    ],
    [
      'un setId distinto que llega en "Ya puedes" por un control',
      resting('hack-1'),
      ready('patada-1'),
      false,
    ],
    ['sin cambio de fase en "Descanso"', resting('hack-1', 10), resting('hack-1', 9), true],
    ['sin cambio de fase en "Ya puedes"', ready('hack-1', 10), ready('hack-1', 9), true],
    ['sin descanso antes ni después', null, null, true],
  ])('RN-TRN-35: %s no suena ni anuncia', (_, prev, next, byTime) => {
    expect(restSignal(prev, next, byTime)).toEqual(NOTHING);
  });
});
