// The pass, v2 — shared kit for the five executions.
// One pass per person (saved on this device): a colour, a hand-signed name, and what they made in the three games.
// Choosing the colour also repaints the moving background. The canonical card is drawn on a canvas and exports as PNG.
import { Aurora } from '../../../js/aurora.js';
import { Sound } from '../../../js/audio.js';

export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = (t) => 1 - Math.pow(1 - t, 3);

// ---------- frame loop + pointer
export const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => { ptr.x = (e.clientX / innerWidth) * 2 - 1; ptr.y = -((e.clientY / innerHeight) * 2 - 1); }, { passive: true });
const subs = new Set();
export const onFrame = (fn) => { subs.add(fn); return () => subs.delete(fn); };
let last = performance.now();
requestAnimationFrame(function tick(now) {
  const dt = Math.min(64, now - last); last = now; const k = 1 - Math.pow(0.002, dt / 1000);
  ptr.sx = lerp(ptr.sx, reduced ? 0 : ptr.x, k); ptr.sy = lerp(ptr.sy, reduced ? 0 : ptr.y, k);
  subs.forEach((f) => { try { f(now, dt); } catch (e) { console.error(e); subs.delete(f); } });
  requestAnimationFrame(tick);
});
export function tween(ms, fn, ez = ease) {
  const d = reduced ? Math.min(ms, 250) : ms, t0 = performance.now();
  return new Promise((res) => { const off = onFrame((now) => { const t = clamp((now - t0) / d); fn(ez(t)); if (t >= 1) { off(); res(); } }); });
}

// ---------- copy: facts every execution shares (pages spread this into their own copy object)
export const FACTS = {
  'brand': 'Malmö office', 'event': 'Christmas party', 'tagline': 'Because we can',
  'day': '09', 'month': '12', 'weekday': 'Wednesday', 'date.long': 'Wednesday 9 December', 'date.short': 'Wed 9 Dec',
  'stop.1.t': 'Pre-drinks', 'stop.1.p': 'the Office', 'stop.1.pp': 'Office', 'stop.1.w': '16:00', 'stop.1.x': '',
  'stop.2.t': 'Dinner', 'stop.2.p': 'Såjja', 'stop.2.pp': 'Såjja', 'stop.2.w': '18:00', 'stop.2.x': 'Asian fusion',
  'stop.3.t': 'Karaoke', 'stop.3.p': 'Camping', 'stop.3.pp': 'Camping', 'stop.3.w': 'Later', 'stop.3.x': '',
  'top3': 'Your top 3 of the night',
  'cd.d': 'days', 'cd.h': 'hours', 'cd.m': 'min', 'cd.s': 'sec', 'cd.in': 'Starts in', 'cd.now': 'Now!', 'cd.after': 'Wrapped',
  'fine.1': 'RSVPs closed 27 Nov. Reacted on Slack with chopsticks (food) + mic (karaoke)?', 'fine.2': "You're in.",
  'fine.3': 'Allergies or changes? Message the office manager.',
  'cal.add': 'Add to calendar', 'cal.google': 'Google Calendar',
  'cal.title': 'Malmö office Christmas party', 'cal.where': 'Malmö',
  'cal.desc': 'Malmö office Christmas party — Wednesday 9 December\n16:00 Pre-drinks @ the Office\n18:00 Dinner @ Såjja (Asian fusion)\nLater: Karaoke @ Camping\nBecause we can!',
  'pass': 'Pass', 'pass.no': 'No.', 'pass.year': 'MMXXVI', 'pass.signed': 'Signed', 'pass.sign': 'Sign here', 'pass.queue': 'In the queue',
  'pass.play': 'Play', 'pass.save': 'Save image', 'pass.resign': 'Sign again', 'pass.reset': 'Start over',
  'pick': 'Pick your colour', 'pick.done': 'Your colour',
  'empty.office': 'Your drink', 'empty.sajja': 'Your dumplings', 'empty.camping': 'Your song',
  'make.office': 'Mix your drink', 'make.sajja': 'Stack the dumplings', 'make.camping': 'Spin for a song',
  'k.office': 'The drink', 'k.sajja': 'The dumplings', 'k.camping': 'The song',
  'made.bugle': 'Bugle, blown', 'made.dumpling': 'Your dumpling', 'made.stack': 'Your tower', 'made.flick': 'Your rally',
  'made.pleats': '{n} pleats, by hand', 'made.sauces': '{n} sauces, spun', 'made.stacked': '{n} dumplings high', 'made.rally': '{n} in a row',
  'sign.h': 'Sign your name.', 'sign.clear': 'Clear', 'sign.cancel': 'Cancel', 'sign.done': 'Done',
  'game.office': '16:00 · Office', 'game.sajja': '18:00 · Såjja', 'game.camping': 'Later · Camping',
  'add': 'Add to pass', 'loading': 'Loading', 'back': 'Back',
  'sound.on': 'Sound on', 'sound.off': 'Sound off',
};
let COPY = { ...FACTS };
export const setCopy = (c) => { COPY = c; };
export function fill(root, copy = COPY) { root.querySelectorAll('[data-c]').forEach((el) => { const v = copy[el.dataset.c]; if (v != null) el.textContent = v; }); }
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- colours: pass ink + the background gradient it brings with it
export const COLORS = [
  { id: 'lime', name: 'Lime', c: '#c8ff3d', au: { palette: ['#c8ff3d', '#3df2ff', '#19d29a', '#7b2cff'], bg: '#050a07' } },
  { id: 'gold', name: 'Gold', c: '#ffc93d', au: { palette: ['#ffc93d', '#ff7a3d', '#c8ff3d', '#ff3b2f'], bg: '#0b0906' } },
  { id: 'tangerine', name: 'Tangerine', c: '#ff7a3d', au: { palette: ['#ff7a3d', '#ff3b2f', '#ffc93d', '#ff2fd0'], bg: '#110506' } },
  { id: 'pink', name: 'Hot pink', c: '#ff2fd0', au: { palette: ['#ff2fd0', '#7b2cff', '#ff4fd8', '#3d5bff'], bg: '#0b0412' } },
  { id: 'violet', name: 'Violet', c: '#7b2cff', on: '#f6f1ea', soft: '#b294ff', au: { palette: ['#7b2cff', '#3d5bff', '#ff2fd0', '#3df2ff'], bg: '#07061a' } },
  { id: 'ice', name: 'Ice', c: '#3df2ff', au: { palette: ['#3df2ff', '#3d5bff', '#c8ff3d', '#7b2cff'], bg: '#040a12' } },
];
const UNPRINTED = { id: null, name: '', c: '#f6f1ea', au: { palette: ['#c8ff3d', '#ff2fd0', '#3df2ff', '#7b2cff'], bg: '#07060d' } };
const BGC = '#0b0b0c';

