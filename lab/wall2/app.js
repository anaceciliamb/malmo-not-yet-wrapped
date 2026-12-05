// The wall: staggered columns of passes, each surrounded by its result elements (stills from flow D's elements.js).
// Tap / hover plays a short snippet of the person's song; hold / stay plays a longer one.
import { copy } from './copy.js';
import { bindCopy } from '../_edit/copyedit.js';
import * as store from './store.js';
import { previewFor, clearSongCache } from './songs.js';
import * as audio from './audio.js';
import { still, clearStills } from './stills.js';
import { drawArt, hash, rng, palette, lum, mix } from './art.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const hoverable = matchMedia('(hover: hover) and (pointer: fine)');
const HOLD = 800;      // ms before a hold / hover becomes the long snippet
const INTENT = 110;    // ms of hover before anything plays (so sweeping across the wall stays quiet)
const ASPECT = 470 / 365;

document.title = copy.meta.title;
$('#hint').dataset.copy = hoverable.matches ? 'page.hintHover' : 'page.hintTouch';
$('#reset').title = copy.dev.resetTitle;
$('#reset').addEventListener('click', async () => { store.reset(); clearSongCache(); await clearStills(); location.reload(); });

const wallEl = $('#wall'), colsEl = $('#cols'), fxEl = $('#fx');
let entries = [];
const cards = []; // { e, seed, slot, pass, group, els:{}, url }

// ------------------------------------------------------------------ build
function cardHTML(e) {
  const [l1 = '', l2 = ''] = Array.isArray(e.line) ? e.line : String(e.line || '').split('\n');
  const k = e.karaoke || {};
  return `
    <article class="pass" tabindex="0" role="button" aria-label="${esc(copy.card.play(e.name, k.song || '', k.artist || ''))}">
      <div class="txt">
        <p class="k"><span class="m" data-copy="card.kicker"></span>${e.you ? `<b class="you" data-copy="card.you"></b>` : ''}</p>
        <h2 class="name"><span class="m">${esc(e.name)}</span></h2>
        <p class="lines"><span class="m">${esc(l1)}</span><br><span class="m">${esc(l2)}</span></p>
      </div>
      <div class="box">
        <canvas width="840" height="500"></canvas>
        ${k.song ? `<p class="song"><i class="ico m"></i><span class="t m">${esc(k.song)}</span><span class="a m">${esc(k.artist || '')}</span></p>` : ''}
        <p class="msg"></p>
        <i class="bar"><i></i></i>
      </div>
    </article>`;
}

function build(list) {
  entries = list;
  $('#count').textContent = copy.page.count(list.length);
  list.forEach((e) => {
    const seed = hash(e.id || e.name);
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.innerHTML = cardHTML(e);
    const pass = $('.pass', slot);
    const pal = palette(e);
    const light = [...pal].sort((a, b) => lum(b) - lum(a))[0];
    pass.style.setProperty('--tint', mix('#ecebe6', light, 0.14));
    pass.style.setProperty('--accent', [...pal].sort((a, b) => lum(a) - lum(b))[Math.min(1, pal.length - 1)]);
    const cv = $('canvas', pass);
    drawArt(cv, e, seed);
    // label colour from the art under it
    const px = cv.getContext('2d', { willReadFrequently: true }).getImageData(20, 330, 400, 150).data;
    let L = 0; for (let i = 0; i < px.length; i += 16) L += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    L /= px.length / 16;
    pass.style.setProperty('--lc', L > 165 ? '#121212' : '#ffffff');
    const group = document.createElement('div');
    group.className = 'g';
    fxEl.appendChild(group);
    const c = { e, seed, slot, pass, group, els: {}, url: null };
    cards.push(c);
    bind(c);
  });
  layoutCols();
}

