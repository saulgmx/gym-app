import type { Dexie } from 'dexie';
import { err, ok, type DataPort } from '@/shared/kernel';
import type { ProgressionBackup, ProgressionError } from '../domain/types';
import { progressionBackupSchema } from './backup-schema';
import { createSettingsRepository } from './settings-repository';

// Progression backup port (RN-PRG-24, plan of spec 011 §6.2). The row travels as stored.

const VERSION = 1;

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

    // Only version 1 exists; data rejects newer ones before (RN-DAT-02 step 3).
    validate(raw, fromVersion) {
      if (fromVersion !== VERSION) {
        throw new Error(
          `Progression backup version ${String(fromVersion)} has no migration (RN-PRG-24)`,
        );
      }
      const parsed = progressionBackupSchema.safeParse(raw);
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

    importData: (data) => settings.replace(data.settings),
  };
}