// ---------- state (shared by all five executions on this device)
const KEY = 'malmo-v2-pass';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
const fresh = (o = {}) => ({ no: o.no || String(Math.floor(Math.random() * 900) + 100), color: o.color || null, sig: o.sig || null, made: o.made || {} });
export let state = fresh(load());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: memory only */ } };
const listeners = new Set();
export const on = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = (why, v) => listeners.forEach((f) => { try { f(why, v); } catch (e) { console.error(e); } });
export const V = ['office', 'sajja', 'camping'];
export const count = () => V.filter((v) => state.made[v]).length;
let preview = null;
export const colorOf = (id = preview || state.color) => COLORS.find((k) => k.id === id) || UNPRINTED;
export const pal = (id) => { const k = colorOf(id); return { id: k.id, name: k.name, c: k.c, on: k.on || BGC, soft: k.soft || k.c, au: k.au }; };
function paint() {
  const p = pal(), r = document.documentElement.style;
  r.setProperty('--pc', p.c); r.setProperty('--pon', p.on); r.setProperty('--psoft', p.soft);
  bg?.setGradient(p.id || 'none', 1400, p.au);
}
export function setColor(id) { state.color = id; preview = null; save(); paint(); emit('color', id); }
export function previewColor(id) { if (preview === id) return; preview = id; paint(); emit('preview', id); }
export function reset() { state = fresh({ no: state.no }); save(); paint(); emit('reset'); try { localStorage.removeItem('kb-roulette'); } catch { /* */ } }

// ---------- background: site/lab/pass/bg/bg.js when it exists, else the v1 aurora on its own
let bg = null;
export async function background({ objects = 'party', density = 1 } = {}) {
  const el = document.createElement('div'); el.className = 'bg'; el.setAttribute('aria-hidden', 'true'); document.body.prepend(el);
  const p = pal();
  try {
    const m = await import('../bg/bg.js');
    const G = m.GRADIENTS || {}, ids = Array.isArray(G) ? G.map((g) => g.id) : Object.keys(G);
    const gid = (id, i) => (ids.includes(id) ? id : ids[i] ?? id); // our colour ids, or the bg's own in the same order
    const api = await m.default(el, { gradient: gid(p.id, COLORS.findIndex((k) => k.id === p.id)), objects, density, reduced });
    bg = { ...api, setGradient: (id, ms) => api.setGradient?.(gid(id, COLORS.findIndex((k) => k.id === id)), ms) };
  } catch {
    const cv = document.createElement('canvas'); el.appendChild(cv);
    const a = new Aurora(cv, { reduced });
    if (a.gl) {
      const look = (au) => ({ ...au, intensity: 1.05, speed: 0.8, scale: 1.1, spread: 0.27, mode: 0, focus: [0.1, 0.04] });
      a.set(look(p.au)); a.cur = a.flatten(look(p.au));
      addEventListener('resize', () => a.resize()); onFrame((now, dt) => a.frame(now, dt, ptr));
    }
    bg = { setGradient: (id, ms, au) => a.gl && a.set({ ...au, intensity: 1.05 }), setObjects() {}, burst() {}, focus() {}, setPointer() {}, destroy() {}, aurora: a };
  }
  const grain = document.createElement('div'); grain.className = 'grain'; document.body.appendChild(grain);
  addEventListener('pointermove', (e) => bg?.setPointer?.(e.clientX / innerWidth, e.clientY / innerHeight), { passive: true });
  return bg;
}
export const getBg = () => bg;

