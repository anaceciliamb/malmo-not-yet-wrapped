// The rail. Everyone's pass hangs side by side on one chrome bar, like a coat check. Swipe / drag / scroll along it:
// the rail has momentum, snaps pass by pass, and the passes swing on their hooks when it starts and stops.
// Tap a pass and it comes off the bar: the neighbours slide away, the room takes on their drink's colours,
// their drink and their dumplings rise into the scene around it (live objects in flow D's bg engine) and their
// song plays. Keep swiping while one is open and each pass you land on opens in turn, song after song.
// The brass bugle floats over the heading. ?new=<id> starts on that pass, open.
import { copy, fill } from './copy.js';
import { bindCopy } from '../../_edit/copyedit.js';
import * as store from './store.js';
import { previewFor, clearSongCache } from './songs.js';
import * as audio from './audio.js';
import mountBg from '../../flow/d/bg.js';
import { sfx } from '../../flow/d/sfx.js';
import { fontsReady, DRINK_STYLES, COATING_IDS } from '../../flow/d/elements.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hoverable = matchMedia('(hover: hover) and (pointer: fine)').matches;
const wide = () => innerWidth >= 900;
const qs = new URLSearchParams(location.search);
const drinkOverride = DRINK_STYLES.includes(qs.get('drink')) ? qs.get('drink') : null;
const fresh = qs.get('new');
const hashS = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const MIX = { id: 'mix', name: 'Mix', colors: ['#c23dff', '#4a2cff', '#3df2ff', '#ffb43d'], bg: '#07060d', aurora: { mode: 1, scale: 1.6, intensity: .95, spread: .38, speed: 1 } };

document.title = copy.meta.title;
if (reduced) document.documentElement.classList.add('reduced');
$('#hint').dataset.copy = hoverable ? 'page.hintHover' : 'page.hintTouch';
$('#reset').title = copy.dev.resetTitle;
$('#reset').addEventListener('click', () => { store.reset(); clearSongCache(); location.href = location.pathname; });

const rail = $('#rail'), track = $('#track'), ticksEl = $('#ticks');
const cards = [];
let bg = null;

// ------------------------------------------------------------------ build
const lineOf = (e) => (Array.isArray(e.line) ? e.line : String(e.line || '').split('\n'));
const coatingsFor = (e) => {
  const cs = (e.dumplings?.coatings || []).filter((x) => COATING_IDS.includes(x)), h = hashS(e.id);
  return [0, 1, 2].map((i) => (cs.length ? cs[(i + (cs.length < 3 ? h : 0)) % cs.length] : COATING_IDS[(h + i * 2) % COATING_IDS.length]));
};
const drinkCols = (e) => (e.drink?.colors?.length ? e.drink.colors : MIX.colors);
const gradFor = (e) => {
  const g = e.gradient?.colors?.length >= 4 ? e.gradient.colors : [...drinkCols(e), ...MIX.colors];
  return { id: `p-${e.id}`, colors: g.slice(0, 4), bg: MIX.bg, aurora: MIX.aurora };
};

function cardHTML(e, i) {
  const [l1 = '', l2 = ''] = lineOf(e), k = e.karaoke || {}, cs = drinkCols(e);
  const label = fill(copy.card.open, { name: e.name, song: k.song || '', artist: k.artist || '' });
  const tag = e.id === fresh ? '<b class="tag" data-copy="card.fresh"></b>' : e.you ? '<b class="tag" data-copy="card.you"></b>' : '<span data-copy="card.date"></span>';
  return `
    <i class="hook" aria-hidden="true"></i>
    <div class="glass">
      <p class="k"><span>${String(i + 1).padStart(2, '0')}</span>${tag}</p>
      <h2 class="name">${esc(e.name)}</h2>
      <p class="ln">${esc(l1)}<br>${esc(l2)}</p>
      ${k.song ? `<div class="song"><p class="t"><span>${esc(k.song)}</span><b class="eq" aria-hidden="true"><i></i><i></i><i></i></b></p>
        <p class="a"><span class="who">${esc(k.artist || '')}</span><span class="msg"></span></p></div>` : ''}
      <i class="chip" style="--g:linear-gradient(90deg,${cs.map(esc).join(',')})" aria-hidden="true"></i>
    </div>
    ${e.dumplings?.art ? `<img class="art" alt="" src="${esc(e.dumplings.art)}" decoding="async">` : ''}`;
}

