import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { fixedClock, type ID, type LocalDate } from '@/shared/kernel';
import { compose } from '../compose';
import type { AppServices } from '../context';
import { openDatabase } from '../db';
import planSeed from '../seed/plan-seed.json';
import { closeTestDatabases, createTestServices, lastTestDatabase } from './test-app';
import { deviceWithSpecData, dump, exportText, freshDevice, putManualDeload } from './test-backup';
import { closeDay, movableClock, setsOf, start } from './test-sessions';

// Spec 007 T13 (RN-DAT-08, QS-04, CA-6): the backup with the real ports that compose registers,
// between two databases in memory, with the spec §4 data written through the API and the real
// seed (37 exercises). data cannot import modules, so this round trip lives in app.

const date = (s: string) => s as LocalDate;

afterEach(closeTestDatabases);

async function restore(services: AppServices, text: string) {
  const preview = await services.data.previewImport(new File([text], 'gym-respaldo.json'));
  if (!preview.ok) throw new Error(`preview failed: ${preview.error.code}`);
  const committed = await preview.value.commit();
  if (!committed.ok) throw new Error(`commit failed: ${committed.error.code}`);
  return preview.value.preview;
}

// RN-DAT-08 (contract v1.5, decision 5): the same content; key order inside a row may change.
const contentOf = (text: string): unknown => {
  const parsed = JSON.parse(text) as Record<string, unknown>;
  delete parsed.exportedAt;
  return parsed;
};

const sameTextBut = (text: string) => text.replace(/"exportedAt": "[^"]+"/, '"exportedAt": "…"');

describe('spec 007 T13: compose registra los puertos', () => {
  it('el respaldo lleva plan, training, health y progression, en ese orden (spec 011)', async () => {
    const { services } = await freshDevice();
    const parsed = JSON.parse(await exportText(services)) as { modules: object };
    expect(Object.keys(parsed.modules)).toEqual(['plan', 'training', 'health', 'progression']);
  });

  it('AC-11, AC-8: una base recién sembrada exporta el plan real y nada más', async () => {
    const { services } = await freshDevice('2026-11-18T08:00:00-06:00');
    const { modules } = JSON.parse(await exportText(services)) as {
      modules: {
        plan: { data: { exercises: unknown[]; program: { startDate: string } } };
        training: { data: unknown };
        health: { version: number; data: unknown };
        progression: { version: number; data: unknown };
      };
    };
    expect(modules.plan.data.exercises).toHaveLength(39);
    expect(modules.plan.data.program.startDate).toBe('2026-11-16');
    expect(modules.training.data).toEqual({ workouts: [], sets: [] });
    expect(modules.health).toEqual({ version: 2, data: { painEntries: [], settings: null } });
    expect(modules.progression).toEqual({ version: 2, data: { settings: null } });
  });
});

describe('spec 007 T13: ida y vuelta (RN-DAT-08, AC-26)', () => {
  it('restaurar en otra base deja las mismas tablas y vuelve a exportar el mismo archivo', async () => {
    const a = await deviceWithSpecData();
    const text = await exportText(a.services);
    const b = await freshDevice();

    await restore(b.services, text);

    expect(await dump(b.db)).toStrictEqual(await dump(a.db));
    expect(contentOf(await exportText(b.services))).toStrictEqual(contentOf(text));
  });

  it('RN-DAT-08 (decisión 5): una segunda ida y vuelta da el mismo texto', async () => {
    const a = await deviceWithSpecData();
    const b = await freshDevice();
    await restore(b.services, await exportText(a.services));
    const once = await exportText(b.services);
    const c = await freshDevice();
    await restore(c.services, once);
    expect(sameTextBut(await exportText(c.services))).toBe(sameTextBut(once));
  });

  it('AC-14: la vista previa cuenta 2 sesiones, 15 series y 2 registros de dolor, del 16 al 18', async () => {
    const a = await deviceWithSpecData();
    const b = await freshDevice();
    expect(await restore(b.services, await exportText(a.services))).toMatchObject({
      completedWorkouts: 2,
      doneSets: 15,
      painEntries: 2,
      dateRange: { from: '2026-11-16', to: '2026-11-18' },
      hasActiveWorkout: false,
      programStartDate: '2026-11-16',
      currentCompletedWorkouts: 0,
    });
  });

  it('AC-22, AC-23, AC-25: tras restaurar, los módulos leen lo del archivo, también la semana del programa', async () => {
    const a = await deviceWithSpecData();
    const b = await freshDevice('2026-12-02T09:00:00-06:00'); // its own program started Nov 30
    await restore(b.services, await exportText(a.services));

    const history = await b.services.training.listWorkoutHistory();
    expect(history.map((h) => h.workout.date)).toEqual(['2026-11-18', '2026-11-16']);
    const pain = await b.services.health.getPainForWorkouts(history.map((h) => h.workout.id));
    expect([...pain.values()].map((p) => p.level).sort()).toEqual([2, 5]);
    const position = await b.services.plan.getPosition(date('2026-11-18'));
    expect(position).toMatchObject({ startDate: '2026-11-16', week: 1 });
  });

  it('AC-24: al volver a abrir la app sobre esa base, el seed no la pisa (RN-PLN-14)', async () => {
    const a = await deviceWithSpecData();
    const b = await freshDevice('2026-12-02T09:00:00-06:00');
    await restore(b.services, await exportText(a.services));
    const before = await dump(b.db);

    const reopened = openDatabase({ name: b.db.name });
    const app = compose({
      db: reopened,
      clock: fixedClock('2026-12-03T09:00:00-06:00'),
      seed: planSeed,
    });
    await app.ready;
    expect(await dump(reopened)).toStrictEqual(before);
    reopened.close();
  });
});

