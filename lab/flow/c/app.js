// Flow C, "Playground": one page, the glass pass over a background that is a toy.
// Accordion -> stub game -> result charm springs onto the pass -> all three: confetti of objects -> MIX -> save -> wall.
import mountBg from './bg.js';
import { copy } from './copy.js';
import { sfx } from './sfx.js';
import { GAMES, DEMOS, esc } from './games.js';

const STOPS = ['office', 'sajja', 'camping'];
const LOOK = {
  office: { gradient: 'ice', objects: 'office' },
  sajja: { gradient: 'lantern', objects: 'sajja' },
  camping: { gradient: 'afterglow', objects: 'camping' },
  mix: { gradient: { id: 'mix', name: 'Mix', colors: ['#c23dff', '#4a2cff', '#3df2ff', '#ffb43d'], bg: '#07060d', aurora: { mode: 1, scale: 1.6, intensity: .95, spread: .38, speed: 1 } }, objects: 'mix' },
};
const KEY = 'flowC.v1';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, el = document) => el.querySelector(s);

// ------------------------------------------------------------------ state
const fresh = () => ({ open: 'office', results: {}, exploded: false, name: '', saved: false });
let S = fresh();
try { S = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* ignore */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };
const doneCount = () => STOPS.filter((k) => S.results[k]).length;

// ------------------------------------------------------------------ fonts first (flag + receipt textures draw with them)
const fontsReady = Promise.race([
  Promise.all(['italic 60px "Instrument Serif"', '400 20px "Space Mono"', '700 20px "Space Mono"', '800 90px "Bricolage Grotesque"'].map((f) => document.fonts.load(f))),
  new Promise((r) => setTimeout(r, 2500)),
]);

// ------------------------------------------------------------------ static copy
document.title = copy.meta.title;
$('[data-k="kicker"]').textContent = copy.pass.kicker;
$('[data-k="date"]').textContent = copy.pass.date;
$('[data-k="day"]').textContent = copy.pass.day;
const pass = $('#pass'), acc = $('#acc'), foot = $('#foot'), stage = $('#stage'), hint = $('#hint');
hint.textContent = copy.pass.hint;
new ResizeObserver(() => document.documentElement.style.setProperty('--pw', pass.offsetWidth + 'px')).observe(pass);

// ------------------------------------------------------------------ accordion
acc.innerHTML = STOPS.map((k) => {
  const c = copy.stops[k];
  return `<section class="row" data-stop="${k}">
    <button type="button" class="row-h" id="h-${k}" aria-controls="b-${k}" aria-expanded="false">
      <span class="t">${c.time}</span><span class="n">${c.title}</span><span class="v">${c.venue}</span><span class="dot" aria-hidden="true"></span><span class="pm" aria-hidden="true"></span>
    </button>
    <div class="row-b" id="b-${k}" role="region" aria-labelledby="h-${k}"><div class="row-in"><div class="row-pad">
      <p class="info">${c.info}</p><p class="res" hidden></p>
      <button type="button" class="pill go" data-go="${k}">${c.btn}</button>
    </div></div></div>
  </section>`;
}).join('');
const rowOf = (k) => acc.querySelector(`[data-stop="${k}"]`);

const paintRows = () => {
  STOPS.forEach((k) => {
    const row = rowOf(k), r = S.results[k], open = S.open === k;
    row.classList.toggle('open', open); row.classList.toggle('done', !!r);
    row.querySelector('.row-h').setAttribute('aria-expanded', open);
    row.querySelector('.row-b').inert = !open;
    const res = row.querySelector('.res'); res.hidden = !r; if (r) res.textContent = copy.summary[k](r);
    const go = row.querySelector('.go'); go.textContent = r ? copy.pass.redo : copy.stops[k].btn; go.classList.toggle('ghost', !!r);
  });
  pass.classList.toggle('has-receipt', !!S.results.camping);
};

const paintFoot = (animate = false) => {
  const n = doneCount();
  if (!S.exploded) { foot.innerHTML = `<p class="prog" aria-live="polite">${copy.pass.progress(n)}</p>`; return; }
  const cls = animate ? 'reveal' : '';
  if (S.saved) {
    foot.innerHTML = `<div class="final"><p class="mine ${cls}">${esc(copy.pass.savedAs(S.name))}</p><button type="button" class="pill ${cls}" data-act="wall">${copy.pass.seeWall}</button></div>`;
  } else {
    foot.innerHTML = `<div class="final"><p class="mine ${cls}">${copy.pass.done}</p><button type="button" class="pill ${cls}" data-act="save">${copy.pass.save}</button></div>`;
  }
};

