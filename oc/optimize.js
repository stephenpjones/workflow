// optimize.js — constrained optimizer for alloy composition
// Exported to window: runOptimization, projectBoxSimplex
(function () {

  /* ── Project x onto {sum=S, lb<=x<=ub} via bisection on Lagrange multiplier ── */
  function projectBoxSimplex(x, S, lb, ub) {
    const n = x.length;
    const sumUb = ub.reduce((a, b) => a + b, 0);
    const sumLb = lb.reduce((a, b) => a + b, 0);
    if (sumUb <= S) return ub.slice();
    if (sumLb >= S) return lb.slice();

    const f = lam => x.reduce((s, xi, i) => s + Math.min(Math.max(xi - lam, lb[i]), ub[i]), 0) - S;
    let lo = Math.min(...x.map((xi, i) => xi - ub[i]));
    let hi = Math.max(...x.map((xi, i) => xi - lb[i]));
    for (let iter = 0; iter < 80; iter++) {
      const mid = (lo + hi) / 2;
      if (f(mid) > 0) lo = mid; else hi = mid;
      if (hi - lo < 1e-12) break;
    }
    const lam = (lo + hi) / 2;
    return x.map((xi, i) => Math.min(Math.max(xi - lam, lb[i]), ub[i]));
  }

  /* ── Compute predicted output composition from feedstock weights ────────────
     Returns { comp: {el: fraction}, mOut: {el: g}, totalOut: g }
     Uses full recovery model: m_out[el] = slope * m_in[el] + intercept
  ──────────────────────────────────────────────────────────────────────────── */
  function predictComposition(w, fsArr, allEls, compMat, recov) {
    // Input masses
    const mIn = {};
    for (const el of allEls) {
      mIn[el] = 0;
      for (let j = 0; j < w.length; j++) mIn[el] += compMat[el][j] * w[j];
    }
    // Output masses (apply recovery: slope + intercept) — guard against missing entries
    const mOut = {};
    for (const el of allEls) {
      const rr = recov[el] || { slope: 1, intercept: 0 };
      mOut[el] = Math.max(0, (rr.slope ?? 1) * mIn[el] + (rr.intercept ?? 0));
    }
    const totalOut = allEls.reduce((s, el) => s + mOut[el], 0);
    const comp = {};
    for (const el of allEls) comp[el] = totalOut > 0 ? mOut[el] / totalOut : 0;
    return { comp, mOut, mIn, totalOut };
  }

  /* ── Projected gradient descent ─────────────────────────────────────────── */
  function solveComposition(fsArr, targets, maxConstraints, W, lb, ub, recoveryRates) {
    const n = fsArr.length;
    if (n === 0) return [];
    if (targets.length === 0 && maxConstraints.length === 0) {
      return projectBoxSimplex(Array(n).fill(W / n), W, lb, ub);
    }

    /* Pre-build element set and composition matrix */
    const allEls = [...new Set(fsArr.flatMap(fs => Object.keys(fs.composition)))];
    const compMat = {};
    for (const el of allEls) {
      compMat[el] = fsArr.map(fs => (fs.composition[el] ?? 0) / 100);
    }
    const recov = {};
    for (const el of allEls) {
      const r = recoveryRates[el];
      recov[el] = { slope: r?.slope ?? 1.0, intercept: r?.intercept ?? 0.0 };
    }

    /* Gradient of the loss w.r.t. w[k]
       ∂comp[el]/∂w_k = (slope[el]*compMat[el][k]*totalOut - mOut[el]*dTotalOut_k) / totalOut²
       where dTotalOut_k = Σ_el' slope[el']*compMat[el'][k]
    */
    function computeLossAndGrad(w) {
      const { comp, mOut, totalOut } = predictComposition(w, fsArr, allEls, compMat, recov);
      if (totalOut < 1e-12) return { loss: Infinity, grad: Array(n).fill(0), comp };

      /* dTotalOut/dw_k */
      const dTot = Array(n).fill(0);
      for (const el of allEls) {
        for (let k = 0; k < n; k++) dTot[k] += recov[el].slope * compMat[el][k];
      }

      let loss = 0;
      const grad = Array(n).fill(0);

      /* Target terms */
      for (const { element, targetPct } of targets) {
        const err = (comp[element] ?? 0) - targetPct;
        loss += err * err;
        if (Math.abs(err) < 1e-14) continue;
        for (let k = 0; k < n; k++) {
          const dm = recov[element].slope * compMat[element][k];
          const dc = (dm * totalOut - mOut[element] * dTot[k]) / (totalOut * totalOut);
          grad[k] += 2 * err * dc;
        }
      }

      /* Max element soft-penalty: (max(0, comp[el] - maxPct))² × λ */
      const LAMBDA = 1e4;
      for (const { element, maxPct } of maxConstraints) {
        const excess = (comp[element] ?? 0) - maxPct;
        if (excess <= 0) continue;
        loss += LAMBDA * excess * excess;
        for (let k = 0; k < n; k++) {
          const dm = recov[element].slope * compMat[element][k];
          const dc = (dm * totalOut - mOut[element] * dTot[k]) / (totalOut * totalOut);
          grad[k] += 2 * LAMBDA * excess * dc;
        }
      }

      return { loss, grad, comp };
    }

    let w = projectBoxSimplex(Array(n).fill(W / n), W, lb, ub);
    let bestLoss = Infinity;
    let bestW = w.slice();
    let alpha = W * 0.08;

    for (let iter = 0; iter < 8000; iter++) {
      const { loss, grad } = computeLossAndGrad(w);

      if (loss < bestLoss) { bestLoss = loss; bestW = w.slice(); }
      if (loss < 1e-14) break;

      /* Armijo backtracking */
      let stepped = false;
      for (let bt = 0; bt < 30; bt++) {
        const wTry = projectBoxSimplex(w.map((wi, j) => wi - alpha * grad[j]), W, lb, ub);
        const { loss: lossTry } = computeLossAndGrad(wTry);
        if (lossTry < loss) {
          w = wTry; alpha = Math.min(alpha * 1.2, W * 0.5); stepped = true; break;
        }
        alpha *= 0.5;
      }
      if (!stepped) { alpha = W * 0.08; } // reset step on stall
    }
    return bestW;
  }

  /* ── Public entry point ──────────────────────────────────────────────────── */
  function runOptimization(feedstocks, fsConstraints, elementConfig, totalWeight, recoveryRates) {
    const active = feedstocks.filter(fs => fsConstraints[fs.id]?.on);
    if (!active.length) return null;

    const n = active.length;
    const lb = active.map(fs => Math.max(0, parseFloat(fsConstraints[fs.id]?.min) || 0));
    const ub = active.map(fs => {
      const mx = parseFloat(fsConstraints[fs.id]?.max);
      return isNaN(mx) ? totalWeight : Math.min(mx, totalWeight);
    });

    /* Build target and max-constraint lists */
    const targets = [];
    const maxConstraints = [];
    for (const [el, cfg] of Object.entries(elementConfig)) {
      if (cfg.type === 'target' && cfg.targetValue !== '') {
        const pct = parseFloat(cfg.targetValue);
        if (!isNaN(pct)) targets.push({ element: el, targetPct: pct / 100 });
      }
      if ((cfg.type === 'target' || cfg.type === 'residual') && cfg.maxValue !== '') {
        const mx = parseFloat(cfg.maxValue);
        if (!isNaN(mx)) maxConstraints.push({ element: el, maxPct: mx / 100 });
      }
    }

    const weights = solveComposition(active, targets, maxConstraints, totalWeight, lb, ub, recoveryRates);

    /* ── Build result using correct output-mass denominator ── */
    const allEls = [...new Set(active.flatMap(fs => Object.keys(fs.composition)))];
    const compMat = {};
    for (const el of allEls) compMat[el] = active.map(fs => (fs.composition[el] ?? 0) / 100);
    const recov = {};
    for (const el of allEls) {
      const r = recoveryRates[el];
      recov[el] = { slope: r?.slope ?? 1.0, intercept: r?.intercept ?? 0.0 };
    }

    const { comp, mOut, mIn, totalOut } = predictComposition(weights, active, allEls, compMat, recov);

    const weightMap = {};
    active.forEach((fs, j) => { weightMap[fs.id] = Math.round(weights[j] * 100) / 100; });

    const predictedComp = {};
    for (const el of allEls) predictedComp[el] = (comp[el] ?? 0) * 100;

    const residuals = {};
    for (const [el, cfg] of Object.entries(elementConfig)) {
      if (cfg.type === 'residual') residuals[el] = predictedComp[el] || 0;
    }

    /* RMSE over target elements */
    let rmse = 0;
    for (const tg of targets) {
      const diff = (predictedComp[tg.element] || 0) / 100 - tg.targetPct;
      rmse += diff * diff;
    }
    rmse = targets.length ? Math.sqrt(rmse / targets.length) * 100 : 0;

    return { weights: weightMap, predictedComp, residuals, rmse, mIn, totalOut };
  }

  Object.assign(window, { runOptimization, projectBoxSimplex });
})();
