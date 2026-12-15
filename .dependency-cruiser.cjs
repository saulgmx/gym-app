// Dependency rules checked in CI (ADR-0008). Shared by `npm run lint` and the architecture tests.

/** Allowed module -> module dependencies (architecture §5.1); also read by boundaries.js. */
const MODULE_GRAPH = require('./config/module-graph.json');

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      comment: 'Circular dependencies make modules impossible to reason about in isolation.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'not-to-unresolvable',
      comment:
        'Every import resolves to a file or package (catches typos in the @/ alias). ' +
        'Vite plugin virtual modules (virtual:*) only exist inside Vite.',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true, pathNot: '^virtual:' },
    },
    {
      name: 'shared-no-modules',
      comment: 'shared is the bottom of the graph: it never depends on app or modules (AC-8).',
      severity: 'error',
      from: { path: '^src/shared/' },
      to: { path: '^src/(app|modules)/' },
    },
    {
      name: 'domain-is-pure',
      comment:
        'Domain code is plain TypeScript: no UI, persistence or state libraries (P-5, AC-7).',
      severity: 'error',
      from: { path: '^src/modules/[^/]+/domain/' },
      to: { path: 'node_modules/(react|react-dom|dexie|zustand)(/|$)' },
    },
    {
      name: 'uplot-only-in-chart',
      comment:
        'Only shared/ui/Chart may import uPlot, so it stays out of the initial bundle ' +
        '(ADR-0004, spec 012 plan §6.3).',
      severity: 'error',
      from: { pathNot: '^src/shared/ui/Chart/' },
      to: { path: 'node_modules/uplot/' },
    },
    {
      name: 'chart-only-in-lazy-pages',
      comment:
        'Chart pulls uPlot in: only pages loaded with React.lazy may import it ' +
        '(spec 012 plan §6.3).',
      severity: 'error',
      from: { pathNot: '^src/(app/pages/progress|shared/ui/Chart)/' },
      to: { path: '^src/shared/ui/Chart/' },
    },
    ...Object.entries(MODULE_GRAPH).map(([from, allowed]) => ({
      name: 'module-graph',
      comment: `${from} may only depend on: ${allowed.join(', ') || 'no other module'} (architecture §5.1, AC-5).`,
      severity: 'error',
      from: { path: `^src/modules/${from}/` },
      to: { path: `^src/modules/(?!(${[from, ...allowed].join('|')})/)` },
    })),
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.app.json' },
    // Exports-only packages (no "main", e.g. react-router 8) resolve through package.json "exports".
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
    },
  },
};
