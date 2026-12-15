import { render } from '@testing-library/react';
import type uPlot from 'uplot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Chart, type ChartProps } from '..';

// modules/shared.md §4, Chart (spec 012 plan §6.3, T16): the component only creates, resizes and
// destroys the uPlot instance. jsdom has no canvas, so uPlot is replaced; the real drawing is
// checked by eye (T17) and in the E2E (T26).

const plot = vi.hoisted(() => {
  const instances: {
    opts: uPlot.Options;
    data: uPlot.AlignedData;
    target: HTMLElement;
    setSize: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  }[] = [];
  return { instances };
});

vi.mock('uplot', () => ({
  default: vi.fn(function FakePlot(
    opts: uPlot.Options,
    data: uPlot.AlignedData,
    target: HTMLElement,
  ) {
    target.append(document.createElement('canvas'));
    const instance = { opts, data, target, setSize: vi.fn(), destroy: vi.fn() };
    plot.instances.push(instance);
    return instance;
  }),
}));

class FakeResizeObserver {
  static last: FakeResizeObserver | undefined;
  observed: Element[] = [];
  disconnect = vi.fn();
  constructor(readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.last = this;
  }
  observe(el: Element) {
    this.observed.push(el);
  }
  unobserve = vi.fn();
  resize(width: number) {
    const entry = { contentRect: { width } } as ResizeObserverEntry;
    this.callback([entry], this);
  }
}

const PROPS: ChartProps = {
  points: [
    { x: 1, y: 3, tone: 'muted' },
    { x: 2, y: 6, tone: 'warn' },
  ],
  line: 'muted',
  yRange: [0, 10],
  band: { from: 4, to: 10 },
  height: 160,
};

beforeEach(() => {
  plot.instances.length = 0;
  FakeResizeObserver.last = undefined;
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.style.cssText = '';
});

describe('Chart', () => {
  it('crea una instancia al montar, con los datos de los puntos y el alto recibido', () => {
    render(<Chart {...PROPS} />);
    expect(plot.instances).toHaveLength(1);
    const [p] = plot.instances;
    expect(p?.data).toEqual([
      [1, 2],
      [3, 6],
    ]);
    expect(p?.opts.height).toBe(160);
  });

  it('el canvas va dentro de un contenedor aria-hidden (AC-33)', () => {
    const { container } = render(<Chart {...PROPS} />);
    const canvas = container.querySelector('canvas');
    expect(canvas).not.toBeNull();
    expect(canvas?.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(container.contains(plot.instances[0]?.target ?? null)).toBe(true);
  });

  it('los colores salen de las variables CSS del documento', () => {
    document.documentElement.style.setProperty('--text-muted', 'rgb(1, 2, 3)');
    render(<Chart {...PROPS} />);
    expect(plot.instances[0]?.opts.series[1]?.stroke).toBe('rgb(1, 2, 3)');
  });

  it('redimensiona con ResizeObserver al ancho del contenedor, sin crear otra instancia', () => {
    const { container } = render(<Chart {...PROPS} />);
    const ro = FakeResizeObserver.last;
    expect(ro?.observed[0]).toBe(container.firstElementChild);
    ro?.resize(320);
    expect(plot.instances).toHaveLength(1);
    expect(plot.instances[0]?.setSize).toHaveBeenCalledWith({ width: 320, height: 160 });
  });

  it('con otras props vuelve a crear la instancia y destruye la anterior', () => {
    const { rerender } = render(<Chart {...PROPS} />);
    rerender(<Chart {...PROPS} points={[{ x: 1, y: 9, tone: 'warn' }]} />);
    expect(plot.instances).toHaveLength(2);
    expect(plot.instances[0]?.destroy).toHaveBeenCalledOnce();
    expect(plot.instances[1]?.data).toEqual([[1], [9]]);
  });

  it('yRange y band iguales por valor no recrean la instancia; otra band sí', () => {
    const { rerender } = render(<Chart {...PROPS} />);
    rerender(<Chart {...PROPS} yRange={[0, 10]} band={{ from: 4, to: 10 }} />);
    expect(plot.instances).toHaveLength(1);
    rerender(<Chart {...PROPS} yRange={[0, 10]} band={{ from: 5, to: 10 }} />);
    expect(plot.instances).toHaveLength(2);
  });

  it('band llega a las opciones: el hook drawClear pinta la franja, y sin band no', () => {
    const fills = (props: ChartProps) => {
      plot.instances.length = 0;
      const { unmount } = render(<Chart {...props} />);
      const rects: unknown[] = [];
      const ctx = new Proxy(
        { fillRect: (...args: unknown[]) => rects.push(args) },
        { get: (t, k) => (k in t ? t[k as keyof typeof t] : () => undefined), set: () => true },
      );
      const u = {
        ctx,
        bbox: { left: 0, top: 0, width: 100, height: 100 },
        valToPos: (v: number) => v,
      };
      for (const hook of plot.instances[0]?.opts.hooks?.drawClear ?? [])
        hook?.(u as unknown as uPlot);
      unmount();
      return rects.length;
    };
    expect(fills(PROPS)).toBe(1);
    expect(fills({ points: PROPS.points, line: 'muted', yRange: [0, 10], height: 160 })).toBe(0);
  });

  it('destruye la instancia y deja de observar al desmontar', () => {
    const { unmount } = render(<Chart {...PROPS} />);
    unmount();
    expect(plot.instances[0]?.destroy).toHaveBeenCalledOnce();
    expect(FakeResizeObserver.last?.disconnect).toHaveBeenCalled();
  });
});
