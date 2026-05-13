// RoutesList.jsx + RouteWorkspace.jsx
const { useState: useS_RT, useMemo: useM_RT, useEffect: useE_RT } = React;

function RoutesList({ state, onNav, onCreate, onDelete }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: 12 }}>
        <div className="section-title">Analysis routes</div>
        <div className="small muted" style={{ marginLeft: 8 }}>Saved sets of cast inclusion + per-element regression options.</div>
        <div style={{ flex: 1 }} />
        <button className="primary" onClick={onCreate}>+ New route</button>
      </div>
      <div className="stretchy">
        {state.routes.length === 0 ? (
          <div className="empty">
            <div className="empty-title">No routes</div>
            <div className="empty-sub">A route is a saved analysis context — which casts to fit recoveries from, and per-element regression settings.</div>
            <button className="primary" onClick={onCreate}>+ New route</button>
          </div>
        ) : (
          <table className="data">
            <thead><tr>
              <th>Route</th>
              <th style={{ width: 130, textAlign: 'right' }}>Casts included</th>
              <th style={{ width: 130 }}>Updated</th>
              <th style={{ width: 60 }}></th>
            </tr></thead>
            <tbody>
              {state.routes.map(r => (
                <tr key={r.id} onClick={() => onNav({ tab: 'routes', routeId: r.id })} style={{ cursor: 'pointer' }}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{r.name}</div>
                    {r.description && <div className="small muted">{r.description}</div>}
                  </td>
                  <td className="num">{r.includedCastIds.length}</td>
                  <td className="small muted">{(r.updated || r.created || '').slice(0,10)}</td>
                  <td onClick={e => e.stopPropagation()}>
                    <button className="ghost danger" onClick={() => onDelete(r.id)} disabled={state.routes.length <= 1}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function RouteWorkspace({ state, routeId, onNav, onUpdate }) {
  const route = state.routes.find(r => r.id === routeId);
  if (!route) return (
    <div className="empty">
      <div className="empty-title">Route not found</div>
      <button onClick={() => onNav({ tab: 'routes' })}>Back to routes</button>
    </div>
  );

  const elements = useM_RT(() => window.workflowStore.allElements(state), [state]);
  const measuredCasts = useM_RT(() => state.casts.filter(c => c.status === 'measured'), [state.casts]);

  const includedSet = useM_RT(() => new Set(route.includedCastIds), [route.includedCastIds]);

  const [activeEl, setActiveEl] = useS_RT(elements[0] || 'Ti');
  useE_RT(() => { if (!elements.includes(activeEl)) setActiveEl(elements[0]); }, [elements]);

  const recoveries = useM_RT(() => window.workflowStore.deriveRecoveries(state, route, elements), [state, route, elements]);

  const toggleCast = id => {
    const next = includedSet.has(id) ? route.includedCastIds.filter(x => x !== id) : [...route.includedCastIds, id];
    onUpdate(routeId, { includedCastIds: next, updated: new Date().toISOString() });
  };

  const setEl = (el, patch) => {
    const cur = route.elementOptions?.[el] || { forceMode: 'free', customIntercept: '0' };
    const next = { ...(route.elementOptions || {}), [el]: { ...cur, ...patch } };
    onUpdate(routeId, { elementOptions: next, updated: new Date().toISOString() });
  };

  const setAll = patch => {
    const next = { ...(route.elementOptions || {}) };
    for (const el of elements) next[el] = { ...(next[el] || { forceMode: 'free', customIntercept: '0' }), ...patch };
    onUpdate(routeId, { elementOptions: next, updated: new Date().toISOString() });
  };

  const incAll = () => onUpdate(routeId, { includedCastIds: measuredCasts.map(c => c.id), updated: new Date().toISOString() });
  const incNone = () => onUpdate(routeId, { includedCastIds: [], updated: new Date().toISOString() });

  /* Active element scatter */
  const regCasts = useM_RT(() => window.workflowStore.buildRegressionCasts(state, route), [state, route]);
  const incIds = useM_RT(() => new Set(regCasts.map(c => c.id)), [regCasts]);
  const points = useM_RT(() => window.getScatterPoints(activeEl, regCasts, incIds, 'g').filter(p => p.included), [activeEl, regCasts, incIds]);
  const reg = recoveries[activeEl];

  // Bounds for chart
  const xMax = Math.max(0.01, ...points.map(p => p.x));
  const yMax = Math.max(0.01, ...points.map(p => p.y));
  const axisMax = Math.max(xMax, yMax) * 1.1;

  const elOpts = route.elementOptions?.[activeEl] || { forceMode: 'free', customIntercept: '0' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '14px 24px', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <button className="ghost" onClick={() => onNav({ tab: 'routes' })} style={{ padding: '4px 8px' }}>← Routes</button>
          <div style={{ width: 1, height: 12, background: 'var(--border)' }} />
          <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em' }}>{route.name}</div>
          <span className="pill" style={{ background: 'var(--surface2)', color: 'var(--muted)', borderColor: 'var(--border)' }}>
            {route.includedCastIds.length} of {measuredCasts.length} casts · {elements.length} elements
          </span>
        </div>
        {route.description && <div className="small muted">{route.description}</div>}
      </div>

      {/* Cast inclusion strip */}
      <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <div className="section-title">Casts in scope</div>
          <div style={{ flex: 1 }} />
          <button className="ghost xs" onClick={incAll}>Include all</button>
          <button className="ghost xs" onClick={incNone}>Exclude all</button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {measuredCasts.length === 0 && <div className="small muted">No measured casts yet — measurements feed regression.</div>}
          {measuredCasts.map(c => {
            const on = includedSet.has(c.id);
            return (
              <button key={c.id} onClick={() => toggleCast(c.id)}
                className="mono"
                style={{
                  padding: '5px 9px', fontSize: 10.5,
                  border: '1px solid ' + (on ? 'var(--accent)' : 'var(--border)'),
                  background: on ? 'var(--accent-dim)' : 'var(--surface2)',
                  color: on ? 'var(--accent)' : 'var(--muted)',
                  display: 'flex', alignItems: 'center', gap: 6,
                }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: on ? 'var(--accent)' : 'var(--dim)' }} />
                {c.id}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main split */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex', minHeight: 0 }}>
        {/* Left: element list */}
        <div style={{ width: 300, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center' }}>
            <div className="section-title">Learned recoveries</div>
            <div style={{ flex: 1 }} />
            <button className="ghost xs" onClick={() => setAll({ forceMode: 'zero' })}>All →0</button>
            <button className="ghost xs" onClick={() => setAll({ forceMode: 'free' })}>All free</button>
          </div>
          <div style={{ overflow: 'auto', flex: 1 }}>
            {elements.map(el => {
              const r = recoveries[el];
              const isActive = el === activeEl;
              return (
                <div key={el} onClick={() => setActiveEl(el)}
                  style={{
                    padding: '11px 14px', borderBottom: '1px solid var(--border)',
                    background: isActive ? 'var(--accent-dim)' : 'transparent',
                    borderLeft: '3px solid ' + (isActive ? 'var(--accent)' : 'transparent'),
                    cursor: 'pointer',
                  }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: isActive ? 'var(--accent)' : 'var(--text)', width: 32 }}>{el}</div>
                    <div className="mono" style={{ fontSize: 12 }}>{r ? r.slope.toFixed(3) : <span className="dim">—</span>}</div>
                    <div style={{ flex: 1 }} />
                    <div className="mono xs muted">{r ? `R² ${r.r2.toFixed(2)} · n ${r.n}` : ''}</div>
                  </div>
                  {r && (
                    <div style={{ marginTop: 6, height: 3, background: 'var(--surface2)', borderRadius: 2, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${Math.min(100, r.slope*100)}%`, background: isActive ? 'var(--accent)' : 'var(--muted)' }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: detail */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>
          <div style={{ padding: '12px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{activeEl} regression</div>
            {reg && <span className="pill mono" style={{ background: 'var(--surface2)', color: 'var(--muted)', borderColor: 'var(--border)' }}>
              y = {reg.slope.toFixed(3)}x{reg.intercept ? ` ${reg.intercept >= 0 ? '+' : ''}${reg.intercept.toFixed(3)}` : ''}
            </span>}
            <div style={{ flex: 1 }} />
            <div style={{ display: 'flex', gap: 6 }}>
              {[
                { id: 'free', label: 'Free' },
                { id: 'zero', label: 'Force 0' },
                { id: 'custom', label: 'Custom' },
              ].map(m => (
                <button key={m.id} onClick={() => setEl(activeEl, { forceMode: m.id })}
                  style={{
                    padding: '4px 10px', fontSize: 11,
                    border: '1px solid ' + (elOpts.forceMode === m.id ? 'var(--accent)' : 'var(--border)'),
                    background: elOpts.forceMode === m.id ? 'var(--accent-dim)' : 'var(--surface2)',
                    color: elOpts.forceMode === m.id ? 'var(--accent)' : 'var(--muted)',
                  }}>{m.label}</button>
              ))}
              {elOpts.forceMode === 'custom' && (
                <input className="mono right" style={{ width: 70 }} type="number" step="0.001"
                  value={elOpts.customIntercept} onChange={e => setEl(activeEl, { customIntercept: e.target.value })} />
              )}
            </div>
          </div>

          {/* Chart */}
          <div style={{ flex: 1, padding: 18, display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
            <Scatter points={points} reg={reg} axisMax={axisMax} elementName={activeEl} />
            {/* Stats */}
            <div style={{ display: 'flex', gap: 24, padding: '12px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 }}>
              {[
                { k: 'Slope',     v: reg ? reg.slope.toFixed(4) : '—' },
                { k: 'Intercept', v: reg ? (reg.forced ? `${reg.intercept.toFixed(3)} (forced)` : reg.intercept.toFixed(3)) : '—' },
                { k: 'R²',        v: reg ? reg.r2.toFixed(3) : '—' },
                { k: 'SE',        v: reg ? `±${reg.se.toFixed(4)}` : '—' },
                { k: 'n',         v: reg ? reg.n : 0 },
              ].map(s => (
                <div key={s.k} className="col gap-4">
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

function Scatter({ points, reg, axisMax, elementName }) {
  const W = 520, H = 320, P = 36;
  const sx = v => P + (v / axisMax) * (W - 2*P);
  const sy = v => H - P - (v / axisMax) * (H - 2*P);
  const ticks = 5;
  const tickVals = Array.from({ length: ticks+1 }, (_, i) => (axisMax * i / ticks));

  return (
    <div style={{ flex: 1, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, padding: 12, minHeight: 280, display: 'flex', flexDirection: 'column' }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" style={{ flex: 1, width: '100%', minHeight: 240 }}>
        {/* grid + ticks */}
        {tickVals.map((v, i) => (
          <g key={i}>
            <line x1={sx(v)} y1={P} x2={sx(v)} y2={H-P} stroke="rgba(255,255,255,0.04)" />
            <line x1={P} y1={sy(v)} x2={W-P} y2={sy(v)} stroke="rgba(255,255,255,0.04)" />
            <text x={sx(v)} y={H-P+14} textAnchor="middle" fontSize="9" fill="var(--dim)" fontFamily="var(--mono)">{v.toFixed(2)}</text>
            <text x={P-6} y={sy(v)+3} textAnchor="end" fontSize="9" fill="var(--dim)" fontFamily="var(--mono)">{v.toFixed(2)}</text>
          </g>
        ))}
        {/* axes */}
        <line x1={P} y1={H-P} x2={W-P} y2={H-P} stroke="var(--border2)" />
        <line x1={P} y1={P} x2={P} y2={H-P} stroke="var(--border2)" />
        {/* y=x reference */}
        <line x1={sx(0)} y1={sy(0)} x2={sx(axisMax)} y2={sy(axisMax)} stroke="var(--dim)" strokeDasharray="3,3" opacity="0.5" />
        {/* fitted line */}
        {reg && (
          <line x1={sx(0)} y1={sy(reg.intercept || 0)}
            x2={sx(axisMax)} y2={sy(reg.slope * axisMax + (reg.intercept || 0))}
            stroke="var(--accent)" strokeWidth="1.5" />
        )}
        {/* points */}
        {points.map((p, i) => (
          <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r="3.5" fill="var(--text)" stroke="var(--bg)" strokeWidth="1" />
        ))}
        {/* labels */}
        <text x={W-P} y={H-6} textAnchor="end" fontSize="10" fill="var(--muted)">input mass {elementName} (g)</text>
        <text x={6} y={P-8} fontSize="10" fill="var(--muted)">output mass {elementName} (g)</text>
        {points.length === 0 && (
          <text x={W/2} y={H/2} textAnchor="middle" fontSize="12" fill="var(--dim)">No data — include casts above</text>
        )}
      </svg>
    </div>
  );
}

window.RoutesList = RoutesList;
window.RouteWorkspace = RouteWorkspace;
