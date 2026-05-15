# Codebase sweep — TODO

All items below were addressed in the sweep pass.

## 🔴 Bugs / correctness

- [x] **1. r2/rSquared & slopeSE naming mismatch.** Normalized fit objects in `store.js#deriveRecoveries` — adds `rSquared` alias and a properly-computed `slopeSE` (`se/sqrt(Sxx)` for free, `se/sqrt(Sxx_raw)` for constrained). All consumers (`predict.js`, `RouteWorkspace.jsx`, `exporters.js`) now show real R² and SE values, and `confidenceLevel` can return `high` again.
- [x] **2. `balanceElement` silently dropped.** Added to the cast shape in `store.js#newCast`.
- [x] **3. `fmtTarget` ignores canonical element ordering.** `CastsList.jsx` now sorts target keys via `allElements`.
- [x] **4. `importBackupFromFile` hangs on cancel.** Added `oncancel` + window-focus fallback in `exporters.js`. Settles the promise exactly once.
- [x] **5. `nextCastId` not year-scoped.** `store.js` now matches only IDs whose YY matches the current year (and the old `C-YYYY-NNN` for the same year).
- [x] **6. O(N²) sigma in RegressionPlot.** Hoisted `sigma` out of `points.map` in `RouteWorkspace.jsx`.
- [x] **7. SlopeSE isn't actually SE of slope.** Fixed in #1.

## 🟡 Smaller issues

- [x] **8. Dead files.** Deleted `app/Routes.jsx` and `app/PlanCast.jsx`.
- [x] **9. Unused `onAdvance` props.** Removed from `CastDetail.jsx` (incl. the unused outer `advance` helper).
- [x] **10. `tCritical` table too sparse.** Filled in df=6..120 in `oc/utils.js`.
- [x] **11. No error boundary.** Added a top-level `ErrorBoundary` in `App.jsx` with a Reload button and an emergency Backup-from-localStorage button.
- [x] **12. Silent localStorage save failures.** `store.js#save` returns a status; `App.jsx` toasts (once) when it fails and re-arms when it recovers.
- [x] **13. `useToast` setTimeout not cleared on unmount.** `Chrome.jsx` now tracks active timeouts in a ref and clears them on unmount.
- [x] **14. balanceEl reachability not validated.** `NewCastModal.jsx#runCalc` throws when the balance element isn't in any selected feedstock.
- [x] **15. `err.message` may be undefined.** `Feedstocks.jsx` coalesces with `String(err)`.

## 🟢 QoL

- [x] **16. Clickable stage strip.** Each `.stage` is now a `role="button"` that scrolls to the corresponding `cd-stage-N` anchor (with Enter/Space support).
- [x] **17. Cancel from any stage.** `CastDetail` shows the Cancel button for any cast that isn't `measured` or `cancelled`. Confirm wording updated.
- [x] **18. Cancelled-filter chip.** Added to `CastsList`.
- [x] **19. Show measurement timestamp.** `MeasuredSection` summary now includes "recorded YYYY-MM-DD" when not editing.
- [x] **20. Snapshot-vs-current drift indicator.** `TargetSection` flags elements whose route-fit slope has drifted ≥10% from the cast's `recoverySnapshot`, but only for unmeasured/uncancelled casts.
- [x] **21. Enter-advances in NewCastModal.** Bare Enter advances steps (or runs/submits on the Calculate step). Skipped when focus is on a `<textarea>`, `<select>`, contentEditable, or with a modifier held.
