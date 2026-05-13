# Workflow — Handoff

A metallurgical alloy planning + analysis workspace. This bundle contains the **current working prototype** (`Workflow.html`) plus context for getting it running locally and continuing development.

> **Status:** functional prototype, single-page HTML + in-browser React via Babel. Persists to `localStorage`. No build step yet. Ready to run via any static server.

---

## 1. Quick start (local)

```bash
# clone the repo (after you've pushed it — see §2)
git clone <your-repo-url> workflow
cd workflow

# serve it — pick ONE:
python3 -m http.server 5173
#   or
npx serve -l 5173 .
#   or
npx http-server -p 5173 .
```

Then open <http://localhost:5173/Workflow.html>.

> **Don't open the file with `file://`.** The app fetches `uploads/*.csv` for first-run migration; browsers block `fetch` on `file://`.

### First run
- On first load, the app tries to migrate seed CSVs from `uploads/` into `localStorage` (key: `workflow_v1`).
- After that, all state lives in `localStorage`. Use the top-right **Backup…** / **Restore…** / **Reset** buttons in the chrome to manage it.

---

## 2. Putting it in a Git repo

From the project root (one level up from `handoff/` — i.e. wherever `Workflow.html` lives):

```bash
git init
git branch -M main

# .gitignore
cat > .gitignore <<'EOF'
.DS_Store
node_modules/
dist/
.env
.vscode/
EOF

git add .
git commit -m "Initial commit: Workflow prototype"

# Then create an empty repo on GitHub/GitLab and:
git remote add origin git@github.com:<you>/workflow.git
git push -u origin main
```

If you'd rather not commit the seed CSVs in `uploads/` (they may contain real lab data), add `uploads/*.csv` to `.gitignore` and document the expected schema in the repo README — `oc/DataParser.js` is the source of truth for what the parser expects.

---

## 3. What this app is

A two-mode workspace for casting alloy development:

| Mode | What it does |
|---|---|
| **Casts** | Plan a target composition → calculate a charge → record actual weights → enter measured composition. Each cast is a row in the central log. |
| **Routes** | A "route" is a set of historical casts with shared furnace/process conditions. Within a route, the app fits **per-element recovery rate regressions** (linear, optionally constrained intercept) from `mass_in → mass_out`. Those rates feed back into Cast planning predictions. |
| **Feedstocks** | The ingredient library: each feedstock has an elemental composition (%). |

### Data flow
```
Feedstocks (composition %)
        │
        ▼
Cast.chargeActual (g per feedstock) ─► mass_in[el]
                                          │
                                          ▼
                                   Recovery fit (per route, per element)
                                          │  slope * mass_in + intercept
                                          ▼
                                   Predicted mass_out[el]  ─► Predicted composition %
                                          ▲
                                          │
                                  Cast.measured.composition (ground truth)
```

### State shape (single localStorage object, key `workflow_v1`)
```ts
{
  version: 1,
  feedstocks: Feedstock[],
  casts:      Cast[],
  routes:     Route[],
}
```
Full TypeScript-ish definitions are at the bottom of this file (§9).

---

## 4. File map

```
Workflow.html                  Entry point. Loads everything via <script> tags.
app/
  App.jsx                      Root component — state, routing, persistence, mounts tabs
  Chrome.jsx                   Top nav, toast + confirm primitives (window.useToast / useConfirm)
  CastsList.jsx                Casts table + filters
  CastDetail.jsx               Single cast: target / charge / processing / measured
  RoutesList.jsx               Routes table
  RouteWorkspace.jsx           Per-route regression workspace (recovery fitting, residuals, outliers)
  Feedstocks.jsx               Feedstocks CRUD
  NewCastModal.jsx             "+ New cast" creation flow
  store.js                     State shape, persistence, CSV migration, derivations
  predict.js                   predictFromCharge, route fit metadata, confidence levels, outlier scoring
  exporters.js                 CSV / JSON export + JSON backup/restore
  styles.css                   Global styles + design tokens (CSS vars)
oc/                            Domain core, lifted from OptiComp 2.0:
  data.js                        scatter-point builder for regression UI
  utils.js                       linearRegression, linearRegressionConstrained, helpers
  optimize.js                    constrained projected-gradient-descent optimizer (charge → target)
  DataParser.js                  parseFeedstockCompositions, parseFeedstockWeights, parseCastCompositions
uploads/                       Seed CSVs for first-run migration (optional)
```

There is no bundler. Babel-standalone transpiles JSX in the browser. Plain JS files (`store.js`, `predict.js`, `oc/*.js`, `exporters.js`) attach to `window.*` namespaces.

---

## 5. Important conventions