function build(list) {
  if (fresh) { const i = list.findIndex((e) => e.id === fresh); if (i > 0) list.unshift(...list.splice(i, 1)); }
  $('#count').textContent = fill(copy.page.count, { n: list.length });
  list.forEach((e, i) => {
    const el = document.createElement('article');
    el.className = 'pass'; el.dataset.ui = ''; el.tabIndex = i ? -1 : 0;
    el.setAttribute('role', 'button'); el.setAttribute('aria-pressed', 'false');
    el.setAttribute('aria-label', fill(copy.card.open, { name: e.name, song: e.karaoke?.song || '', artist: e.karaoke?.artist || '' }));
    if (e.id === fresh) el.classList.add('is-new');
    el.innerHTML = cardHTML(e, i);
    el.style.setProperty('--c1', `${drinkCols(e)[0]}88`);
    track.appendChild(el);
    const c = { e, i, el, glass: $('.glass', el), x: 0, th: 0, w: 0, k: 1 + ((hashS(e.id + 'k') % 100) / 100 - .5) * .4, shown: true };
    cards.push(c);
    const t = document.createElement('i'); if (e.you) t.className = 'you'; ticksEl.appendChild(t); c.tick = t;
  });
}

function fitNames() {
  cards.forEach((c) => {
    const n = $('.name', c.el); n.style.removeProperty('--fs');
    const max = c.glass.clientWidth - (wide() ? 40 : 28), w = n.scrollWidth, base = parseFloat(getComputedStyle(n).fontSize);
    if (w > max) n.style.setProperty('--fs', `${Math.max(20, Math.floor(base * max / w))}px`);
  });
}

// ------------------------------------------------------------------ the rail: momentum, snapping, swinging passes
const R = {
  s: 0, v: 0,            // position along the rail in passes, velocity in passes/s
  tgt: 0,                // where it is settling (null while a finger holds it)
  settled: -1,
  drag: null, wheelT: 0,
  vx: 0, ax: 0,          // smoothed px velocity / acceleration of the rail (for the swing)
  open: -1,              // the pass that is off the bar (visual), -1 none
  openK: 0,              // 0..1 how far the neighbours have parted
  listening: false,      // once you open one, landing on the next opens it too
  lastTick: -1, lastTickT: 0,
  W: innerWidth, cw: 164, pitch: 176,
};
const n = () => cards.length;
const measure = () => {
  R.W = rail.clientWidth;
  R.cw = cards[0]?.el.offsetWidth || 164;
  R.pitch = R.cw + (wide() ? 22 : 12);
};
const nearest = () => clamp(Math.round(R.s), 0, n() - 1);

// how the open pass is framed: phones shift it left so the drink has the right-hand side; desktop keeps it centred
const frame = () => {
  if (wide()) return { shift: 0, L: R.cw * 1.5, Rr: R.cw * 1.95 };
  const shift = -(R.W / 2 - R.cw / 2 - 18);
  return { shift, L: R.W, Rr: R.W * .9 };
};

let raf = 0, last = 0, wakeUntil = 0;
const wake = (ms = 0) => { wakeUntil = Math.max(wakeUntil, performance.now() + ms); if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };

