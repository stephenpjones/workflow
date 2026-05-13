// App.jsx — root: holds all state, real CSV parsing, routes, nav, tweaks
const { useState, useEffect, useMemo, useCallback } = React;

const ACCENT_MAP = { teal: '#2dd4bf', orange: '#c2622d', violet: '#a78bfa', amber: '#fbbf24' };

/* ── Factories ────────────────────────────────────────────────────────── */
const mkCastSel = (casts, elements) => {
  const s = {};
  for (const el of elements) { s[el] = {}; for (const c of casts) s[el][c.id] = true; }
  return s;
};
const mkFsSel  = (feedstocks) => Object.fromEntries(feedstocks.map(f => [f.id, { on: false }]));
const mkElCfg  = (elements)   => Object.fromEntries(elements.map(el => [el, { type: 'ignore', targetValue: '', maxValue: '' }]));

/* ── Derive recovery rates from castSel + per-element options ─────────── */
function deriveRates(castSel, casts, elements, elOpts) {
  const DEFAULT_OPTS = { forceMode: 'free', customIntercept: '0' };
  const r = {};
  for (const el of elements) {
    const sel = castSel[el] || {};
    const ids = new Set(Object.entries(sel).filter(([, v]) => v).map(([k]) => k));
    const pts = getScatterPoints(el, casts, ids, 'g').filter(p => p.included);
    const eOpts = { ...DEFAULT_OPTS, ...(elOpts?.[el] || {}) };
    const fi = eOpts.forceMode === 'zero'   ? 0
             : eOpts.forceMode === 'custom' ? (parseFloat(eOpts.customIntercept) || null)
             : null;
    r[el] = pts.length >= 2 ? linearRegressionConstrained(pts, fi) : null;
  }
  return r;
}

/* ── Top nav ──────────────────────────────────────────────────────────── */
const NAV_TABS = [
  { id: 'data',        label: 'Data',        step: 1 },
  { id: 'analysis',    label: 'Analysis',    step: 2 },
  { id: 'calc',        label: 'Calculation', step: 3 },
  { id: 'sensitivity', label: 'Sensitivity', step: 4 },
];

function TopNav({ active, onSelect, dataLoaded, onOpenRoutes, activeRouteName }) {
  const statusOf = id => id === 'data' ? (dataLoaded ? 'done' : 'active') : dataLoaded ? 'active' : 'idle';
  return (
    <nav style={{ display: 'flex', alignItems: 'stretch', background: 'var(--surface)', borderBottom: '1px solid var(--border)', padding: '0 20px', flexShrink: 0, height: 52, userSelect: 'none' }}>
      <div style={{ display: 'flex', alignItems: 'center', marginRight: 24, gap: 9 }}>
        <div style={{ width: 28, height: 28, borderRadius: 6, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontSize: 14, fontWeight: 900, color: '#0f172a' }}>O</span>
        </div>
        <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)', letterSpacing: '-0.02em' }}>OptiComp</span>
        <span style={{ fontSize: 11, color: 'var(--muted)', marginLeft: 1 }}>2.0</span>
      </div>
      <div style={{ width: 1, background: 'var(--border)', margin: '12px 14px 12px 0' }} />
      {NAV_TABS.map((tab, i) => {
        const st = statusOf(tab.id); const sel = tab.id === active;
        const dotColor = sel ? 'var(--accent)' : st === 'done' ? '#4ade80' : 'var(--border)';
        return (
          <React.Fragment key={tab.id}>
            {i > 0 && <div style={{ display: 'flex', alignItems: 'center', padding: '0 4px' }}><div style={{ width: 20, height: 1, background: 'var(--border)' }} /></div>}
            <button onClick={() => onSelect(tab.id)} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 14px', border: 'none', background: 'transparent', cursor: 'pointer', borderBottom: `2px solid ${sel ? 'var(--accent)' : 'transparent'}`, transition: 'all 0.15s' }}>
              <div style={{ width: 20, height: 20, borderRadius: '50%', border: `2px solid ${dotColor}`, background: st === 'done' ? '#4ade80' : sel ? 'var(--accent)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s' }}>
                {st === 'done' ? <span style={{ fontSize: 9, color: '#0f172a', fontWeight: 800 }}>✓</span> : <span style={{ fontSize: 9, color: sel ? '#0f172a' : 'var(--muted)', fontWeight: 700 }}>{tab.step}</span>}
              </div>
              <span style={{ fontSize: 13, fontWeight: sel ? 700 : 400, color: sel ? 'var(--text)' : 'var(--muted)' }}>{tab.label}</span>
            </button>
          </React.Fragment>
        );
      })}
      <div style={{ flex: 1 }} />
      {activeRouteName && (
        <div style={{ display: 'flex', alignItems: 'center', marginRight: 10, gap: 4 }}>
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>Route:</span>
          <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)' }}>{activeRouteName}</span>
        </div>
      )}
      <button onClick={onOpenRoutes} style={{ display: 'flex', alignItems: 'center', gap: 7, margin: 'auto 0', padding: '6px 13px', borderRadius: 7, cursor: 'pointer', background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: 12, fontWeight: 500 }}>
        ⬡ Routes
      </button>
    </nav>
  );
}

