// Their dumplings, rebuilt from the dumpling game's shape data (games/dumpling/game.js shapeData) on the bg engine's
// xiaolongbao: the pleats where they pinched them (count, spacing, crumple, lean), a folded half-moon when they sealed
// early, the knot (gaping / squashed / twisted), the lean, squash, dent, lumps and flaps. Not the game's exact mesh,
// the same character. Passes without shape data (demos, older saves) get a seeded one, so the wall stays uneven.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2, D2R = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// a plausible game result, seeded (for passes saved before the game existed)
export function synthShape(key) {
  const r = rng(hash(key)), R = (a, b) => a + (b - a) * r();
  const n = 3 + Math.floor(r() * 11), sl = r(), fold = n <= 4;
  const pleats = Array.from({ length: n }, (_, k) => ({
    deg: ((k / n) * 360 + (r() - .5) * sl * 140 + 360) % 360, amp: R(.9, 1.1) * (1 + sl * R(-.4, .8)),
    width: 1 + sl * R(-.3, 1.1), lean: sl * R(-.8, .8), crumple: sl * R(0, 1),
  }));
  const knot = fold ? 'fold' : ['gaping', 'squashed', 'twist'][Math.floor(r() * 3)];
  return {
    seed: Math.floor(r() * 2 ** 31), taco: fold ? 1 : 0, tacoAxis: R(0, 360), crown: clamp((n - 4) / 9), twist: knot === 'twist' ? R(.2, .4) : R(0, .12),
    pleats, knot, lean: { deg: R(0, 360), amt: R(0, .55) },
    flaps: !fold && r() < .35 ? [{ deg: R(0, 360), amt: R(.4, .9), width: R(.25, .45) }] : [],
    wrapper: { lop: { deg: R(0, 360), amt: R(0, .35) }, uneven: R(0, .5) },
    filling: { sag: r() < .3 ? R(.3, .9) : 0, bulge: r() < .35 ? R(.3, .9) : 0 },
    body: { squash: R(.8, 1.15), tilt: { deg: R(0, 360), amt: R(.02, .11) }, dent: r() < .6 ? { deg: R(0, 360), at: R(.45, .78), depth: R(.05, .15) } : null },
  };
}