function loop(now) {
  raf = 0;
  const dt = Math.min(.05, (now - last) / 1000) || 1 / 60; last = now;
  const N = n(), max = N - 1;
  if (!R.drag && R.tgt != null) {
    // critically damped spring toward the target pass
    const w = reduced ? 22 : 10.5, a = w * w * (R.tgt - R.s) - 2 * w * R.v;
    R.v += a * dt; R.s += R.v * dt;
    if (Number.isInteger(R.tgt) && Math.abs(R.tgt - R.s) < .0008 && Math.abs(R.v) < .02) { R.s = R.tgt; R.v = 0; settle(R.tgt); }
  }
  // px velocity + acceleration of the rail, smoothed (fingers are noisy)
  const vx = -R.v * R.pitch, pvx = R.vx;
  R.vx += (vx - R.vx) * (1 - Math.exp(-dt * 18));
  const ax = (R.vx - pvx) / dt;
  R.ax += (ax - R.ax) * (1 - Math.exp(-dt * 14));
  // the open pass: the neighbours part, smoothly
  const openT = R.open >= 0 && !R.drag ? 1 : 0;
  R.openK += (openT - R.openK) * (1 - Math.exp(-dt * (openT ? 7 : 10)));
  if (Math.abs(openT - R.openK) < .001) R.openK = openT;
  const fr = frame(), ok = R.open >= 0 ? R.open : R.lastOpen ?? -1;
  let moving = Math.abs(R.v) > .001 || !!R.drag || (R.openK > 0 && R.openK < 1);
  for (const c of cards) {
    let x = R.W / 2 + (c.i - R.s) * R.pitch - R.cw / 2;
    if (ok >= 0 && R.openK > 0) x += R.openK * (fr.shift + (c.i < ok ? -fr.L : c.i > ok ? fr.Rr : 0));
    const vis = x > -R.cw * 1.6 && x < R.W + R.cw * .6;
    if (vis !== c.shown) { c.shown = vis; c.el.style.visibility = vis ? '' : 'hidden'; }
    // pendulum on its hook: driven by the rail's acceleration, each with its own length
    if (!reduced) {
      const K = 52 * c.k, C = 4.4, G = .00062;
      const acc = -K * c.th - C * c.w + R.ax * G * (c.i === R.open && R.openK > .5 ? .25 : 1);
      c.w += acc * dt; c.th += c.w * dt; c.th = clamp(c.th, -.21, .21);
      if (Math.abs(c.th) > .0006 || Math.abs(c.w) > .002) moving = true;
      else { c.th = 0; c.w = 0; }
    }
    if (vis) c.el.style.transform = `translate3d(${x.toFixed(2)}px,0,0) rotate(${(c.th * 57.2958).toFixed(3)}deg)`;
  }
  // the bar's highlight drifts with the rail
  rail.style.setProperty('--shine', `${(50 + ((R.s * 13) % 100 + 100) % 100 - 50).toFixed(1)}%`);
  // a soft hanger click each time a pass crosses the middle
  const mid = clamp(Math.round(R.s), 0, max);
  if (mid !== R.lastTick) {
    R.lastTick = mid; paintTicks(mid);
    if (Math.abs(R.v) > .4 && now - R.lastTickT > 45 && audio.ready()) { sfx.tick(); R.lastTickT = now; }
  }
  if (moving || R.tgt != null && R.settled !== R.tgt || now < wakeUntil) raf = requestAnimationFrame(loop);
}

function go(i, { open = null } = {}) {
  i = clamp(i, 0, n() - 1);
  if (open === true) R.listening = true;
  R.tgt = i; R.settled = -1;
  if (i !== R.open) collapse();
  wake(100);
}

function settle(i) {
  if (R.settled === i) return;
  R.settled = i;
  cards.forEach((c) => { c.el.tabIndex = c.i === i ? 0 : -1; });
  showNow(i);
  if (R.listening) openAt(i, { sound: true });
}

// ------------------------------------------------------------------ scrubber
function paintTicks(i) {
  cards.forEach((c) => { const d = Math.abs(c.i - i); c.tick.className = (c.e.you ? 'you ' : '') + (d === 0 ? 'on' : d === 1 ? 'near' : ''); });
  showNow(i);
}
function showNow(i) {
  const c = cards[i]; if (!c) return;
  $('#nowN').textContent = `${String(i + 1).padStart(2, '0')}/${String(n()).padStart(2, '0')}`;
  $('#nowName').textContent = c.e.name;
}
{
  let on = false;
  const at = (ev) => {
    const kids = ticksEl.children; if (!kids.length) return 0;
    const a = kids[0].getBoundingClientRect().left, b = kids[kids.length - 1].getBoundingClientRect().right;
    return clamp(Math.floor((ev.clientX - a) / Math.max(1, b - a) * kids.length), 0, kids.length - 1);
  };
  ticksEl.addEventListener('pointerdown', (ev) => { on = true; ticksEl.setPointerCapture(ev.pointerId); go(at(ev)); });
  ticksEl.addEventListener('pointermove', (ev) => { if (on) go(at(ev)); });
  const end = () => { on = false; };
  ticksEl.addEventListener('pointerup', end); ticksEl.addEventListener('pointercancel', end);
}

