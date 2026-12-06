// Flow D: one page, the glass pass over the living background.
// Accordion (one open, obvious) -> stub game -> the result lands IN the scene around the pass -> next row opens
// -> all three: explosion -> MIX -> name + personal line -> wall entry in localStorage -> ../../wall3/a/
import mountBg from './bg.js';
import { addPass, deck, deal, state } from '../../_shared/api.js';
import { copy, T, fill, bindCopy } from './copy.js';
import { sfx } from './sfx.js';
import { GAMES, SHEET_BG, esc } from './games.js';
import { fontsReady } from './elements.js';

const STEPS = ['drink', 'dumplings', 'karaoke'];
const MIX = { id: 'mix', name: 'Mix', colors: ['#c23dff', '#4a2cff', '#3df2ff', '#ffb43d'], bg: '#07060d', aurora: { mode: 1, scale: 1.6, intensity: .95, spread: .38, speed: 1 } };
const LOOK = {
  drink: { gradient: 'ice', objects: 'office' },
  dumplings: { gradient: 'lantern', objects: 'sajja' },
  karaoke: { gradient: 'afterglow', objects: 'camping' },
  mix: { gradient: MIX, objects: 'mix' },
};
const KEY = 'flowD.v1', WALL_KEY = 'malmo.wall.v1', WALL_URL = location.pathname.startsWith('/lab/') ? '../../wall3/a/' : '/wall';   // clean address on the site
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, el = document) => el.querySelector(s);

