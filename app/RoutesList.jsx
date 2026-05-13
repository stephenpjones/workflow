// RoutesList.jsx — list of routes; clicking opens RouteWorkspace
function RoutesList({ state, onNav, onCreate }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: 14 }}>
        <div className="section-title">Routes</div>
        <div className="muted small">Saved analysis contexts. Each route picks which casts feed regression.</div>
        <div style={{ flex: 1 }} />
        <button className="primary" onClick={onCreate}>+ New route</button>
      </div>
      <div className="stretchy">
        {state.routes.length === 0 ? (
          <div className="empty">
            <div className="empty-title">No routes yet</div>
            <div className="empty-sub">A route is a saved selection of casts and per-element regression options. Create one to start learning recoveries.</div>
            <button className="primary" onClick={onCreate}>+ New route</button>
          </div>
        ) : (
          <table className="data">
            <thead>
              <tr>
                <th>Name</th>
                <th>Description</th>
                <th style={{ textAlign: 'right' }}>Casts</th>
                <th>Updated</th>
              </tr>
            </thead>
            <tbody>
              {state.routes.map(r => (
                <tr key={r.id} onClick={() => onNav({ tab: 'routes', routeId: r.id })} style={{ cursor: 'pointer' }}>
                  <td style={{ fontWeight: 600 }}>{r.name}</td>
                  <td className="muted small">{r.description || <span className="dim">—</span>}</td>
                  <td className="num">{r.includedCastIds?.length || 0}</td>
                  <td className="muted small">{(r.updated || r.created || '').slice(0,10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

window.RoutesList = RoutesList;