// ---------- sound (games use it)
export const sound = new Sound();
export function soundToggle(btn) {
  const set = (v) => { sound.set(v); btn.textContent = COPY[v ? 'sound.on' : 'sound.off']; btn.setAttribute('aria-pressed', v); };
  set(false); btn.addEventListener('click', () => set(!sound.on));
}

// ---------- countdown to 16:00 Malmö time on 9 Dec (15:00 UTC)
export const START = Date.UTC(2026, 11, 9, 15, 0, 0), END = Date.UTC(2026, 11, 9, 23, 0, 0);
export function countdown(el, { labels = true } = {}) {
  el.classList.add('cd');
  const keys = ['d', 'h', 'm', 's'];
  el.innerHTML = keys.map((k) => `<span><b data-u="${k}">00</b>${labels ? `<i>${COPY['cd.' + k]}</i>` : ''}</span>`).join('');
  const b = Object.fromEntries(keys.map((k) => [k, el.querySelector(`[data-u="${k}"]`)]));
  const tick = () => {
    const now = Date.now();
    if (now >= START) { el.innerHTML = `<span><b>${COPY[now < END ? 'cd.now' : 'cd.after']}</b></span>`; return; }
    let s = Math.floor((START - now) / 1000);
    const v = { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
    keys.forEach((k) => (b[k].textContent = String(v[k]).padStart(2, '0')));
    setTimeout(tick, 1000 - (now % 1000));
  };
  tick();
}

// ---------- calendar (end time is a placeholder: the invite says "later")
const iso = (t) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
export function wireCalendar(root) {
  const e = (s) => s.replace(/[,;\\]/g, (m) => '\\' + m).replace(/\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//malmo-xmas//pass//EN', 'BEGIN:VEVENT', 'UID:malmo-xmas-2026@local', 'DTSTAMP:20261205T120000Z',
    `DTSTART:${iso(START)}`, `DTEND:${iso(END)}`, `SUMMARY:${e(COPY['cal.title'])}`, `DESCRIPTION:${e(COPY['cal.desc'])}`, `LOCATION:${e(COPY['cal.where'])}`,
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  root.querySelectorAll('[data-ics]').forEach((a) => { a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'malmo-christmas-party.ics'; });
  root.querySelectorAll('[data-gcal]').forEach((a) => {
    const q = new URLSearchParams({ action: 'TEMPLATE', text: COPY['cal.title'], dates: `${iso(START)}/${iso(END)}`, details: COPY['cal.desc'], location: COPY['cal.where'] });
    a.href = 'https://calendar.google.com/calendar/render?' + q; a.target = '_blank'; a.rel = 'noopener';
  });
}
export const top3HTML = ({ slots = false } = {}) => `<ol class="top3">${[1, 2, 3].map((i) => `<li${slots ? ` data-v="${V[i - 1]}"` : ''}><span class="n">${i}</span>
  <span><span class="t">${COPY[`stop.${i}.t`]}</span><span class="w">@ ${COPY[`stop.${i}.p`]}${COPY[`stop.${i}.x`] ? ` · ${COPY[`stop.${i}.x`]}` : ''}</span></span>
  <span class="h">${COPY[`stop.${i}.w`]}</span></li>`).join('')}</ol>`;
export const fineHTML = () => `<p class="fine">${esc(COPY['fine.1'])} <b>${esc(COPY['fine.2'])}</b> ${esc(COPY['fine.3'])}</p>`;
export const calHTML = () => `<a class="b" data-ics>${COPY['cal.add']}</a><a class="b o" data-gcal>${COPY['cal.google']}</a>`;

// ---------- swatches
export function swatches(el, { nameEl } = {}) {
  el.classList.add('sw'); el.setAttribute('role', 'radiogroup'); el.setAttribute('aria-label', COPY['pick']);
  el.innerHTML = COLORS.map((k, i) => `<button role="radio" data-id="${k.id}" style="--c:${k.c};--k:${i}" aria-label="${k.name}"></button>`).join('');
  const hover = matchMedia('(hover:hover)').matches;
  const ui = () => {
    [...el.children].forEach((b) => b.setAttribute('aria-checked', b.dataset.id === state.color ? 'true' : 'false'));
    el.classList.toggle('ask', !state.color);
    if (nameEl) nameEl.textContent = state.color ? colorOf(state.color).name : COPY['pick'];
  };
  el.addEventListener('pointerover', (e) => { const b = e.target.closest('button'); if (b && hover) { previewColor(b.dataset.id); if (nameEl) nameEl.textContent = colorOf(b.dataset.id).name; } });
  el.addEventListener('pointerleave', () => { if (hover) { previewColor(null); ui(); } });
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setColor(b.dataset.id); });
  on(ui); ui();
  return { nudge() { el.classList.remove('ask'); void el.offsetWidth; el.classList.add('ask'); } };
}

