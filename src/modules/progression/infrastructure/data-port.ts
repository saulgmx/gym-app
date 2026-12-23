import type { Dexie } from 'dexie';
import { err, ok, type DataPort } from '@/shared/kernel';
import type { ProgressionBackup, ProgressionError } from '../domain/types';
import { progressionBackupSchema, progressionBackupV1Schema } from './backup-schema';
import { createSettingsRepository } from './settings-repository';

// Progression backup port (RN-PRG-24, plans of spec 011 §6.2 and spec 014 §4). The row travels as
// stored: the manual deload and, since version 2, the steps.

const VERSION = 2;

export function createProgressionDataPort(db: Dexie): DataPort<ProgressionBackup> {
  const settings = createSettingsRepository(db);

  return {
    name: 'progression',
    version: VERSION,
    order: 35,
    tables: [settings.tableName],
    // RN-DAT-02: a backup from before spec 011 has no manual deload (AC-25).
    missingData: { settings: null },

    // Its own read transaction, nested in data's.
    exportData: () =>
      db.transaction('r', settings.tableName, async () => ({ settings: await settings.get() })),

    // Version 1 needs no migration: a row without steps is one with DEFAULT_STEPS. data rejects
    // newer versions before (RN-DAT-02 step 3).
    validate(raw, fromVersion) {
      if (fromVersion !== 1 && fromVersion !== VERSION) {
        throw new Error(
          `Progression backup version ${String(fromVersion)} has no migration (RN-PRG-24)`,
        );
      }
      const schema = fromVersion === 1 ? progressionBackupV1Schema : progressionBackupSchema;
      const parsed = schema.safeParse(raw);
      if (parsed.success) return ok(parsed.data);
      const issues = parsed.error.issues.map((i) => ({
        path: i.path.map(String).join('.'),
        code: i.code,
      }));
      return err<ProgressionError>({
        code: 'progression/invalid-backup',
        message: `Progression backup does not match the schema (${String(issues.length)} issues, RN-PRG-24)`,
        details: { rule: 'schema', issues },
      });
    },

    // The preview does not show the deload (P-7).
    describe: () => ({ facts: {}, provides: {}, requires: {} }),

    current: () => Promise.resolve({}),

    // RN-DAT-07: without a row, DEFAULT_STEPS and no manual deload.
    initialData: () => ({ settings: null }),

    importData: (data) => settings.replace(data.settings),
  };
}
