// Shared bits for the short karaoke variants (sing.js, roulette.js). booth.js keeps its own copies.
export const PAL = { bg: '#07061a', ink: '#f6f1ea', a: '#ff2fd0', b: '#3d5bff', c: '#9b5cff', d: '#3df2ff' };
export const EASE = 'cubic-bezier(.16,1,.3,1)', BACK = 'cubic-bezier(.34,1.56,.64,1)';
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const ICON_PLAY = '<svg class="kb-i" viewBox="0 0 24 24" aria-hidden="true"><path class="kb-i-play" d="M8 5.5v13l10.5-6.5z"/><path class="kb-i-stop" d="M7 7h10v10H7z"/><path class="kb-i-lock" d="M7 11h10v8H7zM9.2 11V8.6a2.8 2.8 0 0 1 5.6 0V11" /></svg>';

export function makeT(copy, opts) {
  return (k, vars) => {
    let s = (opts.t && opts.t(k)) ?? copy[k] ?? '';
    if (vars) for (const [a, b] of Object.entries(vars)) s = s.split('{' + a + '}').join(String(b));
    return s;
  };
}

export async function addCss(...files) {
  const links = files.map((f) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL(f, import.meta.url).href; document.head.appendChild(l); return l; });
  await Promise.all(links.map((l) => new Promise((r) => { l.onload = r; l.onerror = r; setTimeout(r, 1500); })));
  return () => links.forEach((l) => l.remove());
}

export function lifecycle() {
  const sig = new AbortController(), timers = new Set();
  return {
    on: (t, ev, fn, o = {}) => t.addEventListener(ev, fn, { signal: sig.signal, ...o }),
    later: (ms, fn) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; },
    clear: () => { timers.forEach(clearTimeout); timers.clear(); },
    abort: () => { sig.abort(); timers.forEach(clearTimeout); timers.clear(); },
  };
}

export function audioKit(sound) {
  let own = null;
  const AC = () => sound?.ctx?.() || (own ||= new (window.AudioContext || window.webkitAudioContext)());
  const OUT = () => { AC(); return sound?.out || own.destination; };
  const want = () => { const ac = AC(); ac.resume?.(); if (sound && !sound.on) sound.set(true); };
  const live = () => !sound || sound.on;
  const blip = (f, o) => { if (sound?.on) sound.blip?.(f, o); };
  return { AC, OUT, want, live, blip, close: () => own?.close?.() };
}

export function drawStrip(cv, peaks, { progress = 1, color = PAL.a, t = 0, wobble = 0, head = null, live = -1, bars = 64 } = {}) {
  if (!cv) return;
  const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const n = peaks ? peaks.length : bars, bw = w / n;
  for (let i = 0; i < n; i++) {
    const v = peaks ? peaks[i] : 0, done = (i + .5) / n <= progress;
    const off = wobble ? Math.sin(t * 2.2 + i * .42) * wobble * h * .1 : 0;
    const bh = Math.max(2, (done ? v : 0) * h * .92);
    g.fillStyle = done ? color : 'rgba(246,241,234,.16)';
    g.shadowBlur = i === live ? 14 : 0; g.shadowColor = color;
    g.fillRect(i * bw + bw * .22, (h - bh) / 2 + off, Math.max(1, bw * .56), bh);
  }
  g.shadowBlur = 0;
  if (head != null) { g.fillStyle = '#fff'; g.fillRect(clamp(head) * w - 1, 0, 2, h); }
}

export function reveal(scope, reduced, sel = '[data-r]') {
  [...scope.querySelectorAll(sel)].forEach((n, i) => n.animate(
    reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(34px)' }, { opacity: 1, transform: 'none' }],
    { duration: reduced ? 400 : 1000, delay: 80 + i * 75, easing: EASE, fill: 'backwards' }));
}

export async function sceneOrNull(host, reduced) {
  try { const { makeScene } = await import('./scene.js'); return await makeScene(host, { reduced, pal: PAL }); } catch { return null; }
}
