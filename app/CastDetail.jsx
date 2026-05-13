// CastDetail.jsx — lifecycle screen for one cast
const { useState: useS_CD, useMemo: useM_CD } = React;

function CastDetail({ state, castId, onNav, onUpdate, onCancel, toast }) {
  const appState = state;
  const cast = state.casts.find(c => c.id === castId);
  if (!cast) return (
    <div className="empty">
      <div className="empty-title">Cast not found</div>
      <button onClick={() => onNav({ tab: 'casts' })}>Back to casts</button>
    </div>
  );

  const elements = useM_CD(() => window.workflowStore.allElements(state), [state]);
  const orderIdx = window.stageOrder(cast.status);
  const route = state.routes.find(r => r.id === cast.routeId);
  const fsById = useM_CD(() => Object.fromEntries(state.feedstocks.map(f => [f.id, f])), [state.feedstocks]);

  const advance = (toStatus) => {
    onUpdate(cast.id, { status: toStatus, updated: new Date().toISOString() });
    toast(`Advanced to ${window.STATUS_LABELS[toStatus]}`);
  };

  const StageHeader = ({ idx, label, state: st, summary, editing, onEdit, onCancelEdit }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 18px', borderBottom: '1px solid var(--border)' }}>
      <div style={{
        width: 22, height: 22, borderRadius: '50%',
        border: '1.5px solid ' + (st === 'done' ? 'var(--green)' : st === 'current' ? 'var(--accent)' : 'var(--border2)'),
        background: st === 'done' ? 'var(--green)' : 'transparent',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 10, fontWeight: 700,
        color: st === 'done' ? '#0f172a' : st === 'current' ? 'var(--accent)' : 'var(--dim)',
        fontFamily: 'var(--mono)',
        flexShrink: 0,
      }}>{st === 'done' ? '✓' : idx}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: st === 'locked' ? 'var(--dim)' : 'var(--text)' }}>{label}</div>
      <div style={{ flex: 1 }} />
      {summary && <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{summary}</div>}
      {st === 'current' && <span className="pill" style={{ background: 'var(--accent-dim)', color: 'var(--accent)', borderColor: 'rgba(45,212,191,0.3)' }}>Next</span>}
      {st === 'done' && onEdit && !editing && <button className="ghost xs" onClick={onEdit} style={{ padding: '3px 9px' }}>Edit</button>}
      {st === 'done' && editing && onCancelEdit && <button className="ghost xs" onClick={onCancelEdit} style={{ padding: '3px 9px' }}>Cancel</button>}
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <button className="ghost" onClick={() => onNav({ tab: 'casts' })} style={{ padding: '4px 8px' }}>← Casts</button>
          <div style={{ width: 1, height: 12, background: 'var(--border)' }} />
          <div className="mono" style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em' }}>{cast.id}</div>
          <StatusPill status={cast.status} />
          {cast.name && <div className="muted small">· {cast.name}</div>}
          <div style={{ flex: 1 }} />
          {cast.status === 'planned' && <button className="ghost danger" onClick={() => onCancel(cast.id)}>Cancel cast</button>}
        </div>
        <div style={{ display: 'flex', gap: 24, fontSize: 11.5, color: 'var(--muted)', flexWrap: 'wrap' }}>
          <div>Mass · <span className="mono" style={{ color: 'var(--text)' }}>{cast.mass} g</span></div>
          <div>Route · <span style={{ color: 'var(--text)' }}>{route?.name || '—'}</span></div>
          <div>Created · <span className="mono" style={{ color: 'var(--text)' }}>{(cast.created || '').slice(0,10)}</span></div>
        </div>
      </div>

      {/* Stage strip */}
      <div style={{ padding: '14px 24px', borderBottom: '1px solid var(--border)' }}>
        <div className="stages">
          {window.STAGES.map((s, i) => {
            const st = cast.status === 'cancelled' ? 'locked'
              : i < orderIdx ? 'done'
              : i === orderIdx ? 'current'
              : 'locked';
            return (
              <div key={s.key} className={`stage ${st === 'done' ? 'done' : ''} ${st === 'current' ? 'current' : ''} ${st === 'locked' ? 'locked' : ''}`}>
                <div className="stage-num">{String(i+1).padStart(2,'0')}</div>
                <div className="stage-label">{s.label}</div>
                <div className="stage-meta">
                  {st === 'done' && '✓ complete'}
                  {st === 'current' && (cast.status === 'cancelled' ? 'cancelled' : 'in progress')}
                  {st === 'locked' && '—'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>
        <div className="col gap-12" style={{ maxWidth: 980 }}>

          {/* 1 TARGET */}
          <TargetSection cast={cast} elements={elements} state="done" />

          {/* 2 CHARGE */}
          <ChargeSection cast={cast} fsById={fsById} state={cast.status === 'planned' ? 'current' : 'done'} onUpdate={onUpdate} toast={toast} />

          {/* 3 CAST */}
          <CastSection cast={cast} state={
            ['planned'].includes(cast.status) ? 'locked' :
            cast.status === 'charged' ? 'current' :
            'done'
          } onAdvance={() => advance('cast')} onUpdate={onUpdate} />

          {/* 4 PROCESSED */}
          <ProcessedSection cast={cast} state={
            ['planned','charged'].includes(cast.status) ? 'locked' :
            cast.status === 'cast' ? 'current' :
            'done'
          } onAdvance={() => advance('processed')} onUpdate={onUpdate} />

          {/* 5 MEASURED */}
          <MeasuredSection cast={cast} elements={elements} state={
            ['planned','charged','cast'].includes(cast.status) ? 'locked' :
            cast.status === 'processed' ? 'current' :
            'done'
          } onAdvance={() => advance('measured')} onUpdate={onUpdate} toast={toast} />

        </div>
      </div>
    </div>
  );

  function TargetSection({ cast, elements, state }) {
    const els = Object.keys(cast.target);
    // Live recoveries from current route (for confidence) — falls back to snapshot
    const liveMeta = React.useMemo(() => {
      if (!route) return {};
      return window.workflowPredict.computeRouteFitMeta(appState, route);
    }, [appState, route?.id]);
    // Predicted from calculated charge (using snapshot recoveries — what we expected when planned)
    const predicted = React.useMemo(() => {
      const w = cast.chargeCalculated || {};
      if (!Object.keys(w).length) return null;
      const recov = cast.recoverySnapshot || {};
      return window.workflowPredict.predictFromCharge(w, fsById, recov);
    }, [cast]);
    return (
      <div className="card">
        <StageHeader idx="1" label="Target composition" state={state} summary={`${els.length} elements · ${cast.mass} g`} />
        <div style={{ padding: '4px 0' }}>
          <table className="data">
            <thead><tr>
              <th>Element</th>
              <th style={{ textAlign: 'right' }}>Target %</th>
              <th style={{ textAlign: 'right' }}>Recovery</th>
              <th style={{ textAlign: 'right' }}>Confidence</th>
              <th style={{ textAlign: 'right' }}>Required input %</th>
              <th style={{ textAlign: 'right' }}>Predicted %</th>
            </tr></thead>
            <tbody>
              {els.map(el => {
                const r = cast.recoverySnapshot?.[el];
                const slope = r?.slope;
                const m = liveMeta[el];
                const lvl = window.workflowPredict.confidenceLevel({
                  n: m?.n, r2: m?.r2, slope: slope ?? m?.slope,
                });
                const conf = window.workflowPredict.confidenceLabel(lvl);
                const confColor = window.workflowPredict.confidenceColor(lvl);
                const predEl = predicted?.comp?.[el];
                const tgt = +cast.target[el];
                const dPred = predEl != null ? predEl - tgt : null;
                return (
                  <tr key={el}>
                    <td style={{ fontWeight: 600 }}>{el}</td>
                    <td className="num">{tgt.toFixed(3)}</td>
                    <td className="num muted">{slope ? slope.toFixed(3) : '—'}</td>
                    <td className="num" style={{ color: confColor }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', background: confColor }} />
                        {conf}{m && m.n != null ? <span className="mono xs muted" style={{ marginLeft: 4 }}>n={m.n}{m.r2!=null?` r²${m.r2.toFixed(2)}`:''}</span> : null}
                      </span>
                    </td>
                    <td className="num">{slope ? (tgt / slope).toFixed(3) : '—'}</td>
                    <td className="num" title={dPred != null ? `Δ ${(dPred>0?'+':'')+dPred.toFixed(3)}` : ''}
                        style={{ color: dPred == null ? 'var(--dim)' : Math.abs(dPred)<0.05?'var(--green)':Math.abs(dPred)<0.2?'var(--yellow)':'var(--red)' }}>
                      {predEl != null ? predEl.toFixed(3) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  function ChargeSection({ cast, fsById, state, onUpdate, toast }) {
    const calc = cast.chargeCalculated || {};
    const [editing, setEditing] = React.useState(state === 'current');
    const [actual, setActual] = React.useState(() => ({ ...cast.chargeActual }));
    React.useEffect(() => { setActual({ ...cast.chargeActual }); setEditing(state === 'current'); }, [cast.id, state]);
    const fsIds = Array.from(new Set([...Object.keys(calc), ...Object.keys(actual), ...Object.keys(cast.chargeActual || {})]));

    const totalActual = Object.values(actual).reduce((a,b) => a + (parseFloat(b) || 0), 0);
    const totalCalc = Object.values(calc).reduce((a,b) => a + (parseFloat(b) || 0), 0);

    const isCurrent_ = state === 'current';
    const isEditing_ = isCurrent_ || editing;
    // Live prediction from actuals being entered (snapshot recoveries)
    const livePred = React.useMemo(() => {
      const w = isEditing_
        ? Object.fromEntries(Object.entries(actual).map(([k,v]) => [k, parseFloat(v) || 0]))
        : (cast.chargeActual || {});
      if (!Object.values(w).some(v => v > 0)) return null;
      return window.workflowPredict.predictFromCharge(w, fsById, cast.recoverySnapshot || {});
    }, [actual, cast.chargeActual, cast.recoverySnapshot, fsById, isEditing_]);
    const calcPred = React.useMemo(() => {
      if (!Object.values(calc).some(v => v > 0)) return null;
      return window.workflowPredict.predictFromCharge(calc, fsById, cast.recoverySnapshot || {});
    }, [calc, cast.recoverySnapshot, fsById]);

    const save = (advance) => {
      const clean = {};
      for (const [k, v] of Object.entries(actual)) {
        const n = parseFloat(v);
        if (!isNaN(n) && n > 0) clean[k] = n;
      }
      const patch = { chargeActual: clean, updated: new Date().toISOString() };
      if (advance) patch.status = 'charged';
      onUpdate(cast.id, patch);
      toast(advance ? 'Charge recorded — advanced to Charged' : 'Charge updated');
      if (state === 'done') setEditing(false);
    };

    if (state === 'locked') {
      return <div className="card" style={{ opacity: 0.4 }}><StageHeader idx="2" label="Charge — calculated vs actual" state="locked" /></div>;
    }

    const isCurrent = isCurrent_;
    const isEditing = isEditing_;

    return (
      <div className="card" style={isCurrent ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 1px var(--accent-dim)' } : {}}>
        <StageHeader idx="2" label={isCurrent ? "Charge — record actual feedstock weights" : "Charge — calculated vs actual"}
          state={state} summary={isCurrent ? `${fsIds.length} feedstocks` : `Σ ${totalActual.toFixed(4)} g`}
          editing={editing} onEdit={state === 'done' ? () => setEditing(true) : null}
          onCancelEdit={() => { setActual({ ...cast.chargeActual }); setEditing(false); }} />
        <div style={{ padding: '4px 0' }}>
          <table className="data">
            <thead><tr>
              <th>Feedstock</th>
              <th style={{ textAlign: 'right' }}>Calculated (g)</th>
              <th style={{ textAlign: 'right' }}>Actual (g)</th>
              <th style={{ textAlign: 'right' }}>Δ</th>
            </tr></thead>
            <tbody>
              {fsIds.map(id => {
                const fs = fsById[id];
                const c = calc[id] || 0;
                const a = isEditing ? (parseFloat(actual[id]) || 0) : (cast.chargeActual?.[id] || 0);
                const d = a - c;
                return (
                  <tr key={id}>
                    <td>{fs?.name || id}</td>
                    <td className="num muted">{c ? c.toFixed(4) : '—'}</td>
                    {isEditing ? (
                      <td style={{ textAlign: 'right' }}>
                        <input className="mono right" type="number" step="0.0001" style={{ width: 100 }}
                          value={actual[id] ?? ''} onChange={e => setActual({ ...actual, [id]: e.target.value })} />
                      </td>
                    ) : (
                      <td className="num">{a.toFixed(4)}</td>
                    )}
                    <td className="num" style={{ color: !c ? 'var(--dim)' : Math.abs(d) < 0.05 ? 'var(--muted)' : 'var(--yellow)' }}>
                      {!c ? '—' : (d > 0 ? '+' : '') + d.toFixed(4)}
                    </td>
                  </tr>
                );
              })}
              {isEditing && (
                <tr style={{ background: 'var(--surface)' }}>
                  <td style={{ fontWeight: 600 }}>Total</td>
                  <td className="num muted">{totalCalc.toFixed(4)}</td>
                  <td className="num" style={{ fontWeight: 600 }}>{totalActual.toFixed(4)}</td>
                  <td className="num">{(totalActual - totalCalc).toFixed(4)}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Live predicted composition (from current weights) vs target */}
        {(livePred || calcPred) && (
          <PredictionPanel cast={cast} calcPred={calcPred} livePred={livePred} isEditing={isEditing} />
        )}

        {isEditing && (
          <div style={{ padding: '12px 18px', display: 'flex', gap: 8 }}>
            {isCurrent
              ? <button className="primary" onClick={() => save(true)} disabled={totalActual <= 0}>Mark as charged</button>
              : <button className="primary" onClick={() => save(false)} disabled={totalActual <= 0}>Save changes</button>}
          </div>
        )}
      </div>
    );
  }

  function CastSection({ cast, state, onAdvance, onUpdate }) {
    const [editing, setEditing] = React.useState(state === 'current');
    const [notes, setNotes] = React.useState(cast.notes || '');
    React.useEffect(() => { setNotes(cast.notes || ''); setEditing(state === 'current'); }, [cast.id, state]);
    if (state === 'locked') {
      return <div className="card" style={{ opacity: 0.4 }}><StageHeader idx="3" label="Cast" state="locked" /></div>;
    }
    const isCurrent = state === 'current';
    const isEditing = isCurrent || editing;
    return (
      <div className="card" style={isCurrent ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 1px var(--accent-dim)' } : {}}>
        <StageHeader idx="3" label="Cast" state={state} summary={isCurrent ? "Mark when physically produced" : (cast.notes ? 'with notes' : 'complete')}
          editing={editing} onEdit={state === 'done' ? () => setEditing(true) : null}
          onCancelEdit={() => { setNotes(cast.notes || ''); setEditing(false); }} />
        {isEditing ? (
          <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <textarea placeholder="Process notes (melt time, atmosphere, anomalies…)" rows="3"
              style={{ resize: 'vertical' }} value={notes} onChange={e => setNotes(e.target.value)} />
            <div style={{ display: 'flex', gap: 8 }}>
              {isCurrent
                ? <button className="primary" onClick={() => { onUpdate(cast.id, { notes, status: 'cast', updated: new Date().toISOString() }); }}>Mark as cast</button>
                : <button className="primary" onClick={() => { onUpdate(cast.id, { notes, updated: new Date().toISOString() }); setEditing(false); }}>Save changes</button>}
            </div>
          </div>
        ) : (
          cast.notes && <div style={{ padding: '12px 18px', fontSize: 12, color: 'var(--muted)', whiteSpace: 'pre-wrap' }}>{cast.notes}</div>
        )}
      </div>
    );
  }

  function ProcessedSection({ cast, state, onAdvance, onUpdate }) {
    const buildInitial = () => (cast.processing && Array.isArray(cast.processing.steps))
      ? { steps: cast.processing.steps.map(s => ({ ...s })), notes: cast.processing.notes || '' }
      : { steps: [], notes: cast.processing?.notes || '' };
    const [editing, setEditing] = React.useState(state === 'current');
    const [proc, setProc] = React.useState(buildInitial);
    React.useEffect(() => { setProc(buildInitial()); setEditing(state === 'current'); }, [cast.id, state]);
    const addStep = () => setProc({ ...proc, steps: [...proc.steps, { method: '', params: '' }] });
    const updateStep = (i, patch) => setProc({ ...proc, steps: proc.steps.map((s, j) => j === i ? { ...s, ...patch } : s) });
    const removeStep = (i) => setProc({ ...proc, steps: proc.steps.filter((_, j) => j !== i) });

    if (state === 'locked') {
      return <div className="card" style={{ opacity: 0.4 }}><StageHeader idx="4" label="Processing" state="locked" summary="HIP, heat-treat, machining…" /></div>;
    }

    const isCurrent = state === 'current';
    const isEditing = isCurrent || editing;
    const steps = (cast.processing?.steps && Array.isArray(cast.processing.steps)) ? cast.processing.steps : [];
    const summary = isCurrent ? null : (steps.length ? `${steps.length} step${steps.length > 1 ? 's' : ''}` : (cast.processing?.notes === 'none' ? 'none' : 'recorded'));

    return (
      <div className="card" style={isCurrent ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 1px var(--accent-dim)' } : {}}>
        <StageHeader idx="4" label={isCurrent ? "Processing parameters" : "Processing"} state={state} summary={summary}
          editing={editing} onEdit={state === 'done' ? () => setEditing(true) : null}
          onCancelEdit={() => { setProc(buildInitial()); setEditing(false); }} />
        {isEditing ? (
          <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {proc.steps.length === 0 && <div className="muted small">No processing steps. Add steps for HIP, anneal, machining, etc., or skip if none applied.</div>}
            {proc.steps.map((s, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '24px 200px 1fr auto', gap: 8, alignItems: 'center' }}>
                <div className="mono xs muted" style={{ textAlign: 'right' }}>{i + 1}.</div>
                <input placeholder="Method (HIP, anneal, machined…)" value={s.method} onChange={e => updateStep(i, { method: e.target.value })} />
                <input placeholder="Parameters (e.g. 1050°C / 100MPa / 4h)" value={s.params} onChange={e => updateStep(i, { params: e.target.value })} />
                <button className="ghost xs" onClick={() => removeStep(i)}>Remove</button>
              </div>
            ))}
            <div><button className="ghost" onClick={addStep}>+ Add step</button></div>
            <textarea placeholder="Notes" rows="2" style={{ resize: 'vertical' }}
              value={proc.notes || ''} onChange={e => setProc({ ...proc, notes: e.target.value })} />
            <div style={{ display: 'flex', gap: 8 }}>
              {isCurrent ? (<>
                <button className="primary" onClick={() => onUpdate(cast.id, { processing: proc, status: 'processed', updated: new Date().toISOString() })}>Mark as processed</button>
                <button onClick={() => onUpdate(cast.id, { processing: proc })}>Save</button>
                <button className="ghost" onClick={() => onUpdate(cast.id, { processing: { steps: [], notes: 'none' }, status: 'processed', updated: new Date().toISOString() })}>Skip (none)</button>
              </>) : (
                <button className="primary" onClick={() => { onUpdate(cast.id, { processing: proc, updated: new Date().toISOString() }); setEditing(false); }}>Save changes</button>
              )}
            </div>
          </div>
        ) : (
          (steps.length > 0 || cast.processing?.notes) && (
            <div style={{ padding: '12px 18px', fontSize: 12, color: 'var(--muted)', display: 'flex', flexDirection: 'column', gap: 4 }}>
              {steps.map((s, i) => (
                <div key={i}>
                  <span className="mono xs" style={{ color: 'var(--dim)' }}>{i + 1}. </span>
                  <span style={{ color: 'var(--text)', fontWeight: 500 }}>{s.method || '—'}</span>
                  {s.params && <span> · {s.params}</span>}
                </div>
              ))}
              {cast.processing?.notes && cast.processing.notes !== 'none' && <div style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{cast.processing.notes}</div>}
            </div>
          )
        )}
      </div>
    );
  }

  function MeasuredSection({ cast, elements, state, onUpdate, toast }) {
    const [editing, setEditing] = React.useState(state === 'current');
    const [meas, setMeas] = React.useState(() => ({ ...(cast.measured?.composition || {}) }));
    React.useEffect(() => { setMeas({ ...(cast.measured?.composition || {}) }); setEditing(state === 'current'); }, [cast.id, state]);
    const targetEls = Object.keys(cast.target);
    const allEls = Array.from(new Set([...targetEls, ...elements, ...Object.keys(meas)]));

    const handleCSVPaste = (text) => {
      // Try to detect: "El,value\nEl,value" or "El value" pairs
      const parsed = {};
      const lines = text.split(/\r?\n/);
      for (const line of lines) {
        const parts = line.split(/[,\t\s]+/).filter(Boolean);
        if (parts.length >= 2) {
          const el = parts[0].trim();
          const v = parseFloat(parts[1]);
          if (!isNaN(v) && /^[A-Z][a-z]?$/.test(el)) parsed[el] = v;
        }
      }
      if (Object.keys(parsed).length) {
        setMeas({ ...meas, ...parsed });
        toast(`Parsed ${Object.keys(parsed).length} values`);
      } else {
        toast('No values parsed', 'error');
      }
    };

    const importCSV = () => {
      const i = document.createElement('input'); i.type = 'file'; i.accept = '.csv,.tsv,.txt,.xlsx';
      i.onchange = async e => {
        const f = e.target.files[0]; if (!f) return;
        if (f.name.endsWith('.xlsx')) { toast('XLSX not supported yet — preprocess to CSV', 'error'); return; }
        const text = await f.text();
        handleCSVPaste(text);
      };
      i.click();
    };

    const submit = (advance) => {
      const clean = {};
      for (const [k, v] of Object.entries(meas)) {
        const n = parseFloat(v);
        if (!isNaN(n) && n > 0) clean[k] = n;
      }
      const patch = {
        measured: { composition: clean, recordedAt: cast.measured?.recordedAt || new Date().toISOString() },
        updated: new Date().toISOString(),
      };
      if (advance) patch.status = 'measured';
      onUpdate(cast.id, patch);
      toast(advance ? 'Measurement recorded — cast complete' : 'Measurement updated');
      if (state === 'done') setEditing(false);
    };

    if (state === 'locked') {
      return <div className="card" style={{ opacity: 0.4 }}><StageHeader idx="5" label="Measured composition" state="locked" summary="Enter analyzer results" /></div>;
    }

    const isCurrent = state === 'current';
    const isEditing = isCurrent || editing;
    const m = cast.measured?.composition || {};
    const summary = isCurrent ? "Enter or import analyzer results" : `${Object.keys(m).length} elements`;

    return (
      <div className="card" style={isCurrent ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 1px var(--accent-dim)' } : {}}>
        <StageHeader idx="5" label="Measured composition" state={state} summary={summary}
          editing={editing} onEdit={state === 'done' ? () => setEditing(true) : null}
          onCancelEdit={() => { setMeas({ ...(cast.measured?.composition || {}) }); setEditing(false); }} />
        {isEditing && (
          <div style={{ padding: '12px 18px', display: 'flex', alignItems: 'center', gap: 8 }}>
            <button onClick={importCSV}>Import CSV…</button>
            <span className="small muted">or type values directly</span>
          </div>
        )}
        <table className="data">
          <thead><tr>
            <th>Element</th>
            <th style={{ textAlign: 'right' }}>Target %</th>
            <th style={{ textAlign: 'right' }}>Measured %</th>
            <th style={{ textAlign: 'right' }}>Δ</th>
          </tr></thead>
          <tbody>
            {(isEditing ? allEls : Array.from(new Set([...targetEls, ...Object.keys(m)]))).map(el => {
              const t = cast.target[el];
              const v = isEditing ? parseFloat(meas[el]) : m[el];
              const hasV = !isNaN(v) && v != null;
              const d = hasV && t != null ? v - t : null;
              return (
                <tr key={el}>
                  <td style={{ fontWeight: 600 }}>{el}</td>
                  <td className="num muted">{t != null ? (+t).toFixed(3) : '—'}</td>
                  {isEditing ? (
                    <td style={{ textAlign: 'right' }}>
                      <input className="mono right" type="number" step="0.001" style={{ width: 90 }}
                        value={meas[el] ?? ''} onChange={e => setMeas({ ...meas, [el]: e.target.value })} />
                    </td>
                  ) : (
                    <td className="num">{hasV ? (+v).toFixed(3) : '—'}</td>
                  )}
                  <td className="num" style={{ color: d == null ? 'var(--dim)' : Math.abs(d) < 0.05 ? 'var(--green)' : Math.abs(d) < 0.2 ? 'var(--yellow)' : 'var(--red)' }}>
                    {d == null ? '—' : (d > 0 ? '+' : '') + d.toFixed(3)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {isEditing && (
          <div style={{ padding: '12px 18px' }}>
            {isCurrent
              ? <button className="primary" onClick={() => submit(true)} disabled={!Object.values(meas).some(v => parseFloat(v) > 0)}>Mark as measured</button>
              : <button className="primary" onClick={() => submit(false)} disabled={!Object.values(meas).some(v => parseFloat(v) > 0)}>Save changes</button>}
          </div>
        )}
      </div>
    );
  }
}

window.CastDetail = CastDetail;

/* ── PredictionPanel ──
   Shows: live predicted composition (from current charge actuals) vs target.
   Headline number = max |Δ| across target elements.
   Per-element bars with target marker + planned vs current arrow.
   Used inside ChargeSection. */
function PredictionPanel({ cast, calcPred, livePred, isEditing }) {
  const target = cast.target || {};
  const targetEls = Object.keys(target);
  if (!targetEls.length) return null;

  const pred = livePred || calcPred;
  if (!pred) return null;

  const rows = targetEls.map(el => {
    const t = +target[el];
    const cur = pred.comp[el] ?? 0;
    const planned = calcPred?.comp?.[el];
    const dCur = cur - t;
    const dPlanned = planned != null ? planned - t : null;
    const drift = livePred && planned != null ? cur - planned : 0;
    return { el, t, cur, planned, dCur, dPlanned, drift };
  });
  const maxAbs = rows.reduce((m, r) => Math.max(m, Math.abs(r.dCur)), 0);
  const headlineColor = maxAbs < 0.05 ? 'var(--green)' : maxAbs < 0.2 ? 'var(--yellow)' : 'var(--red)';

  const driftMax = rows.reduce((m, r) => Math.max(m, Math.abs(r.drift)), 0);
  const driftColor = driftMax < 0.02 ? 'var(--muted)' : driftMax < 0.1 ? 'var(--yellow)' : 'var(--red)';

  return (
    <div style={{ borderTop: '1px solid var(--border)', padding: '14px 18px', background: 'var(--surface)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12, flexWrap: 'wrap' }}>
        <div className="section-title" style={{ margin: 0 }}>
          {isEditing ? 'Predicted composition · live' : 'Predicted composition'}
        </div>
        <span className="muted xs">from {isEditing ? 'actual weights you\'re entering' : 'recorded weights'} × snapshot recovery</span>
        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
            <div className="xs muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>Max Δ vs target</div>
            <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: headlineColor }}>
              {maxAbs > 0 ? '±' : ''}{maxAbs.toFixed(3)}
            </div>
          </div>
          {livePred && calcPred && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
              <div className="xs muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>Drift from plan</div>
              <div className="mono" style={{ fontSize: 14, fontWeight: 700, color: driftColor }}>
                {driftMax > 0 ? '±' : ''}{driftMax.toFixed(3)}
              </div>
            </div>
          )}
        </div>
      </div>

      <table className="data" style={{ marginBottom: 0 }}>
        <thead><tr>
          <th>Element</th>
          <th style={{ textAlign: 'right' }}>Target %</th>
          {calcPred && <th style={{ textAlign: 'right' }}>Planned %</th>}
          <th style={{ textAlign: 'right' }}>{livePred ? 'Predicted now %' : 'Predicted %'}</th>
          <th style={{ textAlign: 'right' }}>Δ vs target</th>
          <th style={{ minWidth: 220, paddingLeft: 18 }}>Visualization</th>
        </tr></thead>
        <tbody>
          {rows.map(r => {
            const c = Math.abs(r.dCur) < 0.05 ? 'var(--green)' : Math.abs(r.dCur) < 0.2 ? 'var(--yellow)' : 'var(--red)';
            // Bar viewport: ±0.5% absolute around target. Anything beyond clamps to edge.
            const vp = Math.max(0.5, Math.abs(r.dCur) * 1.2, r.dPlanned != null ? Math.abs(r.dPlanned) * 1.2 : 0);
            const pct = (d) => 50 + (d / vp) * 50;
            return (
              <tr key={r.el}>
                <td style={{ fontWeight: 600 }}>{r.el}</td>
                <td className="num muted">{r.t.toFixed(3)}</td>
                {calcPred && <td className="num muted">{r.planned != null ? r.planned.toFixed(3) : '—'}</td>}
                <td className="num" style={{ fontWeight: 600 }}>{r.cur.toFixed(3)}</td>
                <td className="num" style={{ color: c }}>{(r.dCur > 0 ? '+' : '') + r.dCur.toFixed(3)}</td>
                <td style={{ paddingLeft: 18, paddingRight: 14 }}>
                  <DeltaBar
                    plannedPct={r.dPlanned != null ? pct(r.dPlanned) : null}
                    currentPct={pct(r.dCur)}
                    color={c}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* Tiny delta bar:  ←−────────|────────→  with markers for planned and current */
function DeltaBar({ plannedPct, currentPct, color }) {
  const clamp = (x) => Math.max(0, Math.min(100, x));
  return (
    <div style={{ position: 'relative', height: 18, display: 'flex', alignItems: 'center' }}>
      {/* track */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 8, height: 2, background: 'var(--surface3)', borderRadius: 1 }} />
      {/* center (target) */}
      <div style={{ position: 'absolute', left: '50%', top: 2, bottom: 2, width: 1, background: 'var(--border2)' }} />
      <div style={{ position: 'absolute', left: '50%', top: 0, transform: 'translateX(-50%)', fontSize: 9, color: 'var(--dim)', fontFamily: 'var(--mono)', marginTop: -8 }}>0</div>
      {/* fill from center to current */}
      <div style={{
        position: 'absolute',
        top: 8, height: 2,
        left: `${clamp(Math.min(50, currentPct))}%`,
        right: `${100 - clamp(Math.max(50, currentPct))}%`,
        background: color, opacity: 0.6,
      }} />
      {/* planned marker (ghost) */}
      {plannedPct != null && (
        <div title="planned" style={{
          position: 'absolute', left: `${clamp(plannedPct)}%`, top: 4, width: 2, height: 10,
          background: 'var(--muted)', transform: 'translateX(-1px)', opacity: 0.7,
        }} />
      )}
      {/* current marker */}
      <div style={{
        position: 'absolute', left: `${clamp(currentPct)}%`, top: 2, width: 8, height: 14,
        background: color, transform: 'translateX(-4px)', borderRadius: 2,
        border: '1px solid var(--bg)',
      }} />
    </div>
  );
}

window.PredictionPanel = PredictionPanel;
