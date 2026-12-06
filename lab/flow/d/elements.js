// Result elements, in the bg engine's look (chrome + neon studio env + coloured rim lights).
// Shared by flow D (live, inside the bg scene's foreground layer) and the wall (offscreen stills).
//
//   import { buildResult, renderStill, DRINK_STYLES } from '../flow/d/elements.js';
//   const obj = buildResult('drink', { name, colors, shaken }, { drinkStyle: 'martini' }); scene.add(obj); ... obj.userData.dispose();
//   const canvas = await renderStill('karaoke', { song, artist, preview }, { size: 512 });
//
// buildResult(kind, payload, opts) -> THREE.Group
//   Normalised: the larger of width/height is 1, origin at the bounding-box centre.
//   userData: { kind, dispose(), tick(t, dt), poke(strength), box:{w,h,d}, items? (dumplings: one Object3D per dumpling) }
//   kinds: 'drink' | 'dumplings' | 'karaoke' (chrome mic). The karaoke ticket is typography in the pass, not 3D.
//   opts: { drinkStyle: 'martini'|'etched' } (only for old drink payloads: with payload.model it is the game's own drink,
//   games/drink/model.js; its userData also has prepare(renderer), call it before compiling)
// renderStill(kind, payload, { size = 512, drinkStyle = 'martini', angle = 0, palette }) -> Promise<HTMLCanvasElement>
//   Transparent background, lit like the bg engine, object centred and filling the frame. `angle` = yaw in radians.
//   `palette` (optional, 4 hex) tints the studio reflections and rim lights; defaults to the engine's 'ice' gradient.
// Fonts: text (flag, etched print) needs the site fonts. renderStill waits for them; call `await fontsReady()` before buildResult.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildDrinkModel, isDrinkModel } from '../../games/drink/model.js';
import { buildTicket } from './ticket3d.js';

export const DRINK_STYLES = ['martini', 'etched'];
export const DEFAULT_PALETTE = ['#3df2ff', '#7b5cff', '#3d7bff', '#b45cff'];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V2 = (x, y) => new THREE.Vector2(x, y);
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const lum = (hex) => { const c = new THREE.Color(hex); return .2126 * c.r + .7152 * c.g + .0722 * c.b; };
const canvasTex = (w, h, draw, srgb = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};
// the bg engine's chrome (office.js chrome())
export const chromeMat = (col = '#ffffff', o = {}) => new THREE.MeshPhysicalMaterial({
  color: col, metalness: 1, roughness: .1, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 820],
  clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.5, ...o,
});

// ===================================================================== fonts
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,300..800&family=Instrument+Sans:wght@400;500;600&family=Instrument+Serif:ital@0;1&family=Space+Mono:wght@400;700&display=swap';
const SERIF = '"Instrument Serif", Georgia, "Times New Roman", serif';   // drink names: set like a menu, not a poster
let fontsP = null;
export function fontsReady() {
  if (fontsP) return fontsP;
  if (![...document.querySelectorAll('link[rel="stylesheet"]')].some((l) => /Bricolage/.test(l.href))) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONT_CSS; document.head.appendChild(l);
  }
  const faces = ['800 100px "Bricolage Grotesque"', 'italic 60px "Instrument Serif"', '700 20px "Space Mono"'];
  fontsP = Promise.race([
    (async () => { for (let i = 0; i < 20 && ![...document.styleSheets].some((s) => /Bricolage/.test(s.href || '')); i++) await new Promise((r) => setTimeout(r, 50)); await Promise.all(faces.map((f) => document.fonts.load(f).catch(() => null))); })(),
    new Promise((r) => setTimeout(r, 3000)),
  ]);
  return fontsP;
}

// ===================================================================== shared (lazy, module-level; never disposed)
const shared = {};
const once = (k, f) => (shared[k] ||= f());

