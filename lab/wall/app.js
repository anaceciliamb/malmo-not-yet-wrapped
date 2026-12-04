// The wall page: a tight grid of passes. Hover (or hold) to hear their song, click (or tap) to turn one over.
import { wall, seedDemo, demoSongs, fakeEntry, deviceId, BG } from './wall.js';
import { drawPoster } from './poster.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const copy = {
  title: 'The wall',
  count: (n) => `${n} ${n === 1 ? 'pass' : 'passes'}`,
  hint: canHover ? 'Hover to listen. Click to turn over.' : 'Hold to listen. Tap to turn over.',
  add: 'Add mine', adding: 'Adding…', loading: 'Loading the wall',
  soundOff: 'Sound off', soundOn: 'Sound on', remove: 'Remove', reset: 'Reset demo',
};

const els = { scroll: $('#scroll'), grid: $('#grid'), count: $('#count'), add: $('#add'), sound: $('#sound'), hint: $('#tip'), reset: $('#reset') };
els.hint.textContent = copy.hint; els.add.querySelector('span').textContent = copy.add; els.reset.textContent = copy.reset; $('#title').textContent = copy.title;

let entries = [], cols = [], nCols = 0;
const cards = new Map(); // id → element
const me = deviceId();

// ---------- audio: one snippet at a time, ~5 s, faded in and out
const audio = { ctx: null, on: false, cur: null, bufs: new Map(), order: [] };
function unlock() {
  if (!audio.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; audio.ctx = new AC(); audio.out = audio.ctx.createGain(); audio.out.connect(audio.ctx.destination); audio.on = true; setSoundUi(); }
  if (audio.ctx.state === 'suspended') audio.ctx.resume();
}
function setSoundUi() { els.sound.setAttribute('aria-pressed', String(audio.on)); els.sound.querySelector('span').textContent = audio.on ? copy.soundOn : copy.soundOff; }
els.sound.addEventListener('click', (ev) => { ev.stopPropagation(); if (!audio.ctx) { unlock(); return; } audio.on = !audio.on; if (!audio.on) stopSnippet(); setSoundUi(); });
addEventListener('pointerdown', unlock, { capture: true }); addEventListener('keydown', unlock, { capture: true });

function buffer(url) {
  let p = audio.bufs.get(url);
  if (!p) {
    p = fetch(url).then((r) => r.arrayBuffer()).then((ab) => audio.ctx.decodeAudioData(ab));
    p.catch(() => audio.bufs.delete(url));
    audio.bufs.set(url, p); audio.order.push(url);
    while (audio.order.length > 10) audio.bufs.delete(audio.order.shift()); // keep memory in check
  }
  return p;
}
async function playSnippet(e, card) {
  if (!audio.ctx || !audio.on || !e.previewUrl) return;
  stopSnippet();
  const tok = {}; audio.cur = { tok, card }; card.classList.add('is-loading', 'is-playing');
  let buf; try { buf = await buffer(e.previewUrl); } catch { card.classList.remove('is-loading', 'is-playing'); return; }
  if (audio.cur?.tok !== tok) return;
  card.classList.remove('is-loading');
  const ac = audio.ctx, t = ac.currentTime + 0.02, src = ac.createBufferSource(), g = ac.createGain(), DUR = 5;
  src.buffer = buf; src.connect(g); g.connect(audio.out);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.45); g.gain.setValueAtTime(0.9, t + DUR - 1.1); g.gain.linearRampToValueAtTime(0, t + DUR);
  const off = Math.min(Math.max(0, buf.duration - DUR - 0.5), buf.duration * 0.33);
  src.start(t, off, DUR + 0.05);
  Object.assign(audio.cur, { src, g });
  src.onended = () => { if (audio.cur?.tok === tok) { card.classList.remove('is-playing'); audio.cur = null; } };
}
function stopSnippet() {
  const c = audio.cur; if (!c) return; audio.cur = null;
  c.card.classList.remove('is-playing', 'is-loading');
  if (c.src) { const t = audio.ctx.currentTime; c.g.gain.cancelScheduledValues(t); c.g.gain.setValueAtTime(c.g.gain.value, t); c.g.gain.linearRampToValueAtTime(0, t + 0.35); try { c.src.stop(t + 0.4); } catch { /* */ } }
}
function thump() { // the drop-in lands on a beat
  if (!audio.ctx || !audio.on) return;
  const ac = audio.ctx, t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
  o.connect(g); g.connect(audio.out); o.start(t); o.stop(t + 0.5);
  const n = ac.createBufferSource(), nb = ac.createBuffer(1, ac.sampleRate * 0.08, ac.sampleRate), d = nb.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  const hp = ac.createBiquadFilter(), ng = ac.createGain(); hp.type = 'highpass'; hp.frequency.value = 5000; ng.gain.value = 0.25;
  n.buffer = nb; n.connect(hp); hp.connect(ng); ng.connect(audio.out); n.start(t);
}

