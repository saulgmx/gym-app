import 'fake-indexeddb/auto';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HealthApi } from '@/modules/health';
import type { ProgressionApi } from '@/modules/progression';
import type { Workout } from '@/modules/training';
import { fixedClock, type ID, type Instant, type LocalDate } from '@/shared/kernel';
import type { AppServices } from '../context';
import { GENERIC_ERROR_MESSAGE } from '../errors/messages';
import {
  closeTestDatabases,
  createTestServices,
  lastTestDatabase,
  renderRoute,
  renderRouteWhileLoading,
  tapToNavigate,
} from './test-app';
import { closeSession, movableClock, setsOf, start, type Env, type Logged } from './test-sessions';

// The "Progreso" page (spec 012 §4.1 to §4.4 and §6, plan §6.4) with the real modules and seed
// over IndexedDB in memory. The program starts on Monday 4-ene-2027; block 1 alternates Full body
// A and B on Monday, Wednesday and Friday, so Full body A falls on 4, 8, 13, 18 and 22 de enero.
// Week 1 is light in the seed (RN-PLN-31). jsdom has no canvas: Chart is replaced by a stub that
// keeps its props, and the drawing is seen in the E2E (plan §6.3).

vi.mock('@/shared/ui/Chart', () => ({
  Chart: (props: object) => (
    <div data-testid="chart" aria-hidden="true" data-props={JSON.stringify(props)} />
  ),
}));

const PRENSA = '01a1e960-d600-7682-9716-3d427c486ef8' as ID;
const BANCA = '01a1e960-d60b-70b0-9bc5-86e186b54b58' as ID;
const BANCA_MANCUERNAS = '01a1e960-d60c-7d09-a96d-43eca49308f7' as ID;
const CURL_FEMORAL = '01a1e960-d604-7c35-a6e2-91b7f04d3c58' as ID;
const DOMINADAS = '01a1e960-d612-7c22-8c83-fd934b7eb862' as ID;
const DEAD_BUG = '01a1e960-d620-7615-bdee-02d866d61be3' as ID;

afterEach(async () => {
  vi.restoreAllMocks();
  await closeTestDatabases();
});

/** The program seeded on Monday 4-ene-2027; the page opens on `page` (week 3 by default). */
async function program(page = '2027-01-20'): Promise<Env> {
  const time = movableClock('2027-01-04T08:00:00-06:00');
  const services = createTestServices({
    clock: fixedClock(`${page}T08:00:00-06:00`),
    seedClock: time.clock,
  });
  await services.ready;
  return { services, time };
}

/** Full body A on `on` with the given sets, an optional alternative chosen, pain and closed. */
async function closeA(
  env: Env,
  on: string,
  logs: Partial<Record<ID, Logged[]>>,
  { level = 0, swap }: { level?: number; swap?: [from: ID, to: ID] } = {},
) {
  const workout = await start(env, on);
  if (swap) {
    const chosen = await env.services.training.chooseExercise(workout.id, ...swap);
    if (!chosen.ok) throw new Error(chosen.error.code);
  }
  for (const [exerciseId, values] of Object.entries(logs) as [ID, Logged[]][]) {
    const sets = await setsOf(env.services, workout.id, exerciseId);
    for (const [i, [weightKg, reps, rir]] of values.entries()) {
      const set = sets[i];
      if (!set) throw new Error(`no set ${String(i + 1)} of ${exerciseId}`);
      const logged = await env.services.training.logSet(
        set.id,
        weightKg === null ? { reps, rir } : { weightKg, reps, rir },
      );
      if (!logged.ok) throw new Error(logged.error.code);
      const marked = await env.services.training.toggleSetDone(set.id);
      if (!marked.ok) throw new Error(marked.error.code);
    }
  }
  env.time.set(`${on}T18:50:00-06:00`);
  const pain = await env.services.health.recordPain(workout.id, {
    level,
    redFlags: [],
    date: on as LocalDate,
  });
  if (!pain.ok) throw new Error(pain.error.code);
  const finished = await env.services.training.finishWorkout(workout.id, {});
  if (!finished.ok) throw new Error(finished.error.code);
  return finished.value;
}

/** Press de banca 30 → 40 → 50 kg × 8 in weeks 1 (light), 2 and 3; Dominadas in weeks 1 and 2;
 *  Dead bug in week 3. The last session (18-ene) has Press de banca, its first primary item. */
