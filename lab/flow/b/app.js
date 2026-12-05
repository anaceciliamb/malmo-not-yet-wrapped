// Flow B — "Editorial precision". One page: glass pass + accordion, results pinned around it, MIX burst, save, wall.
import mountBg, { GRADIENTS, COATINGS } from './bg.js';
import { createSfx } from './sfx.js';
import { GAMES, coatingsFor, etaFor, SWATCHES, DRINK_NAMES, SONGS } from './games.js';

// ------------------------------------------------------------------ copy (all of it)
const coatName = (id) => COATINGS.find((c) => c.id === id)?.name || id;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const uniq = (a) => [...new Set(a)];
const pad3 = (n) => String(n).padStart(3, '0');
const copy = {
  pass: { kicker: 'Malmö · Christmas party', date: '09.12', day: 'Wednesday.', progress: 'Progress', no: (n) => `No. ${pad3(n)}` },
  rows: [
    { time: '16:00', name: 'Pre-drinks', place: 'Office', info: 'Bubbles and a first drink at the office.', go: 'Create drink', redo: 'Make another',
      done: (p) => `<b>${esc(p.name)}</b>, ${p.shaken ? 'shaken' : 'stirred'}. Pinned to your pass.` },
    { time: '18:00', name: 'Dinner', place: 'Såjja', info: 'Asian fusion at Såjja. Dumplings first.', go: 'Stack dumplings', redo: 'Stack again',
      done: (p) => `<b>${p.count} dumplings</b>, ${['', 'one finish', 'two finishes', 'three finishes', 'four finishes', 'five finishes', 'six finishes'][uniq(p.coatings).length]}. Pinned to your pass.` },
    { time: 'Late', name: 'Karaoke', place: 'Camping', info: 'Karaoke at Camping until late. Pick your song.', go: 'Spin for a song', redo: 'Spin again',
      done: (p) => `<b>${esc(p.song)}</b>. Queue ${pad3(p.queue)}, around ${esc(p.eta)}.` },
  ],
  final: { line: 'This is your pass.', save: 'Save', view: 'See the wall', nameLabel: 'Name', add: 'Add to the wall', placeholder: 'Your name' },
  caps: {
    drink: (p) => [`Fig. 1 · 16:00`, `${p.name}. ${p.shaken ? 'Shaken' : 'Stirred'}, ${p.colors.length} colours.`],
    dumplings: (p) => [`Fig. 2 · 18:00`, `${list(uniq(p.coatings).map((c, i) => (i ? coatName(c).toLowerCase() : coatName(c))))}.`],
    karaoke: (p) => [`Fig. 3 · Late`, `Queue ${pad3(p.queue)}. Around ${p.eta}.`],
  },
  flag: (p) => `16:00 · ${p.shaken ? 'Shaken' : 'Stirred'}`,
  receipt: { head: ['Camping', 'Karaoke'], date: ['09.12', 'Wed'], queue: 'Queue no.', eta: '~', foot: 'Keep this slip.' },
  wall: { title: 'Wall of passes', back: 'Back to your pass', sub: '09.12.2026 — Malmö', end: 'More passes arrive on the night.', count: (n) => `${String(n).padStart(2, '0')} passes`, you: 'you', meta: 'Contact sheet' },
  ui: { wall: 'Wall of passes', soundOn: 'Sound on', soundOff: 'Sound off', close: 'Close', standin: 'Stand-in. The real game plugs in here.', skip: 'Skip games', reset: 'Reset' },
  sheetK: ['Stop 01 — 16:00, Office', 'Stop 02 — 18:00, Såjja', 'Stop 03 — Late, Camping'],
  games: {
    drink: { title: 'Create drink', step1: 'Pick two or three colours', colour: 'Colour', step2: 'Shaken or stirred', shaken: 'Shaken', stirred: 'Stirred', step3: 'Name it', done: 'Pour' },
    dumplings: { title: 'Stack dumplings', step1: 'How many did you stack?', less: 'Fewer', more: 'More', done: 'Done' },
    karaoke: { title: 'Spin for a song', step1: 'Your song', spin: 'Spin', again: 'Spin again', done: 'Keep it' },
  },
};
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// ------------------------------------------------------------------ stops + themes
const STOPS = [
  { key: 'drink', grad: 'ice', set: 'office', tint: '#3df2ff' },
  { key: 'dumplings', grad: 'lantern', set: 'sajja', tint: '#ffb13d' },
  { key: 'karaoke', grad: 'karaoke', set: 'camping', tint: '#ff5fd8' },
];
const MIX = { grad: 'mix', set: 'mix', tint: '#c8ff3d' };