describe('spec 007 T13: referencias entre módulos con los puertos reales', () => {
  it('AC-36: una serie de un ejercicio que no está en el plan → invalid-module-data de training', async () => {
    const a = await deviceWithSpecData();
    const file = JSON.parse(await exportText(a.services)) as {
      modules: { training: { data: { sets: { exerciseId: ID }[] } } };
    };
    const first = file.modules.training.data.sets[0];
    if (!first) throw new Error('fixture');
    first.exerciseId = '0196a000-0000-7000-8000-999999999999' as ID;

    const b = await freshDevice();
    const before = await dump(b.db);
    const result = await b.services.data.previewImport(new File([JSON.stringify(file)], 'x.json'));
    expect(!result.ok && result.error).toMatchObject({
      code: 'data/invalid-module-data',
      details: {
        module: 'training',
        cause: 'data/missing-reference',
        details: { kind: 'exercise', id: '0196a000-0000-7000-8000-999999999999' },
      },
    });
    expect(await dump(b.db)).toStrictEqual(before);
  });
});

// Spec 011 T9 (RN-PRG-24, P-2): the progression port in the backup. Until T11 there is no API to
// start a manual deload, so the tests write the row as startManualDeload will (putManualDeload).
describe('spec 011: progression en el respaldo', () => {
  interface BackupFile {
    modules: Record<string, { version: number; data: unknown }>;
  }

  it('AC-24: un deload manual activo hace ida y vuelta con la misma fecha de inicio', async () => {
    const a = await deviceWithSpecData();
    await putManualDeload(a.db, '2026-11-16');
    const text = await exportText(a.services);
    expect((JSON.parse(text) as BackupFile).modules.progression).toEqual({
      version: 2,
      data: { settings: { id: 'singleton', manualDeloadFrom: '2026-11-16' } },
    });

    const b = await freshDevice();
    await restore(b.services, text);

    expect(await b.db.table('progressionSettings').toArray()).toEqual([
      { id: 'singleton', manualDeloadFrom: '2026-11-16' },
    ]);
    expect(await dump(b.db)).toStrictEqual(await dump(a.db));
    expect(contentOf(await exportText(b.services))).toStrictEqual(contentOf(text));
  });

  it('AC-25: un respaldo de la versión anterior, sin progression, se restaura sin deload manual', async () => {
    const a = await deviceWithSpecData();
    const file = JSON.parse(await exportText(a.services)) as BackupFile;
    delete file.modules.progression;
    const b = await freshDevice();
    await putManualDeload(b.db, '2026-12-02');

    const preview = await restore(b.services, JSON.stringify(file));

    expect(preview).toMatchObject({ completedWorkouts: 2, painEntries: 2 });
    expect(await b.db.table('progressionSettings').count()).toBe(0);
    expect(await dump(b.db)).toStrictEqual(await dump(a.db));
  });

  it('AC-26: restaurar un respaldo sin deload manual quita el deload activo', async () => {
    const a = await deviceWithSpecData();
    const text = await exportText(a.services);
    const b = await freshDevice();
    await putManualDeload(b.db, '2026-12-02');

    await restore(b.services, text);

    expect(await b.db.table('progressionSettings').count()).toBe(0);
  });

  it('AC-25: un progression inválido no se cambia por missingData: invalid-module-data', async () => {
    const a = await deviceWithSpecData();
    const file = JSON.parse(await exportText(a.services)) as BackupFile;
    file.modules.progression = { version: 1, data: { settings: { id: 'otro' } } };
    const b = await freshDevice();
    const result = await b.services.data.previewImport(new File([JSON.stringify(file)], 'x.json'));
    expect(!result.ok && result.error).toMatchObject({
      code: 'data/invalid-module-data',
      details: { module: 'progression', cause: 'progression/invalid-backup' },
    });
  });

  it('AC-27: el CSV de series no cambia con un deload manual, ni su versión', async () => {
    const a = await deviceWithSpecData();
    const before = await a.services.data.exportSeriesCsv();
    await putManualDeload(a.db, '2026-11-16');
    const after = await a.services.data.exportSeriesCsv();

    expect(after.filename).toBe(before.filename);
    expect(after.filename).toMatch(/^gym-series-v1-/);
    expect(await after.blob.text()).toBe(await before.blob.text());
  });
});