// ---------- art: each picture redrawn in the pass colour, posterised like a one-colour screenprint
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const tones = new Map();
export function tone(src, c) {
  const k = c + src; let e = tones.get(k); if (e) return e;
  e = { cv: null }; tones.set(k, e);
  e.p = new Promise((res) => {
    const im = new Image();
    im.onload = () => {
      const S = 384, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d', { willReadFrequently: true });
      const r = Math.min(S / im.width, S / im.height) * 0.96, w = im.width * r, h = im.height * r; x.drawImage(im, (S - w) / 2, (S - h) / 2, w, h);
      const d = x.getImageData(0, 0, S, S), a = d.data, [cr, cg, cb] = hex(c), [br, bgg, bb] = hex(BGC);
      let lo = 1, hi = 0; const L = new Float32Array(S * S);
      for (let i = 0; i < L.length; i++) { const j = i * 4, l = ((0.3 * a[j] + 0.59 * a[j + 1] + 0.11 * a[j + 2]) / 255) * (a[j + 3] / 255); L[i] = l; if (l < lo) lo = l; if (l > hi) hi = l; }
      for (let i = 0; i < L.length; i++) {
        let t = (L[i] - lo) / (hi - lo || 1); t = Math.round(Math.pow(t, 0.8) * 4) / 4;
        const j = i * 4; a[j] = br + (cr - br) * t; a[j + 1] = bgg + (cg - bgg) * t; a[j + 2] = bb + (cb - bb) * t; a[j + 3] = 255;
      }
      x.putImageData(d, 0, 0); e.cv = cv; emit('art'); res(cv);
    };
    im.onerror = () => res(null); im.src = src;
  });
  return e;
}
// a toned picture as a data URL, for DOM layouts (null while it is being made, or when there is none)
export function artURL(v) {
  const m = state.made[v]; if (!m?.img) return null; const e = tone(m.img, pal().c);
  if (!e.cv) return null; return (e.url ||= {})[pal().c] ||= e.cv.toDataURL('image/png');
}

// ---------- signature: stored as vector points [x,y,width,...] per stroke in a 1000x500 pad
export function strokes(x, s) {
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (const p of s) {
    const n = p.length / 3;
    if (n === 1) { x.beginPath(); x.arc(p[0], p[1], p[2] / 2, 0, 7); x.fill(); continue; }
    let mx = p[0], my = p[1];
    for (let i = 1; i < n; i++) {
      const ax = p[i * 3 - 3], ay = p[i * 3 - 2], bx = p[i * 3], by = p[i * 3 + 1], nx = (ax + bx) / 2, ny = (ay + by) / 2;
      x.lineWidth = (p[i * 3 - 1] + p[i * 3 + 2]) / 2; x.beginPath(); x.moveTo(mx, my); x.quadraticCurveTo(ax, ay, nx, ny);
      if (i === n - 1) x.lineTo(bx, by);
      x.stroke(); mx = nx; my = ny;
    }
  }
}
export const sigBox = (s) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; s.forEach((p) => { for (let i = 0; i < p.length; i += 3) { const r = p[i + 2] / 2; x0 = Math.min(x0, p[i] - r); y0 = Math.min(y0, p[i + 1] - r); x1 = Math.max(x1, p[i] + r); y1 = Math.max(y1, p[i + 1] + r); } }); return [x0, y0, x1 - x0, y1 - y0]; };
export function signatureSVG(color = pal().soft) {
  const s = state.sig?.s; if (!s) return null; const [bx, by, bw, bh] = sigBox(s);
  const seg = []; s.forEach((p) => { for (let i = 3; i < p.length; i += 3) seg.push(`<path d="M${p[i - 3]} ${p[i - 2]}L${p[i]} ${p[i + 1]}" stroke-width="${((p[i - 1] + p[i + 2]) / 2).toFixed(1)}"/>`); });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bx.toFixed(0)} ${by.toFixed(0)} ${bw.toFixed(0)} ${bh.toFixed(0)}" preserveAspectRatio="xMinYMid meet"><g fill="none" stroke="${color}" stroke-linecap="round">${seg.join('')}</g></svg>`;
}

