import type { JSX } from 'react';

// "Por semana" (spec 012 §6.2): the detail of the exercise chart and its accessible alternative.
// A leaf: it gets the rows already formatted by ExercisePanel. Skeleton of T21; T22 writes the body.

export interface WeekRow {
  week: number;
  /** "Semana 6". */
  title: string;
  /** "Vie 12 feb": the session of the best set. */
  date: string;
  /** Light or deload week: "· ligera" after the date. */
  light: boolean;
  /** "52.5 kg × 7". */
  value: string;
}

export interface WeekListProps {
  /** Latest first; the first row is the last week, marked in --accent. */
  rows: readonly WeekRow[];
}

export const WeekList: (props: WeekListProps) => JSX.Element = () => {
  throw new Error('spec 012 T22');
};
