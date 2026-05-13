// RouteWorkspace.jsx — full route page: cast inclusion, per-element regression, learned recoveries
const { useState: useS_RW, useMemo: useM_RW, useEffect: useE_RW, useRef: useR_RW } = React;

function RouteWorkspace({ state, routeId, onNav, onUpdateRoute, onDeleteRoute, toast }) {
  const route = state.routes.find(r => r.id === routeId);
  if (!route) return (
    <div className="empty">
      <div className="empty-title">Route not found</div>
      <button onClick={() => onNav({ tab: 'routes' })}>Back to routes</button>
    </div>
  );

  const elements = useM_RW(() => window.workflowStore.allElements(state), [state]);
  const measuredCasts = useM_RW(() => state.casts.filter(c => c.status === 'measured' && c.measured), [state.casts]);
  const incSet = useM_RW(() => new Set(route.includedCastIds), [route.includedCastIds]);

  const recoveries = useM_RW(() => window.workflowStore.deriveRecoveries(state, route, elements), [state, route, elements]);
  const fitMeta = useM_RW(() => window.workflowPredict.computeRouteFitMeta(state, route), [state, route]);
  const outlierScores = useM_RW(() => window.workflowPredict.computeOutlierScores(fitMeta, route.includedCastIds), [fitMeta, route.includedCastIds]);
  const [sortBy, setSortBy] = useS_RW('id'); // 'id' | 'residual'

  const [activeEl, setActiveEl] = useS_RW(elements[0] || 'Al');
  useE_RW(() => { if (!elements.includes(activeEl) && elements.length) setActiveEl(elements[0]); }, [elements]);

  const toggleCast = (id) => {
    const next = incSet.has(id) ? route.includedCastIds.filter(x => x !== id) : [...route.includedCastIds, id];
    onUpdateRoute(route.id, { includedCastIds: next });
  };
  const includeAll = () => onUpdateRoute(route.id, { includedCastIds: measuredCasts.map(c => c.id) });
  const excludeAll = () => onUpdateRoute(route.id, { includedCastIds: [] });

  const elOpts = route.elementOptions?.[activeEl] || { forceMode: 'free', customIntercept: '0' };
  const setElOpts = (patch) => {
    const next = {
      ...(route.elementOptions || {}),
      [activeEl]: { ...elOpts, ...patch },
    };
    onUpdateRoute(route.id, { elementOptions: next });
  };

  // Build scatter points for active element
  const regCasts = useM_RW(() => window.workflowStore.buildRegressionCasts(state, route), [state, route]);
  const scatter = useM_RW(() => {
    const ids = new Set(regCasts.map(c => c.id));
    return window.getScatterPoints(activeEl, regCasts, ids, 'g').filter(p => p.included);
  }, [regCasts, activeEl]);

  const fit = recoveries[activeEl];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '14px 24px', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <button className="ghost" onClick={() => onNav({ tab: 'routes' })} style={{ padding: '4px 8px' }}>← Routes</button>
          <div style={{ width: 1, height: 12, background: 'var(--border)' }} />
          <input style={{ fontSize: 15, fontWeight: 700, padding: '4px 8px', minWidth: 200, background: 'transparent', border: '1px solid transparent' }}
            onFocus={e => e.target.style.border = '1px solid var(--border)'}
            onBlur={e => { e.target.style.border = '1px solid transparent'; }}
            value={route.name} onChange={e => onUpdateRoute(route.id, { name: e.target.value })} />
          <span className="pill" style={{ background: 'var(--surface2)', color: 'var(--muted)', borderColor: 'var(--border)' }}>
            {route.includedCastIds.length} of {measuredCasts.length} casts · {elements.length} elements
          </span>
          <div style={{ flex: 1 }} />
          <button className="ghost danger" onClick={() => {
            if (state.routes.length === 1) { toast('Cannot delete the only route', 'error'); return; }
            onDeleteRoute(route.id);
          }}>Delete route</button>
        </div>
        <input
          placeholder="Description (optional)"
          style={{ width: '100%', background: 'transparent', border: 'none', padding: 0, color: 'var(--muted)', fontSize: 11.5 }}
          value={route.description} onChange={e => onUpdateRoute(route.id, { description: e.target.value })} />
      </div>

      {/* Cast strip */}
      <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <div className="section-title">Casts in scope</div>
          <span className="muted xs">{route.includedCastIds.length} / {measuredCasts.length} included</span>
          <div style={{ flex: 1 }} />
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <span className="muted xs" style={{ marginRight: 4 }}>Sort:</span>
            <button className={`ghost xs ${sortBy === 'id' ? '' : ''}`}
              onClick={() => setSortBy('id')}
              style={{ color: sortBy === 'id' ? 'var(--accent)' : 'var(--muted)' }}>ID</button>
            <button className="ghost xs"
              onClick={() => setSortBy('residual')}
              style={{ color: sortBy === 'residual' ? 'var(--accent)' : 'var(--muted)' }}>Outlier score</button>
          </div>
          <button className="ghost xs" onClick={includeAll}>Include all</button>
          <button className="ghost xs" onClick={excludeAll}>Exclude all</button>
          <button className="ghost xs" onClick={() => window.workflowExport.exportRecoveriesCSV(state, route)}>Export CSV…</button>
        </div>
        {measuredCasts.length === 0 ? (
          <div className="muted small" style={{ padding: '6px 0' }}>No measured casts yet. Once casts reach the Measured stage they'll appear here for inclusion.</div>
        ) : (() => {
            const sorted = [...measuredCasts].sort((a, b) => {
              if (sortBy === 'residual') {
                const sa = outlierScores[a.id] ?? -1;
                const sb = outlierScores[b.id] ?? -1;
                return sb - sa;
              }
              return a.id.localeCompare(b.id);
            });
            return (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {sorted.map(c => {
                const on = incSet.has(c.id);
                const score = outlierScores[c.id];
                const hot = on && score != null && score > 1.5; // >1.5σ avg → flag
                const veryHot = on && score != null && score > 2.5;
                const dotColor = !on ? 'var(--dim)'
                  : veryHot ? 'var(--red)'
                  : hot ? 'var(--yellow)'
                  : 'var(--accent)';
                const elDeltas = (() => {
                  if (!on || !c.measured?.composition) return null;
                  const parts = [];
                  for (const [el, m] of Object.entries(fitMeta)) {
                    const r = m.residuals?.[c.id];
                    if (r == null) continue;
                    parts.push(`${el} ${(r>0?'+':'')+r.toFixed(3)}g`);
                  }
                  return parts.slice(0, 6).join(' · ');
                })();
                return (
                  <button key={c.id} onClick={() => toggleCast(c.id)}
                    title={elDeltas ? `Residuals (g out − fit):\n${elDeltas}${score!=null?`\nMean |z| = ${score.toFixed(2)}`:''}` : (on ? 'Included' : 'Excluded')}
                    style={{
                      padding: '5px 9px', borderRadius: 5,
                      border: '1px solid ' + (on ? (veryHot ? 'var(--red)' : hot ? 'var(--yellow)' : 'var(--accent)') : 'var(--border)'),
                      background: on ? (veryHot ? 'var(--red-dim)' : hot ? 'var(--yellow-dim)' : 'var(--accent-dim)') : 'var(--surface2)',
                      color: on ? (veryHot ? 'var(--red)' : hot ? 'var(--yellow)' : 'var(--accent)') : 'var(--muted)',
                      fontFamily: 'var(--mono)', fontSize: 10.5, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', gap: 6,
                    }}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: dotColor }} />
                    {c.id.replace(/^(C-\d+-|\d{2}-)/, '')}
                    {on && score != null && score > 1.5 && (
                      <span className="mono xs" style={{ opacity: 0.85 }}>·{score.toFixed(1)}σ</span>
                    )}
                  </button>
                );
              })}
            </div>
            );
        })()}
      </div>

      {/* Main split */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex' }}>
        {/* Left: element list */}
        <div style={{ width: 280, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center' }}>
            <div className="section-title">Learned recoveries</div>
            <div style={{ flex: 1 }} />
            <button className="ghost xs" onClick={() => {
              const next = { ...(route.elementOptions || {}) };
              for (const el of elements) next[el] = { ...(next[el] || { customIntercept: '0' }), forceMode: 'zero' };
              onUpdateRoute(route.id, { elementOptions: next });
              toast('All intercepts forced to zero');
            }}>Force all → 0</button>
          </div>
          <div style={{ overflow: 'auto', flex: 1 }}>
            {elements.length === 0 && <div className="empty-sub" style={{ padding: 20 }}>No elements found.</div>}
            {elements.map((el) => {
              const r = recoveries[el];
              const slope = r?.slope;
              const r2 = r?.rSquared;
              const m = fitMeta[el];
              const lvl = window.workflowPredict.confidenceLevel({ n: m?.n, r2, slope });
              const confColor = window.workflowPredict.confidenceColor(lvl);
              const isActive = el === activeEl;
              return (
                <div key={el} onClick={() => setActiveEl(el)} style={{
                  padding: '12px 14px', borderBottom: '1px solid var(--border)',
                  background: isActive ? 'var(--accent-dim)' : 'transparent',
                  borderLeft: '3px solid ' + (isActive ? 'var(--accent)' : 'transparent'),
                  cursor: 'pointer',
                }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: isActive ? 'var(--accent)' : 'var(--text)', width: 28 }}>{el}</div>
                    <div className="mono" style={{ fontSize: 12, color: slope != null ? 'var(--text)' : 'var(--dim)' }}>{slope != null ? slope.toFixed(3) : '—'}</div>
                    <div style={{ flex: 1 }} />
                    <span title={`Confidence: ${window.workflowPredict.confidenceLabel(lvl)} · n=${m?.n ?? 0}${r2!=null?` · r²=${r2.toFixed(2)}`:''}`}
                      style={{ width: 6, height: 6, borderRadius: '50%', background: confColor }} />
                    <div className="mono small muted">n={m?.n ?? 0}{r2 != null ? ` · r² ${r2.toFixed(2)}` : ''}</div>
                  </div>
                  <div style={{ marginTop: 8, height: 3, background: 'var(--surface2)', borderRadius: 2, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${Math.min(100, Math.max(0, (slope ?? 0)*100))}%`, background: isActive ? 'var(--accent)' : 'var(--muted)', transition: 'width 0.18s' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: regression detail */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ padding: '10px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{activeEl} regression</div>
            {fit && <span className="pill" style={{ background: 'var(--surface2)', color: 'var(--muted)', borderColor: 'var(--border)' }}>
              <span className="mono">y = {fit.slope.toFixed(3)}x{fit.intercept >= 0 ? ' + ' : ' − '}{Math.abs(fit.intercept).toFixed(3)}</span>
            </span>}
            <div style={{ flex: 1 }} />
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--muted)' }}>
              <input type="radio" name={`fm-${activeEl}`} checked={elOpts.forceMode === 'free'} onChange={() => setElOpts({ forceMode: 'free' })} /> Free
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--muted)' }}>
              <input type="radio" name={`fm-${activeEl}`} checked={elOpts.forceMode === 'zero'} onChange={() => setElOpts({ forceMode: 'zero' })} /> Force = 0
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--muted)' }}>
              <input type="radio" name={`fm-${activeEl}`} checked={elOpts.forceMode === 'custom'} onChange={() => setElOpts({ forceMode: 'custom' })} /> Custom
              <input className="mono" style={{ width: 60, padding: '3px 6px' }} placeholder="0.0"
                disabled={elOpts.forceMode !== 'custom'}
                value={elOpts.customIntercept} onChange={e => setElOpts({ customIntercept: e.target.value })} />
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--muted)', borderLeft: '1px solid var(--border)', paddingLeft: 12 }}>
              <input type="checkbox" checked={!!elOpts.useCustomSlope} onChange={e => setElOpts({ useCustomSlope: e.target.checked })} /> Override slope
              <input className="mono" style={{ width: 70, padding: '3px 6px' }} placeholder="auto" type="number" step="0.001"
                disabled={!elOpts.useCustomSlope}
                value={elOpts.customSlope ?? ''} onChange={e => setElOpts({ customSlope: e.target.value })} />
            </label>
          </div>

          <div style={{ flex: 1, padding: 18, display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
            <RegressionPlot points={scatter} fit={fit} element={activeEl} onTogglePoint={toggleCast} />
            {/* Stats */}
            <div style={{ display: 'flex', gap: 16, padding: '10px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, flexWrap: 'wrap' }}>
              {[
                { k: 'Slope', v: fit?.slope != null ? fit.slope.toFixed(3) + (fit.isCustomSlope ? ' (custom)' : '') : '—' },
                { k: 'Intercept', v: fit?.intercept != null ? fit.intercept.toFixed(3) + (elOpts.forceMode === 'zero' ? ' (forced)' : elOpts.forceMode === 'custom' ? ' (custom)' : '') : '—' },
                { k: 'R²', v: fit?.rSquared != null ? fit.rSquared.toFixed(3) : '—' },
                { k: 'SE slope', v: fit?.slopeSE != null ? '±' + fit.slopeSE.toFixed(4) : '—' },
                { k: 'n', v: scatter.length },
              ].map(s => (
                <div key={s.k} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <div className="xs muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>{s.k}</div>
                  <div className="mono" style={{ fontSize: 13, fontWeight: 600 }}>{s.v}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── RegressionPlot ── */
function RegressionPlot({ points, fit, element, onTogglePoint }) {
  const ref = useR_RW(null);
  const [size, setSize] = useS_RW({ w: 600, h: 280 });

  useE_RW(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(es => {
      const { width, height } = es[0].contentRect;
      setSize({ w: Math.max(200, width), h: Math.max(180, height) });
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);

  const pad = { l: 48, r: 14, t: 14, b: 32 };
  const W = size.w, H = size.h;
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;

  if (points.length === 0) {
    return <div ref={ref} style={{ flex: 1, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 240 }}>
      <div className="muted small">No measurements for {element} in selected casts</div>
    </div>;
  }

  const xs = points.map(p => p.x);
  const ys = points.map(p => p.y);
  const xMax = Math.max(...xs, 0.01) * 1.08;
  const yMax = Math.max(...ys, 0.01, fit ? fit.slope * xMax + fit.intercept : 0) * 1.08;

  const sx = x => pad.l + (x / xMax) * innerW;
  const sy = y => pad.t + innerH - (y / yMax) * innerH;

  // Fit line endpoints
  let lineX0 = 0, lineX1 = xMax;
  let lineY0 = fit ? fit.slope * lineX0 + fit.intercept : 0;
  let lineY1 = fit ? fit.slope * lineX1 + fit.intercept : 0;

  // Gridlines
  const gridX = 5, gridY = 5;

  return (
    <div ref={ref} style={{ flex: 1, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, position: 'relative', minHeight: 240 }}>
      <svg width={W} height={H} style={{ display: 'block' }}>
        {/* grid */}
        {Array.from({ length: gridX + 1 }).map((_, i) => {
          const x = pad.l + (i / gridX) * innerW;
          return <line key={`gx${i}`} x1={x} x2={x} y1={pad.t} y2={pad.t + innerH} stroke="rgba(255,255,255,0.04)" />;
        })}
        {Array.from({ length: gridY + 1 }).map((_, i) => {
          const y = pad.t + (i / gridY) * innerH;
          return <line key={`gy${i}`} x1={pad.l} x2={pad.l + innerW} y1={y} y2={y} stroke="rgba(255,255,255,0.04)" />;
        })}
        {/* axes */}
        <line x1={pad.l} y1={pad.t + innerH} x2={pad.l + innerW} y2={pad.t + innerH} stroke="var(--border2)" />
        <line x1={pad.l} y1={pad.t} x2={pad.l} y2={pad.t + innerH} stroke="var(--border2)" />
        {/* x labels */}
        {Array.from({ length: gridX + 1 }).map((_, i) => {
          const x = pad.l + (i / gridX) * innerW;
          const v = (i / gridX) * xMax;
          return <text key={`xt${i}`} x={x} y={pad.t + innerH + 16} textAnchor="middle" fill="var(--dim)" fontSize="9" fontFamily="var(--mono)">{v.toFixed(2)}</text>;
        })}
        {/* y labels */}
        {Array.from({ length: gridY + 1 }).map((_, i) => {
          const y = pad.t + innerH - (i / gridY) * innerH;
          const v = (i / gridY) * yMax;
          return <text key={`yt${i}`} x={pad.l - 6} y={y + 3} textAnchor="end" fill="var(--dim)" fontSize="9" fontFamily="var(--mono)">{v.toFixed(2)}</text>;
        })}
        {/* axis titles */}
        <text x={pad.l + innerW / 2} y={H - 4} textAnchor="middle" fill="var(--muted)" fontSize="10">Input mass · {element} (g)</text>
        <text transform={`rotate(-90 ${10} ${pad.t + innerH / 2})`} x={10} y={pad.t + innerH / 2} textAnchor="middle" fill="var(--muted)" fontSize="10">Output mass · {element} (g)</text>
        {/* fit line */}
        {fit && <line x1={sx(lineX0)} y1={sy(Math.max(0, lineY0))} x2={sx(lineX1)} y2={sy(Math.max(0, lineY1))} stroke="var(--accent)" strokeWidth="1.5" opacity="0.85" />}
        {/* points */}
        {points.map((p, i) => {
          const pred = fit ? fit.slope * p.x + (fit.intercept || 0) : null;
          const resid = pred != null ? p.y - pred : 0;
          // Compute σ across all points to flag outliers
          const sigma = (() => {
            if (!fit || points.length < 3) return null;
            const rs = points.map(pt => pt.y - (fit.slope * pt.x + (fit.intercept || 0)));
            const m = rs.reduce((a,b)=>a+b,0)/rs.length;
            const v = rs.reduce((a,b)=>a+(b-m)*(b-m),0)/rs.length;
            return Math.sqrt(v) || null;
          })();
          const z = sigma ? Math.abs(resid / sigma) : 0;
          const color = z > 2.5 ? 'var(--red)' : z > 1.5 ? 'var(--yellow)' : 'var(--text)';
          return (
            <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={z > 1.5 ? 4.5 : 3.5} fill={color} stroke="var(--bg)" strokeWidth="1.2"
              style={{ cursor: onTogglePoint ? 'pointer' : 'default' }}
              onClick={() => onTogglePoint && onTogglePoint(p.castId)}>
              <title>{p.castId} · in {p.x.toFixed(3)} g, out {p.y.toFixed(3)} g · resid {(resid>0?'+':'')+resid.toFixed(3)} g{sigma?` (${z.toFixed(1)}σ)`:''}{onTogglePoint?'\nClick to exclude from route':''}</title>
            </circle>
          );
        })}
      </svg>
    </div>
  );
}

window.RouteWorkspace = RouteWorkspace;
