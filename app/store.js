// store.js — persistence + state shape + migrations
(function () {
  const LS_KEY = 'workflow_v1';

  /* ── ID helpers ── */
  const yyyy = () => new Date().getFullYear();
  function nextCastId(casts) {
    const yy = String(new Date().getFullYear()).slice(-2);
    const prefix = `${yy}-`;
    let max = 0;
    for (const c of casts) {
      // accept old C-YYYY-NNN and new YY-NNN
      const m1 = (c.id || '').match(/^C-\d+-(\d+)$/);
      const m2 = (c.id || '').match(/^\d{2}-(\d+)$/);
      const m = m1 || m2;
      if (m) max = Math.max(max, parseInt(m[1], 10));
    }
    return `${prefix}${String(max + 1).padStart(3, '0')}`;
  }
  const uid = () => Math.random().toString(36).slice(2, 10);

  /* ── Empty state ── */
  function emptyState() {
    return {
      version: 1,
      feedstocks: [],
      casts: [],
      routes: [
        newRoute({ name: 'Default', description: 'Includes all measured casts.', includedCastIds: [] }),
      ],
    };
  }

  function newCast(opts) {
    const now = new Date().toISOString();
    return {
      id: opts.id || null, // assigned by caller via nextCastId
      name: opts.name || '',
      status: opts.status || 'planned',
      target: opts.target || {},
      mass: opts.mass || 0,
      routeId: opts.routeId || null,
      chargeCalculated: opts.chargeCalculated || {},
      chargeActual: opts.chargeActual || {},
      processing: opts.processing || { steps: [], notes: '' },
      measured: opts.measured || null,
      recoverySnapshot: opts.recoverySnapshot || null,
      notes: opts.notes || '',
      created: now,
      updated: now,
    };
  }

  function newFeedstock(opts) {
    return {
      id: 'fs_' + uid(),
      name: opts.name || 'Untitled',
      composition: opts.composition || {},
      created: new Date().toISOString(),
    };
  }

  function newRoute(opts) {
    const now = new Date().toISOString();
    return {
      id: 'r_' + uid(),
      name: opts.name || 'New route',
      description: opts.description || '',
      includedCastIds: opts.includedCastIds || [],
      elementOptions: opts.elementOptions || {},
      created: now,
      updated: now,
    };
  }

  /* ── Persistence ── */
  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { console.warn('Workflow load failed', e); return null; }
  }
  function save(state) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { console.warn('Workflow save failed', e); }
  }

  /* ── Migration from existing CSVs ── */
  async function migrateFromCSVs() {
    try {
      const [fcText, fwText, ccText] = await Promise.all([
        fetch('uploads/feedstock_compositions.csv').then(r => r.ok ? r.text() : Promise.reject('fc')),
        fetch('uploads/feedstock_weights.csv').then(r => r.ok ? r.text() : Promise.reject('fw')),
        fetch('uploads/cast_compositions_Ta_corrections.csv').then(r => r.ok ? r.text() : Promise.reject('cc')),
      ]);
      const fsParsed = window.parseFeedstockCompositions(fcText);
      const wMap = window.parseFeedstockWeights(fwText);
      const cMap = window.parseCastCompositions(ccText);

      const feedstocks = fsParsed.map(f => ({
        id: 'fs_' + uid(),
        name: f.name,
        composition: f.composition,
        created: new Date().toISOString(),
      }));
      const fsByName = Object.fromEntries(feedstocks.map(f => [f.name, f]));

      // Build casts. Each in CSVs is fully-measured.
      const allCastIds = [...new Set([...Object.keys(wMap), ...Object.keys(cMap)])];
      // Sort casts so newer-numbered are at top
      allCastIds.sort();

      const casts = [];
      for (const cid of allCastIds) {
        const w = wMap[cid] || { feedstockWeights: {}, totalWeight: 0 };
        const cd = cMap[cid] || { finalComposition: {} };
        // Build chargeActual keyed by feedstock ID
        const chargeActual = {};
        for (const [fsName, mass] of Object.entries(w.feedstockWeights)) {
          const fs = fsByName[fsName];
          if (fs && mass > 0) chargeActual[fs.id] = mass;
        }
        const totalMass = w.totalWeight || Object.values(w.feedstockWeights).reduce((a,b) => a + (b||0), 0);
        const cast = newCast({
          id: cid,
          status: Object.keys(cd.finalComposition).length ? 'measured' : 'cast',
          target: cd.finalComposition || {}, // Best guess: use measured as target placeholder for migration
          mass: Math.round(totalMass * 100) / 100,
          chargeActual,
          measured: Object.keys(cd.finalComposition).length ? { composition: cd.finalComposition, recordedAt: new Date().toISOString() } : null,
          notes: '(migrated from CSV)',
        });
        casts.push(cast);
      }
      // Reverse so newest by ID at top
      casts.reverse();

      // Default route includes all measured casts
      const defaultRoute = newRoute({
        name: 'Default',
        description: 'All migrated casts included. Recoveries learned across the full history.',
        includedCastIds: casts.filter(c => c.status === 'measured').map(c => c.id),
      });

      return { version: 1, feedstocks, casts, routes: [defaultRoute] };
    } catch (e) {
      console.warn('Migration skipped:', e);
      return null;
    }
  }

  /* ── Derivations ── */
  function allElements(state) {
    const set = new Set();
    for (const f of state.feedstocks) for (const k of Object.keys(f.composition)) set.add(k);
    for (const c of state.casts) {
      if (c.target) for (const k of Object.keys(c.target)) set.add(k);
      if (c.measured?.composition) for (const k of Object.keys(c.measured.composition)) set.add(k);
    }
    const order = ['C', 'Si', 'Mn', 'Cr', 'Mo', 'Ni', 'V', 'W', 'Co', 'N', 'B', 'Ti', 'Nb', 'Al', 'Ta', 'Zr', 'Y', 'Hf', 'Fe', 'O'];
    return [...set].sort((a,b) => {
      const ai = order.indexOf(a), bi = order.indexOf(b);
      if (ai >= 0 && bi >= 0) return ai - bi;
      if (ai >= 0) return -1;
      if (bi >= 0) return 1;
      return a.localeCompare(b);
    });
  }

  /* Build cast objects in the shape `getScatterPoints` expects, scoped to a route */
  function buildRegressionCasts(state, route) {
    const fsById = Object.fromEntries(state.feedstocks.map(f => [f.id, f]));
    const fsByName = Object.fromEntries(state.feedstocks.map(f => [f.name, f]));
    const out = [];
    const incSet = new Set(route.includedCastIds);
    for (const c of state.casts) {
      if (c.status !== 'measured' || !incSet.has(c.id)) continue;
      if (!c.measured?.composition) continue;
      const inputMasses = {};
      for (const [fsKey, mass] of Object.entries(c.chargeActual || {})) {
        const fs = fsById[fsKey] || fsByName[fsKey];
        if (!fs) continue;
        for (const [el, pct] of Object.entries(fs.composition)) {
          inputMasses[el] = (inputMasses[el] || 0) + (mass * pct / 100);
        }
      }
      out.push({
        id: c.id,
        feedstockWeights: c.chargeActual || {},
        totalWeight: c.mass || Object.values(c.chargeActual || {}).reduce((a,b) => a+b, 0),
        finalComposition: c.measured.composition,
        inputMasses,
      });
    }
    return out;
  }

  function deriveRecoveries(state, route, elements) {
    const regCasts = buildRegressionCasts(state, route);
    const incIds = new Set(regCasts.map(c => c.id));
    const out = {};
    for (const el of elements) {
      const opts = route.elementOptions?.[el] || { forceMode: 'free', customIntercept: '0', customSlope: '', useCustomSlope: false };
      const pts = window.getScatterPoints(el, regCasts, incIds, 'g').filter(p => p.included);
      const fi = opts.forceMode === 'zero' ? 0
        : opts.forceMode === 'custom' ? (parseFloat(opts.customIntercept) || 0)
        : null;
      let fit = pts.length >= 2 ? window.linearRegressionConstrained(pts, fi) : null;
      // Override slope if user has custom-set it
      if (opts.useCustomSlope && opts.customSlope !== '' && opts.customSlope != null) {
        const cs = parseFloat(opts.customSlope);
        if (!isNaN(cs)) {
          fit = fit
            ? { ...fit, slope: cs, isCustomSlope: true }
            : { slope: cs, intercept: fi || 0, r2: null, rSquared: null, n: pts.length, slopeSE: null, isCustomSlope: true };
        }
      }
      out[el] = fit;
    }
    return out;
  }

  window.workflowStore = {
    LS_KEY,
    load, save, emptyState,
    newCast, newFeedstock, newRoute,
    nextCastId,
    migrateFromCSVs,
    allElements,
    buildRegressionCasts,
    deriveRecoveries,
  };
})();