- **No imports.** Every script either attaches to `window` or runs as a `<script type="text/babel">` and uses globals directly. Order in `Workflow.html` matters — keep `store.js` → `predict.js` → `exporters.js` before any JSX.
- **All state changes go through `setState` in `App.jsx`.** A `useEffect` in `App` flushes to `localStorage` on every state change.
- **Recovery fits are derived, not stored.** `workflowStore.deriveRecoveries(state, route, elements)` recomputes from raw cast measurements. Memoize at the call site if you need to.
- **Cast IDs** are `YY-NNN` (e.g. `26-014`). Old `C-YYYY-NNN` IDs from migration still parse.
- **Element ordering** is fixed in `store.js#allElements` — common steel elements first (C, Si, Mn, Cr, …), unknown elements alphabetical at the end.

---

## 6. About the design fidelity

This is a **functional prototype**, not a final design. Visual treatment is deliberately utilitarian — dark surface, mono numerics, minimal ornamentation. If you're recreating this in a target codebase:

- **Behaviour is hi-fi** — match the data flow, regression behaviour, persistence model, and interaction patterns exactly. Outlier scoring, confidence levels (`high/med/low`), and recovery-fit constraints (`free/zero/custom intercept`, custom slope override) are load-bearing.
- **Visuals are mid-fi** — the layout, density, and information hierarchy are intentional and should be preserved, but you may swap the styling layer for your codebase's existing design system. Tokens are documented in §8.

---

## 7. Roadmap (from `design files/ANALYSIS.md`)

Agreed implementation order:

1. **In-app batch job builder** — currently batch jobs must be hand-edited as CSV.
2. **Uncertainty propagation** — push regression SE through to a CI on output composition.
3. **Bulk intercept set** — apply zero/custom intercept across all elements in one action.
4. **Result history & comparison** — calc results vanish on recalc; persist + compare runs.
5. **Recovery rate overview chart** — at-a-glance view of all element fits + R² instead of one-at-a-time.

Lower-priority items (export-as-route, mass targets, completeness checks, keyboard shortcuts, etc.) are listed in `design files/ANALYSIS.md`.

---

## 8. Design tokens (from `app/styles.css`)

```css
--bg:        #0d1117    /* page */
--surface:   #161b22    /* card */
--surface2:  #1c2333    /* input bg */
--surface3:  #252d3d    /* hover */
--border:    #21262d
--border2:   #2d3340
--text:      #e6edf3
--muted:     #7d8590
--dim:       #4a5360
--accent:    #2dd4bf    /* teal — primary action, focus ring */
--green:     #4ade80    /* high confidence, success */
--yellow:    #facc15    /* medium confidence, warning */
--red:       #f87171    /* low confidence, danger */
--blue / --purple / --orange   /* incidental */

--font:  'Inter', system-ui, sans-serif
--mono:  'JetBrains Mono', ui-monospace, monospace
```

Density: 12–13px body, 11–12px controls, mono everywhere a number appears.

---

## 9. Type sketch

```ts
type Element = 'C' | 'Si' | 'Mn' | 'Cr' | /* … */ | string;

interface Feedstock {
  id: `fs_${string}`;
  name: string;
  composition: Record<Element, number>;  // %
  created: string;                       // ISO
}

interface Cast {
  id: `${string}-${string}`;             // "26-014"
  name: string;
  status: 'planned' | 'cast' | 'measured' | 'cancelled';
  target: Record<Element, number>;       // % target composition
  mass: number;                          // total g
  routeId: string | null;
  chargeCalculated: Record<FeedstockId, number>;  // g, optimizer output
  chargeActual:     Record<FeedstockId, number>;  // g, what the operator weighed
  processing: { steps: ProcStep[]; notes: string };
  measured: { composition: Record<Element, number>; recordedAt: string } | null;
  recoverySnapshot: Record<Element, Fit> | null;  // route fit at time of cast
  notes: string;
  created: string;
  updated: string;
}

interface Route {
  id: `r_${string}`;
  name: string;
  description: string;
  includedCastIds: string[];                       // which casts feed the regression
  elementOptions: Record<Element, {
    forceMode: 'free' | 'zero' | 'custom';
    customIntercept: string;                       // user input, parsed at use
    customSlope: string;
    useCustomSlope: boolean;
  }>;
  created: string;
  updated: string;
}

interface Fit {
  slope: number;
  intercept: number;
  rSquared: number | null;
  slopeSE: number | null;
  n: number;
  isCustomSlope?: boolean;
}
```

---

## 10. Testing notes

There are no automated tests. Manual smoke flow:

1. Hit **Reset** → confirm. CSV migration repopulates state.
2. Open any measured cast → verify Target / Charge / Measured panels render.
3. Routes → open the Default route → toggle a cast off in any element's strip; confirm fit slope/R² update.
4. New Cast → step through → confirm predicted composition uses route recoveries.
5. **Backup…** → save JSON. **Reset**. **Restore…** with that JSON. State should be identical.

---

## 11. Source of truth files

For data semantics: `app/store.js`, `app/predict.js`, `oc/optimize.js`, `oc/utils.js`.
For UI patterns: `app/Chrome.jsx` (toast/confirm), `app/RouteWorkspace.jsx` (the most complex view).
For roadmap: `design files/ANALYSIS.md`.

If anything in this README disagrees with the code, the code wins — update the README.
