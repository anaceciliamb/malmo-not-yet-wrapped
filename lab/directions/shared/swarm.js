// The flying layer: instanced chrome objects that tumble through the space behind the type.
// One InstancedMesh per object type, a tiny particle sim per instance.
//   W.swarm.setVenue('party' | 'office' | 'sajja' | 'camping' | 'end' | 'none')  old set bursts outward, new set flies in
//   W.swarm.burst(origin?)   chrome baubles explode out of a point (the invite shatter), then settle into the depth
// Readability: idle objects live behind z = -2 (the canvas also sits under all DOM text), fog dims the far ones,
// and only short fast fly-bys come in front of the hero object.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ptr, reduced } from './core.js';

const V2 = (x, y) => new THREE.Vector2(x, y);
const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(([x, y]) => V2(x, y)), seg);
const xf = (g, { p = [0, 0, 0], r = [0, 0, 0], s = 1 } = {}) => { g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(s, s, s))); return g; };
const norm = (g) => { g.computeBoundingBox(); const c = new THREE.Vector3(); g.boundingBox.getCenter(c); g.translate(-c.x, -c.y, -c.z); g.computeBoundingSphere(); const k = 1 / g.boundingSphere.radius; g.scale(k, k, k); g.computeBoundingSphere(); return g; };
const merge = (...gs) => { const m = mergeGeometries(gs); gs.forEach((g) => g.dispose()); return m; };
const R = (a, b) => a + Math.random() * (b - a);

const mat = (color, o = {}) => new THREE.MeshPhysicalMaterial({
  color, metalness: 1, roughness: 0.12, iridescence: 0.8, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 760],
  clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6, ...o,
});

// ---------- geometries (normalised to radius 1) ----------
const BUGLE = [[-1.22, 0, 0], [0.7, 0, 0.02], [1.04, 0.05, 0.05], [1.16, 0.2, 0.06], [1.02, 0.36, 0.05], [0.62, 0.4, 0.04], [-0.8, 0.4, 0.04], [-1.13, 0.45, 0.03], [-1.24, 0.6, 0.02], [-1.1, 0.76, 0.01], [-0.76, 0.8, 0], [0.32, 0.8, 0]];
function G(dumplingGeo) {
  const bellPts = []; for (let i = 0; i <= 16; i++) { const y = (i / 16) * 0.9; bellPts.push([0.05 + 0.38 * Math.pow(y / 0.9, 3.4), y]); }
  return {
    bugle: () => norm(merge(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(BUGLE.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5), 90, 0.05, 8, false),
      xf(lathe(bellPts, 24), { p: [0.3, 0.8, 0], r: [0, 0, -Math.PI / 2] }))),
    cork: () => norm(lathe([[0, 0], [0.28, 0], [0.3, 0.5], [0.34, 0.56], [0.5, 0.62], [0.53, 0.75], [0.42, 0.86], [0, 0.9]], 28)),
    laptop: () => norm(merge(xf(new THREE.BoxGeometry(1.4, 0.06, 1)), xf(new THREE.BoxGeometry(1.4, 0.95, 0.05), { p: [0, 0.45, -0.58], r: [-0.25, 0, 0] }))),
    bottle: () => norm(lathe([[0, 0], [0.35, 0], [0.37, 0.05], [0.37, 1.1], [0.3, 1.35], [0.14, 1.6], [0.13, 2.1], [0.15, 2.15], [0, 2.16]], 28)),
    coupe: () => norm(lathe([[0, 0], [0.38, 0], [0.38, 0.03], [0.05, 0.09], [0.04, 0.9], [0.07, 1], [0.5, 1.14], [0.64, 1.42], [0.61, 1.43], [0.48, 1.17], [0.03, 1.06], [0, 1.06]], 28)),
    dumpling: () => norm(dumplingGeo().clone()),
    chopsticks: () => norm(merge(
      xf(new THREE.CylinderGeometry(0.025, 0.045, 2.4, 8), { p: [-0.08, 0, 0], r: [0, 0, 0.05] }),
      xf(new THREE.CylinderGeometry(0.025, 0.045, 2.4, 8), { p: [0.08, 0, 0], r: [0, 0, -0.05] }))),
    lantern: () => {
      const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push([0.08 + 0.7 * Math.sin(t * Math.PI) * (1 + 0.04 * Math.cos(t * 60)), t * 1.2]); }
      return norm(merge(lathe(pts, 20), xf(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 20), { p: [0, -0.04, 0] }), xf(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 20), { p: [0, 1.24, 0] })));
    },
    bowl: () => norm(lathe([[0, 0], [0.35, 0], [0.4, 0.08], [0.75, 0.35], [0.9, 0.7], [0.86, 0.72], [0.7, 0.42], [0.3, 0.3], [0, 0.3]], 32)),
    mic: () => norm(merge(lathe([[0, -2.2], [0.17, -2.2], [0.22, -1.6], [0.31, 0.05], [0.43, 0.38], [0, 0.41]], 20), xf(new THREE.SphereGeometry(0.6, 20, 14), { p: [0, 0.92, 0] }))),
    disco: () => norm(new THREE.SphereGeometry(1, 18, 12).toNonIndexed()),
    vinyl: () => norm(merge(new THREE.CylinderGeometry(1, 1, 0.035, 48), new THREE.CylinderGeometry(0.34, 0.34, 0.05, 32))),
    cassette: () => norm(merge(new THREE.BoxGeometry(1.6, 1, 0.16), xf(new THREE.TorusGeometry(0.17, 0.05, 8, 20), { p: [-0.36, 0.05, 0.09] }), xf(new THREE.TorusGeometry(0.17, 0.05, 8, 20), { p: [0.36, 0.05, 0.09] }))),
    note: () => norm(merge(
      xf(new THREE.SphereGeometry(0.32, 18, 12), { p: [0, 0, 0], s: 1 }).scale(1.25, 0.9, 0.8),
      xf(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8), { p: [0.36, 0.72, 0] }),
      xf(new THREE.BoxGeometry(0.5, 0.12, 0.08), { p: [0.58, 1.38, 0], r: [0, 0, -0.5] }))),
    bauble: () => norm(merge(new THREE.SphereGeometry(1, 24, 16), xf(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 12), { p: [0, 1.02, 0] }))),
    star: () => {
      const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.42 : 1; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      return norm(new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 2 }));
    },
  };
}

