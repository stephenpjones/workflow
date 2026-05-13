// Chrome.jsx — TopNav, StatusPill, Modal, Toast, Confirm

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

function TopNav({ active, onNav, right }) {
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
          <button key={t.id} className={`nav-tab ${t.id === active ? 'active' : ''}`} onClick={() => onNav({ tab: t.id })}>{t.label}</button>
        ))}
      </div>
      <div className="nav-spacer" />
      {right}
    </div>
  );
}

function Modal({ open, onClose, title, footer, width = 600, children }) {
  React.useEffect(() => {
    if (!open) return;
    const onEsc = e => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ width }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">{title}</div>
          <div style={{ flex: 1 }} />
          <button className="ghost" onClick={onClose}>✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

/* Toast hook */
function useToast() {
  const [items, setItems] = React.useState([]);
  const show = React.useCallback((msg, type) => {
    const id = Math.random().toString(36).slice(2);
    setItems(it => [...it, { id, msg, type }]);
    setTimeout(() => setItems(it => it.filter(x => x.id !== id)), 2800);
  }, []);
  const node = (
    <div className="toast-wrap">
      {items.map(it => <div key={it.id} className={`toast ${it.type === 'error' ? 'error' : ''}`}>{it.msg}</div>)}
    </div>
  );
  return { show, node };
}

/* Confirm hook */
function useConfirm() {
  const [state, setState] = React.useState(null); // { resolve, ...opts }
  const ask = React.useCallback(opts => new Promise(resolve => setState({ ...opts, resolve })), []);
  const close = (val) => { state?.resolve(val); setState(null); };
  const node = state && (
    <Modal open={true} onClose={() => close(false)} title={state.title || 'Confirm'} width={420}
      footer={<>
        <button onClick={() => close(false)}>Cancel</button>
        <button className={state.danger ? 'danger' : 'primary'} onClick={() => close(true)}>{state.confirmLabel || 'Confirm'}</button>
      </>}>
      <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.5 }}>{state.body}</div>
    </Modal>
  );
  return { ask, node };
}

Object.assign(window, {
  STATUS_LABELS, STAGES, stageOrder,
  StatusPill, TopNav, Modal,
  useToast, useConfirm,
});
