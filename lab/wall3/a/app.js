// THE WALL. Everyone's pass hangs side by side on one chrome bar, like a coat check (and the office clothesline:
// posters can hang between the passes). Swipe / drag / scroll along it: the rail has momentum, snaps item by item,
// and everything on it swings on its hook when the rail starts and stops.
// Tap a pass and it lifts gently off the hook: the neighbours slide away, the room drifts toward their drink's colours,
// their drink (big, in front of the pass) and dumplings come forward out of the scene in place, their song plays.
// Only a tap opens a pass. Swiping closes the open one and just moves along the rail.
// The ticket has no button: three small bars while the song plays; tap the ticket to stop or start it.
// The bugle floats by the heading; the landing's full live object set fills the room (all tappable).
// ?new=<id> starts on that pass, open. ?edit: copy editing + posters (add / remove, IndexedDB on this device).
import { copy, fill } from './copy.js';
import { bindCopy, editing } from '../../_edit/copyedit.js';
import * as store from './store.js';
import { previewFor, clearSongCache } from './songs.js';
import * as audio from './audio.js';
import * as posters from './posters.js';
import mountBg from './bg.js';
import { sfx } from '../../flow/d/sfx.js';
import { fontsReady, DRINK_STYLES, COATING_IDS, COATINGS } from '../../flow/d/elements.js';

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
// the places: Google Maps links from copy (empty url = plain name, no pin)
document.querySelectorAll('.pl[data-place]').forEach((a) => {
  const url = String(copy.places?.[a.dataset.place]?.url || '').trim();
  if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; } else { a.removeAttribute('href'); a.removeAttribute('data-ui'); }
});
if (editing) document.documentElement.classList.add('editing');   // the dev Reset shows only in ?edit
$('#reset').title = copy.dev.resetTitle;
$('#reset').addEventListener('click', () => { store.reset(); clearSongCache(); location.href = location.pathname; });

const rail = $('#rail'), track = $('#track'), ticksEl = $('#ticks');
const cards = [];   // passes, in pass order
let items = [];     // everything on the rail, in rail order: passes + posters
let posterItems = [];
let bg = null;

// ------------------------------------------------------------------ passes
const lineOf = (e) => (Array.isArray(e.line) ? e.line : String(e.line || '').split('\n'));
const drinkCols = (e) => (e.drink?.colors?.length ? e.drink.colors : MIX.colors);
const gradFor = (e) => {
  const g = e.gradient?.colors?.length >= 4 ? e.gradient.colors : [...drinkCols(e), ...MIX.colors];
  return { id: `p-${e.id}`, colors: g.slice(0, 4), bg: MIX.bg, aurora: MIX.aurora };
};
// three dumplings: the player's own (shape + coating) when the game sent them, else the coatings / a seeded pick
const dumplingsFor = (e) => {
  const own = (e.dumplings?.dumplings || []).filter((d) => d && COATINGS[d.coating]);
  const cs = (e.dumplings?.coatings || []).filter((x) => COATING_IDS.includes(x)), h = hashS(e.id);
  return [0, 1, 2].map((i) => {
    if (own.length) { const d = own[i % own.length]; return { coating: d.coating, shape: d.shape || null }; }
    return { coating: cs.length ? cs[(i + (cs.length < 3 ? h : 0)) % cs.length] : COATING_IDS[(h + i * 2) % COATING_IDS.length], shape: null };
  });
};

function cardHTML(e, i) {
  const [l1 = ''] = lineOf(e), k = e.karaoke || {}, cs = drinkCols(e);
  const tag = e.id === fresh ? '<b class="tag" data-copy="card.fresh"></b>' : e.you ? '<b class="tag" data-copy="card.you"></b>' : '<span data-copy="card.kicker"></span>';
  return `
    <i class="hook" aria-hidden="true"></i>
    <div class="glass">
      <p class="k"><span>${String(i + 1).padStart(2, '0')}</span>${tag}</p>
      <h2 class="name">${esc(e.name)}</h2>
      <p class="ln">${esc(l1)}</p>
      ${k.song ? `<div class="tk">
        <p class="tk-a"><span class="a">${esc(k.song)}${k.artist ? ` · ${esc(k.artist)}` : ''}</span><span class="msg"></span></p>
        <span class="eq" aria-hidden="true"><i></i><i></i><i></i></span>
      </div>` : ''}
      <i class="chip" style="--g:linear-gradient(90deg,${cs.map(esc).join(',')})" aria-hidden="true"></i>
    </div>`;
}

