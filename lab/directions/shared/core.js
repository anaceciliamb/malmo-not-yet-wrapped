// Shared plumbing for the five v2 direction sketches: aurora, pointer, frame loop, venue palettes,
// calendar export and the essentials block. No copy lives here except what callers pass in.
import { Aurora } from '../../../js/aurora.js';

export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const easeIO = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const smooth = (a, b, t) => { t = clamp((t - a) / (b - a)); return t * t * (3 - 2 * t); };

// aurora states per venue (lifted from the v1 chapter palettes)
export const SCENES = {
  invite: { palette: ['#c8ff3d', '#3df2ff', '#7b2cff', '#ff4fd8'], bg: '#07060d', intensity: 0.2, speed: 0.6, scale: 1, spread: 0.25, mode: 0, focus: [0, 0] },
  burst: { palette: ['#c8ff3d', '#3df2ff', '#7b2cff', '#ff4fd8'], bg: '#07060d', intensity: 1.2, speed: 1.4, scale: 1.1, spread: 0.3, mode: 1, focus: [0, 0] },
  office: { palette: ['#ffc93d', '#c8ff3d', '#ff7a3d', '#3df2ff'], bg: '#0b0a06', intensity: 0.95, speed: 0.9, scale: 1, spread: 0.25, mode: 0, focus: [0.15, 0] },
  sajja: { palette: ['#ff3b2f', '#ffb13d', '#ff8ab3', '#19d29a'], bg: '#120406', intensity: 1, speed: 0.8, scale: 1.1, spread: 0.26, mode: 0, focus: [-0.1, 0.05] },
  camping: { palette: ['#ff2fd0', '#3d5bff', '#9b5cff', '#3df2ff'], bg: '#07061a', intensity: 1.05, speed: 1.1, scale: 1.05, spread: 0.28, mode: 1, focus: [0, 0] },
  end: { palette: ['#c8ff3d', '#ff2fd0', '#3df2ff', '#7b2cff'], bg: '#07060d', intensity: 0.7, speed: 0.7, scale: 0.95, spread: 0.24, mode: 0, focus: [0, 0.08] },
};
export const ACCENT = { office: '#ffc93d', sajja: '#ff5a3d', camping: '#ff2fd0' };

// pointer, smoothed, in -1..1
export const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener('pointermove', (e) => { ptr.x = (e.clientX / innerWidth) * 2 - 1; ptr.y = -((e.clientY / innerHeight) * 2 - 1); }, { passive: true });

const subs = new Set();
export const onFrame = (fn) => { subs.add(fn); return () => subs.delete(fn); };
let last = performance.now();
const tick = (now) => {
  const dt = Math.min(64, now - last); last = now;
  const k = 1 - Math.pow(0.002, dt / 1000);
  ptr.sx = lerp(ptr.sx, reduced ? 0 : ptr.x, k); ptr.sy = lerp(ptr.sy, reduced ? 0 : ptr.y, k);
  subs.forEach((f) => { try { f(now, dt); } catch (e) { console.error(e); subs.delete(f); } });
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);

// full-screen aurora on a canvas; returns the Aurora so callers can .set()
export function aurora(canvas, start = SCENES.invite) {
  const a = new Aurora(canvas, { reduced });
  if (!a.gl) return { set() {} };
  a.set(start); a.cur = a.flatten({ ...SCENES.invite, ...start }); // start settled, no fade-in from defaults
  addEventListener('resize', () => a.resize());
  onFrame((now, dt) => a.frame(now, dt, ptr));
  return a;
}

// blend two aurora scene objects (for scrubbing)
export function mixScene(A, B, t) {
  const hex = (s) => s.replace('#', '').match(/../g).map((h) => parseInt(h, 16));
  const toHex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const mixHex = (x, y) => toHex(hex(x).map((v, i) => lerp(v, hex(y)[i], t)));
  return {
    palette: A.palette.map((c, i) => mixHex(c, B.palette[i])), bg: mixHex(A.bg, B.bg),
    intensity: lerp(A.intensity, B.intensity, t), speed: lerp(A.speed, B.speed, t), scale: lerp(A.scale, B.scale, t),
    spread: lerp(A.spread, B.spread, t), mode: lerp(A.mode, B.mode, t), focus: [lerp(A.focus[0], B.focus[0], t), lerp(A.focus[1], B.focus[1], t)],
  };
}

// fill [data-c="key"] nodes from a copy object
export function fill(root, copy) {
  root.querySelectorAll('[data-c]').forEach((el) => { const v = copy[el.dataset.c]; if (v != null) el.textContent = v; });
}

