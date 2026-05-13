// NewCastModal.jsx — wizard for creating a planned cast
//   1. Pick route + name + total mass
//   2. Set target composition
//   3. Pick feedstocks
//   4. Run optimizer → calculated charge
//   5. Save as Planned

const { useState: useS_NC, useMemo: useM_NC, useEffect: useE_NC } = React;

function NewCastModal({ open, onClose, state, onCreate, toast }) {
  const [step, setStep] = useS_NC(0);
  const [name, setName] = useS_NC('');
  const [mass, setMass] = useS_NC(200);
  const [routeId, setRouteId] = useS_NC(state.routes[0]?.id || null);
  const [target, setTarget] = useS_NC({});
  const [balanceEl, setBalanceEl] = useS_NC('');   // element to fill remainder; '' = none
  const [fsIds, setFsIds] = useS_NC([]);
  const [calcResult, setCalcResult] = useS_NC(null);
  const [calcError, setCalcError] = useS_NC(null);

  useE_NC(() => {
    if (open) {
      setStep(0); setName(''); setMass(200); setRouteId(state.routes[0]?.id || null);
      setTarget({}); setBalanceEl(''); setFsIds([]); setCalcResult(null); setCalcError(null);
    }
  }, [open]);

  const elements = useM_NC(() => window.workflowStore.allElements(state), [state]);
  const route = state.routes.find(r => r.id === routeId);
  const recoveries = useM_NC(() => route ? window.workflowStore.deriveRecoveries(state, route, elements) : {}, [state, route, elements]);
  const fitMeta = useM_NC(() => route ? window.workflowPredict.computeRouteFitMeta(state, route) : {}, [state, route]);

  const targetTotal = Object.values(target).reduce((a,b) => a + (parseFloat(b) || 0), 0);

  /* Step 4 — run optimizer */
  const runCalc = () => {
    setCalcError(null); setCalcResult(null);
    try {
      const fsObjs = fsIds.map(id => state.feedstocks.find(f => f.id === id)).filter(Boolean);
      if (fsObjs.length === 0) throw new Error('No valid feedstocks selected');
      const fsConstraints = Object.fromEntries(fsObjs.map(f => [f.id, { on: true, min: '', max: '' }]));
      const elCfg = {};
      // Union of target elements + elements present in selected feedstocks
      const fsEls = new Set();
      fsObjs.forEach(f => Object.keys(f.composition || {}).forEach(e => fsEls.add(e)));
      const allEls = Array.from(new Set([...elements, ...fsEls]));
      // Sanity: target elements must be reachable from at least one selected feedstock
      const unreachable = Object.keys(target)
        .filter(el => target[el] !== '' && target[el] != null && el !== balanceEl)
        .filter(el => !fsEls.has(el));
      if (unreachable.length) throw new Error(`No selected feedstock contains ${unreachable.join(', ')}`);
      for (const el of allEls) {
        if (el === balanceEl) {
          elCfg[el] = { type: 'residual', targetValue: '', maxValue: '' };
        } else if (target[el] != null && target[el] !== '') {
          elCfg[el] = { type: 'target', targetValue: parseFloat(target[el]), maxValue: '' };
        } else {
          elCfg[el] = { type: 'residual', targetValue: '', maxValue: '' };
        }
      }
      const rates = {};
      for (const el of allEls) {
        const r = recoveries[el];
        rates[el] = (r && typeof r.slope === 'number')
          ? { slope: r.slope, intercept: r.intercept || 0 }
          : { slope: 1, intercept: 0 };
      }
      const raw = window.runOptimization(fsObjs, fsConstraints, elCfg, parseFloat(mass), rates);
      if (!raw) throw new Error('Optimizer returned no result — check feedstocks');
      const weightsArr = fsIds.map(id => raw.weights[id] || 0);
      setCalcResult({ weights: weightsArr, raw, iterations: '—', finalLoss: raw.rmse, converged: raw.rmse < 1 });
    } catch (e) {
      console.error('[Workflow] Optimizer failure:', e, { target, balanceEl, fsIds, mass });
      setCalcError(e.message);
    }
  };

  const submit = () => {
    if (!calcResult) { toast('Run calculation first', 'error'); return; }
    const id = window.workflowStore.nextCastId(state.casts);
    const chargeCalculated = {};
    fsIds.forEach((id, i) => { chargeCalculated[id] = calcResult.weights[i] || 0; });
    // Snapshot recoveries used
    const snap = {};
    for (const el of Object.keys(target)) {
      if (recoveries[el]) snap[el] = { slope: recoveries[el].slope, intercept: recoveries[el].intercept };
    }
    const cast = window.workflowStore.newCast({
      id,
      name,
      status: 'planned',
      target: Object.fromEntries(
        Object.entries(target)
          .filter(([k,v]) => v !== '' && v != null && !isNaN(parseFloat(v)) && k !== balanceEl)
          .map(([k,v]) => [k, parseFloat(v)])
      ),
      balanceElement: balanceEl || null,
      mass: parseFloat(mass),
      routeId,
      chargeCalculated,
      recoverySnapshot: snap,
    });
    onCreate(cast);
    onClose();
    toast(`Cast ${id} planned`);
  };

  const canStep0 = mass > 0;
  const canStep1 = balanceEl || (Object.keys(target).length > 0 && Object.values(target).some(v => parseFloat(v) > 0));
  const canStep2 = fsIds.length > 0;

  const STEPS = ['Setup', 'Target', 'Feedstocks', 'Calculate'];

  if (!open) return null;
  return (
    <Modal open={open} onClose={onClose} title="New cast" width={760}
      footer={<>
        {step > 0 && <button onClick={() => setStep(step - 1)}>← Back</button>}
        <div style={{ flex: 1 }} />
        {step < 3 && <button className="primary"
          disabled={(step === 0 && !canStep0) || (step === 1 && !canStep1) || (step === 2 && !canStep2)}
          onClick={() => setStep(step + 1)}>Next →</button>}
        {step === 3 && <button className="primary" disabled={!calcResult} onClick={submit}>Create planned cast</button>}
      </>}>
      {/* Step indicator */}
      <div style={{ display: 'flex', gap: 0, marginBottom: 18, border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
        {STEPS.map((s, i) => (
          <div key={s} style={{
            flex: 1, padding: '8px 12px',
            borderRight: i < STEPS.length - 1 ? '1px solid var(--border)' : 'none',
            background: i === step ? 'var(--accent-dim)' : 'var(--surface)',
            color: i === step ? 'var(--accent)' : i < step ? 'var(--green)' : 'var(--muted)',
            fontSize: 11.5, fontWeight: 600,
            display: 'flex', alignItems: 'center', gap: 8,
          }}>
            <span className="mono xs">{i < step ? '✓' : i + 1}</span>
            {s}
          </div>
        ))}
      </div>

      {step === 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div className="section-title" style={{ marginBottom: 6 }}>Name (optional)</div>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Ti-6Al-4V batch 12" style={{ width: '100%' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div>
              <div className="section-title" style={{ marginBottom: 6 }}>Total mass (g)</div>
              <input type="number" className="mono" value={mass} onChange={e => setMass(e.target.value)} style={{ width: '100%' }} />
            </div>
            <div>
              <div className="section-title" style={{ marginBottom: 6 }}>Route</div>
              <select value={routeId || ''} onChange={e => setRouteId(e.target.value)} style={{ width: '100%' }}>
                {state.routes.map(r => <option key={r.id} value={r.id}>{r.name} ({r.includedCastIds.length} casts)</option>)}
              </select>
            </div>
          </div>
          <div className="muted small">Recoveries from this route will be used to calculate charge weights.</div>
        </div>
      )}

      {step === 1 && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <div className="section-title">Target composition</div>
            <div className="muted xs">Σ {targetTotal.toFixed(2)}% · {Object.keys(target).filter(k => target[k] !== '' && target[k] != null).length} elements</div>
            <div style={{ flex: 1 }} />
            <label className="row gap-6" style={{ fontSize: 11.5, color: 'var(--muted)' }}>
              Balance:
              <select value={balanceEl} onChange={e => setBalanceEl(e.target.value)} style={{ minWidth: 80 }}>
                <option value="">— none —</option>
                {elements.map(el => <option key={el} value={el}>{el}</option>)}
              </select>
            </label>
          </div>
          <div className="muted xs" style={{ marginBottom: 10 }}>
            Leave a target blank to treat that element as residual (just calculate what comes in). Pick a balance element to fill the remainder.
          </div>
          <table className="data" style={{ marginBottom: 12 }}>
            <thead><tr>
              <th>Element</th>
              <th style={{ textAlign: 'right' }}>Target %</th>
              <th style={{ textAlign: 'right' }}>Recovery</th>
              <th style={{ textAlign: 'right' }}>Confidence</th>
              <th style={{ textAlign: 'right' }}>Required input %</th>
            </tr></thead>
            <tbody>
              {elements.map(el => {
                const v = target[el] ?? '';
                const r = recoveries[el]?.slope;
                const m = fitMeta[el];
                const lvl = window.workflowPredict.confidenceLevel({ n: m?.n, r2: m?.r2, slope: r });
                const confColor = window.workflowPredict.confidenceColor(lvl);
                const confLabel = window.workflowPredict.confidenceLabel(lvl);
                const isBalance = el === balanceEl;
                const req = (parseFloat(v) > 0 && r > 0) ? (parseFloat(v) / r).toFixed(3) : '—';
                return (
                  <tr key={el}>
                    <td style={{ fontWeight: 600 }}>
                      {el}
                      {isBalance && <span className="pill" style={{ marginLeft: 8, fontSize: 9, padding: '1px 6px' }}>balance</span>}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <input className="mono right" type="number" step="0.001" style={{ width: 110 }}
                        disabled={isBalance}
                        placeholder={isBalance ? 'balance' : 'residual'}
                        value={isBalance ? '' : v} onChange={e => setTarget({ ...target, [el]: e.target.value })} />
                    </td>
                    <td className="num muted">{r ? r.toFixed(3) : '—'}</td>
                    <td className="num" style={{ color: confColor }} title={`n=${m?.n ?? 0}${m?.r2!=null?` · r²=${m.r2.toFixed(2)}`:''}`}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, justifyContent: 'flex-end' }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: confColor }} />
                        {confLabel}
                      </span>
                    </td>
                    <td className="num">{isBalance ? '—' : req}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {step === 2 && (
        <div>
          <div className="section-title" style={{ marginBottom: 10 }}>Available feedstocks</div>
          {state.feedstocks.length === 0 ? (
            <div className="muted small">No feedstocks defined. Add one in the Feedstocks tab first.</div>
          ) : (() => {
            // Sort by usage frequency across all casts (most used first)
            const usage = {};
            for (const c of state.casts) {
              for (const fid of Object.keys(c.chargeActual || {})) usage[fid] = (usage[fid] || 0) + 1;
              for (const fid of Object.keys(c.chargeCalculated || {})) usage[fid] = (usage[fid] || 0) + 0.5;
            }
            const sorted = [...state.feedstocks].sort((a, b) => (usage[b.id] || 0) - (usage[a.id] || 0));
            return (
            <table className="data">
              <thead><tr>
                <th style={{ width: 30 }}></th>
                <th>Feedstock</th>
                <th style={{ width: 60, textAlign: 'right' }}>Used</th>
                <th>Composition</th>
              </tr></thead>
              <tbody>
                {sorted.map(f => {
                  const on = fsIds.includes(f.id);
                  const u = Math.round(usage[f.id] || 0);
                  return (
                    <tr key={f.id} onClick={() => setFsIds(on ? fsIds.filter(x => x !== f.id) : [...fsIds, f.id])} style={{ cursor: 'pointer' }}>
                      <td><input type="checkbox" checked={on} readOnly /></td>
                      <td style={{ fontWeight: 600 }}>{f.name}</td>
                      <td className="num muted">{u || '—'}</td>
                      <td className="mono small muted">{Object.entries(f.composition).map(([k,v]) => `${k} ${(+v).toFixed(2)}`).join(' · ')}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            );
          })()}
        </div>
      )}

      {step === 3 && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <div className="section-title">Calculate charge</div>
            <div style={{ flex: 1 }} />
            <button className="primary" onClick={runCalc}>Run optimizer</button>
          </div>
          {calcError && <div className="card" style={{ borderColor: 'var(--red)', padding: '12px 14px', color: 'var(--red)', fontSize: 12, marginBottom: 12 }}>{calcError}</div>}
          {calcResult && (
            <>
              <table className="data" style={{ marginBottom: 12 }}>
                <thead><tr>
                  <th>Feedstock</th>
                  <th style={{ textAlign: 'right' }}>Mass (g)</th>
                  <th style={{ textAlign: 'right' }}>%</th>
                </tr></thead>
                <tbody>
                  {fsIds.map((id, i) => {
                    const fs = state.feedstocks.find(f => f.id === id);
                    const w = calcResult.weights[i] || 0;
                    const totalMass = parseFloat(mass) || 1;
                    return (
                      <tr key={id}>
                        <td>{fs?.name}</td>
                        <td className="num">{w.toFixed(4)}</td>
                        <td className="num muted">{(w/totalMass*100).toFixed(1)}</td>
                      </tr>
                    );
                  })}
                  <tr style={{ background: 'var(--surface)' }}>
                    <td style={{ fontWeight: 600 }}>Total</td>
                    <td className="num" style={{ fontWeight: 600 }}>{calcResult.weights.reduce((a,b) => a+b, 0).toFixed(4)}</td>
                    <td className="num muted">100.0</td>
                  </tr>
                </tbody>
              </table>

              {/* Target vs predicted */}
              {(() => {
                const predicted = calcResult.raw?.predictedComp || {};
                const rows = elements
                  .map(el => {
                    const t = parseFloat(target[el]);
                    const hasT = !isNaN(t) && el !== balanceEl;
                    const p = predicted[el] || 0;
                    const isBal = el === balanceEl;
                    const show = hasT || isBal || p > 0.01;
                    if (!show) return null;
                    const d = hasT ? p - t : null;
                    return { el, t: hasT ? t : null, p, d, isBal };
                  })
                  .filter(Boolean);
                return (
                  <table className="data">
                    <thead><tr>
                      <th>Element</th>
                      <th style={{ textAlign: 'right' }}>Target %</th>
                      <th style={{ textAlign: 'right' }}>Predicted %</th>
                      <th style={{ textAlign: 'right' }}>Δ</th>
                    </tr></thead>
                    <tbody>
                      {rows.map(r => (
                        <tr key={r.el}>
                          <td style={{ fontWeight: 600 }}>
                            {r.el}
                            {r.isBal && <span className="pill" style={{ marginLeft: 8, fontSize: 9, padding: '1px 6px' }}>balance</span>}
                          </td>
                          <td className="num muted">{r.t != null ? r.t.toFixed(3) : (r.isBal ? 'balance' : 'residual')}</td>
                          <td className="num">{r.p.toFixed(3)}</td>
                          <td className="num" style={{ color: r.d == null ? 'var(--dim)' : Math.abs(r.d) < 0.05 ? 'var(--green)' : Math.abs(r.d) < 0.2 ? 'var(--yellow)' : 'var(--red)' }}>
                            {r.d == null ? '—' : (r.d > 0 ? '+' : '') + r.d.toFixed(3)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                );
              })()}

              <div className="card" style={{ padding: '10px 14px', display: 'flex', gap: 16, marginTop: 12 }}>
                {[
                  { k: 'Iterations', v: calcResult.iterations },
                  { k: 'Final loss', v: calcResult.finalLoss?.toFixed(5) },
                  { k: 'Converged', v: calcResult.converged ? 'yes' : 'no' },
                ].map(s => (
                  <div key={s.k}>
                    <div className="xs muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>{s.k}</div>
                    <div className="mono" style={{ fontSize: 12 }}>{s.v}</div>
                  </div>
                ))}
              </div>
            </>
          )}
          {!calcResult && !calcError && <div className="muted small">Click "Run optimizer" to calculate feedstock weights for the target composition.</div>}
        </div>
      )}
    </Modal>
  );
}

window.NewCastModal = NewCastModal;
