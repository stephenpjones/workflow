// CalcTab — Features: batch builder (6), uncertainty CI (2), result history (4)
// Props: feedstocks, elements, fsSel, setFsSel, elCfg, setElCfg, totalWt, setTotalWt,
//        calcResult, setCalcResult, recoveryRates
const { useState, useCallback, useMemo, useRef } = React;

/* ── Export helpers ───────────────────────────────────────────────────── */
function dlBlob(blob, name) { const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = name; a.click(); URL.revokeObjectURL(u); }

function doExportCSV(result, feedstocks, recoveryRates) {
  const lines = ['Feedstock,Weight (g)'];
  for (const [id, w] of Object.entries(result.weights)) {
    if (w > 0) { const fs = feedstocks.find(f => f.id === id); lines.push(`"${fs?.name || id}",${w.toFixed(2)}`); }
  }
  lines.push('', 'Element,Predicted %,Target %,CI Low %,CI High %');
  for (const [el, pct] of Object.entries(result.predictedComp)) {
    if (pct > 0.001) {
      const ci = result.compCI?.[el];
      lines.push(`${el},${pct.toFixed(4)},${result.targets?.[el] ?? ''},${ci ? ci.lo.toFixed(4) : ''},${ci ? ci.hi.toFixed(4) : ''}`);
    }
  }
  lines.push('', 'Element,Recovery Rate,R²,Intercept');
  for (const [el, r] of Object.entries(recoveryRates)) {
    if (r) lines.push(`${el},${(r.slope*100).toFixed(3)}%,${r.r2.toFixed(4)},${r.intercept.toFixed(5)}`);
  }
  dlBlob(new Blob([lines.join('\n')], { type: 'text/csv' }), 'opticomp-result.csv');
}

function doExportXLSX(result, feedstocks, recoveryRates) {
  if (typeof XLSX === 'undefined') { alert('Excel library not loaded.'); return; }
  const wb = XLSX.utils.book_new();
  const wsW = [['Feedstock', 'Weight (g)']];
  for (const [id, w] of Object.entries(result.weights)) {
    if (w > 0) { const fs = feedstocks.find(f => f.id === id); wsW.push([fs?.name || id, w]); }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(wsW), 'Feedstock Weights');
  const wsC = [['Element', 'Predicted %', 'Target %', 'CI Low %', 'CI High %']];
  for (const [el, pct] of Object.entries(result.predictedComp)) {
    if (pct > 0.001) {
      const ci = result.compCI?.[el];
      wsC.push([el, pct, result.targets?.[el] ?? '', ci?.lo ?? '', ci?.hi ?? '']);
    }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(wsC), 'Predicted Composition');
  const wsR = [['Element', 'Recovery Rate', 'Slope', 'Intercept', 'R²', 'Quality']];
  for (const [el, r] of Object.entries(recoveryRates)) {
    if (r) wsR.push([el, `${(r.slope*100).toFixed(3)}%`, r.slope, r.intercept, r.r2, r.r2 > 0.85 ? 'Good' : r.r2 > 0.6 ? 'Moderate' : 'Poor']);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(wsR), 'Recovery Rates');
  XLSX.writeFile(wb, 'opticomp-result.xlsx');
}

/* ── Feature 2: compute per-element 95% CI on predicted composition ───── */
function buildCompCI(predictedComp, mIn, totalOut, recoveryRates) {
  if (!mIn || !totalOut || totalOut < 1e-9) return {};
  const ci = {};
  for (const [el, pct] of Object.entries(predictedComp)) {
    if (pct < 0.001) continue;
    const rate = recoveryRates[el];
    const mInEl = mIn[el] || 0;
    if (!rate || mInEl < 1e-9) continue;
    // Use computeRegressionCI at the exact input mass point
    const pts = window.computeRegressionCI(rate, mInEl, mInEl, 1);
    if (!pts || pts.length === 0) continue;
    const { yLow, yHigh } = pts[0];
    const lo = Math.max(0, yLow) / totalOut * 100;
    const hi = Math.max(0, yHigh) / totalOut * 100;
    ci[el] = { lo, hi, margin: (hi - lo) / 2 };
  }
  return ci;
}

