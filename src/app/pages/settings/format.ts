import type { BackupStatus, ImportPreview, WipeSummary } from '@/modules/data';
import type { PainThreshold } from '@/modules/health';
import type { ProgressionSteps } from '@/modules/progression';
import { localDateOf } from '@/shared/kernel';
import { formatMediumDate } from '../../format-date';

// Texts of the restore preview with singular and plural (spec 007 §6.2, §8 decision 14 (e), (f)),
// and of the last backup, the wipe dialog and the training rows (spec 014 §6).

const count = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

/** "2 sesiones · 15 series · 2 registros de dolor", or "Sin sesiones guardadas" (AC-16). */
export function formatPreviewCounts(
  preview: Pick<ImportPreview, 'completedWorkouts' | 'doneSets' | 'painEntries'>,
): string {
  if (preview.completedWorkouts === 0) return 'Sin sesiones guardadas';
  return [
    count(preview.completedWorkouts, 'sesión', 'sesiones'),
    count(preview.doneSets, 'serie', 'series'),
    count(preview.painEntries, 'registro de dolor', 'registros de dolor'),
  ].join(' · ');
}

/** What restoring replaces on this device (AC-14, AC-18). */
export function formatReplaceWarning(currentCompletedWorkouts: number): string {
  if (currentCompletedWorkouts === 0) {
    return 'Se reemplazarán el plan y los datos de este dispositivo. No se puede deshacer.';
  }
  const sessions = count(currentCompletedWorkouts, 'sesión guardada', 'sesiones guardadas');
  return `Se reemplazarán todos los datos de este dispositivo: ${sessions}, el plan y el dolor lumbar. No se puede deshacer.`;
}

const daysAgo = (days: number) =>
  days === 0 ? 'hoy' : days === 1 ? 'ayer' : `hace ${String(days)} días`;

/** "Último respaldo: 20 nov 2026 (hace 32 días)". The day is the one written in the Instant, as
 *  RN-DAT-06 counts it. */
export function formatLastBackup({ lastExportAt, daysSince }: BackupStatus): string {
  if (lastExportAt === null) return 'Último respaldo: ninguno en este teléfono.';
  const day = formatMediumDate(localDateOf(lastExportAt));
  return `Último respaldo: ${day} (${daysAgo(daysSince ?? 0)})`;
}

/** The backup line of the wipe dialog: what was done after it is lost (spec 014 AC-24). */
export function formatWipeBackup(status: BackupStatus): string {
  if (status.lastExportAt === null) return 'No has hecho un respaldo en este teléfono.';
  const line = `${formatLastBackup(status)}.`;
  return status.newerSessions ? `${line} Lo que hiciste después no está en él.` : line;
}

/** What wiping deletes (spec 014 AC-24). */
export function formatWipeSummary({ completedWorkouts, doneSets }: WipeSummary): string {
  const what =
    completedWorkouts === 0
      ? 'No tienes sesiones guardadas. Se borran tus ajustes.'
      : `Se borran ${count(completedWorkouts, 'sesión', 'sesiones')} con ${count(doneSets, 'serie', 'series')}, tu registro de dolor y tus ajustes.`;
  return `${what} El plan empieza de nuevo esta semana.`;
}

/** The two lines of "Incrementos de peso" (design-ajustes §1); at 320 px "kg" stays with its
 *  number. */
export function formatStepsSummary({
  incrementsKg: kg,
  assistanceStepKg,
}: ProgressionSteps): [string, string] {
  return [
    `Barra ${String(kg.barbell)} · Mancuernas ${String(kg.dumbbell)} · Máquina ${String(kg.machine)}`,
    `Polea ${String(kg.cable)} · Lastre ${String(kg.bodyweight)} · Asistencia ${String(assistanceStepKg)}\u00a0kg`,
  ];
}

/** "Más de 3 de 10": the value of "Umbral de dolor lumbar". */
export const formatThreshold = (threshold: PainThreshold) => `Más de ${String(threshold)} de 10`;

/** What the threshold does. Approved by the specialist on 2026-12-22 (spec 014 T26). */
export const formatThresholdText = (threshold: PainThreshold) =>
  `Con más de ${String(threshold)} de 10, la app baja la carga de los ejercicios de esa sesión. Si pasa en 2 sesiones seguidas, te avisa en Hoy y recomienda una descarga.`;
