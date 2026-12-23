import type { StepName } from '@/modules/progression';

// Texts of Ajustes (spec 007 §6.1 and §8 decision 16). Page texts live in app, as in the history.

export const SETTINGS_TEXTS = {
  title: 'Ajustes',
  backup: 'Respaldo',
  backupText:
    'Tus datos solo están en este teléfono. Descarga un respaldo de vez en cuando y guárdalo en Archivos, iCloud o tu correo.',
  download: 'Descargar respaldo',
  preparing: 'Preparando respaldo…',
  restore: 'Restaurar respaldo',
  checking: 'Revisando…',
  restored: 'Respaldo restaurado.',
  // Series CSV (spec 008 §6.1, plan §6.6)
  csvText: 'Para abrir tus series en una hoja de cálculo.',
  exportCsv: 'Exportar series (CSV)',
  preparingCsv: 'Preparando CSV…',
  // Preview (spec §6.2, AC-14 to AC-18)
  previewTitle: '¿Restaurar este respaldo?',
  inProgress: 'Incluye una sesión en curso.',
  replace: 'Reemplazar mis datos',
  restoring: 'Restaurando…',
  cancel: 'Cancelar',
  // Training (spec 014 §6, design-ajustes §1 to §3)
  training: 'Entrenamiento',
  steps: 'Incrementos de peso',
  stepsText:
    'Cuánto sube o baja la app cada vez que sugiere un peso. Pon el paso que tiene tu gimnasio. Las mancuernas de menos de 10 kg van de 1 en 1.',
  threshold: 'Umbral de dolor lumbar',
  // Approved unchanged by the specialist on 2026-12-22, with formatThresholdText (spec 014 T26).
  thresholdMax: 'El máximo es 3. Un número menor es más cauteloso.',
  thresholdBands: 'Los mensajes que ves al cerrar la sesión no cambian con este número.',
  done: 'Listo',
  // Wipe (spec 014 §6, design-ajustes §1 and §5)
  wipe: 'Borrar datos',
  wipeText:
    'Borra tus sesiones, tu registro de dolor y tus ajustes de este teléfono. La app queda como recién instalada.',
  wipeAll: 'Borrar todos los datos',
  wipeTitle: '¿Borrar todos los datos?',
  downloadFirst: 'Descargar respaldo antes',
  noUndo: 'No se puede deshacer.',
  wipeConfirm: 'Borrar todo',
  wiping: 'Borrando…',
  wiped: 'Datos borrados. El plan empieza de nuevo esta semana.',
  notice: 'Aviso',
  // Validated unchanged by the specialist on 2026-11-20, with the health texts (spec 005 T24).
  noticeText:
    'Esta app no es un dispositivo médico. Los avisos sobre el dolor lumbar son orientativos y no sustituyen la valoración de tu traumatólogo o fisioterapeuta.',
} as const;

/** "Respaldo del 19 de noviembre de 2026, 22:30". */
export const formatExportedAt = (when: string) => `Respaldo del ${when}`;

/** "Plan: empieza el lunes 16 de noviembre de 2026". */
export const formatPlanStart = (day: string) => `Plan: empieza el ${day}`;

/** The rows of "Incrementos de peso", in order (design-ajustes §2). */
export const STEP_ROWS: readonly { step: StepName; name: string; hint?: string }[] = [
  { step: 'barbell', name: 'Barra' },
  { step: 'dumbbell', name: 'Mancuernas', hint: 'Desde 10 kg' },
  { step: 'machine', name: 'Máquina' },
  { step: 'cable', name: 'Polea' },
  { step: 'bodyweight', name: 'Lastre', hint: 'Dominadas y fondos' },
  { step: 'assistance', name: 'Asistencia', hint: 'Dominadas y fondos' },
];
