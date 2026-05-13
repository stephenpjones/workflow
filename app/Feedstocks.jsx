// Feedstocks.jsx — reference data table with composition import + manual edit
const { useState: useS_FS, useMemo: useM_FS } = React;

function Feedstocks({ state, onUpdate, onCreate, onDelete, toast }) {
  const [selectedId, setSelectedId] = useS_FS(state.feedstocks[0]?.id || null);
  const elements = useM_FS(() => window.workflowStore.allElements(state), [state]);
  const fs = state.feedstocks.find(f => f.id === selectedId) || state.feedstocks[0];

  const importCSV = () => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.csv';
    i.onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const text = await f.text();
      try {
        const parsed = window.parseFeedstockCompositions(text);
        const next = parsed.map(p => ({
          id: 'fs_' + Math.random().toString(36).slice(2,10),
          name: p.name,
          composition: p.composition,
          created: new Date().toISOString(),
        }));
        onCreate(next);
        toast(`Imported ${next.length} feedstocks`);
      } catch (err) {
        toast('CSV parse failed: ' + err.message, 'error');
      }
    };
    i.click();
  };

  const addBlank = () => {
    const f = window.workflowStore.newFeedstock({ name: 'New feedstock' });
    onCreate([f]);
    setSelectedId(f.id);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <div className="section-title">Feedstocks</div>
        <div className="muted small">Composition reference for charge calculations</div>
        <div style={{ flex: 1 }} />
        <button onClick={importCSV}>Import CSV…</button>
        <button className="primary" onClick={addBlank}>+ New feedstock</button>
      </div>

      {state.feedstocks.length === 0 ? (
        <div className="empty">
          <div className="empty-title">No feedstocks</div>
          <div className="empty-sub">Import a feedstock_compositions CSV (precursor_name + element columns) or add one manually.</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={importCSV}>Import CSV…</button>
            <button className="primary" onClick={addBlank}>+ New feedstock</button>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
          {/* Left: list */}
          <div style={{ width: 280, borderRight: '1px solid var(--border)', overflow: 'auto' }}>
            {state.feedstocks.map(f => (
              <div key={f.id} onClick={() => setSelectedId(f.id)} style={{
                padding: '12px 14px',
                borderBottom: '1px solid var(--border)',
                cursor: 'pointer',
                background: f.id === fs?.id ? 'var(--accent-dim)' : 'transparent',
                borderLeft: '3px solid ' + (f.id === fs?.id ? 'var(--accent)' : 'transparent'),
              }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: f.id === fs?.id ? 'var(--accent)' : 'var(--text)' }}>{f.name}</div>
                <div className="mono xs muted" style={{ marginTop: 3 }}>
                  {Object.entries(f.composition).slice(0, 4).map(([k,v]) => `${k} ${(+v).toFixed(2)}`).join(' · ')}
                  {Object.keys(f.composition).length > 4 && ' …'}
                </div>
              </div>
            ))}
          </div>

          {/* Right: detail */}
          <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>
            {fs && <FeedstockDetail key={fs.id} fs={fs} elements={elements} onUpdate={onUpdate} onDelete={onDelete} toast={toast} />}
          </div>
        </div>
      )}
    </div>
  );
}

function FeedstockDetail({ fs, elements, onUpdate, onDelete, toast }) {
  const [name, setName] = React.useState(fs.name);
  const [comp, setComp] = React.useState({ ...fs.composition });
  const [newEl, setNewEl] = React.useState('');

  React.useEffect(() => { setName(fs.name); setComp({ ...fs.composition }); }, [fs.id]);

  const sum = Object.values(comp).reduce((a,b) => a + (parseFloat(b) || 0), 0);

  const save = () => {
    const clean = {};
    for (const [k, v] of Object.entries(comp)) {
      const n = parseFloat(v);
      if (!isNaN(n) && n > 0) clean[k] = n;
    }
    onUpdate(fs.id, { name, composition: clean });
    toast('Feedstock saved');
  };

  const addElement = () => {
    const el = newEl.trim();
    if (!el) return;
    if (!/^[A-Z][a-z]?$/.test(el)) { toast('Use element symbol like Ti, Al, V', 'error'); return; }
    setComp({ ...comp, [el]: 0 });
    setNewEl('');
  };

  const removeElement = (el) => {
    const next = { ...comp }; delete next[el];
    setComp(next);
  };

  const allEls = Array.from(new Set([...Object.keys(comp), ...elements]));

  return (
    <div style={{ maxWidth: 600, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <div className="section-title" style={{ marginBottom: 6 }}>Name</div>
        <input value={name} onChange={e => setName(e.target.value)} style={{ width: '100%' }} />
      </div>

      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
          <div className="section-title">Composition</div>
          <div className="muted xs">{Object.keys(comp).length} elements · Σ {sum.toFixed(2)}%</div>
          <div style={{ flex: 1 }} />
          {Math.abs(sum - 100) > 0.5 && Object.keys(comp).length > 0 &&
            <span className="pill" style={{ background: 'var(--yellow-dim)', color: 'var(--yellow)', borderColor: 'rgba(250,204,21,0.3)' }}>
              Σ ≠ 100
            </span>
          }
        </div>
        <table className="data">
          <thead><tr>
            <th>Element</th>
            <th style={{ textAlign: 'right' }}>%</th>
            <th style={{ width: 60 }}></th>
          </tr></thead>
          <tbody>
            {Object.keys(comp).map(el => (
              <tr key={el}>
                <td style={{ fontWeight: 600 }}>{el}</td>
                <td style={{ textAlign: 'right' }}>
                  <input className="mono right" type="number" step="0.001" style={{ width: 110 }}
                    value={comp[el]} onChange={e => setComp({ ...comp, [el]: e.target.value })} />
                </td>
                <td><button className="ghost xs danger" onClick={() => removeElement(el)}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
          <input placeholder="Add element (e.g. Ti)" style={{ width: 160 }} value={newEl} onChange={e => setNewEl(e.target.value)} onKeyDown={e => e.key === 'Enter' && addElement()} />
          <button onClick={addElement}>Add</button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button className="primary" onClick={save}>Save</button>
        <div style={{ flex: 1 }} />
        <button className="ghost danger" onClick={() => onDelete(fs.id)}>Delete</button>
      </div>
    </div>
  );
}

window.Feedstocks = Feedstocks;
