import 'fake-indexeddb/auto';
import { renderHook, waitFor } from '@testing-library/react';
import { Dexie } from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fixedClock, ok, type DataPort, type Instant, type LocalDate } from '@/shared/kernel';
import { createData, dataStores, useBackupStatus, type DataApi } from '..';

// useBackupStatus over the real data module and IndexedDB in memory (RN-DAT-06, spec 014 AC-23).

const today = '2026-12-22' as LocalDate;
let db: Dexie;
let data: DataApi;

const port: DataPort<null> = {
  name: 'training',
  version: 1,
  order: 20,
  tables: ['rows'],
  exportData: () => Promise.resolve(null),
  validate: () => ok(null),
  describe: () => ({ facts: {}, provides: {}, requires: {} }),
  current: () => Promise.resolve({ firstCompletedDate: '2026-11-01' as LocalDate }),
  importData: () => Promise.resolve(),
};

beforeEach(() => {
  db = new Dexie(crypto.randomUUID());
  db.version(1).stores({ rows: 'id', ...dataStores });
  data = createData({ db, clock: fixedClock('2026-12-22T09:00:00-06:00') });
  data.registerDataPort(port);
});

afterEach(async () => {
  vi.restoreAllMocks();
  db.close();
  await Dexie.delete(db.name);
});

describe('useBackupStatus (RN-DAT-06)', () => {
  it('undefined en el primer render; se actualiza solo al registrar un respaldo', async () => {
    const { result } = renderHook(() => useBackupStatus(data, today));
    expect(result.current).toBeUndefined();
    await waitFor(() => {
      expect(result.current).toMatchObject({ lastExportAt: null, reminder: 'never' });
    });

    await data.recordExport('2026-12-22T09:00:00-06:00' as Instant);

    await waitFor(() => {
      expect(result.current).toMatchObject({ daysSince: 0, reminder: null });
    });
  });

  it('con otro día, undefined hasta tener el suyo (clave today)', async () => {
    await data.recordExport('2026-12-20T09:00:00-06:00' as Instant);
    const { result, rerender } = renderHook(({ day }) => useBackupStatus(data, day), {
      initialProps: { day: today },
    });
    await waitFor(() => {
      expect(result.current?.daysSince).toBe(2);
    });

    rerender({ day: '2026-12-23' as LocalDate });

    expect(result.current).toBeUndefined();
    await waitFor(() => {
      expect(result.current?.daysSince).toBe(3);
    });
  });

  it('AC-23: un error se registra con console.error y da null, sin lanzar', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const boom = new Error('disk failure');
    const failing: DataApi = { ...data, getBackupStatus: () => Promise.reject(boom) };

    const { result } = renderHook(() => useBackupStatus(failing, today));

    await waitFor(() => {
      expect(result.current).toBeNull();
    });
    expect(error).toHaveBeenCalledWith(boom);
  });
});
