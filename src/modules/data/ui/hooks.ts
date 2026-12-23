import { useLiveQuery } from 'dexie-react-hooks';
import type { LocalDate } from '@/shared/kernel';
import type { DataApi } from '../application/service';
import type { BackupStatus } from '../domain/types';

// Spec 014 (docs/modules/data.md §5, AC-23): the last backup, for Ajustes and "Hoy". Keyed by
// `today`, so another day reads as loading. It does not throw: an error is logged and gives null,
// so each page hides this part and keeps working (plan §6.6). undefined = loading.
export function useBackupStatus(data: DataApi, today: LocalDate): BackupStatus | null | undefined {
  const keyed = useLiveQuery(async () => {
    try {
      return { key: today, value: await data.getBackupStatus(today) };
    } catch (error) {
      console.error(error);
      return { key: today, value: null };
    }
  }, [data, today]);
  return keyed?.key === today ? keyed.value : undefined;
}
