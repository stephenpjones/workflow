(function () {
  const FEEDSTOCKS = [
    { id: 'pig_iron',     name: 'Pig Iron',          composition: { Fe: 94.5, C: 4.0, Si: 0.8, Mn: 0.5 } },
    { id: 'hc_fecr',     name: 'HC Ferro-Chrome',    composition: { Cr: 68.0, C: 7.5, Fe: 23.5, Si: 1.0 } },
    { id: 'femn',        name: 'Ferro-Manganese',    composition: { Mn: 74.0, Fe: 23.5, C: 2.0, Si: 0.5 } },
    { id: 'fesi',        name: 'Ferro-Silicon',      composition: { Si: 45.0, Fe: 55.0 } },
    { id: 'femo',        name: 'Ferro-Molybdenum',   composition: { Mo: 60.0, Fe: 40.0 } },
    { id: 'fev',         name: 'Ferro-Vanadium',     composition: { V: 50.0,  Fe: 50.0 } },
    { id: 'nickel',      name: 'Nickel',             composition: { Ni: 99.5, Fe: 0.5 } },
    { id: 'steel_scrap', name: 'Steel Scrap',        composition: { Fe: 95.5, C: 0.5, Mn: 1.2, Si: 0.6, Cr: 0.8, Mo: 0.1, Ni: 0.4 } },
    { id: 'few',         name: 'Ferro-Tungsten',     composition: { W: 75.0, Fe: 25.0 } },
    { id: 'cobalt',      name: 'Cobalt Metal',       composition: { Co: 99.5, Ni: 0.5 } },
  ];

  const ELEMENTS = ['C', 'Mn', 'Si', 'Cr', 'Mo', 'V', 'Ni', 'W', 'Co'];

  const TRUE_RECOVERY = {
    C: 0.68, Mn: 0.84, Si: 0.76, Cr: 0.94,
    Mo: 0.97, V: 0.89, Ni: 0.99, W: 0.96, Co: 0.99,
  };

  function seededRng(seed) {
    let s = seed >>> 0;
    return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 0x100000000; };
  }

  function generateCasts() {
    const rng = seededRng(2024);
    const casts = [];
    const OUTLIER_IDX = new Set([4, 11, 17]);

    for (let i = 0; i < 22; i++) {
      const fw = {
        pig_iron:     35 + rng() * 35,
        hc_fecr:       8 + rng() * 22,
        femn:          2 + rng() * 5,
        fesi:        0.5 + rng() * 2,
        femo:          1 + rng() * 4,
        fev:         0.5 + rng() * 2,
        nickel:            rng() * 3,
        steel_scrap:  15 + rng() * 25,
        few:               rng() * 2,
        cobalt:            rng() * 1.5,
      };

      const inputMasses = {};
      for (const [fsId, weight] of Object.entries(fw)) {
        const fs = FEEDSTOCKS.find(f => f.id === fsId);
        if (!fs) continue;
        for (const [el, pct] of Object.entries(fs.composition)) {
          inputMasses[el] = (inputMasses[el] || 0) + weight * pct / 100;
        }
      }

      const isOutlier = OUTLIER_IDX.has(i);
      const finalMasses = {};
      for (const [el, inputMass] of Object.entries(inputMasses)) {
        const recovery = TRUE_RECOVERY[el] || 0.98;
        const noiseScale = isOutlier && ELEMENTS.includes(el) ? 0.22 : 0.04;
        const noise = 1 + (rng() - 0.5) * 2 * noiseScale;
        finalMasses[el] = inputMass * recovery * Math.max(0.05, noise);
      }

      const totalWeight = Object.values(finalMasses).reduce((a, b) => a + b, 0);
      const finalComposition = {};
      for (const [el, mass] of Object.entries(finalMasses)) {
        finalComposition[el] = (mass / totalWeight) * 100;
      }

      casts.push({
        id: `C${String(i + 1).padStart(3, '0')}`,
        feedstockWeights: fw,
        totalWeight: Math.round(totalWeight * 10) / 10,
        finalComposition,
        inputMasses,
      });
    }
    return casts;
  }

  const MOCK_CASTS = generateCasts();

  Object.assign(window, { FEEDSTOCKS, ELEMENTS, MOCK_CASTS, TRUE_RECOVERY });
})();
