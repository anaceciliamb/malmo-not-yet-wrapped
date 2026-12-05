// One snippet at a time. Web Audio (gain fades work on iOS, where media.volume is read-only).
// iTunes previews send CORS headers, so fetch + decodeAudioData is fine.
const AC = window.AudioContext || window.webkitAudioContext;

export const SHORT = 3, LONG = 15, START = 7; // seconds; START = offset into the 30 s preview
const FADE_IN = 0.18, FADE_OUT = 0.7;

let ctx = null, master = null;
const bytes = new Map();   // url -> Promise<ArrayBuffer>
const buffers = new Map(); // url -> Promise<AudioBuffer>
let cur = null;            // { id, src, gain, t0, end, dur, start }
const listeners = new Set();

function ensure() {
  if (ctx || !AC) return ctx;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  return ctx;
}

export const ready = () => !!ctx && ctx.state === 'running';

// Call from a user gesture (click / touchend / keydown). Resumes the context and plays one silent frame (iOS).
export function unlock() {
  ensure(); if (!ctx) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  try {
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  } catch (e) { /* ignore */ }
}

export function prefetch(url) {
  if (!url || bytes.has(url)) return;
  bytes.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }));
  bytes.get(url).catch(() => {});
}

function decode(url) {
  if (!buffers.has(url)) {
    prefetch(url);
    ensure();
    const p = bytes.get(url).then((ab) => new Promise((res, rej) => {
      // Safari < 14.1 only has the callback form
      const r = ctx.decodeAudioData(ab.slice(0), res, rej);
      if (r && r.then) r.then(res, rej);
    }));
    p.catch(() => buffers.delete(url));
    buffers.set(url, p);
  }
  return buffers.get(url);
}

const emit = () => listeners.forEach((f) => f(state()));
export const onChange = (f) => { listeners.add(f); return () => listeners.delete(f); };

export function state() {
  if (!cur || !ctx) return { id: null };
  const t = ctx.currentTime - cur.t0;
  return { id: cur.id, t, dur: cur.dur, loading: cur.loading, long: cur.dur > SHORT };
}

function fadeOut(c, when = ctx.currentTime) {
  if (!c || !c.gain) return;
  const g = c.gain.gain;
  g.cancelScheduledValues(when);
  g.setValueAtTime(g.value, when);
  g.linearRampToValueAtTime(0, when + FADE_OUT);
  setTimeout(() => { try { c.src.stop(); } catch (e) { /* ignore */ } }, FADE_OUT * 1000 + 60);
}

export function stop(id) {
  if (!cur || (id && cur.id !== id)) return;
  const c = cur; cur = null;
  clearTimeout(c.timer);
  if (c.gain) fadeOut(c);
  emit();
}

// Start (or restart) a snippet. dur = SHORT or LONG.
export async function play(id, url, dur = SHORT, start = START) {
  ensure(); if (!ctx || !url) return;
  if (cur && cur.id === id) { extend(id, dur); return; }
  stop();
  const me = { id, dur, loading: true, t0: ctx.currentTime };
  cur = me; emit();
  let buf;
  try { buf = await decode(url); } catch (e) { if (cur === me) { cur = null; emit(); } return; }
  if (cur !== me) return;
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf; s.connect(g); g.connect(master);
  const off = Math.min(start, Math.max(0, buf.duration - LONG - 0.5));
  const now = ctx.currentTime;
  g.gain.value = 0;
  s.start(now, off);
  Object.assign(me, { src: s, gain: g, t0: now, loading: false, off, max: buf.duration - off });
  me.dur = Math.min(me.dur, me.max);
  schedule(me);
  emit();
}

function schedule(c) {
  const g = c.gain.gain, now = ctx.currentTime, endAt = c.t0 + c.dur;
  g.cancelScheduledValues(now);
  if (now < c.t0 + FADE_IN) { g.setValueAtTime(0, c.t0); g.linearRampToValueAtTime(1, c.t0 + FADE_IN); }
  else g.setValueAtTime(g.value, now);
  const fadeAt = Math.max(now, endAt - FADE_OUT, c.t0 + FADE_IN);
  g.setValueAtTime(1, fadeAt);
  g.linearRampToValueAtTime(0, endAt);
  clearTimeout(c.timer);
  c.timer = setTimeout(() => {
    try { c.src.stop(); } catch (e) { /* ignore */ }
    if (cur === c) { cur = null; emit(); }
  }, (endAt - now) * 1000 + 80);
}

// Make the current snippet longer (hold / long hover). Only grows.
export function extend(id, dur = LONG) {
  if (!cur || cur.id !== id || dur <= cur.dur) return;
  const c = cur;
  if (c.loading) { c.dur = dur; emit(); return; }
  if (ctx.currentTime - c.t0 >= c.dur - 0.05) return; // already over
  c.dur = Math.min(dur, c.max);
  schedule(c);
  emit();
}
