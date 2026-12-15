import { useId } from 'react';
import { Chart, type ChartPoint, type ChartTone } from '@/shared/ui/Chart';
import styles from './ProgressChart.module.css';

// A chart card of "Progreso" (spec 012 §6.2 and §6.3, plan §6.4): the title, the Chart and the
// HTML labels around it (y top and bottom, x first and last, the band and the legend), or, with a
// single value, a box of the same height with its text (AC-20, AC-28). The canvas and the axis
// labels are aria-hidden: the summary and the list give the data (AC-33).

/** CSS px; the one-value box has the same height. */
export const CHART_HEIGHT = 160;

export interface ProgressChartProps {
  title: string;
  /** "12 sesiones", next to the title. */
  count?: string;
  /** The lines of the one-value box, instead of the chart; null to draw it. */
  single: readonly string[] | null;
  points: readonly ChartPoint[];
  line: ChartTone;
  yRange: readonly [number, number];
  band?: { from: number; to: number; label: string };
  /** The y labels; `bottom` null for a single label in the middle (all values equal). */
  top: string;
  bottom: string | null;
  /** The x labels. */
  first: string;
  last: string;
  legend?: string;
}

export function ProgressChart(props: ProgressChartProps) {
  const { title, count, single, legend } = props;
  const titleId = useId();
  return (
    <figure className={styles.card} aria-labelledby={titleId}>
      <div className={styles.head}>
        <p id={titleId} className={styles.title}>
          {title}
        </p>
        {count !== undefined && <p className={styles.count}>{count}</p>}
      </div>
      {single ? (
        <div className={styles.single}>
          {single.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      ) : (
        <>
          <Plot {...props} />
          {legend !== undefined && <p className={styles.legend}>{legend}</p>}
        </>
      )}
    </figure>
  );
}

function Plot({ points, line, yRange, band, top, bottom, first, last }: ProgressChartProps) {
  return (
    <div className={styles.plot} aria-hidden="true">
      <div className={styles.yAxis} data-single={bottom === null ? '' : undefined}>
        <span>{top}</span>
        {bottom !== null && <span>{bottom}</span>}
      </div>
      <div className={styles.canvas}>
        {band && <span className={styles.bandLabel}>{band.label}</span>}
        <Chart
          points={points}
          line={line}
          yRange={yRange}
          height={CHART_HEIGHT}
          {...(band && { band: { from: band.from, to: band.to } })}
        />
      </div>
      <div className={styles.xAxis}>
        <span>{first}</span>
        <span>{last}</span>
      </div>
    </div>
  );
}
