# OptiComp 2.0 — Feature Analysis & Improvement Backlog

_Generated: April 29, 2026_

---

## What the app does

A metallurgical alloy composition optimizer. Users import three CSV files (feedstock compositions, feedstock weights per cast, cast final compositions). The **Analysis** tab fits per-element recovery rate regressions (linear, optionally intercept-constrained). The **Calculation** tab uses those rates in a constrained projected-gradient-descent optimizer to find feedstock weights that hit target alloy compositions.

---

## Missing Features

### Critical / High Impact

**1. No "Apply to All" for cast selection**
Each element's cast inclusion must be set individually. Excluding a known bad cast requires clicking through every element. A global cast exclude/include action is absent.

**2. No uncertainty propagation to the optimizer** ← _PLANNED_
The regression SE and CI are computed and displayed in Analysis, but the optimizer uses only point estimates (slope/intercept). No way to see how sensitive the final composition is to regression uncertainty. A confidence interval on the *output composition* is missing.

**3. No Sensitivity Analysis on feedstock weights**
No way to ask: _if I vary one feedstock by ±X g, how does the composition change?_ Core use case in alloy development.

**4. No result history / comparison** ← _PLANNED_
Single-mode calculation results disappear the instant you recalculate. No way to compare Run A vs Run B. Routes save setup state but not result outputs.

**5. No data validation / diagnostics on import**
Malformed CSVs yield only a generic error. No row preview, no column-mapping UI, no check that element column names in feedstock_compositions match those in cast_compositions.

**6. Batch mode has no per-job element config UI** ← _PLANNED_
Batch jobs must be pre-specified in a CSV. No way to build or edit jobs in-app; users must hand-edit files externally.

---

### Medium Impact

**7. No "Export as Route"**
Routes live only in `localStorage` — lost on browser clear. No way to export/import route files to share with colleagues or archive.

**8. No per-element weight (mass) target**
Optimizer targets composition % only. No way to say "I want ≥10 g of this element in output" (mass constraint, not fraction).

**9. No recovery rate overview / summary chart** ← _PLANNED_
Analysis shows one element at a time only. No overview bar chart of all recovery rates + R² quality at a glance without clicking through every element.

**10. No bulk intercept set across all elements** ← _PLANNED_
Forcing all elements to zero intercept (common in mass-balance problems) requires doing it element by element.

**11. No feedstock composition completeness check**
Feedstock panel shows only the first 4 elements. No warning if compositions don't sum to ~100%, which silently corrupts the optimizer.

---

### Polish / Minor

**12. Cast strip has no scroll indicator**
On wide datasets the strip wraps without a count badge or scroll affordance.

**13. "Active elements" filter in Calc tab is unexplained**
When feedstocks are selected, the element table silently shrinks. New users won't know why elements disappeared.

**14. Route names not validated**
Two routes can share the same name with no duplicate warning.

**15. No keyboard shortcuts**
Cmd+Enter to run calculation, arrow keys to step through elements, etc. would benefit power users doing iterative runs.

**16. Data tab "Loaded" button state is misleading**
Clicking "Loaded" does nothing. Should show "Replace…" and allow re-importing a file.

**17. No print/PDF export of Analysis charts**
Export covers Calculation results (CSV/XLSX) but regression charts cannot be exported.

---

## Architectural Observations

- **Routes store full `appData` snapshots** — localStorage can grow very large with big datasets. Consider IndexedDB for data + localStorage for config references.
- **Double `deriveRates` computation** — `App.jsx` and `AnalysisTab.jsx` both compute rates independently. The lifted `recoveryRates` memo in App should be the single source of truth passed down to Analysis as well.

---

## Implementation Order (agreed)

| Priority | Feature | Status |
|----------|---------|--------|
| 1 | **#6** In-app batch job builder | 🔲 Todo |
| 2 | **#2** Uncertainty propagation / composition CI | 🔲 Todo |
| 3 | **#10** Bulk intercept set | 🔲 Todo |
| 4 | **#4** Result history & comparison | 🔲 Todo |
| 5 | **#9** Recovery rate overview chart | 🔲 Todo |
