import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { ErrorFallback } from './errors/ErrorFallback';
import { AppLayout } from './layout/AppLayout';
import { ClosePage } from './pages/close/ClosePage';
import { DayPreviewPage } from './pages/DayPreviewPage';
import { HistoryDetailPage } from './pages/history/HistoryDetailPage';
import { HistoryPage } from './pages/history/HistoryPage';
import { ProgressFallback } from './pages/progress/ProgressFallback';
import { SessionPage } from './pages/SessionPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { TodayPage } from './pages/TodayPage';

// Route table (spec §7.2, spec 000 §6). Exported so tests run it in a memory router.
// React Router ranks the static `cierre` segment above `:exerciseIndex` (AC-24).
// "Progreso" loads apart so uPlot stays out of the initial bundle (spec 012 plan §6.3, AC-31). A
// chunk that fails to download rejects the import() and reaches the route's ErrorFallback.
const ProgressPage = lazy(() => import('./pages/progress/ProgressPage'));

export const routes: RouteObject[] = [
  {
    // Without an errorElement React Router shows its own English error screen (plan §6.11, AC-28).
    errorElement: <ErrorFallback />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <TodayPage /> },
          { path: 'dia/:date', element: <DayPreviewPage /> },
          { path: 'historial', element: <HistoryPage /> },
          { path: 'historial/:workoutId', element: <HistoryDetailPage /> },
          {
            path: 'progreso',
            element: (
              <Suspense fallback={<ProgressFallback />}>
                <ProgressPage />
              </Suspense>
            ),
          },
          { path: 'ajustes', element: <SettingsPage /> },
        ],
      },
      // Without an index, SessionPage picks the first exercise with pending sets (spec 002 plan §6.7).
      { path: 'sesion/:workoutId', element: <SessionPage /> },
      { path: 'sesion/:workoutId/:exerciseIndex', element: <SessionPage /> },
      { path: 'sesion/:workoutId/cierre', element: <ClosePage /> },
      // `replace` keeps the broken URL out of the history (AC-25).
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];

export function createAppRouter() {
  return createBrowserRouter(routes);
}
