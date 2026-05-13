// SensitivityTab.jsx — forward-pass sensitivity analysis
// Props: calcResult, feedstocks, elements, recoveryRates, elCfg, accentColor
const { useState, useEffect, useRef, useMemo } = React;

/* ── Colour palette ────────────────────────────────────────────────────── */
const EL_PALETTE = {
  C: '#f87171', Mn: '#fb923c', Si: '#facc15', Cr: '#4ade80',
  Mo: '#2dd4bf', V:  '#60a5fa', Ni: '#a78bfa', W:  '#f472b6',
  Co: '#94a3b8', N:  '#fbbf24', Ti: '#34d399', Nb: '#818cf8',
  Al: '#e879f9', B:  '#f9a8d4', Cu: '#86efac', Fe: '#64748b', Ta: '#38bdf8',
};
const elColor   = (el, ac) => EL_PALETTE[el] || ac || '#94a3b8';
const GRID_C    = 'rgba(255,255,255,0.05)';
const TICK_C    = '#64748b';

/* ── Pure forward-pass computation ────────────────────────────────────── */
function forwardPass(feedstocks, weightMap, recoveryRates, elements) {
  const mIn = {};
  for (const el of elements) mIn[el] = 0;
  for (const fs of feedstocks) {
    const w = weightMap[fs.id] || 0;
    for (const [el, pct] of Object.entries(fs.composition)) {
      if (el in mIn) mIn[el] += w * pct / 100;
    }
  }
  const mOut = {};
  for (const el of elements) {
    const r = recoveryRates[el];
    mOut[el] = r ? Math.max(0, r.slope * mIn[el] + r.intercept) : Math.max(0, mIn[el]);
  }
  const totalOut = Object.values(mOut).reduce((a, b) => a + b, 0);
  const comp = {};
  for (const el of elements) comp[el] = totalOut > 0 ? mOut[el] / totalOut * 100 : 0;
  return comp;
}

function buildSweep({ feedstocks, baseWeights, recoveryRates, elements, varyType, varyId, range, steps = 60 }) {
  const pts = [];
  const baseW     = baseWeights[varyId] || 0;
  const baseSlope = recoveryRates[varyId]?.slope || 1;

  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 - 1; // -1 → +1, centre (t=0) = baseline
    let inputVal, weightMap, rates;

    if (varyType === 'feedstock') {
      inputVal  = Math.max(0, baseW * (1 + t * range / 100));
      weightMap = { ...baseWeights, [varyId]: inputVal };
      rates     = recoveryRates;
    } else {
      const slope = Math.max(0, baseSlope * (1 + t * range / 100));
      inputVal    = +(slope * 100).toFixed(4);
      weightMap   = baseWeights;
      rates       = { ...recoveryRates, [varyId]: { ...(recoveryRates[varyId] || {}), slope } };
    }

    pts.push({ inputVal, comp: forwardPass(feedstocks, weightMap, rates, elements), isBaseline: i === Math.floor(steps / 2) });
  }
  return pts;
}