// ------------------------------------------------------------------ drag / fling / wheel / keys
const samples = [];
rail.addEventListener('pointerdown', (ev) => {
  if (ev.button > 0 || R.drag) return;
  const c = ev.target.closest('.pass');
  R.drag = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, s0: R.s, moved: false, card: c, catch: Math.abs(R.v) > .6 };
  samples.length = 0; samples.push([performance.now(), R.s]);
  R.v = 0; R.tgt = null;
  wake();
});
addEventListener('pointermove', (ev) => {
  const d = R.drag; if (!d || ev.pointerId !== d.id) return;
  const dx = ev.clientX - d.x0;
  if (!d.moved && Math.abs(dx) > 7) {
    d.moved = true; rail.classList.add('dragging');
    try { rail.setPointerCapture(ev.pointerId); } catch (e) { /* ignore */ }
    collapse(); hideHint();
  }
  if (!d.moved) return;
  const raw = d.s0 - dx / R.pitch, max = n() - 1;
  // rubber band past the ends
  R.s = raw < 0 ? raw * .3 : raw > max ? max + (raw - max) * .3 : raw;
  const t = performance.now(); samples.push([t, R.s]); while (samples.length > 2 && t - samples[0][0] > 90) samples.shift();
  wake();
}, { passive: true });
const release = (ev) => {
  const d = R.drag; if (!d || ev.pointerId !== d.id) return;
  R.drag = null; rail.classList.remove('dragging');
  if (!d.moved) {
    R.tgt = nearest(); R.v = 0;
    if (ev.type === 'pointerup' && d.card && !d.catch) tap(cards.find((c) => c.el === d.card));
    wake(); return;
  }
  const t = performance.now(), [t0, s0] = samples[0] || [t, R.s];
  const v = t - t0 > 8 ? (R.s - s0) / ((t - t0) / 1000) : 0;
  R.v = clamp(v, -18, 18);
  const start = Math.round(d.s0);
  let tgt = Math.round(R.s + R.v * .32);
  if (tgt === start && Math.abs(R.v) > 1.4) tgt = start + Math.sign(R.v);   // a flick always moves at least one
  R.tgt = clamp(tgt, 0, n() - 1); R.settled = -1;
  wake();
};
addEventListener('pointerup', release);
addEventListener('pointercancel', release);

addEventListener('wheel', (ev) => {
  if (ev.target.closest?.('.dev')) return;
  ev.preventDefault();
  const dx = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
  if (!dx) return;
  hideHint();
  const px = dx * (ev.deltaMode === 1 ? 40 : ev.deltaMode === 2 ? R.W : 1);
  const base = R.tgt ?? R.s;
  let t;
  if (Math.abs(px) >= 80 && Number.isInteger(dx)) t = Math.round(base) + Math.sign(px);   // a mouse wheel notch: one pass
  else t = base + px / R.pitch;                                                          // trackpad: continuous
  t = clamp(t, -.25, n() - .75);
  if (Math.round(t) !== R.open) collapse();
  R.tgt = t; R.settled = -1;
  clearTimeout(R.wheelT);
  R.wheelT = setTimeout(() => { R.tgt = clamp(Math.round(R.tgt ?? R.s), 0, n() - 1); wake(); }, 140);
  wake();
}, { passive: false });

addEventListener('keydown', (ev) => {
  if (ev.target.closest?.('[contenteditable]')) return;
  const i = R.tgt != null ? Math.round(R.tgt) : nearest();
  if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
    ev.preventDefault(); hideHint();
    const j = clamp(i + (ev.key === 'ArrowRight' ? 1 : -1), 0, n() - 1);
    go(j); cards[j].el.focus({ preventScroll: true });
  } else if (ev.key === 'Home' || ev.key === 'End') {
    ev.preventDefault(); go(ev.key === 'Home' ? 0 : n() - 1);
  } else if (ev.key === 'Escape') {
    if (R.open >= 0) close();
  } else if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList?.contains('pass')) {
    ev.preventDefault(); audio.unlock();
    tap(cards.find((c) => c.el === ev.target));
  }
});
// browsers scroll focused elements into view; the rail does its own moving
rail.addEventListener('scroll', () => { rail.scrollLeft = 0; rail.scrollTop = 0; });

// ------------------------------------------------------------------ open / close
function tap(c) {
  if (!c) return;
  audio.unlock(); sfx.unlock(); hideHint();
  const here = R.settled === c.i && R.tgt === c.i;
  if (!here) { R.listening = true; go(c.i); return; }
  if (R.open === c.i) {
    // open but silent so far (arrived via ?new before any sound): this tap is the sound
    if (!c.played && c.url) { start(c); return; }
    close(); return;
  }
  openAt(c.i, { sound: true });
}

