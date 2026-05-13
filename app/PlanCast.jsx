// PlanCast.jsx — modal for creating a new cast (target + route + optimization)
const { useState: useS_PC, useMemo: useM_PC, useEffect: useE_PC } = React;

function PlanCast({ open, state, defaultRouteId, onClose, onSave, toast }) {
  const elements = useM_PC(() => window.workflowStore.allElements(state), [state]);
  const [name, setName] = useS_PC('');
  const [mass, setMass] = useS_PC(200);
  const [routeId, setRouteId] = useS_PC(defaultRouteId || state.routes[0]?.id || null);
  const [target, setTarget] = useS_PC({});               // { el: '%' as string }
  const [maxC, setMaxC]     = useS_PC({});               // { el: '%' as string }
  const [fsOn, setFsOn]     = useS_PC({});               // { fsId: bool }
  const [fsMin, setFsMin]   = useS_PC({});               // { fsId: number }
  const [fsMax, setFsMax]   = useS_PC({});
  const [result, setResult] = useS_PC(null);

  useE_PC(() => { if (open) {
    setName(''); setMass(200); setRouteId(defaultRouteId || state.routes[0]?.id || null);
    setTarget({}); setMaxC({}); setFsOn({}); setFsMin({}); setFsMax({}); setResult(null);
  } }, [open, defaultRouteId]);

  const route = state.routes.find(r => r.id === routeId);
  const recoveries = useM_PC(() => route ? window.workflowStore.deriveRecoveries(state, route, elements) : {}, [state, route, elements]);

  const activeFs = state.feedstocks.filter(f => fsOn[f.id]);

  const compute = () => {
    if (!activeFs.length) { toast('Select at least one feedstock', 'error'); return; }
    const fsConstraints = {};
    for (const f of state.feedstocks) {
      fsConstraints[f.id] = {
        on: !!fsOn[f.id],
        min: fsMin[f.id] || 0,
        max: fsMax[f.id] || '',
      };
    }
    const elementConfig = {};
    for (const el of elements) {
      const tv = target[el], mv = maxC[el];
      if (tv != null && tv !== '') elementConfig[el] = { type: 'target', targetValue: tv, maxValue: mv ?? '' };
      else if (mv != null && mv !== '') elementConfig[el] = { type: 'residual', targetValue: '', maxValue: mv };
      else elementConfig[el] = { type: 'ignore', targetValue: '', maxValue: '' };
    }
    const r = window.runOptimization(state.feedstocks, fsConstraints, elementConfig, parseFloat(mass) || 0, recoveries);
    if (!r) { toast('Optimization failed', 'error'); return; }
    setResult(r);
  };

  const save = () => {
    const cleanTarget = {};
    for (const [k, v] of Object.entries(target)) {
      const n = parseFloat(v);
      if (!isNaN(n)) cleanTarget[k] = n;
    }
    if (!Object.keys(cleanTarget).length) { toast('Add at least one target element', 'error'); return; }
    const cast = window.workflowStore.newCast({ target: cleanTarget, mass: parseFloat(mass) || 0, routeId, name });
    if (result) {
      cast.chargeCalculated = result.weights;
      // Snapshot recoveries used
      const snap = {};
      for (const el of elements) {
        const r = recoveries[el];
        if (r) snap[el] = { slope: r.slope, intercept: r.intercept, source: route?.name || 'route' };
      }
      cast.recoverySnapshot = snap;
    }
    onSave(cast);
  };

  return (
    <Modal open={open} onClose={onClose} title="Plan new cast" width={920}
      footer={<>
        <button onClick={onClose}>Cancel</button>
        <button onClick={compute} disabled={!Object.values(target).some(v => v !== '' && v != null)}>Compute charge</button>
        <button className="primary" onClick={save}>Save cast</button>
      </>}>
      <div className="col gap-16">
        {/* Top row */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px 1fr', gap: 12 }}>
          <label className="col gap-4">
            <span className="xs muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>Name (optional)</span>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Ti-6Al-4V trial 3" />
          </label>
          <label className="col gap-4">
            <span className="xs muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>Mass (g)</span>
            <input className="mono right" type="number" value={mass} onChange={e => setMass(e.target.value)} />
          </label>
          <label className="col gap-4">
            <span className="xs muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>Route</span>
            <select value={routeId || ''} onChange={e => setRouteId(e.target.value || null)}>
              {state.routes.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
              {!state.routes.length && <option value="">— no routes —</option>}
            </select>
          </label>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          {/* Target composition */}
          <div className="card">
            <div className="card-header"><div className="section-title">Target composition</div></div>
            <div style={{ padding: 0, maxHeight: 320, overflow: 'auto' }}>
              <table className="data">
                <thead><tr>
                  <th>Element</th>
                  <th style={{ textAlign: 'right' }}>Target %</th>
                  <th style={{ textAlign: 'right' }}>Max %</th>
                  <th style={{ textAlign: 'right' }}>Recovery</th>
                </tr></thead>
                <tbody>
                  {elements.map(el => (
                    <tr key={el}>
                      <td style={{ fontWeight: 600 }}>{el}</td>
                      <td style={{ textAlign: 'right' }}>
                        <input className="mono right" style={{ width: 75 }} type="number" step="0.01"
                          value={target[el] ?? ''} onChange={e => setTarget({ ...target, [el]: e.target.value })} />
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <input className="mono right" style={{ width: 70 }} type="number" step="0.01"
                          value={maxC[el] ?? ''} onChange={e => setMaxC({ ...maxC, [el]: e.target.value })} />
                      </td>
                      <td className="num muted">{recoveries[el] ? recoveries[el].slope.toFixed(3) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Feedstocks */}
          <div className="card">
            <div className="card-header">
              <div className="section-title">Feedstocks in scope</div>
              <div style={{ flex: 1 }} />
              <button className="ghost xs" onClick={() => setFsOn(Object.fromEntries(state.feedstocks.map(f => [f.id, true])))}>All</button>
              <button className="ghost xs" onClick={() => setFsOn({})}>None</button>
            </div>
            <div style={{ padding: 0, maxHeight: 320, overflow: 'auto' }}>
              <table className="data">
                <thead><tr>
                  <th></th>
                  <th>Feedstock</th>
                  <th style={{ textAlign: 'right' }}>Min g</th>
                  <th style={{ textAlign: 'right' }}>Max g</th>
                  <th style={{ textAlign: 'right' }}>Calc</th>
                </tr></thead>
                <tbody>
                  {state.feedstocks.map(f => (
                    <tr key={f.id}>
                      <td style={{ width: 30 }}><input type="checkbox" checked={!!fsOn[f.id]} onChange={e => setFsOn({ ...fsOn, [f.id]: e.target.checked })} /></td>
                      <td><span className="small">{f.name}</span></td>
                      <td style={{ textAlign: 'right' }}><input className="mono right" style={{ width: 56 }} type="number" step="0.1" value={fsMin[f.id] ?? ''} onChange={e => setFsMin({ ...fsMin, [f.id]: e.target.value })} disabled={!fsOn[f.id]} /></td>
                      <td style={{ textAlign: 'right' }}><input className="mono right" style={{ width: 56 }} type="number" step="0.1" value={fsMax[f.id] ?? ''} onChange={e => setFsMax({ ...fsMax, [f.id]: e.target.value })} disabled={!fsOn[f.id]} /></td>
                      <td className="num">{result?.weights?.[f.id] != null ? result.weights[f.id].toFixed(4) : <span className="dim">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {result && (
          <div className="card">
            <div className="card-header">
              <div className="section-title">Predicted output</div>
              <div style={{ flex: 1 }} />
              <span className="small muted">RMSE <span className="mono" style={{ color: 'var(--text)' }}>{result.rmse.toFixed(3)}%</span></span>
            </div>
            <div style={{ padding: 0 }}>
              <table className="data">
                <thead><tr>
                  <th>Element</th>
                  <th style={{ textAlign: 'right' }}>Target</th>
                  <th style={{ textAlign: 'right' }}>Predicted</th>
                  <th style={{ textAlign: 'right' }}>Δ</th>
                </tr></thead>
                <tbody>
                  {Object.keys(result.predictedComp).filter(el => result.predictedComp[el] > 0.001 || target[el]).map(el => {
                    const t = parseFloat(target[el]);
                    const p = result.predictedComp[el];
                    const d = (!isNaN(t)) ? p - t : null;
                    return (
                      <tr key={el}>
                        <td style={{ fontWeight: 600 }}>{el}</td>
                        <td className="num muted">{!isNaN(t) ? t.toFixed(3) : '—'}</td>
                        <td className="num">{p.toFixed(3)}</td>
                        <td className="num" style={{ color: d == null ? 'var(--dim)' : Math.abs(d) < 0.05 ? 'var(--green)' : Math.abs(d) < 0.2 ? 'var(--yellow)' : 'var(--red)' }}>
                          {d == null ? '—' : (d > 0 ? '+' : '') + d.toFixed(3)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

window.PlanCast = PlanCast;
