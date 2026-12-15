// Fixed texts of "Progreso" (spec 012 §6). The computed ones are in format.ts.

export const PROGRESS_TEXTS = {
  title: 'Progreso',
  tablist: 'Qué ver',
  exerciseTab: 'Ejercicio',
  painTab: 'Dolor lumbar',
  // Empty states (spec §6.4)
  emptyTitle: 'Aún no hay series guardadas',
  emptyText:
    'Cuando cierres tu primera sesión, aquí verás la mejor serie de cada ejercicio por semana y tu dolor lumbar por sesión.',
  goToday: 'Ir a Hoy',
  noProgramSets:
    'Aún no hay series en este programa. Las de programas anteriores siguen en Historial.',
  // "Ejercicio" (spec §6.2)
  selector: 'Ejercicio',
  pickerTitle: 'Elige un ejercicio',
  pickerClose: 'Cerrar',
  pickerNote: 'Solo los ejercicios con series guardadas.',
  primary: 'Principales',
  others: 'Otros',
  lastWeek: 'Última semana',
  bestMark: 'Mejor marca',
  noDelta: '—',
  hollowLegend: 'Punto hueco: semana ligera o de descarga',
  exerciseOnePoint: 'La gráfica aparece desde tu segunda semana con este ejercicio.',
  byWeek: 'Por semana',
  light: '· ligera',
  // "Dolor lumbar" (spec §6.3)
  painChart: 'Dolor lumbar al cerrar cada sesión (0-10)',
  painBand: '4 o más',
  painOnePoint: 'Una sesión hasta ahora. La gráfica aparece desde la segunda.',
  noPain: 'Aún no hay sesiones cerradas. El nivel que eliges al cerrar cada sesión aparecerá aquí.',
  bySession: 'Por sesión',
  seeAll: 'Ver todas en Historial',
  unknownSession: 'Sesión',
} as const;

/** "Desde sem. 2". */
export const formatSinceLabel = (week: number) => `Desde sem. ${String(week)}`;

/** "Semana 6", the title of a row of "Por semana". */
export const formatWeekTitle = (week: number) => `Semana ${String(week)}`;

/** "Sem. 1", the labels of the exercise chart's x axis. */
export const formatWeekAxis = (week: number) => `Sem. ${String(week)}`;

/** "Semana 10 de 15", the subtitle: the text of "Hoy" (spec §6.1, decision 12). */
export const formatProgramWeek = (week: number, total: number) =>
  `Semana ${String(week)} de ${String(total)}`;

/** "12 sesiones", "1 sesión". */
export const formatSessionCount = (n: number) => `${String(n)} ${n === 1 ? 'sesión' : 'sesiones'}`;