const setLook = (k, ms = 1200) => {
  const L = LOOK[S.exploded ? 'mix' : k];
  if (!bg) return;
  if ((bg.gradient.id || '') !== (L.gradient.id || L.gradient)) bg.setGradient(L.gradient, ms);
  if (bg.objects !== L.objects) bg.setObjects(L.objects);
};

acc.addEventListener('click', (e) => {
  const h = e.target.closest('.row-h'), go = e.target.closest('[data-go]');
  if (h) {
    const k = h.closest('.row').dataset.stop;
    S.open = S.open === k ? null : k; save(); paintRows(); sfx.tick();
    if (S.open) setLook(S.open);
  } else if (go) openGame(go.dataset.go);
});
foot.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.act === 'save') askName();
  if (b.dataset.act === 'wall') showWall();
});

// ------------------------------------------------------------------ name -> wall
const askName = () => {
  foot.innerHTML = `<form class="nameform final" novalidate>
    <label class="sr" for="nm">${copy.pass.nameLabel}</label>
    <input id="nm" name="nm" type="text" maxlength="18" autocomplete="given-name" placeholder="${copy.pass.namePh}" required>
    <button type="submit" class="pill" disabled>${copy.pass.add}</button></form>`;
  const f = $('form', foot), inp = $('input', f), btn = $('button', f);
  inp.addEventListener('input', () => { btn.disabled = !inp.value.trim(); });
  f.addEventListener('submit', (e) => {
    e.preventDefault(); const v = inp.value.trim(); if (!v) return;
    S.name = v; S.saved = true; save(); inp.blur(); paintFoot(); showWall(true);
  });
  setTimeout(() => inp.focus({ preventScroll: true }), 60);
};

// ------------------------------------------------------------------ stub game sheet
let sheet = null;
const openGame = (k) => {
  if (sheet) return;
  sfx.unlock();
  const missing = STOPS.filter((x) => !S.results[x]);
  if (!S.exploded && missing.length === 1 && missing[0] === k) bg?.prepareExplosion();
  const c = copy.stops[k];
  const el = document.createElement('div');
  el.className = 'sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', c.btn); el.dataset.ui = '';
  el.innerHTML = `<header><span class="k">${copy.stub.kicker} · ${c.time} ${c.title}</span><button type="button" class="x" aria-label="${copy.stub.close}"><i></i></button></header><div class="g"></div>`;
  document.body.appendChild(el);
  const prevFocus = document.activeElement;
  let cleanup = () => {};
  const close = (payload) => {
    if (!sheet) return; sheet = null;
    cleanup(); el.classList.remove('in'); removeEventListener('keydown', onKey);
    setTimeout(() => el.remove(), 650);
    prevFocus?.focus?.({ preventScroll: true });
    if (payload) setTimeout(() => gotResult(k, payload), reduced ? 0 : 380);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  addEventListener('keydown', onKey);
  $('.x', el).addEventListener('click', () => close());
  sheet = el;
  Promise.resolve(GAMES[k]($('.g', el), { onDone: (p) => close(p), sfx, reduced })).then((c2) => { cleanup = c2 || (() => {}); });
  requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add('in'); $('.g button, .g input', el)?.focus({ preventScroll: true }); }));
};

const gotResult = (k, payload) => {
  S.results[k] = payload; save();
  paintRows(); paintFoot();
  bg?.setCharm(k, payload, { arrive: true });
  if (!S.exploded && doneCount() === 3) setTimeout(explode, reduced ? 200 : 1500);
};

// ------------------------------------------------------------------ the explosion
const explode = () => {
  S.exploded = true; S.open = null; save(); paintRows();
  const r = pass.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const fl = $('#flash'); fl.style.setProperty('--fx', cx + 'px'); fl.style.setProperty('--fy', cy + 'px');
  fl.animate([{ opacity: 0 }, { opacity: reduced ? .35 : .9, offset: .12 }, { opacity: 0 }], { duration: reduced ? 500 : 900, easing: 'ease-out' });
  if (!reduced) pass.animate([
    { transform: 'translate(0,0) rotate(0)' }, { transform: 'translate(-7px,4px) rotate(-1.4deg) scale(1.03)' }, { transform: 'translate(6px,-5px) rotate(1.2deg)' },
    { transform: 'translate(-4px,3px) rotate(-.7deg)' }, { transform: 'translate(3px,-1px) rotate(.4deg)' }, { transform: 'translate(0,0) rotate(0)' },
  ], { duration: 650, easing: 'cubic-bezier(.2,.6,.3,1)' });
  sfx.boom();
  bg?.explode(cx, cy);
  setTimeout(() => setLook(null, 1600), reduced ? 0 : 350);
  setTimeout(() => paintFoot(true), reduced ? 0 : 900);
};