function buildPasses(list) {
  if (fresh) { const i = list.findIndex((e) => e.id === fresh); if (i > 0) list.unshift(...list.splice(i, 1)); }
  $('#count').textContent = fill(copy.page.count, { n: list.length });
  list.forEach((e, i) => {
    const el = document.createElement('article');
    el.className = 'pass'; el.dataset.ui = ''; el.tabIndex = -1;
    el.setAttribute('role', 'button'); el.setAttribute('aria-pressed', 'false');
    el.setAttribute('aria-label', fill(copy.card.open, { name: e.name, song: e.karaoke?.song || '', artist: e.karaoke?.artist || '' }));
    if (e.id === fresh) el.classList.add('is-new');
    el.innerHTML = cardHTML(e, i);
    el.style.setProperty('--c1', `${drinkCols(e)[0]}88`);
    track.appendChild(el);
    cards.push({ type: 'pass', e, n: i, el, glass: $('.glass', el), th: 0, w: 0, k: 1 + ((hashS(e.id + 'k') % 100) / 100 - .5) * .4, shown: true });
  });
}

function fitNames() {
  cards.forEach((c) => {
    const n = $('.name', c.el); n.style.removeProperty('--fs');
    const max = c.glass.clientWidth - (wide() ? 40 : 28), w = n.scrollWidth, base = parseFloat(getComputedStyle(n).fontSize);
    if (w > max) n.style.setProperty('--fs', `${Math.max(20, Math.floor(base * max / w))}px`);
  });
}

// ------------------------------------------------------------------ posters (hung between the passes)
function posterEl(p) {
  const el = document.createElement('figure');
  el.className = 'poster'; el.dataset.ui = ''; el.tabIndex = -1;
  el.setAttribute('role', 'button'); el.setAttribute('aria-label', copy.poster.view);
  el.innerHTML = `<i class="hook" aria-hidden="true"></i><i class="peg" aria-hidden="true"></i><img alt="" draggable="false" decoding="async" src="${esc(p.src)}">
    ${editing && p.local ? `<button type="button" class="rm" aria-label="${esc(copy.poster.remove)}">×</button>` : ''}`;
  return el;
}
function setPosters(list) {
  const keep = new Map(posterItems.map((p) => [p.p.id, p]));
  posterItems = list.map((p) => {
    const old = keep.get(p.id); if (old) { keep.delete(p.id); return old; }
    const el = posterEl(p); track.appendChild(el);
    return { type: 'poster', p, el, th: 0, w: 0, k: 1.15 + ((hashS(p.id) % 100) / 100 - .5) * .3, shown: true };
  });
  keep.forEach((x) => x.el.remove());
  compose();
}
// rail order: posters spread evenly between the passes, in the order added
function compose() {
  const cur = items[clamp(Math.round(R.s), 0, Math.max(0, items.length - 1))];
  const N = cards.length, P = posterItems.length, after = new Map();
  posterItems.forEach((p, k) => { const a = clamp(Math.round((k + 1) * N / (P + 1)), 1, Math.max(1, N - (N > 1 ? 1 : 0))); (after.get(a) || after.set(a, []).get(a)).push(p); });
  items = [];
  cards.forEach((c, i) => { items.push(c); (after.get(i + 1) || []).forEach((p) => items.push(p)); });
  if (!N) items.push(...posterItems);
  items.forEach((it, i) => { it.i = i; });
  ticksEl.innerHTML = '';
  items.forEach((it) => { const t = document.createElement('i'); if (it.type === 'poster') t.className = 'poster'; it.tick = t; ticksEl.appendChild(t); });
  measure();
  if (cur) { const j = items.indexOf(cur); if (j >= 0 && j !== Math.round(R.s)) { const d = j - Math.round(R.s); R.s += d; if (R.tgt != null) R.tgt += d; R.settled = Number.isInteger(R.tgt) ? R.tgt : -1; if (R.open >= 0) R.open += d; } }
  R.lastTick = -1; wake(300);
}