// ------------------------------------------------------------------ state
const fresh = () => ({ open: 'drink', look: 'drink', results: {}, exploded: false, name: '', line: null, saved: false, sent: false, id: null });
let S = fresh();
try { S = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* ignore */ }
// one pass per device: the id outlives a reset, so a redone pass replaces the old one on the wall
const PASS_ID = 'malmo.passId';
function passId() {
  try {
    let id = localStorage.getItem(PASS_ID);
    if (!id) { id = S.id || `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; localStorage.setItem(PASS_ID, id); }
    return id;
  } catch (e) { return S.id || `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; }
}
if (S.id) try { if (!localStorage.getItem(PASS_ID)) localStorage.setItem(PASS_ID, S.id); } catch (e) { /* ignore */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };
const doneCount = () => STEPS.filter((k) => S.results[k]).length;
const qs = new URLSearchParams(location.search);
const drinkStyle = 'martini';

// ------------------------------------------------------------------ static copy
document.title = copy.meta.title;
const pass = $('#pass'), acc = $('#acc'), foot = $('#foot'), hint = $('#hint');

// ------------------------------------------------------------------ accordion
const CHECK = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.6 6.3l2.2 2.2 4.6-4.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// the place's map link (copy stops.<k>.url; empty = none)
const mapLink = (k) => { const u = String(copy.stops[k].url || '').trim(); return /^https?:\/\//i.test(u) ? `<a class="map" href="${esc(u)}" target="_blank" rel="noopener noreferrer" data-ui>${T('pass.map')} <span aria-hidden="true">↗</span></a>` : ''; };
acc.innerHTML = STEPS.map((k, i) => {
  const c = copy.stops[k];
  return `<section class="row" data-step="${k}">
    <h3 class="row-hh"><button type="button" class="row-h" id="h-${k}" aria-controls="b-${k}" aria-expanded="false">
      <span class="tx"><span class="l1">${T(`stops.${k}.time`, 'b')}${T(`stops.${k}.title`)}${T(`stops.${k}.venue`, 'em')}</span><span class="l2"></span></span>
      <span class="chev" aria-hidden="true">${CHECK}</span>
    </button></h3>
    <div class="row-b" id="b-${k}" role="region" aria-labelledby="h-${k}"><div class="row-in"><div class="row-pad">
      ${T(`stops.${k}.info`, 'p', 'info')}${mapLink(k)}
      <button type="button" class="pill go" data-go="${k}"></button>
    </div></div></div>
  </section>`;
}).join('');
const rowOf = (k) => acc.querySelector(`[data-step="${k}"]`);

const paintRows = () => {
  STEPS.forEach((k) => {
    const row = rowOf(k), r = S.results[k], open = S.open === k;
    row.classList.toggle('open', open); row.classList.toggle('done', !!r);
    row.querySelector('.row-h').setAttribute('aria-expanded', open);
    row.querySelector('.row-b').inert = !open;
    const l2 = row.querySelector('.l2');
    if (r) { l2.innerHTML = summary(k, r); delete l2.dataset.copy; delete l2.dataset.ceBound; l2.removeAttribute('contenteditable'); l2.classList.remove('ce'); }
    else if (l2.dataset.copy !== 'pass.todo') { l2.innerHTML = ''; l2.dataset.copy = 'pass.todo'; }
    l2.classList.toggle('res', !!r);
    const go = row.querySelector('.go'), want = r ? 'redo' : 'go';
    if (go.dataset.mode !== want) { go.dataset.mode = want; go.innerHTML = r ? T('pass.redo') : `${T(`stops.${k}.btn`)}<span class="arr" aria-hidden="true">→</span>`; }
    go.classList.toggle('ghost', !!r);
  });
  bindCopy(acc);
};
// the result on the closed row, in the same mono as "To do"
const summary = (k, r) => {
  const S_ = copy.summary;
  if (k === 'drink') return esc(fill(S_.drink, { name: r.name, how: r.shaken ? S_.shaken : S_.layered }) || r.name);
  if (k === 'dumplings') { const n = r.count | 0; return esc(fill(n === 1 ? (S_.dumpling || S_.dumplings) : S_.dumplings, { count: n }) || String(n)); }
  return esc(fill(S_.karaoke, { song: r.song, artist: r.artist }) || r.song);
};

const setLook = (k, ms = 1200) => {
  if (!bg) return;
  const L = LOOK[S.exploded ? 'mix' : k];
  const id = typeof L.gradient === 'string' ? L.gradient : L.gradient.id;
  if (bg.gradient.id !== id) bg.setGradient(L.gradient, ms);
  if (bg.objects !== L.objects) bg.setObjects(L.objects);
};

acc.addEventListener('click', (e) => {
  const h = e.target.closest('.row-h'), go = e.target.closest('[data-go]');
  if (h) {
    const k = h.closest('.row').dataset.step;
    S.open = S.open === k ? null : k; if (S.open) S.look = S.open; save(); paintRows(); sfx.tick();
    if (S.open) setLook(S.open);
  } else if (go) openGame(go.dataset.go);
});

// ------------------------------------------------------------------ the personal line
const pool = (which) => {
  const r = S.results, vars = { drink: r.drink?.name, n: r.dumplings?.count, more: r.dumplings ? r.dumplings.count + 2 : null, song: r.karaoke?.song, artist: r.karaoke?.artist };
  const src = copy.lines[which], list = typeof src === 'string' ? src.split('\n') : Object.values(src || {});
  return list.map((l) => String(l).trim()).filter(Boolean).map((key) => ({ key, value: fill(key, vars) })).filter((o) => o.value && o.value.length <= 30);
};
// dealt across everyone: random, and nobody gets a line someone already has until all have been used
deck('name');
const pickLine = () => { const o = deal('name', pool('first')); return [o ? o.value : '']; };

// ------------------------------------------------------------------ footer: save (locked until the finale) -> name -> the wall
const paintFoot = (animate = false) => {
  const cls = animate ? 'reveal' : '';
  foot.classList.toggle('big', S.exploded); pass.classList.toggle('fin', S.exploded);
  if (S.exploded && S.saved) {
    foot.innerHTML = `<div class="final"><p class="nm ${cls}">${esc(S.name)}</p><p class="ln ${cls}">${esc(S.line[0])}</p>
      <div class="acts ${cls}"><a class="pill" href="${WALL_URL}">${T('pass.seeWall')}<span class="arr" aria-hidden="true">→</span></a><button type="button" class="pill ghost" data-act="edit">${T('pass.edit')}</button></div></div>`;
  } else {
    // the save button is always there; locked (but tappable, for the nudge) until the finale
    const on = S.exploded;
    foot.innerHTML = `<div class="final">
      <div class="save-row ${cls}"><button type="button" class="pill${on ? '' : ' off'}" data-act="save" aria-disabled="${!on}">${T('pass.save')}<span class="arr" aria-hidden="true">→</span></button>
      <p class="lock" aria-live="polite"></p></div></div>`;
  }
  bindCopy(foot);
};
let lockT = 0;
const nudge = () => {
  const n = doneCount(), el = $('.lock', foot); if (!el || n > 2) return;
  el.dataset.copy = `pass.locked${n}`; delete el.dataset.ceBound; bindCopy(foot);
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show'); sfx.tick();
  clearTimeout(lockT); lockT = setTimeout(() => el.classList.remove('show'), 2600);
};
// (unused: the karaoke ticket now floats in the scene, see ticket3d.js; kept for reference)
const ticketHTML = (cls) => {
  const k = S.results.karaoke; if (!k) return '';
  return `<div class="tk ${cls}" role="button" tabindex="0" data-act="play" aria-label="${esc(`${k.song}, ${k.artist}`)}">
    <p class="tk-k">${T('ticket.head')}${T('ticket.date')}</p>
    <p class="tk-s">${esc(k.song)}</p><p class="tk-a">${esc(k.artist)}</p>
    <div class="tk-f">${k.line ? `<p class="tk-l">${esc(k.line)}</p>` : T('ticket.line', 'p', 'tk-l')}<span class="tk-p" aria-hidden="true"><i></i><i></i><i></i></span></div></div>`;
};
foot.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.tk')) { e.preventDefault(); playSnippet(); } });
foot.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  if (b.dataset.act === 'play') { playSnippet(); return; }
  if (b.dataset.act === 'save' && b.getAttribute('aria-disabled') === 'true') { nudge(); return; }
  if (b.dataset.act === 'save' || b.dataset.act === 'edit') openHang();
});
// ------------------------------------------------------------------ the name card: drops in on a stem like a pass on the wall
// Opens only from the foot's save/edit button.
let hang = null;
const openHang = () => {
  if (hang || sheet) return;
  const k = S.results.karaoke, cols = [...(S.results.drink?.colors || []), ...MIX.colors].slice(0, 4);
  const el = hang = document.createElement('div');
  el.className = 'hang'; el.dataset.ui = '';
  el.style.setProperty('--c1', `${cols[0]}88`);
  el.innerHTML = `<div class="hang-dim"></div>
    <form class="hang-card" role="dialog" aria-modal="true" aria-labelledby="hang-k" novalidate>
      <i class="hang-hook" aria-hidden="true"></i>
      <div class="hang-glass">
        ${T('pass.hangKicker', 'p', 'hang-k').replace('<p ', '<p id="hang-k" ')}
        <label class="sr" for="hang-nm">${esc(copy.pass.nameLabel)}</label>
        <input id="hang-nm" class="hang-nm" type="text" maxlength="18" autocomplete="given-name" autocapitalize="words" spellcheck="false" enterkeyhint="done" placeholder="${esc(copy.pass.namePh)}" value="${esc(S.name)}" required>
        <span class="hang-nm hang-measure" aria-hidden="true"></span>
        ${k?.song ? `<p class="hang-tk">${esc(k.song)}${k.artist ? ` · ${esc(k.artist)}` : ''}</p>` : ''}
        <i class="hang-chip" style="--g:linear-gradient(90deg,${cols.map(esc).join(',')})" aria-hidden="true"></i>
      </div>
      <div class="hang-acts">
        <button type="submit" class="pill" ${S.name ? '' : 'disabled'}>${T('pass.hang')}<span class="arr" aria-hidden="true">→</span></button>
        <button type="button" class="hang-later" data-act="later">${T('pass.later')}</button>
      </div>
    </form>`;
  document.body.appendChild(el); bindCopy(el);
  pass.classList.add('behind');
  const f = $('form', el), inp = $('#hang-nm', el), btn = $('button[type=submit]', f), meas = $('.hang-measure', el);
  // long names shrink to fit the card
  const fit = () => {
    inp.style.fontSize = ''; const max = parseFloat(getComputedStyle(inp).fontSize);
    meas.textContent = inp.value || inp.placeholder; meas.style.fontSize = max + 'px';
    const w = meas.getBoundingClientRect().width, room = inp.clientWidth - 6;
    if (w > room) inp.style.fontSize = Math.max(24, max * room / w) + 'px';
  };
  const close = (to) => {
    if (hang !== el) return;
    hang = null; removeEventListener('keydown', onKey);
    if (to !== 'hung') pass.classList.remove('behind');
    el.classList.add(to === 'hung' ? 'hung' : 'out');
    setTimeout(() => el.remove(), reduced ? 0 : 520);
    if (to !== 'hung') $('[data-act=save], [data-act=edit]', foot)?.focus({ preventScroll: true });
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  addEventListener('keydown', onKey);
  el.addEventListener('click', (e) => { if (e.target.closest('[data-act=later]')) close(); });
  inp.addEventListener('input', () => { btn.disabled = !inp.value.trim(); fit(); });
  f.addEventListener('submit', (e) => {
    e.preventDefault(); const v = inp.value.trim(); if (!v) return;
    // the personal line is dealt here, unseen: it is a surprise on the finished pass
    if (!S.line) S.line = pickLine();
    S.name = v; S.saved = true; save(); inp.blur();
    storeEntry(); close('hung');
    setTimeout(handOff, reduced ? 0 : 380);
  });
  document.fonts?.ready.then(fit); fit();
  sfx.tick?.();
  setTimeout(() => inp.focus({ preventScroll: true }), reduced ? 0 : 700);
};
// straight to the wall: the pass lifts away (results drop out of the scene) and the wall opens with this pass first
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); }); // back from the wall: no faded page
const handOff = () => {
  const url = `${WALL_URL}?new=${encodeURIComponent(S.id)}`;
  sfx.land(1);
  if (reduced) { location.href = url; return; }
  try { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = WALL_URL; document.head.appendChild(l); } catch (e) { /* ignore */ }
  bg?.resultsVisible(false); bg?.burst();
  pass.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(2%) scale(.97)', opacity: 1, offset: .25 },
    { transform: 'translateY(-70vh) scale(.82) rotate(-3deg)', opacity: 0 }], { duration: 620, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
  document.body.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: 420, fill: 'forwards' });
  setTimeout(() => { location.href = url; }, 640);
};
const storeEntry = () => {
  if (!S.id) { S.id = passId(); save(); }
  const d = S.results.drink;
  const entry = {
    id: S.id, name: S.name, line: S.line.slice(0, 1),
    drink: d, dumplings: S.results.dumplings, karaoke: S.results.karaoke,
    gradient: { id: 'pass', colors: [...(d?.colors || []), ...MIX.colors].slice(0, 4), bg: MIX.bg },
    drinkStyle, at: new Date().toISOString(),
  };
  try {
    const list = JSON.parse(localStorage.getItem(WALL_KEY) || '[]').filter((x) => x && x.id !== entry.id);
    list.push(entry); localStorage.setItem(WALL_KEY, JSON.stringify(list));
  } catch (e) { /* ignore */ }
  // everyone's wall (keepalive: it lands even as the page moves on); remembered once it lands
  addPass(entry).then((ok) => {
    if (!ok) return;
    S.sent = true; S.at = entry.at; save();
    try { const l = JSON.parse(localStorage.getItem(WALL_KEY) || '[]'); l.forEach((x) => { if (x && x.id === entry.id) x.sent = true; }); localStorage.setItem(WALL_KEY, JSON.stringify(l)); } catch (e) { /* ignore */ }
  });
};

