// site/lab/karaoke/roulette.js — Song roulette sign-up, as a wheel. No mic.
// 1 The wheel is there from the start, full of everyone's songs.  2 Add yours (iTunes search): it flies in and takes a slot.
// 3 Spin. Ticks, radio-dial snippets while it turns; it hangs on the peg, drops back, plays ~10 s of the preview and drops the
//   vocal out ("Your turn."), prints a queue ticket; hold to sign.  Anyone can land on any song, your own included.
// LOCAL STUB: the shared pool lives in localStorage behind `pool` (list/add/remove) until a real database exists.
// Copy: every plain string below is editable in place with ?edit (site/lab/_edit/copyedit.js). Function lines are templates.
import { EASE, BACK, clamp, esc, addCss, lifecycle, audioKit } from './kit.js';
import { editable, bindCopy } from '../_edit/copyedit.js';

export const copy = editable('karaoke', {
  kicker: 'Karaoke. Camping. Late.',
  intro: { title: 'Everyone’s songs.', sub: 'Put one on the wheel. Spin. Sing what it lands on.', add: 'Add your song' },
  search: { title: 'Add your song', ph: 'Song or artist', none: 'Nothing found.', error: 'Search is down. Try again.', credit: 'Search and previews: iTunes', close: 'Close' },
  added: { title: 'It’s on the wheel.', sub: 'Anyone could land on it. Including you.', change: 'Change song' },
  yours: 'Yours',
  spin: 'Spin',
  nospin: 'No re-spins.',
  landed: { title: 'It’s yours.', own: 'Your own song.', sub: 'Listen.', turn: 'Your turn.' },
  again: 'Play again',
  tk: { k: 'Queue ticket', where: 'Camping. Wed 9 Dec.', sign: 'Sign here' },
  hold: 'Hold to sign',
  signed: 'Signed.',
  done: 'Done',
  note: 'Kept on this device for now.',
  // templates
  count: ({ n }) => `${n} songs on the wheel`,
  tkLine: ({ n, t }) => `#${n} · approx ${t}`,
  tkStub: ({ n }) => `No. ${n}`,
});

// The wheel's starting songs. Shown straight away; iTunes fills in previews and artwork.
const SEEDS = [['Dancing Queen', 'ABBA'], ['I Will Survive', 'Gloria Gaynor'], ['Africa', 'Toto'], ['Total Eclipse of the Heart', 'Bonnie Tyler'],
  ['Livin’ on a Prayer', 'Bon Jovi'], ['Don’t Stop Me Now', 'Queen'], ['Mr. Brightside', 'The Killers'], ['Toxic', 'Britney Spears'], ['Take On Me', 'a-ha'],
  ['I Wanna Dance with Somebody', 'Whitney Houston'], ['Wannabe', 'Spice Girls'], ['Dancing On My Own', 'Robyn']];
const KEY = 'kb-roulette', POOL = 'kb-pool', DEV = 'kb-device', MAX_OTHERS = 15;

// ---------------------------------------------------------------- the shared pool (local stub)
// Swap the bodies for fetch() calls to a real API (e.g. a Vercel function + small DB); the shape stays.
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
export function deviceId() { let d = ls.get(DEV, null); if (!d) { d = Math.random().toString(36).slice(2, 12); ls.set(DEV, d); } return d; }
export const pool = {
  async list() { return ls.get(POOL, []); },
  async add(track, by = deviceId()) {
    const all = ls.get(POOL, []); const row = { ...track, by, at: Date.now() };
    ls.set(POOL, [...all.filter((t) => !(t.id === row.id && t.by === by)), row]); return row;
  },
  async remove(id, by = deviceId()) { ls.set(POOL, ls.get(POOL, []).filter((t) => !(t.id === id && t.by === by))); },
};
/** Demo helper: forget this device's spin and pick. */
export function resetLocal() { try { localStorage.removeItem(KEY); } catch { /* private mode */ } ls.set(POOL, ls.get(POOL, []).filter((t) => t.by !== deviceId())); }

