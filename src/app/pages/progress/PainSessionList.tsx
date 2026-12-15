import type { JSX } from 'react';
import type { ID } from '@/shared/kernel';

// "Por sesión" (spec 012 §6.3): the detail of the pain chart and its accessible alternative; each
// row opens the session in "Historial". A leaf: it gets the rows already formatted by PainPanel.
// Skeleton of T21; T22 writes the body.

export interface PainRow {
  workoutId: ID;
  /** "Upper". */
  name: string;
  /** "Sáb 12 dic". */
  date: string;
  /** 0-10. */
  level: number;
  /** 4 or more: the amber chip (RN-HLT-02). */
  warn: boolean;
  /** "Upper, sábado 12 de diciembre, dolor 2 de 10": the link's accessible name (AC-30). */
  label: string;
}

export interface PainSessionListProps {
  /** Latest first. */
  rows: readonly PainRow[];
}

export const PainSessionList: (props: PainSessionListProps) => JSX.Element = () => {
  throw new Error('spec 012 T22');
};
