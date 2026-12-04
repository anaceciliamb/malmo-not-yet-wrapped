// ===== Copy system: every string in the site is editable =====
// Chapters declare `copy: { key: 'Default text', ... }` on their export. The engine registers them as `<chapterId>.<key>`.
// Lookup order: local draft (this browser, edit mode) → copy.json (published overrides) → chapter defaults.
// In templates use ctx.h('office.title') → <span data-copy="office.title">escaped text</span> (inline-editable).
// For canvas/3D/aria/title text use ctx.t('office.title') → plain string (editable in the panel; updates on reload).
const LS = 'mw26-copy-draft';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Copy {
  constructor() { this.defaults = {}; this.order = []; this.over = {}; this.draft = {}; this.editing = false; }
  async load(url) {
    try { const r = await fetch(url, { cache: 'no-store' }); if (r.ok) this.over = await r.json(); } catch {}
    try { this.draft = JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch { this.draft = {}; }
  }
  register(ns, obj = {}) {
    for (const k of Object.keys(obj)) { const key = ns + '.' + k; if (!(key in this.defaults)) this.order.push(key); this.defaults[key] = obj[k]; }
  }
  t(key, fb) {
    if (key in this.draft) return this.draft[key];
    if (key in this.over) return this.over[key];
    if (key in this.defaults) return this.defaults[key];
    if (!this.warned?.has(key)) { (this.warned ||= new Set()).add(key); console.warn('[copy] missing key', key); }
    return fb ?? key;
  }
  h(key, fb) { return `<span data-copy="${esc(key)}">${esc(this.t(key, fb))}</span>`; }
  set(key, v, from) {
    if (v === (key in this.over ? this.over[key] : this.defaults[key])) delete this.draft[key]; else this.draft[key] = v;
    try { localStorage.setItem(LS, JSON.stringify(this.draft)); } catch {}
    document.querySelectorAll(`[data-copy="${CSS.escape(key)}"]`).forEach((el) => { if (el !== from) el.textContent = v; });
    const ta = this.panel?.querySelector(`textarea[data-k="${CSS.escape(key)}"]`); if (ta && ta !== from) ta.value = v;
    this.refreshCount?.();
  }
  /** everything that differs from the chapter defaults: paste this into copy.json */
  exportJSON() {
    const out = {};
    for (const k of this.order) { const v = this.t(k); if (v !== this.defaults[k]) out[k] = v; }
    return JSON.stringify(out, null, 2);
  }

  // ---------- edit mode UI ----------
  enable(story) {
    if (this.editing) return; this.editing = true; this.story = story;
    document.documentElement.classList.add('copy-edit');
    story.setPaused(true);
    if (!this.panel) this.buildPanel();
    this.panel.hidden = false;
    this.mo = new MutationObserver(() => this.decorate()); this.mo.observe(document.getElementById('stage'), { childList: true, subtree: true });
    this.decorate();
  }
  disable() {
    if (!this.editing) return; this.editing = false;
    document.documentElement.classList.remove('copy-edit');
    this.panel.hidden = true; this.mo?.disconnect();
    document.querySelectorAll('[data-copy][contenteditable]').forEach((el) => el.removeAttribute('contenteditable'));
    if (location.hash === '#edit') history.replaceState(null, '', location.pathname + location.search);
  }
  decorate() {
    document.querySelectorAll('#stage [data-copy]:not([contenteditable]), #hud [data-copy]:not([contenteditable])').forEach((el) => {
      el.setAttribute('contenteditable', 'plaintext-only'); el.spellcheck = false;
      if (!el.dataset.bound) {
        el.dataset.bound = 1;
        el.addEventListener('input', () => this.set(el.dataset.copy, el.textContent, el));
        el.addEventListener('focus', () => this.focusKey(el.dataset.copy));
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } e.stopPropagation(); });
      }
    });
  }
  focusKey(key) {
    const ta = this.panel?.querySelector(`textarea[data-k="${CSS.escape(key)}"]`); if (!ta) return;
    this.panel.querySelectorAll('.cp-row.on').forEach((r) => r.classList.remove('on'));
    ta.closest('.cp-row').classList.add('on'); ta.closest('.cp-row').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  buildPanel() {
    const p = this.panel = document.createElement('aside');
    p.id = 'copy-panel'; p.setAttribute('data-interactive', '');
    const groups = {};
    for (const k of this.order) (groups[k.split('.')[0]] ||= []).push(k);
    p.innerHTML = `
      <div class="cp-head">
        <div><b>Edit copy</b><span class="cp-count"></span></div>
        <button class="cp-x" aria-label="Close editor">×</button>
      </div>
      <p class="cp-note">Click any text on the page to type over it, or edit here. Text inside 3D and canvas scenes updates when you press Reload. Edits are kept in this browser; <b>Copy JSON</b> and send it over (or paste into <code>copy.json</code>) to publish them.</p>
      <input class="cp-search" type="search" placeholder="Search copy…">
      <div class="cp-list">${Object.entries(groups).map(([g, keys]) => `
        <details open><summary>${esc(this.story.chapters.find((c) => c.id === g)?.title || g)} <span>${keys.length}</span></summary>
        ${keys.map((k) => `<label class="cp-row" data-k="${esc(k)}"><span class="cp-key">${esc(k.slice(g.length + 1))}<button type="button" class="cp-go" data-go="${esc(g)}" title="Go to chapter">↗</button></span>
          <textarea data-k="${esc(k)}" rows="1">${esc(this.t(k))}</textarea></label>`).join('')}</details>`).join('')}</div>
      <div class="cp-foot">
        <button class="cp-btn pri" data-a="copy">Copy JSON</button>
        <button class="cp-btn" data-a="reload">Reload</button>
        <button class="cp-btn" data-a="reset">Reset</button>
      </div>`;
    document.getElementById('app').appendChild(p);
    const grow = (ta) => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
    p.querySelectorAll('textarea').forEach((ta) => {
      requestAnimationFrame(() => grow(ta));
      ta.addEventListener('input', () => { grow(ta); this.set(ta.dataset.k, ta.value, ta); });
      ta.addEventListener('keydown', (e) => e.stopPropagation());
    });
    p.querySelector('.cp-search').addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase();
      p.querySelectorAll('.cp-row').forEach((r) => { r.hidden = q && !(r.dataset.k.toLowerCase().includes(q) || r.querySelector('textarea').value.toLowerCase().includes(q)); });
    });
    p.querySelector('.cp-search').addEventListener('keydown', (e) => e.stopPropagation());
    p.addEventListener('click', (e) => {
      const go = e.target.closest('[data-go]'); if (go) { e.preventDefault(); this.story.goTo(go.dataset.go, 0); return; }
      const b = e.target.closest('[data-a]'); if (!b) return;
      if (b.dataset.a === 'copy') navigator.clipboard?.writeText(this.exportJSON()).then(() => this.flash(b, 'Copied ✓'), () => { this.showJSON(); });
      if (b.dataset.a === 'reload') this.story.remount();
      if (b.dataset.a === 'reset') { this.draft = {}; try { localStorage.removeItem(LS); } catch {} p.querySelectorAll('textarea').forEach((ta) => { ta.value = this.t(ta.dataset.k); grow(ta); }); this.story.remount(); this.refreshCount(); }
    });
    p.querySelector('.cp-x').addEventListener('click', () => this.disable());
    this.refreshCount = () => { const n = Object.keys(this.draft).length; p.querySelector('.cp-count').textContent = n ? ` · ${n} edited` : ''; };
    this.refreshCount();
  }
  flash(b, txt) { const o = b.textContent; b.textContent = txt; setTimeout(() => (b.textContent = o), 1600); }
  showJSON() { // clipboard blocked: show it selectable instead
    const ta = document.createElement('textarea'); ta.className = 'cp-json'; ta.value = this.exportJSON(); ta.readOnly = true;
    this.panel.querySelector('.cp-foot').before(ta); ta.select();
  }
}
