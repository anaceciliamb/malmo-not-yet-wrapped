// Generative art for the drink. Pure 2D canvas, deterministic from the pours.
//   shaken   -> a multi-stop gradient built from the poured colours (OKLab), with an accent the mix "finds",
//               a soft swirl and grain.
//   unshaken -> the layers become a poster: bands in pour order and proportion, laid on a field
//               (arcs, waves, marbling, chevrons, rings) picked by the pours' own hash.
// Same pours -> same picture.

// ---------- colour
const s2l = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const l2s = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export function hexToLin(hex) { const n = parseInt(hex.slice(1), 16); return [s2l(((n >> 16) & 255) / 255), s2l(((n >> 8) & 255) / 255), s2l((n & 255) / 255)]; }
export function linToHex([r, g, b]) { return '#' + [r, g, b].map((v) => Math.round(clamp(l2s(clamp(v))) * 255).toString(16).padStart(2, '0')).join(''); }
export function toLab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export function fromLab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => clamp(v));
}
const lch = ([L, a, b]) => [L, Math.hypot(a, b), Math.atan2(b, a)];
const unlch = ([L, C, h]) => [L, C * Math.cos(h), C * Math.sin(h)];

// ---------- deterministic randomness from the pours
function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const keyOf = (pours) => pours.map((p) => `${p.hex}:${p.amt.toFixed(2)}`).join('|') || 'empty';

// ---------- the shaken gradient: stops in OKLab, dark at the bottom, light on top
export function gradientFor(pours) {
  const R = rng(hashStr('g' + keyOf(pours)));
  const tot = new Map();
  pours.forEach((p) => tot.set(p.hex, (tot.get(p.hex) || 0) + p.amt));
  let cols = [...tot.entries()].map(([hex, w]) => ({ lab: toLab(hexToLin(hex)), w }));
  if (!cols.length) cols = [{ lab: toLab(hexToLin('#c8ff3d')), w: 1 }];
  if (cols.length === 1) { // one colour: let it split into a family
    const [L, C, h] = lch(cols[0].lab);
    cols = [{ lab: unlch([L * 0.7, C * 1.1, h - 0.45]), w: 0.6 }, cols[0], { lab: unlch([Math.min(0.95, L + 0.12), C * 0.9, h + 0.5]), w: 0.6 }];
  }
  cols.sort((a, b) => a.lab[0] - b.lab[0]);
  const W = cols.reduce((s, c) => s + c.w, 0);
  const stops = [];
  // a deep version of the darkest at the bottom
  { const [L, C, h] = lch(cols[0].lab); stops.push({ p: 0, lab: unlch([L * 0.55, Math.min(0.3, C * 1.15), h - 0.25]) }); }
  let acc = 0;
  cols.forEach((c) => { acc += c.w; stops.push({ p: 0.1 + 0.75 * (acc - c.w / 2) / W, lab: c.lab }); });
  // the surprise: two most different colours meet, and the mix lands somewhere else on the wheel
  let bi = 0, bj = 1, bd = -1;
  for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) {
    const d = Math.hypot(...cols[i].lab.map((v, k) => v - cols[j].lab[k])); if (d > bd) { bd = d; bi = i; bj = j; }
  }
  const mid = cols[bi].lab.map((v, k) => (v + cols[bj].lab[k]) / 2);
  const [mL, mC, mh] = lch(mid);
  const accent = { p: 0, lab: unlch([clamp(mL + 0.06, 0.45, 0.9), clamp(Math.max(mC, 0.12) * 1.6, 0, 0.3), mh + (R() < 0.5 ? -1 : 1) * (0.5 + R() * 0.6)]) };
  const pi = stops.findIndex((s) => s.lab === cols[bi].lab), pj = stops.findIndex((s) => s.lab === cols[bj].lab);
  accent.p = (stops[pi].p + stops[pj].p) / 2 + (R() - 0.5) * 0.06;
  stops.push(accent);
  // a glow on top
  { const top = cols[cols.length - 1].lab; const [L, C, h] = lch(top); stops.push({ p: 1, lab: unlch([Math.min(0.97, L + 0.09), C * 0.75, h + 0.2]) }); }
  stops.sort((a, b) => a.p - b.p);
  const at = (t) => {
    t = clamp(t);
    let i = 0; while (i < stops.length - 2 && t > stops[i + 1].p) i++;
    const a = stops[i], b = stops[i + 1];
    let k = clamp((t - a.p) / Math.max(1e-4, b.p - a.p)); k = k * k * (3 - 2 * k);
    return fromLab(a.lab.map((v, n) => v + (b.lab[n] - v) * k));
  };
  return { at, palette: stops.map((s) => linToHex(fromLab(s.lab))), seed: R };
}

