// The wall: every finished pass, newest first.
// Kept in localStorage for now, behind one small async object, so it can be swapped for an API (e.g. Vercel + Postgres + Blob) without touching the page.
//
// Entry: { id, by, at, color, gradient, name, signature, passPng, drinkArt, plateArt, song, artist, artwork, previewUrl, queue, demo? }
//   by        – device token of whoever made it (only they can remove it)
//   color     – the pass colour (hex); gradient – the drink's colours, [hex…]
//   signature – SVG path "d" in a 300×100 box
//   passPng / drinkArt / plateArt – image data URLs, shrunk on add (pass 480×600, art 256², WebP or JPEG)
import { makeArt } from '../games/drink/art.js';

const KEY = 'kb-wall', DEV = 'kb-device';
export const COLORS = ['#c8ff3d', '#ffc93d', '#ff7a3d', '#ff2fd0', '#7b2cff', '#3df2ff'];
export const BG = '#0b0b0c', CREAM = '#f6f1ea', COBALT = '#1d3cff';
export const onColor = (c) => (c === '#7b2cff' ? CREAM : BG);
export const softColor = (c) => (c === '#7b2cff' ? '#b294ff' : c);

export function deviceId() {
  try { let d = localStorage.getItem(DEV); if (!d) { d = 'd' + Math.random().toString(36).slice(2, 10); localStorage.setItem(DEV, d); } return d; } catch { return 'd-anon'; }
}
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
function write(list) {
  // if the browser runs out of room, drop the oldest demo entries first
  for (;;) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); return list; } catch (e) {
      const i = list.map((x) => !!x.demo).lastIndexOf(true);
      if (i < 0) throw e; list = list.slice(0, i).concat(list.slice(i + 1));
    }
  }
}

