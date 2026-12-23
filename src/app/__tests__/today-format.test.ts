import { describe, expect, it } from 'vitest';
import type { DeloadStatus, Suggestion } from '@/modules/progression';
import type { ID, Instant, LocalDate } from '@/shared/kernel';
import { formatLongDate, formatShortDateTitle, formatWeekday } from '../format-date';
import {
  END_DELOAD_DIALOG,
  formatBackupNotice,
  formatCurrent,
  formatDeloadNotice,
  formatItemsDone,
  formatStartDeloadDialog,
  formatRiseValue,
  formatRemaining,
  formatSessionSummary,
  formatTrainedToday,
  formatWeekSessions,
} from '../pages/today/format';
import { formatElapsed } from '../format-time';

// Texts of "Hoy" (spec 003 plan §6.7). Expected values computed with Node (Node 24, Intl es, ICU 78.3).

const date = (s: string) => s as LocalDate;

describe('formatShortDateTitle', () => {
  it('AC-1: "Miércoles 18 nov", con mayúscula inicial y sin punto en el mes', () => {
    expect(formatShortDateTitle(date('2026-11-18'))).toBe('Miércoles 18 nov');
    expect(formatShortDateTitle(date('2026-11-16'))).toBe('Lunes 16 nov');
  });

  // Node prints the short month without a period; the period of Safari ("nov.") is checked in
  // format-date-period.test.ts, which makes Intl write it.
  it('otros meses, incluido "sept"', () => {
    expect(formatShortDateTitle(date('2027-02-22'))).toBe('Lunes 22 feb');
    expect(formatShortDateTitle(date('2026-12-31'))).toBe('Jueves 31 dic');
    expect(formatShortDateTitle(date('2027-09-06'))).toBe('Lunes 6 sept');
  });
});

// Spec 005b plan §6.5: the weekday alone, in lower case, for "Full body A del viernes".
describe('formatWeekday', () => {
  it('spec 005b AC-9: los siete días en minúsculas, con acento en miércoles y sábado', () => {
    expect(
      ['16', '17', '18', '19', '20', '21', '22'].map((d) => formatWeekday(date(`2026-11-${d}`))),
    ).toEqual(['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']);
  });
});

// formatLongDate now builds on formatWeekday; it had no direct test until spec 005b.
describe('formatLongDate', () => {
  it('"lunes 16 de noviembre", sin coma tras el día', () => {
    expect(formatLongDate(date('2026-11-16'))).toBe('lunes 16 de noviembre');
    expect(formatLongDate(date('2026-11-18'))).toBe('miércoles 18 de noviembre');
  });
});

describe('formatTrainedToday (spec 005b §6.1)', () => {
  it('AC-9: la sesión ya cerrada hoy y el día del plan al que pertenece', () => {
    expect(formatTrainedToday('Full body A', date('2026-11-20'))).toBe(
      'Ya entrenaste hoy (Full body A del viernes).',
    );
  });

  it('AC-10: un día del plan ya pasado, con acento', () => {
    expect(formatTrainedToday('Full body B', date('2026-11-18'))).toBe(
      'Ya entrenaste hoy (Full body B del miércoles).',
    );
    expect(formatTrainedToday('Torso A', date('2026-11-21'))).toBe(
      'Ya entrenaste hoy (Torso A del sábado).',
    );
  });
});

describe('formatSessionSummary', () => {
  it('AC-1, AC-6: ejercicios y minutos redondeados con RN-PLN-27', () => {
    expect(formatSessionSummary(7, 2880)).toBe('7 ejercicios · ~50 min');
    expect(formatSessionSummary(7, 3270)).toBe('7 ejercicios · ~55 min');
    expect(formatSessionSummary(7, 4485)).toBe('7 ejercicios · ~75 min');
  });

  it('un ejercicio, en singular; el mínimo de 5 min', () => {
    expect(formatSessionSummary(1, 60)).toBe('1 ejercicio · ~5 min');
  });
});

