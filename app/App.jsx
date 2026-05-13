// App.jsx — root: state, persistence, routing, mounts everything

const { useState, useEffect, useMemo, useCallback, useRef } = React;

function App() {
  const [state, setState] = useState(null);
  const [route, setRoute] = useState({ tab: 'casts' });
  const [newCastOpen, setNewCastOpen] = useState(false);
  const [bootStatus, setBootStatus] = useState('loading');
  const toaster = window.useToast();
  const confirmer = window.useConfirm();

  // Boot: try localStorage, else migrate from CSVs, else empty
  useEffect(() => {
    (async () => {
      const saved = window.workflowStore.load();
      if (saved && saved.version) {
        setState(saved); setBootStatus('ready'); return;
      }
      const migrated = await window.workflowStore.migrateFromCSVs();
      if (migrated) { setState(migrated); window.workflowStore.save(migrated); setBootStatus('migrated'); toaster.show('Migrated existing CSV data'); return; }
      setState(window.workflowStore.emptyState()); setBootStatus('empty');
    })();
  }, []);

  useEffect(() => { if (state) window.workflowStore.save(state); }, [state]);

  /* ── Mutations ── */
  const updateCast = useCallback((id, patch) => {
    setState(s => ({ ...s, casts: s.casts.map(c => c.id === id ? { ...c, ...patch } : c) }));
  }, []);
  const cancelCast = useCallback(async (id) => {
    const ok = await confirmer.ask({ title: 'Cancel cast?', body: 'Mark this planned cast as cancelled. This cannot be undone.', danger: true, confirmLabel: 'Cancel cast' });
    if (!ok) return;
    updateCast(id, { status: 'cancelled', updated: new Date().toISOString() });
    toaster.show('Cast cancelled');
  }, [updateCast]);
  const createCast = useCallback((cast) => {
    setState(s => ({ ...s, casts: [cast, ...s.casts] }));
    setRoute({ tab: 'casts', castId: cast.id });
  }, []);

  const updateRoute = useCallback((id, patch) => {
    setState(s => ({ ...s, routes: s.routes.map(r => r.id === id ? { ...r, ...patch, updated: new Date().toISOString() } : r) }));
  }, []);
  const createRoute = useCallback(() => {
    const r = window.workflowStore.newRoute({ name: 'New route', includedCastIds: [] });
    setState(s => ({ ...s, routes: [...s.routes, r] }));
    setRoute({ tab: 'routes', routeId: r.id });
  }, []);
  const deleteRoute = useCallback(async (id) => {
    const ok = await confirmer.ask({ title: 'Delete route?', body: 'Casts that used this route keep their snapshotted recoveries. The route itself is removed.', danger: true, confirmLabel: 'Delete' });
    if (!ok) return;
    setState(s => ({ ...s, routes: s.routes.filter(r => r.id !== id) }));
    setRoute({ tab: 'routes' });
    toaster.show('Route deleted');
  }, []);

  const createFeedstocks = useCallback((arr) => {
    setState(s => ({ ...s, feedstocks: [...s.feedstocks, ...arr] }));
  }, []);
  const updateFeedstock = useCallback((id, patch) => {
    setState(s => ({ ...s, feedstocks: s.feedstocks.map(f => f.id === id ? { ...f, ...patch } : f) }));
  }, []);
  const deleteFeedstock = useCallback(async (id) => {
    const ok = await confirmer.ask({ title: 'Delete feedstock?', body: 'Existing casts using this feedstock will keep their recorded weights but no longer resolve the name.', danger: true, confirmLabel: 'Delete' });
    if (!ok) return;
    setState(s => ({ ...s, feedstocks: s.feedstocks.filter(f => f.id !== id) }));
    toaster.show('Feedstock deleted');
  }, []);

  if (!state) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: 'var(--muted)' }}>Loading…</div>;

  /* ── Right-side nav action depends on tab ── */
  const navRight = (() => {
    if (route.tab === 'casts' && !route.castId) {
      return <button className="primary" onClick={() => setNewCastOpen(true)}>+ New cast</button>;
    }
    if (route.tab === 'routes' && !route.routeId) {
      return <button className="primary" onClick={createRoute}>+ New route</button>;
    }
    return null;
  })();

  /* ── Reset action for testing ── */
  const navAfterReset = (
    <div style={{ display: 'flex', gap: 8 }}>
      <button className="ghost" onClick={() => window.workflowExport.exportBackup(state)} title="Download full backup as JSON">
        Backup…
      </button>
      <button className="ghost" onClick={async () => {
        try {
          const next = await window.workflowExport.importBackupFromFile();
          const ok = await confirmer.ask({
            title: 'Restore from backup?',
            body: `This will replace your current data with the backup (${next.casts.length} casts, ${next.routes.length} routes, ${next.feedstocks.length} feedstocks). Your current state will be lost unless you've backed it up.`,
            danger: true, confirmLabel: 'Restore',
          });
          if (!ok) return;
          setState(next);
          setRoute({ tab: 'casts' });
          toaster.show('Restored from backup');
        } catch (e) {
          if (e !== 'no file') toaster.show('Restore failed: ' + e, 'error');
        }
      }} title="Replace state from a JSON backup file">
        Restore…
      </button>
      <button className="ghost" onClick={async () => {
        const ok = await confirmer.ask({ title: 'Reset all data?', body: 'Clears all casts, routes, and feedstocks. This cannot be undone.', danger: true, confirmLabel: 'Reset' });
        if (!ok) return;
        localStorage.removeItem(window.workflowStore.LS_KEY);
        const migrated = await window.workflowStore.migrateFromCSVs();
        const next = migrated || window.workflowStore.emptyState();
        setState(next);
        setRoute({ tab: 'casts' });
        toaster.show('Reset complete');
      }}>Reset</button>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      <TopNav active={route.tab} onNav={setRoute} right={
        <div style={{ display: 'flex', gap: 8 }}>{navAfterReset}{navRight}</div>
      } />

      <div style={{ flex: 1, overflow: 'hidden' }}>
        {route.tab === 'casts' && !route.castId &&
          <CastsList state={state} onNav={setRoute} onCreate={() => setNewCastOpen(true)} />}
        {route.tab === 'casts' && route.castId &&
          <CastDetail state={state} castId={route.castId} onNav={setRoute} onUpdate={updateCast} onCancel={cancelCast} toast={toaster.show} />}
        {route.tab === 'routes' && !route.routeId &&
          <RoutesList state={state} onNav={setRoute} onCreate={createRoute} />}
        {route.tab === 'routes' && route.routeId &&
          <RouteWorkspace state={state} routeId={route.routeId} onNav={setRoute} onUpdateRoute={updateRoute} onDeleteRoute={deleteRoute} toast={toaster.show} />}
        {route.tab === 'feedstocks' &&
          <Feedstocks state={state} onUpdate={updateFeedstock} onCreate={createFeedstocks} onDelete={deleteFeedstock} toast={toaster.show} />}
      </div>

      <NewCastModal open={newCastOpen} onClose={() => setNewCastOpen(false)} state={state} onCreate={createCast} toast={toaster.show} />
      {toaster.node}
      {confirmer.node}
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
