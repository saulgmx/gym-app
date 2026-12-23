import {
  compareInstants,
  daysBetween,
  localDateOf,
  type Instant,
  type LocalDate,
  type LocalFacts,
} from '@/shared/kernel';
import type { BackupStatus } from './types';

// RN-DAT-06 (data.md §6 "Detalle del recordatorio", spec 014 plan §7): when to remind of a backup.

const REMINDER_DAYS = 30; // more than this many calendar days

export function backupStatus(
  lastExportAt: Instant | null,
  { firstCompletedDate = null, lastFinishedAt = null }: LocalFacts,
  today: LocalDate,
): BackupStatus {
  if (lastExportAt === null) {
    const overdue =
      firstCompletedDate !== null && daysBetween(firstCompletedDate, today) > REMINDER_DAYS;
    return {
      lastExportAt,
      daysSince: null,
      reminder: overdue ? 'never' : null,
      newerSessions: false,
    };
  }
  // (q) the day written in the Instant; (r) a future one (the clock was moved) counts as today.
  const daysSince = Math.max(0, daysBetween(localDateOf(lastExportAt), today));
  return {
    lastExportAt,
    daysSince,
    reminder: daysSince > REMINDER_DAYS ? 'overdue' : null,
    newerSessions: lastFinishedAt !== null && compareInstants(lastFinishedAt, lastExportAt) > 0,
  };
}
