// agent.js — workflow agent runtime.
// Slash commands run locally against the real app state. Free-form input is
// routed to window.claude.complete with a compact state snapshot.
//
// Every agent turn returns an array of history entries:
//   { kind: 'user'   , text }
//   { kind: 'text'   , text }
//   { kind: 'info'   , text }
//   { kind: 'error'  , text }
//   { kind: 'tool'   , name, args, result? }
//   { kind: 'rows'   , cols, rows, align?, colors? }
//   { kind: 'banner' }
//   { kind: '__clear'}        // signal to scrollback
//   { kind: '__history' }     // signal to dump history (handled in dock)

(function () {

  /* ─────────── helpers ─────────── */

  const STATUS_RANK = { planned: 0, charged: 1, cast: 2, processed: 3, measured: 4, cancelled: -1 };
  const ACTIVE = new Set(['planned', 'charged', 'cast', 'processed']);

  function fmtTarget(t) {
    return Object.entries(t || {})
      .map(([k, v]) => `${(+v).toFixed(2)}${k}`)
      .join(' ');
  }
  function fmtComp(c, top = 6) {
    const entries = Object.entries(c || {}).sort((a, b) => b[1] - a[1]).slice(0, top);
    return entries.map(([k, v]) => `${(+v).toFixed(2)}${k}`).join(' ');
  }
  function castDelta(c) {
    if (!c.measured?.composition || !c.target) return null;
    const meas = c.measured.composition;
    let sum = 0;
    for (const el of Object.keys(c.target)) sum += Math.abs((meas[el] ?? 0) - c.target[el]);
    return sum;
  }
  function castDeltaDetail(c) {
    if (!c.measured?.composition || !c.target) return '';
    const meas = c.measured.composition;
    const items = [];
    for (const el of Object.keys(c.target)) {
      const d = (meas[el] ?? 0) - c.target[el];
      if (Math.abs(d) >= 0.1) items.push(`${el} ${d > 0 ? '+' : ''}${d.toFixed(2)}`);
    }
    return items.slice(0, 3).join('  ');
  }
  function routeName(state, id) {
    return state.routes.find(r => r.id === id)?.name || '—';
  }
  function findRoute(state, q) {
    if (!q) return null;
    const ql = q.toLowerCase();
    return state.routes.find(r =>
      r.id === q ||
      r.id === 'r_' + q ||
      r.id.replace(/^r_/, '') === q ||
      (r.name || '').toLowerCase() === ql
    );
  }
  function findCast(state, q) {
    if (!q) return null;
    const ql = q.toLowerCase();
    return state.casts.find(c => (c.id || '').toLowerCase() === ql);
  }
  function nowIso() { return new Date().toISOString(); }

  function propose({ summary, destructive, preview, apply }) {
    return { kind: 'propose', summary, destructive: !!destructive, action: { preview, apply } };
  }

  /* ─────────── slash commands ─────────── */

  const commands = {

    help() {
      return [
        { kind: 'tool', name: 'help' },
        { kind: 'text', text: 'read' },
        { kind: 'info', text: '  /casts [filter]     list casts. filter: active | planned | charged | cast | processed | measured' },
        { kind: 'info', text: '  /cast <id>          show one cast in full' },
        { kind: 'info', text: '  /routes             list routes' },
        { kind: 'info', text: '  /route <id|name>    show one route' },
        { kind: 'info', text: '  /feedstocks         list feedstocks' },
        { kind: 'info', text: '  /drift [thresh]     measured casts with |Δ| > thresh (default 0.5)' },
        { kind: 'info', text: '  /state              workspace summary' },
        { kind: 'spacer' },
        { kind: 'text', text: 'files' },
        { kind: 'info', text: '  /grant              pick a directory to share with the agent' },
        { kind: 'info', text: '  /files              list files in the granted directory' },
        { kind: 'info', text: '  /read <path>        read a file & attach for the agent to see' },
        { kind: 'info', text: '  /attached           list currently-attached files' },
        { kind: 'info', text: '  /detach <name>      drop an attachment' },
        { kind: 'info', text: '  /forget-dir         revoke the granted directory' },
        { kind: 'info', text: '  (you can also drag files onto the terminal)' },
        { kind: 'spacer' },
        { kind: 'text', text: 'write (proposes — confirm with y / n)' },
        { kind: 'info', text: '  /new-route <name>                                 create empty route' },
        { kind: 'info', text: '  /fork-route <id|name> <new-name> [exclude a,b]    clone, optionally drop casts' },
        { kind: 'info', text: '  /route-include <route> <cast> [cast...]           add casts to a route' },
        { kind: 'info', text: '  /route-exclude <route> <cast> [cast...]           remove casts from a route' },
        { kind: 'info', text: '  /route-rename <id|name> <new-name>                rename a route' },
        { kind: 'info', text: '  /set-target   <cast> <El> <pct> [...]             update target composition' },
        { kind: 'info', text: '  /set-measured <cast> <El> <pct> [...]             update measured composition' },
        { kind: 'info', text: '  /import-measurements <file>                       parse a cast-comp CSV → propose all updates at once' },
        { kind: 'info', text: '  /note <cast> <text>                               append a note to a cast' },
        { kind: 'info', text: '  /cancel <cast>                                    mark planned cast cancelled' },
        { kind: 'spacer' },
        { kind: 'text', text: 'other' },
        { kind: 'info', text: '  /open <id>          open a cast in the main view' },
        { kind: 'info', text: '  /clear              clear scrollback' },
        { kind: 'spacer' },
        { kind: 'text', text: 'anything else → routed to the agent with current state + attachments as context.' },
      ];
    },

    casts(state, args) {
      const filter = args[0];
      let arr = state.casts.slice();
      if (filter === 'active') arr = arr.filter(c => ACTIVE.has(c.status));
      else if (filter) arr = arr.filter(c => c.status === filter);
      arr.sort((a, b) => (b.id || '').localeCompare(a.id || ''));

      const rows = arr.slice(0, 30).map(c => {
        const d = castDelta(c);
        return {
          cells: [
            c.id,
            c.status,
            fmtTarget(c.target) || '—',
            c.mass ? `${(+c.mass).toFixed(0)} g` : '—',
            routeName(state, c.routeId),
            d == null ? '—' : `±${d.toFixed(2)}`,
          ],
          colors: [
            'text', 'pill:' + c.status, 'muted', 'muted', 'muted',
            d == null ? 'muted' : d < 0.3 ? 'green' : d < 0.8 ? 'yellow' : 'red',
          ],
        };
      });

      return [
        { kind: 'tool', name: 'list_casts', args: filter ? `filter:"${filter}"` : '', result: `${arr.length} cast${arr.length === 1 ? '' : 's'}` },
        rows.length ? {
          kind: 'rows',
          cols: ['ID', 'STATUS', 'TARGET', 'MASS', 'ROUTE', 'Δ'],
          rows,
          align: ['l', 'l', 'l', 'r', 'l', 'r'],
        } : { kind: 'info', text: '  (no casts match)' },
        arr.length > 30 && { kind: 'info', text: `  … ${arr.length - 30} more (refine with a filter)` },
      ].filter(Boolean);
    },

    cast(state, args) {
      const id = args[0];
      if (!id) return [{ kind: 'error', text: 'usage: /cast <id>' }];
      const c = state.casts.find(x => x.id?.toLowerCase() === id.toLowerCase());
      if (!c) return [{ kind: 'error', text: `no cast "${id}"` }];

      const out = [
        { kind: 'tool', name: 'get_cast', args: `id:"${c.id}"`, result: c.status },
      ];
      const lines = [
        ['id',       c.id],
        ['name',     c.name || '—'],
        ['status',   c.status],
        ['route',    routeName(state, c.routeId)],
        ['target',   fmtTarget(c.target) || '—'],
        ['mass',     c.mass ? `${(+c.mass).toFixed(2)} g` : '—'],
        ['created',  (c.created || '').slice(0, 10)],
      ];
      if (c.measured?.composition) {
        lines.push(['measured', fmtComp(c.measured.composition)]);
        const d = castDelta(c);
        if (d != null) lines.push(['Δ vs target', `±${d.toFixed(2)}   ${castDeltaDetail(c)}`]);
      }
      if (c.notes) lines.push(['notes', c.notes]);
      for (const [k, v] of lines) out.push({ kind: 'kv', key: k, value: v });

      // charge breakdown
      const fsById = Object.fromEntries(state.feedstocks.map(f => [f.id, f]));
      const charge = Object.entries(c.chargeActual || {}).filter(([, m]) => m > 0);
      if (charge.length) {
        out.push({ kind: 'info', text: '  charge:' });
        for (const [fsId, m] of charge) {
          const name = fsById[fsId]?.name || fsId;
          out.push({ kind: 'kv', key: '    ' + name, value: `${(+m).toFixed(2)} g` });
        }
      }
      return out;
    },

    routes(state) {
      return [
        { kind: 'tool', name: 'list_routes', result: `${state.routes.length} route${state.routes.length === 1 ? '' : 's'}` },
        {
          kind: 'rows',
          cols: ['ID', 'NAME', 'CASTS', 'UPDATED'],
          rows: state.routes.map(r => ({
            cells: [
              r.id.replace(/^r_/, ''),
              r.name,
              String((r.includedCastIds || []).length),
              (r.updated || r.created || '').slice(0, 10),
            ],
            colors: ['mono-dim', 'text', 'muted', 'muted'],
          })),
          align: ['l', 'l', 'r', 'l'],
        },
      ];
    },

    route(state, args) {
      const q = args[0];
      if (!q) return [{ kind: 'error', text: 'usage: /route <id|name>' }];
      const r = state.routes.find(x =>
        x.id === q || x.id === 'r_' + q || x.name.toLowerCase() === q.toLowerCase()
      );
      if (!r) return [{ kind: 'error', text: `no route matching "${q}"` }];
      const out = [
        { kind: 'tool', name: 'get_route', args: `id:"${r.id}"`, result: `${r.includedCastIds.length} casts` },
        { kind: 'kv', key: 'id',          value: r.id },
        { kind: 'kv', key: 'name',        value: r.name },
        { kind: 'kv', key: 'description', value: r.description || '—' },
        { kind: 'kv', key: 'included',    value: r.includedCastIds.join(', ') || '(none)' },
      ];
      const opts = r.elementOptions || {};
      const overridden = Object.entries(opts).filter(([, o]) =>
        o.forceMode !== 'free' || o.useCustomSlope
      );
      if (overridden.length) {
        out.push({ kind: 'info', text: '  overrides:' });
        for (const [el, o] of overridden) {
          const bits = [];
          if (o.forceMode === 'zero') bits.push('intercept=0');
          if (o.forceMode === 'custom') bits.push(`intercept=${o.customIntercept}`);
          if (o.useCustomSlope) bits.push(`slope=${o.customSlope}`);
          out.push({ kind: 'kv', key: '    ' + el, value: bits.join('  ') });
        }
      }
      return out;
    },

    feedstocks(state) {
      return [
        { kind: 'tool', name: 'list_feedstocks', result: `${state.feedstocks.length} feedstock${state.feedstocks.length === 1 ? '' : 's'}` },
        {
          kind: 'rows',
          cols: ['NAME', 'COMPOSITION'],
          rows: state.feedstocks.map(f => ({
            cells: [f.name, fmtComp(f.composition, 5)],
            colors: ['text', 'muted'],
          })),
          align: ['l', 'l'],
        },
      ];
    },

    fs(state) { return commands.feedstocks(state); },

    drift(state, args) {
      const threshArg = args[0];
      const thresh = threshArg != null ? parseFloat(threshArg) : 0.5;
      if (Number.isNaN(thresh)) return [{ kind: 'error', text: 'usage: /drift [threshold]' }];
      const measured = state.casts.filter(c => c.status === 'measured' && c.measured?.composition);
      const flagged = [];
      for (const c of measured) {
        const d = castDelta(c);
        if (d != null && d > thresh) flagged.push({ c, d });
      }
      flagged.sort((a, b) => b.d - a.d);

      return [
        { kind: 'tool', name: 'compute_delta_to_target', args: `threshold:${thresh}`, result: `${flagged.length} / ${measured.length} over` },
        flagged.length ? {
          kind: 'rows',
          cols: ['ID', 'Δ', 'BREAKDOWN', 'ROUTE'],
          rows: flagged.map(({ c, d }) => ({
            cells: [c.id, `±${d.toFixed(2)}`, castDeltaDetail(c) || '—', routeName(state, c.routeId)],
            colors: ['text', d > 0.8 ? 'red' : 'yellow', 'muted', 'muted'],
          })),
          align: ['l', 'r', 'l', 'l'],
        } : { kind: 'info', text: `  no casts above ±${thresh}` },
      ];
    },

    state(state) {
      const c = state.casts.length;
      const r = state.routes.length;
      const f = state.feedstocks.length;
      const byStatus = {};
      for (const cs of state.casts) byStatus[cs.status] = (byStatus[cs.status] || 0) + 1;
      const elements = window.workflowStore.allElements(state);
      return [
        { kind: 'tool', name: 'state_summary' },
        { kind: 'kv', key: 'casts',      value: `${c}  (${Object.entries(byStatus).map(([k, n]) => `${n} ${k}`).join(', ') || 'none'})` },
        { kind: 'kv', key: 'routes',     value: String(r) },
        { kind: 'kv', key: 'feedstocks', value: String(f) },
        { kind: 'kv', key: 'elements',   value: elements.join(' ') || '—' },
        { kind: 'kv', key: 'storage',    value: 'localStorage://workflow_v1' },
      ];
    },

    clear() { return [{ kind: '__clear' }]; },

    open(state, args, ctx) {
      const id = args[0];
      if (!id) return [{ kind: 'error', text: 'usage: /open <cast-id>' }];
      const c = state.casts.find(x => x.id?.toLowerCase() === id.toLowerCase());
      if (!c) return [{ kind: 'error', text: `no cast "${id}"` }];
      ctx?.onNav?.({ tab: 'casts', castId: c.id });
      return [
        { kind: 'tool', name: 'open_in_view', args: `id:"${c.id}"`, result: 'opened' },
      ];
    },

    /* writes — each returns a 'propose' entry; the dock asks for y/n */

    'new-route'(state, args) {
      const name = args.join(' ').trim();
      if (!name) return [{ kind: 'error', text: 'usage: /new-route <name>' }];
      return [propose({
        summary: `create empty route "${name}"`,
        preview: [
          { kind: 'kv', key: 'name',        value: name },
          { kind: 'kv', key: 'description', value: '—' },
          { kind: 'kv', key: 'casts',       value: '(none)' },
        ],
        apply(s) {
          const r = window.workflowStore.newRoute({ name });
          return {
            newState: { ...s, routes: [...s.routes, r] },
            lines: [
              { kind: 'tool', name: 'create_route', args: `name:"${name}"`, result: r.id },
              { kind: 'text', text: `created · staged route ${r.id}` },
            ],
            navigate: { tab: 'routes', routeId: r.id },
          };
        },
      })];
    },

    'fork-route'(state, args) {
      if (args.length < 2) return [{ kind: 'error', text: 'usage: /fork-route <id|name> <new-name> [exclude <id,id,…>]' }];
      const src = findRoute(state, args[0]);
      if (!src) return [{ kind: 'error', text: `no route "${args[0]}"` }];
      let excludeIds = [];
      let nameTokens = args.slice(1);
      const ei = nameTokens.findIndex(t => t.toLowerCase() === 'exclude');
      if (ei >= 0) {
        excludeIds = (nameTokens[ei + 1] || '').split(',').map(s => s.trim()).filter(Boolean);
        nameTokens = nameTokens.slice(0, ei);
      }
      const newName = nameTokens.join(' ').trim() || (src.name + ' v2');
      const excludeSet = new Set(excludeIds);
      const unknownExcl = excludeIds.filter(id => !state.casts.some(c => c.id === id));
      if (unknownExcl.length) return [{ kind: 'error', text: `unknown cast id(s): ${unknownExcl.join(', ')}` }];
      const kept = (src.includedCastIds || []).filter(id => !excludeSet.has(id));

      return [propose({
        summary: `fork "${src.name}" → "${newName}"`,
        preview: [
          { kind: 'kv', key: 'new name',  value: newName },
          { kind: 'kv', key: 'based on',  value: `${src.name}  (${src.id})` },
          { kind: 'kv', key: 'casts',     value: `${kept.length} kept` + (excludeIds.length ? `, ${excludeIds.length} excluded` : '') },
          excludeIds.length && { kind: 'kv', key: 'excluding', value: excludeIds.join(', ') },
        ].filter(Boolean),
        apply(s) {
          const r = window.workflowStore.newRoute({
            name: newName,
            description: `Forked from ${src.name}` + (excludeIds.length ? ` · excluded ${excludeIds.join(', ')}` : ''),
            includedCastIds: kept,
            elementOptions: JSON.parse(JSON.stringify(src.elementOptions || {})),
          });
          return {
            newState: { ...s, routes: [...s.routes, r] },
            lines: [
              { kind: 'tool', name: 'create_route', args: `name:"${newName}", basedOn:"${src.id}"`, result: r.id },
              { kind: 'text', text: `created · ${r.name}  (${kept.length} casts)` },
            ],
            navigate: { tab: 'routes', routeId: r.id },
          };
        },
      })];
    },

    'route-include'(state, args) {
      if (args.length < 2) return [{ kind: 'error', text: 'usage: /route-include <route> <cast> [cast …]' }];
      const route = findRoute(state, args[0]);
      if (!route) return [{ kind: 'error', text: `no route "${args[0]}"` }];
      const castIds = args.slice(1);
      const set = new Set(route.includedCastIds || []);
      const unknown = castIds.filter(id => !state.casts.some(c => c.id === id));
      if (unknown.length) return [{ kind: 'error', text: `unknown cast id(s): ${unknown.join(', ')}` }];
      const adding = castIds.filter(id => !set.has(id));
      if (!adding.length) return [{ kind: 'info', text: '(those casts are already in this route)' }];

      return [propose({
        summary: `add ${adding.length} cast(s) to "${route.name}"`,
        preview: [
          { kind: 'kv', key: 'route', value: route.name },
          { kind: 'kv', key: 'add',   value: adding.join(', ') },
          { kind: 'kv', key: 'after', value: `${(route.includedCastIds || []).length + adding.length} cast(s)  (was ${(route.includedCastIds || []).length})` },
        ],
        apply(s) {
          return {
            newState: {
              ...s,
              routes: s.routes.map(r => r.id === route.id
                ? { ...r, includedCastIds: [...(r.includedCastIds || []), ...adding], updated: nowIso() }
                : r),
            },
            lines: [
              { kind: 'tool', name: 'update_route', args: `id:"${route.id}", add:[${adding.length}]`, result: 'ok' },
              { kind: 'text', text: `${route.name}: added ${adding.length} cast(s)` },
            ],
          };
        },
      })];
    },

    'route-exclude'(state, args) {
      if (args.length < 2) return [{ kind: 'error', text: 'usage: /route-exclude <route> <cast> [cast …]' }];
      const route = findRoute(state, args[0]);
      if (!route) return [{ kind: 'error', text: `no route "${args[0]}"` }];
      const castIds = args.slice(1);
      const set = new Set(route.includedCastIds || []);
      const removing = castIds.filter(id => set.has(id));
      if (!removing.length) return [{ kind: 'info', text: '(none of those casts are in this route)' }];

      return [propose({
        summary: `remove ${removing.length} cast(s) from "${route.name}"`,
        preview: [
          { kind: 'kv', key: 'route',  value: route.name },
          { kind: 'kv', key: 'remove', value: removing.join(', ') },
          { kind: 'kv', key: 'after',  value: `${(route.includedCastIds || []).length - removing.length} cast(s)  (was ${(route.includedCastIds || []).length})` },
        ],
        apply(s) {
          const rm = new Set(removing);
          return {
            newState: {
              ...s,
              routes: s.routes.map(r => r.id === route.id
                ? { ...r, includedCastIds: (r.includedCastIds || []).filter(id => !rm.has(id)), updated: nowIso() }
                : r),
            },
            lines: [
              { kind: 'tool', name: 'update_route', args: `id:"${route.id}", remove:[${removing.length}]`, result: 'ok' },
              { kind: 'text', text: `${route.name}: removed ${removing.length} cast(s)` },
            ],
          };
        },
      })];
    },

    'route-rename'(state, args) {
      if (args.length < 2) return [{ kind: 'error', text: 'usage: /route-rename <id|name> <new-name>' }];
      const route = findRoute(state, args[0]);
      if (!route) return [{ kind: 'error', text: `no route "${args[0]}"` }];
      const newName = args.slice(1).join(' ').trim();
      if (!newName) return [{ kind: 'error', text: 'new name cannot be empty' }];
      if (newName === route.name) return [{ kind: 'info', text: '(name unchanged)' }];
      return [propose({
        summary: `rename "${route.name}" → "${newName}"`,
        preview: [
          { kind: 'kv', key: 'from', value: route.name },
          { kind: 'kv', key: 'to',   value: newName },
        ],
        apply(s) {
          return {
            newState: {
              ...s,
              routes: s.routes.map(r => r.id === route.id ? { ...r, name: newName, updated: nowIso() } : r),
            },
            lines: [
              { kind: 'tool', name: 'update_route', args: `id:"${route.id}", name:"${newName}"`, result: 'ok' },
              { kind: 'text', text: `renamed → ${newName}` },
            ],
          };
        },
      })];
    },

    'note'(state, args) {
      if (args.length < 2) return [{ kind: 'error', text: 'usage: /note <cast-id> <text>' }];
      const c = findCast(state, args[0]);
      if (!c) return [{ kind: 'error', text: `no cast "${args[0]}"` }];
      const text = args.slice(1).join(' ');
      return [propose({
        summary: `append note to ${c.id}`,
        preview: [
          { kind: 'kv', key: 'cast', value: c.id },
          { kind: 'kv', key: 'note', value: text },
        ],
        apply(s) {
          const nextNotes = (c.notes ? c.notes + '\n' : '') + text;
          return {
            newState: {
              ...s,
              casts: s.casts.map(x => x.id === c.id ? { ...x, notes: nextNotes, updated: nowIso() } : x),
            },
            lines: [
              { kind: 'tool', name: 'update_cast', args: `id:"${c.id}", note:+1`, result: 'ok' },
              { kind: 'text', text: `note added to ${c.id}` },
            ],
          };
        },
      })];
    },

    'cancel'(state, args) {
      if (!args[0]) return [{ kind: 'error', text: 'usage: /cancel <cast-id>' }];
      const c = findCast(state, args[0]);
      if (!c) return [{ kind: 'error', text: `no cast "${args[0]}"` }];
      if (c.status !== 'planned') return [{ kind: 'error', text: `cast ${c.id} is ${c.status} — only planned casts can be cancelled` }];
      return [propose({
        summary: `cancel cast ${c.id}`,
        destructive: true,
        preview: [
          { kind: 'kv', key: 'cast',   value: c.id },
          { kind: 'kv', key: 'status', value: 'planned → cancelled' },
          { kind: 'kv', key: 'target', value: fmtTarget(c.target) || '—' },
        ],
        apply(s) {
          return {
            newState: {
              ...s,
              casts: s.casts.map(x => x.id === c.id ? { ...x, status: 'cancelled', updated: nowIso() } : x),
            },
            lines: [
              { kind: 'tool', name: 'update_cast', args: `id:"${c.id}", status:"cancelled"`, result: 'ok' },
              { kind: 'text', text: `${c.id} cancelled` },
            ],
          };
        },
      })];
    },

    /* ──────── file access ──────── */

    async grant(state, args, ctx) {
      if (!window.workflowFiles) return [{ kind: 'error', text: 'file access not loaded' }];
      if (!window.workflowFiles.supported) return [{ kind: 'error', text: 'File System Access API is not available in this browser. Drag-and-drop into the terminal works instead.' }];
      try {
        const name = await window.workflowFiles.pickDirectory();
        return [
          { kind: 'tool', name: 'grant_directory', result: name },
          { kind: 'text', text: `granted access to "${name}". use /files to list, /read <path> to load.` },
        ];
      } catch (e) {
        if (e.name === 'AbortError') return [{ kind: 'info', text: '(cancelled)' }];
        return [{ kind: 'error', text: `grant failed: ${e.message || e}` }];
      }
    },

    async files(state, args, ctx) {
      if (!window.workflowFiles) return [{ kind: 'error', text: 'file access not loaded' }];
      const st = window.workflowFiles.status();
      if (!st.granted) {
        const hint = st.supported ? 'run /grant to pick a directory, or drag files onto the terminal.'
                                  : 'drag files onto the terminal to attach them for this session.';
        return [{ kind: 'info', text: '(no directory granted) ' + hint }];
      }
      try {
        const list = await window.workflowFiles.listFiles();
        const attachedNames = new Set((ctx?.attachments || []).map(a => a.name));
        return [
          { kind: 'tool', name: 'list_files', args: `dir:"${st.name}"`, result: `${list.length} file(s)` },
          {
            kind: 'rows',
            cols: ['PATH', 'SIZE', 'ATTACHED'],
            rows: list.map(f => ({
              cells: [f.path, formatBytes(f.size), attachedNames.has(f.path) ? '✓' : ''],
              colors: ['text', 'muted', 'green'],
            })),
            align: ['l', 'r', 'l'],
          },
        ];
      } catch (e) {
        return [{ kind: 'error', text: `list failed: ${e.message || e}` }];
      }
    },

    async read(state, args, ctx) {
      if (!args[0]) return [{ kind: 'error', text: 'usage: /read <path>' }];
      const path = args.join(' ');
      if (!window.workflowFiles?.status().granted) {
        return [{ kind: 'error', text: 'no directory granted — run /grant first, or drag a file in.' }];
      }
      try {
        const text = await window.workflowFiles.readText(path);
        ctx?.attach?.({ name: path, kind: 'text', size: text.length, text });
        const previewLines = text.split('\n').slice(0, 6);
        return [
          { kind: 'tool', name: 'read_file', args: `path:"${path}"`, result: `${formatBytes(text.length)} attached` },
          ...previewLines.map(line => ({ kind: 'info', text: '  ' + (line.length > 110 ? line.slice(0, 110) + '…' : line) })),
          text.split('\n').length > 6 ? { kind: 'info', text: `  … +${text.split('\n').length - 6} lines` } : null,
        ].filter(Boolean);
      } catch (e) {
        return [{ kind: 'error', text: `read failed: ${e.message || e}` }];
      }
    },

    attached(state, args, ctx) {
      const atts = ctx?.attachments || [];
      if (!atts.length) return [{ kind: 'info', text: '(no attachments)' }];
      return [
        { kind: 'tool', name: 'list_attachments', result: `${atts.length}` },
        {
          kind: 'rows',
          cols: ['NAME', 'SIZE', 'KIND'],
          rows: atts.map(a => ({
            cells: [a.name, formatBytes(a.size), a.kind || 'text'],
            colors: ['text', 'muted', 'muted'],
          })),
          align: ['l', 'r', 'l'],
        },
      ];
    },

    detach(state, args, ctx) {
      if (!args[0]) return [{ kind: 'error', text: 'usage: /detach <name>' }];
      const name = args.join(' ');
      const found = (ctx?.attachments || []).some(a => a.name === name);
      if (!found) return [{ kind: 'error', text: `no attachment "${name}"` }];
      ctx?.detach?.(name);
      return [
        { kind: 'tool', name: 'detach', args: `name:"${name}"`, result: 'removed' },
      ];
    },

    'forget-dir'(state, args, ctx) {
      if (!window.workflowFiles) return [{ kind: 'error', text: 'file access not loaded' }];
      window.workflowFiles.revoke();
      return [{ kind: 'tool', name: 'forget_directory', result: 'ok' }];
    },

    /* ──────── filling in cast data ──────── */

    'set-measured'(state, args) {
      if (args.length < 3 || args.length % 2 === 0) {
        return [{ kind: 'error', text: 'usage: /set-measured <cast-id> <El> <pct> [<El> <pct> ...]' }];
      }
      const c = findCast(state, args[0]);
      if (!c) return [{ kind: 'error', text: `no cast "${args[0]}"` }];

      const updates = {};
      for (let i = 1; i < args.length; i += 2) {
        const el = args[i];
        const v = parseFloat(args[i + 1]);
        if (!/^[A-Z][a-z]?$/.test(el)) return [{ kind: 'error', text: `invalid element symbol: ${el}` }];
        if (Number.isNaN(v)) return [{ kind: 'error', text: `invalid number for ${el}: ${args[i + 1]}` }];
        updates[el] = v;
      }

      const before = c.measured?.composition || {};
      const merged = { ...before, ...updates };

      return [propose({
        summary: `set measured composition on ${c.id}`,
        preview: [
          { kind: 'kv', key: 'cast',   value: c.id },
          { kind: 'kv', key: 'before', value: Object.keys(before).length ? fmtComp(before) : '(none)' },
          { kind: 'kv', key: 'after',  value: fmtComp(merged) },
          c.status !== 'measured' && { kind: 'kv', key: 'status', value: `${c.status} → measured` },
        ].filter(Boolean),
        apply(s) {
          return {
            newState: {
              ...s,
              casts: s.casts.map(x => x.id === c.id ? {
                ...x,
                measured: { composition: merged, recordedAt: c.measured?.recordedAt || nowIso() },
                status: 'measured',
                updated: nowIso(),
              } : x),
            },
            lines: [
              { kind: 'tool', name: 'update_cast', args: `id:"${c.id}", measured:+${Object.keys(updates).length}`, result: 'ok' },
              { kind: 'text', text: `${c.id} measurement updated` },
            ],
          };
        },
      })];
    },

    'set-target'(state, args) {
      if (args.length < 3 || args.length % 2 === 0) {
        return [{ kind: 'error', text: 'usage: /set-target <cast-id> <El> <pct> [<El> <pct> ...]' }];
      }
      const c = findCast(state, args[0]);
      if (!c) return [{ kind: 'error', text: `no cast "${args[0]}"` }];
      const updates = {};
      for (let i = 1; i < args.length; i += 2) {
        const el = args[i];
        const v = parseFloat(args[i + 1]);
        if (!/^[A-Z][a-z]?$/.test(el)) return [{ kind: 'error', text: `invalid element symbol: ${el}` }];
        if (Number.isNaN(v)) return [{ kind: 'error', text: `invalid number for ${el}: ${args[i + 1]}` }];
        updates[el] = v;
      }
      const merged = { ...(c.target || {}), ...updates };
      return [propose({
        summary: `set target on ${c.id}`,
        preview: [
          { kind: 'kv', key: 'cast',   value: c.id },
          { kind: 'kv', key: 'before', value: fmtTarget(c.target) || '(none)' },
          { kind: 'kv', key: 'after',  value: fmtTarget(merged) },
        ],
        apply(s) {
          return {
            newState: {
              ...s,
              casts: s.casts.map(x => x.id === c.id ? { ...x, target: merged, updated: nowIso() } : x),
            },
            lines: [
              { kind: 'tool', name: 'update_cast', args: `id:"${c.id}", target:${Object.keys(updates).length}`, result: 'ok' },
              { kind: 'text', text: `${c.id} target updated` },
            ],
          };
        },
      })];
    },

    /* ──────── composite import ──────── */

    async 'import-measurements'(state, args, ctx) {
      if (!args[0]) return [{ kind: 'error', text: 'usage: /import-measurements <filename>' }];
      const path = args.join(' ');
      let text;
      const att = (ctx?.attachments || []).find(a => a.name === path);
      if (att) text = att.text;
      else {
        if (!window.workflowFiles?.status().granted) {
          return [{ kind: 'error', text: `"${path}" not attached and no directory granted — drag the file in or run /grant.` }];
        }
        try { text = await window.workflowFiles.readText(path); }
        catch (e) { return [{ kind: 'error', text: `read failed: ${e.message || e}` }]; }
      }

      let parsed;
      try { parsed = window.parseCastCompositions(text); }
      catch (e) { return [{ kind: 'error', text: `parse failed: ${e.message || e}` }]; }

      const rows = Object.entries(parsed);
      const updates = [];
      const skippedUnknown = [];
      for (const [castId, data] of rows) {
        const c = state.casts.find(x => x.id === castId);
        if (!c) { skippedUnknown.push(castId); continue; }
        const comp = data.finalComposition || {};
        if (!Object.keys(comp).length) continue;
        const before = c.measured?.composition || {};
        let changed = false;
        for (const [el, v] of Object.entries(comp)) {
          if (before[el] == null || Math.abs(before[el] - v) > 0.001) { changed = true; break; }
        }
        if (changed) {
          updates.push({ castId, c, before, after: { ...before, ...comp }, isNew: !c.measured });
        }
      }

      const previewLines = [
        { kind: 'tool', name: 'parse_csv', args: `file:"${path}"`, result: `${rows.length} row(s), ${updates.length} change(s)` },
      ];
      if (skippedUnknown.length) {
        previewLines.push({ kind: 'info', text: `  skipped (no matching cast): ${skippedUnknown.slice(0, 8).join(', ')}${skippedUnknown.length > 8 ? `, +${skippedUnknown.length - 8}` : ''}` });
      }
      if (!updates.length) {
        previewLines.push({ kind: 'info', text: '  (no changes — measured compositions already match)' });
        return previewLines;
      }

      const detailLines = updates.map(u => {
        const diffs = [];
        for (const [el, v] of Object.entries(u.after)) {
          const b = u.before[el];
          if (b == null) diffs.push(`${el}=${(+v).toFixed(2)}`);
          else if (Math.abs(b - v) > 0.001) diffs.push(`${el}:${(+b).toFixed(2)}→${(+v).toFixed(2)}`);
        }
        return { kind: 'kv', key: u.castId, value: diffs.join('  ') + (u.isNew ? '  [new]' : '') };
      });

      return [
        ...previewLines,
        propose({
          summary: `import ${updates.length} measurement(s) from ${path}`,
          preview: detailLines,
          apply(s) {
            const map = new Map(updates.map(u => [u.castId, u]));
            return {
              newState: {
                ...s,
                casts: s.casts.map(c => {
                  const u = map.get(c.id);
                  if (!u) return c;
                  return {
                    ...c,
                    measured: { composition: u.after, recordedAt: c.measured?.recordedAt || nowIso() },
                    status: 'measured',
                    updated: nowIso(),
                  };
                }),
              },
              lines: [
                { kind: 'tool', name: 'import_csv', args: `file:"${path}", casts:${updates.length}`, result: 'ok' },
                { kind: 'text', text: `imported ${updates.length} measurement(s) from ${path}` },
              ],
            };
          },
        }),
      ];
    },
  };

  function formatBytes(n) {
    if (n == null) return '—';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(1) + ' MB';
  }

  /* ─────────── compact state for LLM ─────────── */

  function compactState(state, attachments) {
    const fsById = Object.fromEntries(state.feedstocks.map(f => [f.id, f.name]));
    const elements = window.workflowStore.allElements(state);

    function compactRecoveries(route) {
      try {
        const recs = window.workflowStore.deriveRecoveries(state, route, elements);
        const out = {};
        for (const [el, fit] of Object.entries(recs || {})) {
          if (!fit) continue;
          out[el] = {
            slope:     fit.slope     != null ? +(+fit.slope    ).toFixed(4) : null,
            intercept: fit.intercept != null ? +(+fit.intercept).toFixed(4) : null,
            r2:        (fit.rSquared ?? fit.r2) != null ? +(+(fit.rSquared ?? fit.r2)).toFixed(3) : null,
            n:         fit.n ?? null,
            slopeSE:   fit.slopeSE   != null ? +(+fit.slopeSE  ).toFixed(4) : null,
            customSlope: !!fit.isCustomSlope || undefined,
          };
        }
        return out;
      } catch { return {}; }
    }

    return {
      elements,
      feedstocks: state.feedstocks.map(f => ({
        id: f.id, name: f.name, composition: f.composition,
      })),
      routes: state.routes.map(r => ({
        id: r.id, name: r.name, description: r.description,
        includedCastIds: r.includedCastIds,
        recoveries: compactRecoveries(r),
      })),
      casts: state.casts.map(c => {
        const d = castDelta(c);
        const charge = {};
        for (const [k, m] of Object.entries(c.chargeActual || {})) {
          charge[fsById[k] || k] = +(+m).toFixed(2);
        }
        return {
          id: c.id,
          status: c.status,
          target: c.target,
          mass: c.mass,
          route: routeName(state, c.routeId),
          charge,
          measured: c.measured?.composition,
          delta: d == null ? null : +d.toFixed(3),
          notes: c.notes || undefined,
        };
      }),
      attachments: (attachments || []).map(a => ({
        name: a.name, size: a.size, kind: a.kind,
      })),
    };
  }

  const SYSTEM_PROMPT = `You are the embedded analyst inside the Workflow app — a materials prototyping tool that tracks casts (alloy heats), routes (recovery models), and feedstocks. You answer questions by reasoning over the JSON state snapshot that follows.

Style:
- Terse, terminal-style. ≤10 short lines unless the question asks for detail.
- No markdown headers, no asterisks, no bullets-as-prose. Use plain text and indentation.
- Always cite cast IDs, route names, and exact numeric values.
- Prefer specifics over generalities. Numbers > adjectives.
- If the state doesn't contain enough info to answer, say so in one line.

If a write action would help, end your reply with ONE suggested slash command on its own line, prefixed with "→ ". The user can run it with one click. Examples:
  → /fork-route r_a82c "Reduced-flux v2" exclude 26-003,26-006,26-007
  → /route-exclude r_a82c 26-007
  → /note 26-007 spurious Cr loss — investigate

Available write commands (each opens a y/n confirmation):
  /new-route <name>
  /fork-route <id|name> <new-name> [exclude <id,id,…>]
  /route-include <route> <cast> [cast…]
  /route-exclude <route> <cast> [cast…]
  /route-rename <id|name> <new-name>
  /set-target   <cast> <El> <pct> […]
  /set-measured <cast> <El> <pct> […]
  /import-measurements <filename>   — parse a cast-comp CSV and propose all updates in one batch
  /note <cast> <text>
  /cancel <cast>

File context:
The STATE block includes "attachments" — a list of files the user has shared with you (names only). Their full contents appear under ATTACHMENTS below. If the user asks about a file, look there. If the user mentions a CSV by name and it's not attached, suggest:
  → /read <path>
If the attached file looks like cast composition data, suggest:
  → /import-measurements <filename>

Domain glossary:
- target: intended composition for the cast, in weight %
- measured: assayed composition after casting
- Δ: sum of absolute (measured − target) over target elements
- route: a set of measured casts used to fit per-element recovery (input mass → final mass fraction)
- recovery: the slope of the linear fit; "good" routes have high r² and many casts`;

  async function runLLM(input, state, ctx) {
    if (!window.claude?.complete) {
      return [{ kind: 'error', text: 'agent runtime unavailable (window.claude not present in this environment)' }];
    }
    const attachments = ctx?.attachments || [];
    const snapshot = compactState(state, attachments);

    let attachmentSection = '';
    if (attachments.length) {
      const parts = [];
      for (const a of attachments) {
        const txt = (a.text || '').slice(0, 100000); // 100KB cap per file in prompt
        const truncNote = a.text && a.text.length > 100000 ? `\n[… truncated, full size ${a.text.length} chars]` : '';
        parts.push(`--- attachment: ${a.name}  (${a.kind || 'text'}, ${a.size} bytes) ---\n${txt}${truncNote}`);
      }
      attachmentSection = `\n\nATTACHMENTS:\n${parts.join('\n\n')}\n`;
    }

    const prompt = `${SYSTEM_PROMPT}

STATE:
${JSON.stringify(snapshot, null, 2)}
${attachmentSection}
USER:
${input}`;
    try {
      const reply = await window.claude.complete(prompt);
      // Split into lines, preserve indentation, separate tool-call-looking lines visually
      const out = [];
      for (const raw of reply.split('\n')) {
        const line = raw.replace(/\s+$/, '');
        if (!line.trim()) { out.push({ kind: 'spacer' }); continue; }
        // Suggested slash command
        const sug = line.match(/^\s*→\s*(\/.+)$/);
        if (sug) { out.push({ kind: 'suggest', command: sug[1].trim() }); continue; }
        // Tool-call style line
        const m = line.match(/^\s*[⌁>•-]\s*([a-z_]+)\(([^)]*)\)\s*(→\s*(.+))?$/i);
        if (m) {
          out.push({ kind: 'tool', name: m[1], args: m[2], result: m[4] || '' });
        } else {
          out.push({ kind: 'text', text: line });
        }
      }
      return out;
    } catch (e) {
      return [{ kind: 'error', text: `agent error: ${e.message || e}` }];
    }
  }

  /* ─────────── entry point ─────────── */

  async function run(input, state, ctx) {
    const trimmed = input.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('/')) {
      const [head, ...rest] = trimmed.slice(1).split(/\s+/);
      const fn = commands[head];
      if (!fn) return [{ kind: 'error', text: `unknown command: /${head}. try /help` }];
      try {
        const result = fn(state, rest, ctx);
        return (await Promise.resolve(result)) || [];
      } catch (e) { return [{ kind: 'error', text: `${head}: ${e.message || e}` }]; }
    }
    return runLLM(trimmed, state, ctx);
  }

  window.workflowAgent = { run, commands, compactState };
})();
