// Their dumplings, rebuilt from the game's `shape` record (games/dumpling: pleat angles, fold, lean, flaps, knot,
// squash, dent, lumps, split). Not the game's exact mesh: the same xiaolongbao the bg engine uses, bent by the
// numbers they made, so a sloppy one stays sloppy. Entries without a shape (demo, stand-in game) get a seeded one.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2, D2R = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const rng = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const hashS = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

// a plausible record, in the game's format, for entries that have none
export function fakeShape(seed) {
  const r = rng(seed), R = (a, b) => a + (b - a) * r(), deg = () => R(0, 360);
  const n = r() < .22 ? 3 : Math.round(R(5, 13)), sloppy = r();
  const base = deg(), pleats = [];
  for (let i = 0; i < n; i++) pleats.push({ deg: (base + (i / n) * 360 + R(-1, 1) * 40 * sloppy + 360) % 360, amp: R(.8, 1.2) * (1 + sloppy * R(-.4, .6)), width: R(.85, 1.2) + sloppy * R(0, .9), lean: R(-.6, .6) * sloppy, crumple: sloppy > .6 ? R(.3, 1) : 0 });
  const taco = n <= 3 ? 1 : 0;
  return {
    seed, crown: clamp((n - 4) / 9), taco, tacoAxis: deg(), bulge: r() < .3 ? R(.2, .7) : 0, twist: r() < .3 ? R(-.6, .6) : 0,
    pleats, lean: { deg: deg(), amt: R(0, .5) * sloppy }, flaps: sloppy > .55 && !taco ? [{ deg: deg(), amt: R(.3, .8), width: R(.2, .35) }] : [],
    knot: taco ? 'fold' : ['squashed', 'twist', 'gaping'][Math.floor(r() * 3)], knotMix: { gaping: r() < .25 ? R(.4, .9) : 0, squashed: r() < .4 ? R(.2, .8) : 0, twist: r() < .3 ? R(.3, .9) : 0 },
    wrapper: { lop: { deg: deg(), amt: R(0, .35) }, uneven: R(0, .6) },
    filling: { sag: r() < .3 ? R(.2, .7) : 0, bulge: 0, split: r() < .15 ? { deg: deg(), amt: R(.3, .8) } : null },
    body: { squash: R(.84, 1.12), tilt: { deg: deg(), amt: R(.02, .11) }, dent: r() < .6 ? { deg: deg(), at: R(.45, .78), depth: R(.05, .14) } : null, droop: deg() },
  };
}