// columns: 2 (sketch). 3 only on wide screens if ?cols=3.
const wantCols = () => {
  const q = +new URLSearchParams(location.search).get('cols');
  if (q >= 1 && q <= 4) return q;
  return 2;
};
let ncols = 0;
function layoutCols() {
  const n = wantCols();
  if (n !== ncols) {
    ncols = n;
    colsEl.innerHTML = '';
    const cols = Array.from({ length: n }, () => { const d = document.createElement('div'); d.className = 'col'; colsEl.appendChild(d); return d; });
    cards.forEach((c, i) => cols[i % n].appendChild(c.slot));
  }
  const colW = colsEl.firstElementChild.getBoundingClientRect().width;
  [...colsEl.children].forEach((col, i) => { col.style.paddingTop = `${i % 2 ? Math.round(colW * ASPECT * 0.19) : 0}px`; });
}

// ------------------------------------------------------------------ name fit
function fitNames() {
  cards.forEach(({ pass }) => {
    const name = $('.name', pass), span = $('.name span', pass);
    name.style.fontSize = '';
    const W = pass.clientWidth, avail = W * (1 - 0.082 - 0.05);
    const w = span.getBoundingClientRect().width;
    if (w > avail) name.style.fontSize = `${(23.5 * avail) / w}cqw`;
    const lines = $('.lines', pass);
    lines.style.fontSize = '';
    const lw = Math.max(...[...lines.querySelectorAll('.m')].map((el) => el.getBoundingClientRect().width));
    if (lw > avail) lines.style.fontSize = `${(8.2 * avail) / lw}cqw`;
  });
}

// ------------------------------------------------------------------ placement
// Everything in wall coordinates. Text (every card's, and the header's) is protected; elements avoid it, stay inside
// the page horizontally and don't pile onto each other.
const rectOf = (el, origin) => { const r = el.getBoundingClientRect(); return { x: r.left - origin.left, y: r.top - origin.top, w: r.width, h: r.height }; };
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function protectedRects(origin) {
  const out = [];
  document.querySelectorAll('.top .kicker span, .top h1 span, .top .hint span').forEach((el) => out.push(rectOf(el, origin)));
  cards.forEach(({ pass }) => {
    // measure relative to the untransformed slot (the pass may be mid-entrance)
    const slotR = pass.parentElement.getBoundingClientRect(), passR = pass.getBoundingClientRect();
    const dx = slotR.left - passR.left, dy = slotR.top - passR.top;
    const pad = Math.max(4, pass.clientWidth * 0.022);
    pass.querySelectorAll('.m').forEach((el) => {
      for (const r of el.getClientRects()) {
        if (!r.width) continue;
        out.push({ x: r.left + dx - origin.left - pad, y: r.top + dy - origin.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 });
      }
    });
  });
  return out;
}

// shape of a placed still: unrotated -> per-band rects from its alpha profile; rotated -> its AABB
function shape(s, vx, vy, vw, rot) {
  const bw = s.box.x1 - s.box.x0, bh = s.box.y1 - s.box.y0;
  const vh = (vw / bw) * s.aspect * bh;
  const n = s.bands.length, parts = [];
  s.bands.forEach((b, i) => { if (b) parts.push({ x: vx + b[0] * vw, y: vy + (vh * i) / n, w: (b[1] - b[0]) * vw, h: vh / n + 0.5 }); });
  if (!rot) return { aabb: { x: vx, y: vy, w: vw, h: vh }, parts, vh };
  // rotate each band about the element's centre (the image is rotated about its own centre; close enough here)
  const a = (rot * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), cx = vx + vw / 2, cy = vy + vh / 2;
  let X0 = Infinity, Y0 = Infinity, X1 = -Infinity, Y1 = -Infinity;
  const rp = parts.map((p) => {
    const xs = [], ys = [];
    for (const [px, py] of [[p.x, p.y], [p.x + p.w, p.y], [p.x, p.y + p.h], [p.x + p.w, p.y + p.h]]) {
      const dx = px - cx, dy = py - cy; xs.push(cx + dx * co - dy * si); ys.push(cy + dx * si + dy * co);
    }
    const r = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    X0 = Math.min(X0, r.x); Y0 = Math.min(Y0, r.y); X1 = Math.max(X1, r.x + r.w); Y1 = Math.max(Y1, r.y + r.h);
    return r;
  });
  return { aabb: { x: X0, y: Y0, w: X1 - X0, h: Y1 - Y0 }, parts: rp, vh };
}