describe('formatItemsDone', () => {
  it('AC-16, AC-20, AC-21: "N de M ejercicios hechos"', () => {
    expect(formatItemsDone(1, 7)).toBe('1 de 7 ejercicios hechos');
    expect(formatItemsDone(7, 7)).toBe('7 de 7 ejercicios hechos');
    expect(formatItemsDone(0, 7)).toBe('0 de 7 ejercicios hechos');
  });

  it('con un solo ejercicio, en singular', () => {
    expect(formatItemsDone(0, 1)).toBe('0 de 1 ejercicio hecho');
  });
});

describe('formatRemaining', () => {
  it('AC-16, AC-21: "Faltan ~X min" con el redondeo de RN-PLN-27', () => {
    expect(formatRemaining(1605)).toBe('Faltan ~25 min');
    expect(formatRemaining(2280)).toBe('Faltan ~40 min');
    expect(formatRemaining(60)).toBe('Faltan ~5 min');
  });
});

describe('formatCurrent', () => {
  it('AC-16: "Vas en: <ejercicio> · serie N"', () => {
    expect(formatCurrent('Press de banca con barra', 2)).toBe(
      'Vas en: Press de banca con barra · serie 2',
    );
  });
});

describe('formatWeekSessions', () => {
  it('AC-10: "N de M sesiones"', () => {
    expect(formatWeekSessions(0, 3)).toBe('0 de 3 sesiones');
  });

  it('con una sola sesión, en singular', () => {
    expect(formatWeekSessions(0, 1)).toBe('0 de 1 sesión');
  });

  it('con cero, en plural', () => {
    expect(formatWeekSessions(0, 0)).toBe('0 de 0 sesiones');
  });
});

describe('formatElapsed', () => {
  it('AC-17: m:ss bajo una hora', () => {
    expect(formatElapsed(1122)).toBe('18:42');
    expect(formatElapsed(1123)).toBe('18:43');
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(59)).toBe('0:59');
    expect(formatElapsed(60)).toBe('1:00');
    expect(formatElapsed(3599)).toBe('59:59');
  });

  it('AC-17: h:mm:ss desde una hora, sin límite de horas', () => {
    expect(formatElapsed(3600)).toBe('1:00:00');
    expect(formatElapsed(3912)).toBe('1:05:12');
    expect(formatElapsed(90061)).toBe('25:01:01');
  });

  it('AC-17: descarta las fracciones de segundo', () => {
    expect(formatElapsed(5.9)).toBe('0:05');
    expect(formatElapsed(599.9)).toBe('9:59');
  });

  it('AC-17: un valor negativo (el reloj fue hacia atrás) es "0:00"', () => {
    expect(formatElapsed(-5)).toBe('0:00');
    expect(formatElapsed(-0.5)).toBe('0:00');
  });
});

