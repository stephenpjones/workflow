// TerminalDock.jsx — bottom-docked agent terminal.
// Wired to the live store via props (state, onNav). Resizable, ⌘`-toggleable,
// persistent scrollback in localStorage.

const { useState: useS_TD, useEffect: useE_TD, useRef: useR_TD, useCallback: useC_TD } = React;

const TERM_HIST_KEY  = 'workflow_term_history_v1';
const TERM_OPEN_KEY  = 'workflow_term_open_v1';
const TERM_H_KEY     = 'workflow_term_height_v1';
const TERM_INPUT_KEY = 'workflow_term_input_history_v1';
const TERM_ATT_KEY   = 'workflow_term_attachments_v1';
const ATT_MAX_BYTES  = 2 * 1024 * 1024; // 2MB per attachment

const TERM_COLORS = {
  text:   '#d8dee9',
  muted:  '#8a93a3',
  dim:    '#5a6373',
  green:  '#4ade80',
  red:    '#f87171',
  yellow: '#facc15',
  blue:   '#60a5fa',
  accent: '#2dd4bf',
  purple: '#c084fc',
  orange: '#fb923c',
};
const PILL_COLOR = {
  planned: 'blue', charged: 'purple', cast: 'yellow',
  processed: 'orange', measured: 'green', cancelled: 'muted',
};

