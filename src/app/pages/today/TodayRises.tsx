import type { ReactElement } from 'react';

/** One row of "Hoy subes": the exercise and its formatted target (formatRiseValue). */
export interface Rise {
  name: string;
  value: string;
}

// "Hoy subes" in the "Tu sesión de hoy" card (spec 010 §6.3, plan §6.4): the exercises of today's
// session whose suggestion goes up, in template order. Presentation only: TodayPage filters and
// formats the rows. Skeleton that fixes the interface (T18); the body comes in T19.
export const TodayRises: (props: { rises: Rise[] }) => ReactElement | null = () => <div />;