// Spec 014 §4.5 (RN-PRG-24, RN-HLT-21, P-2): the settings in the backup.
describe('spec 014: los ajustes en el respaldo', () => {
  interface Part {
    version: number;
    data: Record<string, unknown>;
  }
  interface BackupFile {
    modules: Record<'plan' | 'training' | 'health' | 'progression', Part>;
  }
  const parse = (text: string) => JSON.parse(text) as BackupFile;

  /** Machine at 10 kg, assistance at 2.5 kg, threshold 1 and a manual deload. */
  async function deviceWithSettings() {
    const device = await deviceWithSpecData();
    const { progression, health } = device.services;
    await putManualDeload(device.db, '2026-11-16');
    await progression.moveStep('machine', 'up');
    await progression.moveStep('assistance', 'down');
    expect((await health.setPainThreshold(1)).ok).toBe(true);
    return device;
  }

  it('AC-33: los incrementos y el umbral llegan iguales; la fecha del último respaldo no viaja', async () => {
    const a = await deviceWithSettings();
    await a.db
      .table('dataMeta')
      .put({ id: 'singleton', lastExportAt: '2026-11-18T19:00:00-06:00' });
    const text = await exportText(a.services);
    const b = await freshDevice();

    await restore(b.services, text);

    const steps = await b.services.progression.getSteps();
    expect(steps).toEqual(await a.services.progression.getSteps());
    expect(steps).toMatchObject({ incrementsKg: { machine: 10 }, assistanceStepKg: 2.5 });
    expect(await b.services.health.getPainThreshold()).toBe(1);
    expect(await dump(b.db)).toStrictEqual(await dump(a.db));
    expect(contentOf(await exportText(b.services))).toStrictEqual(contentOf(text));
    expect(text).not.toContain('lastExportAt');
    expect(await b.db.table('dataMeta').count()).toBe(0);
  });

  it('AC-34: un respaldo de v0.7.0 entra sin error y deja los ajustes por defecto', async () => {
    const a = await deviceWithSpecData();
    await putManualDeload(a.db, '2026-11-16');
    const file = parse(await exportText(a.services));
    // The format of v0.7.0: both modules in version 1, and health only with its entries.
    const { painEntries } = file.modules.health.data;
    file.modules.health = { version: 1, data: { painEntries } };
    file.modules.progression = {
      version: 1,
      data: { settings: { id: 'singleton', manualDeloadFrom: '2026-11-16' } },
    };
    const b = await deviceWithSettings();

    await restore(b.services, JSON.stringify(file));

    expect(await b.services.progression.getSteps()).toEqual({
      incrementsKg: { barbell: 2.5, dumbbell: 2, machine: 5, cable: 2.5, bodyweight: 2.5 },
      assistanceStepKg: 5,
    });
    expect(await b.services.health.getPainThreshold()).toBe(3);
    expect(await dump(b.db)).toStrictEqual(await dump(a.db));
  });

  it.each<[string, 'health' | 'progression', (file: BackupFile) => void]>([
    [
      'un umbral de 5',
      'health',
      (file) => (file.modules.health.data.settings = { id: 'singleton', painThreshold: 5 }),
    ],
    [
      'un paso de 3 kg',
      'progression',
      (file) => {
        const settings = file.modules.progression.data.settings as {
          steps: { assistanceStepKg: number };
        };
        settings.steps.assistanceStepKg = 3;
      },
    ],
  ])('AC-35: con %s se rechaza y no cambia nada', async (_, module, break_) => {
    const a = await deviceWithSettings();
    const file = parse(await exportText(a.services));
    break_(file);
    const b = await freshDevice();
    const before = await dump(b.db);

    const result = await b.services.data.previewImport(new File([JSON.stringify(file)], 'x.json'));

    expect(!result.ok && result.error).toMatchObject({
      code: 'data/invalid-module-data',
      details: { module, cause: `${module}/invalid-backup` },
    });
    expect(await dump(b.db)).toStrictEqual(before);
  });
});