function loadJSON(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch { return fallback; }
}
function saveJSON(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

function useTerminal() {
  const [open, setOpen]     = useS_TD(() => loadJSON(TERM_OPEN_KEY, false));
  const [height, setHeight] = useS_TD(() => loadJSON(TERM_H_KEY, 340));
  useE_TD(() => saveJSON(TERM_OPEN_KEY, open),    [open]);
  useE_TD(() => saveJSON(TERM_H_KEY, height),     [height]);

  useE_TD(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === '`') {
        e.preventDefault();
        setOpen(o => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return { open, setOpen, height, setHeight };
}

/* ─────────── entry renderers ─────────── */

function E_Banner() {
  return (
    <div style={{ color: TERM_COLORS.dim, marginBottom: 10 }}>
      <div>workflow agent — <span style={{ color: TERM_COLORS.muted }}>~/workflow</span></div>
      <div>
        <span style={{ color: TERM_COLORS.dim }}>mcp: </span>
        <span style={{ color: TERM_COLORS.yellow }}>stub (no backend yet)</span>
        <span style={{ color: TERM_COLORS.dim }}> · </span>
        <span style={{ color: TERM_COLORS.muted }}>state from localStorage://workflow_v1</span>
      </div>
      <div style={{ marginTop: 6, color: TERM_COLORS.muted }}>
        type <span style={{ color: TERM_COLORS.text }}>/help</span> for commands · everything else is routed to the agent
      </div>
    </div>
  );
}
function E_User({ text }) {
  return (
    <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
      <span style={{ color: TERM_COLORS.accent, fontWeight: 700 }}>&gt;</span>
      <span style={{ color: TERM_COLORS.text }}>{text}</span>
    </div>
  );
}
function E_Text({ text }) {
  return <div style={{ color: TERM_COLORS.text, whiteSpace: 'pre-wrap' }}>{text}</div>;
}
function E_Info({ text }) {
  return <div style={{ color: TERM_COLORS.muted, whiteSpace: 'pre-wrap' }}>{text}</div>;
}
function E_Error({ text }) {
  return <div style={{ color: TERM_COLORS.red }}>{'! ' + text}</div>;
}
function E_Spacer() {
  return <div style={{ height: 8 }} />;
}
function E_Tool({ name, args, result }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', paddingLeft: 0, marginTop: 4, flexWrap: 'wrap' }}>
      <span style={{ color: TERM_COLORS.blue }}>⌁</span>
      <span style={{ color: TERM_COLORS.text }}>{name}</span>
      {(args || args === '') && (
        <>
          <span style={{ color: TERM_COLORS.dim }}>(</span>
          <span style={{ color: TERM_COLORS.muted }}>{args}</span>
          <span style={{ color: TERM_COLORS.dim }}>)</span>
        </>
      )}
      {result && (
        <>
          <span style={{ color: TERM_COLORS.dim }}>→</span>
          <span style={{ color: TERM_COLORS.green }}>{result}</span>
        </>
      )}
    </div>
  );
}
function E_KV({ kv }) {
  return (
    <div style={{ display: 'flex', gap: 14, paddingLeft: 18 }}>
      <span style={{ color: TERM_COLORS.muted, minWidth: 110 }}>{kv.key}</span>
      <span style={{ color: TERM_COLORS.text, whiteSpace: 'pre-wrap' }}>{kv.value}</span>
    </div>
  );
}

function E_Rows({ cols, rows, align }) {
  // Compute column widths from header + cell content
  const widths = cols.map((c, i) => {
    let w = c.length;
    for (const r of rows) w = Math.max(w, String(r.cells[i] ?? '').length);
    return w;
  });
  const pad = (s, w, a) => {
    s = String(s ?? '');
    const fill = ' '.repeat(Math.max(0, w - s.length));
    return a === 'r' ? fill + s : s + fill;
  };
  const cellColor = (c) => {
    if (!c) return TERM_COLORS.text;
    if (c.startsWith('pill:')) {
      const k = c.slice(5);
      return TERM_COLORS[PILL_COLOR[k]] || TERM_COLORS.muted;
    }
    return TERM_COLORS[c] || TERM_COLORS.text;
  };

  return (
    <div style={{ paddingLeft: 18, marginTop: 4, marginBottom: 2 }}>
      <div style={{ display: 'flex', gap: 12, color: TERM_COLORS.dim, fontSize: '0.85em', letterSpacing: '0.06em' }}>
        {cols.map((c, i) => (
          <span key={i} style={{ minWidth: widths[i] + 'ch' }}>{pad(c, widths[i], align?.[i])}</span>
        ))}
      </div>
      <div style={{ borderBottom: '1px dashed ' + TERM_COLORS.dim, opacity: 0.4, margin: '2px 0 4px' }} />
      {rows.map((r, ri) => (
        <div key={ri} style={{ display: 'flex', gap: 12 }}>
          {r.cells.map((cell, ci) => (
            <span key={ci} style={{ color: cellColor(r.colors?.[ci]), minWidth: widths[ci] + 'ch' }}>
              {pad(cell, widths[ci], align?.[ci])}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function renderEntry(e, i, opts) {
  switch (e.kind) {
    case 'banner':  return <E_Banner key={i} />;
    case 'user':    return <E_User   key={i} text={e.text} />;
    case 'text':    return <E_Text   key={i} text={e.text} />;
    case 'info':    return <E_Info   key={i} text={e.text} />;
    case 'error':   return <E_Error  key={i} text={e.text} />;
    case 'tool':    return <E_Tool   key={i} {...e} />;
    case 'kv':      return <E_KV     key={i} kv={e} />;
    case 'rows':    return <E_Rows   key={i} {...e} />;
    case 'spacer':  return <E_Spacer key={i} />;
    case 'propose': return <E_Propose key={i} {...e} active={opts?.pendingId === i} />;
    case 'suggest': return <E_Suggest key={i} command={e.command} onRun={opts?.onRunCommand} />;
    default:        return null;
  }
}

function E_Propose({ summary, destructive, action, active }) {
  const color = destructive ? TERM_COLORS.red : TERM_COLORS.accent;
  return (
    <div style={{
      marginTop: 8, marginBottom: 4,
      border: '1px solid ' + color,
      borderRadius: 6,
      background: destructive ? 'rgba(248,113,113,0.06)' : 'rgba(45,212,191,0.06)',
      opacity: active ? 1 : 0.55,
    }}>
      <div style={{
        display: 'flex', gap: 8, alignItems: 'baseline',
        padding: '8px 12px',
        borderBottom: '1px solid ' + color, borderBottomStyle: 'dashed',
      }}>
        <span style={{ color, fontWeight: 700 }}>{destructive ? '!' : '◆'}</span>
        <span style={{ color: TERM_COLORS.muted }}>proposal:</span>
        <span style={{ color: TERM_COLORS.text, flex: 1 }}>{summary}</span>
        {!active && <span style={{ color: TERM_COLORS.dim, fontSize: '0.85em' }}>resolved</span>}
      </div>
      <div style={{ padding: '8px 4px 8px 4px' }}>
        {(action.preview || []).map((p, i) => renderEntry(p, i))}
      </div>
      {active && (
        <div style={{
          padding: '6px 12px', borderTop: '1px solid ' + color, borderTopStyle: 'dashed',
          color: TERM_COLORS.muted, fontSize: '0.9em',
        }}>
          type <span style={{ color: TERM_COLORS.green }}>y</span> to apply · <span style={{ color: TERM_COLORS.red }}>n</span> to cancel
        </div>
      )}
    </div>
  );
}

function E_Suggest({ command, onRun }) {
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', paddingLeft: 18, marginTop: 4 }}>
      <span style={{ color: TERM_COLORS.accent }}>→</span>
      <button
        onClick={() => onRun?.(command)}
        title="Click to run, or copy"
        style={{
          background: 'rgba(45,212,191,0.08)',
          border: '1px solid var(--border)',
          borderColor: TERM_COLORS.accent + '55',
          borderRadius: 4,
          padding: '3px 8px',
          color: TERM_COLORS.accent,
          fontFamily: 'var(--mono)', fontSize: 12,
          cursor: 'pointer',
        }}
      >{command}</button>
      <span style={{ color: TERM_COLORS.dim, fontSize: '0.85em' }}>(click to run)</span>
    </div>
  );
}

/* ─────────── status strip ─────────── */

function StatusStrip({ state, busy, onClear, onClose }) {
  const counts = `${state.casts.length} casts · ${state.routes.length} routes · ${state.feedstocks.length} feedstocks`;
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 14,
      padding: '6px 14px', background: '#060810',
      borderTop: '1px solid var(--border)', flexShrink: 0,
      fontSize: 10.5, fontFamily: 'var(--mono)', color: 'var(--muted)',
    }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{
          width: 6, height: 6, borderRadius: '50%',
          background: busy ? 'var(--yellow)' : 'var(--green)',
          boxShadow: busy ? '0 0 6px var(--yellow)' : '0 0 6px var(--green)',
        }} />
        <span style={{ color: 'var(--text)' }}>{busy ? 'thinking…' : 'ready'}</span>
      </span>
      <span style={{ color: 'var(--dim)' }}>·</span>
      <span>stub mcp · localStorage</span>
      <span style={{ color: 'var(--dim)' }}>·</span>
      <span>{counts}</span>
      <div style={{ flex: 1 }} />
      <button onClick={onClear} style={chipBtn}>clear</button>
      <button onClick={onClose} style={chipBtn}>hide (⌘`)</button>
    </div>
  );
}
const chipBtn = {
  background: 'transparent', border: '1px solid var(--border)', color: 'var(--muted)',
  padding: '2px 8px', borderRadius: 4, fontSize: 10.5, fontFamily: 'var(--mono)', cursor: 'pointer',
};

/* ─────────── tab bar ─────────── */

function TabBar({ onClose }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'stretch', height: 30, flexShrink: 0,
      background: 'var(--surface)', borderBottom: '1px solid var(--border)',
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px',
        background: '#0a0d12', color: 'var(--text)', fontSize: 11.5,
        borderRight: '1px solid var(--border)',
      }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--green)' }} />
        <span className="mono">workflow agent</span>
      </div>
      <div style={{ flex: 1 }} />
      <button onClick={onClose} style={{
        background: 'transparent', border: 'none', padding: '0 14px',
        color: 'var(--muted)', cursor: 'pointer', fontSize: 16, lineHeight: 1,
      }} title="Hide (⌘`)">✕</button>
    </div>
  );
}

/* ─────────── main dock ─────────── */

function TerminalDock({ state, onNav, onMutate, height, onResize, onClose }) {
  const [history, setHistory] = useS_TD(() => loadJSON(TERM_HIST_KEY, [{ kind: 'banner' }]));
  const [input, setInput]     = useS_TD('');
  const [busy, setBusy]       = useS_TD(false);
  const [inputHist, setInputHist] = useS_TD(() => loadJSON(TERM_INPUT_KEY, []));
  const [histIdx, setHistIdx] = useS_TD(-1);
  const [pending, setPending] = useS_TD(null);  // last proposed write action
  const [attachments, setAttachments] = useS_TD(() => loadJSON(TERM_ATT_KEY, []));
  const [dragOver, setDragOver] = useS_TD(false);
  const scrollRef = useR_TD(null);
  const inputRef  = useR_TD(null);
  const containerRef = useR_TD(null);

  useE_TD(() => { saveJSON(TERM_HIST_KEY, history); }, [history]);
  useE_TD(() => { saveJSON(TERM_ATT_KEY, attachments); }, [attachments]);
  useE_TD(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [history, busy]);

  // focus input when the dock mounts
  useE_TD(() => { setTimeout(() => inputRef.current?.focus(), 50); }, []);

  const attach = useC_TD((att) => {
    setAttachments(prev => {
      const filtered = prev.filter(a => a.name !== att.name);
      return [...filtered, att];
    });
  }, []);
  const detach = useC_TD((name) => {
    setAttachments(prev => prev.filter(a => a.name !== name));
  }, []);

  // Drag-and-drop file ingest
  const handleDrop = useC_TD(async (e) => {
    e.preventDefault();
    setDragOver(false);
    const files = [...(e.dataTransfer?.files || [])];
    if (!files.length) return;
    const newEntries = [];
    for (const f of files) {
      if (f.size > ATT_MAX_BYTES) {
        newEntries.push({ kind: 'error', text: `${f.name}: too large (${(f.size / 1024 / 1024).toFixed(1)} MB — max 2 MB)` });
        continue;
      }
      try {
        const text = await f.text();
        attach({ name: f.name, kind: f.type || 'text', size: f.size, text });
        newEntries.push({ kind: 'tool', name: 'attach', args: `name:"${f.name}"`, result: `${(f.size / 1024).toFixed(1)} KB` });
      } catch (err) {
        newEntries.push({ kind: 'error', text: `${f.name}: ${err.message || err}` });
      }
    }
    if (newEntries.length) setHistory(h => [...h, ...newEntries]);
  }, [attach]);

  const handleDragOver = useC_TD((e) => {
    if (e.dataTransfer?.types?.includes('Files')) {
      e.preventDefault();
      setDragOver(true);
    }
  }, []);
  const handleDragLeave = useC_TD((e) => {
    // only un-highlight when leaving the dock entirely
    if (e.currentTarget === e.target) setDragOver(false);
  }, []);

  const submit = useC_TD(async () => {
    const cmd = input.trim();
    if (!cmd || busy) return;
    setInput('');
    setInputHist(ih => {
      const next = [...ih.filter(x => x !== cmd), cmd].slice(-50);
      saveJSON(TERM_INPUT_KEY, next);
      return next;
    });
    setHistIdx(-1);

    // Confirmation flow for pending proposal
    if (pending) {
      const yes = /^(y|yes|ok|confirm|go|do it|apply)$/i.test(cmd);
      const no  = /^(n|no|cancel|abort|reject|skip)$/i.test(cmd);
      if (yes || no) {
        setHistory(h => [...h, { kind: 'user', text: cmd }]);
        if (yes) {
          try {
            const result = pending.action.apply(state);
            onMutate?.(() => result.newState);
            const lines = result.lines || [];
            setHistory(h => [...h, ...lines]);
            if (result.navigate) onNav?.(result.navigate);
          } catch (e) {
            setHistory(h => [...h, { kind: 'error', text: `apply failed: ${e.message || e}` }]);
          }
        } else {
          setHistory(h => [...h, { kind: 'info', text: '(cancelled)' }]);
        }
        setPending(null);
        setTimeout(() => inputRef.current?.focus(), 0);
        return;
      }
      // Anything else: dismiss the pending proposal and treat input as a fresh command
      setHistory(h => [...h, { kind: 'info', text: '(previous proposal dismissed)' }]);
      setPending(null);
    }

    setHistory(h => [...h, { kind: 'user', text: cmd }]);
    setBusy(true);
    try {
      const out = await window.workflowAgent.run(cmd, state, { onNav, attachments, attach, detach });
      // handle control entries + extract trailing proposal
      const filtered = [];
      let newPending = null;
      for (const e of out) {
        if (e.kind === '__clear') { setHistory([{ kind: 'banner' }]); setPending(null); return; }
        filtered.push(e);
        if (e.kind === 'propose') newPending = e;
      }
      setHistory(h => [...h, ...filtered]);
      if (newPending) setPending(newPending);
    } catch (e) {
      setHistory(h => [...h, { kind: 'error', text: e.message || String(e) }]);
    } finally {
      setBusy(false);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [input, busy, state, onNav, onMutate, pending, attachments, attach, detach]);

  const onKeyDown = (e) => {
    if (e.key === 'Enter')        { e.preventDefault(); submit(); }
    else if (e.key === 'ArrowUp') {
      if (!inputHist.length) return;
      e.preventDefault();
      const next = histIdx < 0 ? inputHist.length - 1 : Math.max(0, histIdx - 1);
      setHistIdx(next); setInput(inputHist[next] || '');
    } else if (e.key === 'ArrowDown') {
      if (histIdx < 0) return;
      e.preventDefault();
      const next = histIdx + 1;
      if (next >= inputHist.length) { setHistIdx(-1); setInput(''); }
      else { setHistIdx(next); setInput(inputHist[next] || ''); }
    } else if (e.key === 'l' && (e.ctrlKey)) {
      e.preventDefault(); setHistory([{ kind: 'banner' }]);
    }
  };

  /* drag-to-resize */
  const dragRef = useR_TD(null);
  const startDrag = useC_TD((e) => {
    e.preventDefault();
    const startY = e.clientY, startH = height;
    const onMove = (ev) => {
      const dy = startY - ev.clientY;
      const next = Math.max(140, Math.min(window.innerHeight - 140, startH + dy));
      onResize(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    document.body.style.cursor = 'ns-resize';
  }, [height, onResize]);

  return (
    <>
      <div ref={dragRef} onMouseDown={startDrag} style={{
        height: 4, flexShrink: 0, background: 'var(--border)',
        cursor: 'ns-resize', transition: 'background 0.12s',
      }}
        onMouseEnter={(e) => e.currentTarget.style.background = 'var(--accent)'}
        onMouseLeave={(e) => e.currentTarget.style.background = 'var(--border)'}
      />

      <div
        ref={containerRef}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{
        height,
        flexShrink: 0,
        display: 'flex', flexDirection: 'column',
        background: '#0a0d12', minHeight: 0,
        position: 'relative',
        outline: dragOver ? '2px dashed var(--accent)' : 'none',
        outlineOffset: '-4px',
      }}>
        <TabBar onClose={onClose} />

        {dragOver && (
          <div style={{
            position: 'absolute', inset: 30, zIndex: 5,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(45,212,191,0.10)',
            border: '2px dashed var(--accent)', borderRadius: 8,
            color: 'var(--accent)', fontFamily: 'var(--mono)', fontSize: 14,
            pointerEvents: 'none',
          }}>
            drop to attach
          </div>
        )}

        <div
          ref={scrollRef}
          onClick={() => inputRef.current?.focus()}
          style={{
            flex: 1, overflow: 'auto', minHeight: 0,
            padding: '12px 18px 4px',
            fontFamily: 'var(--mono)', fontSize: 12.5, lineHeight: 1.55,
            color: TERM_COLORS.text,
            cursor: 'text',
          }}
        >
          {history.map((entry, i) => renderEntry(entry, i, {
            pendingId: pending ? history.lastIndexOf(pending) : -1,
            onRunCommand: (cmd) => {
              setInput(cmd);
              setTimeout(() => inputRef.current?.focus(), 0);
            },
          }))}
          {busy && (
            <div style={{ display: 'flex', gap: 8, color: TERM_COLORS.muted, marginTop: 6 }}>
              <span style={{ color: TERM_COLORS.yellow }}>⋯</span>
              <span>thinking…</span>
            </div>
          )}
        </div>

        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '8px 18px', borderTop: '1px solid var(--border)',
          flexShrink: 0,
        }}>
          <span style={{ color: TERM_COLORS.accent, fontWeight: 700, fontFamily: 'var(--mono)' }}>&gt;</span>
          <input
            ref={inputRef}
            value={input}
            onChange={e => { setInput(e.target.value); setHistIdx(-1); }}
            onKeyDown={onKeyDown}
            placeholder={busy ? '' : (pending ? 'y to apply · n to cancel · or new command' : 'ask the agent, or /help')}
            disabled={busy}
            style={{
              flex: 1, background: 'transparent', border: 'none', outline: 'none',
              color: TERM_COLORS.text, fontFamily: 'var(--mono)', fontSize: 13,
              padding: 0,
            }}
          />
          <span className="mono xs" style={{ color: TERM_COLORS.dim }}>↵ send · ↑↓ history</span>
        </div>

        {attachments.length > 0 && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap',
            padding: '6px 18px', borderTop: '1px solid var(--border)', background: '#070a10',
            flexShrink: 0,
          }}>
            <span style={{ fontSize: 10, fontFamily: 'var(--mono)', color: TERM_COLORS.dim, letterSpacing: '0.06em', textTransform: 'uppercase' }}>attached</span>
            {attachments.map(a => (
              <span key={a.name} style={{
                display: 'inline-flex', alignItems: 'center', gap: 6,
                padding: '2px 8px', borderRadius: 4,
                background: 'rgba(45,212,191,0.10)', border: '1px solid rgba(45,212,191,0.3)',
                fontSize: 11, fontFamily: 'var(--mono)', color: TERM_COLORS.accent,
              }}>
                <span>{a.name}</span>
                <span style={{ color: TERM_COLORS.dim }}>{(a.size / 1024).toFixed(1)}KB</span>
                <button onClick={() => detach(a.name)} title="detach" style={{
                  background: 'transparent', border: 'none', color: TERM_COLORS.muted,
                  cursor: 'pointer', padding: 0, marginLeft: 2, fontSize: 11, lineHeight: 1,
                }}>✕</button>
              </span>
            ))}
          </div>
        )}

        <StatusStrip
          state={state}
          busy={busy}
          onClear={() => setHistory([{ kind: 'banner' }])}
          onClose={onClose}
        />
      </div>
    </>
  );
}

window.TerminalDock = TerminalDock;
window.useTerminal  = useTerminal;
