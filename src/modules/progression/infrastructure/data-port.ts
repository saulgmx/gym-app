import type { Dexie } from 'dexie';
import type { DataPort } from '@/shared/kernel';
import type { ProgressionBackup } from '../domain/types';

// Progression backup port (RN-PRG-24, plan of spec 011 §6.2). Skeleton (T7).

export const createProgressionDataPort: (db: Dexie) => DataPort<ProgressionBackup> = () => {
  const notYet = () => {
    throw new Error('not implemented');
  };
  return {
    name: '',
    version: 0,
    order: 0,
    tables: [],
    exportData: notYet,
    validate: notYet,
    describe: notYet,
    current: notYet,
    importData: notYet,
  };
};