// demo passes for the wall
const DEMO = [
  { name: 'Elin', drink: { name: 'Blue hour', colors: ['#2ec5ff', '#8a3dff'], shaken: true }, dumplings: { count: 3, coatings: ['titanium', 'holo', 'oil'] }, karaoke: { song: 'Dancing on My Own', artist: 'Robyn', queue: 4, eta: '20:46' }, grad: 'ice' },
  { name: 'Jonas', drink: { name: 'Final draft', colors: ['#ff3d2a', '#ffb13d', '#eafcff'], shaken: false }, dumplings: { count: 4, coatings: ['rose', 'leaf', 'enamel', 'rose'] }, karaoke: { song: 'The Final Countdown', artist: 'Europe', queue: 9, eta: '21:06' }, grad: 'lantern' },
  { name: 'Maja', drink: { name: 'Reply all', colors: ['#c8ff3d', '#19e6b0'], shaken: true }, dumplings: { count: 3, coatings: ['oil', 'leaf', 'titanium'] }, karaoke: { song: 'Toxic', artist: 'Britney Spears', queue: 12, eta: '21:18' }, grad: 'acid' },
  { name: 'Oskar', drink: { name: 'Late fee', colors: ['#ff3d9a', '#8a3dff', '#2ec5ff'], shaken: false }, dumplings: { count: 5, coatings: ['enamel', 'holo', 'rose', 'titanium', 'oil'] }, karaoke: { song: 'Africa', artist: 'Toto', queue: 15, eta: '21:30' }, grad: 'karaoke' },
  { name: 'Sara', drink: { name: 'Soft launch', colors: ['#ff3d9a', '#eafcff'], shaken: true }, dumplings: { count: 3, coatings: ['rose', 'rose', 'holo'] }, karaoke: { song: 'Since U Been Gone', artist: 'Kelly Clarkson', queue: 18, eta: '21:42' }, grad: 'afterglow' },
  { name: 'Viktor', drink: { name: 'Night shift', colors: ['#19e6b0', '#ff3d2a', '#eafcff'], shaken: false }, dumplings: { count: 4, coatings: ['leaf', 'titanium', 'leaf', 'enamel'] }, karaoke: { song: 'Last Christmas', artist: 'Wham!', queue: 21, eta: '21:54' }, grad: 'brass' },
  { name: 'Nora', drink: { name: 'Out of office', colors: ['#8a3dff', '#ffb13d'], shaken: true }, dumplings: { count: 3, coatings: ['holo', 'oil', 'enamel'] }, karaoke: { song: 'Dancing Queen', artist: 'ABBA', queue: 26, eta: '22:14' }, grad: 'mix' },
];

// ------------------------------------------------------------------ state
const KEY = 'malmo.flow.b.v1';
const q = new URLSearchParams(location.search);
const reduced = q.has('reduced') ? q.get('reduced') !== '0' : matchMedia('(prefers-reduced-motion: reduce)').matches;
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const S = { open: 0, r: {}, mixed: false, name: '', saved: false, sound: true, ...read() };
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode */ } };
const doneCount = () => STOPS.filter((s) => S.r[s.key]).length;

// ------------------------------------------------------------------ dom
const $ = (s, r = document) => r.querySelector(s);
const html = (s) => { const t = document.createElement('template'); t.innerHTML = s.trim(); return t.content.firstElementChild; };
const pass = $('#pass'), wrap = $('#wrap'), acc = $('#acc'), sheet = $('#sheet'), wall = $('#wall');
const U = reduced ? 0 : 120; // rhythm
const later = (ms) => new Promise((r) => setTimeout(r, reduced ? Math.min(ms, 60) : ms));
const anim = (el, kf, o) => el?.animate(kf, { fill: 'both', ...o, duration: reduced ? 0 : o.duration, delay: reduced ? 0 : (o.delay || 0) });