// ------------------------------------------------------------------ the rail: momentum, snapping, swinging
const R = {
  s: 0, v: 0,            // position along the rail in items, velocity in items/s
  tgt: 0,                // where it is settling (null while a finger holds it)
  settled: -1,
  drag: null, wheelT: 0,
  vx: 0, ax: 0, C: 0,    // smoothed px velocity / acceleration of the rail (for the swing), rail px position
  open: -1,              // the item index of the pass that is off its hook, -1 none
  openK: 0,              // 0..1 how far the neighbours have parted
  pendingOpen: -1,       // a tapped pass that is still sliding to the middle: it opens when it gets there (and only then)
  lastTick: -1, lastTickT: 0,
  W: innerWidth, cw: 164, ch: 280, gap: 12, centers: [],
};
const n = () => items.length;
// item centres in px along the rail (posters are as wide as their aspect asks, at the poster height)
const measure = () => {
  R.W = rail.clientWidth;
  R.cw = cards[0]?.el.offsetWidth || 164; R.ch = cards[0]?.el.offsetHeight || 280;
  R.gap = wide() ? 22 : 12;
  const ph = R.ch * .74;
  let x = 0; R.centers = [];
  items.forEach((it, i) => {
    let w = R.cw;
    if (it.type === 'poster') { w = clamp(ph * (it.p.w / it.p.h || 1), ph * .55, ph * 1.5); it.el.style.width = `${w.toFixed(1)}px`; it.el.style.height = `${(w / (it.p.w / it.p.h || 1)).toFixed(1)}px`; }
    it.wpx = w;
    if (i) x += (items[i - 1].wpx + w) / 2 + R.gap + (it.type === 'poster' || items[i - 1].type === 'poster' ? R.gap : 0);
    R.centers.push(x);
  });
};
const pitchAt = (i) => { const c = R.centers; if (c.length < 2) return R.cw + R.gap; i = clamp(i, 0, c.length - 2); return c[i + 1] - c[i]; };
const Cof = (s) => {
  const c = R.centers, N = c.length; if (!N) return 0;
  if (s <= 0) return c[0] + s * pitchAt(0);
  if (s >= N - 1) return c[N - 1] + (s - N + 1) * pitchAt(N - 2);
  const i = Math.floor(s); return c[i] + (c[i + 1] - c[i]) * (s - i);
};
const sOf = (x) => {
  const c = R.centers, N = c.length; if (!N) return 0;
  if (x <= c[0]) return (x - c[0]) / pitchAt(0);
  if (x >= c[N - 1]) return N - 1 + (x - c[N - 1]) / pitchAt(N - 2);
  let i = 0; while (i < N - 2 && c[i + 1] < x) i++;
  return i + (x - c[i]) / (c[i + 1] - c[i]);
};
const nearest = () => clamp(Math.round(R.s), 0, n() - 1);

// how the open pass is framed: centred, the neighbours part to give the drink room (desktop: more on the right)
const frame = () => {
  if (wide()) return { shift: -R.cw * .28, L: R.cw * 1.25, Rr: R.cw * 2.1 };
  return { shift: 0, L: R.W * .9, Rr: R.W * .9 };
};

let raf = 0, last = 0, wakeUntil = 0;
const wake = (ms = 0) => { wakeUntil = Math.max(wakeUntil, performance.now() + ms); if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };

function loop(now) {
  raf = 0;
  const dt = Math.min(.05, (now - last) / 1000) || 1 / 60; last = now;
  const N = n(), max = N - 1;
  if (!R.drag && R.tgt != null) {
    // critically damped spring toward the target item
    const w = reduced ? 22 : 10.5, a = w * w * (R.tgt - R.s) - 2 * w * R.v;
    R.v += a * dt; R.s += R.v * dt;
    if (Number.isInteger(R.tgt) && Math.abs(R.tgt - R.s) < .0008 && Math.abs(R.v) < .02) { R.s = R.tgt; R.v = 0; settle(R.tgt); }
  }
  // px velocity + acceleration of the rail, smoothed (fingers are noisy)
  const C = Cof(R.s), vx = -(C - R.C) / dt, pvx = R.vx; R.C = C;
  R.vx += (vx - R.vx) * (1 - Math.exp(-dt * 18));
  const ax = (R.vx - pvx) / dt;
  R.ax += (ax - R.ax) * (1 - Math.exp(-dt * 14));
  // the open pass: the neighbours part, smoothly
  const openT = R.open >= 0 && !R.drag ? 1 : 0;
  R.openK += (openT - R.openK) * (1 - Math.exp(-dt * (openT ? 7 : 10)));
  if (Math.abs(openT - R.openK) < .001) R.openK = openT;
  const fr = frame(), ok = R.open >= 0 ? R.open : R.lastOpen ?? -1;
  let moving = Math.abs(R.v) > .001 || !!R.drag || (R.openK > 0 && R.openK < 1);
  for (const it of items) {
    let x = R.W / 2 + R.centers[it.i] - C - it.wpx / 2;
    if (ok >= 0 && R.openK > 0) x += R.openK * (fr.shift + (it.i < ok ? -fr.L : it.i > ok ? fr.Rr : 0));
    const vis = x > -it.wpx * 1.6 && x < R.W + it.wpx * .6;
    if (vis !== it.shown) { it.shown = vis; it.el.style.visibility = vis ? '' : 'hidden'; }
    // pendulum on its hook (posters: on their pegs, stiffer): driven by the rail's acceleration
    if (!reduced) {
      const poster = it.type === 'poster', K = (poster ? 70 : 52) * it.k, Cd = poster ? 5.2 : 4.4, G = poster ? .00034 : .0005;
      const acc = -K * it.th - Cd * it.w + R.ax * G * (it.i === R.open && R.openK > .5 ? .25 : 1);
      it.w += acc * dt; it.th += it.w * dt; it.th = clamp(it.th, -.15, .15);
      if (Math.abs(it.th) > .0006 || Math.abs(it.w) > .002) moving = true;
      else { it.th = 0; it.w = 0; }
    }
    if (vis) it.el.style.transform = `translate3d(${x.toFixed(2)}px,0,0) rotate(${(it.th * 57.2958).toFixed(3)}deg)`;
  }
  rail.style.setProperty('--shine', `${(((C * .05) % 100 + 100) % 100).toFixed(1)}%`);
  // a soft hanger click each time something crosses the middle
  const mid = clamp(Math.round(R.s), 0, max);
  if (mid !== R.lastTick) {
    R.lastTick = mid; paintTicks(mid);
    if (Math.abs(R.v) > .4 && now - R.lastTickT > 45 && audio.ready()) { sfx.tick(); R.lastTickT = now; }
  }
  if (moving || R.tgt != null && R.settled !== R.tgt || now < wakeUntil) raf = requestAnimationFrame(loop);
}

function go(i) {
  i = clamp(i, 0, n() - 1);
  R.pendingOpen = -1;
  R.tgt = i; R.settled = -1;
  if (i !== R.open) close();
  wake(100);
}
// the rail came to rest on item i. It never opens anything by itself: only the pass you tapped, if it was sliding in.
function settle(i) {
  if (R.settled === i) return;
  R.settled = i;
  items.forEach((it) => { it.el.tabIndex = it.i === i ? 0 : -1; });
  showNow(i);
  const want = R.pendingOpen; R.pendingOpen = -1;
  if (want === i && items[i]?.type === 'pass') openAt(i, { sound: true });
}