// ---------- the canonical card: 4:5 poster in one colour (the image that goes on the wall)
const FD = '"Bricolage Grotesque", sans-serif', FM = '"Space Mono", monospace', FS = '"Instrument Serif", serif';
export const fontsReady = Promise.all(['800 100px "Bricolage Grotesque"', '400 20px "Space Mono"', 'italic 400 20px "Instrument Serif"'].map((f) => document.fonts.load(f))).catch(() => {});
const tf = (x, size, kind = 'd') => {
  x.font = kind === 'd' ? `800 ${size}px ${FD}` : kind === 'm' ? `400 ${size}px ${FM}` : `italic 400 ${size}px ${FS}`;
  try { x.fontStretch = kind === 'd' ? 'condensed' : 'normal'; } catch { /* */ }
  try { x.letterSpacing = kind === 'd' ? `${-size * 0.035}px` : kind === 'm' ? `${size * 0.1}px` : '0px'; } catch { /* */ }
};
const fitText = (x, s, px, py, maxW) => { let t = s; while (t.length > 1 && x.measureText(t).width > maxW) t = t.slice(0, -2) + '…'; x.fillText(t, px, py); };
export const G = { m: 16, field: 196, colTop: 212, gap: 10, rule: 394, sig: [16, 406, 262, 84] };
G.cw = (400 - 2 * G.m - 2 * G.gap) / 3; G.box = G.cw;
export const colX = (i) => G.m + i * (G.cw + G.gap);
let hotV = null;
export function drawPass(x, Wd, Hd, o = {}) {
  const p = pal(o.color), made = state.made;
  x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.scale(Wd / 400, Hd / 500); x.textBaseline = 'alphabetic';
  x.fillStyle = BGC; x.fillRect(0, 0, 400, 500);
  x.fillStyle = p.c; x.fillRect(0, 0, 400, G.field);
  x.fillStyle = p.on; tf(x, 8.5, 'm');
  x.textAlign = 'left'; x.fillText(COPY['brand'].toUpperCase(), G.m, 26); x.fillText(COPY['event'].toUpperCase(), G.m, 39);
  x.textAlign = 'right'; x.fillText(`${COPY['pass.no']} ${state.no}`, 400 - G.m, 26); x.fillText(COPY['date.short'].toUpperCase(), 400 - G.m, 39);
  const date = `${COPY['day']}.${COPY['month']}`;
  tf(x, 100); const fs = Math.min(190, (100 * (400 - 2 * G.m + 8)) / x.measureText(date).width);
  tf(x, fs); x.textAlign = 'left'; x.fillText(date, G.m - fs * 0.04, G.field - 12);
  V.forEach((v, i) => {
    const cx = colX(i), m = made[v], by = G.colTop + 14;
    x.fillStyle = p.soft; tf(x, 7.5, 'm');
    x.textAlign = 'left'; x.fillText(COPY[`stop.${i + 1}.w`].toUpperCase(), cx, G.colTop + 6);
    x.textAlign = 'right'; x.fillText(COPY[`stop.${i + 1}.pp`].toUpperCase(), cx + G.cw, G.colTop + 6);
    if (!m) {
      x.strokeStyle = p.c; x.globalAlpha = 0.5; x.lineWidth = 1; x.setLineDash([2, 3]); x.strokeRect(cx + 0.5, by + 0.5, G.cw - 1, G.box - 1); x.setLineDash([]);
      x.globalAlpha = 1; x.fillStyle = p.c; const mx = cx + G.cw / 2, my = by + G.box / 2 - 6;
      x.fillRect(mx - 11, my - 0.75, 22, 1.5); x.fillRect(mx - 0.75, my - 11, 1.5, 22);
      tf(x, 7.5, 'm'); x.textAlign = 'center'; x.fillText(COPY['pass.play'].toUpperCase(), mx, my + 30);
    } else if (v === 'camping') {
      x.fillStyle = p.c; x.fillRect(cx, by, G.cw, G.box); x.fillStyle = p.on;
      tf(x, 7, 'm'); x.textAlign = 'left'; x.fillText(COPY['pass.queue'].toUpperCase(), cx + 7, by + 14);
      if (m.eta) { x.textAlign = 'right'; x.fillText(String(m.eta), cx + G.cw - 7, by + 14); }
      const q = m.queue ? String(m.queue).padStart(2, '0') : '♪';
      tf(x, 100); const qs = Math.min(92, (100 * (G.cw - 12)) / x.measureText(q).width); tf(x, qs); x.textAlign = 'left'; x.fillText(q, cx + 5, by + G.box - 8);
    } else {
      const t = m.img ? tone(m.img, p.c).cv : null;
      if (t) x.drawImage(t, cx, by, G.cw, G.box);
      x.strokeStyle = p.c; x.lineWidth = 1.5; x.strokeRect(cx + 0.75, by + 0.75, G.cw - 1.5, G.box - 1.5);
    }
    if (hotV === v && !o.export) { x.fillStyle = p.c; x.globalAlpha = 0.85; x.fillRect(cx, by, G.cw, G.box); x.globalAlpha = 1; }
    x.fillStyle = p.c; x.globalAlpha = m ? 1 : 0.45; tf(x, 17); x.textAlign = 'left';
    fitText(x, m ? m.label : COPY[`empty.${v}`], cx, by + G.box + 20, G.cw);
    x.globalAlpha = 1; x.fillStyle = p.soft; tf(x, 7, 'm');
    fitText(x, (m && v === 'camping' && m.artist ? m.artist : COPY[`k.${v}`]).toUpperCase(), cx, by + G.box + 33, G.cw);
  });
  x.fillStyle = p.c; x.fillRect(G.m, G.rule, 400 - 2 * G.m, 1.5);
  const [sx, sy, sw, sh] = G.sig;
  x.fillStyle = p.soft; tf(x, 7.5, 'm'); x.textAlign = 'left'; x.fillText(COPY['pass.signed'].toUpperCase(), sx, sy + 8);
  if (state.sig?.s?.length) {
    const [bx, by, bw, bh] = sigBox(state.sig.s), k = Math.min(sw / bw, (sh - 18) / bh, 0.42);
    x.save(); x.translate(sx, sy + 16 + (sh - 18 - bh * k) / 2); x.scale(k, k); x.translate(-bx, -by);
    x.fillStyle = x.strokeStyle = p.soft; strokes(x, state.sig.s); x.restore();
  } else {
    x.fillStyle = p.c; x.globalAlpha = 0.55; tf(x, 26, 's'); x.fillText(COPY['pass.sign'], sx, sy + sh - 22);
    x.fillRect(sx, sy + sh - 14, sw - 20, 1); x.globalAlpha = 1;
  }
  V.forEach((v, i) => {
    const s = 12, X = 400 - G.m - (2 - i) * (s + 5) - s, Y = 500 - G.m - s;
    x.fillStyle = x.strokeStyle = p.c; x.lineWidth = 1.2;
    if (made[v]) x.fillRect(X, Y, s, s); else x.strokeRect(X + 0.6, Y + 0.6, s - 1.2, s - 1.2);
  });
  x.fillStyle = p.soft; tf(x, 7.5, 'm'); x.textAlign = 'right'; x.fillText(COPY['pass.year'], 400 - G.m, 500 - G.m - 20);
  x.restore();
}
// put the card on screen: a canvas + hit areas (three slots, the signature line)
export function mountCard(el, { onSlot = (v) => openGame(v), onSign = () => openSign(), needColor } = {}) {
  el.classList.add('pc');
  el.innerHTML = `<canvas aria-hidden="true"></canvas>${V.map((v, i) => `<button class="hit" data-v="${v}" style="left:${(colX(i) / 4).toFixed(3)}%;top:${(G.colTop / 5).toFixed(3)}%;width:${(G.cw / 4).toFixed(3)}%;height:${((G.box + 52) / 5).toFixed(3)}%"></button>`).join('')}
    <button class="hit" data-sig style="left:${G.sig[0] / 4}%;top:${G.rule / 5}%;width:${(G.sig[2] + 20) / 4}%;height:${(500 - G.rule - 6) / 5}%" aria-label="${COPY['pass.sign']}"></button>`;
  const cv = el.querySelector('canvas'), x = cv.getContext('2d'); let q = 0;
  const draw = () => { if (q) return; q = requestAnimationFrame(() => { q = 0; drawPass(x, cv.width, cv.height); }); };
  const fit = () => { const r = cv.getBoundingClientRect(), d = Math.min(2.5, devicePixelRatio || 1); cv.width = Math.max(1, Math.round(r.width * d)); cv.height = Math.max(1, Math.round(r.height * d)); draw(); };
  new ResizeObserver(fit).observe(cv); fontsReady.then(draw); on(() => { draw(); labels(); });
  const labels = () => el.querySelectorAll('[data-v]').forEach((b, i) => b.setAttribute('aria-label', `${COPY[`stop.${i + 1}.t`]}, ${COPY[`stop.${i + 1}.pp`]}: ${state.made[b.dataset.v]?.label || COPY[`make.${b.dataset.v}`]}`));
  labels();
  el.addEventListener('click', (e) => {
    const b = e.target.closest('.hit'); if (!b) return;
    if (!state.color && needColor) { needColor(); return; }
    if (b.dataset.sig != null) onSign(); else onSlot(b.dataset.v);
  });
  return { draw };
}
// the PNG for the shared wall: '4:5' (1080x1350) or 'square' (1350x1350, the card on its own colour)
export async function exportPass(fmt = '4:5') {
  await fontsReady;
  await Promise.all(V.map((v) => state.made[v]?.img && tone(state.made[v].img, pal().c).p));
  const c = document.createElement('canvas'), x = c.getContext('2d');
  if (fmt === 'square') {
    c.width = c.height = 1350; x.fillStyle = pal().c; x.fillRect(0, 0, 1350, 1350);
    const h = 1350 * 0.88, w = h * 0.8, t = document.createElement('canvas'); t.width = w; t.height = h; drawPass(t.getContext('2d'), w, h, { export: true });
    x.drawImage(t, (1350 - w) / 2, (1350 - h) / 2);
  } else { c.width = 1080; c.height = 1350; drawPass(x, 1080, 1350, { export: true }); }
  return c.toDataURL('image/png');
}
export async function savePNG() { const a = document.createElement('a'); a.href = await exportPass('4:5'); a.download = `malmo-pass-${state.no}.png`; a.click(); }
window.pass = { exportPass, signatureSVG, get state() { return state; } };

