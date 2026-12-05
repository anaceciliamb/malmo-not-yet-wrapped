// The wall, in pass D's language. One live scene (flow D's bg engine on the MIX look) fixed behind the page;
// every pass is frosted glass at the pass's type scale, surrounded by the same set of result elements
// (drink with its name, three big dumplings, the mic, the karaoke ticket) rendered once each by flow D's
// elements.js renderStill() in the scene's studio light, and composited in the DOM over the live scene.
// Audio: tap / hover = ~3 s snippet, hold / stay = ~15 s, one at a time, iOS unlock on the first gesture.
import { copy, fill } from './copy.js';
import { bindCopy } from '../_edit/copyedit.js';
import * as store from './store.js';
import { previewFor, clearSongCache } from './songs.js';
import * as audio from './audio.js';
import mountBg from '../flow/d/bg.js';
import { renderStill, DRINK_STYLES, COATING_IDS } from '../flow/d/elements.js';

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
const hashS = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

document.title = copy.meta.title;
$('#hint').dataset.copy = hoverable.matches ? 'page.hintHover' : 'page.hintTouch';
$('#reset').title = copy.dev.resetTitle;
$('#reset').addEventListener('click', () => { store.reset(); clearSongCache(); location.reload(); });

const colEls = [...document.querySelectorAll('#cols .col')];
const cards = []; // { e, slot, pass, els: [{el, kind}], url, urlPending, rendered }

// ------------------------------------------------------------------ the set of elements around every pass
// x, y: centre in units of the pass box; s: size in pass widths; front: over the glass (else seen through it)
const SET = [
  { kind: 'drink', cls: 'drink', x: .9, y: .06, s: .7, front: true },
  { kind: 'dump', cls: 'dump', i: 0, x: -.02, y: .5, s: .38 },
  { kind: 'dump', cls: 'dump', i: 1, x: 1.0, y: .7, s: .32, front: true },
  { kind: 'dump', cls: 'dump', i: 2, x: .47, y: 1.04, s: .27, front: true },
  { kind: 'mic', cls: 'mic', x: .1, y: 1.17, s: .5, r: -4 },
  { kind: 'ticket', cls: 'ticket', x: .8, y: 1.12, s: .52, r: 7 },
];

function cardHTML(e) {
  const [l1 = '', l2 = ''] = Array.isArray(e.line) ? e.line : String(e.line || '').split('\n');
  const k = e.karaoke || {};
  const label = fill(copy.card.play, { name: e.name, song: k.song || '', artist: k.artist || '' });
  return `
    <article class="pass" tabindex="0" role="button" aria-label="${esc(label)}">
      <p class="k"><span data-copy="card.kicker"></span>${e.you ? '<b class="you" data-copy="card.you"></b>' : ''}</p>
      <h2 class="name">${esc(e.name)}</h2>
      <p class="ln">${esc(l1)}<br>${esc(l2)}</p>
      ${k.song ? `<div class="song"><div class="tx"><span class="lb" data-copy="card.singing"></span><span class="t">${esc(k.song)}</span>
        <span class="a">${esc(k.artist || '')}</span><span class="a msg"></span></div><span class="play" aria-hidden="true"><i></i><i></i><i></i></span></div>` : ''}
    </article>
    ${SET.map((p, n) => `<div class="el ${p.cls}${p.front ? ' front' : ''}" data-n="${n}" aria-hidden="true"
      style="--x:${p.x};--y:${p.y};--s:${p.s};--r:${p.r || 0}deg;--d:${(5 + (hashS(e.id + n) % 40) / 10).toFixed(1)}s;--dl:-${(hashS(n + e.id) % 50) / 10}s"><b></b><i class="hit"></i></div>`).join('')}`;
}

function build(list) {
  $('#count').textContent = fill(copy.page.count, { n: list.length });
  list.forEach((e) => {
    const slot = document.createElement('div');
    slot.className = 'slot'; slot.dataset.ui = '';
    slot.innerHTML = cardHTML(e);
    const c = { e, slot, pass: $('.pass', slot), els: [...slot.querySelectorAll('.el')].map((el) => ({ el, p: SET[+el.dataset.n] })) };
    cards.push(c);
    bind(c);
    c.els.forEach(({ el, p }) => el.addEventListener('click', () => poke(c, el, p)));
  });
  layoutCols();
}
// two staggered columns on wide screens (the right one starts lower); one column on phones
function layoutCols() {
  const two = twoCols.matches;
  cards.forEach((c, i) => (two ? colEls[i % 2] : colEls[0]).appendChild(c.slot));
}
twoCols.addEventListener('change', () => { layoutCols(); fitNames(); });

// big names fit their line (never under the drink)
function fitNames() {
  cards.forEach((c) => {
    const n = $('.name', c.pass); n.style.removeProperty('--nfs');
    const max = c.pass.clientWidth * .76 - 0, w = n.scrollWidth;
    if (w > max) n.style.setProperty('--nfs', `${Math.max(30, Math.floor(56 * max / w))}px`);
  });
}