// ------------------------------------------------------------------ scrubber
function paintTicks(i) {
  items.forEach((it) => { const d = Math.abs(it.i - i); it.tick.className = [it.type === 'poster' ? 'poster' : '', it.e?.you ? 'you' : '', d === 0 ? 'on' : d === 1 ? 'near' : ''].join(' ').trim(); });
  showNow(i);
}
function showNow(i) {
  const it = items[i]; if (!it) return;
  $('#nowName').textContent = it.type === 'pass' ? it.e.name : copy.poster.label;   // screen readers only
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
  const el = ev.target.closest('.pass, .poster');
  R.drag = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, C0: Cof(R.s), s0: R.s, moved: false, el, target: ev.target, catch: Math.abs(R.v) > .6 };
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
    R.pendingOpen = -1; close();
  }
  if (!d.moved) return;
  const raw = sOf(d.C0 - dx), max = n() - 1;
  R.s = raw < 0 ? raw * .3 : raw > max ? max + (raw - max) * .3 : raw;   // rubber band past the ends
  const t = performance.now(); samples.push([t, R.s]); while (samples.length > 2 && t - samples[0][0] > 90) samples.shift();
  wake();
}, { passive: true });
const release = (ev) => {
  const d = R.drag; if (!d || ev.pointerId !== d.id) return;
  R.drag = null; rail.classList.remove('dragging');
  if (!d.moved) {
    R.tgt = nearest(); R.v = 0;
    if (ev.type === 'pointerup' && d.el && !d.catch) {
      const it = items.find((x) => x.el === d.el);
      if (bg?.frontAt(ev.clientX, ev.clientY)) { /* the hero drink in front of the pass took this tap */ }
      else if (d.target.closest('.rm')) removePoster(it);
      else if (d.target.closest('.tk') && it?.i === R.open) togglePlay(it);
      else tap(it);
    }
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
  if (ev.target.closest?.('.dev, .lightbox, #ce-panel')) return;
  ev.preventDefault();
  const dx = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
  if (!dx) return;
  R.pendingOpen = -1;
  const px = dx * (ev.deltaMode === 1 ? 40 : ev.deltaMode === 2 ? R.W : 1);
  const base = R.tgt ?? R.s;
  let t;
  if (Math.abs(px) >= 80 && Number.isInteger(dx)) t = Math.round(base) + Math.sign(px);   // a mouse wheel notch: one item
  else t = sOf(Cof(base) + px);                                                          // trackpad: continuous
  t = clamp(t, -.25, n() - .75);
  if (Math.round(t) !== R.open) close();
  R.tgt = t; R.settled = -1;
  clearTimeout(R.wheelT);
  R.wheelT = setTimeout(() => { R.tgt = clamp(Math.round(R.tgt ?? R.s), 0, n() - 1); wake(); }, 140);
  wake();
}, { passive: false });

addEventListener('keydown', (ev) => {
  if (ev.target.closest?.('[contenteditable], input')) return;
  if (lightbox) { if (ev.key === 'Escape' || ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); closeLightbox(); } return; }
  const i = R.tgt != null ? Math.round(R.tgt) : nearest();
  if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
    ev.preventDefault();
    const j = clamp(i + (ev.key === 'ArrowRight' ? 1 : -1), 0, n() - 1);
    go(j); items[j].el.focus({ preventScroll: true });
  } else if (ev.key === 'Home' || ev.key === 'End') {
    ev.preventDefault(); go(ev.key === 'Home' ? 0 : n() - 1);
  } else if (ev.key === 'Escape') {
    if (R.open >= 0) close();
  } else if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.matches?.('.pass, .poster')) {
    ev.preventDefault(); audio.unlock();
    tap(items.find((x) => x.el === ev.target));
  }
});
rail.addEventListener('scroll', () => { rail.scrollLeft = 0; rail.scrollTop = 0; });   // focus must not scroll the rail

// ------------------------------------------------------------------ open / close
function tap(it) {
  if (!it) return;
  audio.unlock(); sfx.unlock();
  const here = R.settled === it.i && R.tgt === it.i;
  if (it.type === 'poster') { if (!here) go(it.i); else openLightbox(it); return; }
  if (!here) { go(it.i); R.pendingOpen = it.i; return; }   // slide it to the middle; it opens when it arrives
  if (R.open === it.i) {
    if (!it.played && it.url) { start(it); return; }   // open but silent so far (arrived via ?new): this tap is the sound
    close(); return;
  }
  openAt(it.i, { sound: true });
}
function togglePlay(c) {
  audio.unlock();
  if (playingCard === c) audio.stop(c.e.id); else start(c);
  if (audio.ready()) sfx.tick?.();
}

function openAt(i, { sound = true } = {}) {
  const c = items[i]; if (!c || c.type !== 'pass') return;
  if (R.open !== i) collapse();
  if (R.open === i && c.items) { if (sound && playingCard !== c) start(c); return; }
  R.open = i; R.lastOpen = i;
  // off the hook (a soft lift, CSS); the room drifts toward their drink's colours
  c.el.classList.add('is-open'); c.el.setAttribute('aria-pressed', 'true');
  bg?.setGradient(gradFor(c.e), reduced ? 0 : 2400);
  spawn(c);
  if (sound) start(c);
  wake(1400);
}
// the pass goes back on its hook (visuals only; the song keeps going until another starts or it is closed)
function collapse() {
  if (R.open < 0) return;
  const c = items[R.open];
  if (c) {
    c.el.classList.remove('is-open'); c.el.setAttribute('aria-pressed', 'false'); unspawn(c);
  }
  R.open = -1; wake(900);
}
function close() {
  if (R.open < 0) { if (playingCard) audio.stop(playingCard.e.id); return; }
  const c = items[R.open];
  collapse();
  if (c?.e) audio.stop(c.e.id);
  bg?.setGradient(MIX, reduced ? 0 : 2400);
}

