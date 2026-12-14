import type { Dexie } from 'dexie';
import type { SettingsStore } from '../application/ports';
import type { ProgressionSettings } from '../domain/types';

// The only row of progressionSettings (contract §2). An empty table is the same as a row without
// manualDeloadFrom. Each call opens its own transaction, or joins the one already open.

export interface SettingsRepository extends SettingsStore {
  readonly tableName: string;
  /** Leaves exactly `settings`, or an empty table with null (RN-PRG-24). */
  replace(settings: ProgressionSettings | null): Promise<void>;
}

export function createSettingsRepository(db: Dexie): SettingsRepository {
  const table = db.table<ProgressionSettings, 'singleton'>('progressionSettings');
  return {
    tableName: table.name,
    get: async () => (await table.get('singleton')) ?? null,
    // Activating and ending write the whole row: ending rewrites it without the field, so the
    // settings of spec 014 stay (plan of spec 011 §6.2).
    update: (decide) =>
      db.transaction('rw', table, async () => {
        const { write, result } = decide((await table.get('singleton')) ?? null);
        if (write) await table.put(write);
        return result;
      }),
    replace: (settings) =>
      db.transaction('rw', table, async () => {
        await table.clear();
        if (settings) await table.add(settings);
      }),
  };
}
