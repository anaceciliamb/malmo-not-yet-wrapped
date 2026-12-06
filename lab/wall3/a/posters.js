// Posters on the line: images that hang on the rail between the passes.
//   repo:  ./posters/posters.json  (array of filenames in ./posters/), shown for everyone
//   shared: added in the admin or in ?edit mode, downscaled to 1600px, stored for everyone (/api/posters)
//   local:  the same, but kept on this device in IndexedDB, when the shared store isn't reachable
// Every poster: { id, src, w, h, local } (local = removable from here)
import * as api from '../../_shared/api.js';

let online = null, dirty = false;
const st = async () => { const s = await api.state({ fresh: dirty }); dirty = false; online = !!s; return s; };
/** true when posters are shared with everyone */
export const shared = () => !!online;
const b64 = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.readAsDataURL(blob); });

const DB = 'malmo.wall.posters', STORE = 'posters', MAX = 1600;

let dbP = null;
const db = () => (dbP ||= new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
}));
const tx = async (mode, fn) => {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(STORE, mode), s = t.objectStore(STORE), out = fn(s);
    t.oncomplete = () => res(out?.result ?? out);
    t.onerror = () => rej(t.error);
  });
};

const urls = new Map(); // id -> object URL
const asPoster = (rec) => {
  if (!urls.has(rec.id)) urls.set(rec.id, URL.createObjectURL(rec.blob));
  return { id: rec.id, src: urls.get(rec.id), w: rec.w, h: rec.h, at: rec.at, local: true };
};

export async function listLocal() {
  const s = await st();
  if (s) return s.posters.map((p) => ({ ...p, local: true }));
  try {
    const all = await tx('readonly', (s) => s.getAll());
    return (all || []).sort((a, b) => a.at - b.at).map(asPoster);
  } catch (e) { return []; }
}

const size = (src) => new Promise((res) => {
  const im = new Image();
  im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight });
  im.onerror = () => res(null);
  im.src = src;
});
export async function listRepo() {
  try {
    const r = await fetch('./posters/posters.json', { cache: 'no-cache' });
    if (!r.ok) return [];
    const names = await r.json();
    if (!Array.isArray(names)) return [];
    const out = await Promise.all(names.filter((n) => typeof n === 'string' && n).map(async (n) => {
      const src = `./posters/${encodeURIComponent(n)}`, d = await size(src);
      return d ? { id: `repo:${n}`, src, ...d, local: false } : null;
    }));
    return out.filter(Boolean);
  } catch (e) { return []; }
}

// any image file -> jpeg blob, longest side <= MAX (EXIF orientation applied)
async function shrink(file) {
  let src, w, h, url = null;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); w = src.width; h = src.height; }
  catch (e) {
    url = URL.createObjectURL(file);
    src = new Image(); src.src = url; await src.decode();
    w = src.naturalWidth; h = src.naturalHeight;
  }
  const k = Math.min(1, MAX / Math.max(w, h)), cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch); g.drawImage(src, 0, 0, cw, ch);
  src.close?.(); if (url) URL.revokeObjectURL(url);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', .86));
  return { blob, w: cw, h: ch };
}

export async function addFiles(files) {
  const list = [...files].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|heic|avif)$/i.test(f.name));
  let at = Date.now();
  for (const f of list) {
    try {
      const { blob, w, h } = await shrink(f);
      if (!blob) continue;
      if (online) { if (await api.addPoster(await b64(blob), w, h)) { dirty = true; continue; } }
      const rec = { id: `p${(at++).toString(36)}${Math.random().toString(36).slice(2, 5)}`, blob, w, h, at };
      await tx('readwrite', (s) => s.put(rec));
    } catch (e) { console.warn('poster skipped', f.name, e); }
  }
}

export async function remove(id) {
  if (online) { await api.removePoster(id); dirty = true; return; }
  try { await tx('readwrite', (s) => s.delete(id)); } catch (e) { /* ignore */ }
  if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id); }
}
export async function clear() {
  if (online) { await api.clearPosters(); dirty = true; return; }
  try { await tx('readwrite', (s) => s.clear()); } catch (e) { /* ignore */ }
  urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear();
}