// ------------------------------------------------------------------ game sheet (full screen over the pass)
// While a game is open the bg stops rendering and hides (one live WebGL context at a time on iPhone);
// on close the game is destroyed (its context released) before the bg comes back.
let sheet = null;
const openGame = (k) => {
  if (sheet) return;
  sfx.unlock();
  const missing = STEPS.filter((x) => !S.results[x]);
  if (!S.exploded && missing.length === 1 && missing[0] === k) bg?.prepareExplosion();
  const c = copy.stops[k];
  const el = document.createElement('div');
  el.className = 'sheet sheet--game'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', c.btn); el.dataset.ui = ''; el.dataset.k = k;
  if (SHEET_BG[k]) el.style.background = SHEET_BG[k];
  el.innerHTML = `<div class="g"></div><header><span class="k">${T('stub.kicker')} · ${T(`stops.${k}.time`)} ${T(`stops.${k}.title`)}</span><button type="button" class="x" aria-label="${esc(copy.stub.close)}"><i></i></button></header>`;
  document.body.appendChild(el); bindCopy(el);
  const prevFocus = document.activeElement;
  let cleanup = null, done = false, pauseT = 0;
  const close = (payload) => {
    if (sheet !== el) return; sheet = null;
    clearTimeout(pauseT); removeEventListener('keydown', onKey);
    try { cleanup?.(); } catch (e) { console.warn('[flowD] game cleanup', e); }
    done = true;
    bg?.pause(false); paintSound();
    el.classList.remove('in');
    setTimeout(() => el.remove(), reduced ? 50 : 650);
    if (payload) gotResult(k, payload);
    else prevFocus?.focus?.({ preventScroll: true });
  };
  let held = null;   // a finished result waiting out its outro: closing early still keeps it
  const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) close(held); };
  addEventListener('keydown', onKey);
  $('.x', el).addEventListener('click', () => close(held));
  sheet = el;
  const host = $('.g', el);
  // the game's outro (drink name / dumpling count + the stop) stays up long enough to read; a tap moves on
  const HOLD = { drink: 2800, dumplings: 3200 };
  const onDone = (p) => {
    const h = reduced ? 0 : HOLD[k] || 0; held = p;
    if (!h) { close(p); return; }
    const go = () => { clearTimeout(t); el.removeEventListener('pointerdown', go, true); close(p); };
    const t = setTimeout(go, h);
    setTimeout(() => el.addEventListener('pointerdown', go, true), 600);
  };
  Promise.resolve(GAMES[k](host, { onDone, sfx, reduced, closed: () => sheet !== el }))
    .then((fn) => { if (done) fn?.(); else cleanup = fn || null; })
    .catch((e) => { console.warn('[flowD] game failed', e); close(); })
    .finally(() => { if (host.classList.contains('stub')) { el.classList.remove('sheet--game'); el.style.background = ''; } });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.classList.add('in');
    // once the sheet covers the page, stop the bg
    pauseT = setTimeout(() => { if (sheet === el) bg?.pause(true); }, reduced ? 0 : 620);
    $('.x', el).focus({ preventScroll: true });
  }));
};