/* ── Small shared components ──────────────────────────────────────────── */
function PanelHeader({ title, sub }) {
  return (
    <div style={{ padding: '13px 14px 10px', borderBottom: '1px solid var(--border)', flexShrink: 0 }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)' }}>{title}</div>
      {sub && <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 1 }}>{sub}</div>}
    </div>
  );
}

function RecoveryBadge({ rate }) {
  if (!rate) return <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 4, background: '#1e293b', color: '#475569', border: '1px solid #334155' }}>Default</span>;
  const color = rate.r2 > 0.85 ? '#4ade80' : rate.r2 > 0.60 ? '#facc15' : '#f87171';
  return <span style={{ fontSize: 10, padding: '1px 7px', borderRadius: 4, background: `${color}18`, color, border: `1px solid ${color}50`, fontVariantNumeric: 'tabular-nums' }}>{(rate.slope * 100).toFixed(1)}% · R²{rate.r2.toFixed(2)}</span>;
}

/* ── Feedstock panel ──────────────────────────────────────────────────── */
function FeedstockPanel({ feedstocks, fsSel, setFsSel }) {
  const toggle = id => setFsSel(prev => ({ ...prev, [id]: { ...prev[id], on: !prev[id]?.on } }));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minWidth: 0 }}>
      <PanelHeader title="Feedstocks" sub="Select + weight bounds" />
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {feedstocks.map(fs => {
          const on = fsSel[fs.id]?.on || false;
          return (
            <div key={fs.id} style={{ padding: '9px 14px', borderBottom: '1px solid var(--border)', background: on ? 'var(--accent-dim)' : 'transparent', transition: 'background 0.12s' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: 'pointer' }}>
                <input type="checkbox" checked={on} onChange={() => toggle(fs.id)} style={{ accentColor: 'var(--accent)', width: 14, height: 14, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: on ? 'var(--text)' : 'var(--muted)' }}>{fs.name}</div>
                  <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 1 }}>
                    {Object.entries(fs.composition).slice(0, 4).map(([el, p]) => `${el} ${p}%`).join(' · ')}{Object.keys(fs.composition).length > 4 ? ' …' : ''}
                  </div>
                </div>
              </label>
              {on && (
                <div style={{ display: 'flex', gap: 10, marginTop: 7, paddingLeft: 23 }}>
                  {['min', 'max'].map(k => (
                    <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--muted)' }}>
                      <span style={{ textTransform: 'uppercase', fontSize: 9 }}>{k}</span>
                      <input type="number" defaultValue={k === 'min' ? 0 : 150}
                        onChange={e => setFsSel(prev => ({ ...prev, [fs.id]: { ...prev[fs.id], [k]: parseFloat(e.target.value) } }))}
                        style={{ width: 56, padding: '2px 6px', borderRadius: 4, fontSize: 11, background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                      <span style={{ fontSize: 10 }}>g</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {!feedstocks.length && <div style={{ padding: 24, color: 'var(--muted)', fontSize: 12 }}>Import data first.</div>}
      </div>
    </div>
  );
}

/* ── Element panel ────────────────────────────────────────────────────── */
function ElementPanel({ elements, elCfg, setElCfg, recoveryRates }) {
  const update = (el, k, v) => setElCfg(prev => ({ ...prev, [el]: { ...prev[el], [k]: v } }));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minWidth: 0 }}>
      <PanelHeader title="Element Targets" sub="Type, target %, recovery status" />
      <div style={{ flex: 1, overflowY: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ background: 'var(--surface2)' }}>
              {['El', 'Type', 'Target %', 'Max %', 'Recovery'].map(h => (
                <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontSize: 10, fontWeight: 700, letterSpacing: '0.07em', textTransform: 'uppercase', color: 'var(--muted)', borderBottom: '1px solid var(--border)' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {elements.map((el, i) => {
              const cfg = elCfg[el] || { type: 'ignore', targetValue: '', maxValue: '' };
              return (
                <tr key={el} style={{ borderBottom: '1px solid var(--border)', background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)' }}>
                  <td style={{ padding: '8px 10px', fontWeight: 700, color: 'var(--text)', fontSize: 14 }}>{el}</td>
                  <td style={{ padding: '6px 10px' }}>
                    <select value={cfg.type} onChange={e => update(el, 'type', e.target.value)} style={{ background: 'var(--surface2)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 4, padding: '3px 5px', fontSize: 11, cursor: 'pointer' }}>
                      <option value="ignore">Ignore</option><option value="target">Target</option><option value="residual">Residual</option>
                    </select>
                  </td>
                  <td style={{ padding: '6px 10px' }}>
                    {cfg.type === 'target' && <input type="number" value={cfg.targetValue} onChange={e => update(el, 'targetValue', e.target.value)} placeholder="0.00" style={{ width: 58, padding: '3px 5px', borderRadius: 4, fontSize: 11, background: 'var(--surface2)', border: '1px solid var(--accent)', color: 'var(--text)' }} />}
                  </td>
                  <td style={{ padding: '6px 10px' }}>
                    {(cfg.type === 'target' || cfg.type === 'residual') && (
                      <input type="number" value={cfg.maxValue} onChange={e => update(el, 'maxValue', e.target.value)} placeholder="—" style={{ width: 58, padding: '3px 5px', borderRadius: 4, fontSize: 11, background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                    )}
                  </td>
                  <td style={{ padding: '6px 10px' }}><RecoveryBadge rate={recoveryRates[el]} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Feature 6 — In-app Batch Job Builder
═══════════════════════════════════════════════════════════════════════ */
const mkJobElCfg = elements => Object.fromEntries(elements.map(el => [el, { type: 'ignore', targetValue: '', maxValue: '' }]));

function JobEditor({ job, elements, onUpdate }) {
  const setField = (el, k, v) =>
    onUpdate(job.id, { ...job, elCfg: { ...job.elCfg, [el]: { ...(job.elCfg[el] || {}), [k]: v } } });

  return (
    <div style={{ padding: '10px 14px 14px', background: 'rgba(0,0,0,0.15)', borderBottom: '1px solid var(--border)' }}>
      <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--muted)', marginBottom: 10 }}>
        <span>Total weight:</span>
        <input type="number" value={job.totalWeight}
          onChange={e => onUpdate(job.id, { ...job, totalWeight: +e.target.value })}
          style={{ width: 72, padding: '3px 7px', borderRadius: 4, fontSize: 11, background: 'var(--surface2)', border: '1px solid var(--accent)', color: 'var(--text)' }} />
        <span>g</span>
      </label>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
        <thead>
          <tr style={{ background: 'var(--surface2)' }}>
            {['El', 'Type', 'Target %', 'Max %'].map(h => (
              <th key={h} style={{ padding: '5px 8px', textAlign: 'left', fontSize: 9, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', borderBottom: '1px solid var(--border)' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {elements.map(el => {
            const cfg = job.elCfg?.[el] || { type: 'ignore', targetValue: '', maxValue: '' };
            return (
              <tr key={el} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                <td style={{ padding: '4px 8px', fontWeight: 700, color: 'var(--text)', width: 32 }}>{el}</td>
                <td style={{ padding: '3px 8px' }}>
                  <select value={cfg.type} onChange={e => setField(el, 'type', e.target.value)}
                    style={{ background: 'var(--surface2)', color: 'var(--text)', border: '1px solid var(--border)', borderRadius: 3, padding: '2px 4px', fontSize: 10, cursor: 'pointer' }}>
                    <option value="ignore">Ignore</option>
                    <option value="target">Target</option>
                    <option value="residual">Residual</option>
                  </select>
                </td>
                <td style={{ padding: '3px 8px' }}>
                  {cfg.type === 'target' && (
                    <input type="number" value={cfg.targetValue} onChange={e => setField(el, 'targetValue', e.target.value)}
                      placeholder="0.00" style={{ width: 54, padding: '2px 5px', borderRadius: 3, fontSize: 10, background: 'var(--surface2)', border: '1px solid var(--accent)', color: 'var(--text)' }} />
                  )}
                </td>
                <td style={{ padding: '3px 8px' }}>
                  {(cfg.type === 'target' || cfg.type === 'residual') && (
                    <input type="number" value={cfg.maxValue} onChange={e => setField(el, 'maxValue', e.target.value)}
                      placeholder="—" style={{ width: 54, padding: '2px 5px', borderRadius: 3, fontSize: 10, background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function JobRow({ job, isExpanded, onToggle, onDelete, result }) {
  const targets = Object.entries(job.elCfg || {})
    .filter(([, c]) => c.type === 'target' && c.targetValue !== '')
    .map(([el, c]) => `${el} ${c.targetValue}%`);
  const stColor = result?.status === 'done' ? '#4ade80' : result?.status === 'error' ? '#f87171' : 'var(--muted)';
  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <div onClick={onToggle} style={{ padding: '9px 14px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', background: isExpanded ? 'rgba(255,255,255,0.025)' : 'transparent', userSelect: 'none' }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text)', minWidth: 52, fontVariantNumeric: 'tabular-nums' }}>{job.label}</span>
        <span style={{ fontSize: 10, color: 'var(--muted)', flexShrink: 0 }}>{job.totalWeight}g</span>
        <span style={{ flex: 1, fontSize: 10, color: 'var(--muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {targets.length ? targets.join(' · ') : <em>No targets</em>}
        </span>
        {result && (
          <span style={{ fontSize: 10, color: stColor, fontWeight: 600, flexShrink: 0 }}>
            {result.status === 'done' ? `✓ ${result.rmse?.toFixed(3)}%` : result.status === 'error' ? '✕ Err' : ''}
          </span>
        )}
        <button onClick={e => { e.stopPropagation(); onDelete(); }}
          style={{ width: 18, height: 18, borderRadius: 3, background: 'transparent', border: 'none', color: '#f8717170', cursor: 'pointer', fontSize: 14, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, padding: 0 }}>×</button>
        <span style={{ fontSize: 9, color: 'var(--muted)', flexShrink: 0 }}>{isExpanded ? '▲' : '▼'}</span>
      </div>
    </div>
  );
}

function BatchMode({ feedstocks, fsSel, recoveryRates, elements }) {
  const [jobs, setJobs]               = useState([]);
  const [results, setResults]         = useState([]);
  const [running, setRunning]         = useState(false);
  const [expandedId, setExpandedId]   = useState(null);
  const jobCounter                    = useRef(1);

  const addJob = () => {
    const id    = `job_${Date.now()}`;
    const label = `Job-${jobCounter.current++}`;
    setJobs(prev => [...prev, { id, label, totalWeight: 155, elCfg: mkJobElCfg(elements) }]);
    setExpandedId(id);
  };

  const updateJob = (id, updated) => setJobs(prev => prev.map(j => j.id === id ? updated : j));
  const deleteJob = id => { setJobs(prev => prev.filter(j => j.id !== id)); setResults(prev => prev.filter(r => r.id !== id)); if (expandedId === id) setExpandedId(null); };
  const toggleExpand = id => setExpandedId(prev => prev === id ? null : id);

  const importCSV = () => {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.csv';
    input.onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const text = await window.readFileText(f);
      const parsed = window.parseBatchCSV(text);
      setJobs(parsed); setResults([]); setExpandedId(null);
      jobCounter.current = parsed.length + 1;
    };
    input.click();
  };

  const runAll = async () => {
    if (!jobs.length) return;
    const active = feedstocks.filter(fs => fsSel[fs.id]?.on);
    if (!active.length) { alert('Select at least one feedstock first.'); return; }
    setRunning(true);
    const res = [];
    for (const job of jobs) {
      try {
        const elCfgForJob = Object.fromEntries(elements.map(el => [el, job.elCfg?.[el] || { type: 'ignore', targetValue: '', maxValue: '' }]));
        const r = window.runOptimization(active, fsSel, elCfgForJob, job.totalWeight, recoveryRates);
        res.push({ id: job.id, status: 'done', result: r, rmse: r?.rmse });
      } catch (err) {
        res.push({ id: job.id, status: 'error', error: String(err) });
      }
    }
    setResults(res);
    setRunning(false);
  };

  const exportBatchXLSX = () => {
    if (!results.length || typeof XLSX === 'undefined') return;
    const wb  = XLSX.utils.book_new();
    const ws  = [['Job', 'Status', 'Weight (g)', 'RMSE (%)', ...feedstocks.map(f => f.name + ' (g)')]];
    for (const r of results) {
      const job = jobs.find(j => j.id === r.id);
      ws.push([job?.label || r.id, r.status, job?.totalWeight, r.rmse?.toFixed(4) ?? '', ...feedstocks.map(f => r.result?.weights[f.id]?.toFixed(2) ?? '')]);
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ws), 'Batch Results');
    XLSX.writeFile(wb, 'opticomp-batch.xlsx');
  };

  const doneCount  = results.filter(r => r.status === 'done').length;
  const errorCount = results.filter(r => r.status === 'error').length;

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Toolbar */}
      <div style={{ display: 'flex', gap: 6, padding: '10px 14px', borderBottom: '1px solid var(--border)', flexShrink: 0, flexWrap: 'wrap', rowGap: 6 }}>
        <button onClick={addJob} style={{ padding: '6px 12px', borderRadius: 6, background: 'var(--surface2)', color: 'var(--text)', border: '1px solid var(--border)', fontSize: 12, cursor: 'pointer', fontWeight: 500 }}>+ Add Job</button>
        <button onClick={importCSV} style={{ padding: '6px 12px', borderRadius: 6, background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--border)', fontSize: 12, cursor: 'pointer' }}>📂 Import CSV</button>
        {jobs.length > 0 && (
          <button onClick={runAll} disabled={running} style={{ padding: '6px 12px', borderRadius: 6, background: 'var(--accent)', color: '#0f172a', border: 'none', fontSize: 12, fontWeight: 700, cursor: 'pointer', opacity: running ? 0.7 : 1, marginLeft: 'auto' }}>
            {running ? 'Running…' : `▶ Run ${jobs.length} Job${jobs.length > 1 ? 's' : ''}`}
          </button>
        )}
        {results.length > 0 && (
          <button onClick={exportBatchXLSX} style={{ padding: '6px 12px', borderRadius: 6, background: 'var(--accent-dim)', color: 'var(--accent)', border: '1px solid var(--accent)', fontSize: 12, cursor: 'pointer', fontWeight: 600 }}>Export Excel</button>
        )}
      </div>

      {/* Status bar */}
      {results.length > 0 && (
        <div style={{ padding: '6px 14px', borderBottom: '1px solid var(--border)', fontSize: 11, color: 'var(--muted)', display: 'flex', gap: 12, flexShrink: 0 }}>
          {doneCount > 0  && <span style={{ color: '#4ade80' }}>✓ {doneCount} done</span>}
          {errorCount > 0 && <span style={{ color: '#f87171' }}>✕ {errorCount} error{errorCount > 1 ? 's' : ''}</span>}
        </div>
      )}

      {/* Job list */}
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {jobs.length === 0 && (
          <div style={{ padding: '32px 20px', textAlign: 'center', color: 'var(--muted)', fontSize: 12, lineHeight: 1.7 }}>
            No jobs yet.<br />Click <strong style={{ color: 'var(--text)' }}>+ Add Job</strong> to build one in-app,<br />or <strong style={{ color: 'var(--text)' }}>📂 Import CSV</strong> to load from file.
            <div style={{ marginTop: 10, fontSize: 10, color: '#334155' }}>CSV columns: Job_ID · Element · Type · Target_Value · Max_Value · Total_Weight</div>
          </div>
        )}
        {jobs.map(job => {
          const result = results.find(r => r.id === job.id);
          const isExp  = expandedId === job.id;
          return (
            <React.Fragment key={job.id}>
              <JobRow job={job} isExpanded={isExp} onToggle={() => toggleExpand(job.id)} onDelete={() => deleteJob(job.id)} result={result} />
              {isExp && <JobEditor job={job} elements={elements} onUpdate={updateJob} />}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Feature 4 — Result History (stored in CalcTab, passed to SingleMode)
═══════════════════════════════════════════════════════════════════════ */
function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60)  return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

function HistoryPanel({ history, onRestore, onClear }) {
  if (!history.length) return null;
  return (
    <div style={{ borderTop: '1px solid var(--border)', flexShrink: 0 }}>
      <div style={{ padding: '8px 14px 6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)' }}>History ({history.length})</span>
        <button onClick={onClear} style={{ fontSize: 10, color: 'var(--muted)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>Clear</button>
      </div>
      <div style={{ overflowX: 'auto' }}>
        {history.map(entry => (
          <div key={entry.id} onClick={() => onRestore(entry)} title="Restore this result"
            style={{ padding: '7px 14px', display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', borderBottom: '1px solid var(--border)', transition: 'background 0.1s' }}
            onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.025)'}
            onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
            <span style={{ fontSize: 10, color: 'var(--muted)', flexShrink: 0 }}>{timeAgo(entry.ts)}</span>
            <span style={{ flex: 1, fontSize: 11, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry.label}</span>
            <span style={{ fontSize: 10, color: entry.rmse < 0.5 ? '#4ade80' : entry.rmse < 2 ? '#facc15' : '#f87171', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
              {entry.rmse != null ? `${entry.rmse.toFixed(3)}%` : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Single mode ──────────────────────────────────────────────────────── */
function SingleMode({ feedstocks, fsSel, elCfg, totalWt, setTotalWt, calcResult, setCalcResult, recoveryRates, elements }) {
  const [history, setHistory] = useState([]);

  const buildLabel = cfg => {
    const targets = Object.entries(cfg).filter(([, c]) => c.type === 'target' && c.targetValue !== '').map(([el, c]) => `${el} ${c.targetValue}%`).slice(0, 3);
    return targets.join(', ') || 'Custom';
  };

  const run = () => {
    const active = feedstocks.filter(fs => fsSel[fs.id]?.on);
    if (!active.length) { alert('Select at least one feedstock.'); return; }
    const r = window.runOptimization(active, fsSel, elCfg, totalWt, recoveryRates);
    if (r) {
      const targets = {};
      for (const [el, cfg] of Object.entries(elCfg)) if (cfg.type === 'target' && cfg.targetValue !== '') targets[el] = parseFloat(cfg.targetValue);
      r.targets  = targets;
      /* Feature 2: attach composition CI */
      r.compCI   = buildCompCI(r.predictedComp, r.mIn, r.totalOut, recoveryRates);
    }
    setCalcResult(r);
    if (r) {
      const entry = { id: Date.now(), ts: Date.now(), label: buildLabel(elCfg), rmse: r.rmse, result: r };
      setHistory(prev => [entry, ...prev.slice(0, 9)]);
    }
  };

  const restore = entry => setCalcResult(entry.result);

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ overflowY: 'auto', flex: 1, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Controls */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label style={{ fontSize: 11, color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ minWidth: 90 }}>Total weight</span>
            <input type="number" value={totalWt} onChange={e => setTotalWt(+e.target.value)} style={{ width: 80, padding: '5px 8px', borderRadius: 5, background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: 13 }} />
            <span style={{ color: 'var(--muted)', fontSize: 11 }}>g</span>
          </label>
          <button onClick={run} style={{ background: 'var(--accent)', color: '#0f172a', border: 'none', borderRadius: 7, padding: '10px 0', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>▶ Calculate</button>
        </div>

        {calcResult && (
          <>
            {/* Export + RMSE */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)' }}>Results</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => doExportCSV(calcResult, feedstocks, recoveryRates)} style={{ fontSize: 10, padding: '3px 8px', borderRadius: 5, background: 'var(--surface2)', color: 'var(--muted)', border: '1px solid var(--border)', cursor: 'pointer' }}>CSV</button>
                <button onClick={() => doExportXLSX(calcResult, feedstocks, recoveryRates)} style={{ fontSize: 10, padding: '3px 8px', borderRadius: 5, background: 'var(--accent-dim)', color: 'var(--accent)', border: '1px solid var(--accent)', cursor: 'pointer' }}>Excel</button>
              </div>
            </div>
            {calcResult.rmse != null && (
              <div style={{ fontSize: 11, color: calcResult.rmse < 0.5 ? '#4ade80' : calcResult.rmse < 2 ? '#facc15' : '#f87171', fontWeight: 600 }}>
                RMSE: {calcResult.rmse.toFixed(4)}% — {calcResult.rmse < 0.5 ? 'Excellent fit' : calcResult.rmse < 2 ? 'Good fit' : 'Check targets / recovery rates'}
              </div>
            )}

            {/* Feedstock weights */}
            {Object.entries(calcResult.weights).filter(([, w]) => w > 0).map(([id, w]) => {
              const fs  = feedstocks.find(f => f.id === id);
              const pct = (w / totalWt * 100).toFixed(1);
              return (
                <div key={id} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                    <span style={{ color: 'var(--text)' }}>{fs?.name || id}</span>
                    <span style={{ color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>{w.toFixed(1)} g</span>
                  </div>
                  <div style={{ height: 4, borderRadius: 2, background: 'var(--surface3)', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: 'var(--accent)', borderRadius: 2, opacity: 0.7 }} />
                  </div>
                </div>
              );
            })}

            {/* Predicted composition — Feature 2: with ±CI */}
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', marginTop: 4 }}>Predicted Composition</div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
              <thead>
                <tr>
                  <th style={{ padding: '4px 0', textAlign: 'left', fontSize: 9, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', width: 36 }}>El</th>
                  <th style={{ padding: '4px 0', textAlign: 'right', fontSize: 9, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Pred %</th>
                  <th style={{ padding: '4px 0', textAlign: 'right', fontSize: 9, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', paddingLeft: 8 }}>±95% CI</th>
                  <th style={{ padding: '4px 0', textAlign: 'right', fontSize: 9, fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.06em', paddingLeft: 8 }}>Δ Target</th>
                </tr>
              </thead>
              <tbody>
                {elements.filter(el => (calcResult.predictedComp[el] || 0) > 0.01).map(el => {
                  const pred = calcResult.predictedComp[el];
                  const tgt  = calcResult.targets?.[el];
                  const diff = tgt != null ? pred - tgt : null;
                  const ci   = calcResult.compCI?.[el];
                  const diffColor = diff == null ? 'var(--muted)' : Math.abs(diff) < 0.1 ? '#4ade80' : Math.abs(diff) < 0.5 ? '#facc15' : '#f87171';
                  return (
                    <tr key={el} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '5px 0', fontWeight: 700, color: 'var(--text)' }}>{el}</td>
                      <td style={{ padding: '5px 0', color: 'var(--text)', fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>{pred.toFixed(3)}%</td>
                      <td style={{ padding: '5px 0 5px 8px', textAlign: 'right' }}>
                        {ci ? (
                          <span style={{ fontSize: 10, color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>±{ci.margin.toFixed(3)}%</span>
                        ) : (
                          <span style={{ fontSize: 10, color: '#334155' }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: '5px 0 5px 8px', fontSize: 10, color: diffColor, fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
                        {diff != null ? `${diff > 0 ? '+' : ''}${diff.toFixed(3)}` : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* CI legend */}
            {Object.keys(calcResult.compCI || {}).length > 0 && (
              <div style={{ fontSize: 10, color: '#475569', lineHeight: 1.5 }}>
                ±CI based on regression slope uncertainty (95% confidence, propagated to composition at optimised input masses).
              </div>
            )}
          </>
        )}
      </div>

      {/* Feature 4: History panel */}
      <HistoryPanel history={history} onRestore={restore} onClear={() => setHistory([])} />
    </div>
  );
}

/* ── Main CalcTab ─────────────────────────────────────────────────────── */
function CalcTab({ feedstocks: fsProp, elements: elProp, fsSel, setFsSel, elCfg, setElCfg, totalWt, setTotalWt, calcResult, setCalcResult, recoveryRates }) {
  const feedstocks = fsProp || FEEDSTOCKS;
  const elements   = elProp || ELEMENTS;
  const [mode, setMode] = useState('single');

  const activeElements = useMemo(() => {
    const active = feedstocks.filter(fs => fsSel[fs.id]?.on);
    if (!active.length) return elements;
    const elSet = new Set();
    for (const fs of active) for (const el of Object.keys(fs.composition)) if (elements.includes(el)) elSet.add(el);
    return elements.filter(el => elSet.has(el));
  }, [feedstocks, fsSel, elements]);

  return (
    <div style={{ display: 'flex', height: '100%', overflow: 'hidden' }}>
      {/* Left: Feedstocks */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden', borderRight: '1px solid var(--border)' }}>
        <FeedstockPanel feedstocks={feedstocks} fsSel={fsSel} setFsSel={setFsSel} />
      </div>

      {/* Middle: Elements */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden', borderRight: '1px solid var(--border)' }}>
        <ElementPanel elements={activeElements} elCfg={elCfg} setElCfg={setElCfg} recoveryRates={recoveryRates} />
      </div>

      {/* Right: Calculation */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, overflow: 'hidden' }}>
        <PanelHeader title="Calculation" sub="Single job or batch" />
        <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 4, flexShrink: 0 }}>
          {['single', 'batch'].map(m => (
            <button key={m} onClick={() => setMode(m)} style={{ flex: 1, padding: '5px', borderRadius: 6, fontSize: 11, fontWeight: 600, cursor: 'pointer', border: `1px solid ${mode === m ? 'var(--accent)' : 'var(--border)'}`, background: mode === m ? 'var(--accent-dim)' : 'var(--surface2)', color: mode === m ? 'var(--accent)' : 'var(--muted)' }}>
              {m === 'single' ? 'Single' : 'Batch'}
            </button>
          ))}
        </div>
        {mode === 'single'
          ? <SingleMode feedstocks={feedstocks} fsSel={fsSel} elCfg={elCfg} totalWt={totalWt} setTotalWt={setTotalWt} calcResult={calcResult} setCalcResult={setCalcResult} recoveryRates={recoveryRates} elements={elements} />
          : <BatchMode feedstocks={feedstocks} fsSel={fsSel} recoveryRates={recoveryRates} elements={elements} />
        }
      </div>
    </div>
  );
}

Object.assign(window, { CalcTab });
