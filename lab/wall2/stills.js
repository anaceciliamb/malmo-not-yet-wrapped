// Result-element stills for the wall: renderStill() from flow D's elements.js (shared contract), cached.
//   memory: key -> Promise<Still>; disk: Cache Storage (PNG blobs), keyed by elements.js's Last-Modified so edits bust it.
//   Still = { url, aspect, box:{x0,y0,x1,y1} (0..1 alpha bounds), bands:[[x0,x1]|null] (alpha extent per row band, 0..1) }
// If elements.js is missing or throws, a temporary local 2D fallback draws something with the same signature.
import { renderStill as fallbackStill } from './fallback.js';
import { hash } from './art.js';

const ELEMENTS = new URL('../flow/d/elements.js', import.meta.url).href;
const BANDS = 24;
const mem = new Map();
let modP = null, verP = null;

function loadModule() {
  modP ||= import(ELEMENTS).then((m) => (typeof m.renderStill === 'function' ? m : null)).catch((e) => {
    console.info('[wall2] elements.js not available, using local fallback stills', e?.message || e);
    return null;
  });
  return modP;
}
function version() {
  verP ||= fetch(ELEMENTS, { method: 'HEAD', cache: 'no-store' })
    .then((r) => (r.ok ? r.headers.get('last-modified') || r.headers.get('etag') || 'v' : null)).catch(() => null);
  return verP;
}

// one WebGL render at a time
let chain = Promise.resolve();
const serial = (fn) => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };

async function profile(src) {
  const bmp = await createImageBitmap(src);
  const n = 96, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0, n, n);
  const aspect = bmp.height / bmp.width;
  bmp.close?.();
  const d = x.getImageData(0, 0, n, n).data;
  const rows = [];
  let X0 = n, X1 = -1, Y0 = n, Y1 = -1;
  for (let y = 0; y < n; y++) {
    let a = n, b = -1;
    for (let i = 0; i < n; i++) if (d[(y * n + i) * 4 + 3] > 28) { if (i < a) a = i; b = i; }
    rows.push(b >= 0 ? [a, b + 1] : null);
    if (b >= 0) { X0 = Math.min(X0, a); X1 = Math.max(X1, b + 1); Y0 = Math.min(Y0, y); Y1 = y + 1; }
  }
  if (X1 < 0) { X0 = 0; X1 = n; Y0 = 0; Y1 = n; }
  // bands over the visible box, in box-relative 0..1
  const bands = [];
  for (let i = 0; i < BANDS; i++) {
    const r0 = Math.floor(Y0 + ((Y1 - Y0) * i) / BANDS), r1 = Math.ceil(Y0 + ((Y1 - Y0) * (i + 1)) / BANDS);
    let a = Infinity, b = -Infinity;
    for (let y = r0; y < r1; y++) if (rows[y]) { a = Math.min(a, rows[y][0]); b = Math.max(b, rows[y][1]); }
    bands.push(b > a ? [(a - X0) / (X1 - X0), (b - X0) / (X1 - X0)] : null);
  }
  return { aspect, box: { x0: X0 / n, y0: Y0 / n, x1: X1 / n, y1: Y1 / n }, bands };
}

const toBlob = (canvas) => new Promise((res) => canvas.toBlob(res, 'image/png'));

async function build(kind, payload, opts, key) {
  const [mod, ver] = await Promise.all([loadModule(), version()]);
  const diskKey = mod && ver ? `https://wall2.cache/${hash(ver)}/${key}` : null;
  let blob = null;
  if (diskKey && 'caches' in window) {
    try { const hit = await (await caches.open('wall2-stills')).match(diskKey); if (hit) blob = await hit.blob(); } catch (e) { /* ignore */ }
  }
  if (!blob) {
    let canvas = null;
    if (mod) {
      try { canvas = await serial(() => mod.renderStill(kind, payload, opts)); } catch (e) { console.warn('[wall2] renderStill failed, fallback', kind, e); }
    }
    const real = !!canvas;
    if (!canvas) canvas = await fallbackStill(kind, payload, opts);
    blob = await toBlob(canvas);
    if (real && diskKey && 'caches' in window) {
      try { await (await caches.open('wall2-stills')).put(diskKey, new Response(blob, { headers: { 'content-type': 'image/png' } })); } catch (e) { /* ignore */ }
    }
  }
  const prof = await profile(blob);
  return { url: URL.createObjectURL(blob), ...prof };
}

export function still(kind, payload, opts = {}) {
  const key = `${kind}-${hash(JSON.stringify([payload, opts]))}`;
  if (!mem.has(key)) {
    const p = build(kind, payload, opts, key);
    p.catch(() => mem.delete(key));
    mem.set(key, p);
  }
  return mem.get(key);
}

export async function clearStills() {
  mem.clear();
  try { await caches.delete('wall2-stills'); } catch (e) { /* ignore */ }
}
