import type { Dexie } from 'dexie';
import type { SettingsStore } from '../application/ports';
import type { HealthSettings } from '../domain/types';

// The only row of healthSettings (contract §2). The table is looked up on each call, as in
// createDexiePainRepository: the migration tests use health over versions that do not have it yet.
export function createSettingsRepository(db: Dexie): SettingsStore {
  const table = () => db.table<HealthSettings, 'singleton'>('healthSettings');
  return {
    get: async () => (await table().get('singleton')) ?? null,
    put: async (settings) => {
      await table().put(settings);
    },
  };
}