function openAt(i, { sound = true } = {}) {
  const c = cards[i]; if (!c) return;
  R.listening = true;
  if (R.open !== i) collapse();
  R.open = i; R.lastOpen = i;
  c.el.classList.add('is-open'); c.el.setAttribute('aria-pressed', 'true');
  bg?.setGradient(gradFor(c.e), reduced ? 0 : 1100);
  spawn(c);
  if (sound) start(c);
  wake(1400);
}
// the pass goes back on the bar (visuals only; the song keeps going until another starts or it is closed)
function collapse() {
  if (R.open < 0) return;
  const c = cards[R.open];
  c.el.classList.remove('is-open'); c.el.setAttribute('aria-pressed', 'false');
  unspawn(c);
  R.open = -1; wake(900);
}
function close() {
  const c = cards[R.open];
  collapse();
  R.listening = false;
  if (c) audio.stop(c.e.id);
  bg?.setGradient(MIX, reduced ? 0 : 1100);
}

// drink + dumplings: live objects in the bg scene, anchored to the pass, rising in around it
const SPECS = {
  phone: [
    { kind: 'drink', x: 1.62, y: .36, s: 1.22, z: 2.4, lag: 9 },
    { kind: 'dumpling', i: 0, x: .22, y: 1.19, s: .56, z: 1.4, lag: 7 },
    { kind: 'dumpling', i: 1, x: .74, y: 1.25, s: .48, z: 2.0, lag: 8 },
    { kind: 'dumpling', i: 2, x: 1.56, y: 1.08, s: .5, z: 1.0, lag: 6 },
  ],
  wide: [
    { kind: 'drink', x: 1.78, y: .4, s: 1.55, z: 2.4, lag: 9 },
    { kind: 'dumpling', i: 0, x: -.5, y: .8, s: .62, z: 1.4, lag: 7 },
    { kind: 'dumpling', i: 1, x: .22, y: 1.2, s: .5, z: 2.0, lag: 8 },
    { kind: 'dumpling', i: 2, x: -.62, y: .22, s: .42, z: .8, lag: 6 },
  ],
};
async function spawn(c) {
  if (!bg || c.items || c.spawning) return;
  const e = c.e, co = coatingsFor(e), style = drinkOverride || (DRINK_STYLES.includes(e.drinkStyle) ? e.drinkStyle : 'martini');
  const art = !!e.dumplings?.art;
  const specs = SPECS[wide() ? 'wide' : 'phone']
    .filter((p) => (p.kind === 'drink' ? !!e.drink : !art))
    .map((p, k) => ({ ...p, payload: e.drink, drinkStyle: style, coating: co[p.i ?? 0], delay: reduced ? 0 : .08 + k * .11 }));
  if (!specs.length) return;
  c.spawning = true;
  const h = await bg.anchor(c.glass, specs);
  c.spawning = false;
  if (R.open !== c.i) { leave(h); return; }
  c.items = h;
}
function unspawn(c) { if (c.items) { leave(c.items); c.items = null; } }
function leave(h) {
  h.objects?.forEach((o) => { o.leaving = true; });
  setTimeout(() => h.dispose(), 1250);
}

// ------------------------------------------------------------------ audio
let playingCard = null;
const flash = (c, key, ms = 1800) => {
  const m = $('.msg', c.el); if (!m) return;
  m.dataset.copy = key; bindCopy(m.parentElement);
  c.el.classList.add('show-msg');
  clearTimeout(c.msgT); c.msgT = setTimeout(() => c.el.classList.remove('show-msg'), ms);
};
function start(c) {
  if (!audio.ready()) { audio.unlock(); }
  if (!c.url) { c.want = true; flash(c, c.urlPending ? 'audio.loading' : 'audio.none'); return; }
  if (!audio.ready()) { flash(c, 'audio.enable', 4000); return; }
  c.played = true; c.want = false;
  audio.play(c.e.id, c.url, audio.LONG);
}
audio.onChange((s) => {
  const now = s.id ? cards.find((c) => c.e.id === s.id) : null;
  if (playingCard && playingCard !== now) { playingCard.el.classList.remove('is-playing', 'is-loading'); playingCard.el.style.setProperty('--p', 0); }
  playingCard = now;
  if (now) { now.el.classList.add('is-playing'); now.el.classList.toggle('is-loading', !!s.loading); now.el.classList.remove('show-msg'); progress(); }
});
let praf = 0;
function progress() {
  cancelAnimationFrame(praf);
  const s = audio.state();
  if (!s.id || !playingCard) return;
  playingCard.el.style.setProperty('--p', (s.loading ? 0 : clamp(s.t / s.dur, 0, 1)).toFixed(4));
  praf = requestAnimationFrame(progress);
}
const unlockOnce = () => { audio.unlock(); sfx.unlock(); };
['touchend', 'click', 'keydown'].forEach((t) => addEventListener(t, unlockOnce, { capture: true, passive: true }));