// ---------- calendar ----------
// One event. End time is a placeholder (the invite says "later"); confirm with the client.
export const EVENT = { start: '20261209T150000Z', end: '20261209T220000Z' };
export function icsText(copy) {
  const esc = (s) => s.replace(/[,;\\]/g, (m) => '\\' + m);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//malmo-xmas//v2//EN', 'BEGIN:VEVENT',
    'UID:malmo-xmas-2026@local', 'DTSTAMP:20261204T120000Z', `DTSTART:${EVENT.start}`, `DTEND:${EVENT.end}`,
    `SUMMARY:${esc(copy['cal.title'])}`, `DESCRIPTION:${esc(copy['cal.desc'])}`, `LOCATION:${esc(copy['cal.where'])}`,
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
export function wireCalendar(root, copy) {
  root.querySelectorAll('[data-ics]').forEach((a) => {
    a.href = URL.createObjectURL(new Blob([icsText(copy)], { type: 'text/calendar' }));
    a.download = 'malmo-christmas-party.ics';
  });
  root.querySelectorAll('[data-gcal]').forEach((a) => {
    const q = new URLSearchParams({ action: 'TEMPLATE', text: copy['cal.title'], dates: `${EVENT.start}/${EVENT.end}`, details: copy['cal.desc'], location: copy['cal.where'] });
    a.href = 'https://calendar.google.com/calendar/render?' + q; a.target = '_blank'; a.rel = 'noopener';
  });
}

// essentials block markup; keys: end.day end.month end.weekday, plan.1.w/t/p … plan.3, cal.add, cal.google
export function essentials(copy, { dateTag = 'div' } = {}) {
  const row = (n) => `<li><span class="w">${copy[`plan.${n}.w`]}</span><span class="t">${copy[`plan.${n}.t`]}</span><span class="p">${copy[`plan.${n}.p`]}</span></li>`;
  return `<div class="ess">
    <${dateTag} class="ess-date t-display">${copy['end.day']}<span class="dot">.</span>${copy['end.month']}</${dateTag}>
    <div class="ess-day t-serif">${copy['end.weekday']}</div>
    <ol class="ess-list">${row(1)}${row(2)}${row(3)}</ol>
    <div class="ess-cta"><a class="btn" data-ics>${copy['cal.add']}</a><a class="btn ghost" data-gcal>${copy['cal.google']}</a></div>
  </div>`;
}

// the shared facts, as copy keys every direction includes in its own copy object
export const FACT_COPY = {
  'plan.1.w': '16:00', 'plan.1.t': 'Pre-drinks', 'plan.1.p': 'Office',
  'plan.2.w': '18:00', 'plan.2.t': 'Dinner', 'plan.2.p': 'Såjja',
  'plan.3.w': 'Late', 'plan.3.t': 'Karaoke', 'plan.3.p': 'Camping',
  'end.day': '09', 'end.month': '12', 'end.weekday': 'Wednesday 9 December',
  'cal.add': 'Add to calendar', 'cal.google': 'Google Calendar',
  'cal.title': 'Malmö office Christmas party',
  'cal.desc': '16:00 Pre-drinks, Office. 18:00 Dinner, Såjja. Later: Karaoke, Camping.',
  'cal.where': 'Malmö',
};

// tiny tween: fn(t) with t 0..1 eased; resolves at end. Reduced motion shortens it.
export function tween(ms, fn, ez = ease) {
  const d = reduced ? Math.min(ms, 250) : ms, t0 = performance.now();
  return new Promise((res) => { const off = onFrame((now) => { const t = clamp((now - t0) / d); fn(ez(t)); if (t >= 1) { off(); res(); } }); });
}

// shared opening: poster + one button. Returns a promise that resolves after the shatter.
// layout: { el (container with .op-kick, .op-go), inv, au, top, bottom }
export function openingShatter({ el, inv: invP, au, swarm, top = 120, bottom = 150, ms = 2000 }) {
  let inv = null;
  const fit = () => { if (!inv) return; const g = Math.max(16, innerWidth * 0.05); inv.fit(inv.contain(g, top, innerWidth - 2 * g, innerHeight - top - bottom)); };
  const ready = Promise.resolve(invP).then((i) => { inv = i; fit(); }).catch((e) => console.error(e));
  addEventListener('resize', fit);
  return new Promise((res) => {
    let gone = false;
    const go = async (e) => {
      if (gone) return; gone = true;
      const pt = e && e.clientX != null ? [e.clientX, e.clientY] : null;
      el.classList.add('boom'); au.set(SCENES.burst);
      await ready;
      if (!inv) { el.remove(); return res(); }
      if (pt) inv.hit(...pt);
      setTimeout(() => swarm?.burst(inv.mesh.position.clone()), reduced ? 0 : 120);
      tween(ms, (t) => (inv.U.uP.value = t), (t) => t).then(() => { inv.mesh.visible = false; removeEventListener('resize', fit); el.remove(); res(); });
    };
    el.addEventListener('click', go);
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });
}
