// exporters.js — CSV/JSON export + JSON backup/restore
(function () {
  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function downloadText(filename, text, mime = 'text/plain') {
    downloadBlob(filename, new Blob([text], { type: mime }));
  }

  function csvEscape(v) {
    if (v == null) return '';
    const s = String(v);
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g,'""')}"`;
    return s;
  }
  function rowsToCSV(rows) {
    return rows.map(r => r.map(csvEscape).join(',')).join('\n');
  }

  /* ---- Casts CSV ---- */
  function exportCastsCSV(state, casts) {
    const elements = window.workflowStore.allElements(state);
    const fsById = Object.fromEntries(state.feedstocks.map(f => [f.id, f]));
    const routeName = id => state.routes.find(r => r.id === id)?.name || '';
    const header = [
      'cast_id','name','status','route','mass_g','created','updated','notes',
      ...elements.map(e => `target_${e}`),
      ...elements.map(e => `measured_${e}`),
      'feedstocks_actual',
    ];
    const rows = [header];
    for (const c of casts) {
      const fsStr = Object.entries(c.chargeActual || {})
        .map(([fid, w]) => `${fsById[fid]?.name || fid}:${(+w).toFixed(4)}`).join('; ');
      rows.push([
        c.id, c.name || '', c.status, routeName(c.routeId), c.mass || '',
        (c.created||'').slice(0,10), (c.updated||'').slice(0,10), (c.notes||'').replace(/\n/g,' '),
        ...elements.map(e => c.target?.[e] != null ? (+c.target[e]).toFixed(4) : ''),
        ...elements.map(e => c.measured?.composition?.[e] != null ? (+c.measured.composition[e]).toFixed(4) : ''),
        fsStr,
      ]);
    }
    downloadText(`casts_${new Date().toISOString().slice(0,10)}.csv`, rowsToCSV(rows), 'text/csv');
  }

  /* ---- Recoveries CSV (per route) ---- */
  function exportRecoveriesCSV(state, route) {
    const elements = window.workflowStore.allElements(state);
    const meta = window.workflowPredict.computeRouteFitMeta(state, route);
    const header = ['element','slope','intercept','r2','slope_SE','n','confidence'];
    const rows = [header];
    for (const el of elements) {
      const m = meta[el] || {};
      const lvl = window.workflowPredict.confidenceLevel({ n: m.n, r2: m.r2, slope: m.slope });
      rows.push([
        el,
        m.slope != null ? m.slope.toFixed(4) : '',
        m.intercept != null ? m.intercept.toFixed(4) : '',
        m.r2 != null ? m.r2.toFixed(4) : '',
        m.slopeSE != null ? m.slopeSE.toFixed(4) : '',
        m.n ?? 0,
        window.workflowPredict.confidenceLabel(lvl).toLowerCase(),
      ]);
    }
    const safe = (route.name || 'route').replace(/[^a-zA-Z0-9_-]+/g,'_');
    downloadText(`recoveries_${safe}_${new Date().toISOString().slice(0,10)}.csv`, rowsToCSV(rows), 'text/csv');
  }

  /* ---- Full backup (JSON) ---- */
  function exportBackup(state) {
    const payload = {
      ...state,
      _exported: new Date().toISOString(),
      _appVersion: 'workflow_v1',
    };
    downloadText(
      `workflow_backup_${new Date().toISOString().slice(0,10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json'
    );
  }

  function importBackupFromFile() {
    return new Promise((resolve, reject) => {
      const i = document.createElement('input');
      i.type = 'file'; i.accept = '.json,application/json';
      i.onchange = async (e) => {
        const f = e.target.files?.[0]; if (!f) return reject('no file');
        try {
          const text = await f.text();
          const obj = JSON.parse(text);
          if (!obj || typeof obj !== 'object' || !Array.isArray(obj.casts) || !Array.isArray(obj.routes) || !Array.isArray(obj.feedstocks)) {
            return reject('Not a valid Workflow backup');
          }
          const clean = {
            version: obj.version || 1,
            feedstocks: obj.feedstocks,
            casts: obj.casts,
            routes: obj.routes,
          };
          resolve(clean);
        } catch (err) { reject(err.message || String(err)); }
      };
      i.click();
    });
  }

  window.workflowExport = {
    exportCastsCSV,
    exportRecoveriesCSV,
    exportBackup,
    importBackupFromFile,
  };
})();
