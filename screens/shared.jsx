// Shared chrome — top nav, mock data
// All components attached to window for cross-script access (Babel scripts don't share scope)

const ELEMENTS = ['Ti', 'Al', 'V', 'Fe', 'O', 'C'];

const FEEDSTOCKS = [
  { id: 'fs-01', name: 'Ti sponge',     comp: { Ti: 99.7, O: 0.10, Fe: 0.04 } },
  { id: 'fs-02', name: 'Al-V master',   comp: { Al: 35.0, V: 65.0 } },
  { id: 'fs-03', name: 'Pure Al',       comp: { Al: 99.9 } },
  { id: 'fs-04', name: 'Pure V',        comp: { V: 99.5 } },
  { id: 'fs-05', name: 'Ti-Fe master',  comp: { Ti: 70.0, Fe: 30.0 } },
];

const CASTS = [
  { id: 'C-2026-051', status: 'planned',   target: { Ti: 90, Al: 6, V: 4 }, mass: 200, route: 'Production-A',  created: '2026-05-06', notes: '' },
  { id: 'C-2026-050', status: 'charged',   target: { Ti: 90, Al: 6, V: 4 }, mass: 200, route: 'Production-A',  created: '2026-05-05', notes: '' },
  { id: 'C-2026-049', status: 'cast',      target: { Ti: 88, Al: 6, V: 4, Fe: 2 }, mass: 250, route: 'Production-A',  created: '2026-05-04', notes: '' },
  { id: 'C-2026-048', status: 'processed', target: { Ti: 90, Al: 6, V: 4 }, mass: 180, route: 'Lo-O experiment', created: '2026-05-02', notes: 'Low-O batch' },
  { id: 'C-2026-047', status: 'measured',  target: { Ti: 90, Al: 6, V: 4 }, mass: 200, route: 'Production-A',  created: '2026-04-30', notes: '', meas: { Ti: 89.62, Al: 5.91, V: 4.08, Fe: 0.18, O: 0.14, C: 0.07 } },
  { id: 'C-2026-046', status: 'measured',  target: { Ti: 92, Al: 5, V: 3 }, mass: 200, route: 'Lo-O experiment', created: '2026-04-28', notes: '', meas: { Ti: 91.85, Al: 4.97, V: 3.03, Fe: 0.07, O: 0.05, C: 0.03 } },
  { id: 'C-2026-045', status: 'measured',  target: { Ti: 90, Al: 6, V: 4 }, mass: 220, route: 'Production-A',  created: '2026-04-26', notes: '', meas: { Ti: 89.71, Al: 6.05, V: 3.95, Fe: 0.13, O: 0.11, C: 0.05 } },
  { id: 'C-2026-044', status: 'measured',  target: { Ti: 90, Al: 6, V: 4 }, mass: 200, route: 'Production-A',  created: '2026-04-24', notes: '', meas: { Ti: 89.55, Al: 5.88, V: 4.12, Fe: 0.20, O: 0.15, C: 0.10 } },
  { id: 'C-2026-043', status: 'cancelled', target: { Ti: 90, Al: 6, V: 4 }, mass: 200, route: 'Production-A',  created: '2026-04-22', notes: 'Cancelled — wrong feedstock lot' },
  { id: 'C-2026-042', status: 'measured',  target: { Ti: 88, Al: 7, V: 5 }, mass: 200, route: 'Production-A',  created: '2026-04-20', notes: '', meas: { Ti: 87.81, Al: 6.96, V: 5.07, Fe: 0.10, O: 0.04, C: 0.02 } },
];

const ROUTES = [
  { id: 'r1', name: 'Production-A',     casts: 24, elements: 6, updated: '2 days ago' },
  { id: 'r2', name: 'Lo-O experiment',  casts: 8,  elements: 6, updated: '1 week ago' },
  { id: 'r3', name: 'High-V trial',     casts: 5,  elements: 4, updated: '3 weeks ago' },
];

const STATUS_LABELS = {
  planned: 'Planned',
  charged: 'Charged',
  cast: 'Cast',
  processed: 'Processed',
  measured: 'Measured',
  cancelled: 'Cancelled',
};

const STAGES = [
  { key: 'planned',   label: 'Target' },
  { key: 'charged',   label: 'Charge' },
  { key: 'cast',      label: 'Cast' },
  { key: 'processed', label: 'Processed' },
  { key: 'measured',  label: 'Measured' },
];

function stageOrder(status) {
  if (status === 'cancelled') return -1;
  return STAGES.findIndex(s => s.key === status);
}

function StatusPill({ status }) {
  return (
    <span className={`pill ${status}`}>
      <span className="dot" />
      {STATUS_LABELS[status] || status}
    </span>
  );
}

function TopNav({ active, screen }) {
  const tabs = [
    { id: 'casts',      label: 'Casts' },
    { id: 'routes',     label: 'Routes' },
    { id: 'feedstocks', label: 'Feedstocks' },
  ];
  return (
    <div className="nav">
      <div className="nav-brand">
        <div className="nav-mark">W</div>
        <div className="nav-title">Workflow</div>
      </div>
      <div className="nav-tabs">
        {tabs.map(t => (
          <div key={t.id} className={`nav-tab ${t.id === active ? 'active' : ''}`}>{t.label}</div>
        ))}
      </div>
      <div className="nav-spacer" />
      {screen}
    </div>
  );
}

Object.assign(window, {
  ELEMENTS, FEEDSTOCKS, CASTS, ROUTES,
  STATUS_LABELS, STAGES, stageOrder,
  StatusPill, TopNav,
});
