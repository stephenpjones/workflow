// AnalysisTab — props: castSel, setCastSel, layout, accentColor, casts, elements, elOpts, setElOpts
const { useState, useEffect, useRef, useCallback, useMemo } = React;

const RED_C  = '#f87171';
const GRID_C = 'rgba(255,255,255,0.05)';
const TICK_C = '#64748b';

const UNIT_LABELS = {
  g:    { x: el => `${el} Input (g)`,       y: el => `${el} Output (g)`,      fmt: v => `${v.toFixed(3)} g`   },
  'wt%':{ x: el => `${el} Input (wt.%)`,    y: el => `${el} Output (wt.%)`,   fmt: v => `${v.toFixed(3)} wt.%`},
  'at%':{ x: el => `${el} Input (at.%)`,    y: el => `${el} Output (at.%)`,   fmt: v => `${v.toFixed(3)} at.%`},
};

const OUTLIER_METHODS = [
  { v: 'iqr',    label: 'IQR',     title: 'Interquartile range on residuals (1.5 × IQR)' },
  { v: 'zscore', label: 'Z-score', title: 'Standardised residuals > 2.5σ'                },
  { v: 'none',   label: 'Off',     title: 'No automatic outlier detection'                },
];

const DEFAULT_OPTS = { unit: 'g', outlierMethod: 'iqr', outlierThreshold: 1.5, forceMode: 'free', customIntercept: '0' };

/* ── Scatter chart ─────────────────────────────────────────────────────── */
function RecoveryChart({ element, casts, includedIds, accentColor, unit, forcedIntercept }) {
  const canvasRef = useRef(null);
  const chartRef  = useRef(null);
  const ac = accentColor || '#2dd4bf';
  const ul = UNIT_LABELS[unit] || UNIT_LABELS['g'];

  useEffect(() => {
    if (!canvasRef.current || typeof Chart === 'undefined') return;
    if (chartRef.current) { chartRef.current.destroy(); chartRef.current = null; }

    const allPts = getScatterPoints(element, casts, includedIds, unit);
    const incl   = allPts.filter(p => p.included);
    const excl   = allPts.filter(p => !p.included);
    const reg    = incl.length >= 2 ? linearRegressionConstrained(incl, forcedIntercept) : null;

    const regPlugin = {
      id: 'regLine',
      afterDatasetsDraw(chart) {
        if (!reg || allPts.length < 2) return;
        const { ctx, scales } = chart;
        const xs   = allPts.map(p => p.x);
        const xMin = 0;
        const xMax = Math.max(...xs) * 1.12;

        const ciBand = computeRegressionCI(reg, xMin, xMax, 80);
        if (ciBand.length > 1) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(scales.x.getPixelForValue(ciBand[0].x), scales.y.getPixelForValue(Math.max(0, ciBand[0].yHigh)));
          for (const pt of ciBand) ctx.lineTo(scales.x.getPixelForValue(pt.x), scales.y.getPixelForValue(Math.max(0, pt.yHigh)));
          for (let i = ciBand.length - 1; i >= 0; i--) ctx.lineTo(scales.x.getPixelForValue(ciBand[i].x), scales.y.getPixelForValue(Math.max(0, ciBand[i].yLow)));
          ctx.closePath();
          ctx.fillStyle = ac + '1a';
          ctx.fill();
          ctx.restore();
        }

        ctx.save();
        ctx.strokeStyle = ac; ctx.lineWidth = 2; ctx.globalAlpha = 0.85; ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(scales.x.getPixelForValue(xMin), scales.y.getPixelForValue(Math.max(0, reg.slope * xMin + reg.intercept)));
        ctx.lineTo(scales.x.getPixelForValue(xMax), scales.y.getPixelForValue(Math.max(0, reg.slope * xMax + reg.intercept)));
        ctx.stroke();
        ctx.restore();
      },
    };

    chartRef.current = new Chart(canvasRef.current, {
      type: 'scatter', plugins: [regPlugin],
      data: {
        datasets: [
          { label: 'Included', data: incl.map(p => ({ x: p.x, y: p.y, castId: p.id })), backgroundColor: ac + 'bb', borderColor: ac, borderWidth: 1.5, pointRadius: 7, pointHoverRadius: 9 },
          { label: 'Excluded', data: excl.map(p => ({ x: p.x, y: p.y, castId: p.id })), backgroundColor: 'transparent', borderColor: RED_C + '99', borderWidth: 2, pointRadius: 6, pointHoverRadius: 8 },
        ],
      },
      options: {
        responsive: true, maintainAspectRatio: false, animation: { duration: 180 },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1e293b', titleColor: '#94a3b8', bodyColor: '#e2e8f0', borderColor: '#334155', borderWidth: 1, padding: 10,
            callbacks: {
              title: ctx => ctx[0].raw.castId,
              label: ctx => {
                const { x, y } = ctx.raw;
                const fit = reg ? reg.slope * x + reg.intercept : null;
                return [`Input:  ${ul.fmt(x)}`, `Output: ${ul.fmt(y)}`, ...(fit !== null ? [`Fitted: ${ul.fmt(fit)}`] : [])];
              },
            },
          },
        },
        scales: {
          x: { min: 0, title: { display: true, text: ul.x(element), color: TICK_C, font: { size: 12 } }, grid: { color: GRID_C }, ticks: { color: TICK_C }, border: { color: '#1e293b' } },
          y: { min: 0, title: { display: true, text: ul.y(element), color: TICK_C, font: { size: 12 } }, grid: { color: GRID_C }, ticks: { color: TICK_C }, border: { color: '#1e293b' } },
        },
      },
    });
    return () => { if (chartRef.current) { chartRef.current.destroy(); chartRef.current = null; } };
  }, [element, includedIds, ac, casts, unit, forcedIntercept]);

  return <div style={{ position: 'relative', width: '100%', height: '100%' }}><canvas ref={canvasRef} /></div>;
}