// ------------------------------------------------------------------ stills (rendered once, cached as image URLs)
const stills = new Map();
const PAL = MIX.colors;
const DPR = Math.min(2, devicePixelRatio || 1);
const px = (frac) => Math.min(512, Math.ceil((frac * 360 * (twoCols.matches ? 1.22 : 1) * DPR) / 64) * 64);
const toURL = (cv) => new Promise((res) => cv.toBlob((b) => res(b ? URL.createObjectURL(b) : cv.toDataURL()), 'image/png'));
function still(key, kind, payload, o) {
  if (!stills.has(key)) stills.set(key, renderStill(kind, payload, { palette: PAL, ...o }).then(toURL));
  return stills.get(key);
}
const coatingsFor = (e) => {
  const cs = (e.dumplings?.coatings || []).filter((x) => COATING_IDS.includes(x));
  const pool = cs.length ? cs : COATING_IDS, h = hashS(e.id);
  return [0, 1, 2].map((i) => (cs.length >= 3 ? pool[i] : pool[(i + h) % pool.length] || COATING_IDS[(h + i * 2) % COATING_IDS.length]));
};
function urlFor(c, p) {
  const e = c.e, k = e.karaoke || {};
  if (p.kind === 'drink') {
    const style = drinkOverride || (DRINK_STYLES.includes(e.drinkStyle) ? e.drinkStyle : 'martini');
    return e.drink ? still(`drink|${style}|${e.id}`, 'drink', e.drink, { drinkStyle: style, size: px(p.s) }) : null;
  }
  if (p.kind === 'dump') { const co = coatingsFor(e)[p.i]; return still(`dump|${co}|${p.i % 2}`, 'dumplings', { count: 1, coatings: [co], seed: p.i % 2 }, { size: px(p.s), angle: p.i % 2 ? .9 : 0 }); }
  if (!k.song) return null;
  if (p.kind === 'mic') return still(`mic|${k.song}|${k.artist}`, 'karaoke', k, { size: px(p.s) });
  if (p.kind === 'ticket') return still(`ticket|${e.id}`, 'ticket', k, { size: px(p.s), labels: { ...copy.ticket } });
  return null;
}
function renderCard(c) {
  if (c.rendered) return; c.rendered = true;
  c.els.forEach(({ el, p }, n) => {
    const u = urlFor(c, p);
    if (!u) { el.hidden = true; return; }
    u.then((src) => {
      const img = new Image(); img.alt = ''; img.decoding = 'async'; img.draggable = false; img.src = src;
      (img.decode ? img.decode() : Promise.resolve()).catch(() => {}).then(() => {
        $('b', el).appendChild(img);
        void el.offsetWidth; setTimeout(() => el.classList.add('in'), reduced.matches ? 0 : 30 + n * 70);
      });
    }).catch(() => { el.hidden = true; });
  });
}
// render ahead of the viewport so elements are there when the pass scrolls in
const near = new IntersectionObserver((list) => list.forEach((en) => {
  if (!en.isIntersecting) return;
  const c = cards.find((x) => x.slot === en.target); if (!c) return;
  renderCard(c); if (c.url) audio.prefetch(c.url); near.unobserve(en.target);
}), { rootMargin: '700px 0px 700px 0px' });

// tap an element: it wobbles; the mic and the ticket also play the song
function poke(c, el, p) {
  const b = $('b', el);
  if (!reduced.matches) b.animate([{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(-8deg) scale(1.08,.94)' }, { transform: 'rotate(6deg) scale(.96,1.05)' }, { transform: 'rotate(-3deg) scale(1.02)' }, { transform: 'rotate(0) scale(1)' }], { duration: 700, easing: 'ease-out', composite: 'add' });
  if (p.kind === 'mic' || p.kind === 'ticket') { audio.unlock(); if (playingCard === c) audio.stop(c.e.id); else start(c, audio.SHORT); }
}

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
cards.forEach((c) => near.observe(c.slot));

cards.forEach((c) => {
  c.urlPending = true;
  previewFor(c.e.karaoke).then((u) => {
    c.url = u; c.urlPending = false;
    if (u && c.rendered) audio.prefetch(u);
  });
});

await (document.fonts?.ready ?? Promise.resolve());
fitNames();

// the live scene: MIX gradient, a light scatter of the party objects, no pass focus (it scrolls)
const bg = await mountBg($('#bg'), { gradient: MIX, objects: 'mix', density: twoCols.matches ? .08 : .12, reduced: reduced.matches });
window.wall = { bg, cards, audio, renderAll: () => cards.forEach(renderCard) };   // debug handle

let lastW = innerWidth, rzT = 0;
addEventListener('resize', () => {
  if (innerWidth === lastW) return; // ignore iOS toolbar height changes
  lastW = innerWidth; clearTimeout(rzT); rzT = setTimeout(fitNames, 160);
});
