import 'fake-indexeddb/auto';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Workout } from '@/modules/training';
import type { ID } from '@/shared/kernel';
import { closeTestDatabases, lastTestDatabase, renderRoute } from './test-app';
import { exportText } from './test-backup';
import { closeDay, setsOf, setup, start, type Env, type Logged } from './test-sessions';

// Spec 010 (RF-12): the weight starts prefilled with the suggestion when a session starts, with
// the real modules wired by compose, the seed and IndexedDB in memory (plan §8). Full body A falls
// on Wednesday 2026-11-25 (week 2), Monday 2026-11-30 and Friday 2026-12-04 (week 3); from week 2
// on, Press de banca and Dominadas are 3 × 6-10 and Dead bug 2 × 8-10 (spec §4).

const BENCH = '01a1e960-d60b-70b0-9bc5-86e186b54b58' as ID; // Press de banca con barra
const DB_BENCH = '01a1e960-d60c-7d09-a96d-43eca49308f7' as ID; // Press de banca con mancuernas
const PRESS = '01a1e960-d600-7682-9716-3d427c486ef8' as ID; // Prensa de piernas
const PULL_UP = '01a1e960-d612-7c22-8c83-fd934b7eb862' as ID; // Dominadas
const DEAD_BUG = '01a1e960-d620-7615-bdee-02d866d61be3' as ID; // Dead bug

const EARLIER = '2026-11-25';
const LAST = '2026-11-30';
const TODAY = '2026-12-04';

afterEach(async () => {
  vi.restoreAllMocks();
  await closeTestDatabases();
});

/** The weights the sets of `exerciseId` start with in today's Full body A. */
async function prefilled(env: Env, exerciseId: ID, workout?: Workout) {
  const today = workout ?? (await start(env, TODAY));
  return (await setsOf(env.services, today.id, exerciseId)).map((s) => s.weightKg);
}

const top: Logged[] = [
  [60, 10, 1],
  [60, 10, 1],
  [60, 10, 2],
];

