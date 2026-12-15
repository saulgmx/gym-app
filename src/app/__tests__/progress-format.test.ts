import { describe, expect, it } from 'vitest';
import type { WeeklyBest } from '@/modules/progression';
import type { ID, LocalDate } from '@/shared/kernel';
import { formatShortDate } from '../format-date';
import {
  exerciseAxis,
  exerciseChartTitle,
  exercisePoints,
  formatBest,
  formatDelta,
  painPoints,
  painRowLabel,
  painSummary,
  progressFigures,
  type ExerciseKind,
} from '../pages/progress/format';

// Texts of "Progreso" (spec 012 §6.2 and §6.3, plan §6.1 and §6.4). The program of the spec's
// examples starts on Monday 4-ene-2027, so week N starts on 4-ene + 7 × (N − 1).

const BARBELL: ExerciseKind = { metric: 'weight', equipment: 'barbell' };
const BODYWEIGHT: ExerciseKind = { metric: 'weight', equipment: 'bodyweight' }; // Dominadas, Puente
const REPS: ExerciseKind = { metric: 'reps', equipment: 'bodyweight' }; // Dead bug
const TIME: ExerciseKind = { metric: 'time', equipment: 'bodyweight' }; // Plancha

const set = (weightKg: number | null, reps: number) => ({ weightKg, reps });

/** A week of the output of weeklyBest; the date is the week's Friday. */
function week(n: number, weightKg: number | null, reps: number, light = false): WeeklyBest {
  const friday = new Date(Date.UTC(2027, 0, 8 + 7 * (n - 1))).toISOString().slice(0, 10);
  return {
    week: n,
    weightKg,
    reps,
    light,
    workoutId: `w${String(n)}` as ID,
    date: friday as LocalDate,
  };
}

describe('formatBest: la tabla de formatos (spec §6.2)', () => {
  it('AC-12: peso en un ejercicio que no es bodyweight, con decimales como en la sesión', () => {
    expect(formatBest(set(52.5, 7), BARBELL)).toBe('52.5 kg × 7');
    expect(formatBest(set(0, 8), BARBELL)).toBe('0 kg × 8');
  });

  it('AC-14: asistencia, peso corporal y lastre en un ejercicio bodyweight', () => {
    expect(formatBest(set(-10, 8), BODYWEIGHT)).toBe('Asist. 10 kg × 8');
    expect(formatBest(set(-5, 6), BODYWEIGHT)).toBe('Asist. 5 kg × 6');
    expect(formatBest(set(0, 6), BODYWEIGHT)).toBe('Peso corporal × 6');
    expect(formatBest(set(2.5, 5), BODYWEIGHT)).toBe('Lastre 2.5 kg × 5');
  });

  it('decisión 11: "Peso corporal" también en Puente de glúteo', () => {
    expect(formatBest(set(0, 12), BODYWEIGHT)).toBe('Peso corporal × 12');
  });

  it('AC-15: reps y segundos, sin "× reps"', () => {
    expect(formatBest(set(null, 12), REPS)).toBe('12 reps');
    expect(formatBest(set(null, 50), TIME)).toBe('50 s');
  });

  it('"Última semana" y "Mejor marca": el mismo texto sin "× reps"', () => {
    const noReps = { withReps: false };
    expect(formatBest(set(52.5, 7), BARBELL, noReps)).toBe('52.5 kg');
    expect(formatBest(set(-5, 6), BODYWEIGHT, noReps)).toBe('Asist. 5 kg');
    expect(formatBest(set(0, 6), BODYWEIGHT, noReps)).toBe('Peso corporal');
    expect(formatBest(set(2.5, 5), BODYWEIGHT, noReps)).toBe('Lastre 2.5 kg');
    expect(formatBest(set(null, 12), REPS, noReps)).toBe('12 reps');
    expect(formatBest(set(null, 50), TIME, noReps)).toBe('50 s');
  });
});