// the same still, mirrored horizontally (img gets scaleX(-1))
const mirror = (s) => ({ ...s, flip: true, box: { ...s.box, x0: 1 - s.box.x1, x1: 1 - s.box.x0 }, bands: s.bands.map((b) => b && [1 - b[1], 1 - b[0]]) });

function makePlacer(origin, minX, maxX) {
  const text = protectedRects(origin);
  const placed = []; // { aabb, kind }
  return {
    try(s, vx, vy, vw, rot, kind, maxShare) {
      const sh = shape(s, vx, vy, vw, rot);
      const a = sh.aabb;
      if (a.x < minX || a.x + a.w > maxX || a.y + origin.top + scrollY < 4) return null;
      for (const p of sh.parts) for (const t of text) if (hit(p, t)) return null;
      for (const o of placed) {
        const ov = overlap(a, o.aabb);
        if (!ov) continue;
        const share = ov / Math.min(a.w * a.h, o.aabb.w * o.aabb.h);
        if (share > (kind === 'glass' && o.kind === 'glass' ? 0.04 : maxShare)) return null;
      }
      return sh;
    },
    commit(sh, kind) { placed.push({ aabb: sh.aabb, kind }); },
  };
}

function setEl(c, key, s, vx, vy, vw, rot, delay, extra = {}) {
  let el = c.els[key];
  if (!el) {
    el = document.createElement('div');
    el.className = `el ${extra.cls || ''}`;
    el.innerHTML = `<img alt="" decoding="async" src="${s.url}"${s.flip ? ' style="transform:scaleX(-1)"' : ''}>`;
    c.group.appendChild(el);
    c.els[key] = el;
  }
  const bw = s.box.x1 - s.box.x0, iw = vw / bw, ih = iw * s.aspect;
  el.style.width = `${iw}px`; el.style.height = `${ih}px`;
  el.style.setProperty('--x', `${(vx - s.box.x0 * iw).toFixed(1)}px`);
  el.style.setProperty('--y', `${(vy - s.box.y0 * ih).toFixed(1)}px`);
  el.style.setProperty('--r', `${rot.toFixed(2)}deg`);
  if (!extra.cls?.includes('glass')) el.style.transformOrigin = `${(((s.box.x0 + s.box.x1) / 2) * iw).toFixed(1)}px ${(((s.box.y0 + s.box.y1) / 2) * ih).toFixed(1)}px`;
  el.style.setProperty('--d', `${delay}s`);
  if (extra.hx != null) { el.style.setProperty('--hx', `${extra.hx}px`); el.style.setProperty('--hy', `${extra.hy}px`); el.style.setProperty('--hr', `${extra.hr}deg`); }
  el.hidden = false;
}

const GLASS_FAMILIES = {
  corner: { x: 0.52, y: -0.055 },  // overlapping the top-right corner, spilling out (the sketch)
  low: { x: -0.24, y: 0.6 },       // standing low on the left, over the image box (sketch, right column)
  lowR: { x: 0.5, y: 0.52 },
  lowMid: { x: 0.12, y: 0.6 },
};
const DUMPLING_ANCHORS = [[-0.03, 0.64], [1.03, 0.77], [0.8, 0.85], [0.16, 1.01], [0.58, 1.045], [-0.05, 0.9], [1.0, 0.98], [0.36, 1.07]];

async function stillsFor(c) {
  const e = c.e, big = innerWidth >= 900;
  const r = rng(c.seed ^ 0x9e3779b9);
  const coats = e.dumplings?.coatings?.length ? e.dumplings.coatings : ['titanium'];
  const n = Math.max(3, Math.min(innerWidth < 600 ? 4 : 5, e.dumplings?.count || 4));
  const dump = Array.from({ length: n }, (_, i) => still('dumplings', { count: 1, coatings: [coats[i % coats.length]] }, { size: big ? 320 : 256, angle: r() < 0.5 ? 0 : 0.7 }));
  const [glass, mic, ...dumps] = await Promise.all([
    e.drink ? still('drink', { name: e.drink.name || '', colors: e.drink.colors || [], shaken: !!e.drink.shaken, art: e.drink.art || null }, { size: big ? 768 : 512, drinkStyle: 'martini', angle: 0 }) : null,
    e.karaoke ? still('karaoke', { song: e.karaoke.song || '', artist: e.karaoke.artist || '', preview: null }, { size: big ? 512 : 384, angle: 0 }) : null,
    ...dump,
  ]);
  return { glass, mic, dumps };
}

