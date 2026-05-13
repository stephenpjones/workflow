// CastsList — primary landing screen
// Shows all casts with filter chips by status, search, and a prominent "+ New cast" CTA

function CastsList() {
  const [filter, setFilter] = React.useState('all');
  const [selected, setSelected] = React.useState('C-2026-049');

  const counts = {
    all: CASTS.length,
    active: CASTS.filter(c => ['planned','charged','cast','processed'].includes(c.status)).length,
    planned: CASTS.filter(c => c.status === 'planned').length,
    charged: CASTS.filter(c => c.status === 'charged').length,
    cast: CASTS.filter(c => c.status === 'cast').length,
    processed: CASTS.filter(c => c.status === 'processed').length,
    measured: CASTS.filter(c => c.status === 'measured').length,
  };

  const visible = CASTS.filter(c => {
    if (filter === 'all') return true;
    if (filter === 'active') return ['planned','charged','cast','processed'].includes(c.status);
    return c.status === filter;
  });

  const chips = [
    { id: 'all',       label: 'All' },
    { id: 'active',    label: 'Active' },
    { id: 'planned',   label: 'Planned' },
    { id: 'charged',   label: 'Charged' },
    { id: 'cast',      label: 'Cast' },
    { id: 'processed', label: 'Processed' },
    { id: 'measured',  label: 'Measured' },
  ];

  const fmtTarget = (t) => Object.entries(t).map(([k,v]) => `${v}${k}`).join(' ');

  return (
    <div className="artboard-root">
      <TopNav active="casts" screen={
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="nav-action ghost">Import…</button>
          <button className="nav-action">+ New cast</button>
        </div>
      } />

      {/* Subnav: filter chips + search */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 14,
        padding: '12px 24px', borderBottom: '1px solid var(--border)',
        background: 'var(--surface)',
      }}>
        <div style={{ display: 'flex', gap: 4 }}>
          {chips.map(c => (
            <button key={c.id}
              onClick={() => setFilter(c.id)}
              style={{
                padding: '5px 11px',
                borderRadius: 6,
                border: '1px solid ' + (filter === c.id ? 'var(--accent)' : 'transparent'),
                background: filter === c.id ? 'var(--accent-dim)' : 'transparent',
                color: filter === c.id ? 'var(--accent)' : 'var(--muted)',
                fontSize: 12, fontWeight: 500, cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 6,
              }}>
              {c.label}
              <span style={{
                fontSize: 10, fontFamily: 'var(--mono)',
                color: filter === c.id ? 'var(--accent)' : 'var(--dim)',
              }}>{counts[c.id] ?? 0}</span>
            </button>
          ))}
        </div>
        <div style={{ flex: 1 }} />
        <input className="inp" placeholder="Search by ID, route, notes…" style={{ width: 240 }} />
      </div>

      {/* Table */}
      <div style={{ flex: 1, overflow: 'auto' }}>
        <table className="data">
          <thead>
            <tr>
              <th style={{ width: 130 }}>Cast ID</th>
              <th style={{ width: 110 }}>Status</th>
              <th>Target</th>
              <th style={{ width: 80, textAlign: 'right' }}>Mass</th>
              <th style={{ width: 150 }}>Route</th>
              <th style={{ width: 100 }}>Created</th>
              <th style={{ width: 110, textAlign: 'right' }}>Δ vs target</th>
            </tr>
          </thead>
          <tbody>
            {visible.map(c => {
              const order = stageOrder(c.status);
              let delta = '—';
              let deltaColor = 'var(--muted)';
              if (c.meas) {
                const sumAbs = Object.keys(c.target).reduce((s, el) => s + Math.abs((c.meas[el] ?? 0) - c.target[el]), 0);
                delta = `±${sumAbs.toFixed(2)}`;
                deltaColor = sumAbs < 0.3 ? 'var(--green)' : sumAbs < 0.8 ? 'var(--yellow)' : 'var(--red)';
              }
              return (
                <tr key={c.id} className={c.id === selected ? 'selected' : ''} onClick={() => setSelected(c.id)} style={{ cursor: 'pointer' }}>
                  <td className="mono" style={{ fontWeight: 600 }}>{c.id}</td>
                  <td><StatusPill status={c.status} /></td>
                  <td className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>{fmtTarget(c.target)}</td>
                  <td className="num">{c.mass} g</td>
                  <td style={{ fontSize: 11.5, color: 'var(--muted)' }}>{c.route}</td>
                  <td style={{ fontSize: 11, color: 'var(--muted)' }}>{c.created}</td>
                  <td className="num" style={{ color: deltaColor }}>{delta}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

window.CastsList = CastsList;
