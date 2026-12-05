// Wall 3 · B: the index.
// At rest: a tight hairline grid of mini passes (number, name set to fill its cell, line, song, a bar in their drink's
// colours) over flow D's live aurora. No objects, only the bugle by the heading. A second view sets the same cells as
// a typographic index (rows, columns), switched with a view transition.
// Open a cell: the glass grows out of the cell into the full pass, the name flies with it, the grid falls away, and their
// drink (flag with the name) and their dumplings (rebuilt from the game's shape data: see dumpling.js) come in around
// the pass, live in the bg engine's scene and light. Their song plays (15 s). Step through with the arrows, a swipe or
// the keys; close and it folds back into its cell.
import { copy, fill } from './copy.js';
import { bindCopy } from '../../_edit/copyedit.js';
import * as store from './store.js';
import { previewFor, clearSongCache } from './songs.js';
import * as audio from './audio.js';
import mountBg from '../../flow/d/bg.js';
import { sfx } from '../../flow/d/sfx.js';
import { fontsReady, DRINK_STYLES, COATING_IDS } from '../../flow/d/elements.js';
import { dumplingGeometry, synthShape } from './dumpling.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = (n) => String(n).padStart(2, '0');
const hashS = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = matchMedia('(min-width: 900px)');
const MIX = { id: 'mix', name: 'Mix', colors: ['#c23dff', '#4a2cff', '#3df2ff', '#ffb43d'], bg: '#07060d', aurora: { mode: 1, scale: 1.6, intensity: .95, spread: .38, speed: 1 } };
const VIEW_KEY = 'malmo.wall3b.view';
const qs = new URLSearchParams(location.search);
const drinkOverride = DRINK_STYLES.includes(qs.get('drink')) ? qs.get('drink') : null;
const fresh = qs.get('new');
const EASE = 'cubic-bezier(.2,.8,.2,1)';

const page = $('#page'), wall = $('#wall'), tilesEl = $('#tiles'), focusEl = $('#focus'), card = $('#card'), cin = $('#cin'), cbg = $('.c-bg', card);
document.title = copy.meta.title;
$('#reset').title = copy.dev.resetTitle;
$('#reset').addEventListener('click', () => { store.reset(); clearSongCache(); location.href = location.pathname; });

// ------------------------------------------------------------------ data
const lineOf = (e) => (Array.isArray(e.line) ? e.line : String(e.line || '').split('\n'));
const drinkBar = (d) => {
  const c = (d?.colors?.length ? d.colors : ['#8e95a8', '#c9ccd6']).slice(0, 4);
  if (d?.shaken !== false) return `linear-gradient(90deg,${c.join(',')})`;
  const st = c.map((x, i) => `${x} ${(i / c.length * 100).toFixed(1)}% ${((i + 1) / c.length * 100).toFixed(1)}%`);
  return `linear-gradient(90deg,${st.join(',')})`;
};
const drinkChip = (d) => {
  const c = (d?.colors?.length ? d.colors : ['#8e95a8', '#c9ccd6']).slice(0, 4);
  if (d?.shaken !== false) return `linear-gradient(160deg,${c.join(',')})`;
  const st = c.map((x, i) => `${x} ${(i / c.length * 100).toFixed(1)}% ${((i + 1) / c.length * 100).toFixed(1)}%`);
  return `linear-gradient(180deg,${st.join(',')})`;
};
// up to three of their dumplings: the game's own (coating + shape), else seeded from the pass
function dumplingsOf(e) {
  const d = e.dumplings || {}, h = hashS(e.id);
  if (Array.isArray(d.dumplings) && d.dumplings.length) {
    return d.dumplings.slice(0, 3).map((x, i) => ({ coating: COATING_IDS.includes(x.coating) ? x.coating : COATING_IDS[(h + i) % COATING_IDS.length], shape: x.shape || synthShape(`${e.id}:${i}`) }));
  }
  const cs = (d.coatings || []).filter((x) => COATING_IDS.includes(x));
  const n = Math.max(1, Math.min(3, d.count || 3));
  return Array.from({ length: n }, (_, i) => ({
    coating: cs.length ? cs[(i + (cs.length < n ? h : 0)) % cs.length] : COATING_IDS[(h + i * 2) % COATING_IDS.length],
    shape: synthShape(`${e.id}:${i}`),
  }));
}

