import type { DataApi } from '@/modules/data';
import { deliverFile } from './deliver';

/**
 * Exports the backup, hands it over and, unless the user cancelled the share sheet, records its
 * date (RN-DAT-06, spec 014 plan §6.4). If only the date fails, the backup is already in the
 * user's hands: the error is logged and the reminder stays.
 */
export async function downloadBackup(data: DataApi): Promise<void> {
  const { filename, blob, exportedAt } = await data.exportAll();
  const outcome = await deliverFile(new File([blob], filename, { type: 'application/json' }));
  if (outcome === 'cancelled') return;
  try {
    await data.recordExport(exportedAt);
  } catch (error) {
    console.error(error);
  }
}