/* ── Data tab with real CSV parsing ──────────────────────────────────── */
function DataTab({ appData, dataLoaded, onDataParsed }) {
  const [files, setFiles]       = useState({ fc: null, fw: null, cc: null });
  const [parsed, setParsed]     = useState({ fc: null, fw: null, cc: null });
  const [dragging, setDragging] = useState(false);
  const [status, setStatus]     = useState('');
  const [loading, setLoading]   = useState(false);

  const FILE_DEFS = [
    { key: 'fc', label: 'Feedstock Compositions', hint: 'precursor_name + element columns' },
    { key: 'fw', label: 'Feedstock Weights',       hint: 'cast_ID + feedstock weight columns' },
    { key: 'cc', label: 'Cast Compositions',       hint: 'cast_ID + element % columns' },
  ];

  const readAndSet = useCallback(async (key, file) => {
    if (!file?.name?.endsWith('.csv')) return;
    const text = await window.readFileText(file);
    setFiles(prev => ({ ...prev, [key]: file.name }));
    setParsed(prev => ({ ...prev, [key]: text }));
  }, []);

  const pickFile = key => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.csv';
    i.onchange = e => readAndSet(key, e.target.files[0]);
    i.click();
  };

  const handleDrop = useCallback(async e => {
    e.preventDefault(); setDragging(false);
    const dropped = [...e.dataTransfer.files].filter(f => f.name.endsWith('.csv'));
    const keys = ['fc', 'fw', 'cc'];
    for (let i = 0; i < Math.min(dropped.length, 3); i++) await readAndSet(keys[i], dropped[i]);
  }, [readAndSet]);

  const allReady = parsed.fc && parsed.fw && parsed.cc;

  const doImport = async () => {
    setLoading(true); setStatus('Parsing…');
    try {
      const feedstocks = window.parseFeedstockCompositions(parsed.fc);
      const wMap       = window.parseFeedstockWeights(parsed.fw);
      const cMap       = window.parseCastCompositions(parsed.cc);
      const data = window.buildAppData(feedstocks, wMap, cMap);
      const missing = data.missingFeedstocks?.length
        ? ` · ⚠ ${data.missingFeedstocks.length} unmatched feedstock(s): ${data.missingFeedstocks.join(', ')}`
        : '';
      setStatus(`✓ ${data.feedstocks.length} feedstocks · ${data.casts.length} casts · ${data.elements.length} elements${missing}`);
      onDataParsed(data);
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    }
    setLoading(false);
  };

  return (
    <div style={{ maxWidth: 640, margin: '40px auto', padding: '0 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <h2 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text)', margin: 0 }}>Import Data</h2>
        <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6 }}>Load three CSV files. Drag and drop onto the zone, or browse individually.</p>
      </div>
      {/* Drop zone */}
      <div onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={handleDrop}
        style={{ border: `2px dashed ${dragging ? 'var(--accent)' : 'var(--border)'}`, borderRadius: 12, padding: '28px 24px', textAlign: 'center', background: dragging ? 'var(--accent-dim)' : 'var(--surface)', transition: 'all 0.15s' }}>
        <div style={{ fontSize: 28, marginBottom: 8 }}>📂</div>
        <div style={{ fontSize: 13, fontWeight: 600, color: dragging ? 'var(--accent)' : 'var(--text)' }}>{dragging ? 'Drop CSV files here' : 'Drag CSV files here'}</div>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>Drop up to 3 CSVs — assigned: Feedstock Compositions, Weights, Cast Compositions</div>
      </div>
      {FILE_DEFS.map(({ key, label, hint }) => {
        const loaded = dataLoaded || !!files[key];
        return (
          <div key={key} style={{ padding: '14px 16px', borderRadius: 10, border: `1px solid ${loaded ? '#4ade8040' : 'var(--border)'}`, background: loaded ? 'rgba(74,222,128,0.04)' : 'var(--surface)', display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 36, height: 36, borderRadius: 8, background: loaded ? 'rgba(74,222,128,0.15)' : 'var(--surface2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>{loaded ? '✓' : '📄'}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{label}</div>
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>{files[key] || hint}</div>
            </div>
            <button onClick={() => pickFile(key)} style={{ padding: '6px 14px', borderRadius: 6, fontSize: 12, fontWeight: 500, cursor: 'pointer', border: `1px solid ${loaded ? '#4ade8040' : 'var(--border)'}`, background: loaded ? 'rgba(74,222,128,0.10)' : 'var(--surface2)', color: loaded ? '#4ade80' : 'var(--muted)' }}>
              {loaded ? 'Loaded' : 'Browse…'}
            </button>
          </div>
        );
      })}
      {!dataLoaded && (
        <button onClick={doImport} disabled={!allReady || loading} style={{ padding: '11px 0', borderRadius: 8, background: allReady ? 'var(--accent)' : 'var(--surface2)', color: allReady ? '#0f172a' : 'var(--muted)', border: `1px solid ${allReady ? 'var(--accent)' : 'var(--border)'}`, fontSize: 13, fontWeight: 700, cursor: allReady ? 'pointer' : 'default', opacity: loading ? 0.7 : 1, transition: 'all 0.15s' }}>
          {loading ? 'Importing…' : allReady ? 'Import All' : 'Select all 3 files to import'}
        </button>
      )}
      {status && (
        <div style={{ padding: '14px 18px', borderRadius: 10, background: dataLoaded ? 'rgba(45,212,191,0.08)' : 'rgba(248,113,113,0.08)', border: `1px solid ${dataLoaded ? 'var(--accent)' : '#f87171'}` }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: dataLoaded ? 'var(--accent)' : '#f87171' }}>{status}</div>
          {dataLoaded && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>Head to Analysis to calculate recovery rates.</div>}
        </div>
      )}
      {dataLoaded && !status && (
        <div style={{ padding: '14px 18px', borderRadius: 10, background: 'rgba(45,212,191,0.08)', border: '1px solid var(--accent)' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--accent)' }}>
            {appData.feedstocks.length} feedstocks · {appData.casts.length} casts · {appData.elements.length} elements
          </div>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>Head to Analysis to calculate recovery rates.</div>
        </div>
      )}
    </div>
  );
}

