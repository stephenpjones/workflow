// CastDetail — the lifecycle screen, the most important screen
// One screen, sectioned by stage. Each stage shows its state inline.

function CastDetail() {
  // Mock a Charged cast (next pending = Cast)
  const cast = {
    id: 'C-2026-050',
    status: 'charged',
    target: { Ti: 90, Al: 6, V: 4, Fe: 0, O: 0.15, C: 0.08 },
    mass: 200,
    route: 'Production-A',
    created: '2026-05-05',
    notes: '',
    chargeCalc: { 'fs-01': 162.4, 'fs-02': 12.3, 'fs-03': 6.1, 'fs-04': 0.0, 'fs-05': 0.0 },
    chargeActual: { 'fs-01': 162.5, 'fs-02': 12.3, 'fs-03': 6.0, 'fs-04': 0.0, 'fs-05': 0.0 },
  };

  const orderIdx = stageOrder(cast.status);

  const StageHeader = ({ idx, label, state, summary }) => (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12,
      padding: '12px 18px',
      borderBottom: '1px solid var(--border)',
    }}>
      <div style={{
        width: 22, height: 22, borderRadius: '50%',
        border: '1.5px solid ' + (state === 'done' ? 'var(--green)' : state === 'current' ? 'var(--accent)' : 'var(--border2)'),
        background: state === 'done' ? 'var(--green)' : 'transparent',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 10, fontWeight: 700, color: state === 'done' ? '#0f172a' : state === 'current' ? 'var(--accent)' : 'var(--dim)',
        fontFamily: 'var(--mono)',
        flexShrink: 0,
      }}>{state === 'done' ? '✓' : idx}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: state === 'locked' ? 'var(--dim)' : 'var(--text)' }}>{label}</div>
      <div style={{ flex: 1 }} />
      {summary && <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{summary}</div>}
      {state === 'current' && <span className="pill" style={{ background: 'var(--accent-dim)', color: 'var(--accent)', borderColor: 'rgba(45,212,191,0.3)' }}>Next</span>}
    </div>
  );

  return (
    <div className="artboard-root">
      <TopNav active="casts" screen={
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="nav-action ghost">Cancel cast</button>
          <button className="nav-action">Mark as cast →</button>
        </div>
      } />

      {/* Header */}
      <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', cursor: 'pointer' }}>← Casts</div>
          <div style={{ width: 1, height: 12, background: 'var(--border)' }} />
          <div className="mono" style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em' }}>{cast.id}</div>
          <StatusPill status={cast.status} />
        </div>
        <div style={{ display: 'flex', gap: 24, fontSize: 11.5, color: 'var(--muted)' }}>
          <div>Target mass · <span className="mono" style={{ color: 'var(--text)' }}>{cast.mass} g</span></div>
          <div>Route · <span style={{ color: 'var(--text)' }}>{cast.route}</span></div>
          <div>Created · <span className="mono" style={{ color: 'var(--text)' }}>{cast.created}</span></div>
        </div>
      </div>

      {/* Stage strip */}
      <div style={{ padding: '14px 24px', borderBottom: '1px solid var(--border)' }}>
        <div className="stages">
          {STAGES.map((s, i) => {
            const state = i < orderIdx ? 'done' : i === orderIdx ? 'current' : i === orderIdx + 1 ? 'pending' : 'locked';
            return (
              <div key={s.key} className={`stage ${state === 'done' ? 'done' : ''} ${state === 'current' ? 'current' : ''} ${state === 'locked' ? 'locked' : ''}`}>
                <div className="stage-num">{String(i+1).padStart(2,'0')}</div>
                <div className="stage-label">{s.label}</div>
                <div className="stage-meta">
                  {state === 'done' && '✓ complete'}
                  {state === 'current' && 'in progress'}
                  {state === 'pending' && 'next'}
                  {state === 'locked' && '—'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sections */}
      <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>
        <div className="col gap-12">

          {/* 1. TARGET (done) */}
          <div className="card">
            <StageHeader idx="1" label="Target composition" state="done" summary="6 elements specified · 200 g" />
            <div style={{ padding: '14px 18px' }}>
              <table className="data" style={{ background: 'transparent' }}>
                <thead><tr>
                  <th style={{ background: 'transparent', borderBottom: '1px solid var(--border)' }}>Element</th>
                  <th style={{ background: 'transparent', borderBottom: '1px solid var(--border)', textAlign: 'right' }}>Target %</th>
                  <th style={{ background: 'transparent', borderBottom: '1px solid var(--border)', textAlign: 'right' }}>Recovery used</th>
                  <th style={{ background: 'transparent', borderBottom: '1px solid var(--border)', textAlign: 'right' }}>Required input %</th>
                </tr></thead>
                <tbody>
                  {Object.entries(cast.target).map(([el, v]) => (
                    <tr key={el}>
                      <td>{el}</td>
                      <td className="num">{v.toFixed(2)}</td>
                      <td className="num muted">{(0.92 + Math.random()*0.08).toFixed(3)}</td>
                      <td className="num">{(v / 0.96).toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 2. CHARGE (done — current state was "charged") */}
          <div className="card">
            <StageHeader idx="2" label="Charge — calculated vs actual" state="done" summary="5 feedstocks · Δ 0.10 g total" />
            <div style={{ padding: '14px 18px' }}>
              <table className="data" style={{ background: 'transparent' }}>
                <thead><tr>
                  <th style={{ background: 'transparent', borderBottom: '1px solid var(--border)' }}>Feedstock</th>
                  <th style={{ background: 'transparent', borderBottom: '1px solid var(--border)', textAlign: 'right' }}>Calculated (g)</th>
                  <th style={{ background: 'transparent', borderBottom: '1px solid var(--border)', textAlign: 'right' }}>Actual (g)</th>
                  <th style={{ background: 'transparent', borderBottom: '1px solid var(--border)', textAlign: 'right' }}>Δ</th>
                </tr></thead>
                <tbody>
                  {FEEDSTOCKS.map(f => {
                    const calc = cast.chargeCalc[f.id];
                    const act = cast.chargeActual[f.id];
                    const diff = act - calc;
                    return (
                      <tr key={f.id}>
                        <td>{f.name}</td>
                        <td className="num muted">{calc.toFixed(2)}</td>
                        <td className="num">{act.toFixed(2)}</td>
                        <td className="num" style={{ color: Math.abs(diff) < 0.05 ? 'var(--muted)' : 'var(--yellow)' }}>{diff > 0 ? '+' : ''}{diff.toFixed(2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* 3. CAST (current — next action) */}
          <div className="card" style={{ borderColor: 'var(--accent)', boxShadow: '0 0 0 1px var(--accent-dim)' }}>
            <StageHeader idx="3" label="Cast" state="current" />
            <div style={{ padding: '20px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.5 }}>
                Mark this cast as physically produced. Add any process notes from the melt.
              </div>
              <textarea className="inp" placeholder="Process notes (melt time, atmosphere, anomalies…)" rows="3" style={{ resize: 'vertical', fontFamily: 'var(--font)' }} />
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="nav-action">Mark as cast</button>
                <button className="nav-action ghost">Save & continue later</button>
              </div>
            </div>
          </div>

          {/* 4. PROCESSED (pending) */}
          <div className="card" style={{ opacity: 0.65 }}>
            <StageHeader idx="4" label="Processing parameters" state="pending" summary="HIP, heat-treat, machining…" />
          </div>

          {/* 5. MEASURED (locked) */}
          <div className="card" style={{ opacity: 0.4 }}>
            <StageHeader idx="5" label="Measured composition" state="locked" summary="Enter analyzer results · CSV / XLSX import" />
          </div>

        </div>
      </div>
    </div>
  );
}

window.CastDetail = CastDetail;
