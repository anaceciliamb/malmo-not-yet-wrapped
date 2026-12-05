// Copy editor. Any page that keeps its words in one `copy` object can use it.
//
//   import { editable, bindCopy } from '../../_edit/copyedit.js';
//   export const copy = editable('flowD', { pass: { kicker: 'Malmö · Christmas party' } });
//   // in HTML: <span data-copy="pass.kicker"></span>   (or set el.dataset.copy = 'pass.kicker' when rendering)
//   bindCopy(document);   // fills every [data-copy] and, in edit mode, makes it editable
//
// Edit mode: add ?edit to the URL (sticks until ?edit=0). Tap any text, type, tap away: saved on this device.
// The panel can copy every change as JSON (send it over and it gets baked in) or reset.
// Only plain strings are editable; function-valued lines (templates) are left alone.
// Multiline blocks: add data-multiline to the element. Enter inserts a newline there; each row is trimmed, empty rows dropped.
// After a save the element fires a bubbling 'copychange' event, detail { ns, path, value }, so a page can react (e.g. rebuild).

const LS = 'malmo.copy.v1';
const q = new URLSearchParams(location.search);
if (q.has('edit')) { try { localStorage.setItem(LS + '.on', q.get('edit') === '0' ? '' : '1'); } catch {} }
export const editing = (() => { try { return !!localStorage.getItem(LS + '.on'); } catch { return false; } })();

const load = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } };
const save = (o) => { try { localStorage.setItem(LS, JSON.stringify(o)); } catch {} };
const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const set = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach((k) => { a = a[k] ??= {}; }); a[ks.at(-1)] = v; };

const registry = new Map(); // ns -> copy object

export function editable(ns, defaults) {
  const over = load()[ns] || {};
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
      panel?.refresh();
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
  const count = () => { let n = 0; const w = (o) => Object.values(o).forEach((v) => (typeof v === 'string' ? n++ : w(v))); w(load()); return n; };
  panel = { refresh: () => { el.querySelector('#ce-n').textContent = `Editing · ${count()} changed`; } };
  panel.refresh();
  el.querySelector('#ce-copy').onclick = async () => {
    const txt = JSON.stringify(load(), null, 2);
    try { await navigator.clipboard.writeText(txt); el.querySelector('#ce-copy').textContent = 'Copied'; } catch { prompt('Copy this:', txt); }
    setTimeout(() => (el.querySelector('#ce-copy').textContent = 'Copy changes'), 1400);
  };
  el.querySelector('#ce-reset').onclick = () => { if (confirm('Undo all text changes on this device?')) { save({}); location.reload(); } };
  el.querySelector('#ce-off').onclick = () => { try { localStorage.setItem(LS + '.on', ''); } catch {} location.href = location.pathname; };
}
