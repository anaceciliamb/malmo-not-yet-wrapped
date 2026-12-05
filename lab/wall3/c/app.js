// Wall 3 · C: the guest file. All passes on one ring, like a rolodex on the office desk.
// The front card reads; the next five peek over it by their tabs (in their drink's colours). Pull down (or scroll)
// and the front card flips toward you, the next one rises. Tap a card behind to flip to it, tap the front one to open:
// it lifts out of the ring, their drink and their dumplings (rebuilt from the shapes they made) are served below it,
// live in the bg engine's scene, and their song plays. One ring, no scrolling page.
import { copy, fill } from './copy.js';
import { bindCopy } from '../../_edit/copyedit.js';
import * as store from './store.js';
import { previewFor, clearSongCache } from './songs.js';
import * as audio from './audio.js';
import mountBg from './bg.js';
import { sfx } from '../../flow/d/sfx.js';
import { fontsReady, DRINK_STYLES, COATING_IDS } from '../../flow/d/elements.js';
import { uglyGeometry, fakeShape, hashS } from './ugly.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hoverable = matchMedia('(hover: hover) and (pointer: fine)').matches;
const MIX = { id: 'mix', name: 'Mix', colors: ['#c23dff', '#4a2cff', '#3df2ff', '#ffb43d'], bg: '#07060d', aurora: { mode: 1, scale: 1.6, intensity: .95, spread: .38, speed: 1 } };
const qs = new URLSearchParams(location.search);
const drinkOverride = DRINK_STYLES.includes(qs.get('drink')) ? qs.get('drink') : null;
const fresh = qs.get('new');

document.title = copy.meta.title;
$('#hint').dataset.copy = hoverable ? 'page.hintHover' : 'page.hintTouch';
$('#reset').title = copy.dev.resetTitle;
$('#reset').addEventListener('click', () => { store.reset(); clearSongCache(); location.href = location.pathname; });

// ------------------------------------------------------------------ data
const list = await store.list();
if (fresh) { const i = list.findIndex((e) => e.id === fresh); if (i > 0) list.unshift(...list.splice(i, 1)); }
const N = list.length;
const pad2 = (n) => String(n).padStart(2, '0');
const drinkGrad = (e) => {
  const c = (e.drink?.colors?.length ? e.drink.colors : MIX.colors).slice(0, 3);
  return c.length > 1 ? `linear-gradient(90deg,${c.join(',')})` : c[0];
};

// ------------------------------------------------------------------ cards
const ring = $('#ring'), file = $('#file'), serve = $('#serve'), cap = $('#cap'), edge = $('#edge');
const cards = list.map((e, i) => {
  const [l1 = '', l2 = ''] = Array.isArray(e.line) ? e.line : String(e.line || '').split('\n');
  const k = e.karaoke || {};
  const el = document.createElement('article');
  el.className = 'card'; el.dataset.i = i; el.setAttribute('role', 'button'); el.tabIndex = -1;
  el.setAttribute('aria-label', fill(copy.card.open, { name: e.name, song: k.song || '', artist: k.artist || '' }));
  el.style.setProperty('--dg', drinkGrad(e));
  el.style.setProperty('--tx', `${[6, 30, 54, 18, 42][i % 5]}%`);
  el.innerHTML = `
    <span class="tab"><span>${pad2(i + 1)}</span><span class="tn">${esc(e.name)}</span></span><i class="hair"></i>
    <p class="row"><span class="k" data-copy="card.kicker"></span>${e.you ? '<b class="you" data-copy="card.you"></b>' : ''}</p>
    <h2 class="name">${esc(e.name)}</h2>
    <p class="ln">${esc(l1)}<br>${esc(l2)}</p>
    ${k.song ? `<div class="song"><button type="button" class="play" tabindex="-1" aria-label="${esc(copy.audio.play)}"><i></i><i></i><i></i></button>
      <p class="tx"><span class="s">${esc(k.song)}</span><span class="a"><span class="ar">${esc(k.artist || '')}</span><span class="msg"></span></span></p></div>` : ''}
    <span class="prog"></span>
    <button type="button" class="close" aria-label="${esc(copy.card.close)}"></button>`;
  ring.appendChild(el);
  if (fresh && e.id === fresh) el.classList.add('is-new');
  return { e, el, i, url: null, urlPending: true };
});
edge.innerHTML = cards.map((c) => `<i style="--c:${(c.e.drink?.colors || MIX.colors)[1] || (c.e.drink?.colors || MIX.colors)[0]}"></i>`).join('');
const ticks = [...edge.children];
$('#count').textContent = fill(copy.page.count, { n: N });
edge.setAttribute('aria-label', copy.index.label);
bindCopy(document);

