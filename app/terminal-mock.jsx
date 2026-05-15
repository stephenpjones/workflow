// terminal-mock.jsx — three placements for an agent terminal embedded in Workflow.
// All three artboards render the same Casts list background + the same terminal
// content; only the chrome / dock position changes.

const { useState: useS_TM, useEffect: useE_TM } = React;

/* ─────────────────────────── shared content ─────────────────────────── */

const CASTS = [
  { id: '26-010', status: 'planned',   target: '3.20Cr 0.40Mo',        mass: '120 g', route: 'Default',         created: '2026-05-14', delta: '—',     deltaC: 'muted' },
  { id: '26-009', status: 'charged',   target: '3.00Cr 0.50Mo',        mass: '110 g', route: 'Default',         created: '2026-05-13', delta: '—',     deltaC: 'muted' },
  { id: '26-008', status: 'cast',      target: '3.00Cr 0.50Mo',        mass: '110 g', route: 'Default',         created: '2026-05-12', delta: '—',     deltaC: 'muted' },
  { id: '26-007', status: 'measured',  target: '3.50Cr 0.40Mo 0.05Ta', mass: '130 g', route: 'Reduced-flux v1', created: '2026-05-10', delta: '±0.92', deltaC: 'red',  flag: true },
  { id: '26-006', status: 'measured',  target: '3.50Cr 0.40Mo 0.05Ta', mass: '130 g', route: 'Reduced-flux v1', created: '2026-05-09', delta: '±0.78', deltaC: 'yellow', flag: true },
  { id: '26-005', status: 'processed', target: '3.50Cr 0.40Mo 0.05Ta', mass: '130 g', route: 'Default',         created: '2026-05-08', delta: '—',     deltaC: 'muted' },
  { id: '26-004', status: 'measured',  target: '3.20Cr 0.40Mo 0.05Ta', mass: '120 g', route: 'Reduced-flux v1', created: '2026-05-06', delta: '±0.31', deltaC: 'green' },
  { id: '26-003', status: 'measured',  target: '3.20Cr 0.40Mo 0.05Ta', mass: '120 g', route: 'Reduced-flux v1', created: '2026-05-04', delta: '±0.61', deltaC: 'yellow', flag: true },
  { id: '26-002', status: 'measured',  target: '3.20Cr 0.40Mo 0.05Ta', mass: '120 g', route: 'Reduced-flux v1', created: '2026-05-02', delta: '±0.24', deltaC: 'green' },
  { id: '26-001', status: 'measured',  target: '3.20Cr 0.40Mo 0.05Ta', mass: '120 g', route: 'Reduced-flux v1', created: '2026-05-01', delta: '±0.18', deltaC: 'green' },
];

const STATUS_LABEL = {
  planned: 'Planned', charged: 'Charged', cast: 'Cast',
  processed: 'Processed', measured: 'Measured', cancelled: 'Cancelled',
};

function TopNav({ active = 'casts', extraTab = null }) {
  const tabs = [
    { id: 'casts', label: 'Casts' },
    { id: 'routes', label: 'Routes' },
    { id: 'feedstocks', label: 'Feedstocks' },
  ];
  if (extraTab) tabs.push(extraTab);
  return (
    <div className="nav">
      <div className="nav-brand">
        <div className="nav-mark">W</div>
        <div className="nav-title">Workflow</div>
      </div>
      <div className="nav-tabs">
        {tabs.map(t => (
          <button key={t.id} className={`nav-tab ${t.id === active ? 'active' : ''}`}>
            {t.label}
            {t.id === 'agent' && <span style={{ marginLeft: 6, display: 'inline-flex', alignItems: 'center' }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--green)' }} />
            </span>}
          </button>
        ))}
      </div>
      <div className="nav-spacer" />
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <AgentNavChip />
        <button className="ghost">Backup…</button>
        <button className="ghost">Restore…</button>
        <button className="ghost">Reset</button>
        <button className="primary">+ New cast</button>
      </div>
    </div>
  );
}