// ---------- cards
function makeCard(e) {
  const el = document.createElement('div');
  el.className = 'card'; el.tabIndex = 0; el.setAttribute('role', 'button'); el.dataset.id = e.id;
  el.style.setProperty('--c', e.color);
  el.setAttribute('aria-label', `${e.name ? e.name + ', ' : ''}${e.song}${e.artist ? ' by ' + e.artist : ''}`);
  el.innerHTML = `<div class="flip">
      <div class="face front"><img src="${esc(e.passPng)}" alt="" draggable="false" decoding="async" loading="lazy"></div>
      <div class="face back"></div>
    </div>
    <div class="np" aria-hidden="true"><i></i><i></i><i></i><span>${esc(e.song)}${e.artist ? ` · ${esc(e.artist)}` : ''}</span></div>`;
  if (e.by === me) {
    const rm = document.createElement('button'); rm.className = 'rm'; rm.type = 'button'; rm.textContent = copy.remove;
    rm.addEventListener('click', async (ev) => { ev.stopPropagation(); if (await wall.remove(e.id, me)) { stopSnippet(); await refresh(); } });
    el.querySelector('.back').appendChild(rm);
  }
  // listen: hover with a mouse, press-and-hold on touch
  let hoverT = 0, holdT = 0, held = false, sx = 0, sy = 0;
  el.addEventListener('pointerenter', (ev) => { if (ev.pointerType !== 'mouse') return; clearTimeout(hoverT); hoverT = setTimeout(() => playSnippet(e, el), 160); });
  el.addEventListener('pointerleave', (ev) => { if (ev.pointerType !== 'mouse') return; clearTimeout(hoverT); if (audio.cur?.card === el) stopSnippet(); });
  el.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse') return; held = false; sx = ev.clientX; sy = ev.clientY; clearTimeout(holdT);
    holdT = setTimeout(() => { held = true; el.classList.add('is-held'); playSnippet(e, el); }, 300);
  });
  el.addEventListener('pointermove', (ev) => { if (ev.pointerType !== 'mouse' && !held && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10) clearTimeout(holdT); });
  const release = () => { clearTimeout(holdT); if (held) { el.classList.remove('is-held'); if (audio.cur?.card === el) stopSnippet(); } };
  el.addEventListener('pointerup', release); el.addEventListener('pointercancel', () => { release(); held = false; });
  el.addEventListener('contextmenu', (ev) => ev.preventDefault());
  // turn over
  el.addEventListener('click', () => { if (held) { held = false; return; } flip(el, e); });
  el.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); flip(el, e); } });
  return el;
}
async function flip(el, e) {
  const to = !el.classList.contains('is-flipped');
  cards.forEach((c) => c !== el && c.classList.remove('is-flipped'));
  el.classList.toggle('is-flipped', to);
  const back = el.querySelector('.back');
  if (to && !back.querySelector('canvas')) {
    const w = Math.min(800, Math.round(el.offsetWidth * Math.min(2, devicePixelRatio || 1)));
    const cv = await drawPoster(e, Math.max(320, w)); back.prepend(cv);
  }
}

