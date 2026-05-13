(function () {

  const ATOMIC_WEIGHTS = {
    C: 12.011, Mn: 54.938, Si: 28.086, Cr: 51.996, Mo: 95.96,
    V: 50.942, Ni: 58.693, W: 183.84, Co: 58.933, Fe: 55.845,
    Cu: 63.546, Al: 26.982, Ti: 47.867, Nb: 92.906, N: 14.007,
    P: 30.974, S: 32.06, B: 10.811, Zr: 91.224
  };

  function linearRegression(points) {
    const n = points.length;
    if (n < 2) return null;
    let sx = 0, sy = 0, sxy = 0, sx2 = 0;
    for (const p of points) { sx += p.x; sy += p.y; sxy += p.x * p.y; sx2 += p.x * p.x; }
    const denom = n * sx2 - sx * sx;
    if (Math.abs(denom) < 1e-12) return null;
    const slope     = (n * sxy - sx * sy) / denom;
    const intercept = (sy - slope * sx) / n;
    const xbar      = sx / n;
    const yMean     = sy / n;
    const Sxx       = sx2 - sx * sx / n;
    const ssTot = points.reduce((s, p) => s + (p.y - yMean) ** 2, 0);
    const ssRes = points.reduce((s, p) => s + (p.y - (slope * p.x + intercept)) ** 2, 0);
    const r2    = ssTot > 1e-12 ? Math.max(0, 1 - ssRes / ssTot) : 0;
    const se    = n > 2 ? Math.sqrt(ssRes / (n - 2)) : 0;
    return { slope, intercept, r2, se, xbar, Sxx, n };
  }

  /* t-distribution 97.5th percentile approximation (two-tailed 95% CI) */
  function tCritical(df) {
    if (df <= 0)  return Infinity;
    if (df <= 1)  return 12.706;
    if (df <= 2)  return 4.303;
    if (df <= 3)  return 3.182;
    if (df <= 4)  return 2.776;
    if (df <= 5)  return 2.571;
    if (df <= 10) return 2.228;
    if (df <= 20) return 2.086;
    if (df <= 30) return 2.042;
    return 1.960;
  }

  /* Returns array of {x, yLow, yHigh} for CI band across the data range */
  function computeRegressionCI(reg, xMin, xMax, steps) {
    if (!reg || reg.se === 0) return [];

    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const x    = xMin + (xMax - xMin) * (i / steps);
      const yhat = reg.slope * x + reg.intercept;
      let margin;

      if (reg.forced && reg.Sxx_raw > 1e-12) {
        /* Constrained intercept: Var(ŷ) = σ² · x² / Σxᵢ²
           → CI fans from zero at the pinned point               */
        const t = tCritical(reg.n - 1);
        margin  = t * reg.se * Math.abs(x) / Math.sqrt(reg.Sxx_raw);
      } else {
        /* Free fit: standard OLS confidence band */
        if (!reg.Sxx || reg.Sxx < 1e-12) return [];
        const t = tCritical(reg.n - 2);
        margin  = t * reg.se * Math.sqrt(1 / reg.n + (x - reg.xbar) ** 2 / reg.Sxx);
      }

      pts.push({ x, yLow: yhat - margin, yHigh: yhat + margin });
    }
    return pts;
  }

  /* Outlier detection — method: 'iqr' | 'zscore' | 'none', threshold: multiplier */
  function detectOutliers(allPoints, method = 'iqr', threshold = 1.5) {
    if (method === 'none' || allPoints.length < 4) return allPoints.map(() => false);
    const reg = linearRegression(allPoints);
    if (!reg) return allPoints.map(() => false);
    const residuals = allPoints.map(p => p.y - (reg.slope * p.x + reg.intercept));

    if (method === 'zscore') {
      const mean = residuals.reduce((a, b) => a + b, 0) / residuals.length;
      const std  = Math.sqrt(residuals.reduce((a, b) => a + (b - mean) ** 2, 0) / residuals.length);
      return residuals.map(r => std > 1e-12 ? Math.abs((r - mean) / std) > threshold : false);
    }

    /* IQR (default) */
    const sorted = [...residuals].sort((a, b) => a - b);
    const q1 = sorted[Math.floor(sorted.length * 0.25)];
    const q3 = sorted[Math.floor(sorted.length * 0.75)];
    const iqr = q3 - q1;
    return residuals.map(r => r < q1 - threshold * iqr || r > q3 + threshold * iqr);
  }

  /* Build scatter points with unit support: 'g' | 'wt%' | 'at%' */
  function getScatterPoints(element, casts, includedIds, unit = 'g') {
    const AW = ATOMIC_WEIGHTS[element] || 1;

    return casts
      .map(cast => {
        const inMassG  = cast.inputMasses[element] || 0;
        const outMassG = (cast.finalComposition[element] || 0) * cast.totalWeight / 100;

        let x, y;

        if (unit === 'g') {
          x = inMassG;
          y = outMassG;

        } else if (unit === 'wt%') {
          const totalIn = Object.values(cast.inputMasses).reduce((a, b) => a + b, 0);
          x = totalIn > 0 ? (inMassG / totalIn) * 100 : 0;
          y = cast.finalComposition[element] || 0;

        } else if (unit === 'at%') {
          /* Input at% */
          let inMolSum = 0;
          for (const [el, m] of Object.entries(cast.inputMasses)) {
            inMolSum += m / (ATOMIC_WEIGHTS[el] || 1);
          }
          const inMol = inMassG / AW;
          x = inMolSum > 0 ? (inMol / inMolSum) * 100 : 0;

          /* Output at% */
          let outMolSum = 0;
          for (const [el, pct] of Object.entries(cast.finalComposition)) {
            const m = pct * cast.totalWeight / 100;
            outMolSum += m / (ATOMIC_WEIGHTS[el] || 1);
          }
          const outMol = outMassG / AW;
          y = outMolSum > 0 ? (outMol / outMolSum) * 100 : 0;
        }

        return { id: cast.id, x, y };
      })
      .filter(p => p.x > 1e-6)
      .map(p => ({ ...p, included: includedIds.has(p.id) }));
  }

  /* Regression with fixed intercept.
     Pass intercept=null for free fit, or a number to constrain. */
  function linearRegressionConstrained(points, forcedIntercept) {
    if (forcedIntercept === null || forcedIntercept === undefined) return linearRegression(points);
    const n = points.length;
    if (n < 2) return null;
    const b = forcedIntercept;
    let sx2 = 0, sxy = 0;
    for (const p of points) { sx2 += p.x * p.x; sxy += p.x * (p.y - b); }
    if (Math.abs(sx2) < 1e-12) return null;
    const slope     = sxy / sx2;
    const intercept = b;
    const yMean     = points.reduce((s, p) => s + p.y, 0) / n;
    const ssTot     = points.reduce((s, p) => s + (p.y - yMean) ** 2, 0);
    const ssRes     = points.reduce((s, p) => s + (p.y - (slope * p.x + b)) ** 2, 0);
    const r2        = ssTot > 1e-12 ? Math.max(0, 1 - ssRes / ssTot) : 0;
    /* n-1 df: intercept is fixed, only slope is estimated */
    const se        = n > 1 ? Math.sqrt(ssRes / (n - 1)) : 0;
    const sx        = points.reduce((s, p) => s + p.x, 0);
    const xbar      = sx / n;
    const Sxx       = points.reduce((s, p) => s + (p.x - xbar) ** 2, 0);
    /* Sxx_raw = Σxᵢ² used for CI of constrained regression */
    return { slope, intercept, r2, se, xbar, Sxx, Sxx_raw: sx2, n, forced: true };
  }

  Object.assign(window, {
    ATOMIC_WEIGHTS,
    linearRegression, linearRegressionConstrained,
    detectOutliers, getScatterPoints,
    computeRegressionCI, tCritical
  });
})();