function AgentNavChip() {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '4px 10px', borderRadius: 6,
      border: '1px solid var(--border)', background: 'var(--surface2)',
      fontSize: 11.5, color: 'var(--muted)',
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--green)', boxShadow: '0 0 6px var(--green)' }} />
      <span className="mono" style={{ color: 'var(--text)' }}>agent</span>
      <span style={{ color: 'var(--dim)' }}>·</span>
      <span className="mono xs">⌘`</span>
    </div>
  );
}

function CastsListMock({ rows = CASTS }) {
  const chips = ['All', 'Active', 'Planned', 'Charged', 'Cast', 'Processed', 'Measured'];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ padding: '12px 24px', borderBottom: '1px solid var(--border)', background: 'var(--surface)', display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{ display: 'flex', gap: 4 }}>
          {chips.map((c, i) => (
            <button key={c} style={{
              padding: '5px 11px', borderRadius: 6,
              border: '1px solid ' + (i === 0 ? 'var(--accent)' : 'transparent'),
              background: i === 0 ? 'var(--accent-dim)' : 'transparent',
              color: i === 0 ? 'var(--accent)' : 'var(--muted)',
              fontSize: 12, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6,
            }}>
              {c}
              <span className="mono xs" style={{ color: i === 0 ? 'var(--accent)' : 'var(--dim)' }}>
                {i === 0 ? 10 : i === 1 ? 4 : i === 2 ? 1 : i === 3 ? 1 : i === 4 ? 1 : i === 5 ? 1 : 6}
              </span>
            </button>
          ))}
        </div>
        <div style={{ flex: 1 }} />
        <input placeholder="Search by ID, name, notes…" style={{ width: 240 }} readOnly />
        <button className="ghost">Export CSV…</button>
      </div>

      <div className="stretchy">
        <table className="data">
          <thead>
            <tr>
              <th style={{ width: 130 }}>Cast ID</th>
              <th style={{ width: 110 }}>Status</th>
              <th>Target</th>
              <th style={{ width: 80, textAlign: 'right' }}>Mass</th>
              <th style={{ width: 170 }}>Route</th>
              <th style={{ width: 110 }}>Created</th>
              <th style={{ width: 110, textAlign: 'right' }}>Δ vs target</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id} style={{ background: r.flag ? 'rgba(250,204,21,0.04)' : undefined }}>
                <td className="mono" style={{ fontWeight: 600 }}>
                  {r.flag && <span style={{ color: 'var(--yellow)', marginRight: 5 }}>◆</span>}
                  {r.id}
                </td>
                <td><span className={`pill ${r.status}`}><span className="dot" />{STATUS_LABEL[r.status]}</span></td>
                <td className="mono" style={{ fontSize: 11.5, color: 'var(--muted)' }}>{r.target}</td>
                <td className="num">{r.mass}</td>
                <td style={{ fontSize: 11.5, color: 'var(--muted)' }}>{r.route}</td>
                <td style={{ fontSize: 11, color: 'var(--muted)' }}>{r.created}</td>
                <td className="num" style={{ color: `var(--${r.deltaC})` }}>{r.delta}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─────────────────────────── terminal content ─────────────────────────── */

// One self-contained transcript. Reused across all three placements.
function Transcript({ compact = false }) {
  const pad = compact ? 2 : 3;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: pad }}>
      <UserLine>casts that drifted &gt;0.5% from target — what do they share?</UserLine>

      <ToolCall name="list_casts" args='{filter:"measured"}' result="8 casts" />
      <ToolCall name="compute_delta_to_target" args='ids:["26-001"…"26-008"]' result="3 over threshold" />

      <Block>
        <Line>Three measured casts drifted more than 0.5% from target:</Line>
        <Line dim>{'  '}</Line>
        <Row id="26-003" delta="±0.61" deltaC="yellow" detail="Cr low (−0.40)   Ta high (+0.20)" />
        <Row id="26-006" delta="±0.78" deltaC="yellow" detail="Ta low (−0.50)" />
        <Row id="26-007" delta="±0.92" deltaC="red"    detail="Cr low (−0.60)   Mo low (−0.30)" />
        <Line dim>{'  '}</Line>
        <Line>
          All three ran on the <Em>“Reduced-flux v1”</Em> route. That route's Cr
          recovery is fit from <Mono>n=4</Mono> casts (<Mono>r²=0.71</Mono>) — the
          Cr slope is likely under-fit at the higher charge masses these casts
          used.
        </Line>
        <Line dim>{'  '}</Line>
        <Line>Stage a new route excluding them from the recovery fit?</Line>
      </Block>

      <UserLine>yes, call it "Reduced-flux v2"</UserLine>

      <ToolCall name="create_route" args='name:"Reduced-flux v2", basedOn:"r_a82c", excludeCastIds:["26-003","26-006","26-007"]' />
      <ToolCall name="recompute_recoveries" args='routeId:"r_b14e"' />

      <Block>
        <Line>
          <Glyph color="green">✓</Glyph>{'  '}Created{'  '}<Mono accent>r_b14e</Mono>{'  '}
          <Em>Reduced-flux v2</Em>
        </Line>
        <Line dim>{'  '}</Line>
        <Line>
          Δ vs parent{'   '}
          <Mono green>Cr +12%</Mono>{'   '}
          <Mono green>Mo +4%</Mono>{'   '}
          <Mono red>Ta −2%</Mono>
        </Line>
        <Line>r² improved on 5/8 elements. Route is staged but not active.</Line>
        <Line dim>{'  '}</Line>
        <Line>Open it in the workspace? <Mono dim>(y / n)</Mono></Line>
      </Block>

      <Prompt />
    </div>
  );
}

const term = {
  text: '#d8dee9',
  dim: '#5a6373',
  muted: '#8a93a3',
  green: '#4ade80',
  red: '#f87171',
  yellow: '#facc15',
  accent: '#2dd4bf',
  blue: '#60a5fa',
};

function Line({ children, dim }) {
  return <div style={{ color: dim ? term.dim : term.text }}>{children}</div>;
}
function Block({ children }) {
  return <div style={{ paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 2 }}>{children}</div>;
}
function UserLine({ children }) {
  return (
    <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
      <span style={{ color: term.accent, fontWeight: 700 }}>&gt;</span>
      <span style={{ color: term.text }}>{children}</span>
    </div>
  );
}
function ToolCall({ name, args, result }) {
  return (
    <div style={{
      paddingLeft: 18, display: 'flex', gap: 8, alignItems: 'baseline',
      color: term.muted, fontSize: '0.92em',
    }}>
      <span style={{ color: term.blue }}>⌁</span>
      <span style={{ color: term.text, opacity: 0.85 }}>{name}</span>
      <span style={{ color: term.dim }}>(</span>
      <span style={{ color: term.muted, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{args}</span>
      <span style={{ color: term.dim }}>)</span>
      {result && <>
        <span style={{ color: term.dim }}>→</span>
        <span style={{ color: term.green }}>{result}</span>
      </>}
    </div>
  );
}
function Row({ id, delta, deltaC, detail }) {
  return (
    <div style={{ display: 'flex', gap: 14, paddingLeft: 14 }}>
      <span style={{ color: term.text, fontWeight: 600, minWidth: 60 }}>{id}</span>
      <span style={{ color: term[deltaC], minWidth: 56 }}>{delta}</span>
      <span style={{ color: term.muted }}>{detail}</span>
    </div>
  );
}
function Mono({ children, accent, green, red, dim }) {
  const c = accent ? term.accent : green ? term.green : red ? term.red : dim ? term.dim : term.text;
  return <span style={{ color: c }}>{children}</span>;
}
function Em({ children }) {
  return <span style={{ color: term.text, fontStyle: 'italic' }}>{children}</span>;
}
function Glyph({ children, color }) {
  return <span style={{ color: term[color] || color }}>{children}</span>;
}
function Prompt() {
  return (
    <div style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center' }}>
      <span style={{ color: term.accent, fontWeight: 700 }}>&gt;</span>
      <span style={{
        display: 'inline-block', width: 8, height: 15, background: term.accent,
        animation: 'tmblink 1s steps(1) infinite',
      }} />
    </div>
  );
}

/* ─────────────────────────── context / status strips ─────────────────────────── */

function ContextStrip({ inline = false }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 14,
      padding: inline ? '6px 14px' : '8px 16px',
      background: '#0a0d12',
      borderTop: '1px solid var(--border)',
      borderBottom: inline ? '1px solid var(--border)' : 'none',
      fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--muted)',
      flexShrink: 0,
    }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--green)', boxShadow: '0 0 6px var(--green)' }} />
        <span style={{ color: 'var(--text)' }}>mcp</span>
        <span style={{ color: 'var(--green)' }}>connected</span>
      </span>
      <Sep />
      <span>workflow@localhost:7421</span>
      <Sep />
      <span><b style={{ color: 'var(--text)' }}>11</b> tools</span>
      <Sep />
      <span><b style={{ color: 'var(--text)' }}>10</b> casts · <b style={{ color: 'var(--text)' }}>3</b> routes · <b style={{ color: 'var(--text)' }}>8</b> feedstocks</span>
      <Sep />
      <span>last sync <b style={{ color: 'var(--text)' }}>2s</b></span>
      <div style={{ flex: 1 }} />
      <button style={chipBtn}>⇪ context</button>
      <button style={chipBtn}>tools</button>
      <button style={chipBtn}>history</button>
    </div>
  );
}
function Sep() {
  return <span style={{ color: 'var(--dim)' }}>·</span>;
}
const chipBtn = {
  background: 'transparent', border: '1px solid var(--border)', color: 'var(--muted)',
  padding: '2px 8px', borderRadius: 4, fontSize: 10.5, fontFamily: 'var(--mono)', cursor: 'pointer',
};

/* ─────────────────────────── terminal frame ─────────────────────────── */

function TerminalFrame({ children, tabName = 'workflow agent', extraTabs = [] }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', height: '100%',
      background: '#0a0d12',
    }}>
      {/* tab bar */}
      <div style={{
        display: 'flex', alignItems: 'stretch',
        background: 'var(--surface)', borderBottom: '1px solid var(--border)',
        height: 30, flexShrink: 0,
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          padding: '0 12px', fontSize: 11.5,
          borderRight: '1px solid var(--border)',
          background: '#0a0d12', color: 'var(--text)',
        }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--green)' }} />
          <span className="mono">{tabName}</span>
          <span style={{ color: 'var(--dim)', marginLeft: 4 }}>✕</span>
        </div>
        {extraTabs.map(t => (
          <div key={t} style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '0 12px', fontSize: 11.5,
            borderRight: '1px solid var(--border)',
            color: 'var(--muted)',
          }}>
            <span className="mono">{t}</span>
          </div>
        ))}
        <div style={{
          display: 'flex', alignItems: 'center', padding: '0 8px',
          color: 'var(--dim)', fontSize: 14,
        }}>+</div>
        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '0 12px', fontSize: 11, color: 'var(--muted)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <span className="mono xs" style={{ color: 'var(--dim)' }}>tokens</span>
            <span className="mono xs">8.4k / 200k</span>
          </span>
          <button style={chipBtn}>clear</button>
          <button style={chipBtn}>split</button>
          <button style={chipBtn}>—</button>
        </div>
      </div>

      <div style={{
        flex: 1, overflow: 'auto', minHeight: 0,
        padding: '14px 18px 0',
        fontFamily: 'var(--mono)', fontSize: 12.5, lineHeight: 1.55,
        color: term.text,
      }}>
        <TerminalHeader />
        <Transcript />
      </div>

      <ContextStrip />
    </div>
  );
}

function TerminalHeader() {
  return (
    <div style={{ color: term.dim, marginBottom: 10 }}>
      <div>workflow agent — <span style={{ color: term.muted }}>~/projects/workflow</span></div>
      <div>
        <span>mcp:</span>{' '}
        <span style={{ color: term.accent }}>workflow@localhost:7421</span>{' '}
        <span>·</span>{' '}
        <span style={{ color: term.green }}>connected</span>{' '}
        <span>·</span>{' '}
        <span style={{ color: term.muted }}>11 tools (list_casts, get_cast, create_route, predict_composition, recompute_recoveries, …)</span>
      </div>
      <div style={{ marginTop: 6, color: term.muted }}>
        type <span style={{ color: term.text }}>/help</span> for commands ·{' '}
        <span style={{ color: term.text }}>@cast 26-007</span> to attach state ·{' '}
        <span style={{ color: term.text }}>⌘`</span> to toggle
      </div>
    </div>
  );
}

