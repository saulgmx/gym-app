import type { Dexie } from 'dexie';
import type { ProgressionSettings } from '../domain/types';

// The only row of progressionSettings (contract §2). An empty table is the same as a row without
// manualDeloadFrom. Each call opens its own transaction, or joins the one already open.

export interface SettingsRepository {
  readonly tableName: string;
  get(): Promise<ProgressionSettings | null>;
  /** Writes the whole row: deactivating rewrites it without the field (plan of spec 011 §6.2). */
  put(settings: ProgressionSettings): Promise<void>;
  /** Leaves exactly `settings`, or an empty table with null (RN-PRG-24). */
  replace(settings: ProgressionSettings | null): Promise<void>;
}

export function createSettingsRepository(db: Dexie): SettingsRepository {
  const table = db.table<ProgressionSettings, 'singleton'>('progressionSettings');
  return {
    tableName: table.name,
    get: async () => (await table.get('singleton')) ?? null,
    put: async (settings) => {
      await table.put(settings);
    },
    replace: (settings) =>
      db.transaction('rw', table, async () => {
        await table.clear();
        if (settings) await table.add(settings);
      }),
  };
}