/* ── Sweep line chart ─────────────────────────────────────────────────── */
function SweepChart({ sweepData, visibleEls, accentColor, xLabel }) {
  const canvasRef = useRef(null);
  const chartRef  = useRef(null);

  useEffect(() => {
    if (!canvasRef.current || !sweepData.length || typeof Chart === 'undefined') return;
    if (chartRef.current) { chartRef.current.destroy(); chartRef.current = null; }

    const baselineIdx = sweepData.findIndex(p => p.isBaseline);
    const baselineVal = sweepData[baselineIdx]?.inputVal ?? null;

    const baselinePlugin = {
      id: 'baselineLine',
      afterDraw(chart) {
        if (baselineVal === null) return;
        const { ctx, scales } = chart;
        const x = scales.x.getPixelForValue(baselineVal);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth   = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(x, scales.y.top);
        ctx.lineTo(x, scales.y.bottom);
        ctx.stroke();
        ctx.fillStyle  = 'rgba(255,255,255,0.28)';
        ctx.font       = '10px Inter, system-ui, sans-serif';
        ctx.textAlign  = 'left';
        ctx.fillText('baseline', x + 5, scales.y.top + 14);
        ctx.restore();
      },
    };

    chartRef.current = new Chart(canvasRef.current, {
      type: 'scatter',
      plugins: [baselinePlugin],
      data: {
        datasets: visibleEls.map(el => ({
          label: el,
          showLine: true,
          data: sweepData.map(p => ({ x: p.inputVal, y: +(p.comp[el] || 0).toFixed(5) })),
          borderColor: elColor(el, accentColor),
          backgroundColor: 'transparent',
          borderWidth: 2,
          pointRadius: 0,
          pointHoverRadius: 5,
          tension: 0.3,
        })),
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 160 },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: true, position: 'right', labels: { color: TICK_C, boxWidth: 12, font: { size: 11 } } },
          tooltip: {
            backgroundColor: '#1e293b', titleColor: '#94a3b8', bodyColor: '#e2e8f0',
            borderColor: '#334155', borderWidth: 1, padding: 10,
            callbacks: {
              title: ctx => `${xLabel}: ${ctx[0].parsed.x.toFixed(2)}`,
              label: ctx => `${ctx.dataset.label}: ${ctx.parsed.y.toFixed(4)}%`,
            },
          },
        },
        scales: {
          x: { type: 'linear', title: { display: true, text: xLabel, color: TICK_C, font: { size: 12 } }, grid: { color: GRID_C }, ticks: { color: TICK_C, maxTicksLimit: 8 }, border: { color: '#1e293b' } },
          y: { title: { display: true, text: 'Composition (%)', color: TICK_C, font: { size: 12 } }, grid: { color: GRID_C }, ticks: { color: TICK_C, callback: v => v.toFixed(2) + '%' }, border: { color: '#1e293b' } },
        },
      },
    });
    return () => { if (chartRef.current) { chartRef.current.destroy(); chartRef.current = null; } };
  }, [sweepData, visibleEls, accentColor, xLabel]);

  return <div style={{ position: 'relative', width: '100%', height: '100%' }}><canvas ref={canvasRef} /></div>;
}

/* ── Tornado chart ────────────────────────────────────────────────────── */
function TornadoChart({ sweepData, visibleEls, accentColor, range, inputLabel }) {
  const canvasRef = useRef(null);
  const chartRef  = useRef(null);

  useEffect(() => {
    if (!canvasRef.current || !sweepData.length || typeof Chart === 'undefined') return;
    if (chartRef.current) { chartRef.current.destroy(); chartRef.current = null; }

    const hiComp   = sweepData[sweepData.length - 1].comp;
    const loComp   = sweepData[0].comp;
    const baseComp = sweepData.find(p => p.isBaseline)?.comp || hiComp;

    // delta_hi = effect of +range perturbation vs baseline
    const deltas = visibleEls.map(el => ({
      el, delta: (hiComp[el] || 0) - (baseComp[el] || 0),
    })).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

    const labels = deltas.map(d => d.el).reverse();
    const values = deltas.map(d => +d.delta.toFixed(5)).reverse();
    const colors = values.map(v => v >= 0 ? '#4ade8099' : '#f8717199');

    chartRef.current = new Chart(canvasRef.current, {
      type: 'bar',
      data: {
        labels,
        datasets: [{ label: `Δ at +${range}%`, data: values, backgroundColor: colors, borderColor: colors.map(c => c.replace('99', 'ee')), borderWidth: 1.5, borderRadius: 3 }],
      },
      options: {
        indexAxis: 'y',
        responsive: true, maintainAspectRatio: false, animation: { duration: 200 },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1e293b', titleColor: '#94a3b8', bodyColor: '#e2e8f0', borderColor: '#334155', borderWidth: 1, padding: 10,
            callbacks: {
              title: ctx => ctx[0].label,
              label: ctx => {
                const el = ctx.label;
                const d  = (hiComp[el] || 0) - (baseComp[el] || 0);
                const swing = (hiComp[el] || 0) - (loComp[el] || 0);
                return [`At +${range}%:  ${d > 0 ? '+' : ''}${d.toFixed(4)}%`, `Full swing: ${swing.toFixed(4)}%`];
              },
            },
          },
        },
        scales: {
          x: { title: { display: true, text: `Δ composition (%) at +${range}% input`, color: TICK_C, font: { size: 11 } }, grid: { color: GRID_C }, ticks: { color: TICK_C, callback: v => (v > 0 ? '+' : '') + v.toFixed(3) + '%' }, border: { color: '#1e293b' } },
          y: { grid: { display: false }, ticks: { color: TICK_C, font: { size: 12, weight: '700' } }, border: { color: '#1e293b' } },
        },
      },
    });
    return () => { if (chartRef.current) { chartRef.current.destroy(); chartRef.current = null; } };
  }, [sweepData, visibleEls, accentColor, range]);

  return <div style={{ position: 'relative', width: '100%', height: '100%' }}><canvas ref={canvasRef} /></div>;
}