export function dumplingGeometry(sh = {}) {
  const r = rng(sh.seed ?? 7), h2 = r() * TAU, h3 = r() * TAU, l2 = r() * TAU, l3 = r() * TAU;
  const pleats = (sh.pleats || []).map((p) => ({ phi: (p.deg || 0) * D2R, a: p.amp ?? 1, w: p.width ?? 1, lean: p.lean ?? 0, cr: p.crumple ?? 0, ph: r() * TAU }));
  const n = pleats.length;
  const crown = sh.crown ?? clamp((n - 4) / 9);
  const taco = (sh.taco ?? 0) > .5 || sh.knot === 'fold';
  const tAx = (sh.tacoAxis ?? 0) * D2R, cA = Math.cos(tAx), sA = Math.sin(tAx);
  const knot = sh.knot || 'twist';
  const twist = (sh.twist ?? 0) * 2.4;
  const bulge = sh.filling?.bulge ?? sh.bulge ?? 0, sag = sh.filling?.sag ?? 0;
  const squash = sh.body?.squash ?? 1, sxz = 1 / Math.sqrt(squash);
  const tilt = sh.body?.tilt || { deg: 0, amt: 0 }, dent = sh.body?.dent;
  const lean = sh.lean || { deg: 0, amt: 0 };
  const lop = sh.wrapper?.lop || { deg: 0, amt: 0 }, uneven = sh.wrapper?.uneven ?? 0;
  const flaps = (sh.flaps || []).map((q) => ({ phi: q.deg * D2R, amt: q.amt, w: Math.max(.12, q.width) }));
  const sig = clamp((TAU / Math.max(n, 3)) * .22, .14, .32);
  const lx = Math.cos(lean.deg * D2R) * lean.amt * .42 + Math.cos(tilt.deg * D2R) * tilt.amt;
  const lz = Math.sin(lean.deg * D2R) * lean.amt * .42 + Math.sin(tilt.deg * D2R) * tilt.amt;
  const pk = knot === 'gaping' ? .3 : knot === 'squashed' ? .42 : .52;

  let g = new THREE.SphereGeometry(1, 112, 72);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const y = v.y, t = (y + 1) / 2, phi = Math.atan2(v.z, v.x);
    let rr = Math.hypot(v.x, v.z), ny = y < 0 ? y * .5 : y * .92;
    const band = Math.sin(Math.PI * t);
    rr *= 1 + .1 * Math.exp(-((t - .42) ** 2) / .03);
    const lp = lop.amt * Math.cos(phi - lop.deg * D2R) + uneven * (.6 * Math.cos(2 * phi + h2) + .4 * Math.cos(3 * phi + h3));
    rr *= 1 + .14 * lp * band;
    rr *= 1 + bulge * .2 * (.55 * Math.cos(2 * phi + l2) + .45 * Math.cos(3 * phi + l3)) * band;
    ny *= 1 + .25 * lp * ss(.3, 1, t);
    // pleat ridges where they pinched (default: the bg's even 13)
    let pl;
    if (n) {
      let ridge = 0, crum = 0;
      for (const q of pleats) {
        const d = wrapA(phi - q.phi - q.lean * (t - .75)), s = sig * q.w, e = Math.exp(-d * d / (2 * s * s));
        ridge += q.a * e; if (q.cr) crum += q.cr * Math.exp(-d * d / (6 * s * s)) * Math.sin(d * 34 + q.ph + t * 13);
      }
      pl = Math.min(ridge, 2) * 1.5 - .6 + crum * .4;
    } else pl = Math.sin(phi * 13 + t * 7);
    let fl = 0; for (const q of flaps) { const d = wrapA(phi - q.phi); fl += q.amt * Math.exp(-d * d / (2 * q.w * q.w)); }
    fl = Math.min(fl, 1);
    const amp = .085 * ss(.32, .9, t) * (1 - ss(.94, 1, t)), pinch = ss(.5, 1, t);
    let x, z;
    if (taco) {
      // sealed early: folded in half, a half-moon with a crimped crest along the fold axis
      let a = Math.cos(phi) * rr, b = Math.sin(phi) * rr;
      const ra = a * cA + b * sA; let rb = -a * sA + b * cA;
      rb *= 1 - .74 * pinch;
      const ra2 = ra * (1.18 - .1 * pinch);
      ny += .16 * ss(.55, 1, t) - .2 * ss(.75, 1, t) * Math.abs(ra2) * .4;
      ny += amp * .9 * Math.sin(ra2 * 22 + (n ? pl : 0)) * ss(.7, 1, t);
      x = ra2 * cA - rb * sA; z = ra2 * sA + rb * cA;
    } else {
      rr *= 1 - pk * pinch * pinch * (1 - fl * .75);
      rr *= 1 + amp * pl; ny += amp * .5 * pl;
      ny += (.12 + .16 * crown) * ss(.86, 1, t) * (knot === 'squashed' ? .35 : knot === 'gaping' ? .7 : 1) * (1 - fl * .5);
      if (knot === 'gaping') rr *= 1 + .12 * ss(.9, 1, t);
      const tw = twist * ss(.55, 1, t);
      x = Math.cos(phi + tw) * rr; z = Math.sin(phi + tw) * rr;
      if (fl > 0) { const out = 1 + fl * .35 * ss(.6, .95, t); x *= out; z *= out; ny -= fl * .12 * ss(.6, 1, t); }
    }
    ny *= 1 - .3 * sag * ss(.3, 1, t);
    if (dent) { const da = wrapA(phi - dent.deg * D2R), dd = dent.depth * Math.exp(-da * da / .22 - (t - dent.at) ** 2 / .02); x *= 1 - dd; z *= 1 - dd; ny *= 1 - dd * .4; }
    ny *= squash; x *= sxz; z *= sxz;
    const h = Math.max(0, ny + .5); x += lx * h; z += lz * h;
    p.setXYZ(i, x, ny, z);
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4); g.computeVertexNormals(); g.translate(0, -.12, 0);
  return g;
}