/* ── Overview chart — all elements recovery rates at a glance ─────────── */
function OverviewChart({ elements, rates, accentColor, onSelectElement }) {
  const canvasRef = useRef(null);
  const chartRef  = useRef(null);
  const ac = accentColor || '#2dd4bf';

  useEffect(() => {
    if (!canvasRef.current || typeof Chart === 'undefined') return;
    if (chartRef.current) { chartRef.current.destroy(); chartRef.current = null; }

    const labels  = [...elements].reverse();
    const values  = labels.map(el => rates[el] ? +(rates[el].slope * 100).toFixed(3) : 0);
    const r2vals  = labels.map(el => rates[el]?.r2 ?? null);
    const bgColors = r2vals.map(r2 => r2 === null ? '#33415540' : r2 > 0.85 ? '#4ade8099' : r2 > 0.60 ? '#facc1599' : '#f8717199');

    chartRef.current = new Chart(canvasRef.current, {
      type: 'bar',
      data: {
        labels,
        datasets: [{ label: 'Recovery Rate', data: values, backgroundColor: bgColors, borderColor: bgColors.map(c => c.replace('99', 'ee')), borderWidth: 1.5, borderRadius: 3 }],
      },
      options: {
        indexAxis: 'y',
        responsive: true, maintainAspectRatio: false, animation: { duration: 220 },
        onClick: (_, items) => { if (items.length > 0) onSelectElement(labels[items[0].index]); },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1e293b', titleColor: '#94a3b8', bodyColor: '#e2e8f0', borderColor: '#334155', borderWidth: 1, padding: 10,
            callbacks: {
              title: ctx => ctx[0].label,
              label: ctx => {
                const r = rates[labels[ctx.dataIndex]];
                if (!r) return 'No regression — select ≥ 2 casts';
                return [`Recovery: ${(r.slope * 100).toFixed(3)}%`, `R²: ${r.r2.toFixed(4)} (${r.r2 > 0.85 ? 'Good' : r.r2 > 0.60 ? 'Moderate' : 'Poor'})`, `SE: ${r.se.toFixed(4)}`, `n = ${r.n} casts`, `→ Click to inspect`];
              },
            },
          },
        },
        scales: {
          x: { min: 0, suggestedMax: 110, title: { display: true, text: 'Recovery Rate (%)', color: TICK_C, font: { size: 12 } }, grid: { color: GRID_C }, ticks: { color: TICK_C, callback: v => v + '%' }, border: { color: '#1e293b' } },
          y: { grid: { display: false }, ticks: { color: TICK_C, font: { size: 12, weight: '700' } }, border: { color: '#1e293b' } },
        },
      },
    });
    return () => { if (chartRef.current) { chartRef.current.destroy(); chartRef.current = null; } };
  }, [elements, rates, ac]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div style={{ padding: '10px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0, flexWrap: 'wrap', rowGap: 6 }}>
        <span style={{ fontSize: 18, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.02em' }}>Recovery Overview</span>
        <div style={{ display: 'flex', gap: 14 }}>
          {[{ color: '#4ade80', label: 'R² > 0.85' }, { color: '#facc15', label: '0.60–0.85' }, { color: '#f87171', label: '< 0.60' }, { color: '#334155', label: 'No data' }].map(({ color, label }) => (
            <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 10, height: 10, borderRadius: 2, background: color, flexShrink: 0 }} />
              <span style={{ fontSize: 11, color: 'var(--muted)' }}>{label}</span>
            </div>
          ))}
        </div>
        <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--muted)', fontStyle: 'italic' }}>Click a bar to inspect that element</span>
      </div>
      <div style={{ flex: 1, padding: '16px 24px', minHeight: 0 }}>
        <canvas ref={canvasRef} />
      </div>
    </div>
  );
}