describe('formatDelta: "Desde sem. N" (spec §6.2)', () => {
  it('AC-21: la carga con signo, con el menos tipográfico', () => {
    expect(formatDelta(set(40, 8), set(50, 8), BARBELL)).toBe('+10 kg');
    expect(formatDelta(set(52.5, 8), set(50, 8), BARBELL)).toBe('−2.5 kg');
  });

  it('"Sin cambio" con la misma carga, aunque cambien las reps', () => {
    expect(formatDelta(set(50, 6), set(50, 8), BARBELL)).toBe('Sin cambio');
    expect(formatDelta(set(null, 12), set(null, 12), REPS)).toBe('Sin cambio');
  });

  it('reps y segundos', () => {
    expect(formatDelta(set(null, 9), set(null, 12), REPS)).toBe('+3 reps');
    expect(formatDelta(set(null, 12), set(null, 9), REPS)).toBe('−3 reps');
    expect(formatDelta(set(null, 40), set(null, 50), TIME)).toBe('+10 s');
  });

  it('AC-22: con asistencia en los dos extremos, el cambio de la asistencia', () => {
    expect(formatDelta(set(-20, 8), set(-5, 8), BODYWEIGHT)).toBe('−15 kg asist.');
    expect(formatDelta(set(-5, 8), set(-10, 8), BODYWEIGHT)).toBe('+5 kg asist.');
  });

  it('de asistencia a peso corporal o lastre: la carga con signo', () => {
    expect(formatDelta(set(-10, 8), set(0, 8), BODYWEIGHT)).toBe('+10 kg');
    expect(formatDelta(set(-10, 8), set(2.5, 5), BODYWEIGHT)).toBe('+12.5 kg');
  });

  it('sin errores de coma flotante', () => {
    expect(formatDelta(set(11.2, 8), set(13.4, 8), BARBELL)).toBe('+2.2 kg');
  });
});

describe('progressFigures (spec §6.2)', () => {
  it('AC-21: última, mejor marca, "Desde sem. 2" sin la semana ligera, y el resumen', () => {
    const weeks = [week(1, 30, 8, true), week(2, 40, 8), week(10, 50, 8)];

    expect(progressFigures(weeks, BARBELL)).toEqual({
      last: '50 kg',
      best: '50 kg',
      since: { week: 2, text: '+10 kg' },
      summary: 'De 40 kg × 8 en la semana 2 a 50 kg × 8 en la semana 10. Mejor marca: semana 10.',
    });
  });

  it('AC-22: Dominadas de asistencia 20 kg a asistencia 5 kg', () => {
    const figures = progressFigures([week(2, -20, 8), week(10, -5, 8)], BODYWEIGHT);

    expect(figures.since).toEqual({ week: 2, text: '−15 kg asist.' });
    expect(figures.summary).toBe(
      'De Asist. 20 kg × 8 en la semana 2 a Asist. 5 kg × 8 en la semana 10. Mejor marca: semana 10.',
    );
  });

  it('AC-23: si todas las semanas son ligeras, desde la primera con datos', () => {
    const figures = progressFigures([week(1, 30, 8, true), week(5, 35, 8, true)], BARBELL);

    expect(figures.since).toEqual({ week: 1, text: '+5 kg' });
    expect(figures.summary).toBe(
      'De 30 kg × 8 en la semana 1 a 35 kg × 8 en la semana 5. Mejor marca: semana 5.',
    );
  });

  it('si N es la última semana, la tarjeta dice "—" y el resumen empieza en la primera', () => {
    const figures = progressFigures([week(1, 30, 8, true), week(2, 40, 8)], BARBELL);

    expect(figures.since).toEqual({ week: 2, text: '—' });
    expect(figures.summary).toBe(
      'De 30 kg × 8 en la semana 1 a 40 kg × 8 en la semana 2. Mejor marca: semana 2.',
    );
  });

  it('AC-20: con un solo dato, "—" y sin resumen', () => {
    expect(progressFigures([week(1, 30, 8, true)], BARBELL)).toEqual({
      last: '30 kg',
      best: '30 kg',
      since: { week: 1, text: '—' },
      summary: null,
    });
  });

  it('AC-14: la mejor marca con signo es el lastre', () => {
    const weeks = [week(6, -10, 8), week(7, -5, 6, true), week(8, 0, 6, true), week(10, 2.5, 5)];

    const figures = progressFigures(weeks, BODYWEIGHT);

    expect(figures.best).toBe('Lastre 2.5 kg');
    expect(figures.last).toBe('Lastre 2.5 kg');
    expect(figures.since).toEqual({ week: 6, text: '+12.5 kg' });
  });

  it('la mejor marca no es la última; si se repite, la semana más reciente', () => {
    const weeks = [week(2, 45, 8), week(3, 50, 8), week(4, 50, 8), week(6, 47.5, 8)];

    const figures = progressFigures(weeks, BARBELL);

    expect(figures.best).toBe('50 kg');
    expect(figures.last).toBe('47.5 kg');
    expect(figures.summary).toBe(
      'De 45 kg × 8 en la semana 2 a 47.5 kg × 8 en la semana 6. Mejor marca: semana 4.',
    );
  });

  it('con el mismo peso, la mejor marca es la de más reps (RN-PRG-21)', () => {
    const figures = progressFigures([week(2, 50, 10), week(3, 50, 8)], BARBELL);

    expect(figures.summary).toMatch(/Mejor marca: semana 2\.$/);
  });

  it('AC-15: Plancha y Dead bug', () => {
    expect(progressFigures([week(2, null, 50)], TIME).last).toBe('50 s');
    expect(progressFigures([week(2, null, 12)], REPS).best).toBe('12 reps');
  });
});