/* ── Tweaks panel ─────────────────────────────────────────────────────── */
function TweaksPanel({ visible, values, onChange }) {
  if (!visible) return null;
  return (
    <div style={{ position: 'fixed', bottom: 20, right: 20, zIndex: 1000, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 18px', minWidth: 240, boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: 14 }}>Tweaks</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 6 }}>Analysis Layout</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {[{ v: 'focused', label: 'Focused' }, { v: 'balanced', label: 'Balanced' }].map(({ v, label }) => (
              <button key={v} onClick={() => onChange('analysisLayout', v)} style={{ flex: 1, padding: '5px 0', borderRadius: 6, fontSize: 11, fontWeight: 500, cursor: 'pointer', border: `1px solid ${values.analysisLayout === v ? 'var(--accent)' : 'var(--border)'}`, background: values.analysisLayout === v ? 'var(--accent-dim)' : 'var(--surface2)', color: values.analysisLayout === v ? 'var(--accent)' : 'var(--muted)' }}>{label}</button>
            ))}
          </div>
        </div>
        <div>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 6 }}>Accent Colour</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {Object.entries(ACCENT_MAP).map(([v, color]) => (
              <button key={v} onClick={() => onChange('accent', v)} title={v} style={{ width: 28, height: 28, borderRadius: '50%', border: `2px solid ${values.accent === v ? 'white' : 'transparent'}`, background: color, cursor: 'pointer', boxShadow: values.accent === v ? `0 0 0 1px ${color}` : 'none' }} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Root App ─────────────────────────────────────────────────────────── */
function App() {
  const [tab, setTab]         = useState('analysis');
  const [tweaksVisible, setTweaksVisible] = useState(false);
  const [tweaks, setTweaks]   = useState(window.__TWEAK_VALUES__ || { analysisLayout: 'balanced', accent: 'orange' });
  const [routesOpen, setRoutesOpen] = useState(false);

  // App data — starts with mock, replaced by real CSV import
  const [appData, setAppData] = useState({ feedstocks: FEEDSTOCKS, casts: MOCK_CASTS, elements: ELEMENTS });
  const [dataLoaded, setDataLoaded] = useState(false);

  // Analysis state (lifted for routes)
  const [castSel, setCastSel] = useState(() => mkCastSel(MOCK_CASTS, ELEMENTS));
  const [fsSel,   setFsSel]   = useState(() => { try { return JSON.parse(localStorage.getItem('oc2_fsSel') || 'null') || mkFsSel(FEEDSTOCKS); } catch { return mkFsSel(FEEDSTOCKS); } });
  const [elCfg,   setElCfg]   = useState(() => mkElCfg(ELEMENTS));
  const [elOpts,  setElOpts]  = useState({});
  const [totalWt, setTotalWt] = useState(155);
  const [calcResult, setCalcResult] = useState(null);

  // Routes
  const [routes, setRoutes]           = useState(() => { try { return JSON.parse(localStorage.getItem('oc2_routes') || '[]'); } catch { return []; } });
  const [activeRouteId, setActiveRouteId] = useState(() => localStorage.getItem('oc2_active') || null);

  useEffect(() => { localStorage.setItem('oc2_fsSel', JSON.stringify(fsSel)); }, [fsSel]);

  const persist = (r, id) => { localStorage.setItem('oc2_routes', JSON.stringify(r)); if (id !== undefined) localStorage.setItem('oc2_active', id || ''); };

  const saveRoute   = (name, desc) => { const now = new Date().toISOString(); const route = { id: Date.now().toString(), name, description: desc, createdAt: now, updatedAt: now, state: { castSel, fsSel, elCfg, elOpts, totalWt, appData: { feedstocks: appData.feedstocks, casts: appData.casts, elements: appData.elements } } }; const next = [...routes, route]; setRoutes(next); setActiveRouteId(route.id); persist(next, route.id); };
  const loadRoute   = r => {
    if (r.state.appData) {
      setAppData(r.state.appData);
      setDataLoaded(true);
    }
    const d = r.state.appData || appData;
    setCastSel(r.state.castSel || mkCastSel(d.casts, d.elements));
    setFsSel(r.state.fsSel || mkFsSel(d.feedstocks));
    setElCfg(r.state.elCfg || mkElCfg(d.elements));
    setElOpts(r.state.elOpts || {});
    setTotalWt(r.state.totalWt || 155);
    setCalcResult(null);
    setActiveRouteId(r.id);
    persist(routes, r.id);
  };
  const deleteRoute = id => { const next = routes.filter(r => r.id !== id); setRoutes(next); const a = activeRouteId === id ? null : activeRouteId; setActiveRouteId(a); persist(next, a); };
  const updateRoute = id => { const now = new Date().toISOString(); const next = routes.map(r => r.id === id ? { ...r, updatedAt: now, state: { castSel, fsSel, elCfg, elOpts, totalWt, appData: { feedstocks: appData.feedstocks, casts: appData.casts, elements: appData.elements } } } : r); setRoutes(next); persist(next, activeRouteId); };
  const renameRoute = (id, name) => { const next = routes.map(r => r.id === id ? { ...r, name, updatedAt: new Date().toISOString() } : r); setRoutes(next); persist(next, activeRouteId); };

  const onDataParsed = useCallback(data => {
    setAppData(data);
    setDataLoaded(true);
    setCastSel(mkCastSel(data.casts, data.elements));
    setFsSel(mkFsSel(data.feedstocks));
    setElCfg(mkElCfg(data.elements));
    setElOpts({});
    setCalcResult(null);
  }, []);

  const recoveryRates = useMemo(() => deriveRates(castSel, appData.casts, appData.elements, elOpts), [castSel, appData, elOpts]);
  const activeRouteName = useMemo(() => routes.find(r => r.id === activeRouteId)?.name || null, [routes, activeRouteId]);
  const accentColor = ACCENT_MAP[tweaks.accent] || '#2dd4bf';

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', accentColor);
    document.documentElement.style.setProperty('--accent-dim', `${accentColor}18`);
  }, [accentColor]);

  /* ── Startup: restore active route OR fetch real CSV defaults ─────────── */
  useEffect(() => {
    const activeRoute = routes.find(r => r.id === activeRouteId);
    if (activeRoute) {
      // Re-apply the saved route so state matches what localStorage says is active
      loadRoute(activeRoute);
      return;
    }
    // No saved route — try loading the real uploaded CSVs as defaults
    (async () => {
      try {
        const [fcText, fwText, ccText] = await Promise.all([
          fetch('uploads/feedstock_compositions.csv').then(r => r.text()),
          fetch('uploads/feedstock_weights.csv').then(r => r.text()),
          fetch('uploads/cast_compositions_Ta_corrections.csv').then(r => r.text()),
        ]);
        const feedstocks = window.parseFeedstockCompositions(fcText);
        const wMap       = window.parseFeedstockWeights(fwText);
        const cMap       = window.parseCastCompositions(ccText);
        const data       = window.buildAppData(feedstocks, wMap, cMap);
        onDataParsed(data);
      } catch (e) {
        console.warn('Default CSV load failed — using synthetic data.', e);
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = e => {
      if (e.data?.type === '__activate_edit_mode')   setTweaksVisible(true);
      if (e.data?.type === '__deactivate_edit_mode') setTweaksVisible(false);
    };
    window.addEventListener('message', handler);
    window.parent.postMessage({ type: '__edit_mode_available' }, '*');
    return () => window.removeEventListener('message', handler);
  }, []);

  const changeTweak = (k, v) => { const next = { ...tweaks, [k]: v }; setTweaks(next); window.parent.postMessage({ type: '__edit_mode_set_keys', edits: next }, '*'); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden', background: 'var(--bg)', color: 'var(--text)', fontFamily: 'var(--font)' }}>
      <TopNav active={tab} onSelect={setTab} dataLoaded={dataLoaded} onOpenRoutes={() => setRoutesOpen(true)} activeRouteName={activeRouteName} />
      <div style={{ flex: 1, overflow: 'hidden' }}>
        {tab === 'data'        && <DataTab appData={appData} dataLoaded={dataLoaded} onDataParsed={onDataParsed} />}
        {tab === 'analysis'    && <AnalysisTab layout={tweaks.analysisLayout} accentColor={accentColor} castSel={castSel} setCastSel={setCastSel} casts={appData.casts} elements={appData.elements} elOpts={elOpts} setElOpts={setElOpts} />}
        {tab === 'calc'        && <CalcTab feedstocks={appData.feedstocks} elements={appData.elements} fsSel={fsSel} setFsSel={setFsSel} elCfg={elCfg} setElCfg={setElCfg} totalWt={totalWt} setTotalWt={setTotalWt} calcResult={calcResult} setCalcResult={setCalcResult} recoveryRates={recoveryRates} />}
        {tab === 'sensitivity' && <SensitivityTab calcResult={calcResult} feedstocks={appData.feedstocks} elements={appData.elements} recoveryRates={recoveryRates} elCfg={elCfg} accentColor={accentColor} />}
      </div>
      <TweaksPanel visible={tweaksVisible} values={tweaks} onChange={changeTweak} />
      <RouteManager visible={routesOpen} onClose={() => setRoutesOpen(false)} routes={routes} activeRouteId={activeRouteId} onSave={saveRoute} onLoad={loadRoute} onUpdate={updateRoute} onDelete={deleteRoute} onRename={renameRoute} />
    </div>
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
