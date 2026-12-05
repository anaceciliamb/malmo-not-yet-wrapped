// The wall, in pass D's language. One live three.js scene (flow D's bg engine on the MIX look) fixed behind the page.
// Every pass is frosted glass at the pass's type scale with the karaoke ticket printed in as its lower panel.
// Around each pass float its drink (with the name) and three big dumplings in its coatings: live objects in the
// same scene and light as the bg objects, anchored to the pass as it scrolls (bg.anchor), drifting, spinning,
// leaning with the pointer, tappable, seen frosted through the glass where they pass behind it.
// Scroll has depth: bg objects lag (0), elements run at their own parallax, the passes tilt and settle in.
// The brass bugle floats by the heading (the boss's recording, via pass D's sfx).
// Audio: tap / hover = ~3 s snippet, hold / stay = ~15 s, one at a time, iOS unlock on the first gesture.
import { copy, fill } from './copy.js';
import { bindCopy } from '../_edit/copyedit.js';
import * as store from './store.js';
import { previewFor, clearSongCache } from './songs.js';
import * as audio from './audio.js';
import mountBg from '../flow/d/bg.js';
import { sfx } from '../flow/d/sfx.js';
import { fontsReady, DRINK_STYLES, COATING_IDS } from '../flow/d/elements.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const hoverable = matchMedia('(hover: hover) and (pointer: fine)');
const twoCols = matchMedia('(min-width: 900px)');
const HOLD = 800;      // ms before a hold / hover becomes the long snippet
const INTENT = 110;    // ms of hover before anything plays (so sweeping across the wall stays quiet)
const MIX = { id: 'mix', name: 'Mix', colors: ['#c23dff', '#4a2cff', '#3df2ff', '#ffb43d'], bg: '#07060d', aurora: { mode: 1, scale: 1.6, intensity: .95, spread: .38, speed: 1 } };
const qs = new URLSearchParams(location.search);
const drinkOverride = DRINK_STYLES.includes(qs.get('drink')) ? qs.get('drink') : null;
const fresh = qs.get('new');   // arriving from pass D: this pass comes first, highlighted
const hashS = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

document.title = copy.meta.title;
$('#hint').dataset.copy = hoverable.matches ? 'page.hintHover' : 'page.hintTouch';
$('#reset').title = copy.dev.resetTitle;
$('#reset').addEventListener('click', () => { store.reset(); clearSongCache(); location.href = location.pathname; });
if (reduced.matches) document.documentElement.classList.add('reduced');

const colEls = [...document.querySelectorAll('#cols .col')];
const cards = []; // { e, slot, pass, url, urlPending }
let bg = null;

// ------------------------------------------------------------------ the set of live objects around every pass
// x, y: centre in fractions of the pass box; s: diameter in pass widths; z: depth in the scene; par: scroll parallax
const SET = [   // s is the object's bounding-sphere diameter, so a little larger than what you see
  { kind: 'drink', x: .9, y: -.02, s: .9, z: 2.6, par: -.07 },
  { kind: 'dumpling', i: 0, x: -.06, y: .4, s: .46, z: 1.1, par: .12 },
  { kind: 'dumpling', i: 1, x: 1.04, y: .64, s: .4, z: 2.0, par: .05 },
  { kind: 'dumpling', i: 2, x: .22, y: 1.02, s: .36, z: 1.6, par: .1 },
];
const coatingsFor = (e) => {
  const cs = (e.dumplings?.coatings || []).filter((x) => COATING_IDS.includes(x)), h = hashS(e.id);
  return [0, 1, 2].map((i) => (cs.length ? cs[(i + (cs.length < 3 ? h : 0)) % cs.length] : COATING_IDS[(h + i * 2) % COATING_IDS.length]));
};
// the player's own folds (dumpling game `shape`), matched to the coating slots above; repeats when they made fewer
const shapesFor = (e) => {
  const ds = (e.dumplings?.dumplings || []).filter((d) => d && d.shape), h = hashS(e.id);
  return [0, 1, 2].map((i) => (ds.length ? ds[(i + (ds.length < 3 ? h : 0)) % ds.length].shape : null));
};

function cardHTML(e) {
  const [l1 = '', l2 = ''] = Array.isArray(e.line) ? e.line : String(e.line || '').split('\n');
  const k = e.karaoke || {};
  const label = fill(copy.card.play, { name: e.name, song: k.song || '', artist: k.artist || '' });
  return `
    <article class="pass" tabindex="0" role="button" aria-label="${esc(label)}">
      <p class="k"><span data-copy="card.kicker"></span>${e.you ? '<b class="you" data-copy="card.you"></b>' : ''}</p>
      <h2 class="name">${esc(e.name)}</h2>
      <p class="ln">${esc(l1)}<br>${esc(l2)}</p>
      ${k.song ? `<div class="tk">
        <p class="tk-k"><span data-copy="ticket.head"></span><span data-copy="ticket.date"></span></p>
        <p class="tk-s">${esc(k.song)}</p>
        <p class="tk-a"><span class="a">${esc(k.artist || '')}</span><span class="msg"></span></p>
        <div class="tk-f">${k.line ? `<p class="tk-l">${esc(k.line)}</p>` : '<p class="tk-l" data-copy="ticket.line"></p>'}
          <span class="play" aria-hidden="true"><i></i><i></i><i></i></span></div>
      </div>` : ''}
    </article>`;
}