async function threeWeeks() {
  const env = await program();
  await closeA(env, '2027-01-04', { [BANCA]: [[30, 8, 2]], [DOMINADAS]: [[-10, 8, 2]] });
  await closeA(env, '2027-01-13', { [BANCA]: [[40, 8, 2]], [DOMINADAS]: [[-5, 6, 2]] });
  await closeA(env, '2027-01-18', { [BANCA]: [[50, 8, 2]], [DEAD_BUG]: [[null, 12, 2]] });
  return env;
}

async function open(services: AppServices, path = '/progreso') {
  const router = await renderRoute(path, services);
  await screen.findByRole('heading', { level: 1, name: 'Progreso' });
  return { router, user: userEvent.setup() };
}

const tab = (name: 'Ejercicio' | 'Dolor lumbar') => screen.findByRole('tab', { name });
const selector = () => screen.findByRole('button', { name: /^Ejercicio/ });
const picker = () => screen.getByRole('dialog', { name: 'Elige un ejercicio' });
/** The value of a figure ("Última semana", "Mejor marca", "Desde sem. N"). */
const rawFigure = (label: string) =>
  screen.getByText(label, { selector: 'dt' }).nextElementSibling?.textContent;
const figure = (label: string) => rawFigure(label)?.replace(/\u00a0/g, ' ');
/** The props the stub got. Typed here: only src/app/pages/progress may import Chart, also for
 *  types (dependency-cruiser `chart-only-in-lazy-pages`). */
interface StubProps {
  points: unknown[];
  yRange: unknown;
}
const chartProps = () => JSON.parse(screen.getByTestId('chart').dataset.props ?? '{}') as StubProps;
const listRows = (name: 'Por semana' | 'Por sesión') => {
  const heading = screen.getByRole('heading', { level: 2, name });
  const section = heading.closest('section');
  if (!section) throw new Error(`no section for ${name}`);
  return within(within(section).getByRole('list')).getAllByRole('listitem');
};