// ---------- images: keep every pass small enough for a grid (well under 200 KB)
const webp = (() => { try { const c = document.createElement('canvas'); c.width = c.height = 2; return c.toDataURL('image/webp').startsWith('data:image/webp'); } catch { return false; } })();
export const encode = (cv, q = 0.82) => cv.toDataURL(webp ? 'image/webp' : 'image/jpeg', q);
export const loadImg = (src, cors) => new Promise((res) => { if (!src) return res(null); const im = new Image(); if (cors) im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
export async function shrink(src, w, h = w, q = 0.82) {
  if (!src || typeof src !== 'string' || !src.startsWith('data:')) return src || null;
  const im = await loadImg(src); if (!im) return null;
  const k = Math.min(1, w / im.width, h / im.height);
  const cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
  const x = cv.getContext('2d'); x.fillStyle = BG; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(im, 0, 0, cv.width, cv.height);
  return encode(cv, q);
}

// ---------- the store (the only thing a backend needs to replace)
export const wall = {
  async list() { return read().sort((a, b) => b.at - a.at); },
  async add(entry) {
    const e = { ...entry };
    e.id = e.id || 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    e.by = e.by || deviceId(); e.at = e.at || Date.now();
    [e.passPng, e.drinkArt, e.plateArt] = await Promise.all([shrink(e.passPng, 480, 600), shrink(e.drinkArt, 256), shrink(e.plateArt, 256)]);
    write([e, ...read().filter((x) => x.id !== e.id)]);
    return e;
  },
  async remove(id, by = deviceId()) {
    const all = read(), e = all.find((x) => x.id === id);
    if (!e || e.by !== by) return false;
    write(all.filter((x) => x.id !== id)); return true;
  },
  async clear() { try { localStorage.removeItem(KEY); } catch { /* */ } },
};

// ---------- songs (same source as the roulette)
export async function searchSongs(term, { limit = 1, signal } = {}) {
  const r = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=${limit}`, { signal });
  const j = await r.json();
  return (j.results || []).filter((t) => t.previewUrl).map((t) => ({
    song: t.trackName, artist: t.artistName, previewUrl: t.previewUrl,
    artwork: (t.artworkUrl100 || t.artworkUrl60 || '').replace(/\d+x\d+bb/, '300x300bb'),
  }));
}
const SONGS = ['Dancing Queen ABBA', 'I Will Survive Gloria Gaynor', 'Africa Toto', 'Total Eclipse of the Heart Bonnie Tyler', 'Livin on a Prayer Bon Jovi',
  'Dont Stop Me Now Queen', 'Mr. Brightside The Killers', 'Toxic Britney Spears', 'Take On Me a-ha', 'I Wanna Dance with Somebody Whitney Houston',
  'Wannabe Spice Girls', 'Dancing On My Own Robyn', 'Waterloo ABBA', 'Since U Been Gone Kelly Clarkson', 'Bohemian Rhapsody Queen',
  'Torn Natalie Imbruglia', 'Valerie Amy Winehouse', 'Sweet Caroline Neil Diamond', 'Hey Ya OutKast', 'Believe Cher',
  'Euphoria Loreen', 'September Earth Wind Fire', 'Like a Prayer Madonna', 'The Final Countdown Europe', 'Call Me Maybe Carly Rae Jepsen',
  'Rasputin Boney M', 'Murder on the Dancefloor Sophie Ellis-Bextor', 'Shut Up and Dance Walk the Moon'];
const FALLBACK = SONGS.map((s) => ({ song: s, artist: '', previewUrl: '', artwork: '' }));
let songsP = null;
export function demoSongs() {
  songsP = songsP || Promise.all(SONGS.map((s) => searchSongs(s).then((r) => r[0] || null).catch(() => null)))
    .then((r) => { const ok = r.filter(Boolean); return ok.length ? ok : FALLBACK; });
  return songsP;
}

// ---------- seeded randomness
export const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (R, a) => a[Math.floor(R() * a.length)];

// ---------- demo art: the plate, as noodle line art on cobalt
export function noodleArt(seed, size = 256) {
  const R = rng(seed), cv = document.createElement('canvas'); cv.width = cv.height = size;
  const x = cv.getContext('2d'), s = size / 256;
  x.fillStyle = COBALT; x.fillRect(0, 0, size, size);
  x.strokeStyle = CREAM; x.fillStyle = CREAM; x.lineCap = 'round'; x.lineJoin = 'round';
  // side dishes
  for (let i = 0, n = 1 + Math.floor(R() * 3); i < n; i++) {
    const a = R() * 6.28, r = (26 + R() * 14) * s, cx = size / 2 + Math.cos(a) * 104 * s, cy = size / 2 + Math.sin(a) * 104 * s;
    x.lineWidth = 2.5 * s; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke();
    for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(cx + (R() - 0.5) * r, cy + (R() - 0.5) * r, (2 + R() * 3) * s, 0, 7); x.fill(); }
  }
  // the bowl
  const bx = size * (0.44 + R() * 0.12), by = size * (0.44 + R() * 0.12), br = size * (0.3 + R() * 0.05);
  x.fillStyle = COBALT; x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill();
  x.lineWidth = 3 * s; x.stroke(); x.lineWidth = 1.5 * s; x.beginPath(); x.arc(bx, by, br - 7 * s, 0, 7); x.stroke();
  // noodles: long wandering curves held inside the bowl
  x.save(); x.beginPath(); x.arc(bx, by, br - 9 * s, 0, 7); x.clip();
  const lw = (1.8 + R() * 1.6) * s, wav = 0.5 + R() * 1.5;
  for (let i = 0, n = 9 + Math.floor(R() * 6); i < n; i++) {
    let px = bx + (R() - 0.5) * br, py = by + (R() - 0.5) * br, a = R() * 6.28;
    x.lineWidth = lw; x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 90; k++) {
      a += Math.sin(k * 0.35 * wav + i) * 0.35 + (R() - 0.5) * 0.3;
      const dx = px - bx, dy = py - by; if (Math.hypot(dx, dy) > br * 0.8) a = Math.atan2(-dy, -dx) + (R() - 0.5);
      px += Math.cos(a) * 4 * s; py += Math.sin(a) * 4 * s; x.lineTo(px, py);
    }
    x.stroke();
  }
  // toppings
  x.fillStyle = CREAM;
  for (let i = 0, n = 2 + Math.floor(R() * 4); i < n; i++) { const a = R() * 6.28, d = R() * br * 0.5; x.beginPath(); x.ellipse(bx + Math.cos(a) * d, by + Math.sin(a) * d, (6 + R() * 6) * s, (4 + R() * 4) * s, R() * 3, 0, 7); x.fill(); }
  x.restore();
  // chopsticks
  const ca = -0.9 + R() * 0.5; x.lineWidth = 3.5 * s;
  for (const o of [-7, 7]) { x.beginPath(); x.moveTo(bx + Math.cos(ca) * br * 0.2 + o * s, by + Math.sin(ca) * br * 0.2); x.lineTo(bx + Math.cos(ca) * size + o * s * 1.6, by + Math.sin(ca) * size); x.stroke(); }
  return cv;
}

// ---------- demo signature: a quick scribble, as an SVG path in a 300×100 box
export function scribble(name, seed) {
  // a fast cursive: one loop or hump per letter, a big first letter, a slant, a flick under it
  const R = rng(seed), base = 64, slant = 0.32, pts = [];
  const add = (x, y) => pts.push([x + (base - y) * slant, y]);
  const letters = Math.max(3, Math.min(8, (name || 'xx').replace(/[^a-zA-Z]/g, '').length + 1 + Math.floor(R() * 2)));
  let x = 14 + R() * 10; add(x, base + 4);
  for (let i = 0; i < letters; i++) {
    const cap = i === 0, tall = cap || R() < 0.28, h = cap ? 46 + R() * 10 : tall ? 34 + R() * 10 : 12 + R() * 9, w = cap ? 30 + R() * 10 : 12 + R() * 12;
    if (cap || R() < 0.55) { add(x + w * 0.55, base - h); add(x + w * 0.1, base - h * 0.8); add(x + w * 0.45, base); }   // loop
    else { add(x + w * 0.25, base - h); add(x + w * 0.6, base - h * 0.6); add(x + w * 0.75, base + 1); }                // hump
    x += w; add(x, base - 3 - R() * 6);
  }
  add(x + 14, base - 10 - R() * 8);
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) { const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]; d += `Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`; }
  const ux = 20 + R() * 16, uy = 86 + R() * 5, uw = Math.min(250, x + 10);
  d += `M${ux.toFixed(1)} ${uy.toFixed(1)}Q${(ux + uw * 0.45).toFixed(1)} ${(uy - 6 - R() * 8).toFixed(1)} ${(ux + uw).toFixed(1)} ${(uy - 12 - R() * 6).toFixed(1)}`;
  return d;
}

// ---------- canvas helpers shared with the page
const FD = '"Bricolage Grotesque", sans-serif', FM = '"Space Mono", monospace', FS = '"Instrument Serif", serif';
export const fontsReady = () => Promise.all(['800 100px "Bricolage Grotesque"', '400 20px "Space Mono"', 'italic 400 20px "Instrument Serif"'].map((f) => document.fonts.load(f))).catch(() => {});
export function tf(x, size, kind = 'd') {
  x.font = kind === 'd' ? `800 ${size}px ${FD}` : kind === 'm' ? `400 ${size}px ${FM}` : `italic 400 ${size}px ${FS}`;
  try { x.fontStretch = kind === 'd' ? 'condensed' : 'normal'; } catch { /* */ }
  try { x.letterSpacing = kind === 'd' ? `${-size * 0.035}px` : kind === 'm' ? `${size * 0.1}px` : '0px'; } catch { /* */ }
}
export const fitText = (x, s, px, py, maxW) => { let t = s; while (t.length > 1 && x.measureText(t).width > maxW) t = t.slice(0, -2) + '…'; x.fillText(t, px, py); };
const hex3 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// redraw an image in two inks (lo → hi), posterised like a screenprint
export function tone(im, S, lo, hi, steps = 4) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d', { willReadFrequently: true });
  const r = Math.max(S / im.width, S / im.height), w = im.width * r, h = im.height * r; x.drawImage(im, (S - w) / 2, (S - h) / 2, w, h);
  try {
    const d = x.getImageData(0, 0, S, S), a = d.data, [cr, cg, cb] = hex3(hi), [br, bg, bb] = hex3(lo);
    let mn = 1, mx = 0; const L = new Float32Array(S * S);
    for (let i = 0; i < L.length; i++) { const j = i * 4, l = (0.3 * a[j] + 0.59 * a[j + 1] + 0.11 * a[j + 2]) / 255; L[i] = l; if (l < mn) mn = l; if (l > mx) mx = l; }
    for (let i = 0; i < L.length; i++) {
      let t = (L[i] - mn) / (mx - mn || 1); t = Math.round(Math.pow(t, 0.8) * steps) / steps;
      const j = i * 4; a[j] = br + (cr - br) * t; a[j + 1] = bg + (cg - bg) * t; a[j + 2] = bb + (cb - bb) * t; a[j + 3] = 255;
    }
    x.putImageData(d, 0, 0);
  } catch { /* cross-origin image: keep it as is */ }
  return cv;
}
export function strokePath(x, d, k, col, w = 3) { x.save(); x.scale(k, k); x.strokeStyle = col; x.lineWidth = w / k; x.lineCap = x.lineJoin = 'round'; x.stroke(new Path2D(d)); x.restore(); }

// ---------- a demo pass, in the layout of the real one (400×500, one colour on near-black)
export async function drawDemoPass(e, W = 400) {
  await fontsReady();
  const H = W * 1.25, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'), c = e.color, on = onColor(c), soft = softColor(c), m = 16, field = 196, colTop = 212, gap = 10, cw = (400 - 2 * m - 2 * gap) / 3;
  x.scale(W / 400, H / 500); x.fillStyle = BG; x.fillRect(0, 0, 400, 500);
  x.fillStyle = c; x.fillRect(0, 0, 400, field); x.fillStyle = on; tf(x, 8.5, 'm');
  x.textAlign = 'left'; x.fillText('MALMÖ OFFICE', m, 26); x.fillText('CHRISTMAS PARTY', m, 39);
  x.textAlign = 'right'; x.fillText(`NO. ${e.no || e.queue + 100}`, 400 - m, 26); x.fillText('WED 9 DEC', 400 - m, 39);
  tf(x, 100); const fs = Math.min(190, (100 * (400 - 2 * m + 8)) / x.measureText('09.12').width); tf(x, fs); x.textAlign = 'left'; x.fillText('09.12', m - fs * 0.04, field - 12);
  const [dImg, pImg] = await Promise.all([loadImg(e.drinkArt), loadImg(e.plateArt)]);
  const cols = [['16:00', 'OFFICE', 'Drink', 'THE DRINK'], ['18:00', 'SÅJJA', 'Noodles', 'THE PLATE'], ['LATER', 'CAMPING', e.song, e.artist || 'THE SONG']];
  cols.forEach(([w, p, label, k], i) => {
    const cx = m + i * (cw + gap), by = colTop + 14;
    x.fillStyle = soft; tf(x, 7.5, 'm'); x.textAlign = 'left'; x.fillText(w, cx, colTop + 6); x.textAlign = 'right'; x.fillText(p, cx + cw, colTop + 6);
    if (i === 2) {
      x.fillStyle = c; x.fillRect(cx, by, cw, cw); x.fillStyle = on; tf(x, 7, 'm'); x.textAlign = 'left'; x.fillText('IN THE QUEUE', cx + 7, by + 14);
      const q = String(e.queue).padStart(2, '0'); tf(x, 100); const qs = Math.min(92, (100 * (cw - 12)) / x.measureText(q).width); tf(x, qs); x.fillText(q, cx + 5, by + cw - 8);
    } else {
      const im = i ? pImg : dImg; if (im) x.drawImage(tone(im, 192, BG, c), cx, by, cw, cw);
      x.strokeStyle = c; x.lineWidth = 1.5; x.strokeRect(cx + 0.75, by + 0.75, cw - 1.5, cw - 1.5);
    }
    x.fillStyle = c; tf(x, 17); x.textAlign = 'left'; fitText(x, label, cx, by + cw + 20, cw);
    x.fillStyle = soft; tf(x, 7, 'm'); fitText(x, k.toUpperCase(), cx, by + cw + 33, cw);
  });
  x.fillStyle = c; x.fillRect(m, 394, 400 - 2 * m, 1.5);
  x.fillStyle = soft; tf(x, 7.5, 'm'); x.textAlign = 'left'; x.fillText('SIGNED', m, 414);
  x.save(); x.translate(m - 4, 418); strokePath(x, e.signature, 0.78, soft, 2.4); x.restore();
  for (let i = 0; i < 3; i++) { x.fillStyle = c; x.fillRect(400 - m - (2 - i) * 17 - 12, 500 - m - 12, 12, 12); }
  x.fillStyle = soft; x.textAlign = 'right'; x.fillText('MMXXVI', 400 - m, 500 - m - 20);
  return cv;
}

// ---------- fake entries
const NAMES = ['Ella', 'Oskar', 'Maja', 'Nils', 'Saga', 'Leo', 'Alva', 'Hugo', 'Freja', 'Elias', 'Ines', 'Theo', 'Lova', 'Malte', 'Ebba', 'Vera', 'Arvid', 'Ida', 'Sami', 'Noor',
  'J.', 'K.L.', 'M.', 'A.B.', 'R.', 'T.S.'];
const DRINK = ['#ff3b2f', '#ffc93d', '#c8ff3d', '#19d29a', '#3df2ff', '#3d5bff', '#7b2cff', '#ff2fd0', '#ff7a3d', '#f6f1ea', '#8a1c2b', '#2a1a0f'];
export async function fakeEntry(song, n, R = rng(Date.now() ^ (Math.random() * 1e9))) {
  const color = pick(R, COLORS), name = R() < 0.85 ? pick(R, NAMES) : '';
  const pours = Array.from({ length: 2 + Math.floor(R() * 3) }, () => ({ hex: pick(R, DRINK), amt: 0.2 + R() }));
  const drink = makeArt(pours, R() < 0.5, 256).canvas, plate = noodleArt(Math.floor(R() * 1e9), 256);
  const e = {
    demo: true, color, gradient: pours.map((p) => p.hex), name, signature: scribble(name, Math.floor(R() * 1e9)),
    drinkArt: encode(drink), plateArt: encode(plate),
    song: song.song, artist: song.artist, artwork: song.artwork, previewUrl: song.previewUrl, queue: n,
    no: 100 + Math.floor(R() * 900),
  };
  e.passPng = encode(await drawDemoPass(e, 400), 0.8);
  return e;
}

// fill an empty wall with ~24 demo passes
export async function seedDemo(count = 24, onEach) {
  const have = read(); if (have.length) return have;
  const songs = await demoSongs(), R = rng(20261209), now = Date.now(), out = [];
  for (let i = 0; i < count; i++) {
    const e = await fakeEntry(songs[i % songs.length], i + 1, rng(Math.floor(R() * 1e9)));
    e.id = 'demo' + i; e.by = 'demo'; e.at = now - (count - i) * 37 * 60e3;
    out.unshift(e); onEach?.(i + 1, count);
  }
  write(out); return out;
}