describe('prellenado al empezar la sesión (RF-12, RN-PRG-16)', () => {
  it('AC-1: sin historial, Press de banca empieza sin peso', async () => {
    const env = await setup();
    expect(await prefilled(env, BENCH)).toEqual([null, null, null]);
  });

  it('AC-2 y AC-17: después de cerrar 3 × 10 con 60 kg y RIR ≥ 1, empieza con 62.5 kg', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top });
    expect(await prefilled(env, BENCH)).toEqual([62.5, 62.5, 62.5]);
  });

  it('AC-3: 10, 10 y 8 → mantiene 60 kg', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [BENCH]: [
        [60, 10, 1],
        [60, 10, 1],
        [60, 8, 1],
      ],
    });
    expect(await prefilled(env, BENCH)).toEqual([60, 60, 60]);
  });

  it('AC-4: 3 × 10 con RIR 0 en una serie → mantiene 60 kg', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [BENCH]: [
        [60, 10, 1],
        [60, 10, 0],
        [60, 10, 1],
      ],
    });
    expect(await prefilled(env, BENCH)).toEqual([60, 60, 60]);
  });

  it('AC-5: 5, 5 y 5 con 60 kg en las dos sesiones anteriores → 57.5 kg', async () => {
    const env = await setup();
    const low: Logged[] = [
      [60, 5, 2],
      [60, 5, 2],
      [60, 5, 2],
    ];
    await closeDay(env, EARLIER, { [BENCH]: low });
    await closeDay(env, LAST, { [BENCH]: low });
    expect(await prefilled(env, BENCH)).toEqual([57.5, 57.5, 57.5]);
  });

  it('AC-6: la sesión anterior se cerró con dolor 5 → 52.5 kg', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top }, { level: 5 });
    expect(await prefilled(env, BENCH)).toEqual([52.5, 52.5, 52.5]);
  });

  it('AC-7: Prensa 3 × 12 con 100 kg y RIR 2 → 105 kg', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [PRESS]: [
        [100, 12, 2],
        [100, 12, 2],
        [100, 12, 2],
      ],
    });
    expect(await prefilled(env, PRESS)).toEqual([105, 105, 105]);
  });

  it('AC-8: como AC-2, pero cerrada con una señal de alarma → sin peso', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top }, { redFlags: ['numbness'] });
    expect(await prefilled(env, BENCH)).toEqual([null, null, null]);
  });

  it('AC-9: como AC-2, pero cerrada con dolor 7 → sin peso', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top }, { level: 7 });
    expect(await prefilled(env, BENCH)).toEqual([null, null, null]);
  });

  it('AC-10: Dominadas 3 × 10 con 10 kg de asistencia → −5', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [PULL_UP]: [
        [-10, 10, 2],
        [-10, 10, 2],
        [-10, 10, 2],
      ],
    });
    expect(await prefilled(env, PULL_UP)).toEqual([-5, -5, -5]);
  });

  it('AC-11: Dominadas 3 × 10 sin asistencia → 2.5 kg de lastre', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [PULL_UP]: [
        [0, 10, 2],
        [0, 10, 2],
        [0, 10, 2],
      ],
    });
    expect(await prefilled(env, PULL_UP)).toEqual([2.5, 2.5, 2.5]);
  });

  it('AC-12: Dead bug 8 y 8 → sin peso (métrica reps)', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [DEAD_BUG]: [
        [null, 8, 2],
        [null, 8, 2],
      ],
    });
    expect(await prefilled(env, DEAD_BUG)).toEqual([null, null]);
  });

  it('AC-28: 3 × 10 con 60 kg sin anotar el RIR de una serie → mantiene 60 kg', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [BENCH]: [
        [60, 10, 1],
        [60, 10, null],
        [60, 10, 1],
      ],
    });
    expect(await prefilled(env, BENCH)).toEqual([60, 60, 60]);
  });

  it('AC-14: al cambiar a Press de banca con mancuernas, sin historial, las series quedan sin peso', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top });
    const today = await start(env, TODAY);
    expect(await prefilled(env, BENCH, today)).toEqual([62.5, 62.5, 62.5]);

    const chosen = await env.services.training.chooseExercise(today.id, BENCH, DB_BENCH);
    if (!chosen.ok) throw new Error(chosen.error.code);

    expect(await prefilled(env, DB_BENCH, today)).toEqual([null, null, null]);
  });

  it('AC-14: al volver al principal, recupera su prellenado', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top });
    const today = await start(env, TODAY);
    await env.services.training.chooseExercise(today.id, BENCH, DB_BENCH);
    const back = await env.services.training.chooseExercise(today.id, DB_BENCH, BENCH);
    if (!back.ok) throw new Error(back.error.code);
    expect(await prefilled(env, BENCH, today)).toEqual([62.5, 62.5, 62.5]);
  });

  it('AC-15: si progression falla en un ejercicio, la sesión empieza igual y ese queda sin peso', async () => {
    const env = await setup();
    await closeDay(env, LAST, {
      [BENCH]: top,
      [PRESS]: [
        [100, 12, 2],
        [100, 12, 2],
        [100, 12, 2],
      ],
    });
    const provider = env.services.progression.suggestionProvider;
    const real = provider.getPrefill.bind(provider);
    vi.spyOn(provider, 'getPrefill').mockImplementation((id, plannedSets) =>
      id === BENCH ? Promise.reject(new Error('storage')) : real(id, plannedSets),
    );
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const today = await start(env, TODAY);

    expect(await prefilled(env, BENCH, today)).toEqual([null, null, null]);
    expect(await prefilled(env, PRESS, today)).toEqual([105, 105, 105]);
    expect(error).toHaveBeenCalled();
  });
});

