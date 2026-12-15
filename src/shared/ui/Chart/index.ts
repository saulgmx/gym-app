// Imported as `@/shared/ui/Chart`, never through the `@/shared/ui` barrel, so uPlot stays out of
// the initial bundle (spec 012 plan §6.3; dependency-cruiser `chart-only-in-lazy-pages`).
export { Chart } from './Chart';
export type { ChartPoint, ChartProps, ChartTone } from './chart-options';