document.querySelectorAll('[data-copy]').forEach((el) => {
  const v = el.dataset.copy.split('.').reduce((o, k) => o?.[k], copy);
  if (typeof v === 'string') el.textContent = v;
});
$('#nm').placeholder = copy.final.placeholder;
const sfx = createSfx(); sfx.on = S.sound;
const sndBtn = $('#snd');
const syncSnd = () => { sndBtn.textContent = S.sound ? copy.ui.soundOn : copy.ui.soundOff; sndBtn.setAttribute('aria-pressed', S.sound); };
syncSnd();
sndBtn.onclick = () => { S.sound = !S.sound; sfx.on = S.sound; persist(); syncSnd(); if (S.sound) sfx.open(); };

// rolling digits: every digit spins through a full cycle and lands, staggered left to right
function roll(el, text, { delay = 0, instant = false, sound = false } = {}) {
  el.textContent = ''; el.setAttribute('aria-label', text);
  let di = 0;
  [...text].forEach((ch) => {
    if (!/\d/.test(ch)) { const s = document.createElement('span'); s.className = 'ch'; s.textContent = ch; s.setAttribute('aria-hidden', 'true'); el.appendChild(s); return; }
    const n = 11 + +ch, dg = document.createElement('span'), col = document.createElement('span');
    dg.className = 'dg'; dg.setAttribute('aria-hidden', 'true');
    col.innerHTML = Array.from({ length: n }, (_, k) => `<b>${k % 10}</b>`).join('');
    const sz = document.createElement('i'); sz.textContent = ch;
    dg.append(sz, col); el.appendChild(dg);
    const end = `translateY(${(-(n - 1) / n) * 100}%)`;
    if (instant || reduced) col.style.transform = end;
    else col.animate([{ transform: 'translateY(0)' }, { transform: end }], { duration: 6 * U + di * U, delay: delay + di * U * .5, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'both' });
    di++;
  });
  if (sound && !instant && !reduced) for (let i = 0; i < 6; i++) setTimeout(() => sfx.tick(i), delay + 80 + i * 70);
}

// ------------------------------------------------------------------ accordion
STOPS.forEach((st, i) => {
  const c = copy.rows[i];
  acc.appendChild(html(`<li class="row" data-i="${i}">
    <button type="button" class="rh" id="rh${i}" aria-expanded="false" aria-controls="rb${i}">
      <span class="t roll">${c.time}</span><span class="n">${c.name}</span><span class="w">${c.place}</span><span class="ic" aria-hidden="true"></span>
    </button>
    <div class="rb" id="rb${i}" role="region" aria-labelledby="rh${i}"><div class="rbi"><div class="rbc">
      <p class="info"></p>
      <button type="button" class="btn go"><span></span><i>&rarr;</i></button>
    </div></div></div>
  </li>`));
});
const rows = [...acc.children];
function syncRows() {
  rows.forEach((li, i) => {
    const r = S.r[STOPS[i].key], c = copy.rows[i];
    li.classList.toggle('done', !!r);
    li.querySelector('.w').textContent = c.place;
    li.querySelector('.info').innerHTML = r ? c.done(r) : esc(c.info);
    li.querySelector('.go span').textContent = r ? c.redo : c.go;
    li.querySelector('.go').classList.toggle('alt', !!r);
  });
  const n = doneCount();
  document.querySelectorAll('.segs i').forEach((s, i) => s.classList.toggle('on', i < n));
}
function setOpen(i, { instant = false } = {}) {
  const prev = S.open; S.open = i; persist();
  rows.forEach((li, k) => { li.classList.toggle('open', k === i); li.querySelector('.rh').setAttribute('aria-expanded', k === i); li.querySelector('.rb').inert = k !== i; });
  if (i >= 0 && i !== prev && !instant) { const t = rows[i].querySelector('.t'); roll(t, copy.rows[i].time, { delay: U * 2 }); }
  if (i >= 0 && !S.mixed) theme(STOPS[i], { instant });
}
acc.addEventListener('click', (e) => {
  const h = e.target.closest('.rh'), go = e.target.closest('.go');
  if (go) { openGame(+go.closest('.row').dataset.i); return; }
  if (!h) return;
  const i = +h.closest('.row').dataset.i;
  sfx.open();
  setOpen(S.open === i && S.mixed ? -1 : i);
});

