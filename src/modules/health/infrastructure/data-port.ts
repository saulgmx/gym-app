import type { Dexie } from 'dexie';
import { err, ok, type DataPort, type ID } from '@/shared/kernel';
import { checkHealthBackup, describeHealthBackup } from '../domain/backup';
import type { HealthBackup, HealthSettings, PainEntry } from '../domain/types';
import { healthBackupSchema, healthBackupV1Schema } from './backup-schema';

// Health backup port (RN-HLT-21, contract decisions 16 and 21). Rows travel as stored.

const VERSION = 2;

/** Version 1 (up to v0.7.0) has no settings: it restores the default threshold (RN-HLT-21). */
const parse = (raw: unknown, fromVersion: number) => {
  if (fromVersion !== 1) return healthBackupSchema.safeParse(raw);
  const parsed = healthBackupV1Schema.safeParse(raw);
  return parsed.success
    ? { success: true as const, data: { ...parsed.data, settings: null } }
    : parsed;
};

export function createHealthDataPort(db: Dexie): DataPort<HealthBackup> {
  const painEntries = db.table<PainEntry, ID>('painEntries');
  // Looked up on each call: the migration tests use health over versions without this table.
  const settingsTable = () => db.table<HealthSettings, 'singleton'>('healthSettings');

  return {
    name: 'health',
    version: VERSION,
    order: 30,
    tables: [painEntries.name, 'healthSettings'],

    // (e) toArray reads by primary key: by id; its own read transaction, nested in data's.
    exportData: () =>
      db.transaction('r', [painEntries, settingsTable()], async () => ({
        painEntries: await painEntries.toArray(),
        settings: (await settingsTable().get('singleton')) ?? null,
      })),

    // Shape first, then the module's rules.
    validate(raw, fromVersion) {
      if (fromVersion !== 1 && fromVersion !== VERSION) {
        throw new Error(
          `Health backup version ${String(fromVersion)} has no migration (RN-HLT-21)`,
        );
      }
      const parsed = parse(raw, fromVersion);
      if (!parsed.success) {
        const issues = parsed.error.issues.map((i) => ({
          path: i.path.map(String).join('.'),
          code: i.code,
        }));
        return err({
          code: 'health/invalid-backup',
          message: `Health backup does not match the schema (${String(issues.length)} issues, RN-HLT-21)`,
          details: { rule: 'schema', issues },
        });
      }
      const rules = checkHealthBackup(parsed.data);
      return rules.ok ? ok(parsed.data) : rules;
    },

    describe: describeHealthBackup,

    current: () => Promise.resolve({}),

    // RN-DAT-07: without a row, the default threshold.
    initialData: () => ({ painEntries: [], settings: null }),

    importData: (data) =>
      db.transaction('rw', [painEntries, settingsTable()], async () => {
        await painEntries.clear();
        await painEntries.bulkAdd(data.painEntries);
        await settingsTable().clear();
        if (data.settings) await settingsTable().add(data.settings);
      }),
  };
}