describe('exerciseAxis (plan §6.4)', () => {
  it('el menor y el mayor valor, con la etiqueta sin reps', () => {
    expect(exerciseAxis([week(2, 40, 8), week(3, 50, 6)], BARBELL)).toEqual({
      yRange: [40, 50],
      top: '50 kg',
      bottom: '40 kg',
    });
    expect(exerciseAxis([week(2, null, 10), week(3, null, 12)], REPS)).toEqual({
      yRange: [10, 12],
      top: '12 reps',
      bottom: '10 reps',
    });
  });

  it('con valores iguales, ±1 y una sola etiqueta', () => {
    expect(exerciseAxis([week(2, 50, 8), week(3, 50, 10)], BARBELL)).toEqual({
      yRange: [49, 51],
      top: '50 kg',
      bottom: null,
    });
    expect(exerciseAxis([week(2, 0, 12), week(3, 0, 12)], BODYWEIGHT)).toEqual({
      yRange: [-1, 1],
      top: 'Peso corporal',
      bottom: null,
    });
  });

  it('decisión 11: con asistencia, arriba "Peso corporal" si ningún dato pasa de 0', () => {
    expect(exerciseAxis([week(2, -10, 8), week(3, -5, 8)], BODYWEIGHT)).toEqual({
      yRange: [-10, 0],
      top: 'Peso corporal',
      bottom: 'Asist. 10 kg',
    });
  });

  it('con asistencia y lastre, arriba el lastre', () => {
    expect(exerciseAxis([week(2, -10, 8), week(3, 2.5, 5)], BODYWEIGHT)).toEqual({
      yRange: [-10, 2.5],
      top: 'Lastre 2.5 kg',
      bottom: 'Asist. 10 kg',
    });
  });

  it('todas iguales con asistencia: de la asistencia a "Peso corporal"', () => {
    expect(exerciseAxis([week(2, -10, 8), week(3, -10, 6)], BODYWEIGHT)).toEqual({
      yRange: [-10, 0],
      top: 'Peso corporal',
      bottom: 'Asist. 10 kg',
    });
  });
});