// ------------------------------------------------------------------ theme: aurora + type tint + objects in one sweep
let curTheme = null, bg = null;
function theme(t, { instant = false } = {}) {
  if (curTheme === t.grad) return; curTheme = t.grad;
  document.documentElement.style.setProperty('--tint', t.tint);
  if (!bg) return;
  bg.setGradient(t.grad, instant ? 0 : 1200);
  bg.setObjects(t.set);
  if (!instant && !reduced) {
    anim($('#sweep i'), [{ transform: 'translateX(-90vw) skewX(-14deg)', opacity: 0 }, { opacity: 1, offset: .35 }, { opacity: .9, offset: .65 }, { transform: 'translateX(120vw) skewX(-14deg)', opacity: 0 }], { duration: 8 * U, easing: 'cubic-bezier(.6,0,.3,1)' });
    sfx.sweep();
  }
}

// ------------------------------------------------------------------ results (DOM + still-life renders from the shared WebGL context)
const cache = new Map();
const dpr = () => Math.min(2, devicePixelRatio || 1);
function drinkArt(p, px) {
  const k = `d|${p.colors.join()}|${p.shaken}|${px}`;
  if (!cache.has(k)) { const r = bg.still.drink(p, px); cache.set(k, { url: r.canvas.toDataURL('image/png'), flag: r.flag }); }
  return cache.get(k);
}
function dumplingArt(id, px, seed = 1) {
  const k = `u|${id}|${px}|${seed}`;
  if (!cache.has(k)) cache.set(k, bg.still.dumpling(id, px, seed).toDataURL('image/png'));
  return cache.get(k);
}
const SLOTS = [[30, 0, 30, -6, 4], [54, 6, 26, 12, 3], [8, 8, 26, 18, 3], [72, 20, 22, -14, 2], [21, 30, 22, 6, 1], [-4, 24, 20, -20, 2]];

function drinkEl(p, px) {
  const a = drinkArt(p, px);
  return html(`<div class="glass"><div class="sh"></div><img alt="" src="${a.url}">
    <div class="flag" style="--fx:${a.flag.x.toFixed(1)}%;--fy:${a.flag.y.toFixed(1)}%"><span class="fl"><span class="fl-n">${esc(p.name)}</span><span class="fl-m">${esc(copy.flag(p))}</span></span></div></div>`);
}
function dumplingEls(p, px, seeded = true) {
  return p.coatings.slice(0, SLOTS.length).map((id, i) => {
    const [l, b, w, r, z] = SLOTS[i];
    return html(`<div class="dp" style="left:${l}%;bottom:${b * 2.3}%;width:${w}%;z-index:${z}"><img alt="" src="${dumplingArt(id, px, seeded ? i + 1 : 1)}" style="transform:rotate(${r}deg)"></div>`);
  });
}
function receiptEl(p, mini = false) {
  const R = copy.receipt;
  return html(`<div class="rc">
    <div class="ln"><span>${R.head[0]}</span><span>${R.head[1]}</span></div>
    <hr><div class="ln"><span>${R.queue}</span><span>${R.eta} ${esc(p.eta)}</span></div>
    <div class="q">${pad3(p.queue)}</div>
    <div class="so">${esc(p.song)}</div><div class="ar">${esc(p.artist)}</div>
    <hr><div class="bc"></div>${mini ? '' : `<div class="ft">${R.date[0]} · ${R.foot}</div>`}
  </div>`);
}
const pxOf = (el, f = 1) => Math.min(640, Math.round(el.getBoundingClientRect().width * f * dpr()));

