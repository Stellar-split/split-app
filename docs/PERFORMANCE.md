# Performance benchmarking and monitoring

## Overview

Performance is tracked at two levels:

1. **Real User Monitoring (RUM)** — Core Web Vitals (LCP, CLS, INP, FCP, TTFB)
   are collected in production via `src/lib/performanceMonitoring.ts`, wired
   up from `instrumentation-client.ts`. Metrics are forwarded to Sentry as
   measurements (`Sentry.setMeasurement`) when `NEXT_PUBLIC_SENTRY_DSN` is
   configured, giving per-metric trends/dashboards for free in the Sentry
   Performance UI.
2. **Synthetic / lab monitoring in CI** — [Lighthouse CI](https://github.com/GoogleChrome/lighthouse-ci)
   (`.github/workflows/performance.yml`, config in `lighthouserc.json`) runs
   a production build and audits the home page, dashboard, and new-invoice
   pages on every PR and on pushes to `main`.

## Baseline metrics / budgets

Budgets mirror the thresholds the Web Vitals program uses for "good" vs
"needs-improvement" vs "poor", defined in `PERFORMANCE_BUDGETS` in
`src/lib/performanceMonitoring.ts`:

| Metric | Good | Poor (regression) |
| --- | --- | --- |
| LCP | ≤ 2500ms | > 4000ms |
| CLS | ≤ 0.1 | > 0.25 |
| INP | ≤ 200ms | > 500ms |
| FCP | ≤ 1800ms | > 3000ms |
| TTFB | ≤ 800ms | > 1800ms |

Lighthouse CI enforces a parallel, lab-measured set of budgets in
`lighthouserc.json` (performance score ≥ 0.8, LCP ≤ 4000ms, CLS ≤ 0.25, TBT ≤
600ms), run 3x per URL and averaged to reduce noise.

## Regression detection

`isRegression(name, value)` in `src/lib/performanceMonitoring.ts` flags any
RUM metric that crosses its "poor" threshold. In production this triggers a
`Sentry.captureMessage` warning (tagged with the metric and page path); in
CI, Lighthouse CI's `assert` block fails the build outright when a budget is
violated (`error` level assertions) or annotates the PR (`warn` level
assertions).

## Dashboards

- **Sentry → Performance** shows trends for each Web Vital measurement over
  time, filterable by release and page path.
- **Lighthouse CI** uploads a report per run (temporary public storage by
  default — point `upload.target` at your own LHCI server or Github status
  check storage for a persistent, shareable trend view).

## Memoization strategy

React memoization is applied selectively — only where a render is measurably
expensive or where referential stability is required to keep a memoized child
from re-rendering. Blanket memoization is avoided because the comparison cost
and memory overhead can outweigh the savings on cheap components.

### `useMemo`

Used for values that are **derived** from props/state and are either expensive
to compute or must keep a stable identity:

- **Derived collections** (filtered/sorted/aggregated lists, grouped totals,
  lookup maps) — recomputed only when their source data or filter inputs
  change, not on every keystroke or unrelated parent render.
- **Context provider values** — the object passed to a context provider is
  wrapped in `useMemo` so consumers don't re-render whenever the provider's
  parent re-renders with an otherwise identical value.
- **Configuration objects** handed to memoized children or third-party
  components (chart options, table column definitions) — a fresh object
  literal each render would defeat `React.memo` on the child.

Rule of thumb: memoize when the computation is O(n) over a non-trivial
collection, or when the value is a dependency of another hook/memoized child.
Do **not** memoize trivial expressions (string concatenation, a single
property read, small arithmetic) — the hook itself costs more than the work.

### `useCallback`

Used for **function props passed to memoized children** and for callbacks that
appear in another hook's dependency array:

- Event handlers (row select, sort toggle, form field change, modal
  open/close) passed down to `React.memo`-wrapped list items or rows, so the
  child's props stay referentially equal across parent renders.
- Handlers used inside `useEffect` dependency lists, to avoid re-subscribing
  or re-fetching on every render.
- Callbacks returned from custom hooks, so consumers can safely depend on them.

Handlers that are only used inline within the same component (e.g. an
`onClick` on a plain `<button>` that isn't memoized) are left as plain
functions.

### `React.memo`

Applied to **leaf/presentational components** that render often with the same
props — list rows, table cells, cards, and icon/badge components — especially
when they sit inside a frequently updating parent (search input, live
counters, drag interactions). Components that always receive new props, or
that are cheap to render, are not wrapped.

### Keeping the strategy sound

- Every `useMemo`/`useCallback` dependency array lists exactly the values the
  computation/handler reads; no missing or extra dependencies.
- Memoization is paired: a `React.memo` child is only useful if its parent
  passes stable props (via `useMemo`/`useCallback`).
- Changes are validated with the React DevTools Profiler (or the memoization
  test suite, `src/__tests__/memoization.test.tsx`) to confirm a real reduction
  in renders/commit time before keeping the memo.

## Bundle analysis

Bundle size is analyzed with the Next.js built-in analyzer
(`@next/bundle-analyzer`), wired into `next.config` behind an environment
flag.

### Running an analysis

```bash
ANALYZE=true npm run build
```

This produces an interactive treemap (`.next/analyze/client.html` and
`.next/analyze/server.html`) that opens in the browser, breaking the client
and server bundles down by route, chunk, and package.

### Dashboard

The treemap is the dashboard: each rectangle is a module or package, sized by
its parsed/gzipped contribution to the bundle. Use it to:

- Spot the largest first-load chunks per route.
- Identify duplicate copies of the same library across chunks.
- See which dependencies are pulled into the client bundle when they are only
  needed on the server.

### Reporting

- Run `ANALYZE=true npm run build` before and after a dependency or
  code-splitting change and compare the route-level sizes in the generated
  report.
- The bundle analysis test suite (`src/__tests__/bundleAnalysis.test.tsx`)
  asserts the analysis configuration, report generation, and size thresholds
  so regressions are caught in CI.
- Attach or summarize the treemap findings in the PR description when a change
  meaningfully affects bundle size.

### Optimization hints

When the report shows a problem, apply the matching fix:

- **Large dependency in a client chunk** → move it to a server component, or
  load it with `next/dynamic` / `React.lazy` behind a user interaction.
- **Duplicate package copies** → dedupe via `npm dedupe` / dependency
  overrides, or align versions.
- **Heavy library used for one feature** (date, chart, markdown, icon sets) →
  import only the needed submodules (tree-shakeable imports) or swap for a
  lighter alternative.
- **Large route chunk** → split below-the-fold sections with dynamic imports
  and `Suspense` boundaries.
- **Unused exports pulled in** → verify tree-shaking (ESM imports, no
  side-effectful barrel files).

## Extending

- Add a new RUM metric: extend `MetricName` and `PERFORMANCE_BUDGETS` in
  `src/lib/performanceMonitoring.ts`, then emit it from
  `initPerformanceMonitoring()`.
- Add a new audited route: add its URL to `lighthouserc.json`'s
  `collect.url` array.