let hintGone = false;
function hideHint() { if (hintGone) return; hintGone = true; setTimeout(() => $('.hint').classList.add('gone'), 2500); }

// ------------------------------------------------------------------ boot
const list = await store.list();
build(list);
bindCopy(document);
measure();
fitNames();
cards.forEach((c) => {
  c.urlPending = true;
  previewFor(c.e.karaoke).then((u) => {
    c.url = u; c.urlPending = false;
    if (u && Math.abs(c.i - R.s) < 3) audio.prefetch(u);
    if (c.want && R.open === c.i && audio.ready()) start(c);
  });
});
// prefetch the songs either side of wherever the rail rests
const prefetchNear = () => cards.forEach((c) => { if (c.url && Math.abs(c.i - R.s) < 2.5) audio.prefetch(c.url); });
setInterval(prefetchNear, 1200);

// entrance: the rail slides in from the right and the passes swing as it stops
R.s = reduced ? 0 : Math.min(3.2, n() - 1 + 2.2); R.tgt = 0;
if (!reduced) R.v = -2;
wake(400);

await Promise.all([document.fonts?.ready, fontsReady()].filter(Boolean));
measure(); fitNames(); wake();

bg = await mountBg($('#bg'), { gradient: MIX, objects: 'none', reduced, sfx, focus: $('#zone') });
// no free-floating set (the rail needs the room): a few party objects placed on purpose instead, all tappable
// the brass bugle, floating over the heading
const h1 = $('#h1');
bg.anchor(h1, [wide() ? { kind: 'bugle', x: 1.14, y: .5, s: .3, z: 1.8, delay: .5 } : { kind: 'bugle', x: 1.17, y: .5, s: .3, z: 1.8, delay: .5 }]);
if (!wide()) bg.anchor($('#top'), [{ kind: 'disco', o: { top: 1 }, x: .82, y: 1.55, s: .24, z: .6, delay: .9 }]);
else {
  bg.anchor($('#top'), [{ kind: 'disco', o: { top: 1 }, x: .76, y: .8, s: .14, z: .4, delay: .9 }, { kind: 'lantern', o: { top: 1 }, x: .93, y: .5, s: .09, z: -.6, delay: 1.1 }]);
  bg.anchor($('#scrub'), [{ kind: 'bottle', x: .92, y: -2.1, s: .15, z: 1.2, delay: 1.3 }]);
}

// warm the drink + dumpling shaders once, off screen, so the first open does not stutter
{
  const ghost = document.createElement('div');
  Object.assign(ghost.style, { position: 'fixed', left: '-2000px', top: '0', width: '160px', height: '200px', pointerEvents: 'none' });
  document.body.appendChild(ghost);
  const e = cards.find((c) => c.e.drink)?.e;
  if (e) {
    const co = COATING_IDS;
    bg.anchor(ghost, [{ kind: 'drink', payload: e.drink, drinkStyle: 'martini', x: .5, y: .5, s: 1 }, ...co.map((k) => ({ kind: 'dumpling', coating: k, x: .5, y: .5, s: .4 }))])
      .then((h) => { h.dispose(); ghost.remove(); });
  }
}

if (fresh && cards[0]?.e.id === fresh) {   // arriving from the pass: theirs is first and open (sound on the first tap)
  setTimeout(() => openAt(0, { sound: audio.ready() }), reduced ? 0 : 900);
}

window.rail = { R, cards, bg, audio, go, openAt, close };   // debug handle

let lastW = innerWidth, rzT = 0;
addEventListener('resize', () => {
  if (innerWidth === lastW) { measure(); wake(); return; }
  lastW = innerWidth; clearTimeout(rzT);
  rzT = setTimeout(() => { measure(); fitNames(); wake(300); }, 120);
});