describe('siempre al día (spec 010 §4.2)', () => {
  it('AC-18: un historial guardado por la versión anterior (base v3) se usa sin hacer nada', async () => {
    // A device that closed AC-2 with v0.2.0: its rows, copied as they are into a new database.
    const old = await setup();
    await closeDay(old, LAST, { [BENCH]: top });
    const oldDb = lastTestDatabase();
    const rows = await Promise.all(
      (['workouts', 'sets', 'painEntries'] as const).map((t) => oldDb.table(t).toArray()),
    );

    const env = await setup();
    const db = lastTestDatabase();
    await Promise.all(
      (['workouts', 'sets', 'painEntries'] as const).map((t, i) =>
        db.table(t).bulkAdd(rows[i] ?? []),
      ),
    );

    // AC-20: spec 010 added no migration; v4 (spec 011) and v5 (spec 014) only add tables.
    expect(db.verno).toBe(5);
    expect(await prefilled(env, BENCH)).toEqual([62.5, 62.5, 62.5]);
  });

  it('AC-19: después de restaurar un respaldo, la sugerencia sale del historial restaurado', async () => {
    const source = await setup();
    await closeDay(source, LAST, { [BENCH]: top });
    const text = await exportText(source.services);

    const holdLog: Logged[] = [
      [70, 10, 1],
      [70, 10, 1],
      [70, 8, 1],
    ];
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: holdLog });
    expect((await env.services.progression.getSuggestion(BENCH, null))?.targetWeightKg).toBe(70);

    const preview = await env.services.data.previewImport(new File([text], 'gym-respaldo.json'));
    if (!preview.ok) throw new Error(preview.error.code);
    const committed = await preview.value.commit();
    if (!committed.ok) throw new Error(committed.error.code);

    expect(await prefilled(env, BENCH)).toEqual([62.5, 62.5, 62.5]);
  });
});

// T16: the banner on the session page (spec 010 §6.1; plan §6.3), in both modes of the card. The
// texts are spec 010 §6.2. Full body A positions: Prensa 1, Press de banca 2, Dominadas 3, Dead
// bug 7.

const ITEM = { [PRESS]: 1, [BENCH]: 2, [PULL_UP]: 3, [DEAD_BUG]: 7 } as Record<ID, number>;

/** Starts today's Full body A and opens the session on `exerciseId`. */
async function openSession(env: Env, exerciseId: ID) {
  const today = await start(env, TODAY);
  await renderRoute(`/sesion/${today.id}/${String(ITEM[exerciseId])}`, env.services);
  await screen.findByRole('heading', { level: 1 });
  return { today, user: userEvent.setup() };
}

const banner = () => document.querySelector<HTMLElement>('[data-kind]');

/** The banner's paragraphs, once it shows. */
async function bannerTexts() {
  await screen.findByText((_, el) => el?.hasAttribute('data-kind') ?? false);
  const box = banner();
  if (!box) throw new Error('no banner');
  return [...box.querySelectorAll('p')].map((p) => p.textContent);
}