// type → material + size range + palette for instance tint
const TYPES = {
  bugle: { m: () => mat('#e9b450', { roughness: 0.2, iridescence: 0.35 }), s: [0.55, 0.95] },
  cork: { m: () => mat('#f0c98a', { roughness: 0.3, iridescence: 0.4 }), s: [0.22, 0.38] },
  laptop: { m: () => mat('#d9dde6', { roughness: 0.25 }), s: [0.45, 0.75] },
  bottle: { m: () => mat('#c8ff3d', { roughness: 0.15 }), s: [0.45, 0.8] },
  coupe: { m: () => mat('#ffffff'), s: [0.35, 0.6] },
  dumpling: { m: () => mat('#ffffff', { roughness: 0.17 }), s: [0.3, 0.6], tint: ['#ffffff', '#ffc2d6', '#ffd28a', '#b8ffe6', '#ffa999'] },
  chopsticks: { m: () => mat('#ffcf8a', { roughness: 0.25 }), s: [0.55, 0.9] },
  lantern: { m: () => mat('#ff3b2f', { roughness: 0.2, iridescence: 0.5, emissive: '#ff2a10', emissiveIntensity: 0.15 }), s: [0.4, 0.75] },
  bowl: { m: () => mat('#ffb13d'), s: [0.4, 0.7] },
  mic: { m: () => mat('#ffffff', { roughness: 0.14 }), s: [0.45, 0.8] },
  disco: { m: () => mat('#f2f2ff', { flatShading: true, roughness: 0.08 }), s: [0.3, 0.7] },
  vinyl: { m: () => mat('#4a3f6b', { roughness: 0.06, iridescence: 1, iridescenceThicknessRange: [300, 900] }), s: [0.45, 0.75] },
  cassette: { m: () => mat('#9b5cff', { roughness: 0.2 }), s: [0.35, 0.6], tint: ['#ffffff', '#ff9be8', '#9ef6ff'] },
  note: { m: () => mat('#ff2fd0', { roughness: 0.12 }), s: [0.3, 0.55], tint: ['#ffffff', '#c9b8ff', '#9ef6ff'] },
  bauble: { m: () => mat('#ffffff', { roughness: 0.07 }), s: [0.12, 0.4], tint: ['#c8ff3d', '#ff2fd0', '#3df2ff', '#ffc93d', '#ff3b2f', '#7b2cff'] },
  star: { m: () => mat('#ffc93d', { roughness: 0.15 }), s: [0.16, 0.32], tint: ['#ffffff', '#c8ff3d', '#ffd1f3'] },
};
// what flies where: [type, count on desktop]
const VENUES = {
  none: [],
  party: [['bauble', 16], ['star', 6], ['disco', 2]],
  office: [['bugle', 4], ['cork', 7], ['laptop', 3], ['bottle', 3], ['coupe', 4], ['star', 3]],
  sajja: [['dumpling', 12], ['chopsticks', 6], ['lantern', 5], ['bowl', 4]],
  camping: [['mic', 6], ['disco', 4], ['vinyl', 5], ['cassette', 4], ['note', 9]],
  baubles: [['bauble', 9]], // a few big slow ones (direction 6)
  end: [['bauble', 8], ['cork', 3], ['dumpling', 4], ['mic', 3], ['note', 4], ['star', 4], ['disco', 2]],
};
const FLYBY = 3, BURST = 26;

