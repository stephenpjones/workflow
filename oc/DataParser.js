// DataParser.js — CSV parsing for OptiComp data formats
// Requires Papa Parse (window.Papa). Exported to window.
(function () {

  function parseNum(v) { const n = parseFloat(v); return isNaN(n) ? null : n; }

  function guessCol(headers, patterns) {
    for (const p of patterns) {
      const h = headers.find(h => new RegExp(p, 'i').test(h));
      if (h) return h;
    }
    return headers[0];
  }

  /* ── Feedstock Compositions CSV ─────────────────────────────────────────
     Columns: precursor_name | El1 | El2 | ...
  ─────────────────────────────────────────────────────────────────────── */
  function parseFeedstockCompositions(text) {
    const { data } = Papa.parse(text.trim(), { header: true, skipEmptyLines: true, dynamicTyping: false });
    if (!data.length) return [];
    const headers = Object.keys(data[0]);
    const nameCol = guessCol(headers, ['precursor', 'name', 'feedstock', 'material']);
    const elCols  = headers.filter(h => h !== nameCol);

    return data.map(row => {
      const name = String(row[nameCol] || '').trim();
      if (!name) return null;
      const composition = {};
      for (const col of elCols) {
        const v = parseNum(row[col]);
        if (v !== null && v > 0) composition[col.trim()] = v;
      }
      return { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '_'), name, composition };
    }).filter(Boolean);
  }

  /* ── Feedstock Weights CSV ──────────────────────────────────────────────
     Columns: cast_ID | FeedstockName1 | FeedstockName2 | ... | [Total_Weight]
  ─────────────────────────────────────────────────────────────────────── */
  function parseFeedstockWeights(text) {
    const { data } = Papa.parse(text.trim(), { header: true, skipEmptyLines: true, dynamicTyping: false });
    if (!data.length) return {};
    const headers  = Object.keys(data[0]);
    const castCol  = guessCol(headers, ['cast_id', 'cast', 'id', 'heat']);
    const twCol    = headers.find(h => /total_?weight|total/i.test(h) && h !== castCol);
    const fsCols   = headers.filter(h => h !== castCol && h !== twCol);

    const result = {};
    for (const row of data) {
      const castId = String(row[castCol] || '').trim();
      if (!castId) continue;
      const feedstockWeights = {};
      let sum = 0;
      for (const col of fsCols) {
        const v = parseNum(row[col]) ?? 0;   // empty / missing → 0
        feedstockWeights[col.trim()] = v;
        sum += v;
      }
      const tw = twCol ? (parseNum(row[twCol]) || sum) : sum;
      result[castId] = { feedstockWeights, totalWeight: tw };
    }
    return result;
  }

  /* ── Cast Compositions CSV ──────────────────────────────────────────────
     Columns: cast_ID | El1 | El2 | ...
  ─────────────────────────────────────────────────────────────────────── */
  function parseCastCompositions(text) {
    const { data } = Papa.parse(text.trim(), { header: true, skipEmptyLines: true, dynamicTyping: false });
    if (!data.length) return {};
    const headers = Object.keys(data[0]);
    const castCol = guessCol(headers, ['cast_id', 'cast', 'id', 'heat']);
    const elCols  = headers.filter(h => h !== castCol);

    const result = {};
    for (const row of data) {
      const castId = String(row[castCol] || '').trim();
      if (!castId) continue;
      const finalComposition = {};
      for (const col of elCols) {
        const v = parseNum(row[col]);
        if (v !== null && v > 0) finalComposition[col.trim()] = v;
      }
      result[castId] = { finalComposition };
    }
    return result;
  }

  /* ── Combine three parsed files into app data ───────────────────────────  */
  function buildAppData(feedstocks, weightsMap, compsMap) {
    const allCastIds = new Set([...Object.keys(weightsMap), ...Object.keys(compsMap)]);
    const casts = [];
    const elementSet = new Set();
    const missingFeedstocks = new Set();

    for (const castId of allCastIds) {
      const wData = weightsMap[castId] || { feedstockWeights: {}, totalWeight: 0 };
      const cData = compsMap[castId]   || { finalComposition: {} };

      // Input masses from feedstock weights × composition
      const inputMasses = {};
      for (const [fsName, weight] of Object.entries(wData.feedstockWeights)) {
        const fs = feedstocks.find(f => f.name === fsName ||
          f.id === fsName.toLowerCase().replace(/[^a-z0-9]+/g, '_'));
        if (!fs) { missingFeedstocks.add(fsName); continue; }
        for (const [el, pct] of Object.entries(fs.composition)) {
          inputMasses[el] = (inputMasses[el] || 0) + weight * pct / 100;
          elementSet.add(el);
        }
      }
      for (const el of Object.keys(cData.finalComposition)) elementSet.add(el);

      const totalWeight = wData.totalWeight ||
        Object.values(cData.finalComposition).reduce((a, b) => a + b, 0);

      casts.push({ id: castId, feedstockWeights: wData.feedstockWeights, totalWeight, finalComposition: cData.finalComposition, inputMasses });
    }

    const elements = [...elementSet].sort((a, b) => {
      const order = ['C', 'Si', 'Mn', 'Cr', 'Mo', 'Ni', 'V', 'W', 'Co', 'N', 'B', 'Ti', 'Nb', 'Al', 'Ta', 'Zr', 'Y', 'Hf'];
      const ai = order.indexOf(a), bi = order.indexOf(b);
      if (ai >= 0 && bi >= 0) return ai - bi;
      if (ai >= 0) return -1;
      if (bi >= 0) return 1;
      return a.localeCompare(b);
    });

    return { feedstocks, casts, elements, missingFeedstocks: [...missingFeedstocks] };
  }

  /* ── Batch job CSV ──────────────────────────────────────────────────────
     Columns: Job_ID | Element | Type | Target_Value | Max_Value | Total_Weight
  ─────────────────────────────────────────────────────────────────────── */
  function parseBatchCSV(text) {
    const { data } = Papa.parse(text.trim(), { header: true, skipEmptyLines: true, dynamicTyping: false });
    const jobMap = {};

    for (const row of data) {
      const jobId  = String(row.Job_ID || row.job_id || row['Job ID'] || '').trim();
      const el     = String(row.Element || row.element || '').trim().toUpperCase();
      const type   = String(row.Type    || row.type   || 'target').trim().toLowerCase();
      const tVal   = parseNum(row.Target_Value || row.target_value);
      const mVal   = parseNum(row.Max_Value    || row.max_value);
      const tWt    = parseNum(row.Total_Weight || row.total_weight) || 155;
      if (!jobId || !el) continue;

      if (!jobMap[jobId]) jobMap[jobId] = { id: jobId, label: jobId, totalWeight: tWt, elements: {}, status: 'pending' };
      jobMap[jobId].elements[el] = { type, targetValue: tVal ?? '', maxValue: mVal ?? '' };
    }
    return Object.values(jobMap);
  }

  /* ── Read a File object as text ─────────────────────────────────────── */
  function readFileText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload  = e => resolve(e.target.result);
      reader.onerror = reject;
      reader.readAsText(file);
    });
  }

  Object.assign(window, { parseFeedstockCompositions, parseFeedstockWeights, parseCastCompositions, buildAppData, parseBatchCSV, readFileText });
})();