let placing = 0;
async function placeAll() {
  const token = ++placing;
  const ready = await Promise.all(cards.map((c) => (c.stills ||= stillsFor(c)).catch(() => null)));
  if (token !== placing) return;
  const origin = wallEl.getBoundingClientRect();
  // elements may spill into the page gutters, never past the viewport edges
  const vw = document.documentElement.clientWidth;
  const placer = makePlacer({ left: origin.left, top: origin.top }, -origin.left + 3, vw - origin.left - 3);
  cards.forEach((c, i) => {
    const st = ready[i]; if (!st) return;
    const slotR = c.slot.getBoundingClientRect();
    const X = slotR.left - origin.left, Y = slotR.top - origin.top, W = slotR.width, H = W * ASPECT;
    const r = rng(c.seed);
    const tryAt = (s, vx, vy, w, rot, kind, share = 0.15) => placer.try(s, vx, vy, w, rot, kind, share);

    // --- glass
    if (st.glass) {
      const vw = W * (0.7 + r() * 0.06);
      const order = r() < 0.16 ? ['low', 'corner', 'lowR', 'lowMid'] : ['corner', 'low', 'lowR', 'lowMid'];
      const jx = (r() - 0.5) * 0.06 * W, jy = (r() - 0.5) * 0.04 * H;
      let done = false;
      for (const fam of order) {
        const f = GLASS_FAMILIES[fam];
        const steps = [];
        for (const dy of [0, -0.04, -0.08, 0.04, -0.12, -0.16, 0.08, -0.2]) for (const dx of [0, 0.04, -0.04, 0.08, 0.12, -0.08, 0.16, 0.2, 0.24]) steps.push([dx, dy, Math.abs(dx) + Math.abs(dy) * 1.3]);
        steps.sort((a, b) => a[2] - b[2]);
        for (const scale of [1, 0.88, 0.76, 0.64]) {
          for (const [dx, dy] of steps) {
            const vx = X + (f.x + dx) * W + jx, vy = Y + (f.y + dy) * H + jy, w = vw * scale;
            const sh = tryAt(st.glass, vx, vy, w, 0, 'glass');
            if (sh) {
              placer.commit(sh, 'glass');
              setEl(c, 'glass', st.glass, vx, vy, w, (r() - 0.5) * 3, 0.15, { cls: 'glass', hx: 0, hy: -3, hr: 2.5 });
              done = true; break;
            }
          }
          if (done) break;
        }
        if (done) break;
      }
      if (!done && c.els.glass) c.els.glass.hidden = true;
    }

    // --- mic (the karaoke object), lying at a bottom corner
    if (st.mic) {
      const right = r() < 0.6;
      const len = W * (0.4 + r() * 0.06);
      const rot = (right ? 1 : -1) * (14 + r() * 22); // the still already leans right; mirrored it leans left
      const s = right ? st.mic : mirror(st.mic), bw = s.box.x1 - s.box.x0, bh = s.box.y1 - s.box.y0;
      // size so the long side is `len`
      const vw = bh * s.aspect > bw ? len * (bw / (bh * s.aspect)) : len;
      let done = false;
      for (const [ax, ay] of right ? [[0.82, 1.02], [0.9, 0.9], [0.5, 1.06], [0.14, 1.04]] : [[0.1, 1.03], [0.04, 0.9], [0.45, 1.06], [0.84, 1.02]]) {
        for (const [dx, dy] of [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.04], [0, -0.04], [0.1, 0.03], [-0.1, 0.03], [-0.15, 0], [0, 0.08]]) {
          const cx = X + (ax + dx) * W, cy = Y + (ay + dy) * H;
          const vh = (vw / bw) * s.aspect * bh;
          const vx = cx - vw / 2, vy = cy - vh / 2;
          const sh = tryAt(s, vx, vy, vw, rot, 'mic', 0.18);
          if (sh) { placer.commit(sh, 'mic'); setEl(c, 'mic', s, vx, vy, vw, rot, 0.3, { cls: 'mic', hx: 0, hy: -2, hr: right ? -3 : 3 }); done = true; break; }
        }
        if (done) break;
      }
      if (!done && c.els.mic) c.els.mic.hidden = true;
    }

    // --- dumplings, scattered round the lower edges
    const anchors = DUMPLING_ANCHORS.map((a) => [...a, r()]).sort((a, b) => a[2] - b[2]);
    let ai = 0;
    st.dumps.forEach((s, k) => {
      if (!s) return;
      const vw = W * (0.14 + r() * 0.07), rot = (r() - 0.5) * 44;
      const hx = (r() - 0.5) * 6, hy = -2 - r() * 3;
      let done = false;
      for (; ai < anchors.length && !done; ai++) {
        const [ax, ay] = anchors[ai];
        for (const [dx, dy] of [[0, 0], [0.04, 0], [-0.04, 0], [0, 0.03], [0, -0.03], [0.07, 0.03], [-0.07, -0.03]]) {
          const cx = X + (ax + dx + (r() - 0.5) * 0.03) * W, cy = Y + (ay + dy + (r() - 0.5) * 0.02) * H;
          const vh = (vw / (s.box.x1 - s.box.x0)) * s.aspect * (s.box.y1 - s.box.y0);
          const vx = cx - vw / 2, vy = cy - vh / 2;
          const sh = tryAt(s, vx, vy, vw, rot, 'dumpling', 0.12);
          if (sh) { placer.commit(sh, 'dumpling'); setEl(c, `d${k}`, s, vx, vy, vw, rot, 0.38 + k * 0.07, { hx, hy, hr: (r() - 0.5) * 8 }); done = true; break; }
        }
      }
      if (!done && c.els[`d${k}`]) c.els[`d${k}`].hidden = true;
    });
  });
}

