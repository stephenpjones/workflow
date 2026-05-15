// files.js — local file access for the workflow agent.
//
// Two paths:
// 1) File System Access API (Chromium): user grants a directory once, the
//    handle is persisted in IndexedDB, the agent can list + read files in it.
//    Permission has to be re-granted on each session (browser security) but
//    only requires a single click.
// 2) Drag-and-drop into the terminal: works in every browser, stays
//    session-local. Handled in TerminalDock.jsx — this file is for the
//    persistent-directory path.

(function () {
  const DB_NAME = 'workflow_files_v1';
  const STORE = 'handles';
  const HANDLE_KEY = 'root';

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  async function idbGet(key) {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => res(req.result);
      req.onerror  = () => rej(req.error);
    });
  }
  async function idbSet(key, val) {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      const req = tx.objectStore(STORE).put(val, key);
      req.onsuccess = () => res();
      req.onerror  = () => rej(req.error);
    });
  }
  async function idbDelete(key) {
    const db = await openDB();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      const req = tx.objectStore(STORE).delete(key);
      req.onsuccess = () => res();
      req.onerror  = () => rej(req.error);
    });
  }

  const supported = typeof window !== 'undefined' && 'showDirectoryPicker' in window;
  let currentHandle = null;
  let currentName = null;

  async function init() {
    if (!supported) return null;
    try {
      const saved = await idbGet(HANDLE_KEY);
      if (saved) { currentHandle = saved.handle; currentName = saved.name; }
    } catch {}
    return currentHandle;
  }

  async function ensurePermission(handle, mode = 'read') {
    if (!handle) return false;
    const opts = { mode };
    const q = await handle.queryPermission(opts);
    if (q === 'granted') return true;
    const r = await handle.requestPermission(opts);
    return r === 'granted';
  }

  async function pickDirectory() {
    if (!supported) throw new Error('File System Access API not supported in this browser');
    const handle = await window.showDirectoryPicker({ mode: 'read' });
    await idbSet(HANDLE_KEY, { handle, name: handle.name });
    currentHandle = handle;
    currentName = handle.name;
    return handle.name;
  }

  async function revoke() {
    currentHandle = null;
    currentName = null;
    try { await idbDelete(HANDLE_KEY); } catch {}
  }

  function status() {
    return { supported, granted: !!currentHandle, name: currentName };
  }

  async function resolvePath(path) {
    if (!currentHandle) throw new Error('no directory granted — run /grant first');
    const ok = await ensurePermission(currentHandle, 'read');
    if (!ok) throw new Error('permission denied');
    const parts = path.split('/').filter(Boolean);
    let dir = currentHandle;
    for (let i = 0; i < parts.length - 1; i++) {
      dir = await dir.getDirectoryHandle(parts[i]);
    }
    const file = await dir.getFileHandle(parts[parts.length - 1]);
    return file;
  }

  async function readText(path) {
    const fh = await resolvePath(path);
    const file = await fh.getFile();
    return await file.text();
  }

  async function listFiles(maxDepth = 3) {
    if (!currentHandle) throw new Error('no directory granted — run /grant first');
    const ok = await ensurePermission(currentHandle, 'read');
    if (!ok) throw new Error('permission denied');
    const out = [];
    async function walk(dir, prefix, depth) {
      for await (const [name, h] of dir.entries()) {
        if (h.kind === 'directory') {
          if (depth < maxDepth) await walk(h, prefix + name + '/', depth + 1);
        } else {
          try {
            const file = await h.getFile();
            out.push({ path: prefix + name, size: file.size });
          } catch {}
        }
      }
    }
    await walk(currentHandle, '', 0);
    return out.sort((a, b) => a.path.localeCompare(b.path));
  }

  // Eagerly try to restore the handle. Permission isn't requested here.
  init().catch(() => {});

  window.workflowFiles = {
    supported, pickDirectory, revoke, status, readText, listFiles, init,
  };
})();