function build(list) {
  if (fresh) { const i = list.findIndex((e) => e.id === fresh); if (i > 0) list.unshift(...list.splice(i, 1)); }
  $('#count').textContent = fill(copy.page.count, { n: list.length });
  list.forEach((e) => {
    const slot = document.createElement('div');
    slot.className = 'slot'; slot.dataset.ui = '';
    if (fresh && e.id === fresh) slot.classList.add('is-new');
    slot.innerHTML = cardHTML(e);
    const c = { e, slot, pass: $('.pass', slot) };
    cards.push(c);
    bind(c);
  });
  layoutCols();
}
// two staggered columns on wide screens (the right one starts lower); one column on phones
function layoutCols() {
  const two = twoCols.matches;
  cards.forEach((c, i) => (two ? colEls[i % 2] : colEls[0]).appendChild(c.slot));
}
twoCols.addEventListener('change', () => { layoutCols(); fitNames(); });

// big names fit their line (clear of the drink)
function fitNames() {
  cards.forEach((c) => {
    const n = $('.name', c.pass); n.style.removeProperty('--nfs');
    const max = c.pass.clientWidth * .76, w = n.scrollWidth;
    if (w > max) n.style.setProperty('--nfs', `${Math.max(30, Math.floor(56 * max / w))}px`);
  });
}

// ------------------------------------------------------------------ live objects, created as a pass nears the viewport
function populate(c) {
  if (c.populated || !bg) return; c.populated = true;
  const e = c.e, co = coatingsFor(e), sh = shapesFor(e), k = twoCols.matches ? 1.15 : 1;
  const style = drinkOverride || (DRINK_STYLES.includes(e.drinkStyle) ? e.drinkStyle : 'martini');
  const specs = SET.filter((p) => p.kind !== 'drink' || e.drink).map((p, n) => ({
    ...p, s: p.s * k, payload: e.drink, drinkStyle: style, coating: co[p.i ?? 0], shape: sh[p.i ?? 0], delay: .05 + n * .12,
    lag: 7 + (hashS(e.id + n) % 5),   // a slightly different follow per object: they float, not glue
  }));
  bg.anchor(c.pass, specs);
}
const near = new IntersectionObserver((list) => list.forEach((en) => {
  const c = cards.find((x) => x.slot === en.target); if (!c) return;
  if (en.isIntersecting) { populate(c); if (c.url) audio.prefetch(c.url); }
}), { rootMargin: '600px 0px 600px 0px' });
// passes tilt up and settle as they arrive
const arrive = new IntersectionObserver((list) => list.forEach((en) => {
  if (en.isIntersecting) { en.target.classList.add('is-in'); arrive.unobserve(en.target); }
}), { rootMargin: '0px 0px -6% 0px', threshold: .08 });

// ------------------------------------------------------------------ audio + interaction (logic kept from the previous wall)
let playingCard = null;
function setHot(c, on) { c.slot.classList.toggle('is-hot', !!on); }
function flash(c, key, ms = 1600) {
  const m = $('.msg', c.pass); if (!m) return;
  m.dataset.copy = key; bindCopy(m.parentElement);
  c.pass.classList.add('show-msg');
  clearTimeout(c.msgT); c.msgT = setTimeout(() => c.pass.classList.remove('show-msg'), ms);
}
function start(c, dur) {
  if (!c.url) { flash(c, c.urlPending ? 'audio.loading' : 'audio.none'); return; }
  audio.play(c.e.id, c.url, dur);
}

audio.onChange((s) => {
  const now = s.id ? cards.find((c) => c.e.id === s.id) : null;
  if (playingCard && playingCard !== now) { playingCard.pass.classList.remove('is-playing', 'is-loading'); playingCard.pass.style.setProperty('--p', 0); if (!playingCard.hover) setHot(playingCard, false); }
  playingCard = now;
  if (now) { now.pass.classList.add('is-playing'); now.pass.classList.toggle('is-loading', !!s.loading); setHot(now, true); tick(); }
});
let raf = 0;
function tick() {
  cancelAnimationFrame(raf);
  const s = audio.state();
  if (!s.id || !playingCard) return;
  const p = s.loading ? 0 : Math.max(0, Math.min(1, s.t / s.dur));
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
cards.forEach((c) => arrive.observe(c.slot));

cards.forEach((c) => {
  c.urlPending = true;
  previewFor(c.e.karaoke).then((u) => {
    c.url = u; c.urlPending = false;
    if (u && c.populated) audio.prefetch(u);
  });
});

// first gesture also wakes pass D's sfx (the bugle recording decodes on unlock)
['touchend', 'click', 'keydown'].forEach((t) => addEventListener(t, () => sfx.unlock(), { capture: true, passive: true, once: true }));

await Promise.all([document.fonts?.ready, fontsReady()].filter(Boolean));
fitNames();

// the live scene: MIX gradient, a light scatter of the party objects behind; no pass focus (the page scrolls)
bg = await mountBg($('#bg'), { gradient: MIX, objects: 'mix', density: twoCols.matches ? .08 : .12, reduced: reduced.matches, sfx, scroll: true });
cards.forEach((c) => near.observe(c.slot));
// the brass bugle, floating by the heading
const h1 = $('h1');
const bugle = bg.anchor(h1, [twoCols.matches ? { kind: 'bugle', x: .78, y: .45, s: .26, z: 1.8, par: .18, delay: .6 } : { kind: 'bugle', x: .8, y: -.3, s: .5, z: 1.8, par: .18, delay: .6 }]);
window.wall = { bg, cards, audio, bugle, populateAll: () => cards.forEach((c) => { populate(c); c.slot.classList.add("is-in"); }) };   // debug handle

if (fresh) { // just arrived from the pass: it is first; glow, then settle
  const c = cards.find((x) => x.e.id === fresh);
  if (c) setTimeout(() => c.slot.classList.add('was-new'), 3200);
}

let lastW = innerWidth, rzT = 0;
addEventListener('resize', () => {
  if (innerWidth === lastW) return; // ignore iOS toolbar height changes
  lastW = innerWidth; clearTimeout(rzT); rzT = setTimeout(fitNames, 160);
});