let ticketOut = false;   // the karaoke ticket is in the scene
const gotResult = (k, payload) => {
  S.results[k] = payload;
  // open the next unfinished step (in order, wrapping); nothing left -> all closed
  const i = STEPS.indexOf(k), next = [...STEPS.slice(i + 1), ...STEPS.slice(0, i)].find((x) => !S.results[x]) || null;
  S.open = next; if (next) S.look = next;
  save(); paintRows(); paintFoot();
  if (next) { setLook(next); rowOf(next).querySelector('.row-h').focus({ preventScroll: true }); }
  // the ticket arrives right away, unless karaoke is the last stop: then it lands with the explosion
  const now = k !== 'karaoke' || S.exploded || doneCount() < 3;
  if (k === 'karaoke') ticketOut = now;
  if (now) setTimeout(() => bg?.setResult(k, payload, { arrive: true }), reduced ? 0 : 420);
  if (!S.exploded && doneCount() === 3) setTimeout(explode, reduced ? 200 : 1900);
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
  if (!ticketOut) { ticketOut = true; setTimeout(() => S.results.karaoke && bg?.setResult('karaoke', S.results.karaoke, { arrive: true }), reduced ? 0 : 650); }
  setTimeout(() => paintFoot(true), reduced ? 0 : 900);
};