/* ─────────────────────────── three placements ─────────────────────────── */

/* 1) bottom dock — VS Code style */
function VariantBottomDock() {
  return (
    <div style={shellStyle}>
      <TopNav />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <CastsListMock />
        </div>

        {/* drag handle */}
        <div style={{
          height: 4, background: 'var(--border)', cursor: 'ns-resize',
          flexShrink: 0,
        }} />

        <div style={{ height: 360, flexShrink: 0, borderTop: '1px solid var(--border)' }}>
          <TerminalFrame />
        </div>
      </div>
    </div>
  );
}

/* 2) right rail — persistent side panel */
function VariantRightRail() {
  return (
    <div style={shellStyle}>
      <TopNav />
      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
          <CastsListMock />
        </div>
        <div style={{ width: 4, background: 'var(--border)', cursor: 'ew-resize', flexShrink: 0 }} />
        <div style={{ width: 480, flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
          <TerminalFrame />
        </div>
      </div>
    </div>
  );
}

/* 3) dedicated tab — Agent as a top-level destination */
function VariantAgentTab() {
  return (
    <div style={shellStyle}>
      <TopNav active="agent" extraTab={{ id: 'agent', label: 'Agent' }} />
      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        {/* state inspector */}
        <div style={{
          width: 280, flexShrink: 0, background: 'var(--surface)',
          borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column',
        }}>
          <StateInspector />
        </div>

        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <TerminalFrame tabName="session · drift-analysis" extraTabs={['route-r_b14e', 'predict-26-010']} />
        </div>
      </div>
    </div>
  );
}

function StateInspector() {
  const Section = ({ title, children }) => (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <div style={{
        padding: '10px 14px 6px', fontSize: 10.5, letterSpacing: '0.08em',
        textTransform: 'uppercase', color: 'var(--muted)', fontWeight: 700,
        display: 'flex', alignItems: 'center', gap: 8,
      }}>
        <span>{title}</span>
        <span style={{ flex: 1 }} />
        <span className="mono xs" style={{ color: 'var(--dim)' }}>shared</span>
      </div>
      {children}
    </div>
  );
  const Item = ({ id, label, status, pinned, hot }) => (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8, padding: '6px 14px',
      fontSize: 12, borderLeft: '2px solid ' + (hot ? 'var(--accent)' : 'transparent'),
      background: hot ? 'var(--accent-dim)' : undefined,
    }}>
      {pinned && <span style={{ color: 'var(--accent)' }}>◆</span>}
      <span className="mono" style={{ color: 'var(--text)', minWidth: 56 }}>{id}</span>
      <span style={{ color: 'var(--muted)', fontSize: 11.5, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
      {status && <span className={`pill ${status}`} style={{ transform: 'scale(0.85)' }}><span className="dot" />{STATUS_LABEL[status]}</span>}
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'auto' }}>
      <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>session</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--green)', boxShadow: '0 0 6px var(--green)' }} />
          <span style={{ fontSize: 13, fontWeight: 600 }}>drift-analysis</span>
        </div>
        <div className="mono xs" style={{ color: 'var(--dim)', marginTop: 4 }}>
          started 14m ago · 12 tool calls
        </div>
      </div>

      <Section title="In Context">
        <Item id="26-003" label="3.20Cr 0.40Mo 0.05Ta" status="measured" pinned />
        <Item id="26-006" label="3.50Cr 0.40Mo 0.05Ta" status="measured" pinned />
        <Item id="26-007" label="3.50Cr 0.40Mo 0.05Ta" status="measured" pinned hot />
        <Item id="r_a82c" label="Reduced-flux v1 (route)" />
        <Item id="r_b14e" label="Reduced-flux v2 (staged)" hot />
      </Section>

      <Section title="Available Tools">
        <ToolItem name="list_casts"             desc="filter by status / route" />
        <ToolItem name="get_cast"               desc="full cast incl. recovery" />
        <ToolItem name="create_route"           desc="stage from a parent route" />
        <ToolItem name="recompute_recoveries"   desc="re-fit a route" hot />
        <ToolItem name="predict_composition"    desc="apply recoveries to a charge" />
        <ToolItem name="compute_delta_to_target" desc="measured − target" />
        <ToolItem name="list_feedstocks"        desc="composition + on-hand mass" />
        <ToolItem name="export_csv"             desc="casts | routes | feedstocks" />
      </Section>

      <Section title="Recent">
        <Item id="r_b14e" label="staged route" hot />
        <Item id="—" label="3 casts flagged drift" />
        <Item id="—" label="recoveries recomputed" />
      </Section>
    </div>
  );
}
function ToolItem({ name, desc, hot }) {
  return (
    <div style={{
      padding: '5px 14px', fontSize: 11.5,
      borderLeft: '2px solid ' + (hot ? 'var(--blue)' : 'transparent'),
      background: hot ? 'var(--blue-dim)' : undefined,
      display: 'flex', flexDirection: 'column', gap: 1,
    }}>
      <span className="mono" style={{ color: hot ? 'var(--blue)' : 'var(--text)', fontSize: 11.5 }}>{name}</span>
      <span style={{ color: 'var(--muted)', fontSize: 10.5 }}>{desc}</span>
    </div>
  );
}

