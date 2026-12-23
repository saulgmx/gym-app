import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackupStatus } from '@/modules/data';
import type { ProgressionSteps } from '@/modules/progression';
import type { Instant, LocalDate } from '@/shared/kernel';
import {
  formatDateRangeLong,
  formatInstantLong,
  formatMediumDate,
  formatWeekdayDateLong,
} from '../format-date';
import {
  formatLastBackup,
  formatPreviewCounts,
  formatReplaceWarning,
  formatStepsSummary,
  formatThreshold,
  formatThresholdText,
  formatWipeBackup,
  formatWipeSummary,
} from '../pages/settings/format';

// Spec 007 §6.2 and §8 decision 14: the texts of the restore preview (AC-14, AC-16, AC-18).

const date = (s: string) => s as LocalDate;
const instant = (s: string) => s as Instant;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('formatInstantLong', () => {
  it('AC-14: "19 de noviembre de 2026, 22:30" en la hora del dispositivo (14 (a), (b))', () => {
    vi.stubEnv('TZ', 'America/Mexico_City');
    expect(formatInstantLong(instant('2026-11-19T22:30:00-06:00'))).toBe(
      '19 de noviembre de 2026, 22:30',
    );
    expect(formatInstantLong(instant('2026-11-20T04:30:00Z'))).toBe(
      '19 de noviembre de 2026, 22:30',
    );
  });

  it('14 (b): un respaldo hecho en otra zona se lee en la hora de este dispositivo', () => {
    vi.stubEnv('TZ', 'Europe/Madrid');
    expect(formatInstantLong(instant('2026-11-19T22:30:00-06:00'))).toBe(
      '20 de noviembre de 2026, 5:30',
    );
  });

  it('14 (a): la hora en 24 h sin cero inicial y los minutos con dos cifras', () => {
    vi.stubEnv('TZ', 'America/Mexico_City');
    expect(formatInstantLong(instant('2026-11-19T08:05:00-06:00'))).toBe(
      '19 de noviembre de 2026, 8:05',
    );
    expect(formatInstantLong(instant('2026-11-19T00:00:00-06:00'))).toBe(
      '19 de noviembre de 2026, 0:00',
    );
  });
});

describe('formatWeekdayDateLong', () => {
  it('AC-14: "lunes 16 de noviembre de 2026", en minúscula y sin depender de la zona', () => {
    vi.stubEnv('TZ', 'Pacific/Honolulu');
    expect(formatWeekdayDateLong(date('2026-11-16'))).toBe('lunes 16 de noviembre de 2026');
  });
});

describe('formatDateRangeLong', () => {
  it('AC-14: en el mismo mes, "Del 16 al 18 de noviembre de 2026"', () => {
    expect(formatDateRangeLong(date('2026-11-16'), date('2026-11-18'))).toBe(
      'Del 16 al 18 de noviembre de 2026',
    );
  });

  it('14 (d): entre meses, el año solo al final', () => {
    expect(formatDateRangeLong(date('2026-11-30'), date('2026-12-06'))).toBe(
      'Del 30 de noviembre al 6 de diciembre de 2026',
    );
  });

  it('14 (d): entre años, el año en las dos partes', () => {
    expect(formatDateRangeLong(date('2026-12-28'), date('2027-01-03'))).toBe(
      'Del 28 de diciembre de 2026 al 3 de enero de 2027',
    );
  });

  it('14 (d): el mismo mes de dos años distintos no se confunde con el mismo mes', () => {
    expect(formatDateRangeLong(date('2026-11-16'), date('2027-11-18'))).toBe(
      'Del 16 de noviembre de 2026 al 18 de noviembre de 2027',
    );
  });

  it('14 (c): un solo día, "El 16 de noviembre de 2026"', () => {
    expect(formatDateRangeLong(date('2026-11-16'), date('2026-11-16'))).toBe(
      'El 16 de noviembre de 2026',
    );
  });

  it('14 (b): no depende de la zona del dispositivo', () => {
    vi.stubEnv('TZ', 'Pacific/Honolulu');
    expect(formatDateRangeLong(date('2026-11-16'), date('2026-11-18'))).toBe(
      'Del 16 al 18 de noviembre de 2026',
    );
  });
});

describe('formatPreviewCounts', () => {
  it('AC-14: "2 sesiones · 15 series · 2 registros de dolor"', () => {
    expect(formatPreviewCounts({ completedWorkouts: 2, doneSets: 15, painEntries: 2 })).toBe(
      '2 sesiones · 15 series · 2 registros de dolor',
    );
  });

  it('14 (e): en singular con 1', () => {
    expect(formatPreviewCounts({ completedWorkouts: 1, doneSets: 1, painEntries: 1 })).toBe(
      '1 sesión · 1 serie · 1 registro de dolor',
    );
  });

  it('14 (e): en plural con 0', () => {
    expect(formatPreviewCounts({ completedWorkouts: 1, doneSets: 0, painEntries: 0 })).toBe(
      '1 sesión · 0 series · 0 registros de dolor',
    );
  });

  it('AC-16: sin sesiones guardadas, solo "Sin sesiones guardadas"', () => {
    expect(formatPreviewCounts({ completedWorkouts: 0, doneSets: 0, painEntries: 0 })).toBe(
      'Sin sesiones guardadas',
    );
  });
});

