// CastsList.jsx — primary landing
const { useState: useS_CL, useMemo: useM_CL } = React;

function CastsList({ state, onNav, onCreate }) {
  const [filter, setFilter] = useS_CL('all');
  const [query, setQuery] = useS_CL('');

  const counts = useM_CL(() => {
    const c = { all: state.casts.length, active: 0 };
    for (const cs of state.casts) {
      if (['planned','charged','cast','processed'].includes(cs.status)) c.active++;
      c[cs.status] = (c[cs.status] || 0) + 1;
    }
    return c;
  }, [state.casts]);

  const visible = useM_CL(() => {
    let arr = state.casts;
    if (filter === 'active') arr = arr.filter(c => ['planned','charged','cast','processed'].includes(c.status));
    else if (filter !== 'all') arr = arr.filter(c => c.status === filter);
    if (query.trim()) {
      const q = query.toLowerCase();
      arr = arr.filter(c =>
        (c.id || '').toLowerCase().includes(q) ||
        (c.name || '').toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q)
      );
    }
    return arr;
  }, [state.casts, filter, query]);

  const fmtTarget = t => Object.entries(t).map(([k,v]) => `${(+v).toFixed(2)}${k}`).join(' ');
  const routeName = id => state.routes.find(r => r.id === id)?.name || '—';

  const chips = [
    { id: 'all',       label: 'All' },
    { id: 'active',    label: 'Active' },
    { id: 'planned',   label: 'Planned' },
    { id: 'charged',   label: 'Charged' },
    { id: 'cast',      label: 'Cast' },
    { id: 'processed', label: 'Processed' },
    { id: 'measured',  label: 'Measured' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {chips.map(c => (
            <button key={c.id} onClick={() => setFilter(c.id)}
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
              <span className="mono xs" style={{ color: filter === c.id ? 'var(--accent)' : 'var(--dim)' }}>{counts[c.id] ?? 0}</span>
            </button>
          ))}
        </div>
        <div style={{ flex: 1 }} />
        <input placeholder="Search by ID, name, notes…" style={{ width: 240 }} value={query} onChange={e => setQuery(e.target.value)} />
        <button className="ghost" onClick={() => window.workflowExport.exportCastsCSV(state, visible)}
          disabled={visible.length === 0}
          title={`Export ${visible.length} cast${visible.length===1?'':'s'} (current filter) as CSV`}>
          Export CSV…
        </button>
      </div>

      <div className="stretchy">
        {visible.length === 0 ? (
          <div className="empty">
            <div className="empty-title">{state.casts.length === 0 ? 'No casts yet' : 'No casts match filter'}</div>
            <div className="empty-sub">{state.casts.length === 0 ? 'Plan your first cast to get started. Each cast records target, charge, processing, and measurement in one place.' : 'Try a different filter or search.'}</div>
            {state.casts.length === 0 && <button className="primary" onClick={onCreate}>+ New cast</button>}
          </div>
        ) : (
          <table className="data">
            <thead>
              <tr>
                <th style={{ width: 130 }}>Cast ID</th>
                <th style={{ width: 110 }}>Status</th>
                <th>Target</th>
                <th style={{ width: 80, textAlign: 'right' }}>Mass</th>
                <th style={{ width: 150 }}>Route</th>
                <th style={{ width: 110 }}>Created</th>
                <th style={{ width: 110, textAlign: 'right' }}>Δ vs target</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(c => {
                let delta = '—'; let deltaColor = 'var(--muted)';
                if (c.measured?.composition) {
                  const meas = c.measured.composition;
                  const sum = Object.keys(c.target).reduce((s, el) => s + Math.abs((meas[el] ?? 0) - c.target[el]), 0);
                  delta = `±${sum.toFixed(2)}`;
                  deltaColor = sum < 0.3 ? 'var(--green)' : sum < 0.8 ? 'var(--yellow)' : 'var(--red)';
                }
                return (
                  <tr key={c.id} onClick={() => onNav({ tab: 'casts', castId: c.id })} style={{ cursor: 'pointer' }}>
                    <td className="mono" style={{ fontWeight: 600 }}>{c.id}</td>
                    <td><StatusPill status={c.status} /></td>
                    <td className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>{Object.keys(c.target).length ? fmtTarget(c.target) : <span className="dim">—</span>}</td>
                    <td className="num">{c.mass ? (+c.mass).toFixed(0) + ' g' : '—'}</td>
                    <td style={{ fontSize: 11.5, color: 'var(--muted)' }}>{routeName(c.routeId)}</td>
                    <td style={{ fontSize: 11, color: 'var(--muted)' }}>{(c.created || '').slice(0,10)}</td>
                    <td className="num" style={{ color: deltaColor }}>{delta}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

window.CastsList = CastsList;
