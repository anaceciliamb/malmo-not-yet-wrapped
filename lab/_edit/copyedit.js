// Copy editor. Any page that keeps its words in one `copy` object can use it.
//
//   import { editable, bindCopy } from '../../_edit/copyedit.js';
//   export const copy = editable('flowD', { pass: { kicker: 'Malmö · Christmas party' } });
//   // in HTML: <span data-copy="pass.kicker"></span>   (or set el.dataset.copy = 'pass.kicker' when rendering)
//   bindCopy(document);   // fills every [data-copy] and, in edit mode, makes it editable
//
// Edit mode: add ?edit to the URL (only that page load). Tap any text, type, tap away: saved for everyone
// (shared through /api/copy; without the API it stays on this device). The panel can copy every change as JSON, or reset.
// Text = defaults <- shared overrides <- this device's unpublished edits ('malmo.copy.v1', emptied once published).
// Only plain strings are editable; function-valued lines (templates) are left alone.
// Multiline blocks: add data-multiline to the element. Enter inserts a newline there; each row is trimmed, empty rows dropped.
// After a save the element fires a bubbling 'copychange' event, detail { ns, path, value }, so a page can react (e.g. rebuild).

import { state, putCopy } from '../_shared/api.js';

const LS = 'malmo.copy.v1';
const q = new URLSearchParams(location.search);
// Only on when the URL says so (?edit). Clear any old sticky flag.
try { localStorage.removeItem(LS + '.on'); } catch {}
export const editing = q.has('edit') && q.get('edit') !== '0';

const load = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } };
// LS + '.p' marks edits made since the store existed (waiting to publish). Older edits on a device without it are dropped
// once the shared store has text in it, so an old phone can't overwrite newer changes made elsewhere.
const save = (o) => { try { localStorage.setItem(LS, JSON.stringify(o)); if (Object.keys(o).length) localStorage.setItem(LS + '.p', '1'); else localStorage.removeItem(LS + '.p'); } catch {} };
const marked = () => { try { return localStorage.getItem(LS + '.p') === '1'; } catch { return false; } };
const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const set = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach((k) => { a = a[k] ??= {}; }); a[ks.at(-1)] = v; };

const merge = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b || {})) o[k] = v && typeof v === 'object' && o[k] && typeof o[k] === 'object' ? merge(o[k], v) : v; return o; };
let shared = (await state())?.copy ?? null;
/** true when text changes reach everyone (the shared store answered) */
export const online = shared !== null;
if (online && Object.keys(shared).length && !marked()) { try { localStorage.removeItem(LS); } catch {} }
/** every override in effect: shared + this device's unpublished edits */
export const overrides = () => merge(shared || {}, load());

let pubT = 0, pubP = null;
async function publish() {
  if (!online) return false;
  const snap = JSON.stringify(load()), next = overrides();
  const ok = await putCopy(next);
  if (!ok) return false;
  shared = next;
  if (JSON.stringify(load()) === snap) save({});
  return true;
}
/** publish soon (edits in a row go as one) */
export const publishSoon = (ms = 500) => { clearTimeout(pubT); return (pubP = new Promise((res) => { pubT = setTimeout(() => publish().then(res), ms); })); };
/** replace every override (the admin page): this device first, then everyone */
export function saveAll(o) { save(merge({}, o)); return publishSoon(); }
/** undo every text change, for everyone */
export async function resetAll() { save({}); if (online) { await putCopy({}); shared = {}; } }

const registry = new Map(); // ns -> copy object

export function editable(ns, defaults) {
  const over = overrides()[ns] || {};
  const walk = (base, o, path) => {
    for (const k of Object.keys(o)) {
      const p = path ? `${path}.${k}` : k;
      if (typeof o[k] === 'string' && typeof get(base, p) === 'string') set(base, p, o[k]);
      else if (o[k] && typeof o[k] === 'object') walk(base, o[k], p);
    }
  };
  walk(defaults, over, '');
  registry.set(ns, defaults);
  return defaults;
}

function nsFor(path) {
  // "ns:path" or plain "path" (first registered namespace)
  const i = path.indexOf(':');
  if (i > 0) return [path.slice(0, i), path.slice(i + 1)];
  return [registry.keys().next().value, path];
}