function setCap(n, key, p) {
  const el = $(`#cap${n}`); if (!p) { el.classList.remove('on'); el.innerHTML = ''; return; }
  const [a, b] = copy.caps[key](p); el.innerHTML = `<b>${esc(a)}</b>${esc(b)}`;
  setTimeout(() => el.classList.add('on'), reduced ? 0 : 8 * U);
}

function placeResult(key, p, { animate = false } = {}) {
  if (key === 'drink') {
    const host = $('#rDrink'); host.textContent = '';
    if (!p) return setCap(1);
    const el = drinkEl(p, pxOf(host)); host.appendChild(el); setCap(1, key, p);
    if (animate) {
      anim(el, [{ transform: 'translateY(-46%) rotate(-7deg)', opacity: 0 }, { transform: 'translateY(3%) rotate(1deg)', opacity: 1, offset: .62 }, { transform: 'none', opacity: 1 }], { duration: 6 * U, easing: 'cubic-bezier(.5,0,.2,1)' });
      anim(el.querySelector('.fl'), [{ transform: 'perspective(200px) rotateY(80deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 4 * U, delay: 6 * U, easing: 'cubic-bezier(.3,1.4,.4,1)' });
      setTimeout(() => sfx.land(), reduced ? 0 : 4 * U);
    }
  }
  if (key === 'dumplings') {
    const host = $('#rDump'); host.textContent = '';
    if (!p) return setCap(2);
    const px = pxOf(host, .32);
    dumplingEls(p, px).forEach((el, i) => {
      host.appendChild(el);
      if (animate) {
        anim(el, [{ transform: 'translateY(-160%) rotate(-40deg)', opacity: 0 }, { transform: 'translateY(0) rotate(0)', opacity: 1, offset: .55 }, { transform: 'scale(1.12,.86)', offset: .72 }, { transform: 'none', opacity: 1 }],
          { duration: 5 * U, delay: i * U, easing: 'cubic-bezier(.55,0,.25,1)' });
        setTimeout(() => sfx.drop(i), reduced ? 0 : i * U + 2.75 * U);
      }
    });
    setCap(2, key, p);
  }
  if (key === 'karaoke') {
    const host = $('#rReceipt'); host.textContent = '';
    if (!p) return setCap(3);
    const el = receiptEl(p); host.appendChild(el); setCap(3, key, p);
    if (animate) {
      const ry = getComputedStyle(document.documentElement).getPropertyValue('--ry').trim() || '-36%';
      anim(el, [{ transform: 'translateY(70%) rotate(3.5deg)' }, { transform: `translateY(${ry}) rotate(3.5deg)` }], { duration: 12 * U, easing: 'steps(12, end)', delay: U });
      setTimeout(() => sfx.print(12), reduced ? 0 : U);
    }
  }
}

// ------------------------------------------------------------------ games (stand-ins; see games.js to plug in the real ones)
let game = null, sheetFor = -1;
function openGame(i) {
  if (!bg) return;
  const st = STOPS[i], g = copy.games[st.key];
  sheetFor = i;
  $('#sheetK').textContent = copy.sheetK[i]; $('#sheetT').textContent = g.title;
  sheet.hidden = false;
  anim(sheet, [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 4 * U, easing: 'cubic-bezier(.7,0,.2,1)' });
  anim($('.sh-in', sheet), [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 4 * U, delay: 2 * U, easing: 'cubic-bezier(.2,.8,.2,1)' });
  const el = $('#game'); el.textContent = '';
  Promise.resolve(GAMES[st.key](el, { onDone: (p) => finishGame(i, p), copy: copy.games, reduced, sound: sfx })).then((m) => { game = m; });
  setTimeout(() => sheet.querySelector('button, input')?.focus({ preventScroll: true }), 4 * U);
}
async function closeSheet() {
  const a = anim(sheet, [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 4 * U, easing: 'cubic-bezier(.7,0,.2,1)' });
  if (a) await a.finished.catch(() => {});
  sheet.hidden = true; game?.destroy?.(); game = null;
  rows[sheetFor]?.querySelector('.go')?.focus({ preventScroll: true });
}
$('#sheetX').onclick = closeSheet;
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });

let busy = false;
async function finishGame(i, p) {
  const st = STOPS[i], first = !S.r[st.key];
  S.r[st.key] = p; persist();
  await closeSheet();
  if (!S.mixed) theme(STOPS[i]); // results land in their own stop's world
  placeResult(st.key, p, { animate: true });
  syncRows(); progress(true);
  if (!first || busy) return;
  busy = true;
  await later(14 * U);
  busy = false;
  if (doneCount() === 3 && !S.mixed) return explode();
  const next = STOPS.findIndex((s) => !S.r[s.key]);
  if (next >= 0 && !S.mixed) setOpen(next);
}
function progress(animate) { roll($('#prog'), `${doneCount()}/3`, { instant: !animate, sound: animate }); }

// ------------------------------------------------------------------ the burst -> MIX
async function explode({ quiet = false } = {}) {
  S.mixed = true; persist();
  const r = pass.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height * .42;
  sfx.boom();
  bg.explode(cx, cy);
  if (!reduced) {
    anim($('#flash'), [{ opacity: 0 }, { opacity: .92, offset: .06 }, { opacity: 0 }], { duration: 8 * U, easing: 'cubic-bezier(.2,.8,.2,1)' });
    wrap.animate([0, -9, 8, -6, 4, -2, 0].map((x, k) => ({ transform: `translate(${x}px,${k % 2 ? 3 : -3}px) rotate(${x * .12}deg)` })), { duration: 4 * U, easing: 'linear' });
    $('#date').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.34)', color: 'var(--tint)', offset: .2 }, { transform: 'scale(.97)', offset: .62 }, { transform: 'scale(1)' }], { duration: 8 * U, easing: 'cubic-bezier(.2,.8,.2,1)' });
    const c = { x: cx, y: r.top + r.height / 2 };
    [$('#rDrink .glass'), ...document.querySelectorAll('#rDump .dp'), $('#rReceipt')].filter(Boolean).forEach((el, k) => {
      const b = el.getBoundingClientRect(), dx = b.left + b.width / 2 - c.x, dy = b.top + b.height / 2 - c.y, d = Math.hypot(dx, dy) || 1, f = 70 + (k % 3) * 24;
      el.animate([{ transform: 'none' }, { transform: `translate(${dx / d * f}px,${dy / d * f - 30}px) rotate(${(k % 2 ? 1 : -1) * (14 + k * 4)}deg)`, offset: .2, easing: 'cubic-bezier(.3,1.4,.4,1)' }, { transform: 'none' }], { duration: 10 * U, easing: 'cubic-bezier(.2,.9,.2,1)' });
    });
  }
  await later(2 * U);
  theme(MIX);
  await later(6 * U);
  setOpen(-1);
  pass.classList.add('is-final'); $('#final').setAttribute('aria-hidden', 'false');
  syncFinal();
  if (!quiet) setTimeout(() => $('#save').focus({ preventScroll: true }), 4 * U);
}
function syncFinal() {
  const f = $('#final'); f.inert = !pass.classList.contains('is-final');
  $('#save span').textContent = S.saved ? copy.final.view : copy.final.save;
  $('#pno').textContent = S.saved ? copy.pass.no(DEMO.length + 1) : '';
}