describe('formatReplaceWarning', () => {
  it('AC-14: con sesiones en el dispositivo, cuántas se reemplazan', () => {
    expect(formatReplaceWarning(3)).toBe(
      'Se reemplazarán todos los datos de este dispositivo: 3 sesiones guardadas, el plan y el dolor lumbar. No se puede deshacer.',
    );
  });

  it('14 (f): "1 sesión guardada" en singular', () => {
    expect(formatReplaceWarning(1)).toBe(
      'Se reemplazarán todos los datos de este dispositivo: 1 sesión guardada, el plan y el dolor lumbar. No se puede deshacer.',
    );
  });

  it('AC-18: sin sesiones en el dispositivo', () => {
    expect(formatReplaceWarning(0)).toBe(
      'Se reemplazarán el plan y los datos de este dispositivo. No se puede deshacer.',
    );
  });
});

// Spec 014 §6 (T15): the last backup, the figures of the wipe dialog and the values of the rows.

const backup = (over: Partial<BackupStatus> = {}): BackupStatus => ({
  lastExportAt: instant('2026-11-20T21:00:00-06:00'),
  daysSince: 32,
  reminder: 'overdue',
  newerSessions: false,
  ...over,
});
const NEVER = backup({ lastExportAt: null, daysSince: null, reminder: null });

describe('formatMediumDate', () => {
  it('spec 014: "20 nov 2026", con año y sin depender de la zona', () => {
    vi.stubEnv('TZ', 'Pacific/Honolulu');
    expect(formatMediumDate(date('2026-11-20'))).toBe('20 nov 2026');
    expect(formatMediumDate(date('2027-01-04'))).toBe('4 ene 2027');
  });
});

describe('formatLastBackup', () => {
  it('spec 014 AC-19: "(hoy)", "(ayer)" y "(hace N días)"', () => {
    const at = (day: string, daysSince: number) =>
      formatLastBackup(backup({ lastExportAt: instant(`${day}T09:00:00-06:00`), daysSince }));
    expect(at('2026-12-22', 0)).toBe('Último respaldo: 22 dic 2026 (hoy)');
    expect(at('2026-12-21', 1)).toBe('Último respaldo: 21 dic 2026 (ayer)');
    expect(at('2026-12-20', 2)).toBe('Último respaldo: 20 dic 2026 (hace 2 días)');
    expect(at('2026-11-20', 32)).toBe('Último respaldo: 20 nov 2026 (hace 32 días)');
  });

  it('RN-DAT-06 (q): el día es el escrito en la fecha, no el de la zona del dispositivo', () => {
    vi.stubEnv('TZ', 'Europe/Madrid'); // there it is already the 21st
    expect(formatLastBackup(backup())).toBe('Último respaldo: 20 nov 2026 (hace 32 días)');
  });

  it('spec 014 §6: sin respaldo, habla de este teléfono', () => {
    expect(formatLastBackup(NEVER)).toBe('Último respaldo: ninguno en este teléfono.');
  });
});

describe('formatWipeBackup', () => {
  it('spec 014 AC-24: avisa de lo hecho después solo si se cerró una sesión después', () => {
    expect(formatWipeBackup(backup({ newerSessions: true }))).toBe(
      'Último respaldo: 20 nov 2026 (hace 32 días). Lo que hiciste después no está en él.',
    );
    expect(formatWipeBackup(backup())).toBe('Último respaldo: 20 nov 2026 (hace 32 días).');
  });

  it('spec 014 §6: sin respaldo', () => {
    expect(formatWipeBackup(NEVER)).toBe('No has hecho un respaldo en este teléfono.');
  });
});

describe('formatWipeSummary', () => {
  it('spec 014 AC-24: "18 sesiones con 312 series"', () => {
    expect(formatWipeSummary({ completedWorkouts: 18, doneSets: 312 })).toBe(
      'Se borran 18 sesiones con 312 series, tu registro de dolor y tus ajustes. El plan empieza de nuevo esta semana.',
    );
  });

  it('spec 014 §6: en singular, "1 sesión con 1 serie"', () => {
    expect(formatWipeSummary({ completedWorkouts: 1, doneSets: 1 })).toBe(
      'Se borran 1 sesión con 1 serie, tu registro de dolor y tus ajustes. El plan empieza de nuevo esta semana.',
    );
  });

  it('spec 014 §7: sin sesiones cerradas', () => {
    expect(formatWipeSummary({ completedWorkouts: 0, doneSets: 0 })).toBe(
      'No tienes sesiones guardadas. Se borran tus ajustes. El plan empieza de nuevo esta semana.',
    );
  });
});

describe('formatStepsSummary y el umbral', () => {
  it('design-ajustes §1: los seis pasos en dos líneas, cada uno con su valor', () => {
    const steps: ProgressionSteps = {
      incrementsKg: { barbell: 1, dumbbell: 1.25, machine: 2, cable: 2.5, bodyweight: 5 },
      assistanceStepKg: 10,
    };
    expect(formatStepsSummary(steps)).toEqual([
      'Barra 1 · Mancuernas 1.25 · Máquina 2',
      'Polea 2.5 · Lastre 5 · Asistencia 10\u00a0kg',
    ]);
  });

  it('design-ajustes §1 y §3: el umbral en la fila y en el texto de la hoja', () => {
    expect(formatThreshold(3)).toBe('Más de 3 de 10');
    expect(formatThresholdText(1)).toBe(
      'Con más de 1 de 10, la app baja la carga de los ejercicios de esa sesión. Si pasa en 2 sesiones seguidas, te avisa en Hoy y recomienda una descarga.',
    );
  });
});