// drink + dumplings: live objects in the bg scene, anchored around the pass. They are simply there, as if they had
// always been part of the room: they come forward out of the depth in place (fade, scale from .96), then move with the
// engine's own idle motion (drift, sway, spin, pointer parallax). On close they recede the same way.
// The drink is the hero: big, drawn in front of the pass (front: the overlay layer), in the pass's empty upper half.
const SPECS = {
  // phones: the drink and the ticket in the pass's empty upper half (both in front, above the name), dumplings at the sides
  phone: [
    { kind: 'drink', soft: true, front: true, x: .62, y: .07, s: .86, z: 2.4, delay: 0 },
    { kind: 'ticket', soft: true, front: true, x: .26, y: .42, s: .62, z: 2.2, delay: .16 },
    { kind: 'dumpling', soft: true, i: 0, x: -.04, y: .56, s: .24, z: 1.6, delay: .12 },
    { kind: 'dumpling', soft: true, i: 1, x: 1.04, y: .62, s: .22, z: 2.0, delay: .22 },
    { kind: 'dumpling', soft: true, i: 2, x: .9, y: 1.1, s: .24, z: 1.2, delay: .3 },
  ],
  // short phones: a slightly smaller drink and ticket
  short: [
    { kind: 'drink', soft: true, front: true, x: .64, y: .17, s: .8, z: 2.4, delay: 0 },
    { kind: 'ticket', soft: true, front: true, x: .26, y: .45, s: .56, z: 2.2, delay: .16 },
    { kind: 'dumpling', soft: true, i: 0, x: -.03, y: .64, s: .22, z: 1.6, delay: .12 },
    { kind: 'dumpling', soft: true, i: 1, x: 1.03, y: .5, s: .2, z: 2.0, delay: .22 },
    { kind: 'dumpling', soft: true, i: 2, x: .02, y: .1, s: .18, z: 1.2, delay: .3 },
  ],
  wide: [
    { kind: 'drink', soft: true, front: true, x: 1.26, y: .36, s: 1.62, z: 2.4, delay: 0 },
    { kind: 'ticket', soft: true, front: true, x: -.5, y: .62, s: 1.05, z: 2.2, delay: .16 },
    { kind: 'dumpling', soft: true, i: 0, x: -.36, y: 1.06, s: .42, z: 1.4, delay: .12 },
    { kind: 'dumpling', soft: true, i: 1, x: 1.55, y: 1.0, s: .42, z: 2.0, delay: .22 },
    { kind: 'dumpling', soft: true, i: 2, x: -.42, y: .1, s: .36, z: .8, delay: .3 },
  ],
};
async function spawn(c) {
  if (!bg || c.items || c.spawning) return;
  const e = c.e, ds = dumplingsFor(e), style = drinkOverride || (DRINK_STYLES.includes(e.drinkStyle) ? e.drinkStyle : 'martini');
  const specs = SPECS[wide() ? 'wide' : innerHeight < 760 ? 'short' : 'phone']
    .filter((p) => (p.kind !== 'drink' || !!e.drink) && (p.kind !== 'ticket' || !!e.karaoke?.song))
    .map((p) => ({ ...p, payload: e.drink, drinkStyle: style, coating: ds[p.i ?? 0].coating, shape: ds[p.i ?? 0].shape, lag: 9,
      ...(p.kind === 'ticket' ? { payload: e.karaoke, ticket: { head: copy.ticket.head, date: copy.ticket.date, line: copy.ticket.line } } : {}) }));
  c.spawning = true;
  const h = await bg.anchor(c.glass, specs);   // the glass: they follow it as it grows
  c.spawning = false;
  if (R.open !== c.i) { h.exit(); return; }
  c.items = h;
}
function unspawn(c) { if (c.items) { c.items.exit(); c.items = null; } }

