// RouteWorkspace — full-page analytical workbench scoped to one route
// Cast inclusion strip, per-element regression panel, learned recoveries table

function RouteWorkspace() {
  const [activeEl, setActiveEl] = React.useState('Al');
  const measuredCasts = CASTS.filter(c => c.status === 'measured');
  const [included, setIncluded] = React.useState(() => Object.fromEntries(measuredCasts.map(c => [c.id, true])));

  const elements = ['Ti', 'Al', 'V', 'Fe', 'O', 'C'];

  return (
    <div className="artboard-root">
      <TopNav active="routes" screen={
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="nav-action ghost">Duplicate</button>
          <button className="nav-action ghost">Export</button>
        </div>
      } />

      {/* Route header */}
      <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <div style={{ fontSize: 11.5, color: 'var(--muted)', cursor: 'pointer' }}>← Routes</div>
          <div style={{ width: 1, height: 12, background: 'var(--border)' }} />
          <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-0.01em' }}>Production-A</div>
          <span className="pill" style={{ background: 'var(--surface2)', color: 'var(--muted)', borderColor: 'var(--border)' }}>
            8 of 10 casts included · 6 elements
          </span>
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Recoveries learned from selected casts. Used by new casts assigned to this route.</div>
      </div>

      {/* Cast inclusion strip */}
      <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <div className="section-title">Casts in scope</div>
          <div style={{ flex: 1 }} />
          <button style={{ background: 'transparent', border: 'none', color: 'var(--muted)', fontSize: 11, cursor: 'pointer' }}>Include all</button>
          <button style={{ background: 'transparent', border: 'none', color: 'var(--muted)', fontSize: 11, cursor: 'pointer' }}>Exclude all</button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {measuredCasts.map(c => {
            const on = included[c.id];
            return (
              <button key={c.id}
                onClick={() => setIncluded({ ...included, [c.id]: !on })}
                style={{
                  padding: '5px 9px',
                  borderRadius: 5,
                  border: '1px solid ' + (on ? 'var(--accent)' : 'var(--border)'),
                  background: on ? 'var(--accent-dim)' : 'var(--surface2)',
                  color: on ? 'var(--accent)' : 'var(--muted)',
                  fontFamily: 'var(--mono)',
                  fontSize: 10.5,
                  cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 6,
                }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: on ? 'var(--accent)' : 'var(--dim)' }} />
                {c.id.replace('C-2026-', '')}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main split */}
      <div style={{ flex: 1, overflow: 'hidden', display: 'flex' }}>

        {/* Left: element list with learned recovery */}
        <div style={{ width: 280, borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
            <div className="section-title">Learned recoveries</div>
          </div>
          <div style={{ overflow: 'auto' }}>
            {elements.map((el) => {
              const rec = (0.88 + Math.random()*0.12);
              const r2 = (0.85 + Math.random()*0.14);
              const isActive = el === activeEl;
              return (
                <div key={el}
                  onClick={() => setActiveEl(el)}
                  style={{
                    padding: '12px 14px',
                    borderBottom: '1px solid var(--border)',
                    background: isActive ? 'var(--accent-dim)' : 'transparent',
                    borderLeft: '3px solid ' + (isActive ? 'var(--accent)' : 'transparent'),
                    cursor: 'pointer',
                  }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: isActive ? 'var(--accent)' : 'var(--text)', width: 28 }}>{el}</div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text)' }}>{rec.toFixed(3)}</div>
                    <div style={{ flex: 1 }} />
                    <div className="mono small muted">R² {r2.toFixed(2)}</div>
                  </div>
                  {/* mini bar */}
                  <div style={{ marginTop: 8, height: 3, background: 'var(--surface2)', borderRadius: 2, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${rec*100}%`, background: isActive ? 'var(--accent)' : 'var(--muted)' }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: regression detail for active element */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ padding: '12px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ fontSize: 14, fontWeight: 700 }}>{activeEl} regression</div>
            <span className="pill" style={{ background: 'var(--surface2)', color: 'var(--muted)', borderColor: 'var(--border)' }}>
              <span className="mono">y = 0.943x</span>
            </span>
            <div style={{ flex: 1 }} />
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--muted)' }}>
              <input type="checkbox" defaultChecked /> Force intercept = 0
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--muted)' }}>
              Custom intercept <input className="inp mono" style={{ width: 60 }} placeholder="—" />
            </label>
          </div>

          {/* Chart placeholder */}
          <div style={{ flex: 1, padding: 18, display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
            <div style={{
              flex: 1,
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              position: 'relative',
              minHeight: 240,
              backgroundImage: 'linear-gradient(to right, rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.02) 1px, transparent 1px)',
              backgroundSize: '40px 40px',
            }}>
              {/* axes */}
              <div style={{ position: 'absolute', left: 16, bottom: 12, fontSize: 10, color: 'var(--dim)', fontFamily: 'var(--mono)' }}>0</div>
              <div style={{ position: 'absolute', right: 16, bottom: 12, fontSize: 10, color: 'var(--dim)', fontFamily: 'var(--mono)' }}>input %</div>
              <div style={{ position: 'absolute', left: 16, top: 12, fontSize: 10, color: 'var(--dim)', fontFamily: 'var(--mono)' }}>measured %</div>
              {/* fitted line */}
              <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
                <line x1="6%" y1="92%" x2="96%" y2="14%" stroke="var(--accent)" strokeWidth="1.5" opacity="0.8" />
                {/* CI band */}
                <polygon points="6,90 96,12 96,18 6,94" transform="scale(0.01) translate(0,0)" />
                {/* points */}
                {[
                  [15, 80], [28, 68], [42, 55], [55, 42], [68, 30], [80, 18], [35, 60], [50, 48],
                ].map(([x,y], i) => (
                  <circle key={i} cx={`${x}%`} cy={`${y}%`} r="3.5" fill="var(--text)" stroke="var(--bg)" strokeWidth="1" />
                ))}
              </svg>
            </div>

            {/* Stats */}
            <div style={{ display: 'flex', gap: 16, padding: '10px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 }}>
              {[
                { k: 'Slope', v: '0.943' },
                { k: 'Intercept', v: '0 (forced)' },
                { k: 'R²', v: '0.94' },
                { k: 'SE', v: '±0.018' },
                { k: 'n', v: '8' },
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

window.RouteWorkspace = RouteWorkspace;
