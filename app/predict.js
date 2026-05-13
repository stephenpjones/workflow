// predict.js — pure helpers used by Cast detail (Target & Charge predictions)
//   predictFromCharge(weights, fsById, recoveries) → { comp, mIn, mOut, totalOut }
//   computeRouteFitMeta(state, route) → { [el]: { n, r2, slope, intercept, slopeSE, residuals: {castId:resid} } }
//   confidenceLevel({ n, r2 }) → 'high' | 'med' | 'low' | 'none'
(function () {

  // Replicates oc/optimize.js predictComposition but standalone for arbitrary weight maps.
  function predictFromCharge(weightsMap, fsById, recoveries) {
    const elsSet = new Set();
    for (const [fid, w] of Object.entries(weightsMap || {})) {
      if (!(parseFloat(w) > 0)) continue;
      const fs = fsById[fid];
      if (!fs) continue;
      for (const el of Object.keys(fs.composition || {})) elsSet.add(el);
    }
    const els = [...elsSet];
    const mIn = {}, mOut = {};
    for (const el of els) mIn[el] = 0;
    for (const [fid, wRaw] of Object.entries(weightsMap || {})) {
      const w = parseFloat(wRaw); if (!(w > 0)) continue;
      const fs = fsById[fid]; if (!fs) continue;
      for (const el of els) {
        mIn[el] += (fs.composition[el] || 0) / 100 * w;
      }
    }
    let totalOut = 0;
    for (const el of els) {
      const r = recoveries?.[el];
      const slope = (r && typeof r.slope === 'number') ? r.slope : 1;
      const intercept = (r && typeof r.intercept === 'number') ? r.intercept : 0;
      mOut[el] = Math.max(0, slope * mIn[el] + intercept);
      totalOut += mOut[el];
    }
    const comp = {};
    for (const el of els) comp[el] = totalOut > 0 ? (mOut[el] / totalOut) * 100 : 0;
    return { comp, mIn, mOut, totalOut };
  }

  // For each element fit, compute per-cast residuals (g out − fit prediction)
  function computeRouteFitMeta(state, route) {
    const elements = window.workflowStore.allElements(state);
    const recoveries = window.workflowStore.deriveRecoveries(state, route, elements);
    const regCasts = window.workflowStore.buildRegressionCasts(state, route);
    const incIds = new Set(regCasts.map(c => c.id));
    const out = {};
    for (const el of elements) {
      const fit = recoveries[el];
      const pts = window.getScatterPoints(el, regCasts, incIds, 'g').filter(p => p.included);
      const residuals = {};
      if (fit && pts.length >= 2) {
        for (const p of pts) {
          const pred = fit.slope * p.x + (fit.intercept || 0);
          residuals[p.castId] = p.y - pred;
        }
      }
      out[el] = {
        slope: fit?.slope,
        intercept: fit?.intercept,
        r2: fit?.rSquared,
        slopeSE: fit?.slopeSE,
        n: pts.length,
        residuals,
      };
    }
    return out;
  }

  // Per-element confidence label.
  // none → no fit. low → n<3 or r2<0.5. med → n<5 or r2<0.85. high → otherwise.
  function confidenceLevel({ n, r2, slope }) {
    if (slope == null || isNaN(slope)) return 'none';
    if (n == null || n < 2) return 'none';
    if (n < 3) return 'low';
    if (r2 == null) return n >= 5 ? 'med' : 'low';
    if (r2 < 0.5) return 'low';
    if (n < 5 || r2 < 0.85) return 'med';
    return 'high';
  }

  function confidenceColor(level) {
    return {
      high: 'var(--green)',
      med:  'var(--yellow)',
      low:  'var(--red)',
      none: 'var(--dim)',
    }[level] || 'var(--dim)';
  }

  function confidenceLabel(level) {
    return { high: 'High', med: 'Medium', low: 'Low', none: '—' }[level] || '—';
  }

  // For a given route, return casts ranked by aggregate residual ("outlier" score)
  // residualScore = sum of |residual_per_g| across elements (normalised so different
  // elements contribute roughly equally — divide each |resid| by its element σ)
  function computeOutlierScores(meta, includedCastIds) {
    // Compute σ per element from all included residuals
    const sigmaByEl = {};
    for (const [el, m] of Object.entries(meta)) {
      const vals = Object.values(m.residuals || {});
      if (vals.length < 2) continue;
      const mean = vals.reduce((a,b)=>a+b,0) / vals.length;
      const v = vals.reduce((a,b)=>a+(b-mean)*(b-mean),0) / vals.length;
      sigmaByEl[el] = Math.sqrt(v) || 1;
    }
    const scores = {};
    for (const cid of includedCastIds) {
      let s = 0, c = 0;
      for (const [el, m] of Object.entries(meta)) {
        const r = m.residuals?.[cid];
        if (r == null) continue;
        const sig = sigmaByEl[el] || 1;
        s += Math.abs(r / sig);
        c++;
      }
      scores[cid] = c > 0 ? s / c : 0; // mean |z|
    }
    return scores;
  }

  window.workflowPredict = {
    predictFromCharge,
    computeRouteFitMeta,
    confidenceLevel,
    confidenceColor,
    confidenceLabel,
    computeOutlierScores,
  };
})();
