import type uPlot from 'uplot';

// modules/shared.md §4, Chart (spec 012 plan §6.3): pure uPlot options and data, so the drawing
// rules are tested without a canvas. Spec 012 T16 skeleton; T17 implements it.

export type ChartTone = 'accent' | 'muted' | 'warn';

/** `y` null is a gap: the line breaks there. */
export interface ChartPoint {
  x: number;
  y: number | null;
  tone: ChartTone;
  hollow?: boolean;
}

export interface ChartProps {
  /** Ascending `x`. */
  points: readonly ChartPoint[];
  line: ChartTone;
  yRange: readonly [min: number, max: number];
  band?: { from: number; to: number };
  /** CSS px; the width is the container's. */
  height: number;
}

/** Resolved CSS variables (ADR-0004). */
export interface ChartColors {
  accent: string;
  muted: string;
  warn: string;
  warnTint: string;
  border: string;
  surface: string;
}

export const chartOptions: (
  props: ChartProps,
  colors: ChartColors,
  width: number,
) => uPlot.Options = () => {
  throw new Error('not implemented: chartOptions (spec 012 T17)');
};

export const chartData: (points: readonly ChartPoint[]) => uPlot.AlignedData = () => {
  throw new Error('not implemented: chartData (spec 012 T17)');
};