// ------------------------------------------------------------------ wall
const wall = $('#wall');
let snaps = null;
const cardHTML = (name, results, { you = false, img = null, r = 0 } = {}) => {
  const o = results.office, d = results.sajja, k = results.camping;
  return `<article class="card ${you ? 'you' : ''}" style="--r:${r}deg">
    <div class="mini"><div class="k"><span>${copy.pass.kicker}</span><b>${you ? copy.wall.you : ''}</b></div>
      <div class="nm">${esc(name)}</div><div class="sg">${esc(k?.song || '')}</div>
      <div class="rw"><div><b>16:00</b>${esc(o?.name || '')}</div><div><b>18:00</b>${d ? `${d.count} dumplings` : ''}</div><div><b>Late</b>No. ${String(k?.queue ?? '').padStart(2, '0')}</div></div>
      <i class="slot"></i></div>
    ${img ? `<img alt="" src="${img.url}" style="--l:${img.crop.l};--t:${img.crop.t};--w:${img.crop.w};--h:${img.crop.h}">` : ''}
  </article>`;
};
const showWall = async (justSaved = false) => {
  await fontsReady;
  if (!snaps) snaps = DEMOS.map((d) => bg.snapshot(d.results));
  const mine = bg.snapshot(S.results);
  const n = DEMOS.length + 1;
  wall.innerHTML = `<header class="wall-h"><div class="k">${copy.wall.kicker}</div><p class="cnt">${copy.wall.count(n)}</p>
      <h2 id="wall-title">${copy.wall.title}</h2><button type="button" class="pill ghost back">${copy.wall.back}</button></header>
    <div class="wall-row">${cardHTML(S.name, S.results, { you: true, img: mine, r: -1.5 })}${DEMOS.map((d, i) => cardHTML(d.name, d.results, { img: snaps[i], r: [1.2, -.8, 1.6, -1.2][i] })).join('')}</div>`;
  wall.hidden = false; stage.classList.add('away'); bg.charmsVisible(false);
  $('.back', wall).addEventListener('click', hideWall);
  const cards = [...wall.querySelectorAll('.card')];
  cards.forEach((c, i) => setTimeout(() => { c.classList.add('in'); if (i === 0 && justSaved) sfx.land(1); }, reduced ? 0 : 120 + (i === 0 ? 0 : 160 + i * 90)));
  $('.wall-row', wall).scrollLeft = 0;
  $('.back', wall).focus({ preventScroll: true });
};
const hideWall = () => {
  wall.hidden = true; wall.innerHTML = ''; stage.classList.remove('away'); bg.charmsVisible(true);
  Object.keys(S.results).forEach((k) => bg.pokeCharm(k));
};

// ------------------------------------------------------------------ dev corner
const resetBtn = $('#reset'), soundBtn = $('#sound');
resetBtn.textContent = copy.dev.reset;
resetBtn.addEventListener('click', () => { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } location.reload(); });
const paintSound = () => { soundBtn.textContent = sfx.on ? copy.dev.soundOn : copy.dev.soundOff; soundBtn.setAttribute('aria-pressed', sfx.on); };
soundBtn.addEventListener('click', () => { sfx.set(!sfx.on); paintSound(); });
paintSound();

// ------------------------------------------------------------------ hint: fades after the first poke
let hinted = false;
const dropHint = () => { if (hinted) return; hinted = true; hint.classList.add('gone'); };
setTimeout(dropHint, 12000);

// ------------------------------------------------------------------ boot
paintRows(); paintFoot();
let bg = null;
const L0 = LOOK[S.exploded ? 'mix' : (S.open || 'office')];
bg = await mountBg($('#bg'), {
  gradient: L0.gradient, objects: L0.objects, density: .62, reduced, focus: pass, overlay: $('#over'), sfx,
  onPoke: dropHint,
});
window.flowC = { bg, state: () => S, explode, showWall };
await fontsReady;
STOPS.forEach((k) => S.results[k] && bg.setCharm(k, S.results[k], { arrive: false }));
