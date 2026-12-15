import type uPlot from 'uplot';

// modules/shared.md §4, Chart (spec 012 plan §6.3): pure uPlot options and data, so the drawing
// rules are tested without a canvas.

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

/** Point radius and hollow ring width, in CSS px. */
const POINT_RADIUS = 4.5;
const RING_WIDTH = 2;
const GUIDE_WIDTH = 1;
const BAND_DASH = [4, 4];
/** Inner margin, so the points at the edges are not cut (plan §6.3). */
const PADDING = 10;

const toneColor = (tone: ChartTone, colors: ChartColors): string =>
  tone === 'accent' ? colors.accent : tone === 'warn' ? colors.warn : colors.muted;

/** The canvas is scaled by the device pixel ratio; hooks draw in canvas px. */
const pxRatio = (): number => globalThis.devicePixelRatio || 1;

function xRange(points: readonly ChartPoint[]): uPlot.Range.MinMax {
  const first = points[0]?.x ?? 0;
  const last = points.at(-1)?.x ?? first;
  return first === last ? [first - 1, last + 1] : [first, last];
}

/** Hollow ring or filled dot per point with a value, coloured by its tone. */
function drawPoints(points: readonly ChartPoint[], colors: ChartColors) {
  return (u: uPlot) => {
    const { ctx } = u;
    const ratio = pxRatio();
    ctx.save();
    for (const point of points) {
      if (point.y === null) continue;
      const color = toneColor(point.tone, colors);
      ctx.beginPath();
      ctx.arc(
        u.valToPos(point.x, 'x', true),
        u.valToPos(point.y, 'y', true),
        POINT_RADIUS * ratio,
        0,
        2 * Math.PI,
      );
      ctx.fillStyle = point.hollow ? colors.surface : color;
      ctx.fill();
      if (point.hollow) {
        ctx.lineWidth = RING_WIDTH * ratio;
        ctx.strokeStyle = color;
        ctx.setLineDash([]);
        ctx.stroke();
      }
    }
    ctx.restore();
  };
}

function horizontal(u: uPlot, y: number) {
  const { ctx, bbox } = u;
  ctx.beginPath();
  ctx.moveTo(bbox.left, y);
  ctx.lineTo(bbox.left + bbox.width, y);
  ctx.stroke();
}

/** Under the line: the band (if any), then three guide lines (bottom, middle, top of yRange). */
function drawBackground(props: ChartProps, colors: ChartColors) {
  const [min, max] = props.yRange;
  const { band } = props;
  return (u: uPlot) => {
    const { ctx, bbox } = u;
    const ratio = pxRatio();
    ctx.save();
    if (band) {
      const top = u.valToPos(band.to, 'y', true);
      const bottom = u.valToPos(band.from, 'y', true);
      ctx.fillStyle = colors.warnTint;
      ctx.fillRect(bbox.left, top, bbox.width, bottom - top);
    }
    ctx.lineWidth = GUIDE_WIDTH * ratio;
    ctx.strokeStyle = colors.border;
    ctx.setLineDash([]);
    for (const value of [min, (min + max) / 2, max]) horizontal(u, u.valToPos(value, 'y', true));
    if (band) {
      ctx.strokeStyle = colors.warn;
      ctx.setLineDash(BAND_DASH.map((d) => d * ratio));
      horizontal(u, u.valToPos(band.from, 'y', true));
      ctx.setLineDash([]);
    }
    ctx.restore();
  };
}

export function chartOptions(props: ChartProps, colors: ChartColors, width: number): uPlot.Options {
  return {
    width,
    height: props.height,
    padding: [PADDING, PADDING, PADDING, PADDING],
    legend: { show: false },
    cursor: { show: false },
    axes: [{ show: false }, { show: false }],
    scales: {
      x: { time: false, range: xRange(props.points) },
      y: { range: [props.yRange[0], props.yRange[1]] },
    },
    series: [
      {},
      {
        stroke: toneColor(props.line, colors),
        width: GUIDE_WIDTH * 2,
        points: { show: false },
        spanGaps: false,
      },
    ],
    hooks: {
      drawClear: [drawBackground(props, colors)],
      draw: [drawPoints(props.points, colors)],
    },
  };
}

export function chartData(points: readonly ChartPoint[]): uPlot.AlignedData {
  return [points.map((p) => p.x), points.map((p) => p.y)];
}