// ------------------------------------------------------------------ the grid
let list = [], cells = [];
function tileHTML(e, k) {
  const [l1 = '', l2 = ''] = lineOf(e), kar = e.karaoke || {};
  const label = fill(copy.card.open, { name: e.name, song: kar.song || '', artist: kar.artist || '' });
  const tag = fresh && e.id === fresh ? '<span class="tag" data-copy="card.fresh"></span>' : e.you ? '<span class="tag" data-copy="card.you"></span>' : '<span class="open" aria-hidden="true">→</span>';
  return `<button type="button" class="tile" data-k="${k}" aria-label="${esc(label)}">
    <span class="t-top"><span class="no">${pad2(k + 1)}</span>${tag}</span>
    <span class="t-name">${esc(e.name)}</span>
    <span class="t-line">${esc(l1)}<br>${esc(l2)}</span>
    <span class="t-song"><span class="s">${esc(kar.song || '')}</span><span class="a">${esc(kar.artist || '')}</span></span>
    <span class="t-chip" aria-hidden="true"></span>
  </button>`;
}
function build() {
  tilesEl.innerHTML = '';
  cells = list.map((e, k) => {
    const li = document.createElement('li');
    li.className = 'cell'; li.style.setProperty('--i', k);
    li.style.setProperty('--drink', drinkBar(e.drink)); li.style.setProperty('--drinkr', drinkChip(e.drink));
    if (fresh && e.id === fresh) li.classList.add('is-new');
    li.innerHTML = tileHTML(e, k);
    const tile = $('.tile', li);
    tile.style.viewTransitionName = `t${k}`;
    tile.addEventListener('click', () => open(k));
    // warm the song while the finger / pointer is on its way
    tile.addEventListener('pointerenter', () => warm(k));
    tile.addEventListener('pointerdown', () => warm(k), { passive: true });
    tilesEl.appendChild(li);
    return { li, tile, e, url: null, urlPending: true };
  });
  $('#count').textContent = fill(copy.page.count, { n: pad2(list.length) });
  blanks();
}
// empty cells square off the last row; the first one invites
let blankN = -1;
function blanks() {
  const cols = parseInt(getComputedStyle(wall).getPropertyValue('--cols'), 10) || 2;
  const n = (cols - (list.length % cols)) % cols;
  if (n === blankN) return; blankN = n;
  tilesEl.querySelectorAll('.blank').forEach((x) => x.remove());
  for (let i = 0; i < n; i++) {
    const li = document.createElement('li');
    li.className = 'cell blank'; li.setAttribute('aria-hidden', i ? 'true' : 'false');
    if (!i) li.innerHTML = `<a class="make" href="../../flow/d/" data-ui><span>${pad2(list.length + 1)}</span><b data-copy="card.make"></b></a>`;
    tilesEl.appendChild(li);
  }
  bindCopy(tilesEl);
}
// names are set to fill their cell: short names big, long names small. The rhythm of the grid.
function fitTiles() {
  if (wall.dataset.view !== 'grid') return;
  cells.forEach(({ tile }) => {
    const n = $('.t-name', tile), cs = getComputedStyle(tile);
    const avail = tile.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    n.style.setProperty('--fs', '100px');
    const w = n.scrollWidth || 1;
    n.style.setProperty('--fs', `${Math.max(20, Math.min(tile.clientWidth * .46, Math.floor(100 * avail / w * 100) / 100))}px`);
  });
}
function fitCardName() {
  const n = $('.c-name', cin); if (!n) return;
  const avail = cin.clientWidth - parseFloat(getComputedStyle(cin).paddingLeft) * 2;
  n.style.setProperty('--fs', '100px');
  const w = n.scrollWidth || 1;
  n.style.setProperty('--fs', `${Math.max(30, Math.min(wide.matches ? 100 : 88, Math.floor(100 * avail / w)))}px`);
}