describe('exercisePoints', () => {
  it('AC-17 y AC-18: punto hueco en las ligeras y un hueco (y null) en las semanas sin datos', () => {
    expect(exercisePoints([week(2, 40, 8), week(4, 45, 8, true), week(5, 47.5, 8)])).toEqual([
      { x: 2, y: 40, tone: 'accent', hollow: false },
      { x: 3, y: null, tone: 'accent' },
      { x: 4, y: 45, tone: 'accent', hollow: true },
      { x: 5, y: 47.5, tone: 'accent', hollow: false },
    ]);
  });

  it('reps y segundos como valor; la carga con signo en los asistidos', () => {
    expect(exercisePoints([week(2, null, 12)])).toEqual([
      { x: 2, y: 12, tone: 'accent', hollow: false },
    ]);
    expect(exercisePoints([week(2, -10, 8)])).toEqual([
      { x: 2, y: -10, tone: 'accent', hollow: false },
    ]);
  });
});

describe('exerciseChartTitle (diseño §2)', () => {
  it('peso, asistidos, reps y segundos', () => {
    expect(exerciseChartTitle([week(2, 40, 8)], BARBELL)).toBe('Peso de la mejor serie por semana');
    expect(exerciseChartTitle([week(2, -5, 8), week(3, 0, 8)], BODYWEIGHT)).toBe(
      'Mejor serie por semana (arriba = menos asistencia)',
    );
    expect(exerciseChartTitle([week(2, 0, 12)], BODYWEIGHT)).toBe(
      'Peso de la mejor serie por semana',
    );
    expect(exerciseChartTitle([week(2, null, 12)], REPS)).toBe(
      'Repeticiones de la mejor serie por semana',
    );
    expect(exerciseChartTitle([week(2, null, 50)], TIME)).toBe(
      'Segundos de la mejor serie por semana',
    );
  });
});

describe('painSummary (spec §6.3)', () => {
  const levels = (...ls: number[]) => ls.map((level) => ({ level }));

  it('AC-27: una de las últimas 12 llegó a 4 o más; promedio con un decimal', () => {
    expect(painSummary(levels(2, 5, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1))).toBe(
      'Última sesión: 2 de 10. Una de las últimas 12 llegó a 4 o más. Promedio: 1.5.',
    );
  });

  it('ninguna, con el promedio entero como "2.0"', () => {
    expect(painSummary(levels(2, 2))).toBe(
      'Última sesión: 2 de 10. Ninguna de las últimas 2 llegó a 4 o más. Promedio: 2.0.',
    );
  });

  it('varias, contando el 4 (la banda empieza en 4)', () => {
    expect(painSummary(levels(4, 6, 0))).toBe(
      'Última sesión: 4 de 10. 2 de las últimas 3 llegaron a 4 o más. Promedio: 3.3.',
    );
  });

  it('AC-28: con una sola sesión no hay resumen', () => {
    expect(painSummary(levels(2))).toBeNull();
    expect(painSummary([])).toBeNull();
  });
});

describe('painPoints', () => {
  it('AC-25 y AC-26: de la más antigua a la más reciente; ámbar desde 4', () => {
    // Latest first, as useRecentPain gives them.
    expect(painPoints([{ level: 3 }, { level: 5 }, { level: 2 }, { level: 4 }])).toEqual([
      { x: 0, y: 4, tone: 'warn' },
      { x: 1, y: 2, tone: 'muted' },
      { x: 2, y: 5, tone: 'warn' },
      { x: 3, y: 3, tone: 'muted' },
    ]);
  });
});

describe('fechas y nombres de las filas', () => {
  it('AC-13 y AC-30: la fecha corta, "Vie 12 feb" y "Sáb 12 dic"', () => {
    expect(formatShortDate('2027-02-12' as LocalDate)).toBe('Vie 12 feb');
    expect(formatShortDate('2026-12-12' as LocalDate)).toBe('Sáb 12 dic');
    expect(formatShortDate('2027-09-06' as LocalDate)).toBe('Lun 6 sept');
  });

  it('AC-30: el nombre accesible de una fila de dolor', () => {
    expect(painRowLabel('Upper', '2026-12-12' as LocalDate, 2)).toBe(
      'Upper, sábado 12 de diciembre, dolor 2 de 10',
    );
  });
});