// "Hoy subes" (spec 010 §6.3, plan §6.4, T17): the target of an increase or add_rep.
describe('formatRiseValue', () => {
  const rise = (
    kind: 'increase' | 'add_rep',
    targetWeightKg: number | null,
    targetReps: [number, number] | null = null,
  ): Suggestion => ({
    exerciseId: 'x' as ID,
    kind,
    targetWeightKg,
    targetReps,
    targetRir: null,
    message: '',
    headline: '',
    detail: null,
    reason: { basedOnWorkoutId: null, ruleId: 'RN-PRG-06' },
    computedAt: '2026-12-13T10:00:00.000-06:00' as Instant,
  });
  const barbell = { equipment: 'barbell', metric: 'weight' } as const;
  const machine = { equipment: 'machine', metric: 'weight' } as const;
  const pullUp = { equipment: 'bodyweight', metric: 'weight' } as const;
  const deadBug = { equipment: 'bodyweight', metric: 'reps' } as const;
  const plank = { equipment: 'bodyweight', metric: 'time' } as const;

  it('AC-21: el peso objetivo, "62.5 kg", sin ceros de más', () => {
    expect(formatRiseValue(rise('increase', 62.5), barbell)).toBe('62.5 kg');
    expect(formatRiseValue(rise('increase', 105), machine)).toBe('105 kg');
    expect(formatRiseValue(rise('increase', 22.25), barbell)).toBe('22.25 kg');
  });

  it('AC-24: asistencia, "Asist. 5 kg"; en 0, "Sin asistencia"; con lastre, "Lastre 2.5 kg"', () => {
    expect(formatRiseValue(rise('increase', -5), pullUp)).toBe('Asist. 5 kg');
    expect(formatRiseValue(rise('increase', -12.5), pullUp)).toBe('Asist. 12.5 kg');
    expect(formatRiseValue(rise('increase', 0), pullUp)).toBe('Sin asistencia');
    expect(formatRiseValue(rise('increase', 2.5), pullUp)).toBe('Lastre 2.5 kg');
  });

  it('AC-21: add_rep en reps, "9 reps"; en tiempo, "45 s" (de targetReps[0])', () => {
    expect(formatRiseValue(rise('add_rep', null, [9, 9]), deadBug)).toBe('9 reps');
    expect(formatRiseValue(rise('add_rep', null, [45, 45]), plank)).toBe('45 s');
  });

  it('sin el objetivo que pide la métrica no hay valor (null): la fila no se pinta', () => {
    expect(formatRiseValue(rise('increase', null), barbell)).toBeNull();
    expect(formatRiseValue(rise('add_rep', null, null), deadBug)).toBeNull();
  });
});

// Spec 011 §6.1 and §6.3 (T15): the deload notice of "Hoy" and its dialogs.
describe('formatDeloadNotice (spec 011 §6.1)', () => {
  const status = (over: Partial<DeloadStatus>): DeloadStatus => ({
    active: false,
    activeReasons: [],
    recommended: false,
    recommendedReasons: [],
    manual: null,
    ...over,
  });
  const start = { action: 'start', actionLabel: 'Empezar descarga' } as const;
  const end = { action: 'end', actionLabel: 'Terminar descarga' } as const;

  it('AC-5: recomendado por estancamiento', () => {
    expect(
      formatDeloadNotice(status({ recommended: true, recommendedReasons: ['stalled_3_weeks'] })),
    ).toEqual({
      ...start,
      message:
        'Llevas 3 semanas sin progresar en los ejercicios principales. Una semana de descarga te ayuda a recuperarte.',
    });
  });

  it('AC-13: recomendado por dolor', () => {
    expect(
      formatDeloadNotice(status({ recommended: true, recommendedReasons: ['pain_2_sessions'] })),
    ).toEqual({
      ...start,
      message:
        'Tu espalda pasó tu umbral en las 2 últimas sesiones. Una semana de descarga baja la carga mientras mejora.',
    });
  });

  it('AC-15: recomendado por las dos causas, un solo texto que nombra las dos', () => {
    expect(
      formatDeloadNotice(
        status({ recommended: true, recommendedReasons: ['stalled_3_weeks', 'pain_2_sessions'] }),
      ),
    ).toEqual({
      ...start,
      message:
        'Llevas 3 semanas sin progresar y tu espalda pasó tu umbral en las 2 últimas sesiones. Una semana de descarga te ayuda a recuperarte.',
    });
  });

  it('AC-16: deload manual vigente, hasta su último día (to, no from)', () => {
    expect(
      formatDeloadNotice(
        status({
          active: true,
          activeReasons: ['manual'],
          manual: { from: date('2027-02-01'), to: date('2027-02-07'), state: 'current' },
        }),
      ),
    ).toEqual({
      ...end,
      message:
        'Descarga hasta el domingo 7 de febrero: la mitad de las series, el mismo peso y RIR 4.',
    });
  });

  it('spec §7: deload manual programado, del primer al último día', () => {
    expect(
      formatDeloadNotice(
        status({ manual: { from: date('2027-02-08'), to: date('2027-02-14'), state: 'upcoming' } }),
      ),
    ).toEqual({ ...end, message: 'Descarga programada del lunes 8 al domingo 14 de febrero.' });
  });

  it('spec §6.1: programado entre dos meses, con el mes en las dos partes', () => {
    expect(
      formatDeloadNotice(
        status({ manual: { from: date('2027-01-29'), to: date('2027-02-04'), state: 'upcoming' } }),
      ),
    ).toEqual({
      ...end,
      message: 'Descarga programada del viernes 29 de enero al jueves 4 de febrero.',
    });
  });

  it('AC-4: semana de deload del plan sin deload manual → sin aviso', () => {
    expect(formatDeloadNotice(status({ active: true, activeReasons: ['scheduled'] }))).toBeNull();
  });

  it('spec §6.1: semana del plan con un deload manual vigente → el aviso del manual, para terminarlo', () => {
    expect(
      formatDeloadNotice(
        status({
          active: true,
          activeReasons: ['scheduled', 'manual'],
          manual: { from: date('2027-04-10'), to: date('2027-04-16'), state: 'current' },
        }),
      ),
    ).toEqual({
      ...end,
      message:
        'Descarga hasta el viernes 16 de abril: la mitad de las series, el mismo peso y RIR 4.',
    });
  });

  it('sin deload ni recomendación → sin aviso', () => {
    expect(formatDeloadNotice(status({}))).toBeNull();
  });
});

