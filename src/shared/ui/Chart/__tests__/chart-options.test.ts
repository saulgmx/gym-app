import type uPlot from 'uplot';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  chartData,
  chartOptions,
  type ChartColors,
  type ChartPoint,
  type ChartProps,
} from '../chart-options';

// modules/shared.md §4, Chart (spec 012 plan §6.3, T16): the options are pure, and the hooks that
// draw points, band and guide lines run here against a canvas context that records its calls.

const COLORS: ChartColors = {
  accent: 'c-accent',
  muted: 'c-muted',
  warn: 'c-warn',
  warnTint: 'c-warn-tint',
  border: 'c-border',
  surface: 'c-surface',
};

const POINTS: ChartPoint[] = [
  { x: 1, y: 2, tone: 'accent' },
  { x: 2, y: null, tone: 'accent' },
  { x: 3, y: 5, tone: 'warn', hollow: true },
  { x: 4, y: 8, tone: 'muted' },
];

const props = (over: Partial<ChartProps> = {}): ChartProps => ({
  points: POINTS,
  line: 'muted',
  yRange: [0, 10],
  height: 160,
  ...over,
});

type Op =
  | { op: 'arc'; x: number; y: number; r: number }
  | { op: 'fill'; style: string }
  | { op: 'stroke'; style: string; width: number; dash: number[] }
  | { op: 'fillRect'; style: string; x: number; y: number; w: number; h: number }
  | { op: 'moveTo' | 'lineTo'; x: number; y: number }
  | { op: 'beginPath' };

/** A CanvasRenderingContext2D stand-in that records what was drawn. */
function recordingContext() {
  const ops: Op[] = [];
  let dash: number[] = [];
  const state = { fillStyle: '', strokeStyle: '', lineWidth: 1 };
  const stack: (typeof state & { dash: number[] })[] = [];
  const ctx = {
    ...state,
    beginPath: () => ops.push({ op: 'beginPath' }),
    closePath: () => undefined,
    arc: (x: number, y: number, r: number) => ops.push({ op: 'arc', x, y, r }),
    moveTo: (x: number, y: number) => ops.push({ op: 'moveTo', x, y }),
    lineTo: (x: number, y: number) => ops.push({ op: 'lineTo', x, y }),
    fill: () => ops.push({ op: 'fill', style: ctx.fillStyle }),
    stroke: () => ops.push({ op: 'stroke', style: ctx.strokeStyle, width: ctx.lineWidth, dash }),
    fillRect: (x: number, y: number, w: number, h: number) =>
      ops.push({ op: 'fillRect', style: ctx.fillStyle, x, y, w, h }),
    setLineDash: (d: number[]) => {
      dash = d;
    },
    save: () => stack.push({ ...ctx, dash }),
    restore: () => {
      const s = stack.pop();
      if (s)
        ({
          fillStyle: ctx.fillStyle,
          strokeStyle: ctx.strokeStyle,
          lineWidth: ctx.lineWidth,
          dash,
        } = s);
    },
  };
  return { ctx, ops };
}

// x → 10x canvas px; y → 200 − 10y (canvas y grows downwards).
const BBOX = { left: 10, top: 100, width: 300, height: 100 };
function fakePlot() {
  const { ctx, ops } = recordingContext();
  const u = {
    ctx,
    bbox: BBOX,
    valToPos: (v: number, scale: string) => (scale === 'x' ? v * 10 : 200 - v * 10),
  } as unknown as uPlot;
  return { u, ops };
}

function runHooks(opts: uPlot.Options, name: 'draw' | 'drawClear') {
  const { u, ops } = fakePlot();
  for (const hook of opts.hooks?.[name] ?? []) hook?.(u);
  return ops;
}