// xiaolongbao with UVs (for textured coatings) and seam-free normals.
// With `sh` (the dumpling game's payload `shape`), it is rebuilt from the player's own fold: pleat ridges at the angles
// they pinched (size, width, lean), crown tightness, a folded half-moon when sealed with few pleats, flaps in the gaps,
// a lopsided wall, lumps, the dent and the squash. An approximation of the game's mesh, at bg scale and orientation.
const TAU = Math.PI * 2, D2R = Math.PI / 180;
const wrapA = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
function dumplingGeometry(sh = null) {
  const g = new THREE.SphereGeometry(1, 96, 64);
  const p = g.attributes.position, v = new THREE.Vector3();
  const S = sh ? readShape(sh) : null;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const y = v.y, t = (y + 1) / 2, phi = Math.atan2(v.z, v.x);
    let rr = Math.hypot(v.x, v.z), ny = y < 0 ? y * .5 : y * .92;
    if (!S) {
      rr *= 1 + .1 * Math.exp(-((t - .42) ** 2) / .03);
      const pinch = ss(.5, 1, t); rr *= 1 - .5 * pinch * pinch;
      const amp = .085 * ss(.32, .9, t) * (1 - ss(.94, 1, t)), pleat = Math.sin(phi * 13 + t * 7);
      rr *= 1 + amp * pleat; ny += amp * .5 * pleat; ny += .2 * ss(.86, 1, t);
      p.setXYZ(i, Math.cos(phi) * rr, ny, Math.sin(phi) * rr);
      continue;
    }
    // ---- from the player's shape
    rr *= 1 + (.1 + .08 * S.bulge) * Math.exp(-((t - .42) ** 2) / .03);
    const pinch = ss(.5, 1, t); rr *= 1 - (.38 + .2 * S.crown) * (1 - .7 * S.taco) * pinch * pinch;
    const band = ss(.32, .9, t) * (1 - ss(.94, 1, t));
    let ridge = 0;
    for (const q of S.pleats) { const d = wrapA(phi - q.phi - q.lean * (t - .75)); ridge += q.amp * Math.exp(-d * d * q.inv); }
    ridge = Math.min(ridge, 2.2);
    let fl = 0; for (const q of S.flaps) { const d = wrapA(phi - q.phi); fl += q.amt * Math.exp(-d * d / (2 * q.w * q.w)); }
    const lop = S.lop * Math.cos(phi - S.lopA) + S.uneven * (.6 * Math.cos(2 * phi + 1.3) + .4 * Math.cos(3 * phi + .4));
    const lump = S.bulge * (.55 * Math.cos(2 * phi + S.seedA) + .45 * Math.cos(3 * phi + S.seedB)) * Math.sin(Math.PI * t);
    let dent = 0; if (S.dent) { const d = wrapA(phi - S.dent.phi); dent = S.dent.depth * Math.exp(-d * d / .25 - ((t - S.dent.at) ** 2) / .02); }
    rr *= (1 + .12 * band * ridge) * (1 - .14 * lop) * (1 + .06 * lump) * (1 - dent) * (1 + .5 * fl * ss(.6, 1, t));
    ny += .05 * band * ridge + (.12 + .14 * S.crown) * (1 - S.taco) * ss(.86, 1, t) - S.sag * .12 * ss(.5, 1, t);
    let x = Math.cos(phi) * rr, z = Math.sin(phi) * rr;
    // sealed with few pleats: a folded half-moon (pressed flat across the fold, a raised crest along it)
    if (S.taco) {
      const u = x * S.ca + z * S.sa, w = -x * S.sa + z * S.ca, wk = 1 - S.taco * (.4 + .45 * ss(.2, .95, t));
      ny += S.taco * .55 * ss(.25, 1, t) * (Math.sqrt(Math.max(0, 1 - (u / 1.05) ** 2)) - .35);
      x = u * S.ca - w * wk * S.sa; z = u * S.sa + w * wk * S.ca;
    }
    // bunched pleats pull it over
    const lw = ss(.25, 1, t) * .3; x += S.lx * lw; z += S.lz * lw;
    p.setXYZ(i, x * S.sxz, ny * S.sq, z * S.sxz);
  }
  const tmp = g.clone(); tmp.deleteAttribute('normal'); tmp.deleteAttribute('uv');
  const m = mergeVertices(tmp, 1e-4); m.computeVertexNormals();
  const key = (x, y, z) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
  const map = new Map(), mp = m.attributes.position, mn = m.attributes.normal;
  for (let i = 0; i < mp.count; i++) map.set(key(mp.getX(i), mp.getY(i), mp.getZ(i)), i);
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const j = map.get(key(p.getX(i), p.getY(i), p.getZ(i))); if (j != null) n.setXYZ(i, mn.getX(j), mn.getY(j), mn.getZ(j)); }
  tmp.dispose(); m.dispose();
  g.translate(0, -.12, 0); g.computeBoundingSphere();
  return g;
}
function readShape(sh) {
  const n = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
  const pl = Array.isArray(sh.pleats) ? sh.pleats.slice(0, 16) : [];
  const sig0 = clamp((TAU / Math.max(pl.length, 3)) * .22, .14, .32);
  const r = rng(n(sh.seed, 7) | 0);
  const lean = sh.lean || {}, lop = sh.wrapper?.lop || {}, body = sh.body || {}, dent = body.dent;
  const taco = clamp(n(sh.taco), 0, 1), ta = n(sh.tacoAxis) * D2R, sq = clamp(n(body.squash, 1), .8, 1.15);
  return {
    pleats: pl.map((q) => { const sg = sig0 * clamp(n(q.width, 1), .4, 2); return { phi: n(q.deg) * D2R, amp: clamp(n(q.amp, 1), 0, 1.6) * (1 + .4 * n(q.crumple)), lean: n(q.lean), inv: 1 / (2 * sg * sg) }; }),
    flaps: (sh.flaps || []).slice(0, 8).map((q) => ({ phi: n(q.deg) * D2R, amt: clamp(n(q.amt), 0, 1), w: Math.max(.08, n(q.width, .2)) })),
    crown: clamp(n(sh.crown, .5), 0, 1), taco, ca: Math.cos(ta), sa: Math.sin(ta),
    bulge: clamp(n(sh.filling?.bulge ?? sh.bulge), 0, 1), sag: clamp(n(sh.filling?.sag), 0, 1),
    lop: clamp(n(lop.amt), 0, .6), lopA: n(lop.deg) * D2R, uneven: clamp(n(sh.wrapper?.uneven), 0, 1),
    lx: n(lean.amt) * Math.cos(n(lean.deg) * D2R), lz: n(lean.amt) * Math.sin(n(lean.deg) * D2R),
    dent: dent ? { phi: n(dent.deg) * D2R, at: n(dent.at, .6), depth: clamp(n(dent.depth), 0, .2) } : null,
    sq, sxz: 1 / Math.sqrt(sq), seedA: r() * TAU, seedB: r() * TAU,
  };
}
// the player's own wrapper, as the game exported it (shape.mesh: apex + nr rings x ns segments, int16 base64).
// A thin sheet (draw it double-sided). Scaled and placed like dumplingGeometry: widest radius 1, sitting on y ~ -.62.
function meshGeometry(M) {
  const bin = atob(M.d), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
  const q = new Int16Array(b.buffer), nr = M.nr | 0, ns = M.ns | 0, k = (+M.s || 1) / 32767;
  if (q.length !== (1 + nr * ns) * 3) throw new Error('mesh size');
  const nc = ns + 1, nV = 1 + nr * nc, pos = new Float32Array(nV * 3), uv = new Float32Array(nV * 2), idx = [];
  const src = (i, j) => (i === 0 ? 0 : 1 + (i - 1) * ns + (j % ns));
  for (let c = 0; c < 3; c++) pos[c] = q[c] * k;
  uv[0] = .5; uv[1] = 0;
  for (let i = 1; i <= nr; i++) for (let j = 0; j <= ns; j++) {
    const v = 1 + (i - 1) * nc + j, s0 = src(i, j);
    for (let c = 0; c < 3; c++) pos[v * 3 + c] = q[s0 * 3 + c] * k;
    uv[v * 2] = j / ns; uv[v * 2 + 1] = i / nr;
    if (j === ns) continue;
    if (i === 1) idx.push(0, v + 1, v); else { const a = v, bb = v + 1, c = a - nc, d = bb - nc; idx.push(c, d, a, d, bb, a); }
  }
  // centre, widest radius 1, bottom at the usual place
  let cx = 0, cz = 0, y0 = Infinity; for (let v = 0; v < nV; v++) { cx += pos[v * 3]; cz += pos[v * 3 + 2]; y0 = Math.min(y0, pos[v * 3 + 1]); }
  cx /= nV; cz /= nV;
  let rmax = 0; for (let v = 0; v < nV; v++) rmax = Math.max(rmax, Math.hypot(pos[v * 3] - cx, pos[v * 3 + 2] - cz));
  const sc = 1 / (rmax || 1);
  for (let v = 0; v < nV; v++) { pos[v * 3] = (pos[v * 3] - cx) * sc; pos[v * 3 + 1] = (pos[v * 3 + 1] - y0) * sc - .62; pos[v * 3 + 2] = (pos[v * 3 + 2] - cz) * sc; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  const nm = g.attributes.normal.array;   // weld the seam
  for (let i = 1; i <= nr; i++) {
    const a = (1 + (i - 1) * nc) * 3, e = (1 + (i - 1) * nc + ns) * 3;
    let x = nm[a] + nm[e], y = nm[a + 1] + nm[e + 1], z = nm[a + 2] + nm[e + 2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    nm[a] = nm[e] = x; nm[a + 1] = nm[e + 1] = y; nm[a + 2] = nm[e + 2] = z;
  }
  g.userData.sheet = true; g.computeBoundingSphere();
  return g;
}

// one geometry per distinct shape (cached: the wall rebuilds the same few again and again)
const shapeGeos = new Map();
export function dumplingGeo(sh) {
  if (!sh || typeof sh !== 'object') return once('dumplingGeo', dumplingGeometry);
  const k = hash(JSON.stringify(sh));
  const make = () => { if (sh.mesh?.d) { try { return meshGeometry(sh.mesh); } catch (e) { /* fall back to the approximation */ } } return dumplingGeometry(sh); };
  if (!shapeGeos.has(k)) { if (shapeGeos.size > 48) { const [k0, g0] = shapeGeos.entries().next().value; g0.dispose(); shapeGeos.delete(k0); } shapeGeos.set(k, make()); }
  return shapeGeos.get(k);
}
function crackleMaps() {
  const S = 256, N = 34, pts = [], r = rng(7);
  for (let i = 0; i < N; i++) pts.push([r() * S, r() * S, r()]);
  const col = document.createElement('canvas'), rough = document.createElement('canvas'), bump = document.createElement('canvas');
  [col, rough, bump].forEach((c) => { c.width = c.height = S; });
  const ci = col.getContext('2d').createImageData(S, S), ri = rough.getContext('2d').createImageData(S, S), bi = bump.getContext('2d').createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let d1 = 1e9, d2 = 1e9, id = 0;
    for (let k = 0; k < N; k++) {
      let dx = Math.abs(x - pts[k][0]), dy = Math.abs(y - pts[k][1]); dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy);
      const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; id = k; } else if (d < d2) d2 = d;
    }
    const e = Math.sqrt(d2) - Math.sqrt(d1), crack = 1 - ss(.4, 2.2, e), tone = pts[id][2];
    const o = (y * S + x) * 4;
    ci.data[o] = lerp(lerp(255, 214, tone), 92, crack); ci.data[o + 1] = lerp(lerp(222, 160, tone), 34, crack); ci.data[o + 2] = lerp(lerp(140, 70, tone), 22, crack); ci.data[o + 3] = 255;
    const rv = lerp(lerp(.12, .34, tone), .85, crack) * 255; ri.data[o] = ri.data[o + 1] = ri.data[o + 2] = rv; ri.data[o + 3] = 255;
    const bv = (1 - crack) * (.85 + .15 * tone) * 255; bi.data[o] = bi.data[o + 1] = bi.data[o + 2] = bv; bi.data[o + 3] = 255;
  }
  col.getContext('2d').putImageData(ci, 0, 0); rough.getContext('2d').putImageData(ri, 0, 0); bump.getContext('2d').putImageData(bi, 0, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: T(col, true), rough: T(rough), bump: T(bump) };
}
function swirlMap(freq = 1, bands = 3) {
  const t = canvasTex(256, 256, (g, w, h) => {
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w * Math.PI * 2, v = y / h * Math.PI * 2;
      const warp = Math.sin(u * 2 * freq + Math.sin(v * 3) * 1.5) + Math.sin(v * 2 * freq + Math.cos(u * 3) * 1.2);
      const val = .5 + .5 * Math.sin(warp * bands + u + v);
      const o = (y * w + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = val * 255; im.data[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// ===================================================================== dumpling coatings
export const COATINGS = {
  titanium: () => new THREE.MeshPhysicalMaterial({ color: '#d4d6e6', metalness: 1, roughness: .24, iridescence: 1, iridescenceIOR: 2.2, iridescenceThicknessRange: [300, 470], iridescenceThicknessMap: once('swirlSoft', () => swirlMap(.5, 1.2)), clearcoat: .4, clearcoatRoughness: .2, envMapIntensity: 1.7 }),
  oilslick: () => new THREE.MeshPhysicalMaterial({ color: '#34343e', metalness: 1, roughness: .06, iridescence: 1, iridescenceIOR: 1.55, iridescenceThicknessRange: [120, 1000], iridescenceThicknessMap: once('swirl', () => swirlMap(1, 3)), clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 2.2 }),
  rosegold: () => new THREE.MeshPhysicalMaterial({ color: '#f5b8a2', metalness: 1, roughness: .15, clearcoat: .6, clearcoatRoughness: .1, iridescence: .12, iridescenceIOR: 1.4, envMapIntensity: 1.7 }),
  goldleaf: () => { const c = once('crackle', crackleMaps); return new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: c.map, roughnessMap: c.rough, roughness: 1, bumpMap: c.bump, bumpScale: 2.2, metalness: 1, clearcoat: .25, clearcoatRoughness: .3, envMapIntensity: 1.9 }); },
  holo: () => { const c = once('crackle', crackleMaps); return new THREE.MeshPhysicalMaterial({ color: '#f4f6ff', metalness: 1, roughness: .07, bumpMap: c.bump, bumpScale: .9, iridescence: 1, iridescenceIOR: 1.3, iridescenceThicknessRange: [250, 1300], iridescenceThicknessMap: once('swirlHolo', () => swirlMap(2, 6)), clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 2 }); },
  enamel: () => new THREE.MeshPhysicalMaterial({ color: '#e0103e', metalness: .55, roughness: .3, clearcoat: 1, clearcoatRoughness: .02, sheen: .4, sheenColor: new THREE.Color('#ff7a9a'), envMapIntensity: 1.5 }),
};
export const COATING_IDS = Object.keys(COATINGS);

// ===================================================================== glass (shared look for both drinks)
// Clear glass on a transparent canvas: reflections + fresnel opacity, a thin dark refraction line at the silhouette,
// and a bright rounded rim. No transmission pass (the scene behind is a separate canvas).
function glassMaterials() {
  const shell = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: .03, transparent: true, premultipliedAlpha: true, side: THREE.DoubleSide, depthWrite: false,
    envMapIntensity: 2.6, clearcoat: 1, clearcoatRoughness: .02, iridescence: .35, iridescenceIOR: 1.35, iridescenceThicknessRange: [200, 600] });
  shell.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float frs = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
      float lum = dot(outgoingLight, vec3(.3, .59, .11));
      gl_FragColor.a = clamp(.02 + pow(frs, 2.8) * .8 + lum * .16, 0., 1.);`);
  };
  const edge = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vV))); float a = smoothstep(.55, 1., f) * .5; gl_FragColor = vec4(vec3(.02,.015,.04)*a, a); }',
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  const rim = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: .2, roughness: .04, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 3.2, emissive: '#ffffff', emissiveIntensity: .18, transparent: true, opacity: .92 });
  return { shell, edge, rim };
}

// liquid: gradient if shaken, crisp layers if not; darker and thicker at the silhouette, lighter meniscus on top
const LIQ_V = `varying float vH; varying vec3 vN; varying vec3 vV; varying float vTop; uniform float uY0; uniform float uY1;
  void main(){ vH = clamp((position.y - uY0) / (uY1 - uY0), 0., 1.); vTop = step(.6, normal.y); vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const LIQ_F = `uniform vec3 uC[4]; uniform float uN; uniform float uShaken; uniform float uT; varying float vH; varying vec3 vN; varying vec3 vV; varying float vTop;
  vec3 grad(float h){ float x = h * (uN - 1.); vec3 c = uC[0];
    c = mix(c, uC[1], smoothstep(0., 1., x)); c = mix(c, uC[2], smoothstep(1., 2., x) * step(2.5, uN)); c = mix(c, uC[3], smoothstep(2., 3., x) * step(3.5, uN)); return c; }
  vec3 bands(float h){ float x = h * uN; float i = floor(x); float f = fract(x); vec3 a = uC[0];
    if (i >= 1.) a = uC[1]; if (i >= 2.) a = uC[2]; if (i >= 3.) a = uC[3];
    float line = (1. - smoothstep(0., .035, f)) * step(.5, i);
    return a * (.86 + .14 * smoothstep(0., .5, f)) + vec3(.1) * line; }
  void main(){
    float h = vH + sin(vH * 9. + uT * .8) * .01 * uShaken;
    vec3 c = mix(bands(h), grad(h), uShaken);
    if (vTop > .5) c = mix(uShaken > .5 ? grad(1.) : uC[int(clamp(uN - 1., 0., 3.))], vec3(1.), .22);
    float facing = clamp(dot(normalize(vN), normalize(vV)), 0., 1.);
    c *= .58 + .55 * facing;
    c += pow(1. - facing, 3.) * .16;
    c += pow(max(0., dot(reflect(-normalize(vV), normalize(vN)), normalize(vec3(-.4, .7, .6)))), 24.) * .3;
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
  }`;
const liquidMat = (colors, shaken, y0, y1) => new THREE.ShaderMaterial({ vertexShader: LIQ_V, fragmentShader: LIQ_F,
  uniforms: { uC: { value: [0, 1, 2, 3].map((i) => new THREE.Color(colors[Math.min(i, colors.length - 1)])) }, uN: { value: colors.length }, uShaken: { value: shaken ? 1 : 0 }, uT: { value: 0 }, uY0: { value: y0 }, uY1: { value: y1 } } });

// ===================================================================== paper flag (martini)
const splitName = (name, max = 11) => {
  const w = name.split(/\s+/);
  if (name.length <= max || w.length < 2) return [name];
  let best = [name], bd = 1e9;
  for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '); const d = Math.abs(a.length - b.length); if (d < bd) { bd = d; best = [a, b]; } }
  return best;
};
function paperTexture(lines, colors) {
  const fs = 168, lh = fs * .92, padX = 64, padY = 50, stripe = 18, notch = 70;
  const m = document.createElement('canvas').getContext('2d');
  const font = `italic 400 ${fs}px ${SERIF}`; m.font = font;
  let tw = Math.max(...lines.map((l) => m.measureText(l).width));
  const W = Math.ceil(Math.min(2000, tw + padX * 2 + notch)), H = Math.ceil(lines.length * lh + padY * 2 + stripe);
  const scale = tw > W - padX * 2 - notch ? (W - padX * 2 - notch) / tw : 1;
  const r = rng(hash(lines.join()));
  const tex = canvasTex(W, H, (g) => {
    // paper: warm white, fibres + tooth
    g.fillStyle = '#f7f2e8'; g.fillRect(0, 0, W, H);
    const im = g.getImageData(0, 0, W, H), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const n = (r() - .5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n - 1; }
    g.putImageData(im, 0, 0);
    g.lineCap = 'round';
    for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(120,100,70,${.03 + r() * .05})`; g.lineWidth = .8 + r(); const x = r() * W, y = r() * H, a = r() * Math.PI, l = 6 + r() * 18; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    // fold shading next to the pick (left edge), slight warmth at the free end
    const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(60,40,20,.16)'); gr.addColorStop(.05, 'rgba(60,40,20,0)'); gr.addColorStop(.85, 'rgba(60,40,20,0)'); gr.addColorStop(1, 'rgba(60,40,20,.07)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // drink colours: a printed band along the bottom
    const cw = (W - notch) / colors.length;
    colors.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * cw, H - stripe, cw + 1, stripe); });
    // the name, printed: crisp, near black
    g.save(); g.translate(padX, padY + lh * .5); g.scale(scale, 1);
    g.fillStyle = '#131017'; g.font = font; g.textBaseline = 'middle'; g.textAlign = 'left';
    if ('letterSpacing' in g) g.letterSpacing = '1px';
    lines.forEach((l, i) => g.fillText(l, 0, i * lh + fs * .02));
    g.restore();
    // swallowtail cut at the free end (alpha)
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(W, 0); g.lineTo(W - notch, H / 2); g.lineTo(W, H); g.closePath(); g.fill();
    g.globalCompositeOperation = 'source-over';
  });
  return { tex, aspect: W / H };
}
const FLAG_V = `uniform float uT; uniform float uAmp; uniform float uSide; varying vec2 vUv; varying float vS;
  void main(){ vUv = uv; vec3 p = position; float u = uv.x;
    float curl = sin(u * 1.5708) * 1.6 + u * u * 1.4;                              // paper bows away from the pick
    float wave = sin(u * 5. - uT * 6.) * uAmp * 2.2 * u;
    p.z += (curl + wave) + uSide * (.22 + u * u * u * .9);                          // two glued halves, the free end opens a little
    p.y -= u * u * .5;                                                              // slight droop
    vS = cos(u * 5. - uT * 6.) * uAmp * u - u * .12;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`;
const FLAG_F = `uniform sampler2D map; uniform float uSide; varying vec2 vUv; varying float vS;
  void main(){ vec4 t = texture2D(map, vec2(uSide < 0. ? 1. - vUv.x : vUv.x, vUv.y)); if (t.a < .5) discard;
    vec3 c = t.rgb * (.93 + .1 * vS);
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// ===================================================================== builders
const wrap = (kind, content, extra = {}) => {
  // normalise: larger of w/h = 1, origin at bbox centre
  const box = new THREE.Box3().setFromObject(content, true), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const s = 1 / Math.max(size.x, size.y);
  const norm = new THREE.Group(); norm.scale.setScalar(s); norm.add(content); content.position.sub(c);
  const out = new THREE.Group(); out.name = `result:${kind}`; out.add(norm);
  out.userData = { kind, box: { w: size.x * s, h: size.y * s, d: size.z * s }, tick() {}, poke() {}, dispose() {}, ...extra };
  return out;
};
const disposer = (list) => () => list.forEach((x) => x?.dispose?.());

// the wooden pick through an olive, with the drink's name on a paper flag (martini units: bowl 60..122, rim radius 56)
function oliveFlag(r, colors, K) {
  // pick: wooden, through an olive (red pimento at the top end), resting against the rim
  const a = new THREE.Vector3(7, 78, 3), b = new THREE.Vector3(-5, 170, 7), dir = b.clone().sub(a).normalize();
  const pickG = K(new THREE.CylinderGeometry(.95, .95, a.distanceTo(b), 12)); const woodM = K(new THREE.MeshPhysicalMaterial({ color: '#d8b07a', roughness: .55, metalness: 0, sheen: .3, sheenColor: new THREE.Color('#fff1d6'), envMapIntensity: .9 }));
  const pick = new THREE.Mesh(pickG, woodM); pick.position.copy(a).add(b).multiplyScalar(.5); pick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const tipG = K(new THREE.ConeGeometry(.95, 4, 12)); const tip = new THREE.Mesh(tipG, woodM); tip.position.copy(a).addScaledVector(dir, -2); tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
  const oliveG = K(new THREE.SphereGeometry(8.2, 48, 32)); const oliveM = K(new THREE.MeshPhysicalMaterial({ color: '#a3b544', emissive: '#2a3308', roughness: .3, metalness: 0, clearcoat: 1, clearcoatRoughness: .1, sheen: .8, sheenColor: new THREE.Color('#e8ff8a'), envMapIntensity: 2.2 }));
  const olive = new THREE.Group(); olive.position.copy(a).lerp(b, .41); olive.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const oliveMesh = new THREE.Mesh(oliveG, oliveM); oliveMesh.scale.set(1, 1.32, 1);
  const pimG = K(new THREE.SphereGeometry(3.7, 24, 16)); const pimM = K(new THREE.MeshPhysicalMaterial({ color: '#ff2a1a', emissive: '#5a0804', roughness: .35, clearcoat: .8, clearcoatRoughness: .2, sheen: .4, sheenColor: new THREE.Color('#ff8a6a'), envMapIntensity: 2 }));
  const pim = new THREE.Mesh(pimG, pimM); pim.position.y = 9.9; pim.scale.set(1.05, .75, 1.05);
  olive.add(oliveMesh, pim); olive.rotateY(.6);
  // paper flag folded round the top of the pick
  const name = String(r.name || 'House special').trim().slice(0, 28);
  const lines = splitName(name);
  const pt = paperTexture(lines, colors); K(pt.tex);
  const fh = lines.length > 1 ? 40 : 25, fw = Math.min(118, fh * pt.aspect);
  const flagG = K(new THREE.PlaneGeometry(fw, fh, 32, 4)); flagG.translate(fw / 2, 0, 0);
  const mkFlag = (side) => new THREE.ShaderMaterial({ vertexShader: FLAG_V, fragmentShader: FLAG_F, side: side > 0 ? THREE.FrontSide : THREE.BackSide, uniforms: { map: { value: pt.tex }, uT: { value: 0 }, uAmp: { value: .1 }, uSide: { value: side } } });
  const fFront = K(mkFlag(1)), fBack = K(mkFlag(-1));
  const flag = new THREE.Group();
  const flagA = new THREE.Mesh(flagG, fFront), flagB = new THREE.Mesh(flagG, fBack); flagA.renderOrder = flagB.renderOrder = 7;
  const sleeveG = K(new THREE.CylinderGeometry(1.7, 1.7, fh, 14, 1, true)); const sleeveM = K(new THREE.MeshStandardMaterial({ color: '#efe8da', roughness: .85, side: THREE.DoubleSide }));
  const sleeve = new THREE.Mesh(sleeveG, sleeveM);
  // small soft shadow the flag casts behind it
  const shTex = K(canvasTex(128, 64, (g, w, h) => { g.filter = 'blur(9px)'; g.fillStyle = 'rgba(0,0,0,1)'; g.fillRect(18, 16, w - 36, h - 32); }));
  const shM = K(new THREE.MeshBasicMaterial({ map: shTex, transparent: true, opacity: .32, depthWrite: false, color: '#0a0612' }));
  const shG = K(new THREE.PlaneGeometry(fw * 1.25, fh * 1.5)); const shadow = new THREE.Mesh(shG, shM); shadow.position.set(fw * .55, -3.5, -5); shadow.renderOrder = 2;
  flag.add(shadow, flagB, flagA);
  // flag hangs off the pick on the side away from the glass; kept level so the name reads straight
  flag.position.copy(b).addScaledVector(dir, -fh / 2 - 3);
  flag.rotation.y = Math.PI; // free end points -x (left of the glass)
  sleeve.position.copy(flag.position); sleeve.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  return { nodes: [pick, tip, olive, flag, sleeve], name, fFront, fBack };
}

function buildMartini(r, opts) {
  const colors = (r.colors?.length ? r.colors : ['#ff3d9a', '#ffb13d']).slice(0, 4);
  const own = [], K = (x) => { own.push(x); return x; };
  const root = new THREE.Group();
  const BOWL0 = 60, BOWL1 = 122, RIM = 56, TH = 1.4, FILL = .8;
  const bowlR = (t) => 4.5 + (RIM - 4.5) * Math.pow(t, .9);
  // glass: one closed lathe (foot, stem, outer bowl, rounded rim, inner bowl)
  const prof = [[0, 0], [33, 0], [34.6, .5], [35.2, 1.6], [34.4, 2.7], [30, 3.4], [9, 4.8], [4.2, 8], [3, 14], [2.6, 30], [2.7, 48], [3.4, 54], [5, BOWL0 - 1]];
  for (let i = 0; i <= 28; i++) { const t = i / 28; prof.push([bowlR(t), BOWL0 + (BOWL1 - BOWL0) * t]); }
  for (let i = 1; i < 8; i++) { const a = (i / 8) * Math.PI; prof.push([RIM - TH / 2 + Math.cos(a) * TH / 2, BOWL1 + Math.sin(a) * TH * .6]); }
  for (let i = 28; i >= 0; i--) { const t = i / 28; prof.push([Math.max(.3, bowlR(t) - TH * (1 + (1 - t) * .6)), BOWL0 + 3.2 + (BOWL1 - BOWL0 - 3.2) * t]); }
  prof.push([0, BOWL0 + 3.2]);
  const glassG = K(new THREE.LatheGeometry(prof.map(([x, y]) => V2(x, y)), 96));
  const gm = glassMaterials(); own.push(gm.shell, gm.edge, gm.rim);
  const glass = new THREE.Mesh(glassG, gm.shell); glass.renderOrder = 5;
  const edge = new THREE.Mesh(glassG, gm.edge); edge.renderOrder = 4;
  const rimG = K(new THREE.TorusGeometry(RIM - TH / 2, TH * .55, 10, 128)); const rim = new THREE.Mesh(rimG, gm.rim); rim.rotation.x = Math.PI / 2; rim.position.y = BOWL1 + .2; rim.renderOrder = 6;
  // liquid, inside the inner wall
  const yTop = BOWL0 + 3.4 + (BOWL1 - BOWL0 - 3.4) * FILL, lp = [[0, BOWL0 + 3.4]];
  for (let i = 1; i <= 22; i++) { const t = (i / 22) * FILL; lp.push([Math.max(.4, bowlR(t) - TH * (1.15 + (1 - t) * .6)), BOWL0 + 3.4 + (BOWL1 - BOWL0 - 3.4) * t]); }
  lp.push([0, yTop]);
  const liqG = K(new THREE.LatheGeometry(lp.map(([x, y]) => V2(x, y)), 72));
  const liqM = K(liquidMat(colors, r.shaken, BOWL0 + 3.4, yTop));
  const liquid = new THREE.Mesh(liqG, liqM); liquid.renderOrder = 1;
  const { nodes, name, fFront, fBack } = oliveFlag(r, colors, K);
  root.add(liquid, edge, glass, rim, ...nodes);
  root.rotation.y = opts.flip ? Math.PI : 0;
  // when flipped we see the flag's other half, which is printed too (FLAG_F mirrors the uv for the back)
  let flut = 0;
  return wrap('drink', root, {
    style: 'martini', name,
    tick(t, dt = 1 / 60) { liqM.uniforms.uT.value = t; flut = Math.max(0, flut - dt * .6); [fFront, fBack].forEach((m) => { m.uniforms.uT.value = t; m.uniforms.uAmp.value = .08 + flut; }); },
    poke(p = 1) { flut = Math.min(1.2, flut + p); },
    dispose: disposer(own),
  });
}

function buildEtched(r) {
  const colors = (r.colors?.length ? r.colors : ['#ff3d9a', '#ffb13d']).slice(0, 4);
  const own = [], K = (x) => { own.push(x); return x; };
  const root = new THREE.Group();
  const R0 = 33, Hh = 104, BASE = 11, WALL = 2, FILL = .78;
  // heavy highball: thick base, straight wall, rounded rim
  const prof = [[0, 0], [R0 - 2.2, 0], [R0 - .5, .6], [R0, 2.4], [R0 + .15, Hh]];
  for (let i = 1; i < 8; i++) { const a = (i / 8) * Math.PI; prof.push([R0 - WALL / 2 + Math.cos(a) * WALL / 2 + .08, Hh + Math.sin(a) * WALL * .5]); }
  prof.push([R0 - WALL, Hh - .2], [R0 - WALL, BASE + 2], [R0 - WALL - 2, BASE], [0, BASE]);
  const glassG = K(new THREE.LatheGeometry(prof.map(([x, y]) => V2(x, y)), 96));
  const gm = glassMaterials(); own.push(gm.shell, gm.edge, gm.rim);
  const glass = new THREE.Mesh(glassG, gm.shell); glass.renderOrder = 5;
  const edge = new THREE.Mesh(glassG, gm.edge); edge.renderOrder = 4;
  const rimG = K(new THREE.TorusGeometry(R0 - WALL / 2 + .08, WALL * .5, 10, 128)); const rim = new THREE.Mesh(rimG, gm.rim); rim.rotation.x = Math.PI / 2; rim.position.y = Hh + .1; rim.renderOrder = 6;
  // base slug: dense bright glass
  const baseG = K(new THREE.CylinderGeometry(R0 - WALL - 1, R0 - 1.5, BASE - 1, 64)); const baseM = K(new THREE.MeshPhysicalMaterial({ color: '#dfe8ff', roughness: .1, metalness: 0, transparent: true, opacity: .22, envMapIntensity: 2.6, depthWrite: false, clearcoat: 1 }));
  const base = new THREE.Mesh(baseG, baseM); base.position.y = BASE / 2; base.renderOrder = 3;
  // liquid
  const lr = R0 - WALL - .5, y0 = BASE + .4, y1 = BASE + (Hh - BASE) * FILL;
  const liqG = K(new THREE.CylinderGeometry(lr, lr, y1 - y0, 72, 1)); liqG.translate(0, (y0 + y1) / 2, 0);
  const liqM = K(liquidMat(colors, r.shaken, y0, y1)); const liquid = new THREE.Mesh(liqG, liqM); liquid.renderOrder = 1;
  // ice, breaking the surface
  const iceG = K(new RoundedBoxGeometry(17, 17, 17, 3, 3.2)); const iceM = K(new THREE.MeshPhysicalMaterial({ color: '#f2f7ff', roughness: .18, metalness: 0, transparent: true, opacity: .42, envMapIntensity: 2.4, clearcoat: 1, depthWrite: false }));
  [[-10, y1 + 2, -8, .4, .7], [11, y1 + 1, -6, .9, .2], [1, y1 + 4.5, -17, .2, 1.1]].forEach(([x, y, z, rx, ry]) => { const m = new THREE.Mesh(iceG, iceM); m.position.set(x, y, z); m.rotation.set(rx, ry, .3); m.renderOrder = 2; root.add(m); });
  // straw: striped paper in the drink's first colour
  const strawTex = K(canvasTex(64, 256, (g, w, h) => { g.fillStyle = '#f6f2ea'; g.fillRect(0, 0, w, h); g.fillStyle = colors[0]; for (let y = -h; y < h * 2; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 30); g.lineTo(w, y + 52); g.lineTo(0, y + 22); g.fill(); } }));
  strawTex.wrapS = strawTex.wrapT = THREE.RepeatWrapping; strawTex.repeat.set(1, 3);
  const strawG = K(new THREE.CylinderGeometry(2.4, 2.4, 128, 20, 1, true)); const strawM = K(new THREE.MeshStandardMaterial({ map: strawTex, roughness: .6, side: THREE.DoubleSide }));
  const straw = new THREE.Mesh(strawG, strawM); straw.position.set(9, 86, -14); straw.rotation.set(-.12, 0, -.2); straw.renderOrder = 0;
  // the name, printed big on the front, horizontal, facing the camera
  const name = String(r.name || 'House special').trim().slice(0, 28);
  const lines = splitName(name, 7);
  const light = colors.reduce((s, c) => s + lum(c), 0) / colors.length > .62;
  const ink = light ? '#141018' : '#ffffff';
  const TW = 1024, TH = 900;
  const printTex = K(canvasTex(TW, TH, (g) => {
    g.clearRect(0, 0, TW, TH);
    let fs = lines.length > 1 ? 380 : 430; const font = (s) => `italic 400 ${s}px ${SERIF}`;
    g.font = font(fs); const mw = Math.max(...lines.map((l) => g.measureText(l).width));
    if (mw > TW * .8) { fs = Math.floor(fs * TW * .8 / mw); g.font = font(fs); }
    const lh = fs * .86, top = TH / 2 - (lines.length - 1) * lh / 2;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if ('letterSpacing' in g) g.letterSpacing = `${fs * .005}px`;
    // soft halo in the opposite tone keeps it legible against any liquid
    g.shadowColor = light ? 'rgba(255,255,255,.55)' : 'rgba(10,6,18,.55)'; g.shadowBlur = fs * .12;
    g.fillStyle = ink; lines.forEach((l, i) => g.fillText(l, TW / 2, top + i * lh));
    g.shadowBlur = 0; lines.forEach((l, i) => g.fillText(l, TW / 2, top + i * lh));
    // fine screen-print grain
    g.globalCompositeOperation = 'destination-out'; const rr = rng(hash(name));
    for (let i = 0; i < 2400; i++) { g.fillStyle = `rgba(0,0,0,${.15 + rr() * .3})`; g.fillRect(rr() * TW, rr() * TH, 2, 2); }
    g.globalCompositeOperation = 'source-over';
  }));
  const arc = 1.95, pH = (2 * (R0 + .3) * Math.sin(arc / 2)) * TH / TW;
  const printG = K(new THREE.CylinderGeometry(R0 + .35, R0 + .35, pH, 64, 1, true, -arc / 2, arc)); printG.translate(0, BASE + (Hh - BASE) * .47, 0);
  const printM = K(new THREE.MeshBasicMaterial({ map: printTex, transparent: true, depthWrite: false, side: THREE.FrontSide }));
  const print = new THREE.Mesh(printG, printM); print.renderOrder = 7;
  root.add(straw, liquid, base, edge, glass, rim, print);
  let wob = 0;
  return wrap('drink', root, {
    style: 'etched', name,
    tick(t, dt = 1 / 60) { liqM.uniforms.uT.value = t; wob = Math.max(0, wob - dt); },
    poke(p = 1) { wob = p; },
    dispose: disposer(own),
  });
}

const SLOTS = {
  1: [[0, 0]], 2: [[-.5, 0], [.5, 0]], 3: [[-.5, 0], [.5, 0], [0, 1]], 4: [[-1, 0], [0, 0], [1, 0], [-.5, 1]],
  5: [[-1, 0], [0, 0], [1, 0], [-.5, 1], [.55, 1]], 6: [[-1, 0], [0, 0], [1, 0], [-.5, 1], [.5, 1], [0, 2]],
};
function buildDumplings(r) {
  const n = clamp(r.count | 0 || 3, 1, 6);
  const coats = (r.coatings?.length ? r.coatings : COATING_IDS).filter((c) => COATINGS[c]);
  const shapes = Array.isArray(r.dumplings) ? r.dumplings : [];
  const rand = rng(hash(JSON.stringify({ c: r.count, co: r.coatings, s: shapes.map((d) => d?.shape?.seed) })));
  const root = new THREE.Group(), mats = [], items = [];
  SLOTS[n].forEach(([sx, sy], i) => {
    const d = shapes[i], coating = COATINGS[d?.coating] ? d.coating : coats[i % coats.length];
    const m = COATINGS[coating](); mats.push(m);
    const geo = dumplingGeo(d?.shape); if (geo.userData.sheet) m.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(geo, m); mesh.rotation.set((rand() - .4) * .25, rand() * Math.PI * 2, 0);
    const item = new THREE.Group(); item.add(mesh); item.userData.coating = coating;
    item.position.set(sx * 2 + (rand() - .5) * .1, sy * 1.25, -sy * .4); item.rotation.z = sy ? (rand() - .5) * .5 : (rand() - .5) * .2;
    root.add(item); items.push(item);
  });
  return wrap('dumplings', root, { items, dispose: disposer(mats), tick() {}, poke() {} });
}

// karaoke: a hand mic in the engine's chrome, with an anodised accent per song and a coiled cable
const MIC_ACCENTS = ['#ff3d9a', '#3df2ff', '#c8ff3d', '#ffb13d', '#8a3dff', '#ff4f3d'];
function buildMic(r) {
  const own = [], K = (x) => { own.push(x); return x; };
  const accent = MIC_ACCENTS[hash(`${r.song}|${r.artist}`) % MIC_ACCENTS.length];
  const mic = new THREE.Group();
  const bodyG = K(new THREE.LatheGeometry([[0, -2.2], [.17, -2.2], [.2, -2.14], [.22, -1.6], [.26, -.6], [.31, .05], [.36, .2], [.41, .32], [.43, .38], [.36, .41], [0, .41]].map(([x, y]) => V2(x, y)), 72));
  const chrome = K(chromeMat('#ffffff', { roughness: .12, clearcoatRoughness: .06, envMapIntensity: 1.6 }));
  const anod = K(new THREE.MeshPhysicalMaterial({ color: accent, metalness: 1, roughness: .28, clearcoat: 1, clearcoatRoughness: .08, iridescence: .4, iridescenceIOR: 1.5, envMapIntensity: 1.6 }));
  const body = new THREE.Mesh(bodyG, anod); mic.add(body);
  const grilleTex = K(canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 9;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h);
    g.moveTo(-w / 2, h / 2); g.lineTo(w / 2, h * 1.5); g.moveTo(w / 2, -h / 2); g.lineTo(w * 1.5, h / 2);
    g.moveTo(w / 2, -h / 2); g.lineTo(-w / 2, h / 2); g.moveTo(w * 1.5, h / 2); g.lineTo(w / 2, h * 1.5); g.stroke();
  }, false));
  grilleTex.wrapS = grilleTex.wrapT = THREE.RepeatWrapping; grilleTex.repeat.set(26, 13);
  const grilleM = K(chrome.clone()); grilleM.alphaMap = grilleTex; grilleM.alphaTest = .5; grilleM.side = THREE.DoubleSide; grilleM.roughness = .22;
  const grille = new THREE.Mesh(K(new THREE.SphereGeometry(.62, 64, 40)), grilleM); grille.position.y = .95;
  const coreM = K(new THREE.MeshStandardMaterial({ color: 0x0c0718, roughness: .5, metalness: .4 }));
  const core = new THREE.Mesh(K(new THREE.SphereGeometry(.57, 40, 28)), coreM); core.position.y = .95;
  const band = new THREE.Mesh(K(new THREE.TorusGeometry(.625, .045, 16, 80)), chrome); band.position.y = .95; band.rotation.x = Math.PI / 2;
  const collar = new THREE.Mesh(K(new THREE.TorusGeometry(.42, .05, 16, 64)), chrome); collar.position.y = .39; collar.rotation.x = Math.PI / 2;
  const capEnd = new THREE.Mesh(K(new THREE.CylinderGeometry(.2, .19, .14, 32)), chrome); capEnd.position.y = -2.22;
  const btnM = K(new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .4, emissive: new THREE.Color(accent), emissiveIntensity: .9 }));
  const btn = new THREE.Mesh(K(new THREE.BoxGeometry(.1, .3, .06)), btnM); btn.position.set(0, -.55, .275); btn.rotation.x = -.06;
  mic.add(grille, core, band, collar, capEnd, btn);
  // coiled cable out of the base
  const pts = [];
  for (let i = 0; i <= 260; i++) {
    const u = i / 260, turns = 9, a = u * turns * Math.PI * 2, coil = ss(.02, .1, u) * (1 - ss(.75, .9, u));
    const yy = -2.3 - u * 2.6, rr = .16 * coil;
    pts.push(new THREE.Vector3(Math.cos(a) * rr + Math.sin(u * 3) * .25 * u, yy, Math.sin(a) * rr + u * u * .6));
  }
  const cableG = K(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 900, .035, 8, false));
  const cableM = K(new THREE.MeshPhysicalMaterial({ color: '#141019', roughness: .32, metalness: .1, clearcoat: .7, clearcoatRoughness: .2, envMapIntensity: 1.2 }));
  mic.add(new THREE.Mesh(cableG, cableM));
  const root = new THREE.Group(); root.add(mic);
  mic.rotation.set(.15, .5, -.62);  // resting pose: leaning, head up-right
  let flash = 0;
  return wrap('karaoke', root, {
    accent,
    tick(t, dt = 1 / 60) { flash = Math.max(0, flash - dt * 2.5); btnM.emissiveIntensity = .9 + flash * 4; },
    poke(p = 1) { flash = p; },
    dispose: disposer(own),
  });
}

/** The olive on a pick with the drink's name on a paper flag, sized for the game's coupe (add it to the coupe group).
 *  Group.userData: { tick(t, dt), poke(p), dispose() }. Used by the drink game's outro, the pass and the wall. */
export function namePick(name, colors = []) {
  const own = [], K = (x) => { own.push(x); return x; };
  const cols = (colors.length ? colors : ['#ff3d9a', '#ffb13d']).slice(0, 4);
  const { nodes, fFront, fBack } = oliveFlag({ name }, cols, K);
  const g = new THREE.Group(), k = .0125; g.add(...nodes); g.scale.setScalar(k); g.position.y = .95 - 60 * k;   // martini bowl bottom -> the coupe's
  let flut = 0;
  g.userData = {
    tick(t, dt = 1 / 60) { flut = Math.max(0, flut - dt * .6); [fFront, fBack].forEach((q) => { q.uniforms.uT.value = t; q.uniforms.uAmp.value = .08 + flut; }); },
    poke(p = 1) { flut = Math.min(1.2, flut + p); },
    dispose() { own.forEach((x) => x?.dispose?.()); },
  };
  return g;
}

// the game's own drink, from payload.model (games/drink/model.js): same coupe, liquid shader + picture, toppings where
// they were put, and the olive on a pick with their drink's name on the flag (as in the game's outro).
function buildGameDrink(r) {
  const m = buildDrinkModel(r.model), U = m.userData;
  const colors = (r.colors?.length ? r.colors : r.model?.top ? [r.model.top] : []);
  const name = String(r.name || 'House special').trim().slice(0, 28);
  const np = namePick(name, colors); m.add(np);
  return wrap('drink', m, { style: 'game', name,
    tick(t, dt = 1 / 60) { U.tick?.(t, dt); np.userData.tick(t, dt); },
    poke(p = 1) { U.poke?.(p); np.userData.poke(p); },
    prepare: U.prepare, dispose() { U.dispose?.(); np.userData.dispose(); } });
}

export function buildResult(kind, payload = {}, opts = {}) {
  if (kind === 'drink' && isDrinkModel(payload?.model)) return buildGameDrink(payload);   // the drink they made (drinkStyle n/a)
  if (kind === 'drink') return (opts.drinkStyle || opts.style) === 'etched' ? buildEtched(payload) : buildMartini(payload, opts);
  if (kind === 'dumplings') return buildDumplings(payload);
  if (kind === 'karaoke') return buildTicket(payload, opts.ticket);   // the floating paper ticket (no mic: the bg has mics)
  throw new Error(`buildResult: unknown kind ${kind}`);
}

// ===================================================================== studio (the bg engine's lighting, for stills)
// Neon studio env: dark dome + softboxes in the palette colours; coloured rim lights + hemi. Same numbers as bg.js.
const PANELS = [[0, [-8, 1, -1], [.3, 14, 9], 2.2], [2, [8, 2, 1], [.3, 12, 8], 2.2], [3, [0, -8, 2], [16, .3, 8], 2], [1, [1, 8, -3], [10, .3, 7], 2.2],
  [-12, [-2, 0, 9], [10, 9, .3], 1.8], [-30, [4, -1, -9], [9, 10, .3], 1.6], ['#ffffff', [0, 7, 7], [6, .3, 2], 3], ['#ffffff', [-6, 5, 3], [.3, 2, 4], 3], [-40, [-6, -5, 6], [5, 5, .3], 1.6]];
export function studioEnv(renderer, palette = DEFAULT_PALETTE) {
  const cols = palette.map((c) => new THREE.Color(c));
  const room = new THREE.Scene(), geo = new THREE.SphereGeometry(20, 32, 16), domeM = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  domeM.color.set('#1c1530').lerp(cols[1], .12); room.add(new THREE.Mesh(geo, domeM));
  const box = new THREE.BoxGeometry(1, 1, 1), mats = [];
  PANELS.forEach(([ci, p, s, k]) => {
    const m = new THREE.MeshBasicMaterial(); mats.push(m);
    if (typeof ci === 'string') m.color.set(ci); else if (ci === -12) m.color.copy(cols[1]).lerp(cols[2], .5);
    else if (ci === -30) m.color.copy(cols[0]).offsetHSL(.5, 0, 0); else if (ci === -40) m.color.copy(cols[2]).offsetHSL(.33, 0, 0); else m.color.copy(cols[ci]);
    m.color.multiplyScalar(k);
    const b = new THREE.Mesh(box, m); b.position.set(...p); b.scale.set(...s); b.lookAt(0, 0, 0); room.add(b);
  });
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(room, .025);
  pm.dispose(); geo.dispose(); domeM.dispose(); box.dispose(); mats.forEach((m) => m.dispose());
  return rt;
}
export function studioLights(palette = DEFAULT_PALETTE) {
  const g = new THREE.Group();
  [[0, 2.2, [-6, 3, -4]], [2, 2.0, [7, 2, -3]], [3, 1.6, [0, -6, 3]], ['#ffffff', .8, [2, 5, 8]]].forEach(([ci, i, p]) => {
    const l = new THREE.DirectionalLight(typeof ci === 'string' ? ci : palette[ci], i); l.position.set(...p); g.add(l);
  });
  g.add(new THREE.HemisphereLight('#bfb6ff', '#140a18', .35));
  return g;
}

// ===================================================================== renderStill
let still = null, queue = Promise.resolve();
const envCache = new Map();
function stillCtx() {
  if (still) return still;
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .1, 100);
  still = { renderer, scene, camera, lights: null, lightsKey: '' };
  return still;
}
export async function renderStill(kind, payload, { size = 512, drinkStyle = 'martini', angle = 0, palette = DEFAULT_PALETTE } = {}) {
  await fontsReady();
  const job = queue.then(() => {
    const C = stillCtx(), { renderer, scene, camera } = C;
    const key = palette.join();
    if (!envCache.has(key)) envCache.set(key, studioEnv(renderer, palette));
    scene.environment = envCache.get(key).texture;
    if (C.lightsKey !== key) { if (C.lights) { scene.remove(C.lights); C.lights.traverse((l) => l.dispose?.()); } C.lights = studioLights(palette); scene.add(C.lights); C.lightsKey = key; }
    const obj = buildResult(kind, payload, { drinkStyle });
    obj.userData.prepare?.(renderer);   // game drink: the bar's reflections
    obj.rotation.y = angle; obj.userData.tick(1.3, 0);
    const holder = new THREE.Group(); holder.add(obj); scene.add(holder);
    // fit: camera slightly above (we look a little into the glass), framing the projected bounds
    const elev = kind === 'drink' ? .14 : .1, dist = 10, T = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    holder.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(holder, true), ctr = box.getCenter(new THREE.Vector3());
    const up = new THREE.Vector3(0, Math.cos(elev), -Math.sin(elev)), back = new THREE.Vector3(0, Math.sin(elev), Math.cos(elev));
    camera.zoom = 1; camera.aspect = 1; camera.updateProjectionMatrix();
    camera.position.copy(ctr).addScaledVector(back, dist); camera.up.copy(up); camera.lookAt(ctr); camera.updateMatrixWorld();
    const pr = [];
    for (let i = 0; i < 8; i++) pr.push(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera));
    const minX = Math.min(...pr.map((p) => p.x)), maxX = Math.max(...pr.map((p) => p.x)), minY = Math.min(...pr.map((p) => p.y)), maxY = Math.max(...pr.map((p) => p.y));
    camera.position.x += (minX + maxX) / 2 * dist * T; camera.position.addScaledVector(up, (minY + maxY) / 2 * dist * T);
    camera.zoom = .92 / (Math.max(maxX - minX, maxY - minY) / 2); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    renderer.setSize(size, size, false);
    renderer.clear(); renderer.render(scene, camera);
    const out = document.createElement('canvas'); out.width = out.height = size;
    out.getContext('2d').drawImage(renderer.domElement, 0, 0);
    scene.remove(holder); obj.userData.dispose();
    return out;
  });
  queue = job.catch(() => null);
  return job;
}