describe('diálogos del deload (spec 011 §6.3)', () => {
  it('AC-16: activar, con el último día del deload', () => {
    expect(formatStartDeloadDialog(date('2027-02-07'))).toEqual({
      title: '¿Empezar una semana de descarga?',
      message:
        'Hasta el domingo 7 de febrero, cada sesión tendrá la mitad de las series, con el mismo peso y RIR 4. Puedes terminarla antes.',
      confirmLabel: 'Empezar descarga',
      cancelLabel: 'Cancelar',
    });
  });

  it('AC-20: terminar', () => {
    expect(END_DELOAD_DIALOG).toEqual({
      title: '¿Terminar la descarga?',
      message: 'Las sesiones vuelven a las series y al RIR del plan desde hoy.',
      confirmLabel: 'Terminar descarga',
      cancelLabel: 'Seguir con la descarga',
    });
  });
});

// Spec 014 §6 (T15): the backup reminder of "Hoy".
describe('formatBackupNotice', () => {
  const status = (reminder: 'overdue' | 'never' | null, lastExportAt: string | null) => ({
    reminder,
    lastExportAt: lastExportAt as Instant | null,
    daysSince: null,
    newerSessions: false,
  });

  it('AC-16, AC-17: el texto con la fecha y el de "nunca"', () => {
    expect(
      formatBackupNotice(status('overdue', '2026-11-20T21:00:00-06:00'), date('2026-12-22')),
    ).toBe(
      'Tu último respaldo es del 20 de noviembre. Descarga uno nuevo para no perder tus datos.',
    );
    expect(formatBackupNotice(status('never', null), date('2026-12-22'))).toBe(
      'Llevas más de 30 días entrenando y no has hecho un respaldo en este teléfono.',
    );
  });

  it('§6: con el año solo si no es el actual', () => {
    expect(
      formatBackupNotice(status('overdue', '2026-11-20T21:00:00-06:00'), date('2027-01-04')),
    ).toBe(
      'Tu último respaldo es del 20 de noviembre de 2026. Descarga uno nuevo para no perder tus datos.',
    );
  });

  it('AC-16: sin recordatorio, null', () => {
    expect(
      formatBackupNotice(status(null, '2026-11-22T09:00:00-06:00'), date('2026-12-22')),
    ).toBeNull();
  });
});