// ---------- overlays (signature pad + games), created once
const ov = document.createElement('div');
ov.innerHTML = `<div class="sg" id="sg" aria-hidden="true" role="dialog" aria-labelledby="sgH"><div class="sg-in">
    <div class="d" id="sgH"></div><div class="sg-pad" id="sgPad"><canvas></canvas></div>
    <div class="sg-row"><button class="b o" id="sgClear"></button><span><button class="b o" id="sgX"></button> <button class="b" id="sgDone"></button></span></div></div></div>
  <div class="gm" id="gm" aria-hidden="true" role="dialog"><div class="gm-host" id="gmHost"></div>
    <button class="gm-x" id="gmX">×</button><button class="b gm-add" id="gmAdd"></button></div>`;
const $ = (id) => ov.querySelector('#' + id);
export function mountOverlays() {
  document.body.append(...ov.children);
  [['sgH', 'sign.h'], ['sgClear', 'sign.clear'], ['sgX', 'sign.cancel'], ['sgDone', 'sign.done'], ['gmAdd', 'add']].forEach(([id, k]) => (document.getElementById(id).textContent = COPY[k]));
  document.getElementById('gmX').setAttribute('aria-label', COPY['back']);
  wireSign(); wireGames(); paint();
}

// signature pad: pointer/touch, smoothed, width from pen pressure or from speed
let pen = [], cur = null, lastP = null, sgOpen = false;
function wireSign() {
  const sg = document.getElementById('sg'), pad = document.getElementById('sgPad'), cv = pad.querySelector('canvas'), x = cv.getContext('2d');
  const drawPad = () => {
    const r = cv.getBoundingClientRect(), d = Math.min(2.5, devicePixelRatio || 1);
    if (cv.width !== Math.round(r.width * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); }
    x.setTransform(cv.width / 1000, 0, 0, cv.height / 500, 0, 0); x.clearRect(0, 0, 1000, 500); x.fillStyle = x.strokeStyle = pal().soft; strokes(x, pen);
  };
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 1000, ((e.clientY - r.top) / r.height) * 500]; };
  const r1 = (n) => Math.round(n * 10) / 10;
  pad.addEventListener('pointerdown', (e) => { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch { /* */ } const [px, py] = pt(e); lastP = { x: px, y: py, w: 9, t: e.timeStamp }; cur = [r1(px), r1(py), 9]; pen.push(cur); drawPad(); });
  pad.addEventListener('pointermove', (e) => {
    if (!cur) return; const co = e.getCoalescedEvents?.();
    for (const ev of co && co.length ? co : [e]) {
      const [rx, ry] = pt(ev), sx = lastP.x + (rx - lastP.x) * 0.55, sy = lastP.y + (ry - lastP.y) * 0.55, dist = Math.hypot(sx - lastP.x, sy - lastP.y);
      if (dist < 1.5) continue;
      const v = dist / Math.max(1, ev.timeStamp - lastP.t);
      const tw = ev.pointerType === 'pen' && ev.pressure > 0 && ev.pressure !== 0.5 ? 3 + ev.pressure * 17 : clamp(19 - v * 6, 4, 19);
      const w = lastP.w + (tw - lastP.w) * 0.3; cur.push(r1(sx), r1(sy), r1(w)); lastP = { x: sx, y: sy, w, t: ev.timeStamp };
    }
    drawPad();
  });
  const up = () => { if (cur && cur.length > 3) cur[cur.length - 1] = r1(cur[cur.length - 1] * 0.6); cur = null; drawPad(); };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  const close = () => { sgOpen = false; sg.classList.remove('on'); sg.setAttribute('aria-hidden', 'true'); };
  openSign = () => { pen = state.sig?.s ? state.sig.s.map((p) => p.slice()) : []; sgOpen = true; sg.classList.add('on'); sg.setAttribute('aria-hidden', 'false'); requestAnimationFrame(drawPad); };
  document.getElementById('sgClear').addEventListener('click', () => { pen = []; drawPad(); });
  document.getElementById('sgX').addEventListener('click', close);
  document.getElementById('sgDone').addEventListener('click', () => { state.sig = pen.length ? { s: pen } : null; save(); close(); emit('sig'); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && sgOpen) close(); });
}
export let openSign = () => {};