/** Splits the recorded ops into paths, one per beginPath. */
function paths(ops: Op[]): Op[][] {
  const out: Op[][] = [];
  for (const o of ops) {
    if (o.op === 'beginPath') out.push([]);
    else out.at(-1)?.push(o);
  }
  return out;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('chartOptions', () => {
  it('sin ejes, leyenda ni cursor de uPlot: el texto es HTML de la página (AC-33)', () => {
    const opts = chartOptions(props(), COLORS, 320);
    expect(opts.axes).toHaveLength(2);
    expect(opts.axes?.every((a) => a.show === false)).toBe(true);
    expect(opts.legend?.show).toBe(false);
    expect(opts.cursor?.show).toBe(false);
  });

  it('el ancho recibido y el alto de las props', () => {
    const opts = chartOptions(props({ height: 180 }), COLORS, 320);
    expect(opts.width).toBe(320);
    expect(opts.height).toBe(180);
  });

  it('yRange fija la escala y; x va de la primera a la última semana, sin tiempo', () => {
    const opts = chartOptions(props({ yRange: [-20, 40] }), COLORS, 320);
    expect(opts.scales?.y?.range).toEqual([-20, 40]);
    expect(opts.scales?.x?.time).toBe(false);
    expect(opts.scales?.x?.range).toEqual([1, 4]);
  });

  it('con un solo x, la escala x se abre una unidad a cada lado', () => {
    const opts = chartOptions(props({ points: [{ x: 3, y: 1, tone: 'accent' }] }), COLORS, 320);
    expect(opts.scales?.x?.range).toEqual([2, 4]);
  });

  it('la línea lleva el color de `line`, sin los puntos de uPlot y sin unir huecos', () => {
    for (const [line, color] of [
      ['accent', 'c-accent'],
      ['muted', 'c-muted'],
      ['warn', 'c-warn'],
    ] as const) {
      const series = chartOptions(props({ line }), COLORS, 320).series[1];
      expect(series?.stroke).toBe(color);
      expect(series?.points?.show).toBe(false);
      expect(series?.spanGaps).not.toBe(true);
    }
  });

  it('margen interno en los cuatro lados para que los puntos de los extremos no se corten', () => {
    const { padding } = chartOptions(props(), COLORS, 320);
    expect(padding).toHaveLength(4);
    for (const side of padding ?? []) expect(side).toBeGreaterThanOrEqual(8);
  });

  describe('hook draw: los puntos', () => {
    it('uno por punto con valor, en su posición; el hueco no se dibuja', () => {
      const arcs = runHooks(chartOptions(props(), COLORS, 320), 'draw').filter(
        (o) => o.op === 'arc',
      );
      expect(arcs.map((a) => [a.x, a.y])).toEqual([
        [10, 180],
        [30, 150],
        [40, 120],
      ]);
    });

    it('tonos → colores: lleno con el color de su tono', () => {
      const [first, , third] = paths(runHooks(chartOptions(props(), COLORS, 320), 'draw'));
      expect(first).toContainEqual({ op: 'fill', style: 'c-accent' });
      expect(first?.some((o) => o.op === 'stroke')).toBe(false);
      expect(third).toContainEqual({ op: 'fill', style: 'c-muted' });
    });

    it('hueco: relleno --surface y anillo de 2 px con el color de su tono', () => {
      const [, second] = paths(runHooks(chartOptions(props(), COLORS, 320), 'draw'));
      expect(second).toContainEqual({ op: 'fill', style: 'c-surface' });
      expect(second).toContainEqual({ op: 'stroke', style: 'c-warn', width: 2, dash: [] });
    });

    it('Retina: radio y anillo en píxeles del canvas (devicePixelRatio)', () => {
      const at = (ratio: number) => {
        vi.stubGlobal('devicePixelRatio', ratio);
        const ops = runHooks(chartOptions(props(), COLORS, 320), 'draw');
        const arc = ops.find((o) => o.op === 'arc');
        const ring = ops.find((o) => o.op === 'stroke');
        return [arc?.op === 'arc' ? arc.r : 0, ring?.op === 'stroke' ? ring.width : 0];
      };
      const [r1 = 0, w1 = 0] = at(1);
      const [r2, w2] = at(2);
      expect(r1).toBeGreaterThan(0);
      expect(r2).toBe(r1 * 2);
      expect(w2).toBe(w1 * 2);
    });
  });

  describe('hook drawClear: guías y franja, debajo de la línea', () => {
    const guideYs = (ops: Op[]) =>
      paths(ops)
        .filter((p) => p.some((o) => o.op === 'stroke' && o.style === 'c-border'))
        .map((p) => p.find((o) => o.op === 'moveTo'))
        .map((o) => (o?.op === 'moveTo' ? o.y : NaN));

    it('tres líneas guía en --border: abajo, en medio y arriba de yRange, a todo el ancho', () => {
      const ops = runHooks(chartOptions(props({ yRange: [0, 10] }), COLORS, 320), 'drawClear');
      expect(guideYs(ops).sort((a, b) => a - b)).toEqual([100, 150, 200]);
      const guide = paths(ops).find((p) =>
        p.some((o) => o.op === 'stroke' && o.style === 'c-border'),
      );
      expect(guide).toContainEqual({ op: 'moveTo', x: BBOX.left, y: expect.any(Number) as number });
      expect(guide).toContainEqual({
        op: 'lineTo',
        x: BBOX.left + BBOX.width,
        y: expect.any(Number) as number,
      });
    });

    it('sin band, ni franja ni borde punteado', () => {
      const ops = runHooks(chartOptions(props(), COLORS, 320), 'drawClear');
      expect(ops.some((o) => o.op === 'fillRect')).toBe(false);
      expect(ops.some((o) => o.op === 'stroke' && o.style === 'c-warn')).toBe(false);
    });

    it('band: franja --warn-tint de `from` a `to` y borde punteado --warn en `from`', () => {
      const ops = runHooks(
        chartOptions(props({ band: { from: 4, to: 10 } }), COLORS, 320),
        'drawClear',
      );
      expect(ops).toContainEqual({
        op: 'fillRect',
        style: 'c-warn-tint',
        x: BBOX.left,
        y: 100,
        w: BBOX.width,
        h: 60,
      });
      const edge = paths(ops).find((p) => p.some((o) => o.op === 'stroke' && o.style === 'c-warn'));
      expect(edge).toContainEqual({ op: 'moveTo', x: BBOX.left, y: 160 });
      expect(edge).toContainEqual({ op: 'lineTo', x: BBOX.left + BBOX.width, y: 160 });
      const stroke = edge?.find((o) => o.op === 'stroke');
      expect(stroke?.op === 'stroke' && stroke.dash.length).toBeGreaterThan(0);
    });

    it('la franja va antes que las guías, y el punteado queda apagado al terminar', () => {
      const ops = runHooks(
        chartOptions(props({ band: { from: 4, to: 10 } }), COLORS, 320),
        'drawClear',
      );
      const band = ops.findIndex((o) => o.op === 'fillRect');
      const guide = ops.findIndex((o) => o.op === 'stroke' && o.style === 'c-border');
      expect(band).toBeLessThan(guide);
      const strokes = ops.filter((o) => o.op === 'stroke' && o.style === 'c-border');
      for (const s of strokes) expect(s.op === 'stroke' && s.dash).toEqual([]);
    });
  });
});

describe('chartData', () => {
  it('[x, y] en el orden recibido; null corta la línea', () => {
    expect(chartData(POINTS)).toEqual([
      [1, 2, 3, 4],
      [2, null, 5, 8],
    ]);
  });

  it('sin puntos, dos listas vacías', () => {
    expect(chartData([])).toEqual([[], []]);
  });
});
