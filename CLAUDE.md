# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this project is

A metallurgical alloy planning workspace (`Workflow.html`) for casting development. Users plan target compositions, calculate charges, record actual weights, enter measured compositions, and fit per-element recovery rate regressions from historical casts. See `handoff/README.md` for a full orientation, `handoff/AGENTS.md` for the agent working-agreement (overlaps with this file but has an "Adding a feature" checklist), and `design files/ANALYSIS.md` if you're not sure where to start — it's the prioritized roadmap source.

## Running the app

No build step — serve the root directory and open `Workflow.html` via HTTP (not `file://`):

```bash
python3 -m http.server 5173   # on Windows this is usually `python -m http.server 5173`
# or
npx serve -l 5173 .
```

Then open `http://localhost:5173/Workflow.html`.

On first load the app migrates seed CSVs from `uploads/` into `localStorage` (key: `workflow_v1`). Use **Backup / Restore / Reset** in the top-right chrome to manage state.

There is no test suite. Manual smoke flow is documented in `handoff/README.md §10`.

## Architecture

### No modules, no bundler

Every script either attaches to `window.*` or runs as `<script type="text/babel">`. There are no `import`/`export` statements. Babel-standalone transpiles JSX in the browser. **Script order in `Workflow.html` is load-bearing:**

1. Plain-JS domain libs (`oc/*.js`) — must come first
2. Plain-JS app modules (`app/store.js` → `app/predict.js` → `app/exporters.js`)
3. JSX components (`app/Chrome.jsx` → … → `app/App.jsx`) — must come last

New plain-JS modules go before the JSX block. New JSX components go inside the JSX block after their dependencies.

### State

All state lives in one `localStorage` object (`workflow_v1`):

```
{ version, feedstocks: Feedstock[], casts: Cast[], routes: Route[] }
```

- **All mutations route through `setState` in `app/App.jsx`** — a `useEffect` there flushes to `localStorage`. Never write to `localStorage` directly from leaf components.
- **Recovery fits are derived, not stored.** Call `window.workflowStore.deriveRecoveries(state, route, elements)`. The only exception is `cast.recoverySnapshot`, which freezes a fit at cast-time.
- New state shapes need a migration in `app/store.js` (`migrateFromCSVs` / `load`).

### Key globals

| Global | Source | Purpose |
|---|---|---|
| `window.workflowStore` | `app/store.js` | Persistence, state shape, derivations, element ordering |
| `window.workflowPredict` | `app/predict.js` | `predictFromCharge`, `computeRouteFitMeta`, `confidenceLevel`, outlier scoring |
| `window.workflowExport` | `app/exporters.js` | CSV/JSON export, backup/restore |
| `window.getScatterPoints` | `oc/data.js` | Scatter data builder for regression UI |
| `window.linearRegression` / `window.linearRegressionConstrained` | `oc/utils.js` | Regression math |
| `window.optimizeCharge` | `oc/optimize.js` | Projected-gradient-descent charge optimizer |

### File roles

- `app/App.jsx` — root component, state, routing, persistence
- `app/Chrome.jsx` — top nav, `window.useToast`, `window.useConfirm` primitives
- `app/RoutesList.jsx` — routes table (list view feeding into `RouteWorkspace`)
- `app/RouteWorkspace.jsx` — most complex view: per-element regression, residuals, outliers
- `app/store.js` / `app/predict.js` — source of truth for data semantics
- `oc/optimize.js` — constrained charge optimizer
- `oc/DataParser.js` — CSV parsing (source of truth for expected column schemas)
- `design files/ANALYSIS.md` — full roadmap with priority order

### IDs and ordering

- **Cast IDs:** `YY-NNN` (e.g. `26-014`). Always use `window.workflowStore.nextCastId(state.casts)` — never invent IDs.
- **Element ordering:** canonical, defined in `store.js#allElements`. Use `window.workflowStore.allElements(state)` — never sort inline.

## Conventions

- Numbers in the UI use `font-family: var(--mono)`. Labels and headings use `var(--font)`.
- Confidence colors: `--green` (high), `--yellow` (med), `--red` (low), `--dim` (none). Primary action: `--accent` (teal).
- New derivations belong in `store.js` (data shape) or `predict.js` (regression/scoring), not in components.

## Things that look broken but aren't

- Babel warns about `react-dom` in console — expected, it's the dev build via CDN.
- First load with no `localStorage` AND no `uploads/*.csv` lands on `emptyState()` silently — the migration fails quietly by design.
- `uploads/*.csv` are read once on first migration, then ignored forever. Subsequent loads use `localStorage`. To re-seed, click **Reset**.
- Two routes can have the same name — known gap (`#14` in ANALYSIS.md), not a bug to fix on sight.

## Things to confirm with the user before doing

- Adding a build step, bundler, or TypeScript
- Migrating state to IndexedDB
- Splitting `Workflow.html` into multiple HTML pages
- Adding runtime dependencies beyond `papaparse`, React, and Babel

## Roadmap (agreed priority order)

1. In-app batch job builder (#6 in ANALYSIS.md)
2. Uncertainty propagation / composition CI (#2)
3. Bulk intercept set (#10)
4. Result history & comparison (#4)
5. Recovery rate overview chart (#9)