// games: the real modules, full screen
const qs = new URLSearchParams(location.search);
const pick = (k, list, def) => (list.includes(qs.get(k)) ? qs.get(k) : def);
export const GAME = {
  office: pick('office', ['drink', 'bugle', 'clockout', 'cork'], 'drink'),
  sajja: pick('sajja', ['stack', 'flick', 'dumpling'], 'stack'),
  camping: pick('karaoke', ['roulette', 'sing'], 'roulette'),
};
const PATH = (v, id) => (v === 'camping' ? `../../karaoke/${id}.js` : `../../games/${id}/game.js`);
const FALLBACK = { office: ['bugle'], sajja: ['flick', 'dumpling'], camping: [] };
async function loadMod(v) {
  for (const id of [GAME[v], ...FALLBACK[v].filter((g) => g !== GAME[v])]) { try { return { id, mod: await import(PATH(v, id)) }; } catch { /* next */ } }
  throw new Error('no game for ' + v);
}
const shrink = (src, S = 384) => new Promise((res) => {
  if (!src) return res(null);
  const im = new Image();
  im.onload = () => { const c = document.createElement('canvas'), k = Math.min(1, S / Math.max(im.width, im.height)); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/webp', 0.9)); };
  im.onerror = () => res(null); im.src = src;
});
export let gmOpen = null;
export let openGame = () => {};
function wireGames() {
  const gm = document.getElementById('gm'), host = document.getElementById('gmHost'), add = document.getElementById('gmAdd');
  let api = null, pending = null;
  const grab = () => {
    const cvs = [...host.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0]; if (!cvs) return null;
    const s = Math.min(cvs.width, cvs.height) * 0.62, out = document.createElement('canvas'); out.width = out.height = 320;
    const x = out.getContext('2d'); x.fillStyle = '#0b0a12'; x.fillRect(0, 0, 320, 320);
    try { x.drawImage(cvs, (cvs.width - s) / 2, (cvs.height - s) / 2, s, s, 0, 0, 320, 320); return out.toDataURL('image/webp', 0.9); } catch { return null; }
  };
  const readable = async (fn) => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, a) { return orig.call(this, t, /webgl/.test(t) ? { ...(a || {}), preserveDrawingBuffer: true } : a); };
    try { return await fn(); } finally { HTMLCanvasElement.prototype.getContext = orig; }
  };
  const close = () => {
    if (!gmOpen) return; gmOpen = null;
    try { api?.destroy?.(); } catch (e) { console.error(e); } api = null;
    gm.classList.remove('on'); gm.setAttribute('aria-hidden', 'true'); add.classList.remove('on');
    setTimeout(() => { if (!gmOpen) host.innerHTML = ''; }, 500);
    emit('close');
  };
  const addToPass = async () => {
    if (!pending) return; const p = pending; pending = null; add.classList.remove('on');
    p.img = await shrink(p.img);
    state.made[p.v] = { label: p.label, img: p.img, queue: p.queue, song: p.song, artist: p.artist, eta: p.eta, game: p.id, at: Date.now() };
    save(); close();
    setTimeout(() => { hotV = p.v; emit('made', p.v); setTimeout(() => { hotV = null; emit('art'); }, 280); }, 450);
  };
  openGame = async (v) => {
    if (gmOpen) return; gmOpen = v; pending = null; emit('open', v);
    gm.classList.add('on'); gm.setAttribute('aria-hidden', 'false'); add.classList.remove('on');
    host.innerHTML = `<div class="gm-load k">${COPY.loading}</div>`;
    try {
      const { id, mod } = await loadMod(v); if (gmOpen !== v) return;
      host.innerHTML = '';
      const onDone = (d = {}) => {
        const label = d.name || d.drink || d.title || (v === 'camping' ? d.song : null)
          || (v === 'sajja' && id === 'stack' && (d.height || d.count) ? COPY['made.stacked'].replace('{n}', d.height || d.count) : null)
          || (v === 'sajja' && id === 'flick' && (d.rally || d.score) ? COPY['made.rally'].replace('{n}', d.rally || d.score) : null)
          || (d.sauces?.length ? COPY['made.sauces'].replace('{n}', d.sauces.length) : null)
          || (d.pleats ? COPY['made.pleats'].replace('{n}', d.pleats) : null) || COPY[`made.${id}`] || COPY[`empty.${v}`];
        pending = { v, id, label, queue: d.queue || null, song: d.song || null, artist: d.artist || null, eta: d.eta || null, img: d.art || d.snapshot || null };
        if (v === 'camping') { addToPass(); return; } // the booth had its own "Done"
        setTimeout(() => { if (pending) { pending.img ||= grab(); add.classList.add('on'); } }, reduced ? 300 : 1500);
      };
      api = await readable(() => mod.default(host, { onDone, sound, reduced }));
      if (gmOpen !== v) { api?.destroy?.(); return; }
      api?.start?.();
    } catch (e) { console.error(e); close(); }
  };
  add.addEventListener('click', addToPass);
  document.getElementById('gmX').addEventListener('click', close);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && gmOpen) close(); });
}