// ------------------------------------------------------------------ lightbox (posters, larger)
let lightbox = null;
function openLightbox(it) {
  if (lightbox) return;
  const img = $('img', it.el), r = img.getBoundingClientRect();
  const lb = document.createElement('div'); lb.className = 'lightbox'; lb.dataset.ui = '';
  lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-label', copy.poster.view);
  lb.innerHTML = `<img alt="" src="${esc(it.p.src)}"><button type="button" class="lb-x" aria-label="${esc(copy.poster.close)}">×</button>`;
  document.body.appendChild(lb);
  const big = $('img', lb), b = big.getBoundingClientRect();
  if (!reduced && b.width) {
    const sx = r.width / b.width, sy = r.height / b.height, tx = r.left + r.width / 2 - (b.left + b.width / 2), ty = r.top + r.height / 2 - (b.top + b.height / 2);
    big.animate([{ transform: `translate(${tx}px,${ty}px) scale(${sx},${sy}) rotate(${it.th * 57.3}deg)` }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.16,1,.3,1)' });
  }
  lb.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
  it.el.style.opacity = '0';
  lightbox = { lb, it, from: r };
  lb.addEventListener('click', closeLightbox);
  $('.lb-x', lb).focus({ preventScroll: true });
  if (audio.ready()) sfx.paper();
}
function closeLightbox() {
  if (!lightbox) return;
  const { lb, it } = lightbox; lightbox = null;
  const big = $('img', lb), b = big.getBoundingClientRect(), r = $('img', it.el).getBoundingClientRect();
  const done = () => { lb.remove(); it.el.style.opacity = ''; it.el.focus({ preventScroll: true }); };
  if (reduced || !b.width) { done(); return; }
  const sx = r.width / b.width, sy = r.height / b.height, tx = r.left + r.width / 2 - (b.left + b.width / 2), ty = r.top + r.height / 2 - (b.top + b.height / 2);
  big.animate([{ transform: 'none' }, { transform: `translate(${tx}px,${ty}px) scale(${sx},${sy})` }], { duration: 420, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
  lb.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-in', fill: 'forwards' }).finished.then(done, done);
  // the poster gets a little nudge back on the line
  it.w += .9;
  wake(1500);
}

// ------------------------------------------------------------------ posters: repo + this device (edit mode adds / removes)
let repoPosters = [];
async function refreshPosters() { setPosters([...repoPosters, ...await posters.listLocal()]); paintEdit(); }
async function removePoster(it) {
  if (!it || it.type !== 'poster' || !it.p.local) return;
  it.el.animate([{ opacity: 1, transform: it.el.style.transform }, { opacity: 0, transform: `${it.el.style.transform} translateY(60px) rotate(8deg)` }], { duration: 320, easing: 'ease-in', fill: 'forwards' });
  await new Promise((r) => setTimeout(r, 300));
  await posters.remove(it.p.id);
  await refreshPosters();
}
function paintEdit() {
  const bar = $('#posterbar'); if (!bar) return;
  const local = posterItems.filter((p) => p.p.local).length;
  $('#pb-n', bar).textContent = fill(copy.poster.count, { n: local });
  $('#pb-clear', bar).disabled = !local;
}
function setupEdit() {
  if (!editing) return;
  const bar = document.createElement('div');
  bar.id = 'posterbar'; bar.className = 'posterbar'; bar.dataset.ui = '';
  bar.innerHTML = `<label class="pb-add"><input type="file" accept="image/*" multiple hidden><span data-copy="poster.add"></span></label>
    <span class="pb-n" id="pb-n"></span><button type="button" id="pb-clear" data-copy="poster.clear"></button><span class="pb-busy" id="pb-busy"></span>`;
  document.body.appendChild(bar); bindCopy(bar);
  const input = $('input', bar), busy = $('#pb-busy', bar);
  const add = async (files) => {
    if (!files?.length) return;
    busy.textContent = copy.poster.adding; bar.classList.add('busy');
    await posters.addFiles(files);
    busy.textContent = ''; bar.classList.remove('busy');
    await refreshPosters();
    const lastLocal = posterItems.filter((p) => p.p.local).pop(); if (lastLocal) go(lastLocal.i);
  };
  input.addEventListener('change', () => { add(input.files); input.value = ''; });
  $('#pb-clear', bar).addEventListener('click', async () => {
    if (!confirm(copy.poster.confirm)) return;
    await posters.clear(); await refreshPosters();
  });
  // desktop: drop images anywhere on the page
  addEventListener('dragover', (ev) => { if ([...(ev.dataTransfer?.types || [])].includes('Files')) { ev.preventDefault(); document.body.classList.add('dropping'); } });
  addEventListener('dragleave', (ev) => { if (!ev.relatedTarget) document.body.classList.remove('dropping'); });
  addEventListener('drop', (ev) => { ev.preventDefault(); document.body.classList.remove('dropping'); add(ev.dataTransfer?.files); });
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
  if (!audio.ready()) audio.unlock();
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


// ------------------------------------------------------------------ boot
const list = await store.list();
buildPasses(list);
bindCopy(document);
compose();
fitNames();
cards.forEach((c) => {
  c.urlPending = true;
  previewFor(c.e.karaoke).then((u) => {
    c.url = u; c.urlPending = false;
    if (u && Math.abs(c.i - R.s) < 3) audio.prefetch(u);
    if (c.want && R.open === c.i && audio.ready()) start(c);
  });
});
setInterval(() => cards.forEach((c) => { if (c.url && Math.abs(c.i - R.s) < 2.5) audio.prefetch(c.url); }), 1200);
setupEdit();
posters.listRepo().then((r) => { repoPosters = r; return refreshPosters(); });

// entrance: the rail slides in from the right and everything swings as it stops
R.s = reduced ? 0 : Math.min(3.2, n() - 1 + 2.2); R.tgt = 0; R.C = Cof(R.s);
if (!reduced) R.v = -2;
wake(400);

await Promise.all([document.fonts?.ready, fontsReady()].filter(Boolean));
measure(); fitNames(); wake();

// the landing's live room: the full MIX set, kept off the rail band by the calm zone (depth + placement, not removal)
// phones: a calmer room (fewer, smaller objects), kept off the heading + the evening
const phone = !wide();
bg = await mountBg($('#bg'), { gradient: MIX, objects: 'mix', density: phone ? 0 : .62, scale: phone ? .62 : 1, skip: phone ? ['bottle'] : [], calm: [$('#top')], reduced, sfx, focus: $('#zone'), overlay: $('#over'), noDrag: '.pass, .poster' });
// the brass bugle (the boss's honk), floating by the heading
// as big as on the landing (sized by the screen height, like the landing's objects)
bg.anchor($('#h1'), [wide() ? { kind: 'bugle', x: 1.36, y: .55, vh: .42, z: 1.8, delay: .5 } : { kind: 'bugle', front: true, x: .72, y: 4.1, vh: .24, z: 1.8, delay: .5 }]);

// warm the drink + dumpling shaders once, off screen, so the first open does not stutter
{
  const ghost = document.createElement('div');
  Object.assign(ghost.style, { position: 'fixed', left: '-2000px', top: '0', width: '160px', height: '200px', pointerEvents: 'none' });
  document.body.appendChild(ghost);
  const e = cards.find((c) => c.e.drink)?.e;
  if (e) {
    bg.anchor(ghost, [{ kind: 'drink', payload: e.drink, drinkStyle: 'martini', x: .5, y: .5, s: 1 }, ...COATING_IDS.map((k) => ({ kind: 'dumpling', coating: k, x: .5, y: .5, s: .4 }))])
      .then((h) => { h.dispose(); ghost.remove(); });
  }
}

if (fresh && cards[0]?.e.id === fresh) {   // arriving from the pass: theirs is first and open (sound on the first tap)
  setTimeout(() => openAt(cards[0].i, { sound: audio.ready() }), reduced ? 0 : 900);
}

// debug handle. step(sec): advance the rail + scene by hand (a hidden tab throttles rAF)
window.rail = { R, get items() { return items; }, cards, bg, audio, go, openAt, close, refreshPosters,
  step(sec = 1) { for (let i = 0; i < sec * 60; i++) { cancelAnimationFrame(raf); raf = 0; loop(last + 1000 / 60); bg._tick(1 / 60); } } };

let lastW = innerWidth, rzT = 0;
addEventListener('resize', () => {
  if (innerWidth === lastW) { measure(); wake(); return; }
  lastW = innerWidth; clearTimeout(rzT);
  rzT = setTimeout(() => { measure(); fitNames(); wake(300); }, 120);
});