/* ── Status dot ────────────────────────────────────────────────────────── */
function StatusDot({ rate }) {
  const color = !rate ? '#475569' : rate.r2 > 0.85 ? '#4ade80' : rate.r2 > 0.60 ? '#facc15' : '#f87171';
  return <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0, boxShadow: rate ? `0 0 6px ${color}90` : 'none' }} title={rate ? `R² = ${rate.r2.toFixed(3)}` : 'Not calculated'} />;
}

/* ── Element sidebar ───────────────────────────────────────────────────── */
function ElementList({ elements, selected, onSelect, rates, overviewMode, onToggleOverview }) {
  return (
    <div style={{ width: 188, flexShrink: 0, background: 'var(--surface)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ padding: '14px 16px 8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--muted)', textTransform: 'uppercase' }}>Elements</span>
        <button onClick={onToggleOverview} title={overviewMode ? 'Back to element view' : 'Show overview chart'}
          style={{ padding: '3px 8px', borderRadius: 5, fontSize: 10, fontWeight: 600, cursor: 'pointer', border: `1px solid ${overviewMode ? 'var(--accent)' : 'var(--border)'}`, background: overviewMode ? 'var(--accent-dim)' : 'var(--surface2)', color: overviewMode ? 'var(--accent)' : 'var(--muted)', transition: 'all 0.12s' }}>
          ⊞
        </button>
      </div>
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {elements.map(el => {
          const rate = rates[el]; const active = el === selected && !overviewMode;
          return (
            <button key={el} onClick={() => onSelect(el)} style={{ width: '100%', padding: '9px 14px 9px 16px', display: 'flex', alignItems: 'center', gap: 9, background: active ? 'var(--accent-dim)' : 'transparent', border: 'none', borderLeft: `3px solid ${active ? 'var(--accent)' : 'transparent'}`, cursor: 'pointer', color: active ? 'var(--accent)' : 'var(--text)', transition: 'background 0.12s' }}>
              <span style={{ fontSize: 14, fontWeight: 700, minWidth: 28, fontVariantNumeric: 'tabular-nums' }}>{el}</span>
              <StatusDot rate={rate} />
              {rate && <span style={{ marginLeft: 'auto', fontSize: 11, color: active ? 'var(--accent)' : 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{(rate.slope * 100).toFixed(1)}%</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ── Plot header ───────────────────────────────────────────────────────── */
function PlotHeader({ element, reg, includedCount, totalCount, onAutoSelect, onSelectAll, unit, setUnit, outlierMethod, setOutlierMethod, outlierThreshold, setOutlierThreshold, forceMode, setForceMode, customIntercept, setCustomIntercept, onApplyInterceptToAll }) {
  return (
    <div style={{ padding: '10px 20px', display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid var(--border)', flexShrink: 0, flexWrap: 'wrap', rowGap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 22, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.02em' }}>{element}</span>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>Recovery Analysis</span>
      </div>
      {reg ? (
        <div style={{ display: 'flex', gap: 18 }}>
          {[{ label: 'Recovery', value: `${(reg.slope * 100).toFixed(2)}%`, hi: true }, { label: 'R²', value: reg.r2.toFixed(4), hi: reg.r2 > 0.85 }, { label: 'SE', value: reg.se.toFixed(4), hi: false }].map(({ label, value, hi }) => (
            <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)' }}>{label}</span>
              <span style={{ fontSize: 15, fontWeight: 700, color: hi ? 'var(--accent)' : 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>{value}</span>
            </div>
          ))}
        </div>
      ) : (
        <span style={{ fontSize: 12, color: 'var(--muted)', fontStyle: 'italic' }}>Select ≥ 2 casts to fit regression</span>
      )}

      <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end', rowGap: 6 }}>
        {/* Unit toggle */}
        <div style={{ display: 'flex', background: 'var(--surface2)', borderRadius: 6, border: '1px solid var(--border)', overflow: 'hidden' }}>
          {['g', 'wt%', 'at%'].map((u, i, arr) => (
            <button key={u} onClick={() => setUnit(u)} style={{ padding: '4px 10px', fontSize: 11, fontWeight: unit === u ? 700 : 400, cursor: 'pointer', border: 'none', borderRight: i < arr.length - 1 ? '1px solid var(--border)' : 'none', background: unit === u ? 'var(--accent-dim)' : 'transparent', color: unit === u ? 'var(--accent)' : 'var(--muted)', transition: 'all 0.12s' }}>{u}</button>
          ))}
        </div>

        {/* Outlier */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ fontSize: 10, color: 'var(--muted)', whiteSpace: 'nowrap' }}>Outliers</span>
          <div style={{ display: 'flex', background: 'var(--surface2)', borderRadius: 6, border: '1px solid var(--border)', overflow: 'hidden' }}>
            {OUTLIER_METHODS.map(({ v, label, title }, i) => (
              <button key={v} title={title} onClick={() => setOutlierMethod(v)} style={{ padding: '4px 9px', fontSize: 11, fontWeight: outlierMethod === v ? 700 : 400, cursor: 'pointer', border: 'none', borderRight: i < OUTLIER_METHODS.length - 1 ? '1px solid var(--border)' : 'none', background: outlierMethod === v ? 'var(--accent-dim)' : 'transparent', color: outlierMethod === v ? 'var(--accent)' : 'var(--muted)', transition: 'all 0.12s' }}>{label}</button>
            ))}
          </div>
          {outlierMethod !== 'none' && (
            <input type="number" value={outlierThreshold} min="0.1" max="5" step="0.1" onChange={e => setOutlierThreshold(e.target.value)} style={{ width: 52, padding: '3px 7px', borderRadius: 5, fontSize: 11, background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
          )}
        </div>

        {/* Intercept */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ fontSize: 10, color: 'var(--muted)', whiteSpace: 'nowrap' }}>Intercept</span>
          <div style={{ display: 'flex', background: 'var(--surface2)', borderRadius: 6, border: '1px solid var(--border)', overflow: 'hidden' }}>
            {[{ v: 'free', label: 'Free' }, { v: 'zero', label: '0' }, { v: 'custom', label: 'Custom' }].map(({ v, label }, i, arr) => (
              <button key={v} onClick={() => setForceMode(v)} style={{ padding: '4px 9px', fontSize: 11, fontWeight: forceMode === v ? 700 : 400, cursor: 'pointer', border: 'none', borderRight: i < arr.length - 1 ? '1px solid var(--border)' : 'none', background: forceMode === v ? 'var(--accent-dim)' : 'transparent', color: forceMode === v ? 'var(--accent)' : 'var(--muted)', transition: 'all 0.12s' }}>{label}</button>
            ))}
          </div>
          {forceMode === 'custom' && (
            <input type="number" value={customIntercept} onChange={e => setCustomIntercept(e.target.value)} style={{ width: 64, padding: '3px 7px', borderRadius: 5, fontSize: 11, background: 'var(--surface2)', border: '1px solid var(--accent)', color: 'var(--text)' }} />
          )}
          {/* ── Feature 10: Apply current intercept to all elements ── */}
          <button onClick={onApplyInterceptToAll} title="Apply this intercept setting to all elements" style={{ padding: '4px 9px', borderRadius: 5, fontSize: 10, fontWeight: 600, cursor: 'pointer', background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--muted)', whiteSpace: 'nowrap', transition: 'all 0.12s' }}>
            ↓ All
          </button>
        </div>

        <span style={{ fontSize: 11, color: 'var(--muted)' }}>{includedCount}/{totalCount}</span>
        <button onClick={onSelectAll} style={{ background: 'var(--surface2)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 6, padding: '5px 11px', fontSize: 12, fontWeight: 500, cursor: 'pointer' }}>All</button>
        <button onClick={onAutoSelect} style={{ background: 'var(--accent)', color: '#0f172a', border: 'none', borderRadius: 6, padding: '5px 11px', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Auto-select</button>
      </div>
    </div>
  );
}

/* ── Cast chips ────────────────────────────────────────────────────────── */
function CastStrip({ casts, selections, onToggle }) {
  return (
    <div style={{ borderTop: '1px solid var(--border)', padding: '8px 20px 10px', display: 'flex', flexWrap: 'wrap', gap: 5, flexShrink: 0, alignItems: 'center' }}>
      <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', marginRight: 4 }}>Casts</span>
      {casts.map(cast => {
        const on = selections[cast.id] !== false;
        return (
          <button key={cast.id} onClick={() => onToggle(cast.id)} style={{ padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 500, cursor: 'pointer', transition: 'all 0.12s', fontVariantNumeric: 'tabular-nums', border: `1px solid ${on ? 'var(--accent)' : 'var(--border)'}`, background: on ? 'var(--accent-dim)' : 'transparent', color: on ? 'var(--accent)' : 'var(--muted)' }}>
            {cast.id}
          </button>
        );
      })}
    </div>
  );
}

/* ── Stats panel ───────────────────────────────────────────────────────── */
function StatsPanel({ reg, includedCount, total, unit, outlierMethod, outlierThreshold }) {
  const methodLabel = OUTLIER_METHODS.find(m => m.v === outlierMethod)?.title || '';
  const thresholdNote = outlierMethod !== 'none' ? ` · threshold ${outlierThreshold}${outlierMethod === 'iqr' ? '×IQR' : 'σ'}` : '';
  return (
    <div style={{ width: 204, flexShrink: 0, borderLeft: '1px solid var(--border)', background: 'var(--surface)', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 18, overflowY: 'auto' }}>
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', color: 'var(--muted)', textTransform: 'uppercase' }}>Regression Details</div>
      {reg ? (
        [
          { label: 'Recovery Rate', value: `${(reg.slope * 100).toFixed(3)}%`, sub: 'slope × 100 (mass basis)' },
          { label: 'R²',            value: reg.r2.toFixed(5),                   sub: reg.r2 > 0.85 ? '● Good fit' : reg.r2 > 0.60 ? '● Moderate' : '● Poor fit' },
          { label: 'Std Error',     value: reg.se.toFixed(5),                   sub: '±95% CI shown on plot' },
          { label: 'Slope',         value: reg.slope.toFixed(5),                sub: 'output / input' },
          { label: 'Intercept',     value: reg.intercept.toFixed(5),            sub: reg.forced ? `forced (${unit})` : `free fit (${unit})` },
          { label: 'Casts Used',    value: `${includedCount} / ${total}`,       sub: 'included' },
        ].map(({ label, value, sub }) => (
          <div key={label}>
            <div style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 2 }}>{label}</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text)', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{value}</div>
            <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 3 }}>{sub}</div>
          </div>
        ))
      ) : (
        <p style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.6 }}>Select at least 2 casts to compute regression.</p>
      )}
      <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--border)' }}>
        <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 4 }}>Outlier Method</div>
        <div style={{ fontSize: 11, color: 'var(--text)', lineHeight: 1.5 }}>{methodLabel}{thresholdNote}</div>
      </div>
    </div>
  );
}

/* ── Main AnalysisTab ──────────────────────────────────────────────────── */
function AnalysisTab({ layout, accentColor, castSel, setCastSel, casts: castsProp, elements: elementsProp, elOpts: elOptsProp, setElOpts: setElOptsProp }) {
  const casts    = castsProp    || MOCK_CASTS;
  const elements = elementsProp || ELEMENTS;

  const [localElOpts, setLocalElOpts] = useState({});
  const elOpts    = elOptsProp    || localElOpts;
  const setElOpts = setElOptsProp || setLocalElOpts;

  const [selectedEl, setSelectedEl]   = useState(elements[0] || 'Cr');
  const [overviewMode, setOverviewMode] = useState(false);

  const getOpts  = el  => ({ ...DEFAULT_OPTS, ...(elOpts[el] || {}) });
  const setOpt   = (el, key, val) => setElOpts(prev => ({ ...prev, [el]: { ...getOpts(el), [key]: val } }));

  const opts             = getOpts(selectedEl);
  const unit             = opts.unit;
  const outlierMethod    = opts.outlierMethod;
  const outlierThreshold = opts.outlierThreshold;
  const forceMode        = opts.forceMode;
  const customIntercept  = opts.customIntercept;
  const setUnit              = v => setOpt(selectedEl, 'unit', v);
  const setOutlierMethod     = v => setOpt(selectedEl, 'outlierMethod', v);
  const setOutlierThreshold  = v => setOpt(selectedEl, 'outlierThreshold', parseFloat(v) || 1.5);
  const setForceMode         = v => setOpt(selectedEl, 'forceMode', v);
  const setCustomIntercept   = v => setOpt(selectedEl, 'customIntercept', v);

  /* ── Feature 10: bulk intercept ── */
  const applyInterceptToAll = useCallback(() => {
    const mode   = getOpts(selectedEl).forceMode;
    const custom = getOpts(selectedEl).customIntercept;
    setElOpts(prev => {
      const next = { ...prev };
      for (const el of elements) next[el] = { ...DEFAULT_OPTS, ...(prev[el] || {}), forceMode: mode, customIntercept: custom };
      return next;
    });
  }, [selectedEl, elements, elOpts]);

  useEffect(() => { if (!elements.includes(selectedEl)) setSelectedEl(elements[0] || ''); }, [elements]);

  const includedIds = useMemo(() => {
    const sel = castSel[selectedEl] || {};
    return new Set(Object.entries(sel).filter(([, v]) => v).map(([k]) => k));
  }, [castSel, selectedEl]);

  const forcedIntercept = useMemo(() => {
    if (forceMode === 'zero')   return 0;
    if (forceMode === 'custom') { const v = parseFloat(customIntercept); return isNaN(v) ? null : v; }
    return null;
  }, [forceMode, customIntercept]);

  const allPts  = useMemo(() => getScatterPoints(selectedEl, casts, includedIds, unit), [selectedEl, casts, includedIds, unit]);
  const inclPts = useMemo(() => allPts.filter(p => p.included), [allPts]);
  const reg     = useMemo(() => inclPts.length >= 2 ? linearRegressionConstrained(inclPts, forcedIntercept) : null, [inclPts, forcedIntercept]);

  const rates = useMemo(() => {
    const r = {};
    for (const el of elements) {
      const sel = castSel[el] || {};
      const ids = new Set(Object.entries(sel).filter(([, v]) => v).map(([k]) => k));
      const pts = getScatterPoints(el, casts, ids, 'g').filter(p => p.included);
      const eOpts = getOpts(el);
      const fi = eOpts.forceMode === 'zero' ? 0 : eOpts.forceMode === 'custom' ? (parseFloat(eOpts.customIntercept) || null) : null;
      r[el] = pts.length >= 2 ? linearRegressionConstrained(pts, fi) : null;
    }
    return r;
  }, [castSel, casts, elements, elOpts]);

  const toggleCast = useCallback(castId => {
    setCastSel(prev => ({ ...prev, [selectedEl]: { ...prev[selectedEl], [castId]: !prev[selectedEl]?.[castId] } }));
  }, [selectedEl, setCastSel]);

  const autoSelect = useCallback(() => {
    const allIds = new Set(casts.map(c => c.id));
    const pts    = getScatterPoints(selectedEl, casts, allIds, 'g');
    const outs   = detectOutliers(pts, outlierMethod, outlierThreshold);
    const newSel = {};
    pts.forEach((p, i) => { newSel[p.id] = !outs[i]; });
    setCastSel(prev => ({ ...prev, [selectedEl]: { ...prev[selectedEl], ...newSel } }));
  }, [selectedEl, casts, setCastSel, outlierMethod, outlierThreshold]);

  const selectAll = useCallback(() => {
    const newSel = {};
    for (const c of casts) newSel[c.id] = true;
    setCastSel(prev => ({ ...prev, [selectedEl]: newSel }));
  }, [selectedEl, casts, setCastSel]);

  const handleSelectElement = useCallback(el => {
    setSelectedEl(el);
    setOverviewMode(false);
  }, []);

  if (!elements.length) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--muted)' }}>
      No data loaded — go to Data tab to import CSVs.
    </div>
  );

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden' }}>
      <ElementList elements={elements} selected={selectedEl} onSelect={handleSelectElement} rates={rates} overviewMode={overviewMode} onToggleOverview={() => setOverviewMode(v => !v)} />

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
        {overviewMode ? (
          /* ── Feature 9: Overview chart ── */
          <OverviewChart elements={elements} rates={rates} accentColor={accentColor} onSelectElement={handleSelectElement} />
        ) : (
          <>
            <PlotHeader
              element={selectedEl} reg={reg}
              includedCount={inclPts.length} totalCount={allPts.length}
              onAutoSelect={autoSelect} onSelectAll={selectAll}
              unit={unit} setUnit={setUnit}
              outlierMethod={outlierMethod} setOutlierMethod={setOutlierMethod}
              outlierThreshold={outlierThreshold} setOutlierThreshold={setOutlierThreshold}
              forceMode={forceMode} setForceMode={setForceMode}
              customIntercept={customIntercept} setCustomIntercept={setCustomIntercept}
              onApplyInterceptToAll={applyInterceptToAll}
            />
            <div style={{ flex: 1, padding: '12px 20px 8px', minHeight: 0 }}>
              <RecoveryChart element={selectedEl} casts={casts} includedIds={includedIds} accentColor={accentColor} unit={unit} forcedIntercept={forcedIntercept} />
            </div>
            <CastStrip casts={casts} selections={castSel[selectedEl] || {}} onToggle={toggleCast} />
          </>
        )}
      </div>

      {!overviewMode && layout === 'balanced' && (
        <StatsPanel reg={reg} includedCount={inclPts.length} total={allPts.length} unit={unit} outlierMethod={outlierMethod} outlierThreshold={outlierThreshold} />
      )}
    </div>
  );
}

Object.assign(window, { AnalysisTab });