/** Lets useSuggestion answer before asserting there is no banner. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

const follows = (a: Node, b: Node) =>
  (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

const low: Logged[] = [
  [60, 5, 2],
  [60, 5, 2],
  [60, 5, 2],
];

type Case = [
  ac: string,
  exerciseId: ID,
  history: (env: Env) => Promise<void>,
  texts: string[],
  kind: string,
];

const CASES: Case[] = [
  [
    'AC-1',
    BENCH,
    () => Promise.resolve(),
    ['Primera vez', 'Elige un peso que te deje 3-4 repeticiones en reserva.'],
    'first_time',
  ],
  [
    'AC-2',
    BENCH,
    (env) => closeDay(env, LAST, { [BENCH]: top }),
    ['Sube a 62.5 kg.', 'La última vez hiciste 3 × 10 con 60 kg, el tope del rango.'],
    'increase',
  ],
  [
    'AC-3',
    BENCH,
    (env) =>
      closeDay(env, LAST, {
        [BENCH]: [
          [60, 10, 1],
          [60, 10, 1],
          [60, 8, 1],
        ],
      }),
    ['Mantén 60 kg hasta llegar a 3 × 10.'],
    'hold',
  ],
  [
    'AC-4',
    BENCH,
    (env) =>
      closeDay(env, LAST, {
        [BENCH]: [
          [60, 10, 1],
          [60, 10, 0],
          [60, 10, 1],
        ],
      }),
    ['Mantén 60 kg hasta llegar a 3 × 10.'],
    'hold',
  ],
  [
    'AC-5',
    BENCH,
    async (env) => {
      await closeDay(env, EARLIER, { [BENCH]: low });
      await closeDay(env, LAST, { [BENCH]: low });
    },
    ['Baja a 57.5 kg.', 'Las 2 últimas veces no llegaste a 6 reps con 60 kg.'],
    'decrease',
  ],
  [
    'AC-6',
    BENCH,
    (env) => closeDay(env, LAST, { [BENCH]: top }, { level: 5 }),
    ['Baja a 52.5 kg.', 'La última vez que hiciste este ejercicio la molestia lumbar fue de 5/10.'],
    'decrease',
  ],
  [
    'AC-7',
    PRESS,
    (env) =>
      closeDay(env, LAST, {
        [PRESS]: [
          [100, 12, 2],
          [100, 12, 2],
          [100, 12, 2],
        ],
      }),
    ['Sube a 105 kg.', 'La última vez hiciste 3 × 12 con 100 kg, el tope del rango.'],
    'increase',
  ],
  [
    'AC-8',
    BENCH,
    (env) => closeDay(env, LAST, { [BENCH]: top }, { redFlags: ['numbness'] }),
    [
      'No subas carga.',
      'Consulta a tu traumatólogo o fisioterapeuta antes de seguir con este ejercicio.',
    ],
    'blocked',
  ],
  [
    'AC-9',
    BENCH,
    (env) => closeDay(env, LAST, { [BENCH]: top }, { level: 7 }),
    [
      'No subas carga.',
      'Consulta a tu traumatólogo o fisioterapeuta antes de seguir con este ejercicio.',
    ],
    'blocked',
  ],
  [
    'AC-10',
    PULL_UP,
    (env) =>
      closeDay(env, LAST, {
        [PULL_UP]: [
          [-10, 10, 2],
          [-10, 10, 2],
          [-10, 10, 2],
        ],
      }),
    [
      'Baja la asistencia a 5 kg.',
      'La última vez hiciste 3 × 10 con 10 kg de asistencia, el tope del rango.',
    ],
    'increase',
  ],
  [
    'AC-11',
    PULL_UP,
    (env) =>
      closeDay(env, LAST, {
        [PULL_UP]: [
          [0, 10, 2],
          [0, 10, 2],
          [0, 10, 2],
        ],
      }),
    ['Añade 2.5 kg de lastre.', 'La última vez hiciste 3 × 10 sin asistencia, el tope del rango.'],
    'increase',
  ],
  [
    'AC-12',
    DEAD_BUG,
    (env) =>
      closeDay(env, LAST, {
        [DEAD_BUG]: [
          [null, 8, 2],
          [null, 8, 2],
        ],
      }),
    ['Haz 9 reps por serie.', 'La última vez hiciste 2 × 8.'],
    'add_rep',
  ],
  [
    'AC-13',
    DEAD_BUG,
    (env) =>
      closeDay(env, LAST, {
        [DEAD_BUG]: [
          [null, 10, 2],
          [null, 10, 2],
        ],
      }),
    ['Mantén 10 reps por serie: ya estás en el tope del rango.'],
    'hold',
  ],
  [
    'AC-28',
    BENCH,
    (env) =>
      closeDay(env, LAST, {
        [BENCH]: [
          [60, 10, 1],
          [60, 10, null],
          [60, 10, 1],
        ],
      }),
    ['Mantén 60 kg.', 'Anota el RIR para saber si puedes subir.'],
    'hold',
  ],
];

describe('banner de sugerencia en la sesión (spec 010 §6.1, T16)', () => {
  it.each(CASES)(
    '%s: el banner dice la sugerencia, en la tarjeta compacta y en la completa',
    async (_ac, exerciseId, history, texts, kind) => {
      const env = await setup();
      await history(env);
      const { user } = await openSession(env, exerciseId);

      expect(await bannerTexts()).toEqual(texts);
      expect(banner()).toHaveAttribute('data-kind', kind);

      await user.click(screen.getByRole('button', { name: 'Ver detalles' }));

      expect(await bannerTexts()).toEqual(texts);
    },
  );

  it('compacta: debajo de la línea "N × min-max · RIR a-b"; completa: entre el nombre y los chips', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top });
    const { user } = await openSession(env, BENCH);
    await bannerTexts();

    const name = screen.getByRole('heading', { level: 1 });
    const line = screen.getByText(/^3 × 6-10 · RIR \d/);
    const box = banner();
    if (!box) throw new Error('no banner');
    expect(follows(line, box)).toBe(true);
    // Before the table of sets and the toggle.
    expect(follows(box, screen.getByRole('button', { name: 'Ver detalles' }))).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Ver detalles' }));

    const expanded = banner();
    if (!expanded) throw new Error('no banner');
    const chips = within(screen.getByRole('list', { hidden: false })).getAllByRole('listitem');
    const firstChip = chips[0];
    if (!firstChip) throw new Error('no chips');
    expect(follows(name, expanded)).toBe(true);
    expect(follows(expanded, firstChip)).toBe(true);
  });

  it('AC-14: al cambiar a Press de banca con mancuernas, el banner es el del ejercicio elegido', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top });
    const { user } = await openSession(env, BENCH);
    expect(await bannerTexts()).toEqual([
      'Sube a 62.5 kg.',
      'La última vez hiciste 3 × 10 con 60 kg, el tope del rango.',
    ]);

    await user.click(screen.getByRole('button', { name: 'Ver detalles' }));
    await user.click(
      screen.getByRole('button', { name: 'Cambiar a Press de banca con mancuernas' }),
    );

    await screen.findByText('Primera vez');
    expect(await bannerTexts()).toEqual([
      'Primera vez',
      'Elige un peso que te deje 3-4 repeticiones en reserva.',
    ]);
    expect(screen.queryByText('Sube a 62.5 kg.')).not.toBeInTheDocument();
  });

  it('AC-15: si progression falla, no hay banner y la tarjeta queda como siempre', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [BENCH]: top });
    vi.spyOn(env.services.progression, 'getSuggestion').mockRejectedValue(new Error('storage'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await openSession(env, BENCH);
    await settle();

    expect(banner()).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Press de banca con barra');
    expect(error).toHaveBeenCalled();
  });
});

// Spec 010b: one change at a time. Prefill and banner are checked together, because they ask for
// the suggestion on their own. Torso A is on Mondays: 14-dec (week 5, the first of block 2:
// row 2 sets, Press de hombro 1), 21-dec, 28-dec and 4-jan (weeks 6 to 8: 3 and 2). Full body B on
// Friday 11-dec (week 4) has 4 sets of the row.
describe('incrementos configurados (spec 014, RN-PRG-28)', () => {
  const pressTop: Logged[] = [
    [100, 12, 2],
    [100, 12, 2],
    [100, 12, 2],
  ];

  it('AC-4: Máquina en 10 kg → la Prensa empieza con 110 kg y el banner dice lo mismo', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [PRESS]: pressTop });
    await env.services.progression.moveStep('machine', 'up');

    const { today } = await openSession(env, PRESS);

    expect(await prefilled(env, PRESS, today)).toEqual([110, 110, 110]);
    expect((await bannerTexts())[0]).toBe('Sube a 110 kg.');
  });

  it('AC-9: con la sesión en curso, las series no cambian y el banner usa el paso nuevo', async () => {
    const env = await setup();
    await closeDay(env, LAST, { [PRESS]: pressTop });
    const { today } = await openSession(env, PRESS);
    expect((await bannerTexts())[0]).toBe('Sube a 105 kg.');

    await env.services.progression.moveStep('machine', 'up');

    expect(await screen.findByText('Sube a 110 kg.')).toBeInTheDocument();
    expect(await prefilled(env, PRESS, today)).toEqual([105, 105, 105]);
  });
});

describe('un cambio a la vez (spec 010b, RN-PRG-08)', () => {
  const ROW = '01a1e960-d614-76df-870e-8f81deb86789' as ID; // Remo con mancuernas
  const MACHINE = '01a1e960-d614-7846-83c2-5c38e0cacb1d' as ID; // Remo en máquina
  const SHOULDER = '01a1e960-d618-77eb-9659-2fe6af478a0d' as ID; // Press de hombro

  const WEEK_5 = '2026-12-14';
  const WEEK_6 = '2026-12-21';
  const WEEK_7 = '2026-12-28';
  const WEEK_8 = '2027-01-04';

  const times = (n: number, set: Logged): Logged[] => Array.from({ length: n }, () => set);
  const MORE = 'Hoy pasas de 2 a 3 series: primero más series, después más peso.';
  const topOf = (sets: number, kg: number, reps = 10) =>
    `La última vez hiciste ${String(sets)} × ${String(reps)} con ${String(kg)} kg, el tope del rango.`;

  /** Starts the session of `on` and opens it on `exerciseId`. */
  async function open(env: Env, on: string, exerciseId: ID) {
    const today = await start(env, on);
    const index = today.items.findIndex((i) => i.exerciseId === exerciseId) + 1;
    await renderRoute(`/sesion/${today.id}/${String(index)}`, env.services);
    await screen.findByRole('heading', { level: 1 });
    return { today, user: userEvent.setup() };
  }

  /** Prefill and banner of `exerciseId`, waiting for the banner to say `headline`. */
  async function expectBoth(
    env: Env,
    today: Workout,
    exerciseId: ID,
    weights: (number | null)[],
    texts: [headline: string, detail: string],
  ) {
    await screen.findByText(texts[0]);
    expect(await bannerTexts()).toEqual(texts);
    expect(await prefilled(env, exerciseId, today)).toEqual(weights);
  }

  it('AC-1: de 2 a 3 series mantiene 14 kg, en las 3 series y en el banner', async () => {
    const env = await setup();
    await closeDay(env, WEEK_5, { [ROW]: times(2, [14, 10, 2]) });
    const { today } = await open(env, WEEK_6, ROW);
    await expectBoth(env, today, ROW, [14, 14, 14], ['Mantén 14 kg.', MORE]);
    expect(banner()).toHaveAttribute('data-kind', 'hold');
  });

  it('AC-2 y AC-3: con las 3 series hechas y 3 hoy, sube a 16 kg', async () => {
    const env = await setup();
    await closeDay(env, WEEK_5, { [ROW]: times(2, [14, 10, 2]) });
    await closeDay(env, WEEK_6, { [ROW]: times(3, [14, 10, 2]) });
    const { today } = await open(env, WEEK_7, ROW);
    await expectBoth(env, today, ROW, [16, 16, 16], ['Sube a 16 kg.', topOf(3, 14)]);
  });

  it('AC-4: la primera semana de un bloque, con menos series, también sube', async () => {
    const env = await setup();
    await closeDay(env, '2026-12-11', { [ROW]: times(4, [14, 12, 2]) });
    const { today } = await open(env, WEEK_5, ROW);
    await expectBoth(env, today, ROW, [16, 16], ['Sube a 16 kg.', topOf(4, 14, 12)]);
  });

  it('AC-5: con dolor 5 la última vez baja a 12 kg, aunque hoy haya más series', async () => {
    const env = await setup();
    await closeDay(env, WEEK_5, { [ROW]: times(2, [14, 10, 2]) }, { level: 5 });
    const { today } = await open(env, WEEK_6, ROW);
    await expectBoth(
      env,
      today,
      ROW,
      [12, 12, 12],
      ['Baja a 12 kg.', 'La última vez que hiciste este ejercicio la molestia lumbar fue de 5/10.'],
    );
  });

  it('las series son las planificadas de hoy: ni el máximo del plan ni una extra de hoy cuentan', async () => {
    const env = await setup();
    // Full body A twice in week 1: Press de banca 2 sets both days, 3 at most.
    await closeDay(env, '2026-11-16', { [BENCH]: times(2, [60, 10, 2]) });
    const { today } = await open(env, '2026-11-20', BENCH);
    await expectBoth(
      env,
      today,
      BENCH,
      [62.5, 62.5],
      ['Sube a 62.5 kg.', 'La última vez hiciste 2 × 10 con 60 kg, el tope del rango.'],
    );

    const extra = await env.services.training.addExtraSet(today.id, BENCH);
    if (!extra.ok) throw new Error(extra.error.code);
    await settle();

    expect((await bannerTexts())[0]).toBe('Sube a 62.5 kg.');
  });

  it('AC-14: 1 planificada y 1 extra, hoy 2 → sube a 9 kg', async () => {
    const env = await setup();
    await closeDay(
      env,
      WEEK_5,
      { [SHOULDER]: [[8, 12, 2]] },
      { extras: { [SHOULDER]: [[8, 12, 2]] } },
    );
    const { today } = await open(env, WEEK_6, SHOULDER);
    await expectBoth(env, today, SHOULDER, [9, 9], ['Sube a 9 kg.', topOf(2, 8, 12)]);
  });

  it('AC-9: el remo en máquina sin historial queda sin peso y es "Primera vez"', async () => {
    const env = await setup();
    await closeDay(env, WEEK_5, { [ROW]: times(2, [14, 10, 2]) });
    const { today, user } = await open(env, WEEK_6, ROW);

    await user.click(screen.getByRole('button', { name: 'Ver detalles' }));
    await user.click(
      screen.getByRole('button', { name: 'Cambiar a Remo en máquina con apoyo de pecho' }),
    );

    await expectBoth(
      env,
      today,
      MACHINE,
      [null, null, null],
      ['Primera vez', 'Elige un peso que te deje 3-4 repeticiones en reserva.'],
    );
  });

  it('AC-10: cada remo sube según su propio historial', async () => {
    const env = await setup();
    await closeDay(env, WEEK_6, { [MACHINE]: times(3, [40, 10, 2]) }, { choose: [[ROW, MACHINE]] });
    await closeDay(env, WEEK_7, { [ROW]: times(3, [14, 10, 2]) });
    const { today, user } = await open(env, WEEK_8, ROW);
    await user.click(screen.getByRole('button', { name: 'Ver detalles' }));

    await user.click(
      screen.getByRole('button', { name: 'Cambiar a Remo en máquina con apoyo de pecho' }),
    );
    await expectBoth(env, today, MACHINE, [45, 45, 45], ['Sube a 45 kg.', topOf(3, 40)]);

    await user.click(
      screen.getByRole('button', { name: 'Cambiar a Remo con mancuernas y apoyo de pecho' }),
    );
    await expectBoth(env, today, ROW, [16, 16, 16], ['Sube a 16 kg.', topOf(3, 14)]);
  });

  it('AC-11: al cambiar, RN-PRG-08 usa el historial de la alternativa: mantiene 40 kg', async () => {
    const env = await setup();
    await closeDay(env, WEEK_5, { [MACHINE]: times(2, [40, 10, 2]) }, { choose: [[ROW, MACHINE]] });
    const { today, user } = await open(env, WEEK_6, ROW);
    await user.click(screen.getByRole('button', { name: 'Ver detalles' }));

    await user.click(
      screen.getByRole('button', { name: 'Cambiar a Remo en máquina con apoyo de pecho' }),
    );
    await expectBoth(env, today, MACHINE, [40, 40, 40], ['Mantén 40 kg.', MORE]);
  });
});