// ------------------------------------------------------------------ layout (all in viewport px, written as CSS vars)
const L = {};
const root = document.documentElement.style;
function measure() {
  const W = innerWidth, H = innerHeight, wide = W >= 900;
  const top = $('#top').getBoundingClientRect();
  Object.assign(L, { W, H, wide });
  L.cw = wide ? 460 : Math.min(340, W - 40);
  L.ch = Math.round(L.cw * (wide ? .6 : .66));
  L.peek = wide ? 33 : 26;
  L.behind = clamp(N - 2, 0, 5);
  const fanH = L.peek * L.behind + 22, footH = wide ? 100 : 96;
  L.hx = Math.round((W - L.cw) / 2);
  const a0 = Math.max(top.bottom + 14, wide ? H * .2 : 0) + fanH, a1 = H - footH - L.ch;
  L.hy = Math.round(a1 > a0 ? a0 + (a1 - a0) * .42 : a0);
  if (wide) {
    L.ox = Math.round(W / 2 - L.cw - 30); L.oy = Math.round(clamp(H / 2 - L.ch / 2 - 10, top.bottom + 40, H));
    L.serve = { x: W / 2 + 20, y: L.oy - 90, w: Math.min(480, W / 2 - 60), h: L.ch + 180 };
  } else {
    L.ox = L.hx; L.oy = Math.round(top.bottom + 26);
    const sy = L.oy + L.ch + 12;
    L.serve = { x: 14, y: sy, w: W - 28, h: clamp(H - sy - 14, 200, 380) };
  }
  root.setProperty('--cw', `${L.cw}px`); root.setProperty('--ch', `${L.ch}px`);
  root.setProperty('--hx', `${L.hx}px`); root.setProperty('--hy', `${L.hy}px`);
  root.setProperty('--po', `${Math.round(L.hy - (wide ? 300 : 240))}px`);
  Object.assign(serve.style, { left: `${L.serve.x}px`, top: `${L.serve.y}px`, width: `${L.serve.w}px`, height: `${L.serve.h}px` });
  edge.style.setProperty('--g', `${N > 60 ? 1 : N > 30 ? 2 : 3}px`);
  placeZone();
}
// the calm zone the bg objects keep off: the ring (fan + front card), or the open card + what's served
const zone = document.createElement('div');
Object.assign(zone.style, { position: 'fixed', pointerEvents: 'none', visibility: 'hidden' });
document.body.appendChild(zone);
function placeZone() {
  let r;
  if (openI >= 0) {
    const x0 = Math.min(L.ox, L.serve.x), y0 = Math.min(L.oy - 20, L.serve.y), x1 = Math.max(L.ox + L.cw, L.serve.x + L.serve.w), y1 = Math.max(L.oy + L.ch, L.serve.y + L.serve.h * .8);
    r = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  } else r = { x: L.hx, y: L.hy - L.peek * L.behind - 22, w: L.cw, h: L.ch + L.peek * L.behind + 22 };
  Object.assign(zone.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  bg?.focus(zone);
}
function fitNames() {
  cards.forEach((c) => {
    const n = $('.name', c.el); n.style.removeProperty('--nfs');
    const max = L.cw - 40, w = n.scrollWidth;
    if (w > max) n.style.setProperty('--nfs', `${Math.max(24, Math.floor((L.wide ? 56 : 44) * max / w))}px`);
  });
}

// ------------------------------------------------------------------ the ring: one continuous position, spring + drag
let pos = 0, posT = 0, vel = 0, dragging = false;
let openI = -1, openK = 0, openT = 0;
let hoverI = -1;
const lift = new Float32Array(N);
const wrapD = (d) => { if (N < 2) return d; d = ((d % N) + N) % N; return d > N - 1.5 ? d - N : d; };
const front = () => ((Math.round(pos) % N) + N) % N;
let lastFront = -1;

function render() {
  const k = openK, f = front();
  for (const c of cards) {
    const d = wrapD(c.i - pos);
    const isOpen = c.i === openI;
    const show = isOpen || (d > -1.02 && d < L.behind + 1);
    if (!show) { if (c.vis) { c.el.style.visibility = 'hidden'; c.vis = false; } continue; }
    let tx = 0, ty, tz, rx, op;
    if (d < 0) {          // flipping toward you over the hinge
      const a = -d;
      ty = a * 10; tz = 0; rx = -a * 104; op = 1 - ss(.62, .98, a);
    } else {              // the stack: each one further back, leaning back, its tab peeking above the one in front
      ty = -L.peek * d * (1 - .04 * d) - lift[c.i] * 7; tz = -d * 30; rx = 5 * Math.min(d, 1) + 2.2 * Math.max(0, d - 1);
      op = 1 - ss(L.behind - .4, L.behind + .95, d);
    }
    if (isOpen) {
      tx = (L.ox - L.hx) * k; ty = ty * (1 - k) + (L.oy - L.hy) * k; tz *= 1 - k; rx *= 1 - k; op = Math.max(op, k);
    } else if (k > 0) { op *= 1 - k; ty += 40 * k; }
    const s = c.el.style;
    s.transform = `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,${tz.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg)`;
    s.opacity = op.toFixed(3);
    s.zIndex = isOpen ? 300 : d < 0 ? 200 : 100 - Math.round(d * 10);
    s.setProperty('--b', (isOpen ? 0 : clamp(d, 0, 1.6) / 1.6).toFixed(3));
    if (!c.vis) { s.visibility = 'visible'; c.vis = true; }
    const behind = !isOpen && d > .5;
    if (behind !== c.behind) { c.el.classList.toggle('is-behind', behind); c.behind = behind; }
  }
  if (f !== lastFront) {
    if (lastFront >= 0) { cards[lastFront].el.tabIndex = -1; ticks[lastFront]?.classList.remove('on'); }
    cards[f].el.tabIndex = 0; ticks[f]?.classList.add('on');
    edge.setAttribute('aria-valuenow', f + 1); edge.setAttribute('aria-valuetext', list[f].name);
    if (lastFront >= 0 && !reduced) flick();
    lastFront = f;
  }
}

let raf = 0, last = performance.now();
const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
function frame(now) {
  raf = 0;
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  let busy = false;
  if (!dragging) {
    if (reduced) { pos = posT; vel = 0; }
    else { const K = 170, C = 2 * Math.sqrt(K) * .92; vel += ((posT - pos) * K - vel * C) * dt; pos += vel * dt; }
    if (Math.abs(posT - pos) < .0005 && Math.abs(vel) < .002) { pos = posT; vel = 0; } else busy = true;
  } else busy = true;
  if (intro) { const t = Math.min(1, (now - intro.t0) / intro.ms); pos = intro.from * (1 - (1 - t) ** 3.2); posT = 0; vel = 0; if (t >= 1) { intro = null; introDone(); } else busy = true; }
  const ok = reduced ? openT : openK + (openT - openK) * (1 - Math.exp(-dt * 9));
  openK = Math.abs(ok - openT) < .001 ? openT : ok; if (openK !== openT) busy = true;
  for (let i = 0; i < N; i++) { const t = i === hoverI ? 1 : 0; if (lift[i] !== t) { lift[i] += (t - lift[i]) * (1 - Math.exp(-dt * 14)); if (Math.abs(lift[i] - t) < .01) lift[i] = t; busy = true; } }
  render();
  if (busy) kick();
}
const goTo = (i) => { posT = Math.round(pos) + wrapD(i - Math.round(pos)); kick(); };
const step = (n) => { closeCard(); posT = Math.round(posT) + n; kick(); };

// a paper flick per card that passes the front (Web Audio, quiet; silent until the first gesture)
let tac = null;
function flick() {
  if (!tac || tac.state !== 'running') return;
  const t = tac.currentTime, len = Math.floor(tac.sampleRate * .03), b = tac.createBuffer(1, len, tac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const s = tac.createBufferSource(), f = tac.createBiquadFilter(), g = tac.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = 2600 + Math.random() * 900; f.Q.value = 1.4; g.gain.value = .11;
  s.connect(f).connect(g).connect(tac.destination); s.start(t);
}
const unlock = () => {
  audio.unlock(); sfx.unlock();
  try { if (!tac) tac = new (window.AudioContext || window.webkitAudioContext)(); if (tac.state !== 'running') tac.resume().catch(() => {}); } catch (e) { /* no audio */ }
};
['touchend', 'click', 'keydown'].forEach((t) => addEventListener(t, unlock, { capture: true, passive: true }));

// ------------------------------------------------------------------ open: lift out, serve, play
let served = null;
function coatingAt(e, n) {
  const ds = e.dumplings?.dumplings, cs = (e.dumplings?.coatings || []).filter((x) => COATING_IDS.includes(x));
  const c = ds?.[n]?.coating;
  if (COATING_IDS.includes(c)) return c;
  return cs.length ? cs[n % cs.length] : COATING_IDS[(hashS(e.id) + n * 2) % COATING_IDS.length];
}
function serveSpecs(e) {
  const style = drinkOverride || (DRINK_STYLES.includes(e.drinkStyle) ? e.drinkStyle : 'martini');
  const wide = L.wide, specs = [];
  if (e.drink) specs.push(wide ? { kind: 'drink', payload: e.drink, drinkStyle: style, x: .62, y: .46, s: 1.0, z: 2.4, delay: .05, dur: .9, lag: 8 }
    : { kind: 'drink', payload: e.drink, drinkStyle: style, x: .64, y: .46, s: 1.02, z: 2.4, delay: .05, dur: .9, lag: 8 });
  const n = clamp(e.dumplings?.count || e.dumplings?.dumplings?.length || 3, 1, 3);
  const spots = wide ? [[.1, .46, .36], [.28, .78, .3], [.97, .7, .26]] : [[.17, .52, .34], [.3, .78, .3], [.9, .86, .25]];
  for (let j = 0; j < n; j++) {
    const shape = e.dumplings?.dumplings?.[j]?.shape || fakeShape(hashS(`${e.id}:${j}`));
    const [x, y, s] = spots[j];
    specs.push({ kind: 'dumpling', coating: coatingAt(e, j), geo: uglyGeometry(shape), x, y, s, z: 1.2 + j * .5, delay: .22 + j * .12, dur: .8, lag: 7 + j });
  }
  return specs;
}
function openCard(i, { sound = true } = {}) {
  if (openI === i) return;
  closeCard(true);
  openI = i; openT = 1;
  const c = cards[i], e = c.e;
  goTo(i);
  c.el.classList.add('is-open'); document.body.classList.add('has-open');
  const n = e.dumplings?.count || e.dumplings?.dumplings?.length || 0;
  cap.innerHTML = `${e.drink?.name ? `<span class="d">${esc(e.drink.name)}</span>` : ''}${n ? `<span class="n">${esc(n === 1 ? copy.serve.dumpling : fill(copy.serve.dumplings, { n }))}</span>` : ''}`;
    if (bg) { const h = bg.anchor(serve, serveSpecs(e)); served = h; h.then?.((x) => { if (served === h) served = x; else x.release(); }); }
  placeZone();
  if (sound) start(c); else c.el.classList.add('is-mute');
  kick();
}
function closeCard(quiet) {
  if (openI < 0) return;
  const c = cards[openI];
  c.el.classList.remove('is-open', 'is-mute', 'show-msg'); document.body.classList.remove('has-open');
  audio.stop(c.e.id);
  const h = served; served = null;
  if (h && h.release) h.release(); else h?.then?.((x) => x.release());
  openI = -1; openT = 0; placeZone(); kick();
  if (!quiet) c.el.focus?.({ preventScroll: true });
}

// ------------------------------------------------------------------ audio
let playing = null;
function flash(c, key, ms = 1800) {
  const m = $('.msg', c.el); if (!m) return;
  m.textContent = copy.audio[key] || ''; c.el.classList.add('show-msg');
  clearTimeout(c.msgT); c.msgT = setTimeout(() => c.el.classList.remove('show-msg'), ms);
}
function start(c) {
  c.el.classList.remove('is-mute');
  if (!c.url) { flash(c, c.urlPending ? 'loading' : 'none'); if (c.urlPending) c.want = true; return; }
  audio.play(c.e.id, c.url, audio.LONG);
}
audio.onChange((s) => {
  const now = s.id ? cards.find((c) => c.e.id === s.id) : null;
  if (playing && playing !== now) { playing.el.classList.remove('is-playing', 'is-loading'); playing.el.style.setProperty('--p', 0); }
  playing = now;
  if (now) { now.el.classList.add('is-playing'); now.el.classList.toggle('is-loading', !!s.loading); progress(); }
});
let praf = 0;
function progress() {
  cancelAnimationFrame(praf);
  const s = audio.state(); if (!s.id || !playing) return;
  playing.el.style.setProperty('--p', (s.loading ? 0 : clamp(s.t / s.dur, 0, 1)).toFixed(4));
  praf = requestAnimationFrame(progress);
}
cards.forEach((c) => previewFor(c.e.karaoke).then((u) => {
  c.url = u; c.urlPending = false;
  if (u && Math.abs(wrapD(c.i - pos)) < 3) audio.prefetch(u);
  if (c.want && openI === c.i) { c.want = false; if (u) start(c); else flash(c, 'none'); }
}));

// ------------------------------------------------------------------ input: drag / flick, tap, wheel, keys, the edge
let press = null;
file.addEventListener('pointerdown', (ev) => {
  if (ev.button > 0 || intro) return;
  press = { x: ev.clientX, y: ev.clientY, t: performance.now(), p0: pos, moved: false, hist: [[performance.now(), ev.clientY]], target: ev.target, id: ev.pointerId };
});
file.addEventListener('pointermove', (ev) => {
  if (press && press.id === ev.pointerId) {
    const dy = ev.clientY - press.y, dx = ev.clientX - press.x;
    if (!press.moved && Math.hypot(dx, dy) > 8) {
      press.moved = true; dragging = true; file.classList.add('is-drag'); closeCard(true);
      try { file.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
      press.y = ev.clientY; press.p0 = pos;
    }
    if (press.moved) {
      pos = press.p0 + (ev.clientY - press.y) / (L.ch * .62);
      press.hist.push([performance.now(), ev.clientY]); if (press.hist.length > 6) press.hist.shift();
      kick();
    }
    return;
  }
  if (ev.pointerType === 'mouse') { // hover: a peeking card lifts by its tab
    const el = ev.target.closest?.('.card'); const i = el && !el.classList.contains('is-open') && wrapD(+el.dataset.i - pos) > .5 ? +el.dataset.i : -1;
    if (i !== hoverI) { hoverI = i; kick(); }
  }
});
file.addEventListener('pointerleave', () => { if (hoverI >= 0) { hoverI = -1; kick(); } });
const endPress = (ev) => {
  if (!press || press.id !== ev.pointerId) return;
  const p = press; press = null;
  if (p.moved) {
    dragging = false; file.classList.remove('is-drag');
    const h = p.hist, a = h[0], b = h[h.length - 1], dtm = Math.max(16, b[0] - a[0]);
    const v = ev.type === 'pointercancel' ? 0 : (b[1] - a[1]) / dtm / (L.ch * .62) * 1000; // positions per second
    vel = v; posT = Math.round(pos + clamp(v * .16, -6, 6));
    kick(); return;
  }
  if (ev.type === 'pointercancel') return;
  tap(p.target);
};
file.addEventListener('pointerup', endPress);
file.addEventListener('pointercancel', endPress);
function tap(target) {
  if (target.closest?.('.close')) { closeCard(); return; }
  const el = target.closest?.('.card');
  if (!el) { if (openI >= 0) closeCard(); return; }
  const i = +el.dataset.i;
  if (i === openI) {
    if (target.closest('.play')) { if (playing === cards[i]) audio.stop(cards[i].e.id); else start(cards[i]); }
    else closeCard();
    return;
  }
  if (Math.abs(wrapD(i - pos)) < .5) openCard(i); else { closeCard(true); goTo(i); }
}
let wheelT = 0;
addEventListener('wheel', (ev) => {
  ev.preventDefault();
  if (intro) return;
  closeCard(true);
  const d = Math.abs(ev.deltaY) > Math.abs(ev.deltaX) ? ev.deltaY : ev.deltaX;
  posT += clamp(d * (ev.deltaMode === 1 ? 16 : 1), -120, 120) / 240;
  clearTimeout(wheelT); wheelT = setTimeout(() => { posT = Math.round(posT); kick(); }, 130);
  kick();
}, { passive: false });
addEventListener('keydown', (ev) => {
  if (ev.target.closest?.('[contenteditable="true"]')) return;
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') { ev.preventDefault(); step(1); }
  else if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') { ev.preventDefault(); step(-1); }
  else if (ev.key === 'Escape') closeCard();
  else if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.closest?.('.card')) {
    ev.preventDefault(); const i = front();
    if (openI === i) closeCard(); else openCard(i);
  }
});
// the edge of the ring: one tick per pass, drag along it to riffle
let scrub = null;
const edgeAt = (x) => { const r = edge.getBoundingClientRect(); return clamp(Math.floor((x - r.left) / r.width * N), 0, N - 1); };
edge.addEventListener('pointerdown', (ev) => { scrub = ev.pointerId; try { edge.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ } closeCard(true); goTo(edgeAt(ev.clientX)); });
edge.addEventListener('pointermove', (ev) => { if (scrub === ev.pointerId) goTo(edgeAt(ev.clientX)); });
['pointerup', 'pointercancel'].forEach((t) => edge.addEventListener(t, () => { scrub = null; }));
edge.addEventListener('keydown', (ev) => { if (ev.key === 'Home') goTo(0); if (ev.key === 'End') goTo(N - 1); });
edge.setAttribute('aria-valuemin', 1); edge.setAttribute('aria-valuemax', N);

// ------------------------------------------------------------------ boot
let bg = null, intro = null;
measure(); fitNames();
// riffle in: the ring spins and lands on the first card (yours, if you just made it)
if (!reduced && N > 2) { const from = -Math.min(N - 1, 9); pos = posT = from; intro = { from, t0: performance.now() + 250, ms: 1700 }; }
render(); kick();
function introDone() {
  if (fresh && cards[0].e.id === fresh) {
    setTimeout(() => openCard(0, { sound: audio.ready() }), 250);
    setTimeout(() => cards[0].el.classList.add('was-new'), 3600);
  }
}

await Promise.all([document.fonts?.ready, fontsReady()].filter(Boolean));
measure(); fitNames(); render();
bg = await mountBg($('#bg'), { gradient: MIX, objects: 'mix', density: L.wide ? .2 : .15, reduced, sfx, focus: zone });
placeZone();
if (reduced && fresh && cards[0].e.id === fresh) openCard(0, { sound: false });
// the brass bugle, floating by the heading (the boss's recording on tap)
bg.anchor($('#title'), [L.wide ? { kind: 'bugle', x: 1.12, y: .45, s: .28, z: 1.8, delay: .6 } : { kind: 'bugle', x: .98, y: -.15, s: .38, z: 1.8, delay: .6 }]);
if (openI >= 0 && !served) { const e = cards[openI].e; const h = bg.anchor(serve, serveSpecs(e)); served = h; h.then((x) => { if (served === h) served = x; else x.release(); }); }

let lastW = innerWidth, rzT = 0;
addEventListener('resize', () => {
  clearTimeout(rzT);
  rzT = setTimeout(() => { measure(); if (innerWidth !== lastW) fitNames(); lastW = innerWidth; render(); }, 120);
});
window.wall3 = { bg, cards, audio, open: openCard, close: closeCard, goTo, get pos() { return pos; }, L };   // debug handle