// Spec 010b §7 (P-2): the seed never touches an installed app (RN-PLN-14), so the iPhone gets the
// new catalog from its own backup, corrected by a one-off script outside the repo. `correct` does
// what that script must do.
describe('spec 010b AC-13: el respaldo del iPhone con el catálogo corregido', () => {
  const ROW = '01a1e960-d614-76df-870e-8f81deb86789' as ID;
  const MACHINE_ROW = '01a1e960-d614-7846-83c2-5c38e0cacb1d' as ID;
  // Torso B's cable row has the machine row as its alternative too (spec 010c).
  const CABLE_ROW = '01a1e960-d615-73ae-9056-2aaadf7aaac7' as ID;
  interface Plan {
    exercises: { id: string; name: string; equipment: string }[];
    program: { startDate?: string };
    templates: { items: { exerciseId: string; alternatives?: string[] }[] }[];
  }

  const rowItems = (plan: Plan) =>
    plan.templates
      .flatMap((t) => t.items)
      .filter((i) => i.exerciseId === ROW || i.exerciseId === CABLE_ROW);

  /** The seed up to v0.5.0: a single row, as a machine, without alternatives. */
  function previousSeed(): Plan {
    const plan = structuredClone(planSeed) as unknown as Plan;
    plan.exercises = plan.exercises
      .filter((e) => e.id !== MACHINE_ROW)
      .map((e) =>
        e.id === ROW ? { ...e, name: 'Remo con apoyo de pecho', equipment: 'machine' } : e,
      );
    for (const item of rowItems(plan)) delete item.alternatives;
    return plan;
  }

  function correct(text: string): string {
    const file = JSON.parse(text) as { modules: { plan: { data: Plan } } };
    const plan = file.modules.plan.data;
    const row = plan.exercises.find((e) => e.id === ROW);
    if (!row) throw new Error('no row');
    plan.exercises.push({ ...row, id: MACHINE_ROW, name: 'Remo en máquina con apoyo de pecho' });
    row.name = 'Remo con mancuernas y apoyo de pecho';
    row.equipment = 'dumbbell';
    for (const item of rowItems(plan)) item.alternatives = [MACHINE_ROW];
    plan.program.startDate = '2027-01-04';
    return JSON.stringify(file);
  }

  it('conserva las sesiones, el remo hecho es de mancuernas y se puede cambiar a máquina', async () => {
    const time = movableClock('2026-11-16T08:00:00-06:00');
    const services = createTestServices({
      clock: time.clock,
      seedClock: time.clock,
      seed: previousSeed(),
    });
    await services.ready;
    const env = { services, time };
    const db = lastTestDatabase();
    // Wednesday of week 1: Full body B, 3 planned sets of the row.
    await closeDay(env, '2026-11-18', {
      [ROW]: [
        [14, 12, 2],
        [14, 12, 2],
        [14, 12, 2],
      ],
    });
    const before = await dump(db);

    await restore(services, correct(await exportText(services)));

    const after = await dump(db);
    for (const table of ['workouts', 'sets', 'painEntries', 'blocks', 'progressionSettings']) {
      expect(after[table]).toStrictEqual(before[table]);
    }
    // The corrected plan is the one a new install gets, but for the start date.
    const byId = (rows: { id: string }[]) => [...rows].sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(after.exercises).toEqual(byId(planSeed.exercises));
    expect(after.templates).toEqual(byId(planSeed.templates));
    expect(after.programs).toMatchObject([{ startDate: '2027-01-04' }]);

    const [closed] = await services.training.listWorkoutHistory();
    if (!closed) throw new Error('no history');
    const view = await services.training.getWorkoutView(closed.workout.id);
    expect(view?.exercises[ROW]).toMatchObject({
      name: 'Remo con mancuernas y apoyo de pecho',
      equipment: 'dumbbell',
    });

    // Wednesday of the new week 1.
    const today = await start(env, '2027-01-06');
    const chosen = await services.training.chooseExercise(today.id, ROW, MACHINE_ROW);
    expect(chosen.ok).toBe(true);
    const sets = await setsOf(services, today.id, MACHINE_ROW);
    expect(sets.map((s) => s.weightKg)).toEqual([null, null, null]); // no machine history yet
  });
});