// -> BufferGeometry, roughly unit size, base near y = -.5 (centred by the engine anyway)
export function uglyGeometry(sh) {
  sh = sh || fakeShape(1);
  let g = new THREE.SphereGeometry(1, 80, 56);
  const p = g.attributes.position, v = new THREE.Vector3();
  const r = rng((sh.seed | 0) || 7);
  const crown = clamp(sh.crown ?? .5), taco = clamp(sh.taco ?? 0), tA = (sh.tacoAxis || 0) * D2R;
  const pl = (sh.pleats || []).map((q) => { const sg = clamp(.13 * (q.width || 1), .08, .36); return { a: (q.deg || 0) * D2R, amp: clamp(q.amp ?? 1, 0, 2), inv: 1 / (2 * sg * sg), lean: q.lean || 0, cr: q.crumple || 0, ph: r() * TAU }; });
  const flaps = (sh.flaps || []).map((q) => ({ a: (q.deg || 0) * D2R, amt: clamp(q.amt || 0), w: Math.max(.12, q.width || .25) }));
  const km = sh.knotMix || {}, kg = clamp(km.gaping || (sh.knot === 'gaping' ? .7 : 0)), ks = clamp(km.squashed || (sh.knot === 'squashed' ? .5 : 0)), kn = clamp(km.twist || (sh.knot === 'twist' ? .6 : 0));
  const lop = sh.wrapper?.lop || {}, lopA = clamp(lop.amt || 0, 0, .6), lopD = (lop.deg || 0) * D2R, unev = clamp(sh.wrapper?.uneven || 0);
  const sag = clamp(sh.filling?.sag || 0), bul = clamp((sh.bulge || 0) + (sh.filling?.bulge || 0), 0, 1.2), split = sh.filling?.split;
  const b = sh.body || {}, sq = b.squash || 1, sxz = 1 / Math.sqrt(sq), tilt = b.tilt || {}, dent = b.dent;
  const ln = sh.lean || {}, lx = (ln.amt || 0) * .34 * Math.cos((ln.deg || 0) * D2R) + (tilt.amt || 0) * Math.cos((tilt.deg || 0) * D2R);
  const lz = (ln.amt || 0) * .34 * Math.sin((ln.deg || 0) * D2R) + (tilt.amt || 0) * Math.sin((tilt.deg || 0) * D2R);
  const h2 = r() * TAU, h3 = r() * TAU, l2 = r() * TAU, l3 = r() * TAU, twist = (sh.twist || 0) + kn * .8 * (r() < .5 ? -1 : 1);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const y = v.y, t = (y + 1) / 2; let phi = Math.atan2(v.z, v.x);
    phi += twist * ss(.55, 1, t);
    let rr = Math.hypot(v.x, v.z), ny = y < 0 ? y * .5 : y * (.86 + .14 * crown);
    rr *= 1 + .1 * Math.exp(-((t - .42) ** 2) / .03);
    // the knot: tight and tall with many pleats, open when gaping, flat when squashed
    const pinch = ss(.5, 1, t) * (1 - .55 * kg); rr *= 1 - (.42 + .14 * crown) * pinch * pinch;
    // pleats where they pinched
    let ridge = 0, crum = 0;
    if (t > .3) for (const q of pl) { const d = wrapA(phi - q.a - q.lean * (t - .75)); const e = Math.exp(-d * d * q.inv); ridge += q.amp * e; if (q.cr) crum += q.cr * Math.exp(-d * d * q.inv * .3) * Math.sin(d * 30 + q.ph + t * 12); }
    ridge = Math.min(ridge, 2.2);
    const rimW = ss(.32, .9, t) * (1 - ss(.95, 1, t));
    rr *= 1 + rimW * (.07 * ridge + .03 * crum - (pl.length ? .035 : 0)); ny += rimW * (.05 * ridge + .03 * crum);
    ny += (.16 + .14 * crown) * ss(.86, 1, t) * (1 - .7 * ks);
    // flaps: the wrapper runs on, flat, where the pleats left a gap
    let fl = 0; for (const q of flaps) { const d = wrapA(phi - q.a); fl += q.amt * Math.exp(-d * d / (2 * q.w * q.w)); }
    fl = Math.min(fl, 1); rr *= 1 + fl * .5 * ss(.55, .95, t); ny -= fl * .25 * ss(.6, 1, t);
    // the roll and the scoop: lopsided, uneven wall, lumps, sag
    const lp = lopA * Math.cos(phi - lopD) + unev * .25 * (.6 * Math.cos(2 * phi + h2) + .4 * Math.cos(3 * phi + h3));
    rr *= 1 - .16 * lp; ny *= 1 + .5 * lp * ss(.3, 1, t);
    if (bul) rr *= 1 + bul * .14 * (.55 * Math.cos(2 * phi + l2) + .45 * Math.cos(3 * phi + l3)) * Math.sin(Math.PI * t);
    if (sag) { rr *= 1 + sag * .14 * ss(.1, .45, t) * (1 - ss(.45, .8, t)); ny *= 1 - .3 * sag * (y > 0 ? 1 : 0); }
    if (split) { const d = wrapA(phi - (split.deg || 0) * D2R); const e = (split.amt || 0) * Math.exp(-d * d / .12) * ss(.55, .95, t); rr *= 1 + e * .25; ny -= e * .22; }
    let x = Math.cos(phi) * rr, z = Math.sin(phi) * rr;
    // few pleats: folded into a half-moon on its spine instead
    if (taco > 0) {
      const u = Math.cos(phi - tA) * rr, w = Math.sin(phi - tA) * rr;
      const u2 = u * 1.38, w2 = w * .62, crest = y > 0 ? .22 * ss(.5, 1, t) * (1 + .5 * Math.sin(u * 9 + h2)) : 0;
      const x2 = u2 * Math.cos(tA) - w2 * Math.sin(tA), z2 = u2 * Math.sin(tA) + w2 * Math.cos(tA);
      x += (x2 - x) * taco; z += (z2 - z) * taco; ny += crest * taco - (y > 0 ? .1 * taco * (1 - t) : 0);
    }
    if (dent) { const da = wrapA(phi - (dent.deg || 0) * D2R), dd = (dent.depth || 0) * Math.exp(-da * da / .22 - (t - (dent.at ?? .6)) ** 2 / .02); x *= 1 - dd; z *= 1 - dd; ny *= 1 - dd * .4; }
    ny *= sq; x *= sxz; z *= sxz;
    const yy = ny + .5; x += lx * yy; z += lz * yy;
    p.setXYZ(i, x, ny, z);
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4); g.computeVertexNormals(); g.translate(0, -.12, 0);
  return g;
}