// ---------- layout: columns that drift apart a little as you scroll
function colCount() { const w = els.grid.clientWidth; return Math.max(2, Math.min(8, Math.round(w / 210))); }
function layout() {
  const n = colCount();
  if (n !== nCols) { els.grid.innerHTML = ''; cols = Array.from({ length: n }, (_, i) => { const c = document.createElement('div'); c.className = 'col'; c.style.setProperty('--i', i); els.grid.appendChild(c); return c; }); nCols = n; }
  entries.forEach((e, i) => { let el = cards.get(e.id); if (!el) { el = makeCard(e); cards.set(e.id, el); } cols[i % n].appendChild(el); });
  cards.forEach((el, id) => { if (!entries.some((e) => e.id === id)) { el.remove(); cards.delete(id); } });
  els.count.textContent = copy.count(entries.length);
}
const speeds = [0.0, 0.07, -0.03, 0.05, -0.05, 0.03, 0.08, -0.02];
let tNow = 0;
function frame(now) {
  tNow = now;
  if (!reduced) {
    const st = els.scroll.scrollTop;
    cols.forEach((c, i) => { const y = (i % 2 ? 28 : 0) - st * speeds[i % speeds.length] + Math.sin(now / 5200 + i * 1.7) * 5; c.style.transform = `translate3d(0,${y.toFixed(1)}px,0)`; });
  }
  aurora?.frame(now, 16, { x: 0, y: 0, sx: 0, sy: 0 });
  requestAnimationFrame(frame);
}
let resizeT = 0;
addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { aurora?.resize(); layout(); }, 120); });

async function refresh() { entries = await wall.list(); layout(); }

// ---------- add mine: the newest pass drops in at the top-left, everything else makes room
let adding = false;
async function addMine() {
  if (adding) return; adding = true; els.add.disabled = true; els.add.querySelector('span').textContent = copy.adding;
  try {
    const songs = await demoSongs(), song = songs[Math.floor(Math.random() * songs.length)];
    const e = await wall.add({ ...(await fakeEntry(song, entries.length + 1)), by: me });
    if (els.scroll.scrollTop > 10) { els.scroll.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }); await new Promise((r) => setTimeout(r, reduced ? 0 : 450)); }
    const before = new Map(); cards.forEach((el, id) => before.set(id, el.getBoundingClientRect()));
    entries = await wall.list(); layout();
    const el = cards.get(e.id);
    if (reduced) { el.animate([{ opacity: 0 }, { opacity: 1 }], 300); }
    else {
      cards.forEach((c, id) => {
        const a = before.get(id); if (!a || c === el) return; const b = c.getBoundingClientRect();
        const dx = a.left - b.left, dy = a.top - b.top; if (!dx && !dy) return;
        c.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 620, delay: 260, easing: 'cubic-bezier(.2,.9,.25,1.12)', fill: 'backwards' });
      });
      const land = 0.62, dur = 1100;
      el.animate([
        { transform: 'translateY(-115vh) rotate(-9deg) scale(1.12)', offset: 0, easing: 'cubic-bezier(.55,0,1,.45)' },
        { transform: 'translateY(0) rotate(1.5deg) scale(1.06,.94)', offset: land, easing: 'cubic-bezier(.2,.8,.3,1)' },
        { transform: 'translateY(-14px) rotate(-.6deg) scale(.99,1.02)', offset: 0.8, easing: 'cubic-bezier(.5,0,.5,1)' },
        { transform: 'none', offset: 1 },
      ], { duration: dur });
      setTimeout(() => {
        thump(); el.classList.add('is-new');
        els.grid.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(5px)' }, { transform: 'translateY(-2px)' }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
        setTimeout(() => el.classList.remove('is-new'), 1400);
      }, dur * land);
    }
  } finally { adding = false; els.add.disabled = false; els.add.querySelector('span').textContent = copy.add; }
}
els.add.addEventListener('click', addMine);
els.reset.addEventListener('click', async () => { stopSnippet(); await wall.clear(); cards.clear(); nCols = 0; entries = []; layout(); await boot(); });

// ---------- background
let aurora = null;
try {
  const { Aurora } = await import('../../js/aurora.js');
  aurora = new Aurora($('#aurora'), { reduced });
  aurora.set({ palette: ['#ff2fd0', '#3d5bff', '#7b2cff', '#3df2ff'], bg: BG, intensity: 0.55, spread: 0.2, scale: 1.1 });
} catch (err) { console.warn('aurora unavailable', err); }
requestAnimationFrame(frame);

async function boot() {
  const list = await wall.list();
  if (!list.length) {
    els.grid.setAttribute('aria-busy', 'true'); els.count.textContent = copy.loading;
    await seedDemo(24, (i, n) => { els.count.textContent = `${copy.loading} · ${i}/${n}`; });
    els.grid.removeAttribute('aria-busy');
  }
  await refresh();
}
await boot();
window.__wall = { wall, refresh, addMine, flip: (i = 0) => { const e = entries[i]; return flip(cards.get(e.id), e); }, play: (i = 0) => { unlock(); const e = entries[i]; return playSnippet(e, cards.get(e.id)); }, stop: stopSnippet, audio };
