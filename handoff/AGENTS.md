# Notes for AI agents continuing this work

You are picking up a working in-browser React prototype. Read `README.md` first for orientation, then this file for the working agreements.

## House rules

1. **No build step.** Do not introduce Vite, webpack, or a bundler unless the user explicitly asks. The whole point of this prototype is `serve + reload`. Babel-standalone transpiles JSX in the browser.
2. **No `import` / `export`.** Every script attaches to `window.*` or runs as `<script type="text/babel">` and uses globals. Adding ES module syntax breaks the load order in `Workflow.html`.
3. **Script order in `Workflow.html` is load-bearing.** New plain-JS modules go before the JSX block. New JSX components go in the JSX block, after their dependencies.
4. **State is one object in `localStorage`.** Key: `workflow_v1`. All mutations route through `setState` in `app/App.jsx` so the persistence effect catches them. Don't write to `localStorage` directly from leaf components.
5. **Recoveries are derived, not stored.** Recompute via `window.workflowStore.deriveRecoveries(state, route, elements)`. The one exception is `cast.recoverySnapshot`, which freezes a fit at cast-time so historic predictions don't mutate.
6. **Element column ordering is canonical.** Use `window.workflowStore.allElements(state)`. Don't sort alphabetically inline.
7. **Cast IDs follow `YY-NNN`.** Use `window.workflowStore.nextCastId(state.casts)` — never invent IDs.
8. **Numbers are mono.** Any cell that displays a number should use `font-family: var(--mono)`. Headings and labels stay in `var(--font)`.

## Adding a feature — checklist

- [ ] Read `design files/ANALYSIS.md` to see if it's already on the roadmap and at what priority.
- [ ] Locate the right view (`app/*.jsx`) and the relevant store/predict helper.
- [ ] If you need new state, extend the shape in `app/store.js` and add a migration in `migrateFromCSVs` / `load`.
- [ ] If you need a new derivation, put it in `store.js` (data shape) or `predict.js` (regression / scoring) — not in components.
- [ ] Wire mutations through `App.jsx`, not directly in leaves.
- [ ] Match existing styling: dark surface, mono numbers, 12–13px body, `var(--accent)` for primary actions, confidence colors `green / yellow / red / dim`.
- [ ] Smoke test by clicking through Casts → Routes → Feedstocks. Backup/Restore round-trip if you changed state shape.

## Things that look broken but aren't

- **Babel warns about `react-dom`** — expected, it's the dev build via CDN.
- **First load with no `localStorage` AND no `uploads/*.csv` is empty.** That's by design — the migration silently fails and you get `emptyState()`.
- **Two routes can have the same name.** Known gap (`#14` in ANALYSIS.md).
- **`uploads/*.csv` are read once** then ignored forever. Subsequent loads use `localStorage`. To re-seed, click **Reset**.

## Things to confirm with the user before doing

- Adding a build step / bundler / TypeScript.
- Migrating to IndexedDB (mentioned in ANALYSIS as a future option).
- Splitting `Workflow.html` into multiple HTML pages.
- Adding any external runtime dependency beyond what's already in `Workflow.html` (`papaparse`, React, Babel).

## Roadmap order (agreed with user)

1. In-app batch job builder (#6)
2. Uncertainty propagation / composition CI (#2)
3. Bulk intercept set (#10)
4. Result history & comparison (#4)
5. Recovery rate overview chart (#9)

Pick from the top unless the user redirects.