// ------------------------------------------------------------------ reveal
const io = new IntersectionObserver((list) => {
  list.forEach((en) => {
    if (!en.isIntersecting) return;
    const c = cards.find((x) => x.slot === en.target); if (!c) return;
    c.slot.classList.add('is-in');
    c.group.classList.add('is-in');
    if (c.url) audio.prefetch(c.url);
    io.unobserve(en.target);
  });
}, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

// ------------------------------------------------------------------ audio + interaction
let playingCard = null;
function setHot(c, on) { c.group.classList.toggle('is-hot', !!on); }
function flash(c, key, ms = 1600) {
  const m = $('.msg', c.pass); m.dataset.copy = key; bindCopy(m.parentElement);
  c.pass.classList.add('show-msg');
  clearTimeout(c.msgT); c.msgT = setTimeout(() => c.pass.classList.remove('show-msg'), ms);
}
function start(c, dur) {
  if (!c.url) { flash(c, c.urlPending ? 'audio.loading' : 'audio.none'); return; }
  audio.play(c.e.id, c.url, dur);
}

audio.onChange((s) => {
  const now = s.id ? cards.find((c) => c.e.id === s.id) : null;
  if (playingCard && playingCard !== now) { playingCard.pass.classList.remove('is-playing', 'is-loading'); if (!playingCard.hover) setHot(playingCard, false); }
  playingCard = now;
  if (now) { now.pass.classList.add('is-playing'); now.pass.classList.toggle('is-loading', !!s.loading); setHot(now, true); tick(); }
});
let raf = 0;
function tick() {
  cancelAnimationFrame(raf);
  const s = audio.state();
  if (!s.id || !playingCard) return;
  const p = s.loading ? 0 : Math.max(0, Math.min(1, s.t / audio.LONG));
  playingCard.pass.style.setProperty('--p', p.toFixed(4));
  raf = requestAnimationFrame(tick);
}

// first gesture anywhere unlocks audio (iOS needs touchend / click)
const unlockOnce = () => audio.unlock();
['touchend', 'click', 'keydown'].forEach((t) => addEventListener(t, unlockOnce, { capture: true, passive: true }));

function bind(c) {
  const { pass } = c;
  let hoverT = 0, extT = 0, holdT = 0, press = null;
  const clear = () => { clearTimeout(hoverT); clearTimeout(extT); clearTimeout(holdT); };

  pass.addEventListener('contextmenu', (ev) => ev.preventDefault());

  // mouse: hover = short, stay = long, leave = fade out, click = toggle
  pass.addEventListener('pointerenter', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    c.hover = true; setHot(c, true);
    if (!audio.ready()) { flash(c, 'audio.enable', 2400); return; }
    hoverT = setTimeout(() => {
      start(c, audio.SHORT);
      extT = setTimeout(() => { if (c.hover) audio.extend(c.e.id, audio.LONG); }, HOLD - INTENT);
    }, INTENT);
  });
  pass.addEventListener('pointerleave', (ev) => {
    if (ev.pointerType !== 'mouse') return;
    c.hover = false; clear();
    if (playingCard === c) audio.stop(c.e.id); else setHot(c, false);
    c.pass.classList.remove('show-msg');
  });

  // touch / pen: tap = short, hold = long (starts while still holding), tap again = stop
  pass.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse') return;
    press = { x: ev.clientX, y: ev.clientY, held: false };
    holdT = setTimeout(() => {
      if (!press) return;
      press.held = true;
      if (audio.ready()) start(c, audio.LONG);
    }, HOLD);
  });
  pass.addEventListener('pointermove', (ev) => {
    if (!press || ev.pointerType === 'mouse') return;
    if (Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > 10) { press = null; clearTimeout(holdT); }
  });
  pass.addEventListener('pointercancel', () => { press = null; clearTimeout(holdT); });
  pass.addEventListener('pointerup', (ev) => {
    if (ev.pointerType === 'mouse' || !press) return;
    clearTimeout(holdT);
    const p = press; press = null;
    audio.unlock();
    if (p.held) { if (playingCard !== c) start(c, audio.LONG); else audio.extend(c.e.id, audio.LONG); return; }
    if (playingCard === c) audio.stop(c.e.id); else start(c, audio.SHORT);
  });

  pass.addEventListener('click', (ev) => {
    if (ev.pointerType && ev.pointerType !== 'mouse') return; // touch handled above
    if (ev.detail === 0) return; // keyboard handled below
    audio.unlock();
    if (playingCard === c) { audio.stop(c.e.id); return; }
    c.pass.classList.remove('show-msg');
    start(c, audio.SHORT);
    clearTimeout(extT);
    extT = setTimeout(() => { if (c.hover) audio.extend(c.e.id, audio.LONG); }, HOLD);
  });
  pass.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    ev.preventDefault();
    audio.unlock();
    if (playingCard === c) audio.stop(c.e.id); else start(c, audio.LONG);
  });
}

// ------------------------------------------------------------------ boot
const list = await store.list();
build(list);
bindCopy(document);
fitNames();
cards.forEach((c) => io.observe(c.slot));
if (reduced.matches) document.documentElement.classList.add('reduced');

cards.forEach((c) => {
  c.urlPending = true;
  previewFor(c.e.karaoke).then((u) => {
    c.url = u; c.urlPending = false;
    if (u && c.slot.classList.contains('is-in')) audio.prefetch(u);
  });
});

await (document.fonts?.ready ?? Promise.resolve());
fitNames();
placeAll();

let rzT = 0, lastW = innerWidth;
addEventListener('resize', () => {
  if (innerWidth === lastW) return; // ignore iOS toolbar height changes
  lastW = innerWidth;
  clearTimeout(rzT);
  rzT = setTimeout(() => { layoutCols(); fitNames(); placeAll(); }, 160);
});