/* ── Left control panel ────────────────────────────────────────────────── */
function ControlPanel({ varyType, setVaryType, varyId, setVaryId, range, setRange, feedstocks, elements, elCfg, calcResult, recoveryRates, showEls, setShowEls }) {
  const activeFeedstocks = feedstocks.filter(fs => (calcResult?.weights[fs.id] || 0) > 0);
  const ratedElements    = elements.filter(el => recoveryRates[el]);

  const toggleEl = el => setShowEls(prev => ({ ...prev, [el]: !prev[el] }));
  const allOn    = elements.every(el => showEls[el]);
  const toggleAll = () => {
    const val = !allOn;
    setShowEls(Object.fromEntries(elements.map(el => [el, val])));
  };

  return (
    <div style={{ width: 210, flexShrink: 0, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', overflow: 'hidden', background: 'var(--surface)' }}>
      <div style={{ padding: '13px 14px 10px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>Sensitivity</div>
        <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 1 }}>Forward-pass analysis</div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '14px' }}>
        {/* Vary type */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 8 }}>Vary</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {[{ v: 'feedstock', label: 'Feedstock weight' }, { v: 'recovery', label: 'Recovery rate' }].map(({ v, label }) => (
              <label key={v} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12, color: varyType === v ? 'var(--text)' : 'var(--muted)' }}>
                <input type="radio" name="varyType" checked={varyType === v} onChange={() => { setVaryType(v); setVaryId(null); }}
                  style={{ accentColor: 'var(--accent)', flexShrink: 0 }} />
                {label}
              </label>
            ))}
          </div>
        </div>

        {/* Select which item */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 6 }}>
            {varyType === 'feedstock' ? 'Feedstock' : 'Element'}
          </div>
          {varyType === 'feedstock' ? (
            <select value={varyId || ''} onChange={e => setVaryId(e.target.value)}
              style={{ width: '100%', padding: '6px 8px', borderRadius: 6, background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: 12, cursor: 'pointer' }}>
              <option value="" disabled>Select…</option>
              {activeFeedstocks.map(fs => (
                <option key={fs.id} value={fs.id}>{fs.name} ({(calcResult?.weights[fs.id] || 0).toFixed(1)}g)</option>
              ))}
              {activeFeedstocks.length === 0 && <option disabled>No active feedstocks</option>}
            </select>
          ) : (
            <select value={varyId || ''} onChange={e => setVaryId(e.target.value)}
              style={{ width: '100%', padding: '6px 8px', borderRadius: 6, background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: 12, cursor: 'pointer' }}>
              <option value="" disabled>Select…</option>
              {ratedElements.map(el => (
                <option key={el} value={el}>{el} — {(recoveryRates[el].slope * 100).toFixed(1)}%</option>
              ))}
              {ratedElements.length === 0 && <option disabled>No rated elements</option>}
            </select>
          )}
        </div>

        {/* Range slider */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 6, display: 'flex', justifyContent: 'space-between' }}>
            <span>Range</span>
            <span style={{ color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>±{range}%</span>
          </div>
          <input type="range" min={2} max={50} step={1} value={range} onChange={e => setRange(+e.target.value)}
            style={{ width: '100%', accentColor: 'var(--accent)', cursor: 'pointer' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'var(--muted)', marginTop: 2 }}>
            <span>±2%</span><span>±50%</span>
          </div>
        </div>

        {/* Element visibility */}
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 6, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Show elements</span>
            <button onClick={toggleAll} style={{ fontSize: 9, padding: '2px 6px', borderRadius: 3, background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--muted)', cursor: 'pointer' }}>{allOn ? 'None' : 'All'}</button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {elements.map(el => {
              const isResidual = elCfg?.[el]?.type === 'residual';
              const isTarget   = elCfg?.[el]?.type === 'target';
              return (
                <label key={el} style={{ display: 'flex', alignItems: 'center', gap: 7, cursor: 'pointer', opacity: isResidual ? 0.45 : 1 }}>
                  <input type="checkbox" checked={showEls[el] || false} onChange={() => toggleEl(el)}
                    style={{ accentColor: elColor(el, 'var(--accent)'), width: 13, height: 13, flexShrink: 0, cursor: 'pointer' }} />
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: elColor(el, '#94a3b8'), flexShrink: 0 }} />
                  <span style={{ fontSize: 12, fontWeight: isTarget ? 700 : 400, color: showEls[el] ? 'var(--text)' : 'var(--muted)' }}>{el}</span>
                  {isResidual && <span style={{ fontSize: 9, color: '#475569', marginLeft: 'auto' }}>balance</span>}
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Main SensitivityTab ──────────────────────────────────────────────── */
function SensitivityTab({ calcResult, feedstocks, elements, recoveryRates, elCfg, accentColor }) {
  const [varyType, setVaryType] = useState('feedstock');
  const [varyId,   setVaryId]   = useState(null);
  const [range,    setRange]    = useState(20);
  const [view,     setView]     = useState('sweep'); // 'sweep' | 'tornado'

  // Default showEls: all on except residuals
  const defaultShowEls = () => Object.fromEntries(elements.map(el => [el, elCfg?.[el]?.type !== 'residual']));
  const [showEls, setShowEls] = useState(defaultShowEls);

  // Re-sync showEls if elements/elCfg change
  useEffect(() => {
    setShowEls(prev => {
      const next = { ...prev };
      for (const el of elements) if (!(el in next)) next[el] = elCfg?.[el]?.type !== 'residual';
      return next;
    });
  }, [elements]);

  // Auto-select first valid varyId
  useEffect(() => {
    if (varyId) return;
    if (varyType === 'feedstock') {
      const first = feedstocks.find(fs => (calcResult?.weights[fs.id] || 0) > 0);
      if (first) setVaryId(first.id);
    } else {
      const first = elements.find(el => recoveryRates[el]);
      if (first) setVaryId(first);
    }
  }, [varyType, feedstocks, elements, calcResult, recoveryRates]);

  // Reset varyId when type changes
  const handleSetVaryType = v => { setVaryType(v); setVaryId(null); };

  // Compute sweep data
  const sweepData = useMemo(() => {
    if (!calcResult || !varyId) return [];
    return buildSweep({ feedstocks, baseWeights: calcResult.weights, recoveryRates, elements, varyType, varyId, range });
  }, [calcResult, feedstocks, recoveryRates, elements, varyType, varyId, range]);

  const visibleEls = elements.filter(el => showEls[el] && (sweepData.length === 0 || sweepData.some(p => (p.comp[el] || 0) > 0.001)));

  // X-axis label
  const xLabel = useMemo(() => {
    if (varyType === 'feedstock') {
      const fs = feedstocks.find(f => f.id === varyId);
      return fs ? `${fs.name} weight (g)` : 'Feedstock weight (g)';
    }
    return varyId ? `${varyId} recovery rate (%)` : 'Recovery rate (%)';
  }, [varyType, varyId, feedstocks]);

  // Export CSV
  const exportCSV = () => {
    if (!sweepData.length) return;
    const els  = visibleEls;
    const lines = [`Input (${xLabel}),` + els.join(',')];
    for (const pt of sweepData) {
      lines.push([pt.inputVal.toFixed(4), ...els.map(el => (pt.comp[el] || 0).toFixed(5))].join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a'); a.href = url; a.download = 'sensitivity.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  /* ── No baseline state ── */
  if (!calcResult) {
    return (
      <div style={{ display: 'flex', height: '100%' }}>
        <ControlPanel varyType={varyType} setVaryType={handleSetVaryType} varyId={varyId} setVaryId={setVaryId} range={range} setRange={setRange} feedstocks={feedstocks} elements={elements} elCfg={elCfg} calcResult={calcResult} recoveryRates={recoveryRates} showEls={showEls} setShowEls={setShowEls} />
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 32, opacity: 0.2 }}>◎</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--muted)' }}>No baseline result</div>
          <div style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'center', maxWidth: 260, lineHeight: 1.6 }}>
            Run a <strong style={{ color: 'var(--text)' }}>Single</strong> calculation first. The optimised weights become the baseline for sensitivity sweeps.
          </div>
        </div>
      </div>
    );
  }

  /* ── No selection state ── */
  const noSelection = !varyId || sweepData.length === 0;

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden' }}>
      <ControlPanel varyType={varyType} setVaryType={handleSetVaryType} varyId={varyId} setVaryId={setVaryId} range={range} setRange={setRange} feedstocks={feedstocks} elements={elements} elCfg={elCfg} calcResult={calcResult} recoveryRates={recoveryRates} showEls={showEls} setShowEls={setShowEls} />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ padding: '10px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.02em' }}>
              {varyId ? xLabel : 'Select an input'}
            </span>
            {varyId && <span style={{ fontSize: 11, color: 'var(--muted)' }}>±{range}% sweep · {sweepData.length} steps</span>}
          </div>
          <div style={{ marginLeft: 'auto', display: 'flex', gap: 8, alignItems: 'center' }}>
            {/* View toggle */}
            <div style={{ display: 'flex', background: 'var(--surface2)', borderRadius: 6, border: '1px solid var(--border)', overflow: 'hidden' }}>
              {[{ v: 'sweep', label: 'Sweep' }, { v: 'tornado', label: 'Tornado' }].map(({ v, label }, i, arr) => (
                <button key={v} onClick={() => setView(v)} style={{ padding: '5px 12px', fontSize: 11, fontWeight: view === v ? 700 : 400, cursor: 'pointer', border: 'none', borderRight: i < arr.length - 1 ? '1px solid var(--border)' : 'none', background: view === v ? 'var(--accent-dim)' : 'transparent', color: view === v ? 'var(--accent)' : 'var(--muted)', transition: 'all 0.12s' }}>{label}</button>
              ))}
            </div>
            {!noSelection && (
              <button onClick={exportCSV} style={{ padding: '5px 12px', borderRadius: 6, fontSize: 11, fontWeight: 500, cursor: 'pointer', background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--muted)' }}>Export CSV</button>
            )}
          </div>
        </div>

        {/* Chart area */}
        <div style={{ flex: 1, padding: '16px 20px', minHeight: 0 }}>
          {noSelection ? (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--muted)', fontSize: 13 }}>
              Select a {varyType === 'feedstock' ? 'feedstock' : 'recovery rate'} to sweep →
            </div>
          ) : view === 'sweep' ? (
            <SweepChart sweepData={sweepData} visibleEls={visibleEls} accentColor={accentColor} xLabel={xLabel} />
          ) : (
            <TornadoChart sweepData={sweepData} visibleEls={visibleEls} accentColor={accentColor} range={range} inputLabel={xLabel} />
          )}
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { SensitivityTab });