// ------------------------------------------------------------------ save + wall
$('#save').onclick = () => {
  if (S.saved) return showWall();
  pass.classList.add('naming');
  const nm = $('#nm'); nm.value = S.name || '';
  setTimeout(() => nm.focus({ preventScroll: true }), 3 * U);
};
$('#nameForm').onsubmit = (e) => {
  e.preventDefault();
  const v = $('#nm').value.trim().replace(/\s+/g, ' ');
  if (!v) { $('#nm').focus(); return; }
  S.name = v.slice(0, 16); S.saved = true; persist();
  pass.classList.remove('naming'); syncFinal();
  roll($('#pno'), copy.pass.no(DEMO.length + 1), { sound: true });
  setTimeout(showWall, reduced ? 0 : 6 * U);
};

const posterBg = (gid) => {
  const g = GRADIENTS.find((x) => x.id === gid) || GRADIENTS[0], c = g.colors;
  return `radial-gradient(62% 50% at 18% 16%,${c[0]}cc,transparent 72%),radial-gradient(70% 60% at 92% 70%,${c[1]}bb,transparent 70%),radial-gradient(60% 46% at 30% 104%,${c[2]}aa,transparent 70%),radial-gradient(40% 36% at 80% 6%,${c[3]}88,transparent 70%),${g.bg}`;
};
function frameEl(e, n, me) {
  const k = e.karaoke;
  const f = html(`<article class="frame${me ? ' me' : ''}">
    <div class="poster">
      <div class="bgc" style="background:${posterBg(e.grad)}"></div>
      <div class="res r-receipt"></div>
      <div class="mp">
        <div class="mk">${esc(copy.pass.kicker)}</div>
        <div class="mn">${esc(e.name)}</div>
        <div class="ms">${esc(k.song)}</div>
        <div class="mr">16:00 Office<br>18:00 Såjja<br>Late&nbsp;&nbsp;Camping</div>
      </div>
      <div class="res r-dump"></div>
      <div class="res r-drink"></div>
    </div>
    <div class="edge"><span><b>${String(n).padStart(2, '0')}</b> &#9656; ${esc(e.name)}</span><span>09.12</span></div>
    ${me ? `<svg class="mark" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M58 4 C86 4 99 26 97 54 C95 84 72 98 46 97 C18 96 3 76 3 50 C3 22 22 3 52 4 C64 4 72 7 76 10"/></svg><span class="you">${copy.wall.you}</span>` : ''}
  </article>`);
  $('.r-receipt', f).appendChild(receiptEl(k, true));
  $('.r-drink', f).appendChild(drinkEl(e.drink, 240));
  dumplingEls({ coatings: e.dumplings.coatings.slice(0, 4) }, 120, false).forEach((d) => $('.r-dump', f).appendChild(d));
  return f;
}
function buildWall() {
  const grid = $('#grid'); grid.textContent = '';
  const me = S.saved && doneCount() === 3 ? { name: S.name, drink: S.r.drink, dumplings: S.r.dumplings, karaoke: S.r.karaoke, grad: 'mix' } : null;
  const all = [...(me ? [[me, DEMO.length + 1, true]] : []), ...DEMO.map((d, i) => [d, DEMO.length - i, false])];
  all.forEach(([e, n, m]) => grid.appendChild(frameEl(e, n, m)));
  $('#wallCount').textContent = copy.wall.count(all.length);
  $('#wallMeta').textContent = copy.wall.meta;
  return grid;
}
async function showWall() {
  const grid = buildWall();
  wall.hidden = false; wall.scrollTop = 0;
  anim(wall, [{ opacity: 0 }, { opacity: 1 }], { duration: 4 * U, easing: 'ease-out' });
  anim(wrap, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-4%) scale(.86)', opacity: 0 }], { duration: 5 * U, easing: 'cubic-bezier(.7,0,.2,1)' });
  anim($('.w-h', wall), [{ transform: 'translateY(30%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 6 * U, delay: U, easing: 'cubic-bezier(.2,.8,.2,1)' });
  anim($('.w-rule', wall), [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 6 * U, delay: 2 * U, easing: 'cubic-bezier(.7,0,.2,1)' });
  [...grid.children].forEach((f, i) => anim(f, [{ transform: 'translateY(24px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 5 * U, delay: 3 * U + i * U * .5, easing: 'cubic-bezier(.2,.8,.2,1)' }));
  const mark = $('.frame.me .mark path', grid);
  if (mark) {
    anim(mark, [{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], { duration: 6 * U, delay: 9 * U, easing: 'cubic-bezier(.6,0,.3,1)' });
    anim($('.frame.me .you', grid), [{ opacity: 0, transform: 'rotate(-8deg) translateY(6px)' }, { opacity: 1, transform: 'rotate(-8deg)' }], { duration: 3 * U, delay: 14 * U });
    anim($('.frame.me .poster', grid), [{ transform: 'scale(1.04)' }, { transform: 'scale(.985)', offset: .4 }, { transform: 'none' }], { duration: 4 * U, delay: 4 * U, easing: 'cubic-bezier(.2,.8,.2,1)' });
    setTimeout(() => sfx.stamp(), reduced ? 0 : 4 * U);
  }
  $('#wallBack').focus({ preventScroll: true });
}
async function hideWall() {
  const a = anim(wall, [{ opacity: 1 }, { opacity: 0 }], { duration: 3 * U, easing: 'ease-in' });
  anim(wrap, [{ transform: 'translateY(-4%) scale(.86)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 5 * U, easing: 'cubic-bezier(.2,.8,.2,1)' });
  if (a) await a.finished.catch(() => {});
  wall.hidden = true;
}
$('#wallBack').onclick = hideWall;
$('#toWall').onclick = showWall;

// ------------------------------------------------------------------ dev corner
$('#reset').onclick = () => { try { localStorage.removeItem(KEY); } catch { /* */ } location.reload(); };
$('#skip').onclick = async () => {
  if (S.mixed) return;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const fills = {
    drink: () => ({ name: pick(DRINK_NAMES), colors: [...SWATCHES].sort(() => Math.random() - .5).slice(0, 2 + (Math.random() < .5 ? 1 : 0)), shaken: Math.random() < .5, art: null }),
    dumplings: () => { const n = 3 + Math.floor(Math.random() * 3); return { count: n, coatings: coatingsFor(n) }; },
    karaoke: () => { const s = pick(SONGS), qn = 7 + Math.floor(Math.random() * 24); return { song: s[0], artist: s[1], queue: qn, eta: etaFor(qn) }; },
  };
  for (const st of STOPS) if (!S.r[st.key]) { S.r[st.key] = fills[st.key](); placeResult(st.key, S.r[st.key], { animate: true }); await later(3 * U); }
  persist(); syncRows(); progress(true);
  await later(10 * U);
  explode();
};

// ------------------------------------------------------------------ first paint (before the background is ready)
roll($('#date'), copy.pass.date, { delay: 2 * U, instant: false });
syncRows(); progress(false);
if (S.mixed) { pass.classList.add('is-final'); $('#final').setAttribute('aria-hidden', 'false'); setOpen(-1, { instant: true }); }
else setOpen(S.open < 0 ? 0 : S.open, { instant: true });
syncFinal();

// ------------------------------------------------------------------ background + pointer
const start = S.mixed ? MIX : STOPS[Math.max(0, S.open)];
document.documentElement.style.setProperty('--tint', start.tint);
bg = await mountBg($('#bg'), { gradient: start.grad, objects: start.set, density: .6, reduced, focus: $('#focus'),
  onReact: (k) => ({ pop: sfx.pop, disco: sfx.disco, lantern: sfx.swing, bubble: sfx.wobble, bubblePop: sfx.bubblePop, dumpling: sfx.squish, mic: sfx.squeal, bauble: sfx.jingle, coupe: sfx.clink, bugle: sfx.toot })[k]?.() });
curTheme = start.grad;
window.bg = bg;

const isUI = (t) => t.closest('[data-ui]') || !sheet.hidden || !wall.hidden;
addEventListener('pointerdown', (e) => { sfx.unlock(); if (isUI(e.target)) return; bg.hit(e.clientX, e.clientY); }, { passive: true });
if (matchMedia('(hover: hover)').matches) {
  let pend = null;
  addEventListener('pointermove', (e) => {
    if (pend) { pend = e; return; } pend = e;
    requestAnimationFrame(() => { const ev = pend; pend = null; document.body.style.cursor = !isUI(ev.target) && bg.pick(ev.clientX, ev.clientY) ? 'pointer' : ''; });
  }, { passive: true });
}

// ------------------------------------------------------------------ results need the WebGL context
STOPS.forEach((st) => S.r[st.key] && placeResult(st.key, S.r[st.key]));
if (q.has('wall')) showWall();