// grid <-> index
let view = 'grid';
try { view = localStorage.getItem(VIEW_KEY) === 'index' ? 'index' : 'grid'; } catch (e) { /* ignore */ }
function setView(v, animate = true) {
  if (v === wall.dataset.view && animate) return;
  view = v;
  try { localStorage.setItem(VIEW_KEY, v); } catch (e) { /* ignore */ }
  document.querySelectorAll('.views button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  const apply = () => { wall.dataset.view = v; fitTiles(); };
  if (animate && !reduced && document.startViewTransition) document.startViewTransition(apply);
  else apply();
}
document.querySelectorAll('.views button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

// ------------------------------------------------------------------ audio
let pokedAt = 0, cur = -1, playingId = null, raf = 0;
const songBtn = () => $('.c-song', cin);
function warm(k) { const c = cells[k]; if (c?.url) audio.prefetch(c.url); }
function flash(key, ms = 1800) {
  const b = songBtn(); if (!b) return;
  const m = $('.msg', b); m.dataset.copy = key; bindCopy(b);
  b.classList.add('show-msg'); clearTimeout(flash.t); flash.t = setTimeout(() => b.classList.remove('show-msg'), ms);
}
function play(k) {
  const c = cells[k]; if (!c) return;
  if (!c.url) { flash(c.urlPending ? 'audio.loading' : 'audio.none'); if (c.urlPending) c.wantPlay = true; return; }
  audio.play(c.e.id, c.url, audio.LONG);
}
audio.onChange((s) => {
  playingId = s.id;
  const b = songBtn(); if (!b) return;
  const mine = cur >= 0 && s.id === list[cur].id;
  b.classList.toggle('is-playing', mine); b.classList.toggle('is-loading', mine && !!s.loading);
  $('.pp', b).setAttribute('aria-label', mine ? copy.focus.stop : copy.focus.play);
  if (!mine) b.style.setProperty('--p', 0);
  tick();
});
function tick() {
  cancelAnimationFrame(raf);
  const s = audio.state(), b = songBtn();
  if (!s.id || !b || cur < 0 || s.id !== list[cur].id) return;
  b.style.setProperty('--p', (s.loading ? 0 : Math.max(0, Math.min(1, s.t / s.dur))).toFixed(4));
  raf = requestAnimationFrame(tick);
}
['touchend', 'click', 'keydown'].forEach((t) => addEventListener(t, () => audio.unlock(), { capture: true, passive: true }));
['touchend', 'click', 'keydown'].forEach((t) => addEventListener(t, () => sfx.unlock(), { capture: true, passive: true, once: true }));

// ------------------------------------------------------------------ the open pass
function cardHTML(k) {
  const e = list[k], [l1 = '', l2 = ''] = lineOf(e), kar = e.karaoke || {}, d = e.drink, ds = dumplingsOf(e);
  const coats = [...new Set(ds.map((x) => x.coating))].map((c) => copy.coatings[c] || c).join(' · ');
  const tag = fresh && e.id === fresh ? '<span class="tag" data-copy="card.fresh"></span>' : e.you ? '<span class="tag" data-copy="card.you"></span>' : '';
  return `<header class="c-top"><span data-copy="card.kicker"></span>${tag || `<span>No. ${pad2(k + 1)}</span>`}</header>
    <h2 class="c-name">${esc(e.name)}</h2>
    <p class="c-line">${esc(l1)}<br>${esc(l2)}</p>
    <dl class="c-spec">
      ${d ? `<div><dt data-copy="focus.drink"></dt><dd><em>${esc(d.name)}</em><span class="m" data-copy="focus.${d.shaken === false ? 'layered' : 'shaken'}"></span></dd></div>` : ''}
      <div><dt data-copy="focus.dumplings"></dt><dd>${(e.dumplings?.dumplings?.length || e.dumplings?.count || ds.length)} <span class="m">${esc(coats)}</span></dd></div>
    </dl>
    ${kar.song ? `<button type="button" class="c-song">
      <span class="lb" data-copy="focus.song"></span><span class="s">${esc(kar.song)}</span><span class="a">${esc(kar.artist || '')}</span><span class="msg"></span>
      <span class="pp" role="img" aria-label="${esc(copy.focus.play)}"><i></i><i></i><i></i></span></button>` : ''}`;
}
function render(k) {
  cur = k;
  const e = list[k];
  card.style.setProperty('--drink', drinkBar(e.drink));
  cin.innerHTML = cardHTML(k);
  bindCopy(cin);
  fitCardName();
  $('#pos').textContent = fill(copy.focus.pos, { i: pad2(k + 1), n: pad2(list.length) });
  const b = songBtn();
  if (b) {
    b.addEventListener('click', () => { if (playingId === e.id) audio.stop(e.id); else play(k); });
    b.classList.toggle('is-playing', playingId === e.id); tick();
  }
}

// live objects around the open pass (bg.anchor: same scene, env and rim light as the bg objects)
let bg = null, live = null, objToken = 0, bugle = null;
const SPEC = {
  phone: { drink: { x: .72, y: -.25, s: .76, z: 2.6 }, d: [{ x: .14, y: 1.13, s: .44, z: 1.5 }, { x: .88, y: 1.09, s: .36, z: 2.1 }, { x: -.04, y: .5, s: .3, z: 1.1 }] },
  wide: { drink: { x: 1.3, y: .22, s: 1.05, z: 2.6 }, d: [{ x: -.34, y: .7, s: .52, z: 1.5 }, { x: 1.18, y: .98, s: .4, z: 2.1 }, { x: -.2, y: .06, s: .32, z: 1.1 }] },
};
async function showObjects(k) {
  const token = ++objToken;
  hideObjects();
  if (!bg) return;
  const e = list[k], L = wide.matches ? SPEC.wide : SPEC.phone, ds = dumplingsOf(e);
  const style = drinkOverride || (DRINK_STYLES.includes(e.drinkStyle) ? e.drinkStyle : 'martini');
  const specs = [];
  if (e.drink) specs.push({ kind: 'drink', payload: e.drink, drinkStyle: style, ...L.drink, delay: .18, lag: 8 });
  ds.forEach((d, i) => specs.push({ kind: 'dumpling', coating: d.coating, ...L.d[i], delay: .3 + i * .1, lag: 6 + i }));
  const geos = ds.map((d) => dumplingGeometry(d.shape));
  const h = await bg.anchor(card, specs);
  let gi = 0;
  h.objects?.forEach((o) => { if (o.kind !== 'dumpling') return; const g = geos[gi++]; o.b.node.traverse((x) => { if (x.isMesh) x.geometry = g; }); });
  const item = { h, geos };
  if (token !== objToken) { dropObjects(item, 0); return; }
  live = item;
}
function hideObjects(ms = 260) { if (!live) return; const it = live; live = null; dropObjects(it, ms); }
function dropObjects({ h, geos }, ms) {
  const os = h.objects || [], s0 = os.map((o) => o.anchor.s), t0 = performance.now();
  const end = () => { h.dispose(); geos.forEach((g) => g.dispose()); bg?.setPointer?.(0, 0); };
  if (reduced || !ms) { end(); return; }
  const step = (now) => {
    const u = Math.min(1, (now - t0) / ms), k = 1 - u * u;
    os.forEach((o, i) => { o.anchor.s = Math.max(1e-3, s0[i] * k); });
    if (u < 1) requestAnimationFrame(step); else end();
  };
  requestAnimationFrame(step);
}
function scaleBugle(to, ms = 400) {
  const o = bugle?.objects?.[0]; if (!o) return;
  if (o.anchor.s0 == null) o.anchor.s0 = o.anchor.s;
  const from = o.anchor.s, target = o.anchor.s0 * to, t0 = performance.now();
  if (reduced) { o.anchor.s = Math.max(1e-3, target); return; }
  const step = (now) => { const u = Math.min(1, (now - t0) / ms), e = 1 - (1 - u) ** 3; o.anchor.s = Math.max(1e-3, from + (target - from) * e); if (u < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

let isOpen = false, busy = false, lastTile = null;
const rectOf = (el) => el.getBoundingClientRect();
function flyName(fromEl, toEl, ms, back = false) {
  const a = rectOf(fromEl), b = rectOf(toEl);
  const fa = parseFloat(getComputedStyle(fromEl).fontSize), fb = parseFloat(getComputedStyle(toEl).fontSize);
  const t = `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${fa / fb})`;
  const kf = back ? [{ transform: 'none' }, { transform: t }] : [{ transform: t }, { transform: 'none' }];
  return toEl.animate(kf, { duration: ms, easing: EASE, fill: 'both' });
}
function growFrom(tileRect, ms, back = false) {
  const c = rectOf(card);
  const from = { top: `${tileRect.top - c.top}px`, left: `${tileRect.left - c.left}px`, right: `${c.right - tileRect.right}px`, bottom: `${c.bottom - tileRect.bottom}px`, borderRadius: '0px' };
  const to = { top: '0px', left: '0px', right: '0px', bottom: '0px', borderRadius: '20px' };
  return cbg.animate(back ? [to, from] : [from, to], { duration: ms, easing: EASE, fill: 'both' });
}

async function open(k) {
  if (isOpen || busy) return;
  const c = cells[k]; if (!c) return;
  isOpen = true; busy = true; lastTile = c.tile;
  sfx.unlock?.();
  const tileRect = rectOf(c.tile), tName = $('.t-name', c.tile);
  const tNameRect = rectOf(tName), tFs = parseFloat(getComputedStyle(tName).fontSize);
  document.documentElement.classList.add('locked');
  focusEl.hidden = false;
  focusEl.classList.add('opening');
  render(k);
  play(k);
  page.classList.add('away');
  scaleBugle(0);
  showObjects(k);
  if (!reduced) {
    const n = $('.c-name', cin), b = rectOf(n), fb = parseFloat(getComputedStyle(n).fontSize);
    const t = `translate(${tNameRect.left - b.left}px,${tNameRect.top - b.top}px) scale(${tFs / fb})`;
    const a1 = growFrom(tileRect, 640);
    const a2 = n.animate([{ transform: t }, { transform: 'none' }], { duration: 700, easing: EASE });
    setTimeout(() => focusEl.classList.remove('opening'), 280);
    await Promise.all([a1.finished, a2.finished]).catch(() => {});
    a1.cancel();
  } else focusEl.classList.remove('opening');
  busy = false;
  $('#close').focus({ preventScroll: true });
}

async function close() {
  if (!isOpen || busy) return;
  busy = true;
  const k = cur, c = cells[k];
  audio.stop();
  hideObjects(220);
  scaleBugle(1, 700);
  // where its cell is, at rest (the page is scaled back while away)
  page.style.transition = 'none'; page.classList.remove('away');
  c.tile.scrollIntoView({ block: 'nearest' });
  const tileRect = rectOf(c.tile), tName = $('.t-name', c.tile);
  page.classList.add('away'); void page.offsetWidth; page.style.transition = '';
  if (!reduced) {
    focusEl.classList.add('closing');
    const n = $('.c-name', cin);
    const a1 = growFrom(tileRect, 460, true), a2 = flyName(tName, n, 480, true);
    setTimeout(() => page.classList.remove('away'), 140);
    await Promise.all([a1.finished, a2.finished]).catch(() => {});
    a1.cancel(); a2.cancel();
  } else page.classList.remove('away');
  focusEl.hidden = true;
  focusEl.classList.remove('closing', 'opening');
  document.documentElement.classList.remove('locked');
  cin.innerHTML = ''; cur = -1;
  isOpen = false; busy = false;
  c.tile.focus({ preventScroll: true });
}

async function step(dir) {
  if (!isOpen || busy) return;
  busy = true;
  const k = (cur + dir + list.length) % list.length;
  play(k);
  showObjects(k);
  if (!reduced) {
    cin.classList.add(dir > 0 ? 'out-l' : 'out-r');
    await new Promise((r) => setTimeout(r, 200));
  }
  cin.classList.remove('out-l', 'out-r');
  render(k);
  if (!reduced) { cin.classList.add(dir > 0 ? 'in-l' : 'in-r'); setTimeout(() => cin.classList.remove('in-l', 'in-r'), 520); }
  busy = false;
}

$('#close').addEventListener('click', close);
$('#prev').addEventListener('click', () => step(-1));
$('#next').addEventListener('click', () => step(1));
$('#scrim').addEventListener('click', () => { if (performance.now() - pokedAt > 500) close(); });
addEventListener('keydown', (ev) => {
  if (!isOpen) return;
  if (ev.key === 'Escape') { ev.preventDefault(); close(); }
  else if (ev.key === 'ArrowRight') { ev.preventDefault(); step(1); }
  else if (ev.key === 'ArrowLeft') { ev.preventDefault(); step(-1); }
  else if (ev.key === 'Tab') { // keep focus inside the open pass
    const f = [...focusEl.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetParent);
    const i = f.indexOf(document.activeElement);
    if (ev.shiftKey && i <= 0) { ev.preventDefault(); f.at(-1).focus(); } else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus(); }
  }
});
// swipe the pass sideways to step through
{
  let sx = 0, sy = 0, on = false;
  card.addEventListener('pointerdown', (ev) => { if (ev.pointerType === 'mouse') return; on = true; sx = ev.clientX; sy = ev.clientY; });
  card.addEventListener('pointercancel', () => { on = false; });
  card.addEventListener('pointerup', (ev) => {
    if (!on) return; on = false;
    const dx = ev.clientX - sx, dy = ev.clientY - sy;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1);
  });
}

// ------------------------------------------------------------------ boot
list = await store.list();
if (fresh) { const i = list.findIndex((e) => e.id === fresh); if (i > 0) list.unshift(...list.splice(i, 1)); }
build();
bindCopy(document);
setView(view, false);
cells.forEach((c) => {
  previewFor(c.e.karaoke).then((u) => {
    c.url = u; c.urlPending = false;
    if (c.wantPlay && cur >= 0 && list[cur].id === c.e.id && u) { c.wantPlay = false; play(cells.indexOf(c)); }
  });
});

await Promise.all([document.fonts?.ready, fontsReady()].filter(Boolean));
fitTiles();
requestAnimationFrame(() => wall.classList.add('in'));
if (fresh) setTimeout(() => cells.find((c) => c.e.id === fresh)?.li.classList.add('calm'), 3200);

let lastW = innerWidth, rzT = 0;
addEventListener('resize', () => {
  if (innerWidth === lastW) return; // iOS toolbar
  lastW = innerWidth; clearTimeout(rzT);
  rzT = setTimeout(() => { blanks(); fitTiles(); if (isOpen) { fitCardName(); showObjects(cur); } placeBugle(); }, 160);
});

// the live scene: MIX aurora, no objects at rest. Only the bugle, by the heading.
bg = await mountBg($('#bg'), { gradient: MIX, objects: 'none', density: 0, reduced, sfx, scroll: true, onPoke: () => { pokedAt = performance.now(); } });
async function placeBugle() {
  bugle?.dispose(); bugle = null;
  const spec = wide.matches ? { kind: 'bugle', x: .9, y: .42, s: .15, z: 1.8, par: .16, delay: .5 } : { kind: 'bugle', x: .82, y: .3, s: .42, z: 1.8, par: .16, delay: .5 };
  bugle = await bg.anchor($('#h1'), [spec]);
  if (isOpen) scaleBugle(0, 0);
}
await placeBugle();
if (isOpen) showObjects(cur);
const deep = qs.get('open');
if (deep) { const k = list.findIndex((e) => e.id === deep); if (k >= 0) open(k); }
window.wall = { bg, list, cells, audio, open, close, step, setView, get cur() { return cur; } };   // debug handle
