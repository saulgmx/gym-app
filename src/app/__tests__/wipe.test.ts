import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { LocalDate } from '@/shared/kernel';
import type { AppServices } from '../context';
import { closeTestDatabases } from './test-app';
import { deviceWithSpecData, dump, exportText, freshDevice, putManualDeload } from './test-backup';

// Spec 014 T13 (RN-DAT-07): wiping with the real ports that compose registers and the real seed.

const date = (s: string) => s as LocalDate;
const TODAY = '2026-12-22T09:00:00-06:00'; // Tuesday; its Monday is the 21st

afterEach(closeTestDatabases);

const contentOf = (text: string): unknown => {
  const parsed = JSON.parse(text) as Record<string, unknown>;
  delete parsed.exportedAt;
  return parsed;
};

/** The spec 007 sessions, plus settings, a manual deload and a backup date; today is TODAY. */
async function usedDevice() {
  const device = await deviceWithSpecData();
  const { progression, health, data } = device.services;
  await putManualDeload(device.db, '2026-11-16');
  await progression.moveStep('machine', 'up');
  expect((await health.setPainThreshold(1)).ok).toBe(true);
  device.time.set(TODAY);
  const { exportedAt } = await data.exportAll();
  await data.recordExport(exportedAt);
  return device;
}

async function wipe(services: AppServices) {
  expect(await services.data.wipeAll()).toEqual({ ok: true, value: undefined });
}

describe('RN-DAT-07: borrar todo con los módulos reales', () => {
  it('AC-24: prepareWipe cuenta las sesiones cerradas y sus series, sin las descartadas', async () => {
    const { services } = await usedDevice();
    expect(await services.data.prepareWipe()).toEqual({
      ok: true,
      value: { completedWorkouts: 2, doneSets: 15 },
    });
  });

  it('(v) AC-26: queda lo mismo que en una instalación nueva del mismo día', async () => {
    const { services, db } = await usedDevice();
    const fresh = await freshDevice(TODAY);

    await wipe(services);

    expect(await dump(db)).toStrictEqual(await dump(fresh.db));
    expect(await db.table('dataMeta').count()).toBe(0);
    expect(contentOf(await exportText(services))).toStrictEqual(
      contentOf(await exportText(fresh.services)),
    );
  });

  it('AC-26: los módulos lo leen sin recargar: semana 1 de 15 desde el lunes 21, sin historial', async () => {
    const { services } = await usedDevice();
    await wipe(services);

    expect(await services.plan.getPosition(date('2026-12-22'))).toMatchObject({
      startDate: '2026-12-21',
      week: 1,
      totalWeeks: 15,
    });
    expect(await services.training.listWorkoutHistory()).toEqual([]);
    expect(await services.health.getPainSummary()).toMatchObject({ latest: null, threshold: 3 });
    expect(await services.progression.getSteps()).toMatchObject({ incrementsKg: { machine: 5 } });
    expect(await services.progression.isManualDeloadActive(date('2026-11-18'))).toBe(false);
    expect(await services.data.getBackupStatus(date('2026-12-22'))).toEqual({
      lastExportAt: null,
      daysSince: null,
      reminder: null,
      newerSessions: false,
    });
  });

  it('AC-31: restaurar el respaldo de antes recupera las sesiones, el dolor, el plan y los ajustes', async () => {
    const { services, db } = await usedDevice();
    const before = await dump(db);
    const text = await exportText(services);
    await wipe(services);

    const preview = await services.data.previewImport(new File([text], 'gym-respaldo.json'));
    if (!preview.ok) throw new Error(preview.error.code);
    expect(await preview.value.commit()).toEqual({ ok: true, value: undefined });

    expect(await dump(db)).toStrictEqual(before);
  });

  it('AC-29: una sesión empezada con el diálogo abierto → no se borra nada', async () => {
    const { services, db } = await usedDevice();
    expect((await services.data.prepareWipe()).ok).toBe(true);
    const started = await services.training.startWorkout(date('2026-12-22'), {
      plannedFor: date('2026-12-23'),
    });
    if (!started.ok) throw new Error(started.error.code);
    const before = await dump(db);

    const result = await services.data.wipeAll();

    expect(!result.ok && result.error.code).toBe('data/workout-in-progress');
    expect(await dump(db)).toStrictEqual(before);
    expect(await db.table('dataMeta').count()).toBe(1);
  });
});