export function bindCopy(root = document) {
  root.querySelectorAll('[data-copy]').forEach((el) => {
    const [ns, p] = nsFor(el.dataset.copy);
    const v = get(registry.get(ns) || {}, p);
    if (typeof v !== 'string') return;
    if (el.textContent !== v && document.activeElement !== el) el.textContent = v;
    if (!editing || el.dataset.ceBound) return;
    el.dataset.ceBound = '1';
    el.contentEditable = 'plaintext-only';
    el.spellcheck = false;
    el.classList.add('ce');
    // editing a label inside a button must not fire the button
    ['click', 'pointerdown', 'pointerup', 'touchstart'].forEach((t) => el.addEventListener(t, (e) => e.stopPropagation(), true));
    const multi = el.hasAttribute('data-multiline');
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      if (multi) { if (e.metaKey || e.ctrlKey) { e.preventDefault(); el.blur(); } return; } // newline; Cmd/Ctrl+Enter finishes
      e.preventDefault(); el.blur();
    });
    el.addEventListener('blur', () => {
      const txt = multi ? el.innerText.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean).join('\n') : el.textContent.trim();
      if (multi && el.textContent !== txt) el.textContent = txt;
      const all = load(); all[ns] ??= {};
      set(all[ns], p, txt); save(all);
      set(registry.get(ns), p, txt);
      root.querySelectorAll(`[data-copy="${el.dataset.copy}"]`).forEach((o) => { if (o !== el) o.textContent = txt; });
      panel?.refresh(); publishSoon().then(() => panel?.refresh());
      el.dispatchEvent(new CustomEvent('copychange', { bubbles: true, detail: { ns, path: p, value: txt } }));
    });
  });
  if (editing) mountPanel();
}

let panel;
function mountPanel() {
  if (panel) return;
  const css = document.createElement('style');
  css.textContent = `
  .ce{outline:1px dashed rgba(255,79,216,.75);outline-offset:3px;border-radius:2px;cursor:text;-webkit-user-select:text;user-select:text}
  .ce:focus{outline:2px solid #ff4fd8;background:rgba(255,79,216,.08)}
  .ce[data-multiline]{white-space:pre-wrap}
  #ce-panel{position:fixed;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:99999;display:flex;gap:6px;align-items:center;
    padding:6px 6px 6px 14px;border-radius:999px;background:#111;color:#fff;font:700 11px/1 "Space Mono",ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase;box-shadow:0 8px 30px rgba(0,0,0,.35)}
  #ce-panel button{all:unset;cursor:pointer;padding:9px 12px;border-radius:999px;background:#2a2a2a}
  #ce-panel button:hover{background:#ff4fd8;color:#111}`;
  document.head.append(css);
  const el = document.createElement('div'); el.id = 'ce-panel';
  el.innerHTML = '<span id="ce-n"></span><button id="ce-copy">Copy changes</button><button id="ce-reset">Reset</button><button id="ce-off">Done</button>';
  document.body.append(el);
  const count = () => { let n = 0; const w = (o) => Object.values(o).forEach((v) => (typeof v === 'string' ? n++ : w(v))); w(overrides()); return n; };
  const pending = () => Object.keys(load()).length > 0;
  panel = { refresh: () => { el.querySelector('#ce-n').textContent = `${count()} changed · ${!online ? 'this device only' : pending() ? 'saving…' : 'live for everyone'}`; } };
  if (online && pending()) publishSoon(0).then(() => panel.refresh());
  panel.refresh();
  el.querySelector('#ce-copy').onclick = async () => {
    const txt = JSON.stringify(overrides(), null, 2);
    try { await navigator.clipboard.writeText(txt); el.querySelector('#ce-copy').textContent = 'Copied'; } catch { prompt('Copy this:', txt); }
    setTimeout(() => (el.querySelector('#ce-copy').textContent = 'Copy changes'), 1400);
  };
  el.querySelector('#ce-reset').onclick = () => { if (confirm(online ? 'Undo all text changes, for everyone?' : 'Undo all text changes on this device?')) resetAll().then(() => location.reload()); };
  el.querySelector('#ce-off').onclick = () => { const u = new URL(location.href); u.searchParams.delete('edit'); location.href = u.toString(); };
}