describe('Progreso: entrada y vacíos (spec §4.1, §6.4)', () => {
  it('AC-1: sin sesiones cerradas, la tarjeta y "Ir a Hoy", sin pestañas', async () => {
    const env = await program();

    await open(env.services);

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Aún no hay series guardadas' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a Hoy' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });

  it('spec §6.1: mientras carga, solo el encabezado; nunca el vacío', () => {
    const services = { ...createTestServices(), ready: new Promise<void>(() => undefined) };

    renderRouteWhileLoading('/progreso', services);

    return vi.waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Progreso' })).toBeInTheDocument();
      expect(screen.queryByText('Aún no hay series guardadas')).not.toBeInTheDocument();
      expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    });
  });

  it('spec §6.1: con la base lista pero las lecturas en curso, tampoco el vacío', async () => {
    const env = await program();
    const progression: ProgressionApi = {
      ...env.services.progression,
      getProgress: () => new Promise(() => undefined),
    };

    await open({ ...env.services, progression });

    // The pain and plan reads answer; the progress one never does.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.queryByText('Aún no hay series guardadas')).not.toBeInTheDocument();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
  });

  it('spec §6.1: el subtítulo es la semana del programa, como en "Hoy"', async () => {
    const env = await threeWeeks();

    await open(env.services);

    expect(await screen.findByText('Semana 3 de 15')).toBeInTheDocument();
  });

  it('spec §6.1, decisión 12: fuera del programa, sin subtítulo', async () => {
    const env = await program('2027-01-01');

    await open(env.services);

    await screen.findByText('Aún no hay series guardadas');
    expect(screen.queryByText(/^Semana \d+ de 15$/)).not.toBeInTheDocument();
  });

  it('AC-2: con sesiones, "Ejercicio" elegida con el ejercicio por defecto', async () => {
    const env = await threeWeeks();

    await open(env.services);

    expect(await tab('Ejercicio')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tablist', { name: 'Qué ver' })).toBeInTheDocument();
    expect(await tab('Dolor lumbar')).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByRole('tabpanel', { name: 'Ejercicio' })).toBeInTheDocument();
    expect(await selector()).toHaveTextContent('Press de banca con barra');
  });

  it('AC-3: ?vista=dolor abre "Dolor lumbar"', async () => {
    const env = await threeWeeks();

    await open(env.services, '/progreso?vista=dolor');

    expect(await tab('Dolor lumbar')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Dolor lumbar' })).toBeInTheDocument();
    expect(screen.queryByRole('tabpanel', { name: 'Ejercicio' })).not.toBeInTheDocument();
  });

  it('AC-6: ?vista= con otro valor abre "Ejercicio", sin error', async () => {
    const env = await threeWeeks();

    await open(env.services, '/progreso?vista=otra');

    expect(await tab('Ejercicio')).toHaveAttribute('aria-selected', 'true');
  });

  it('AC-4: cambiar de pestaña reemplaza la URL y no cambia el ejercicio elegido', async () => {
    const env = await threeWeeks();
    const { router, user } = await open(env.services);
    await user.click(await selector());
    await user.click(within(picker()).getByRole('button', { name: 'Dominadas' }));

    await tapToNavigate(user, await tab('Dolor lumbar'));

    expect(router.state.location.search).toBe('?vista=dolor');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(await tab('Dolor lumbar')).toHaveAttribute('aria-selected', 'true');

    await tapToNavigate(user, await tab('Ejercicio'));

    expect(router.state.location.pathname).toBe('/progreso');
    expect(router.state.location.search).toBe('');
    expect(router.state.historyAction).toBe('REPLACE');
    expect(await selector()).toHaveTextContent('Dominadas');
  });

  it('spec §6.1: flechas, Inicio y Fin cambian de pestaña y mueven el foco', async () => {
    const env = await threeWeeks();
    const { user } = await open(env.services);
    const exercise = await tab('Ejercicio');
    expect(exercise).toHaveAttribute('tabindex', '0');
    expect(await tab('Dolor lumbar')).toHaveAttribute('tabindex', '-1');
    act(() => {
      exercise.focus();
    });

    await act(() => user.keyboard('{ArrowRight}'));
    expect(await tab('Dolor lumbar')).toHaveAttribute('aria-selected', 'true');
    expect(await tab('Dolor lumbar')).toHaveFocus();
    expect(await tab('Dolor lumbar')).toHaveAttribute('tabindex', '0');

    await act(() => user.keyboard('{ArrowLeft}'));
    expect(await tab('Ejercicio')).toHaveAttribute('aria-selected', 'true');
    expect(await tab('Ejercicio')).toHaveFocus();

    await act(() => user.keyboard('{End}'));
    expect(await tab('Dolor lumbar')).toHaveFocus();

    await act(() => user.keyboard('{Home}'));
    expect(await tab('Ejercicio')).toHaveFocus();
    expect(await tab('Ejercicio')).toHaveAttribute('aria-selected', 'true');
  });

  it('spec §6.4: con sesiones de un programa anterior, "Ejercicio" lo dice y "Dolor lumbar" funciona (AC-29)', async () => {
    const env = await program();
    await previousProgramSession(env);

    const { user } = await open(env.services);

    expect(
      await screen.findByText(
        'Aún no hay series en este programa. Las de programas anteriores siguen en Historial.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ejercicio/ })).not.toBeInTheDocument();

    await tapToNavigate(user, await tab('Dolor lumbar'));

    expect(screen.getByRole('link', { name: 'Upper, Jue 10 dic, dolor 6 de 10' })).toHaveAttribute(
      'href',
      '/historial/previa',
    );
  });

  it('spec §6.3: sesiones cerradas sin ninguna entrada de dolor (un respaldo raro)', async () => {
    const env = await threeWeeks();
    await lastTestDatabase().table('painEntries').clear();

    await open(env.services, '/progreso?vista=dolor');

    expect(
      await screen.findByText(
        'Aún no hay sesiones cerradas. El nivel que eliges al cerrar cada sesión aparecerá aquí.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('chart')).not.toBeInTheDocument();
  });

  it('AC-36: si la lectura del progreso falla, el error boundary de la ruta', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const env = await threeWeeks();
    const progression: ProgressionApi = {
      ...env.services.progression,
      getProgress: () => Promise.reject(new Error('disk failure')),
    };

    // Not open(): the error can replace the page before its heading is ever seen.
    await renderRoute('/progreso', { ...env.services, progression });

    expect(await screen.findByText(GENERIC_ERROR_MESSAGE)).toBeInTheDocument();
  });

  it('AC-36: si la lectura del dolor falla, también', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const env = await threeWeeks();
    const health: HealthApi = {
      ...env.services.health,
      getRecentPain: () => Promise.reject(new Error('disk failure')),
    };

    // Not open(): the error can replace the page before its heading is ever seen.
    await renderRoute('/progreso', { ...env.services, health });

    expect(await screen.findByText(GENERIC_ERROR_MESSAGE)).toBeInTheDocument();
  });
});

describe('Progreso: selector de ejercicio (spec §4.2, §6.2)', () => {
  it('AC-7: el primer ítem isPrimary con series hechas de la sesión más reciente', async () => {
    const env = await program();
    await closeA(env, '2027-01-18', { [PRENSA]: [[100, 10, 2]], [CURL_FEMORAL]: [[40, 10, 2]] });

    await open(env.services);

    expect(await selector()).toHaveTextContent('Prensa de piernas');
  });

  it('AC-8: la hoja con "Principales" y "Otros" en el orden del catálogo, y el elegido marcado', async () => {
    const env = await threeWeeks();
    const { user } = await open(env.services);

    await user.click(await selector());

    const sheet = picker();
    expect(within(sheet).getByText('Solo los ejercicios con series guardadas.')).toBeVisible();
    const primary = within(sheet).getByRole('heading', { level: 3, name: 'Principales' });
    const others = within(sheet).getByRole('heading', { level: 3, name: 'Otros' });
    const names = (heading: HTMLElement) => {
      const group = heading.closest('section');
      if (!group) throw new Error('no group');
      return within(group)
        .getAllByRole('button')
        .map((b) => b.textContent);
    };
    expect(names(primary)).toEqual(['Press de banca con barra', 'Dominadas']);
    expect(names(others)).toEqual(['Dead bug']);
    expect(within(sheet).getByRole('button', { name: 'Press de banca con barra' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(sheet).getByRole('button', { name: 'Dominadas' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('AC-8: un grupo sin ejercicios no se muestra', async () => {
    const env = await program();
    await closeA(env, '2027-01-18', { [BANCA]: [[50, 8, 2]] });
    const { user } = await open(env.services);

    await user.click(await selector());

    expect(within(picker()).getByRole('heading', { name: 'Principales' })).toBeInTheDocument();
    expect(within(picker()).queryByRole('heading', { name: 'Otros' })).not.toBeInTheDocument();
  });

  it('plan §6.4: al abrir la hoja, el foco va al ejercicio elegido', async () => {
    const env = await threeWeeks();
    const { user } = await open(env.services);

    await user.click(await selector());

    expect(
      within(picker()).getByRole('button', { name: 'Press de banca con barra' }),
    ).toHaveFocus();
  });

  it('AC-9: elegir otro cierra la hoja, devuelve el foco y muestra sus datos', async () => {
    const env = await threeWeeks();
    const { user } = await open(env.services);

    await user.click(await selector());
    await user.click(within(picker()).getByRole('button', { name: 'Dominadas' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await selector()).toHaveFocus();
    expect(await selector()).toHaveTextContent('Dominadas');
    expect(figure('Última semana')).toBe('Asist. 5 kg');
    expect(listRows('Por semana').map((r) => r.textContent)).toEqual([
      expect.stringContaining('Semana 2'),
      expect.stringContaining('Semana 1'),
    ]);
  });

  it.each(['elegir', 'Cerrar'])(
    'AC-9 y AC-10 (%s): el foco vuelve al selector aunque el clic no lo enfocara, como en Safari',
    async (how) => {
      const env = await threeWeeks();
      const { user } = await open(env.services);
      const button = await selector();
      // WebKit does not focus a button on click, so the dialog finds the body focused.
      act(() => {
        button.blur();
      });
      expect(document.activeElement).toBe(document.body);
      fireEvent.click(button);

      const target = how === 'elegir' ? 'Dominadas' : 'Cerrar';
      await user.click(within(picker()).getByRole('button', { name: target }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(await selector()).toHaveFocus();
    },
  );

  it('AC-10: "Cerrar" cierra sin cambiar de ejercicio y el foco vuelve al selector', async () => {
    const env = await threeWeeks();
    const { user } = await open(env.services);
    await user.click(await selector());

    await user.click(within(picker()).getByRole('button', { name: 'Cerrar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await selector()).toHaveFocus();
    expect(await selector()).toHaveTextContent('Press de banca con barra');
  });

  it('AC-10: Escape cierra igual', async () => {
    const env = await threeWeeks();
    const { user } = await open(env.services);
    await user.click(await selector());

    fireEvent(picker(), new Event('cancel', { cancelable: true }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await selector()).toHaveFocus();
    expect(await selector()).toHaveTextContent('Press de banca con barra');
  });

  it('plan §6.4: tocar el fondo también cierra la hoja', async () => {
    const env = await threeWeeks();
    const { user } = await open(env.services);
    await user.click(await selector());

    await user.click(picker());

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await selector()).toHaveTextContent('Press de banca con barra');
  });

  it('AC-11: la alternativa aparece por separado, con sus semanas', async () => {
    const env = await program();
    await closeA(env, '2027-01-13', { [BANCA]: [[40, 8, 2]] });
    await closeA(
      env,
      '2027-01-18',
      { [BANCA_MANCUERNAS]: [[20, 10, 2]] },
      { swap: [BANCA, BANCA_MANCUERNAS] },
    );
    const { user } = await open(env.services);

    expect(await selector()).toHaveTextContent('Press de banca con mancuernas');
    await user.click(await selector());

    const sheet = picker();
    expect(within(sheet).getByRole('button', { name: 'Press de banca con barra' })).toBeVisible();
    expect(
      within(sheet).getByRole('button', { name: 'Press de banca con mancuernas' }),
    ).toBeVisible();
    await user.click(within(sheet).getByRole('button', { name: 'Press de banca con barra' }));
    expect(listRows('Por semana')).toHaveLength(1);
    expect(listRows('Por semana')[0]).toHaveTextContent('40 kg × 8');
  });
});

describe('Progreso: cifras, gráfica y lista del ejercicio (spec §4.3, §6.2)', () => {
  it('AC-21: las tres cifras y el resumen', async () => {
    const env = await threeWeeks();

    await open(env.services);
    await selector();

    expect(figure('Última semana')).toBe('50 kg');
    expect(figure('Mejor marca')).toBe('50 kg');
    expect(figure('Desde sem. 2')).toBe('+10 kg');
    expect(
      screen.getByText(
        'De 40 kg × 8 en la semana 2 a 50 kg × 8 en la semana 3. Mejor marca: semana 3.',
      ),
    ).toBeInTheDocument();
  });

  it('AC-17 y AC-33: la gráfica con un punto hueco en la semana ligera, sin texto accesible propio', async () => {
    const env = await threeWeeks();

    await open(env.services);
    await selector();

    const chart = screen.getByRole('figure', { name: 'Peso de la mejor serie por semana' });
    expect(within(chart).getByTestId('chart')).toHaveAttribute('aria-hidden', 'true');
    expect(chartProps()).toEqual({
      points: [
        { x: 1, y: 30, tone: 'accent', hollow: true },
        { x: 2, y: 40, tone: 'accent', hollow: false },
        { x: 3, y: 50, tone: 'accent', hollow: false },
      ],
      line: 'accent',
      yRange: [30, 50],
      height: expect.any(Number) as number,
    });
    expect(within(chart).getByText('50 kg')).toBeInTheDocument();
    expect(within(chart).getByText('30 kg')).toBeInTheDocument();
    expect(within(chart).getByText('Sem. 1')).toBeInTheDocument();
    expect(within(chart).getByText('Sem. 3')).toBeInTheDocument();
    expect(within(chart).getByText('Punto hueco: semana ligera o de descarga')).toBeInTheDocument();
  });

  it('AC-12 y AC-17: la lista "Por semana", la más reciente primero y marcada, con "· ligera"', async () => {
    const env = await threeWeeks();

    await open(env.services);
    await selector();

    const rows = listRows('Por semana');
    expect(rows.map((r) => r.textContent.replace(/\s+/g, ' ').trim())).toEqual([
      'Semana 3 Lun 18 ene 50 kg × 8',
      'Semana 2 Mié 13 ene 40 kg × 8',
      'Semana 1 Lun 4 ene · ligera 30 kg × 8',
    ]);
    expect(rows.map((r) => r.hasAttribute('data-latest'))).toEqual([true, false, false]);
  });

  it('AC-14: Dominadas con asistencia, "arriba = menos asistencia" y "Peso corporal" arriba', async () => {
    const env = await threeWeeks();
    const { user } = await open(env.services);

    await user.click(await selector());
    await user.click(within(picker()).getByRole('button', { name: 'Dominadas' }));

    const chart = screen.getByRole('figure', {
      name: 'Mejor serie por semana (arriba = menos asistencia)',
    });
    expect(within(chart).getByText('Peso corporal')).toBeInTheDocument();
    expect(within(chart).getByText('Asist. 10 kg')).toBeInTheDocument();
    expect(chartProps().yRange).toEqual([-10, 0]);
    // T25: at 320 px the number and its unit never split ("Asist. 5 / kg").
    expect(rawFigure('Última semana')).toBe('Asist. 5\u00a0kg');
    expect(figure('Desde sem. 2')).toBe('—');
  });

  it('AC-15 y AC-20: un ejercicio con una sola semana: sin gráfica, la caja y su fila', async () => {
    const env = await threeWeeks();
    const { user } = await open(env.services);

    await user.click(await selector());
    await user.click(within(picker()).getByRole('button', { name: 'Dead bug' }));

    expect(figure('Última semana')).toBe('12 reps');
    expect(screen.queryByTestId('chart')).not.toBeInTheDocument();
    expect(screen.getByText('Semana 3 · 12 reps')).toBeInTheDocument();
    expect(
      screen.getByText('La gráfica aparece desde tu segunda semana con este ejercicio.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^De .* en la semana/)).not.toBeInTheDocument();
    expect(listRows('Por semana')).toHaveLength(1);
  });

  it('AC-18: una semana sin datos corta la línea (y null) y no tiene fila', async () => {
    const env = await program();
    await closeA(env, '2027-01-04', { [BANCA]: [[30, 8, 2]] });
    await closeA(env, '2027-01-18', { [BANCA]: [[50, 8, 2]] });

    await open(env.services);
    await selector();

    expect(chartProps().points).toEqual([
      { x: 1, y: 30, tone: 'accent', hollow: true },
      { x: 2, y: null, tone: 'accent' },
      { x: 3, y: 50, tone: 'accent', hollow: false },
    ]);
    expect(listRows('Por semana')).toHaveLength(2);
  });
});

describe('Progreso: dolor lumbar (spec §4.4, §6.3)', () => {
  it('AC-25: con 15 sesiones, las 12 últimas, "12 sesiones" y "Ver todas en Historial"', async () => {
    const env = await program('2027-02-05');
    const days = [4, 6, 8, 11, 13, 15, 18, 20, 22, 25, 27, 29].map(
      (d) => `2027-01-${String(d).padStart(2, '0')}`,
    );
    // Block 2 from week 5: Monday, Tuesday and Thursday are training days.
    for (const on of [...days, '2027-02-01', '2027-02-02', '2027-02-04']) {
      await closeSession(env, { on, level: 1 });
    }

    await open(env.services, '/progreso?vista=dolor');

    expect(await screen.findByText('12 sesiones')).toBeInTheDocument();
    expect(chartProps().points).toHaveLength(12);
    const rows = listRows('Por sesión');
    expect(rows).toHaveLength(12);
    expect(rows[0]).toHaveTextContent('Jue 4 feb');
    expect(rows[11]).toHaveTextContent('Lun 11 ene');
    const chart = screen.getByRole('figure', { name: 'Dolor lumbar al cerrar cada sesión (0-10)' });
    // The x axis: the oldest on the left, the latest on the right.
    const oldest = within(chart).getByText('Lun 11 ene');
    const latest = within(chart).getByText('Jue 4 feb');
    expect(oldest.compareDocumentPosition(latest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver todas en Historial' })).toHaveAttribute(
      'href',
      '/historial',
    );
  });

  it('AC-26 y AC-27: ámbar desde 4, la franja "4 o más" y el resumen', async () => {
    const env = await program();
    await closeSession(env, { on: '2027-01-04', level: 2 });
    await closeSession(env, { on: '2027-01-06', level: 5 });
    await closeSession(env, { on: '2027-01-08', level: 3 });

    await open(env.services, '/progreso?vista=dolor');
    await screen.findByText('3 sesiones');

    expect(chartProps()).toEqual({
      points: [
        { x: 0, y: 2, tone: 'muted' },
        { x: 1, y: 5, tone: 'warn' },
        { x: 2, y: 3, tone: 'muted' },
      ],
      line: 'muted',
      yRange: [0, 10],
      band: { from: 4, to: 10 },
      height: expect.any(Number) as number,
    });
    const chart = screen.getByRole('figure', { name: 'Dolor lumbar al cerrar cada sesión (0-10)' });
    expect(within(chart).getByText('4 o más')).toBeInTheDocument();
    expect(within(chart).getByText('10')).toBeInTheDocument();
    expect(within(chart).getByText('0')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Última sesión: 3 de 10. Una de las últimas 3 llegó a 4 o más. Promedio: 3.3.',
      ),
    ).toBeInTheDocument();
    const chips = listRows('Por sesión').map((r) => within(r).getByText(/^\d+$/));
    expect(chips.map((c) => c.hasAttribute('data-warn'))).toEqual([false, true, false]);
  });

  it('AC-30: cada fila es un enlace a su sesión con el nombre accesible, y abre el detalle (AC-5)', async () => {
    const env = await program();
    const closed = await closeSession(env, { on: '2027-01-06', level: 2 });
    await closeSession(env, { on: '2027-01-08', level: 1 });
    const { router, user } = await open(env.services, '/progreso?vista=dolor');

    const link = await screen.findByRole('link', {
      name: 'Full body B, Mié 6 ene, dolor 2 de 10',
    });
    expect(within(link).getByText('Full body B')).toBeInTheDocument();
    expect(within(link).getByText('Mié 6 ene')).toBeInTheDocument();

    await tapToNavigate(user, link);

    expect(router.state.location.pathname).toBe(`/historial/${closed.id}`);
  });

  it('AC-28: con una sola sesión, la caja en lugar de la gráfica y la lista con ella', async () => {
    const env = await program();
    await closeSession(env, { on: '2027-01-04', level: 2 });

    await open(env.services, '/progreso?vista=dolor');

    expect(
      await screen.findByText('Una sesión hasta ahora. La gráfica aparece desde la segunda.'),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('chart')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Última sesión:/)).not.toBeInTheDocument();
    expect(listRows('Por sesión')).toHaveLength(1);
  });

  it('AC-34: cerrar una sesión con la pantalla abierta la actualiza sola', async () => {
    const env = await program();
    await closeSession(env, { on: '2027-01-04', level: 2 });
    await open(env.services, '/progreso?vista=dolor');
    await screen.findByText('Una sesión hasta ahora. La gráfica aparece desde la segunda.');

    await act(() => closeSession(env, { on: '2027-01-06', level: 4 }));

    expect(await screen.findByText('2 sesiones')).toBeInTheDocument();
    expect(listRows('Por sesión')).toHaveLength(2);
    // RN-HLT-02: the band starts at 4, so the chip of a 4 is amber.
    const [newest] = listRows('Por sesión');
    if (!newest) throw new Error('no row');
    expect(within(newest).getByText('4')).toHaveAttribute('data-warn');
  });
});

/** A closed Upper of a previous program (10-dic-2026, before the start date) with pain 6, written
 *  as a backup would leave it (AC-29). */
async function previousProgramSession(env: Env) {
  const closed = await closeSession(env, { on: '2027-01-04', level: 0 });
  const db = lastTestDatabase();
  const previous: Workout = {
    ...closed,
    id: 'previa' as ID,
    name: 'Upper',
    programWeek: 4,
    date: '2026-12-10' as LocalDate,
    plannedFor: '2026-12-10' as LocalDate,
    startedAt: '2026-12-10T18:00:00-06:00' as Instant,
    finishedAt: '2026-12-10T18:50:00-06:00' as Instant,
  };
  await db.table('workouts').add(previous);
  await db.table('painEntries').add({
    id: 'dolor-previo',
    workoutId: 'previa',
    date: '2026-12-10',
    recordedAt: '2026-12-10T18:50:00-06:00',
    level: 6,
    redFlags: [],
  });
  // Only the previous program: the session of 4-ene and its sets go away.
  await db.table('painEntries').where('workoutId').equals(closed.id).delete();
  await db.table('sets').where('workoutId').equals(closed.id).delete();
  await db.table('workouts').delete(closed.id);
}