// ---------------------------------------------------------------- iTunes
const toTrack = (r) => ({ id: String(r.trackId), song: r.trackName, artist: r.artistName, artwork: (r.artworkUrl100 || '').replace('100x100bb', '300x300bb'), thumb: r.artworkUrl60 || r.artworkUrl100 || '', previewUrl: r.previewUrl || '' });
export async function searchSongs(term, { limit = 8, signal } = {}) {
  const u = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=${limit}`;
  const r = await fetch(u, { signal }); if (!r.ok) throw new Error('itunes ' + r.status);
  const j = await r.json();
  return (j.results || []).filter((x) => x.kind === 'song' && x.previewUrl).map(toTrack);
}
const norm = (s) => String(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
let seeding = null;
function ensureSeed() {
  return (seeding ||= (async () => {
    const have = await pool.list();
    if (have.some((t) => t.by === 'seed')) return;
    const got = await Promise.all(SEEDS.map(([song, artist]) => searchSongs(`${song} ${artist}`, { limit: 5 })
      .then((r) => { const hit = r.find((x) => norm(x.artist).includes(norm(artist))) || r[0]; return hit ? { ...hit, song, artist } : null; }).catch(() => null)));
    for (const t of got.filter(Boolean)) await pool.add(t, 'seed');
  })().catch(() => {}));
}

// ---------------------------------------------------------------- wheel look
const SEG = ['#1d1145', '#2b1259', '#152160', '#33104a'];
const TAU = Math.PI * 2, rad = (d) => (d - 90) * Math.PI / 180; // 0° = 12 o'clock, clockwise
const mod = (a, n = 360) => ((a % n) + n) % n;
const easeOut3 = (u) => 1 - Math.pow(1 - u, 3);
const easeBack = (u, c = 1.7) => 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2);

export default async function mount(el, opts = {}) {
  const { onDone = () => {}, sound = null } = opts;
  const reduced = opts.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const get = (k) => k.split('.').reduce((a, p) => (a == null ? a : a[p]), copy);
  const T = (k, vars) => { const o = opts.t && opts.t(k); const v = o ?? get(k); return typeof v === 'function' ? v(vars || {}) : String(v ?? ''); };
  const H = (k) => esc(T(k));
  const C = (k, tag = 'span', cls = '', attrs = '') => `<${tag} class="${cls}" data-copy="karaoke:${k}" ${attrs}>${H(k)}</${tag}>`; // editable line
  const rmCss = await addCss('./booth.css', './roulette-wheel.css');
  const L = lifecycle(), A = audioKit(sound);
  let dead = false;
  const me = deviceId();
  const seeded = ensureSeed();

  const root = document.createElement('div');
  root.className = 'kb kb--wheel'; root.setAttribute('data-interactive', '');
  root.innerHTML = `
    <div class="kb-top">${C('kicker', 'span', 't-kicker')}</div>
    <section class="rw">
      <div class="rw-col">
        <div class="rw-text" data-el="text">
          ${C('intro.title', 'h1', 'kb-h kb-h--m', 'data-when="intro"')}
          ${C('added.title', 'h1', 'kb-h kb-h--m', 'data-when="adding ready spin"')}
          ${C('landed.title', 'h1', 'kb-h kb-h--m', 'data-when="landed" data-own="0"')}
          ${C('landed.own', 'h1', 'kb-h kb-h--m', 'data-when="landed" data-own="1"')}
          ${C('intro.sub', 'p', 'kb-sub', 'data-when="intro"')}
          ${C('added.sub', 'p', 'kb-sub', 'data-when="adding ready spin"')}
          ${C('landed.sub', 'p', 'kb-sub', 'data-when="landed" data-turn="0"')}
          ${C('landed.turn', 'p', 'kb-sub rw-turn', 'data-when="landed" data-turn="1"')}
          <p class="rw-count t-kicker" data-el="count" data-when="intro adding ready spin" aria-live="polite"></p>
        </div>
        <div class="rw-sheet" data-el="sheet" data-when="search">
          <div class="rw-sheet-top">${C('search.title', 'span', 't-kicker')}<button class="kb-link" type="button" data-act="close">${C('search.close')}</button></div>
          <label class="kb-field"><span class="kb-vh">${H('search.ph')}</span>
            <input class="kb-input rw-search" type="search" maxlength="80" autocomplete="off" enterkeyhint="search" placeholder="${H('search.ph')}" data-el="q"></label>
          <ul class="rw-results" data-el="results" aria-live="polite"></ul>
          ${C('search.credit', 'p', 'kb-foot')}
        </div>
        <div class="rw-act" data-el="act">
          <div class="kb-row" data-when="intro"><button class="kb-btn kb-pri rw-go" type="button" data-act="open" data-el="addBtn">${C('intro.add')}</button></div>
          <div class="kb-row" data-when="adding ready spin landed" data-el="spinRow">
            <button class="kb-btn kb-pri rw-go rw-spin" type="button" data-act="spin" data-el="spin">${C('spin', 'span', 'rw-l-spin')}${C('nospin', 'span', 'rw-l-no')}</button>
            <button class="kb-link" type="button" data-act="open" data-when="ready">${C('added.change')}</button>
          </div>
          <div class="rw-slot" data-el="slot" data-when="landed">
            <div class="kb-ticket rw-ticket" data-el="ticket">
              <div class="kb-tk-main">
                ${C('tk.k', 'span', 'kb-tk-k')}
                <div class="rw-tk-head"><img class="rw-art" data-el="art" alt="" width="64" height="64" hidden><span class="rw-tk-titles"><span class="kb-tk-song" data-el="tkSong"></span><span class="rw-tk-artist" data-el="tkArtist"></span></span></div>
                <span class="rw-tk-line" data-el="tkLine"></span>
                ${C('tk.where', 'span', 'kb-tk-where')}
                <span class="rw-sign"><svg viewBox="0 0 220 60" aria-hidden="true"><path data-el="sig" pathLength="1" d="M8 42c12-20 22-30 26-24s-10 26-4 26 18-34 26-30-8 26 0 26 12-18 20-18-2 14 6 14 14-22 22-22-4 22 6 22c10 0 16-16 26-16s0 14 8 14 18-12 30-12 20 6 26 4"/></svg>${C('tk.sign')}</span>
              </div>
              <div class="kb-tk-stub"><span data-el="tkStub"></span></div>
            </div>
          </div>
          <div class="kb-row rw-actions" data-when="landed" data-el="actions">
            <button class="kb-btn kb-pri kb-hold" type="button" data-el="hold" data-signed="0"><i></i>${C('hold', 'span', 'kb-lbl')}</button>
            ${C('signed', 'span', 'rw-signed t-kicker', 'data-signed="1"')}
            <button class="kb-btn kb-pri" type="button" data-act="done" data-signed="1">${C('done')}</button>
            <button class="kb-link" type="button" data-act="again" data-el="againBtn" hidden>${C('again')}</button>
          </div>
          ${C('note', 'p', 'kb-foot', 'data-when="landed"')}
        </div>
      </div>
      <div class="rw-stage" data-el="stage">
        <canvas class="rw-wheel" data-el="cv" role="img"></canvas>
        ${C('yours', 'span', 'rw-tag', 'data-el="tag" aria-hidden="true"')}
      </div>
    </section>`;
  el.appendChild(root);
  const E = {}; root.querySelectorAll('[data-el]').forEach((n) => (E[n.dataset.el] = n));
  bindCopy(root);
  const ctx = E.cv.getContext('2d');

  const S = { phase: 'intro', th: Math.random() * 360, vel: 0, flap: 0, lastIdx: -1, spin: null, drag: null, result: null, signed: false, own: false, turn: false,
    running: false, started: false, segs: [], target: -1, added: null, grains: [], tGrain: null, tFull: null, hiss: null, playing: null, glow: 0, t: 0 };
  let size = 300, R = 140, cx = 150, cy = 150, dpr = 1, labelCache = new Map();

  // ---------------- phases: every [data-when] shows only in its phases
  const PH = { intro: 'intro', search: 'search', adding: 'adding', idle: 'ready', spinning: 'spin', settle: 'spin', landed: 'landed' };
  function show() {
    const p = PH[S.phase];
    root.dataset.phase = p;
    root.querySelectorAll('[data-when]').forEach((n) => {
      let on = n.dataset.when.split(' ').includes(p);
      if (on && n.dataset.own) on = (n.dataset.own === '1') === S.own;
      if (on && n.dataset.turn) on = (n.dataset.turn === '1') === S.turn;
      n.hidden = !on;
    });
    root.querySelectorAll('[data-signed]').forEach((n) => { n.hidden = (n.dataset.signed === '1') !== S.signed; });
    const locked = S.phase === 'landed';
    E.spin.classList.toggle('is-locked', locked);
    E.spin.disabled = S.phase === 'adding' || S.phase === 'spinning' || S.phase === 'settle';
    E.spin.querySelector('.rw-l-spin').hidden = locked; E.spin.querySelector('.rw-l-no').hidden = !locked;
  }
  /** Change phase; the wheel glides to its new size/place (FLIP). */
  function go(phase, { flip = true } = {}) {
    const before = E.cv.getBoundingClientRect();
    S.phase = phase; show(); fit();
    if (!flip || reduced || !before.width) return;
    const after = E.cv.getBoundingClientRect(); if (!after.width) return;
    const k = before.width / after.width, dx = before.left + before.width / 2 - (after.left + after.width / 2), dy = before.top + before.height / 2 - (after.top + after.height / 2);
    if (Math.abs(k - 1) < .01 && Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    E.cv.animate([{ transform: `translate(${dx}px,${dy}px) scale(${k})` }, { transform: 'none' }], { duration: 750, easing: EASE });
  }
  function reveal(nodes, d0 = 0) {
    nodes.filter((n) => !n.hidden).forEach((n, i) => n.animate(reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }],
      { duration: reduced ? 300 : 800, delay: d0 + i * 70, easing: EASE, fill: 'backwards' }));
  }

  // ---------------- the wheel's songs
  const fallback = () => SEEDS.map(([song, artist], k) => ({ id: 'fb' + k, song, artist, artwork: '', thumb: '', previewUrl: '' }));
  async function others() {
    const mine = (await pool.list()).filter((t) => t.by === me);
    const seen = new Set(mine.map((t) => t.id));
    const rows = (await pool.list()).filter((t) => t.by !== me).reverse().filter((t) => (seen.has(t.id) ? false : seen.add(t.id))).slice(0, MAX_OTHERS).reverse();
    return rows.length ? rows : fallback();
  }
  const seg = (t, mine = false, w = 1) => ({ t, mine, w, tw: w });
  async function buildWheel() {
    const list = await others(); const mineRow = (await pool.list()).filter((t) => t.by === me).at(-1) || null;
    S.added = mineRow;
    S.segs = list.map((t) => seg(t));
    if (mineRow) S.segs.splice(Math.floor(S.segs.length / 2), 0, seg(mineRow, true));
    labelCache.clear(); count();
  }
  /** Seeds came back from iTunes: swap the placeholder rows for real ones (same titles), so they get previews. */
  async function refreshOthers() {
    if (!S.segs.some((s) => String(s.t.id).startsWith('fb'))) return;
    const list = await others(); if (list[0]?.id?.startsWith?.('fb')) return;
    const byName = new Map(list.map((t) => [norm(t.song), t]));
    S.segs.forEach((s) => { if (String(s.t.id).startsWith('fb') && byName.has(norm(s.t.song))) s.t = byName.get(norm(s.t.song)); });
    const used = new Set(S.segs.map((s) => s.t.id));
    list.filter((t) => !used.has(t.id)).forEach((t) => { const i = S.segs.findIndex((s) => String(s.t.id).startsWith('fb')); if (i >= 0) S.segs[i].t = t; });
    labelCache.clear();
    if (S.phase === 'idle' && !S.result) preload();
  }
  function count() { const n = S.segs.filter((s) => !s.dying && !s.waiting).length; E.count.textContent = T('count', { n }); E.cv.setAttribute('aria-label', T('count', { n })); }
  // geometry: segment starts in wheel degrees
  function arcs() {
    const W = S.segs.reduce((a, s) => a + s.w, 0) || 1; let a = 0;
    return S.segs.map((s) => { const span = s.w / W * 360, r = { a, span }; a += span; return r; });
  }
  const pointerDeg = () => mod(-S.th);
  function idxAt(ar = arcs()) { const p = pointerDeg(); for (let i = 0; i < ar.length; i++) if (p >= ar[i].a && p < ar[i].a + ar[i].span) return i; return ar.length - 1; }

  // ---------------- canvas
  function fit() {
    const r = E.stage.getBoundingClientRect(); if (!r.width || !r.height) return;
    const s = Math.floor(Math.min(r.width, r.height));
    dpr = Math.min(devicePixelRatio || 1, 2);
    if (s !== size || E.cv.width !== Math.round(s * dpr)) {
      size = s; E.cv.style.width = E.cv.style.height = s + 'px'; E.cv.width = E.cv.height = Math.round(s * dpr); labelCache.clear();
    }
    cx = cy = size / 2; R = size / 2 - Math.max(8, size * .035);
    draw();
  }
  function fitLabel(text, maxW) {
    const k = ctx.font + '|' + maxW + '|' + text; if (labelCache.has(k)) return labelCache.get(k);
    let s = text; if (ctx.measureText(s).width > maxW) { while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1); s = s.trimEnd() + '…'; }
    labelCache.set(k, s); return s;
  }
  function draw() {
    const g = ctx; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, size, size);
    const ar = arcs(), n = S.segs.length, landed = S.phase === 'landed', spinning = S.phase === 'spinning' || S.phase === 'settle';
    // halo
    const halo = g.createRadialGradient(cx, cy, R * .7, cx, cy, R * 1.08); halo.addColorStop(0, 'rgba(255,47,208,.16)'); halo.addColorStop(1, 'rgba(255,47,208,0)');
    g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, R * 1.08, 0, TAU); g.fill();
    // rim
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fillStyle = '#0d0822'; g.fill();
    const Ri = R * .9;
    g.save(); g.translate(cx, cy);
    // segments
    S.segs.forEach((s, i) => {
      if (ar[i].span <= .01) return;
      const a0 = rad(ar[i].a + S.th), a1 = rad(ar[i].a + ar[i].span + S.th);
      g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, Ri, a0, a1); g.closePath();
      if (landed && i === S.target) g.fillStyle = '#f6f1ea';
      else if (s.mine) { const m = (a0 + a1) / 2, gr = g.createLinearGradient(Math.cos(m) * Ri * .2, Math.sin(m) * Ri * .2, Math.cos(m) * Ri, Math.sin(m) * Ri); gr.addColorStop(0, '#9b5cff'); gr.addColorStop(1, '#ff2fd0'); g.fillStyle = gr; }
      else g.fillStyle = SEG[i % SEG.length];
      g.fill();
      if (landed && i !== S.target) { g.fillStyle = 'rgba(7,6,26,.55)'; g.fill(); }
    });
    // depth: darker towards the hub
    const dg = g.createRadialGradient(0, 0, 0, 0, 0, Ri); dg.addColorStop(0, 'rgba(7,6,26,.6)'); dg.addColorStop(.55, 'rgba(7,6,26,.12)'); dg.addColorStop(1, 'rgba(7,6,26,0)');
    g.beginPath(); g.arc(0, 0, Ri, 0, TAU); g.fillStyle = dg; g.fill();
    // dividers
    g.strokeStyle = 'rgba(246,241,234,.16)'; g.lineWidth = 1;
    ar.forEach((a) => { const r0 = rad(a.a + S.th); g.beginPath(); g.moveTo(Math.cos(r0) * R * .2, Math.sin(r0) * R * .2); g.lineTo(Math.cos(r0) * Ri, Math.sin(r0) * Ri); g.stroke(); });
    // labels
    const W1 = 360 / Math.max(1, n), arcPx = TAU * Ri * .58 * W1 / 360;
    const fs = clamp(Math.min(R * .085, arcPx * .44), 10.5, 21), mono = R > 230;
    const x1 = Ri - Math.max(10, R * .06), maxW = x1 - R * .24;
    g.textBaseline = 'middle'; g.textAlign = 'right';
    S.segs.forEach((s, i) => {
      if (ar[i].span < 4) return;
      const m = rad(ar[i].a + ar[i].span / 2 + S.th), grow = clamp(ar[i].span / W1);
      g.save(); g.rotate(m); g.globalAlpha = grow * (landed && i !== S.target ? .45 : 1);
      const dark = s.mine || (landed && i === S.target);
      g.font = `800 ${fs.toFixed(1)}px "Bricolage Grotesque", system-ui, sans-serif`; if ('fontStretch' in g) g.fontStretch = 'condensed';
      g.fillStyle = dark ? '#0b0612' : 'rgba(246,241,234,.92)';
      g.fillText(fitLabel(s.t.song, maxW), x1, mono ? -fs * .32 : 0);
      if (mono) {
        g.font = `400 ${(fs * .52).toFixed(1)}px "Space Mono", monospace`; if ('fontStretch' in g) g.fontStretch = 'normal';
        g.fillStyle = dark ? 'rgba(11,6,18,.7)' : 'rgba(246,241,234,.5)';
        g.fillText(fitLabel(s.t.artist.toUpperCase(), maxW), x1, fs * .52);
      }
      g.restore();
    });
    if ('fontStretch' in g) g.fontStretch = 'normal';
    // bulbs on the rim (chase while spinning)
    const nb = 36, br = Math.max(1.6, R * .014), rb = (R + Ri) / 2;
    for (let k = 0; k < nb; k++) {
      const a = rad(k * 360 / nb + S.th), lit = spinning ? (k + Math.floor(S.t * 14)) % 3 === 0 : landed ? (k + Math.floor(S.t * 3)) % 2 === 0 : k % 2 === 0;
      g.beginPath(); g.arc(Math.cos(a) * rb, Math.sin(a) * rb, br, 0, TAU);
      g.fillStyle = lit ? (k % 2 ? '#ffe0f7' : '#9ff8ff') : 'rgba(246,241,234,.16)';
      g.shadowColor = k % 2 ? '#ff2fd0' : '#3df2ff'; g.shadowBlur = lit ? br * 5 : 0; g.fill();
    }
    g.shadowBlur = 0;
    // insertion flash
    if (S.glow > .01) { g.beginPath(); g.arc(0, 0, Ri, 0, TAU); g.strokeStyle = `rgba(255,47,208,${(S.glow * .9).toFixed(3)})`; g.lineWidth = 3 + 10 * S.glow; g.shadowColor = '#ff2fd0'; g.shadowBlur = 30 * S.glow; g.stroke(); g.shadowBlur = 0; }
    // hub
    const hr = R * .17;
    const hg = g.createRadialGradient(-hr * .3, -hr * .35, 0, 0, 0, hr); hg.addColorStop(0, '#3a2a6e'); hg.addColorStop(1, '#0d0822');
    g.beginPath(); g.arc(0, 0, hr, 0, TAU); g.fillStyle = hg; g.fill();
    g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,47,208,.8)'; g.shadowColor = '#ff2fd0'; g.shadowBlur = 12; g.stroke(); g.shadowBlur = 0;
    g.beginPath(); g.arc(0, 0, hr * .22, 0, TAU); g.fillStyle = 'rgba(246,241,234,.85)'; g.fill();
    g.restore();
    // the peg (pointer) at 12 o'clock
    const pw = Math.max(13, R * .09), ph = Math.max(20, R * .15), top = cy - R - Math.max(4, size * .012);
    g.save(); g.translate(cx, top); g.rotate((-26 * S.flap) * Math.PI / 180);
    g.beginPath(); g.moveTo(-pw / 2, 0); g.lineTo(pw / 2, 0); g.lineTo(0, ph); g.closePath();
    g.fillStyle = '#fff1fb'; g.shadowColor = '#ff2fd0'; g.shadowBlur = 16; g.fill(); g.shadowBlur = 0;
    g.restore();
    placeTag(ar);
  }
  // "Yours" tag rides on the rim with your segment
  function placeTag(ar) {
    const i = S.segs.findIndex((s) => s.mine);
    const on = i >= 0 && S.segs[i].w > .5 && S.phase !== 'intro' && S.phase !== 'search' && !(S.phase === 'landed' && i === S.target);
    E.tag.classList.toggle('on', on); if (i < 0) return;
    // just outside the rim (clear of the peg), kept inside the stage
    const st = E.stage.getBoundingClientRect(), a = rad(ar[i].a + ar[i].span / 2 + S.th), c = Math.cos(a), s = Math.sin(a);
    const tw = E.tag.offsetWidth || 60, th = E.tag.offsetHeight || 20, rr = R + 8 + Math.abs(c) * tw / 2 + Math.abs(s) * th / 2;
    const ox = (st.width - size) / 2, oy = (st.height - size) / 2;
    const x = clamp(ox + cx + c * rr, tw / 2, st.width - tw / 2), y = clamp(oy + cy + s * rr, th / 2, st.height - th / 2);
    E.tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`;
  }

  // ---------------- 1: add a song
  let searchAbort = null, searchTimer = 0, found = [];
  function rowHtml(t, i) {
    return `<li><button class="rw-res" type="button" data-act="pick" data-i="${i}">
      ${t.thumb ? `<img src="${esc(t.thumb)}" alt="" width="48" height="48" loading="lazy">` : '<span class="rw-noart"></span>'}
      <span class="rw-res-t"><b>${esc(t.song)}</b><i>${esc(t.artist)}</i></span><span class="rw-plus" aria-hidden="true">+</span></button></li>`;
  }
  async function doSearch(q) {
    searchAbort?.abort(); searchAbort = new AbortController();
    if (q.trim().length < 2) { E.results.innerHTML = ''; found = []; return; }
    E.results.classList.add('is-busy');
    try {
      const seen = new Set();
      found = (await searchSongs(q.trim(), { limit: 15, signal: searchAbort.signal })).filter((t) => { const k = (t.song + '|' + t.artist).toLowerCase(); return seen.has(k) ? false : seen.add(k); }).slice(0, 6);
      E.results.innerHTML = found.length ? found.map(rowHtml).join('') : `<li class="rw-msg">${H('search.none')}</li>`;
      [...E.results.children].forEach((li, i) => li.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: i * 30, easing: EASE, fill: 'backwards' }));
    } catch (e) {
      if (e.name !== 'AbortError') E.results.innerHTML = `<li class="rw-msg">${H('search.error')}</li>`;
    } finally { E.results.classList.remove('is-busy'); }
  }
  L.on(E.q, 'input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => doSearch(E.q.value), 280); });
  L.on(E.q, 'keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { clearTimeout(searchTimer); doSearch(E.q.value); } if (e.key === 'Escape') closeSearch(); });
  let back = 'intro';
  function openSearch() {
    if (S.phase !== 'intro' && S.phase !== 'idle') return;
    back = S.phase; A.AC();
    searchAbort?.abort(); E.q.value = ''; E.results.innerHTML = ''; found = [];
    go('search');
    E.q.focus({ preventScroll: true });
    reveal([...E.sheet.children]);
  }
  function closeSearch() { if (S.phase !== 'search') return; E.q.blur(); go(back); reveal([...E.text.children, ...E.act.children]); }

  async function pick(i, btn) {
    const t = found[i]; if (!t || S.phase !== 'search') return;
    A.AC(); // create (suspended) audio context early for decoding
    const old = S.segs.find((s) => s.mine);
    if (old && old.t.id !== t.id) await pool.remove(old.t.id);
    S.added = await pool.add(t);
    btn.classList.add('is-picked');
    A.blip(880, { dur: .08, gain: .08 });
    const from = (btn.querySelector('img,.rw-noart') || btn).getBoundingClientRect();
    E.q.blur();
    go('adding');
    reveal([...E.text.children], 150);
    flyIn(t, from);
  }
  /** The chip flies from the result row to the peg; the wheel opens a slot under it and your song takes it. */
  function flyIn(t, from) {
    // insert right after the segment under the peg, and keep the new one centred under the peg while it grows
    let at = idxAt() + 1;
    S.segs.forEach((s) => { if (s.mine || (!s.mine && s.t.id === t.id)) { s.tw = 0; s.mine = false; s.dying = true; } });
    const nu = seg(t, true, 0); nu.tw = 1; nu.waiting = true;
    S.segs.splice(at, 0, nu); labelCache.clear();
    const cr = E.cv.getBoundingClientRect(), tx = cr.left + cx, ty = cr.top + cy - R * .62;
    const chip = document.createElement('div'); chip.className = 'rw-chip';
    chip.innerHTML = `${t.thumb ? `<img src="${esc(t.thumb)}" alt="">` : '<span class="rw-noart"></span>'}<b>${esc(t.song)}</b>`;
    document.body.appendChild(chip);
    const cw = chip.offsetWidth, ch = chip.offsetHeight;
    const x0 = from.left - 6, y0 = from.top + from.height / 2 - ch / 2;
    const dur = reduced ? 250 : 820;
    const anim = chip.animate([
      { transform: `translate(${x0}px,${y0}px) scale(1)`, opacity: 1 },
      { transform: `translate(${(x0 + tx - cw / 2) / 2}px,${Math.min(y0, ty) - 60}px) scale(.9) rotate(-4deg)`, opacity: 1, offset: .45 },
      { transform: `translate(${tx - cw / 2}px,${ty - ch / 2}px) scale(.45) rotate(0deg)`, opacity: 0 },
    ], { duration: dur, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
    L.later(dur * .72, () => {
      nu.waiting = false; S.grow = { t: 0, dur: reduced ? .2 : .9 };
      A.blip(660, { dur: .1, gain: .07 }); A.blip(990, { dur: .12, gain: .07, when: .08 }); A.blip(1320, { dur: .3, gain: .06, when: .16 });
      S.glow = 1; count();
      if (!reduced) E.count.animate([{ color: '#fff1fb', textShadow: '0 0 12px #ff2fd0' }, { color: '', textShadow: 'none' }], { duration: 1200, easing: EASE });
    });
    anim.onfinish = () => chip.remove();
    L.later(dur * .72 + (reduced ? 250 : 1000), () => {
      S.segs = S.segs.filter((s) => !s.dying); S.segs.forEach((s) => (s.w = s.tw)); labelCache.clear(); count();
      S.grow = null;
      if (!dead) { go('idle', { flip: false }); preload(); if (!reduced) E.spinRow.animate([{ transform: 'scale(.9)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 600, easing: BACK, fill: 'backwards' }); }
    });
  }

  // ---------------- audio: previews
  const abCache = new Map();
  const loadAB = (t) => {
    if (!t?.previewUrl) return Promise.resolve(null);
    if (!abCache.has(t.previewUrl)) abCache.set(t.previewUrl, fetch(t.previewUrl).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
    return abCache.get(t.previewUrl);
  };
  const decode = async (t) => { const ab = await loadAB(t); if (!ab || dead) return null; try { return await A.AC().decodeAudioData(ab.slice(0)); } catch { return null; } };
  async function grainOf(t) { const full = await decode(t); return full ? sliceGrain(full) : null; }
  // The landing is decided before the spin so its preview can load while you look at the wheel. Any song can come up, yours too.
  function preload() {
    const playable = S.segs.map((s, i) => [s.t, i]).filter(([t]) => t.previewUrl);
    S.target = playable.length ? playable[(Math.random() * playable.length) | 0][1] : (Math.random() * S.segs.length) | 0;
    const tgt = S.segs[S.target].t;
    S.tGrain = null; S.grains = [];
    S.tFull = decode(tgt); S.tFull.then((b) => { if (b) S.tGrain = sliceGrain(b); });
    const others = [...new Set(playable.map(([t]) => t).filter((t) => t.id !== tgt.id))].sort(() => Math.random() - .5).slice(0, 3);
    others.forEach((t) => grainOf(t).then((g) => g && S.grains.push(g)));
  }
  function sliceGrain(full) {
    const sr = full.sampleRate, st = Math.floor(full.length * .4), len = Math.min(full.length - st, sr * 3);
    const g = A.AC().createBuffer(1, len, sr), d = g.getChannelData(0), l = full.getChannelData(0), r = full.numberOfChannels > 1 ? full.getChannelData(1) : l;
    for (let i = 0; i < len; i++) d[i] = (l[st + i] + r[st + i]) * .5;
    return g;
  }
  // radio-dial snippet on each tick: short, band-limited, louder as it slows; near the end it's the song you'll get
  function grain(speed, late) {
    if (!sound?.on) return;
    const src = late && S.tGrain ? [S.tGrain] : S.grains.length ? S.grains : S.tGrain ? [S.tGrain] : [];
    if (!src.length) return;
    const ac = A.AC(), b = src[(Math.random() * src.length) | 0], t = ac.currentTime, dur = late ? .26 : .06 + .1 * (1 - speed);
    const s = ac.createBufferSource(); s.buffer = b;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700 + speed * 1600; bp.Q.value = late ? .5 : 1.1;
    const g = ac.createGain(), pk = late ? .55 : .22 + .25 * (1 - speed);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + .01); g.gain.setValueAtTime(pk, t + dur - .025); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(bp); bp.connect(g); g.connect(A.OUT()); s.start(t, Math.random() * Math.max(0, b.duration - dur), dur + .02);
  }
  function hissStart() {
    if (!sound?.on || S.hiss) return; const ac = A.AC();
    const len = ac.sampleRate, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(); s.buffer = b; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = .6;
    const g = ac.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(A.OUT()); s.start();
    S.hiss = { s, g };
  }
  function hissLevel(v) { if (S.hiss) S.hiss.g.gain.setTargetAtTime(v, A.AC().currentTime, .05); }
  function hissStop() { if (!S.hiss) return; const h = S.hiss; S.hiss = null; h.g.gain.setTargetAtTime(0, A.AC().currentTime, .08); setTimeout(() => { try { h.s.stop(); h.g.disconnect(); } catch { /* gone */ } }, 500); }

  /** ~10 s from the middle of the preview: full mix first, then the vocal drops out (mid/side cancellation) — a backing track. */
  async function backingTrack() {
    stopPlay(); const buf = await S.tFull; if (!buf || dead || !sound?.on) return false;
    const ac = A.AC(), t = ac.currentTime + .05, off = clamp(buf.duration * .3, 0, Math.max(0, buf.duration - 10.5));
    const src = ac.createBufferSource(); src.buffer = buf;
    const out = ac.createGain(); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(.85, t + .35); out.gain.setValueAtTime(.85, t + 8.8); out.gain.linearRampToValueAtTime(0, t + 10); out.connect(A.OUT());
    const full = ac.createGain(); full.gain.setValueAtTime(1, t + 2.4); full.gain.linearRampToValueAtTime(0, t + 3.4);
    const kar = ac.createGain(); kar.gain.setValueAtTime(0, t); kar.gain.setValueAtTime(0, t + 2.4); kar.gain.linearRampToValueAtTime(1.25, t + 3.4);
    src.connect(full); full.connect(out);
    const sp = ac.createChannelSplitter(2), inv = ac.createGain(), side = ac.createGain(), mid = ac.createGain(), lp = ac.createBiquadFilter();
    inv.gain.value = -1; mid.gain.value = .5; lp.type = 'lowpass'; lp.frequency.value = 170;
    src.connect(sp); sp.connect(side, 0); sp.connect(inv, 1); inv.connect(side);  // L − R: centre-panned vocal cancels
    sp.connect(mid, 0); sp.connect(mid, 1); mid.connect(lp);                          // keep the low end (bass, kick) from the mid
    side.connect(kar); lp.connect(kar); kar.connect(out);
    src.start(t, off, 10.2);
    S.playing = { src, out, nodes: [out, full, kar, sp, inv, side, mid, lp] };
    L.later(2900, () => { if (S.playing?.src === src) setTurn(true); });
    src.onended = () => { if (S.playing?.src === src) { S.playing = null; E.againBtn.hidden = false; } };
    E.againBtn.hidden = true;
    return true;
  }
  function setTurn(v) {
    if (S.turn === v) return; S.turn = v; show();
    const n = root.querySelector('.rw-turn'); if (v && !n.hidden) n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
  }
  function stopPlay() { const p = S.playing; S.playing = null; if (!p) return; try { p.src.stop(); } catch { /* not started */ } setTimeout(() => p.nodes.forEach((n) => { try { n.disconnect(); } catch { /* gone */ } }), 50); }

  // ---------------- mechanical sounds
  function click(speed) {
    if (!sound?.on) return; const ac = A.AC(), t = ac.currentTime, out = A.OUT();
    const len = Math.floor(ac.sampleRate * .03), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 6);
    const s = ac.createBufferSource(); s.buffer = b;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400 + speed * 1600; f.Q.value = 2.5;
    const g = ac.createGain(); g.gain.value = .45 - speed * .25;
    s.connect(f); f.connect(g); g.connect(out); s.start(t);
  }
  const chime = () => { [72, 76, 79, 84].forEach((m, k) => A.blip(440 * Math.pow(2, (m - 69) / 12), { dur: .7, gain: .05, when: k * .06 })); };
  const nope = () => { A.blip(155, { type: 'square', dur: .11, gain: .07 }); A.blip(116, { type: 'square', dur: .24, gain: .07, when: .13 }); };
  function printer(steps, gap) {
    if (!sound?.on) return; const ac = A.AC(), out = A.OUT(), t0 = ac.currentTime;
    for (let k = 0; k < steps; k++) {
      const o = ac.createOscillator(), g = ac.createGain(), t = t0 + k * gap;
      o.type = 'square'; o.frequency.value = 70 + (k % 2) * 9;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.035, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + gap * .8);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + gap);
    }
  }

  // ---------------- 2: spin
  /** Launch at v0 (deg/s), dir ±1. The landing (S.target) was picked in preload(): cubic ease-out to the peg at the
   *  target's far edge, a hang, then it drops back into the segment. */
  function launch(v0, dir = 1) {
    if (S.phase !== 'idle') return refuse();
    if (S.target < 0) preload();
    A.want(); hissStart();
    v0 = clamp(v0, 700, 2600);
    const ar = arcs(), a = ar[S.target], nat = v0 * 1.25;
    // pointer moves against the rotation: clockwise spin exits the segment at its start
    const lip = dir > 0 ? a.a + a.span * .03 : a.a + a.span * .97, home = a.a + a.span * (.32 + Math.random() * .36);
    const thLip = -lip;
    let D = mod(dir * (thLip - S.th)); while (D < nat * .85) D += 360;
    S.phase = 'spinning'; S.spin = { t: 0, from: S.th, D: D * dir, dur: reduced ? 1.2 : 3 * D / v0, settle: 0, lipTh: S.th + D * dir, homeTh: S.th + D * dir + (lip - home) };
    S.vel = 0; S.lastIdx = idxAt(ar);
    show();
  }
  function refuse() {
    nope();
    if (!reduced) {
      E.spin.animate([0, -14, 11, -8, 5, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 500, easing: 'cubic-bezier(.36,.07,.19,.97)' });
      E.cv.animate([{ transform: 'none' }, { transform: 'rotate(-1.2deg)' }, { transform: 'rotate(.8deg)' }, { transform: 'none' }], { duration: 360 });
    }
  }
  function tickCheck(speed, late) {
    const i = idxAt();
    if (i !== S.lastIdx) { S.lastIdx = i; S.flap = 1; click(speed); grain(speed, late); }
  }
  function step(dt) {
    const sec = dt / 1000; S.t += sec;
    if (S.phase === 'spinning') {
      const sp = S.spin; sp.t += sec;
      const u = clamp(sp.t / sp.dur), speed = clamp((1 - u) * (1 - u));
      S.th = sp.from + sp.D * easeOut3(u);
      tickCheck(speed, u > .82); hissLevel(.03 + .05 * speed);
      if (u >= 1) { S.phase = 'settle'; sp.settle = 0; hissLevel(.012); }
    } else if (S.phase === 'settle') {
      const sp = S.spin; sp.settle += sec; const hang = reduced ? 0 : .4;
      if (sp.settle >= hang) {
        const u = clamp((sp.settle - hang) / (reduced ? .2 : .7));
        S.th = sp.lipTh + (sp.homeTh - sp.lipTh) * easeBack(u, 1.2); tickCheck(.1, true);
        if (u >= 1) { S.th = sp.homeTh; land(); }
      }
    } else if (S.phase === 'adding') {
      if (S.grow) {
        S.grow.t += sec; const u = clamp(S.grow.t / S.grow.dur), e = easeBack(u, 1.1);
        S.segs.forEach((s) => { if (s.waiting) return; s.w = s.dying ? 1 - clamp(e) : s.mine && s.tw === 1 && s.grow !== false ? Math.max(0, e) : s.w; });
        if (u >= 1) S.grow.done = true;
      }
      // keep the new slot centred under the peg
      const ar = arcs(), i = S.segs.findIndex((s) => s.mine);
      if (i >= 0) { const want = -(ar[i].a + ar[i].span / 2); let d = mod(want - S.th + 180) - 180; S.th += d * (1 - Math.exp(-sec * 9)); }
      if (labelCache.size > 400) labelCache.clear();
    } else if (!S.drag && (S.phase === 'intro' || S.phase === 'idle' || S.phase === 'search')) {
      // free spin from a nudge, then the idle drift
      const drift = reduced ? 0 : 5;
      S.vel *= Math.exp(-sec * 1.8);
      S.th += (S.vel + drift) * sec;
      if (Math.abs(S.vel) > 20) tickCheck(.6);
      else S.lastIdx = idxAt();
    }
    S.glow *= Math.exp(-sec * 2.2);
    S.flap *= Math.exp(-sec * 16);
    draw();
  }

  // drag / flick the wheel: before you add, it just turns; after, a flick spins it
  const angAt = (e) => { const r = E.cv.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
  L.on(E.cv, 'pointerdown', (e) => {
    if (S.phase === 'landed') { refuse(); return; }
    if (!['intro', 'idle'].includes(S.phase)) return;
    E.cv.setPointerCapture?.(e.pointerId);
    S.drag = { a: angAt(e), t: performance.now(), v: 0, moved: 0 }; S.vel = 0;
  });
  L.on(E.cv, 'pointermove', (e) => {
    if (!S.drag) return; const now = performance.now(), a = angAt(e), d = mod(a - S.drag.a + 180) - 180;
    S.th += d; S.drag.moved += Math.abs(d); S.drag.v = S.drag.v * .5 + (d / Math.max(1, now - S.drag.t)) * 1000 * .5;
    S.drag.a = a; S.drag.t = now; tickCheck(.4); draw();
  });
  const dragEnd = () => {
    if (!S.drag) return; const { v, moved } = S.drag; S.drag = null;
    if (S.phase === 'idle' && Math.abs(v) > 120) return launch(Math.abs(v) * 1.6, Math.sign(v));
    if (S.phase === 'intro') { S.vel = clamp(v, -900, 900); if (moved > 8 && !reduced) E.addBtn.animate([{ transform: 'none' }, { transform: 'scale(1.06)' }, { transform: 'none' }], { duration: 500, easing: BACK }); }
  };
  L.on(E.cv, 'pointerup', dragEnd); L.on(E.cv, 'pointercancel', dragEnd);

  // ---------------- 3: landing + ticket
  function land() {
    const t = S.segs[S.target].t, n = 3 + Math.floor(Math.random() * 58), mins = 21 * 60 + 40 + n * 3 + Math.floor(Math.random() * 3);
    S.own = !!S.segs[S.target].mine;
    S.result = { ...t, n, tm: `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`, signed: false, own: S.own, added: S.added ? { id: S.added.id, song: S.added.song, artist: S.added.artist } : null };
    ls.set(KEY, S.result);
    hissStop(); chime();
    go('landed');
    reveal([...E.text.children]);
    L.later(250, () => backingTrack());
    L.later(reduced ? 100 : 500, () => printTicket(true));
  }
  function fillTicket() {
    const r = S.result;
    E.tkSong.textContent = r.song; E.tkArtist.textContent = r.artist;
    E.tkLine.textContent = T('tkLine', { n: r.n, t: r.tm });
    E.tkStub.textContent = T('tkStub', { n: String(r.n).padStart(3, '0') });
    if (r.artwork) { E.art.src = r.artwork; E.art.hidden = false; E.art.onerror = () => (E.art.hidden = true); }
  }
  function printTicket(animate) {
    fillTicket(); root.classList.add('has-ticket'); fit();
    if (animate && !reduced) {
      const steps = 9, gap = .085; printer(steps, gap);
      const kf = []; for (let k = 0; k <= steps; k++) kf.push({ transform: `translateY(${(-100 + (100 * k) / steps).toFixed(1)}%)`, easing: 'steps(1,end)', offset: k / steps });
      E.ticket.animate(kf, { duration: steps * gap * 1000, fill: 'backwards' });
      [E.actions, E.actions.nextElementSibling].forEach((n, i) => n.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: steps * gap * 1000 + 100 + i * 80, easing: EASE, fill: 'backwards' }));
    }
  }

  // hold to sign
  let holdA = null;
  function startHold(e) {
    if (S.signed || !S.result) return; e?.preventDefault?.();
    holdA?.cancel();
    holdA = E.sig.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: reduced ? 500 : 1100, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'forwards' });
    E.hold.querySelector('i').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: reduced ? 500 : 1100, easing: 'linear', fill: 'forwards' });
    holdA.onfinish = sign;
  }
  function endHold() { if (S.signed || !holdA) return; holdA.onfinish = null; holdA.reverse(); E.hold.querySelector('i').getAnimations().forEach((a) => a.reverse()); }
  function sign() {
    if (S.signed || dead) return; S.signed = true; S.result.signed = true; ls.set(KEY, S.result);
    A.blip(1046, { dur: .18, gain: .08 }); A.blip(1568, { dur: .4, gain: .07, when: .09 });
    E.ticket.classList.add('is-signed');
    if (!reduced) E.ticket.animate([{ transform: 'none' }, { transform: 'translateY(4px) rotate(.4deg)' }, { transform: 'none' }], { duration: 320, easing: BACK });
    show();
    E.actions.querySelector('[data-act="done"]').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: EASE });
  }
  L.on(E.hold, 'pointerdown', startHold);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => L.on(E.hold, ev, endHold));
  L.on(E.hold, 'keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) startHold(e); });
  L.on(E.hold, 'keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') endHold(); });

  L.on(root, 'click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !root.contains(b)) return;
    const a = b.dataset.act;
    if (a === 'open') openSearch();
    else if (a === 'close') closeSearch();
    else if (a === 'pick') pick(+b.dataset.i, b);
    else if (a === 'spin') { if (S.phase === 'idle') launch(1400 + Math.random() * 500); else if (S.phase === 'landed') refuse(); }
    else if (a === 'again') { A.want(); if (!S.tFull && S.result) S.tFull = decode(S.result); backingTrack(); }
    else if (a === 'done') {
      stopPlay(); const r = S.result;
      onDone({ song: r.song, artist: r.artist, preview: r.previewUrl || null, artwork: r.artwork, previewUrl: r.previewUrl, queue: r.n, eta: r.tm, signed: S.signed, own: !!r.own,
        addedSong: r.added || (S.added && { id: S.added.id, song: S.added.song, artist: S.added.artist }) || null });
    }
  });
  L.on(root, 'keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') closeSearch(); });

  // ---------------- start: the wheel, as it stands
  await buildWheel();
  const saved = ls.get(KEY, null);
  if (saved?.song) {
    // a spin already happened on this device (no re-spins, even after a reload)
    S.result = saved; S.signed = !!saved.signed; S.own = !!saved.own; S.turn = true;
    let i = S.segs.findIndex((s) => s.t.id === saved.id); if (i < 0) { S.segs[0].t = saved; i = 0; }
    S.target = i; const a = arcs()[i]; S.th = -(a.a + a.span / 2);
    S.phase = 'landed'; show(); printTicket(false); E.againBtn.hidden = false;
    if (S.signed) { E.sig.style.strokeDashoffset = 0; E.ticket.classList.add('is-signed'); }
  } else if (S.added) { const ar = arcs(), i = S.segs.findIndex((s) => s.mine); S.th = -(ar[i].a + ar[i].span / 2); S.phase = 'idle'; show(); preload(); }
  else show();
  seeded.then(() => { if (dead || S.result) return; if (S.phase === 'intro' && !S.segs.some((s) => !String(s.t.id).startsWith('fb'))) buildWheel(); else refreshOthers(); });
  document.fonts?.load?.('800 16px "Bricolage Grotesque"').then(() => { labelCache.clear(); draw(); }).catch(() => {});

  const ro = new ResizeObserver(() => fit()); ro.observe(E.stage);
  fit();

  let raf = 0, last = 0;
  function loop(now) { raf = requestAnimationFrame(loop); const dt = last ? Math.min(50, now - last) : 16; last = now; step(dt); }

  return {
    start() {
      if (dead || S.running) return; S.running = true; last = 0; raf = requestAnimationFrame(loop);
      if (!S.started) {
        S.started = true; reveal([...E.text.children, ...E.act.children]);
        if (!reduced) E.cv.animate([{ transform: 'rotate(-40deg) scale(.86)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 1300, easing: EASE, fill: 'backwards' });
      }
    },
    stop() { S.running = false; cancelAnimationFrame(raf); stopPlay(); hissStop(); },
    destroy() { this.stop(); dead = true; holdA?.cancel(); searchAbort?.abort(); clearTimeout(searchTimer); L.abort(); ro.disconnect(); document.querySelectorAll('.rw-chip').forEach((c) => c.remove()); root.remove(); rmCss(); A.close(); },
    reset: resetLocal,
    get state() { return { phase: S.phase, result: S.result, signed: S.signed, index: S.segs.length ? idxAt() : -1, target: S.target, slots: S.segs.length, mine: S.segs.findIndex((s) => s.mine), grains: S.grains.length, tGrain: !!S.tGrain }; },
    _advance(ms) { const ticks = []; for (let t = 0; t < ms; t += 16) { const k = S.lastIdx; step(16); if (S.lastIdx !== k) ticks.push(Math.round(t)); } return ticks; }, // test hook
  };
}