// ------------------------------------------------------------------ song snippet when the mic is tapped
let audio = null, audioT = 0;
const playSnippet = () => {
  const p = S.results.karaoke?.preview; if (!p || !sfx.on) return false;
  clearTimeout(audioT);
  if (!audio || audio.dataset.src !== p) {
    audio?.pause(); audio = new Audio(p); audio.dataset.src = p; audio.volume = .55;
    const on = (v) => () => $('.tk', foot)?.classList.toggle('is-playing', v);
    audio.addEventListener('play', on(true)); audio.addEventListener('pause', on(false)); audio.addEventListener('ended', on(false));
  }
  if (!audio.paused) { audio.pause(); return true; }
  audio.currentTime = 6; audio.play().catch(() => {});
  audioT = setTimeout(() => audio?.pause(), 7000);
  return true;
};

// ------------------------------------------------------------------ dev corner
const resetBtn = $('#reset'), soundBtn = $('#sound');
resetBtn.dataset.copy = 'dev.reset';
// testing only: the live site (clean addresses) has no reset
if (!location.pathname.startsWith('/lab/')) resetBtn.hidden = true;
// dev reset: this pass, plus the wheel's own memory of this device's spin (it keeps it so a reload can't re-spin)
// start over: this pass, its copy in the wall's memory, and the wheel's memory of this device's spin
// (the pass id stays: one pass per device)
const startOver = () => {
  try {
    localStorage.removeItem(KEY);
    if (S.id) { const l = JSON.parse(localStorage.getItem(WALL_KEY) || '[]').filter((x) => x && x.id !== S.id); localStorage.setItem(WALL_KEY, JSON.stringify(l)); }
  } catch (e) { /* ignore */ }
  import('../../karaoke/roulette.js').then((m) => m.resetLocal?.()).catch(() => {}).finally(() => location.reload());
};
resetBtn.addEventListener('click', startOver);
const paintSound = () => { soundBtn.innerHTML = T(sfx.on ? 'dev.soundOn' : 'dev.soundOff'); bindCopy(soundBtn); soundBtn.setAttribute('aria-pressed', sfx.on); };
soundBtn.addEventListener('click', () => { sfx.set(!sfx.on); if (!sfx.on) audio?.pause(); paintSound(); });
paintSound();

