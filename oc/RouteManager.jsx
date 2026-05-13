// RouteManager — modal for CRUD operations on saved routes
// A "route" is a named snapshot of: castSel, fsSel, elCfg, totalWt
const { useState, useRef, useEffect } = React;

function fmt(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) +
    ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

function RouteManager({ visible, onClose, routes, activeRouteId, onSave, onLoad, onUpdate, onDelete, onRename }) {
  const [saveName, setSaveName]   = useState('');
  const [saveDesc, setSaveDesc]   = useState('');
  const [saving, setSaving]       = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [renameVal, setRenameVal] = useState('');
  const [deleteId, setDeleteId]   = useState(null);
  const [updateId, setUpdateId]   = useState(null);
  const nameRef = useRef(null);

  useEffect(() => { if (saving && nameRef.current) nameRef.current.focus(); }, [saving]);

  if (!visible) return null;

  const handleSave = () => {
    if (!saveName.trim()) return;
    onSave(saveName.trim(), saveDesc.trim());
    setSaveName(''); setSaveDesc(''); setSaving(false);
  };

  const startRename = (route) => {
    setRenamingId(route.id);
    setRenameVal(route.name);
    setDeleteId(null);
  };

  const commitRename = (id) => {
    if (renameVal.trim()) onRename(id, renameVal.trim());
    setRenamingId(null);
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 2000,
      background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{
        background: 'var(--surface)', border: '1px solid var(--border)',
        borderRadius: 14, width: 580, maxHeight: '78vh',
        display: 'flex', flexDirection: 'column',
        boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
        overflow: 'hidden',
      }}>
        {/* Header */}
        <div style={{ padding: '18px 22px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.02em' }}>Routes</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>Saves analysis selections, feedstock config, element targets &amp; input data</div>
          </div>
          <button
            onClick={() => { setSaving(true); setRenamingId(null); setDeleteId(null); }}
            style={{ padding: '7px 14px', borderRadius: 7, background: 'var(--accent)', color: '#0f172a', border: 'none', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
            + Save current
          </button>
          <button onClick={onClose} style={{ width: 30, height: 30, borderRadius: '50%', background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--muted)', fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>✕</button>
        </div>

        {/* Save form */}
        {saving && (
          <div style={{ padding: '14px 22px', borderBottom: '1px solid var(--border)', background: 'var(--accent-dim)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>New Route</div>
            <input
              ref={nameRef}
              value={saveName} onChange={e => setSaveName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') setSaving(false); }}
              placeholder="Route name…"
              style={{ padding: '7px 10px', borderRadius: 6, background: 'var(--surface2)', border: '1px solid var(--accent)', color: 'var(--text)', fontSize: 13, width: '100%' }}
            />
            <input
              value={saveDesc} onChange={e => setSaveDesc(e.target.value)}
              placeholder="Description (optional)"
              style={{ padding: '7px 10px', borderRadius: 6, background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: 12, width: '100%' }}
            />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => setSaving(false)} style={{ padding: '6px 14px', borderRadius: 6, background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--border)', fontSize: 12, cursor: 'pointer' }}>Cancel</button>
              <button onClick={handleSave} disabled={!saveName.trim()} style={{ padding: '6px 14px', borderRadius: 6, background: 'var(--accent)', color: '#0f172a', border: 'none', fontSize: 12, fontWeight: 700, cursor: saveName.trim() ? 'pointer' : 'not-allowed', opacity: saveName.trim() ? 1 : 0.5 }}>Save</button>
            </div>
          </div>
        )}

        {/* Route list */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {routes.length === 0 && !saving && (
            <div style={{ padding: '48px 22px', textAlign: 'center', color: 'var(--muted)' }}>
              <div style={{ fontSize: 32, marginBottom: 12 }}>⬡</div>
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)', marginBottom: 6 }}>No routes saved yet</div>
              <div style={{ fontSize: 12 }}>Click "+ Save current" to save your analysis state as a named route.</div>
            </div>
          )}
          {routes.map(route => {
            const isActive = route.id === activeRouteId;
            const isRenaming = renamingId === route.id;
            const isDeleting = deleteId === route.id;
            const isUpdating = updateId === route.id;
            return (
              <div key={route.id} style={{
                padding: '14px 22px',
                borderBottom: '1px solid var(--border)',
                background: isActive ? 'var(--accent-dim)' : 'transparent',
                borderLeft: `3px solid ${isActive ? 'var(--accent)' : 'transparent'}`,
                transition: 'background 0.12s',
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {isRenaming ? (
                      <input
                        autoFocus
                        value={renameVal} onChange={e => setRenameVal(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') commitRename(route.id); if (e.key === 'Escape') setRenamingId(null); }}
                        onBlur={() => commitRename(route.id)}
                        style={{ padding: '4px 8px', borderRadius: 5, background: 'var(--surface2)', border: '1px solid var(--accent)', color: 'var(--text)', fontSize: 13, fontWeight: 700, width: '100%' }}
                      />
                    ) : (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 14, fontWeight: 700, color: isActive ? 'var(--accent)' : 'var(--text)' }}>{route.name}</span>
                        {isActive && <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 10, background: 'var(--accent)', color: '#0f172a', fontWeight: 700 }}>Active</span>}
                        {route.state?.appData && <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 10, background: 'var(--surface3)', color: 'var(--muted)', border: '1px solid var(--border)' }}>
                          {route.state.appData.casts?.length ?? 0} casts · {route.state.appData.feedstocks?.length ?? 0} feedstocks
                        </span>}
                      </div>
                    )}
                    {route.description && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>{route.description}</div>}
                    <div style={{ fontSize: 10, color: '#475569', marginTop: 4 }}>Saved {fmt(route.createdAt)}{route.updatedAt !== route.createdAt ? ` · Updated ${fmt(route.updatedAt)}` : ''}</div>
                  </div>

                  {/* Actions */}
                  {!isDeleting && !isUpdating ? (
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      {!isActive && (
                        <button onClick={() => { onLoad(route); setRenamingId(null); setDeleteId(null); setUpdateId(null); }}
                          style={{ padding: '5px 12px', borderRadius: 6, background: 'var(--accent)', color: '#0f172a', border: 'none', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Load</button>
                      )}
                      <button onClick={() => { setUpdateId(route.id); setRenamingId(null); setDeleteId(null); }}
                        style={{ padding: '5px 12px', borderRadius: 6, background: 'var(--surface2)', color: 'var(--accent)', border: '1px solid var(--accent)40', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>Update</button>
                      <button onClick={() => { startRename(route); setDeleteId(null); setUpdateId(null); }}
                        style={{ padding: '5px 12px', borderRadius: 6, background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--border)', fontSize: 11, cursor: 'pointer' }}>Rename</button>
                      <button onClick={() => { setDeleteId(route.id); setRenamingId(null); setUpdateId(null); }}
                        style={{ padding: '5px 12px', borderRadius: 6, background: 'var(--surface2)', color: '#f87171', border: '1px solid #f8717140', fontSize: 11, cursor: 'pointer' }}>Delete</button>
                    </div>
                  ) : isUpdating ? (
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                      <span style={{ fontSize: 11, color: 'var(--accent)' }}>Overwrite?</span>
                      <button onClick={() => { onUpdate(route.id); setUpdateId(null); }}
                        style={{ padding: '5px 12px', borderRadius: 6, background: 'var(--accent)', color: '#0f172a', border: 'none', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Yes</button>
                      <button onClick={() => setUpdateId(null)}
                        style={{ padding: '5px 12px', borderRadius: 6, background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--border)', fontSize: 11, cursor: 'pointer' }}>No</button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexShrink: 0 }}>
                      <span style={{ fontSize: 11, color: '#f87171' }}>Delete?</span>
                      <button onClick={() => { onDelete(route.id); setDeleteId(null); }}
                        style={{ padding: '5px 12px', borderRadius: 6, background: '#f87171', color: '#0f172a', border: 'none', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Yes</button>
                      <button onClick={() => setDeleteId(null)}
                        style={{ padding: '5px 12px', borderRadius: 6, background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--border)', fontSize: 11, cursor: 'pointer' }}>No</button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { RouteManager });