export function makeSwarm(W, { dumplingGeo }) {
  const mobile = () => innerWidth < 760;
  const dens = mobile() ? 0.5 : 1;
  const geos = G(dumplingGeo);
  const group = new THREE.Group(); W.scene.add(group);
  W.scene.fog = new THREE.Fog('#07060d', 11, 28);
  // capacity per type = max over venues + flybys + burst slack
  const cap = {};
  Object.values(VENUES).forEach((list) => list.forEach(([t, n]) => (cap[t] = Math.max(cap[t] || 0, Math.ceil(n * dens)))));
  cap.bauble = Math.max(cap.bauble, Math.ceil(BURST * dens) + cap.bauble);
  const pools = {}, parts = [];
  const tmpC = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const [t, n0] of Object.entries(cap)) {
    const n = n0 * 2 + FLYBY, mesh = new THREE.InstancedMesh(geos[t](), TYPES[t].m(), n);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; group.add(mesh);
    const tint = TYPES[t].tint;
    for (let i = 0; i < n; i++) {
      mesh.setColorAt(i, tmpC.set(tint ? tint[i % tint.length] : '#ffffff')); mesh.setMatrixAt(i, ZERO);
      const p = { t, i, mesh, st: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), home: new THREE.Vector3(), q: new THREE.Quaternion().random(), spin: new THREE.Vector3(R(-1, 1), R(-1, 1), R(-1, 1)).normalize(), w: R(0.2, 0.9), s: 0, sT: 1, age: 0 };
      parts.push(p); (pools[t] ||= []).push(p);
    }
    mesh.instanceColor.needsUpdate = true;
  }
  const free = (t) => pools[t].find((p) => p.st === 0);
  // half extents of the view at depth z (world), with the camera at z=10
  const half = (z) => { const h = Math.tan((W.cam.fov * Math.PI) / 360) * (W.cam.position.z - z); return [h * W.cam.aspect, h]; };
  const tmpP = new THREE.Vector3();
  const homeAt = (p, zMin = -14, zMax = -2.2) => {
    for (let k = 0; k < 8; k++) {
      const z = R(zMin, zMax), [hx, hy] = half(z);
      p.home.set(R(-hx, hx) * 1.05, R(-hy, hy) * 1.05, z);
      tmpP.copy(p.home).add(group.position).project(W.cam);
      if (!inCalm(tmpP.x, tmpP.y)) break;
    }
    return p.home;
  };
  // tone: optional per-page dial (defaults leave directions 1-5 as they were)
  const TONE = { dens: 1, size: 1, drift: 1, spin: 1, flyby: true, stars: true };
  const sizeFor = (t, near) => R(...TYPES[t].s) * (mobile() ? 0.75 : 1) * (near ? 1 : 1.4) * TONE.size;

  // calm zones: css selectors whose boxes the drifting objects keep out of (type stays readable)
  let calmSel = '', calm = [], calmT = 0;
  const readCalm = () => {
    calm = [];
    if (calmSel) document.querySelectorAll(calmSel).forEach((el) => {
      const r = el.getBoundingClientRect(); if (r.width < 2 || r.bottom < 0 || r.top > innerHeight) return;
      const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity < 0.2) return;
      calm.push([(r.left / innerWidth) * 2 - 1.04, 1 - (r.bottom / innerHeight) * 2 - 0.05, (r.right / innerWidth) * 2 - 0.96, 1 - (r.top / innerHeight) * 2 + 0.05]);
    });
  };
  const inCalm = (x, y) => calm.find((c) => x > c[0] && x < c[2] && y > c[1] && y < c[3]);
  let venue = 'none', nextFly = 2500;
  const S = {
    group,
    get venue() { return venue; },
    calm(sel) { calmSel = sel; readCalm(); },
    tone(o) { Object.assign(TONE, o); if (o.lit) group.children.forEach((m) => (m.material.envMapIntensity = o.lit)); },
    setVenue(v, { from } = {}) {
      if (v === venue || !VENUES[v]) return; venue = v;
      // everyone currently on screen bursts outward
      parts.forEach((p) => { if (p.st === 1 || p.st === 2) { p.st = 3; p.age = 0; const d = p.pos.clone(); d.z = 0; d.normalize(); p.vel.set(d.x * R(5, 10), d.y * R(5, 10), R(2, 7)); } });
      // the new set flies in from the depth / edges
      VENUES[v].forEach(([t, n]) => {
        for (let k = 0; k < Math.ceil(n * dens * TONE.dens); k++) {
          const p = free(t); if (!p) break;
          homeAt(p); p.st = 1; p.age = -k * 0.06; p.s = 0; p.sT = sizeFor(t);
          const ang = R(0, Math.PI * 2);
          p.pos.copy(from || new THREE.Vector3(Math.cos(ang) * 14, Math.sin(ang) * 9, -26));
          if (from) p.pos.add(new THREE.Vector3(R(-0.5, 0.5), R(-0.5, 0.5), 0));
          p.vel.set(R(-0.12, 0.12), R(-0.1, 0.1), R(-0.05, 0.05)).multiplyScalar(TONE.drift);
        }
      });
    },
    // chrome baubles explode out of a point (world coords), then drift back into the depth
    burst(origin = new THREE.Vector3(), n = BURST) {
      for (let k = 0; k < Math.ceil(n * dens); k++) {
        const p = free(k % 4 === 0 && TONE.stars ? 'star' : 'bauble'); if (!p) break;
        p.st = 4; p.age = 0; p.s = 0; p.sT = sizeFor(p.t, true) * R(0.8, 1.6);
        p.pos.copy(origin).add(new THREE.Vector3(R(-1, 1), R(-0.6, 0.6), 0));
        const a = R(0, Math.PI * 2), sp = R(4, 13) * Math.sqrt(TONE.drift);
        p.vel.set(Math.cos(a) * sp, Math.sin(a) * sp * 0.75, R(-2, 6));
        homeAt(p);
      }
      if (venue === 'none') venue = 'party';
    },
    frame(now, dt) {
      const d = Math.min(0.05, dt / 1000), cam = W.cam;
      if ((calmT -= dt) < 0) { calmT = 300; readCalm(); }
      group.position.x = cam.position.x;
      // fly-bys: one big object streaks across in front, every few seconds
      if (!reduced && venue !== 'none' && TONE.flyby) {
        nextFly -= dt;
        if (nextFly < 0) {
          nextFly = R(2600, 5200) * (mobile() ? 1.6 : 1);
          const list = VENUES[venue], [t] = list[Math.floor(Math.random() * list.length)], p = free(t);
          if (p) {
            const z = R(1.5, 5), [hx, hy] = half(z), dir = Math.random() < 0.5 ? 1 : -1;
            p.st = 5; p.age = 0; p.s = p.sT = sizeFor(t, true) * R(1.1, 1.8);
            p.pos.set(-dir * (hx + 2.5), R(-hy, hy) * 0.8, z); p.vel.set(dir * R(7, 12), R(-1.2, 1.2), R(-0.5, 0.5)); p.w = R(1.5, 3);
          }
        }
      }
      const pn = new THREE.Vector3(), dq = new THREE.Quaternion(), M = new THREE.Matrix4(), one = new THREE.Vector3(), rp = new THREE.Vector3();
      const touched = new Set();
      for (const p of parts) {
        if (p.st === 0 && p.s === 0) continue;
        touched.add(p.mesh); p.age += d;
        if (p.st === 1) { // flying in
          if (p.age > 0) { p.pos.lerp(p.home, 1 - Math.pow(0.12, d)); p.s += (p.sT - p.s) * (1 - Math.pow(0.05, d)); if (p.pos.distanceToSquared(p.home) < 0.05) p.st = 2; }
        } else if (p.st === 2) { // idle drift
          p.pos.addScaledVector(p.vel, d * (reduced ? 0.3 : 1) * TONE.drift); p.s += (p.sT - p.s) * (1 - Math.pow(0.05, d));
          const [hx, hy] = half(p.pos.z);
          if (p.pos.x > hx * 1.2) p.pos.x = -hx * 1.2; else if (p.pos.x < -hx * 1.2) p.pos.x = hx * 1.2;
          if (p.pos.y > hy * 1.2) p.pos.y = -hy * 1.2; else if (p.pos.y < -hy * 1.2) p.pos.y = hy * 1.2;
          // pointer repulsion in screen space
          if (!reduced) {
            pn.copy(p.pos).add(group.position).project(cam);
            const dx = pn.x - ptr.x, dy = pn.y - ptr.y, dd = Math.hypot(dx, dy);
            if (dd < 0.28 && dd > 1e-4) { const f = (0.28 - dd) * 7 * d; p.pos.x += (dx / dd) * f * 3; p.pos.y += (dy / dd) * f * 2; }
          }
          // keep out of calm zones: drift toward the nearest edge and shrink a little while inside
          if (calm.length) {
            pn.copy(p.pos).add(group.position).project(cam); const c = inCalm(pn.x, pn.y);
            if (c) {
              const [hx, hy] = half(p.pos.z), ex = [c[0] - pn.x, c[2] - pn.x], ey = [c[1] - pn.y, c[3] - pn.y];
              const mx = Math.abs(ex[0]) < Math.abs(ex[1]) ? ex[0] : ex[1], my = Math.abs(ey[0]) < Math.abs(ey[1]) ? ey[0] : ey[1];
              if (Math.abs(mx) < Math.abs(my)) p.pos.x += Math.sign(mx) * hx * 1.6 * d; else p.pos.y += Math.sign(my) * hy * 1.6 * d;
              p.s *= Math.pow(0.5, d);
            }
          }
        } else if (p.st === 3) { // bursting out
          p.vel.multiplyScalar(1 + d * 1.5); p.pos.addScaledVector(p.vel, d);
          if (p.age > 0.5) p.s *= Math.pow(0.02, d);
          if (p.age > 1.6) { p.st = 0; p.s = 0; }
        } else if (p.st === 4) { // invite burst: explode, slow down, then sink into the depth
          p.pos.addScaledVector(p.vel, d); p.vel.multiplyScalar(Math.pow(0.18, d));
          p.s += (p.sT - p.s) * (1 - Math.pow(0.001, d));
          if (p.age > 1.1) { p.pos.lerp(p.home, 1 - Math.pow(0.3, d)); p.sT = Math.max(p.sT * Math.pow(0.6, d), sizeFor(p.t) * 0.6); }
          if (p.age > 3.5) { p.st = venue === 'party' || venue === 'end' || venue === 'baubles' ? 2 : 3; p.vel.set(R(-0.12, 0.12), R(-0.1, 0.1), 0).multiplyScalar(TONE.drift); p.age = 0; }
        } else if (p.st === 5) { // fly-by
          p.pos.addScaledVector(p.vel, d); const [hx] = half(p.pos.z);
          if (Math.abs(p.pos.x) > hx + 3) { p.st = 0; p.s = 0; }
        } else if (p.st === 0) { p.s = 0; }
        // spin
        dq.setFromAxisAngle(p.spin, p.w * d * (p.st === 3 || p.st === 4 ? 4 : 1) * (reduced ? 0.3 : 1) * TONE.spin); p.q.multiply(dq);
        // parallax: nearer objects follow the pointer more
        const f = (p.pos.z + 16) / 16;
        rp.set(p.pos.x - ptr.sx * f * 0.7, p.pos.y - ptr.sy * f * 0.45, p.pos.z);
        M.compose(rp, p.q, one.setScalar(Math.max(0, p.s)));
        p.mesh.setMatrixAt(p.i, M);
      }
      touched.forEach((m) => (m.instanceMatrix.needsUpdate = true));
    },
  };
  W.before.add(S);
  return S;
}