// ---------- the poster
const STYLES = ['arcs', 'waves', 'marble', 'chevron', 'rings'];
export function makeArt(pours, shaken, size = 512) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const x = cv.getContext('2d'), img = x.createImageData(size, size), D = img.data;
  const R = rng(hashStr((shaken ? 's' : 'l') + keyOf(pours)));
  const grain = 0.022;
  const put = (i, lin, n) => { D[i] = clamp(l2s(lin[0]) + n) * 255; D[i + 1] = clamp(l2s(lin[1]) + n) * 255; D[i + 2] = clamp(l2s(lin[2]) + n) * 255; D[i + 3] = 255; };
  let palette, style;
  if (shaken) {
    const G = gradientFor(pours); palette = G.palette; style = 'gradient';
    const s1 = R() * 6.28, s2 = R() * 6.28, s3 = R() * 6.28, cx = 0.35 + R() * 0.3, cy = 0.3 + R() * 0.4, tw = 0.6 + R() * 0.8;
    // lookup table so the per-pixel loop stays cheap
    const LUT = Array.from({ length: 256 }, (_, i) => G.at(i / 255));
    for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
      const u = px / size, v = 1 - py / size;
      const dx = u - cx, dy = v - cy, r = Math.hypot(dx, dy);
      const sw = Math.exp(-r * r * 6) * tw;               // a soft swirl around one point
      const a = Math.atan2(dy, dx) + sw * 2.4;
      let t = v + 0.06 * Math.sin(6.283 * (u * 1.1 + v * 0.6) + s1) + 0.035 * Math.sin(6.283 * (u * 2.3 - v * 1.7) + s2);
      t += 0.07 * sw * Math.sin(a * 2 + r * 10 + s3);
      put((py * size + px) * 4, LUT[Math.round(clamp(t) * 255)], (Math.random() - 0.5) * grain * 2);
    }
  } else {
    const bands = pours.length ? pours : [{ hex: '#c8ff3d', amt: 1 }];
    const W = bands.reduce((s, b) => s + b.amt, 0);
    const edges = []; let acc = 0; bands.forEach((b) => { acc += b.amt / W; edges.push(acc); });
    const cols = bands.map((b) => hexToLin(b.hex));
    palette = [...new Set(bands.map((b) => b.hex))];
    style = STYLES[Math.floor(R() * STYLES.length)];
    // more pours -> fewer repeats, so it never turns to noise
    const rep = Math.max(1, Math.round((1 + R() * 2.4) * Math.min(1, 3 / bands.length + 0.4)));
    const A = 0.05 + R() * 0.09, fq = 1 + Math.floor(R() * 3), ph = R() * 6.28, cx = 0.2 + R() * 0.6, cy = R() < 0.5 ? -0.18 : 0.15 + R() * 0.7;
    const field = (u, v) => {
      switch (style) {
        case 'arcs': return Math.hypot(u - cx, v + 0.2) / 1.35;
        case 'waves': return v + A * Math.sin(6.283 * fq * u + ph) + A * 0.4 * Math.sin(6.283 * fq * 2.3 * u + ph * 1.7);
        case 'marble': return v + 0.09 * Math.sin(6.283 * (u * 1.3 + 0.35 * Math.sin(6.283 * v * 1.6 + ph))) + 0.035 * Math.sin(6.283 * u * 6) * Math.sin(6.283 * v * 2 + ph);
        case 'chevron': return v * 0.85 + A * 1.6 * Math.abs(((u * fq + ph) % 1) - 0.5) * 2;
        default: return Math.hypot(u - cx, v - cy) / 1.1;
      }
    };
    const band = (f) => {
      let g = f * rep; const k = Math.floor(g); g -= k; if (k & 1) g = 1 - g;   // mirror every other repeat
      let i = 0; while (i < edges.length - 1 && g > edges[i]) i++;
      return i;
    };
    const ss = 2, inv = 1 / (size * ss);
    for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const c = cols[band(clamp(field((px * ss + sx + 0.5) * inv, 1 - (py * ss + sy + 0.5) * inv), 0, 0.9999))];
        r += c[0]; g += c[1]; b += c[2];
      }
      put((py * size + px) * 4, [r / 4, g / 4, b / 4], (Math.random() - 0.5) * grain);
    }
  }
  x.putImageData(img, 0, 0);
  return { canvas: cv, palette, style };
}
