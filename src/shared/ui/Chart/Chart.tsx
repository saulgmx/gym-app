import { useEffect, useRef, type JSX } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import styles from './Chart.module.css';
import { chartData, chartOptions, type ChartColors, type ChartProps } from './chart-options';

// modules/shared.md §4, Chart (spec 012 plan §6.3): only draws. The canvas is aria-hidden; the
// page gives the accessible text (summary and list, AC-33). Props are compared by value for
// yRange and band and by identity for points, so the page memoizes its points.

function readColors(): ChartColors {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return {
    accent: read('--accent'),
    muted: read('--text-muted'),
    warn: read('--warn'),
    warnTint: read('--warn-tint'),
    border: read('--border'),
    surface: read('--surface'),
  };
}

export function Chart({ points, line, yRange, band, height }: ChartProps): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const [yMin, yMax] = yRange;
  const bandFrom = band?.from;
  const bandTo = band?.to;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const props: ChartProps = {
      points,
      line,
      yRange: [yMin, yMax],
      height,
      ...(bandFrom !== undefined &&
        bandTo !== undefined && { band: { from: bandFrom, to: bandTo } }),
    };
    const plot = new uPlot(
      chartOptions(props, readColors(), el.clientWidth),
      chartData(points),
      el,
    );
    const observer = new ResizeObserver(([entry]) => {
      if (entry) plot.setSize({ width: entry.contentRect.width, height });
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      plot.destroy();
    };
  }, [points, line, yMin, yMax, bandFrom, bandTo, height]);

  return <div ref={ref} className={styles.chart} aria-hidden="true" />;
}