// ------------------------------------------------------------------ hint: fades after the first poke
let hinted = false;
const dropHint = () => { if (hinted) return; hinted = true; hint.classList.add('gone'); };
setTimeout(dropHint, 12000);

// ------------------------------------------------------------------ boot
bindCopy(document);
paintRows(); paintFoot();
// a pass saved while passes were paused (or whose send didn't land): send it now
// taken off the wall in the admin: this device starts over. Checked against the uncached wall on load and
// whenever the page comes back into view (a phone returning to an open tab doesn't reload), never in the
// first half minute after a save (a fresh pass may not be listed yet).
let checking = false;
const checkRemoved = () => {
  if (checking || !S.saved || !S.sent || Date.now() - Date.parse(S.at || 0) < 30e3) return;
  checking = true;
  state({ fresh: true }).then((st) => {
    checking = false;
    if (S.saved && Array.isArray(st?.wall) && !st.wall.some((e) => e.id === S.id)) startOver();
  });
};
checkRemoved();
addEventListener('pageshow', (e) => { if (e.persisted) checkRemoved(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkRemoved(); });
if (S.saved && !S.sent && S.name && S.line) storeEntry();
let bg = null;
// the stage scrolls on short screens: keep the bg's pass rect (aurora bloom, results around it) in step
$('#stage').addEventListener('scroll', () => bg?.track(), { passive: true });
await fontsReady();
const L0 = LOOK[S.exploded ? 'mix' : (S.open || S.look || 'drink')];
bg = await mountBg($('#bg'), {
  gradient: L0.gradient, objects: L0.objects, density: .62, reduced, focus: pass, overlay: $('#over'), sfx, drinkStyle,
  onPoke: dropHint, onResult: (kind) => (kind === 'karaoke' ? playSnippet() : false),
  ticket: () => ({ head: copy.ticket.head, date: copy.ticket.date, line: copy.ticket.line }),
});
window.flowD = { bg, state: () => S, explode, get audio() { return audio; } };
ticketOut = !!S.results.karaoke && (S.exploded || doneCount() < 3);
STEPS.forEach((k) => S.results[k] && (k !== 'karaoke' || ticketOut) && bg.setResult(k, S.results[k], { arrive: false }));

// ------------------------------------------------------------------ warm the games while the page sits idle
// fetch + parse (not run) every stop's game, so opening one is instant
(window.requestIdleCallback || ((f) => setTimeout(f, 1200)))(() => {
  const add = (href, rel, as) => { const l = document.createElement('link'); l.rel = rel; l.href = new URL(href, import.meta.url).href; if (as) l.as = as; document.head.appendChild(l); };
  ['../../games/drink/game.js', '../../games/dumpling/game.js', '../../games/dumpling/coatings.js',
    '../../karaoke/roulette.js', '../../karaoke/kit.js', '../../karaoke/scene.js'].forEach((m) => add(m, 'modulepreload'));
  ['../../karaoke/booth.css', '../../karaoke/roulette-wheel.css'].forEach((c) => add(c, 'preload', 'style'));
}, { timeout: 4000 });
// a song added on this phone whose send didn't land: send it again (only once the karaoke stop is done)
if (S.results.karaoke) setTimeout(() => import('../../karaoke/roulette.js').then((m) => m.pool?.list()).catch(() => {}), 5000);