const shellStyle = {
  display: 'flex', flexDirection: 'column', height: '100%', width: '100%',
  background: 'var(--bg)', color: 'var(--text)',
  fontFamily: 'var(--font)',
  overflow: 'hidden',
};

/* ─────────────────────────── mount canvas ─────────────────────────── */

function App() {
  return (
    <DesignCanvas defaultZoom={0.55}>
      <DCSection
        id="placements"
        title="Terminal in Workflow"
        subtitle="Three placements for an embedded agent that can see app state. Same transcript, same chrome — only the dock changes."
      >
        <DCArtboard id="bottom"   label="A · Bottom dock — VS Code style"  width={1440} height={900}>
          <VariantBottomDock />
        </DCArtboard>
        <DCArtboard id="right"    label="B · Right rail — persistent panel" width={1440} height={900}>
          <VariantRightRail />
        </DCArtboard>
        <DCArtboard id="tab"      label="C · Dedicated tab — full-bleed session" width={1440} height={900}>
          <VariantAgentTab />
        </DCArtboard>
      </DCSection>

      <DCSection
        id="notes"
        title="What's mocked"
        subtitle="A single agent turn: user asks about drift → agent inspects state via MCP tools → suggests a fix → user confirms → agent stages a new route. The Δ column on row 26-007 in the Casts list reacts to this in real apps; here it's static."
      >
      </DCSection>
    </DesignCanvas>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
