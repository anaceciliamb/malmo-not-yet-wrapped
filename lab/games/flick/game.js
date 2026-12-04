// Chapter 2 · 18:00 Såjja · DUMPLING PONG
// Flick chrome dumplings down the table: into the soup bowl, the tea cup, or a colleague's wine.
// Swipe up to flick (length + speed = power, angle = aim). Each throw leaves a glowing arc. Six throws.
// onDone({ art, snapshot, flicks, hits, score, targets, wine, bg })
import * as CANNON from 'cannon-es';
import { THREE, PAL, stage, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand, snapshot } from '../_kit/kit.js';
import { dumplingGeo, dumplingMat, TINTS } from '../_kit/sajja.js';
import { pearlEnv, pearlLights, bandEnv, renderObjs, encode, fadeTable } from '../_kit/pearl.js';

export const copy = {
  flick: 'Swipe up to flick.',
  again: 'Again.',
  last: 'Last one.',
  bowl: 'Plop.',
  cup: 'Clink.',
  glass: 'Oh no.',
  miss: 'Nope.',
  endWine: 'Cheers.',
  endNone: 'Missed.',
  endSome: 'Not bad.',
  endMany: 'Sharp.',
  end2: 'Såjja. 18:00.',
  replay: 'Again',
};

const P = PAL.sajja;
const FLICKS = 6;
const SC = 0.28, R = 0.22;               // dumpling visual scale, physics sphere radius
const LAUNCH = new THREE.Vector3(0, R, 0.55);
const G = 11;
const TRAIL_COLS = [P.b, P.d, P.c, '#a98bff', '#ff6a4d', '#fff1d6'];
const CAP = 1100;                         // glow points per flick
const STYLE = `
.fl-count{position:absolute;left:max(16px,5cqw);top:max(16px,5cqh);pointer-events:none;display:flex;gap:6px;transition:opacity .6s}
.fl-count i{display:block;width:10px;height:10px;border-radius:50%;background:rgba(246,241,234,.85);box-shadow:0 0 10px rgba(255,220,180,.5);transition:transform .4s cubic-bezier(.16,1,.3,1),background .4s,opacity .4s}
.fl-count i.used{background:rgba(246,241,234,.18);box-shadow:none;transform:scale(.7)}
.fl-count i.hit{background:${P.b};box-shadow:0 0 12px ${P.b}}
.mg.fl-done .fl-count{opacity:0}
.mg.fl-done .mg-end{justify-content:flex-start;padding-top:9cqh}
`;

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-flick-css', STYLE);
  const S = stage(el, { fov: 34, exposure: 1.0 });
  const { scene, camera, root } = S;
  const A = sfx(sound);
  pearlEnv(S);
  pearlLights(scene);
  const warm = new THREE.PointLight(P.b, 4, 10, 1.6); warm.position.set(-2.5, 2.2, -3.4); scene.add(warm);
  const pink = new THREE.PointLight(P.d, 3, 10, 1.6); pink.position.set(2.5, 2, -5.2); scene.add(pink);

  const table = fadeTable(8.5); table.position.set(0, 0, -2.6); scene.add(table);

  // ---------- physics
  const W = new CANNON.World({ gravity: new CANNON.Vec3(0, -G, 0) });
  W.broadphase = new CANNON.SAPBroadphase(W); W.solver.iterations = 12;
  const mDump = new CANNON.Material('d'), mTable = new CANNON.Material('t'), mWare = new CANNON.Material('w');
  W.addContactMaterial(new CANNON.ContactMaterial(mDump, mTable, { friction: 0.5, restitution: 0.38 }));
  W.addContactMaterial(new CANNON.ContactMaterial(mDump, mWare, { friction: 0.25, restitution: 0.3 }));
  W.addContactMaterial(new CANNON.ContactMaterial(mDump, mDump, { friction: 0.4, restitution: 0.3 }));
  const tableBody = new CANNON.Body({ mass: 0, material: mTable, shape: new CANNON.Box(new CANNON.Vec3(3.3, 0.5, 6.6)) });
  tableBody.position.set(0, -0.5, -2.8); W.addBody(tableBody);

  // ---------- tableware: lathe visuals + ring-of-boxes physics
  const porcelain = new THREE.MeshPhysicalMaterial({ color: '#f6efe6', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.8 });
  const celadon = new THREE.MeshPhysicalMaterial({ color: '#9fe0c6', roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.8 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.03, metalness: 0, transmission: 1, thickness: 0.08, ior: 1.5, clearcoat: 1, envMapIntensity: 1.6, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
  const liquid = (col) => new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 0.9 });
  const lathe = (pts, mat, seg = 64) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat);
  const ring = (body, r, y0, y1, n = 16, th = 0.05) => {
    const segL = (2 * Math.PI * r) / n * 0.62;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, q = new CANNON.Quaternion(); q.setFromEuler(0, -a, 0);
      body.addShape(new CANNON.Box(new CANNON.Vec3(th / 2, (y1 - y0) / 2, segL)), new CANNON.Vec3(Math.cos(a) * r, (y0 + y1) / 2, Math.sin(a) * r), q);
    }
  };
  const targets = [];
  const addTarget = (id, x, z, build) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const body = new CANNON.Body({ mass: 0, material: mWare }); body.position.set(x, 0, z);
    const T = { id, g, body, x, z, hits: 0, ...build(g, body) };
    W.addBody(body); targets.push(T); return T;
  };
  // soup bowl: wide, shallow, broth inside
  addTarget('bowl', -1.05, -3.5, (g, b) => {
    g.add(lathe([[0, 0.0], [0.34, 0.0], [0.36, 0.04], [0.6, 0.18], [0.72, 0.36], [0.69, 0.37], [0.58, 0.2], [0.34, 0.07], [0, 0.07]], porcelain));
    const broth = new THREE.Mesh(new THREE.CircleGeometry(0.6, 48), liquid('#c9852c')); broth.rotation.x = -Math.PI / 2; broth.position.y = 0.2; g.add(broth);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.705, 0.012, 8, 72), new THREE.MeshPhysicalMaterial({ color: P.a, roughness: 0.3, clearcoat: 1 })); band.rotation.x = Math.PI / 2; band.position.y = 0.33; g.add(band);
    b.addShape(new CANNON.Cylinder(0.5, 0.36, 0.2, 16), new CANNON.Vec3(0, 0.1, 0));
    ring(b, 0.68, 0.08, 0.36, 18);
    return { inner: 0.6, floor: 0.2, rim: 0.36, pts: 1, liquidY: 0.2, col: '#c9852c' };
  });
  // tea cup: small, tall
  addTarget('cup', 1.0, -4.3, (g, b) => {
    g.add(lathe([[0, 0], [0.24, 0], [0.26, 0.03], [0.36, 0.2], [0.4, 0.44], [0.37, 0.44], [0.33, 0.22], [0.24, 0.07], [0, 0.07]], celadon));
    const tea = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), liquid('#7a4a12')); tea.rotation.x = -Math.PI / 2; tea.position.y = 0.3; g.add(tea);
    b.addShape(new CANNON.Cylinder(0.3, 0.24, 0.12, 14), new CANNON.Vec3(0, 0.06, 0));
    ring(b, 0.385, 0.08, 0.44, 16);
    return { inner: 0.33, floor: 0.12, rim: 0.44, pts: 2, liquidY: 0.3, col: '#7a4a12' };
  });
  // the colleague's wine glass: stem, bowl, red wine
  addTarget('glass', 0.1, -5.6, (g, b) => {
    const prof = [[0, 0], [0.32, 0], [0.33, 0.012], [0.05, 0.03], [0.035, 0.1], [0.035, 0.8], [0.14, 0.88], [0.4, 1.02], [0.53, 1.28], [0.52, 1.55], [0.505, 1.55], [0.515, 1.28], [0.39, 1.04], [0.13, 0.91], [0, 0.9]];
    g.add(lathe(prof, glassMat, 72));
    const wine = lathe([[0, 0.92], [0.13, 0.93], [0.38, 1.06], [0.48, 1.2], [0, 1.2]], liquid('#6d0716'), 48); g.add(wine);
    b.addShape(new CANNON.Cylinder(0.3, 0.3, 0.03, 16), new CANNON.Vec3(0, 0.015, 0));
    b.addShape(new CANNON.Cylinder(0.04, 0.04, 0.85, 8), new CANNON.Vec3(0, 0.45, 0));
    b.addShape(new CANNON.Cylinder(0.4, 0.13, 0.16, 14), new CANNON.Vec3(0, 0.96, 0));
    ring(b, 0.53, 1.04, 1.55, 20, 0.04);
    return { inner: 0.48, floor: 1.04, rim: 1.55, pts: 3, liquidY: 1.2, col: '#6d0716' };
  });

  // ---------- dumplings
  const dGeo = dumplingGeo(); dGeo.scale(SC, SC, SC);
  const mats = TINTS.map((t) => dumplingMat(t));
  const makeDumpMesh = (i) => { const g = new THREE.Group(); const m = new THREE.Mesh(dGeo, mats[i % mats.length]); m.position.y = -0.2; g.add(m); g.userData.m = m; return g; };
  // the waiting ones, on a little dish at your elbow
  const dish = lathe([[0, 0], [0.45, 0], [0.55, 0.06], [0.52, 0.07], [0.42, 0.03], [0, 0.03]], porcelain); dish.position.set(1.45, 0, 0.45); scene.add(dish);
  const tintBase = Math.floor(rand(0, TINTS.length));
  const waiting = [];
  const layWaiting = () => {
    waiting.splice(0).forEach((g) => scene.remove(g));
    for (let i = 0; i < FLICKS; i++) {
      const g = makeDumpMesh(tintBase + i); const a = i * 1.05;
      g.position.set(1.45 + Math.cos(a) * (i ? 0.25 : 0), 0.03 + 0.2, 0.45 + Math.sin(a) * (i ? 0.25 : 0)); g.rotation.y = rand(0, 6);
      if (i > 3) g.position.y += 0.18;
      scene.add(g); waiting.push(g);
    }
  };

  // ---------- glow trails (one Points cloud, colour per throw)
  const tPos = new Float32Array(FLICKS * CAP * 3), tCol = new Float32Array(FLICKS * CAP * 3), tF = new Float32Array(FLICKS * CAP);
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3)); tGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3)); tGeo.setAttribute('aF', new THREE.BufferAttribute(tF, 1));
  tGeo.setDrawRange(0, 0);
  const tMat = new THREE.ShaderMaterial({
    uniforms: { uCur: { value: 0 }, uSize: { value: 1 }, uTime: { value: 0 } },
    vertexShader: `attribute vec3 color; attribute float aF; uniform float uCur; uniform float uSize; varying vec3 vC; varying float vA;
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; float cur=step(abs(aF-uCur),.5);
        vC=color; vA=mix(.55,1.,cur); gl_PointSize=uSize*mix(.11,.15,cur)/-mv.z; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 d=gl_PointCoord-.5; float r=length(d); float a=smoothstep(.5,.0,r); a=a*a;
      gl_FragColor=vec4(vC*(.6+1.4*smoothstep(.22,.0,r))*a*vA, a*vA); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const trail = new THREE.Points(tGeo, tMat); trail.frustumCulled = false; trail.renderOrder = 3; scene.add(trail);
  let tN = 0;
  const tc = new THREE.Color();
  const pushTrail = (p, fi) => {
    if (tN >= FLICKS * CAP) return;
    tPos[tN * 3] = p.x; tPos[tN * 3 + 1] = p.y; tPos[tN * 3 + 2] = p.z;
    tc.set(TRAIL_COLS[fi % TRAIL_COLS.length]); tCol[tN * 3] = tc.r; tCol[tN * 3 + 1] = tc.g; tCol[tN * 3 + 2] = tc.b; tF[tN] = fi; tN++;
  };
  // aim preview dots
  const AIM = 14, aPos = new Float32Array(AIM * 3), aCol = new Float32Array(AIM * 3).fill(1), aF = new Float32Array(AIM).fill(-9);
  const aGeo = new THREE.BufferGeometry(); aGeo.setAttribute('position', new THREE.BufferAttribute(aPos, 3)); aGeo.setAttribute('color', new THREE.BufferAttribute(aCol, 3)); aGeo.setAttribute('aF', new THREE.BufferAttribute(aF, 1));
  const aim = new THREE.Points(aGeo, tMat); aim.frustumCulled = false; aim.visible = false; scene.add(aim);

  // splash droplets
  const SPN = 80, spPos = new Float32Array(SPN * 3), spV = Array.from({ length: SPN }, () => new THREE.Vector3()), spL = new Float32Array(SPN).fill(1);
  const spGeo = new THREE.BufferGeometry(); spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  const spMat = new THREE.PointsMaterial({ color: '#ffffff', size: 0.07, transparent: true, depthWrite: false });
  const splashPts = new THREE.Points(spGeo, spMat); splashPts.frustumCulled = false; scene.add(splashPts);
  const splash = (p, col, n = 40, k = 1) => {
    spMat.color.set(col); let c = 0;
    for (let i = 0; i < SPN && c < n; i++) { if (spL[i] < 1) continue; c++; spL[i] = 0; spPos[i * 3] = p.x; spPos[i * 3 + 1] = p.y; spPos[i * 3 + 2] = p.z; const a = rand(0, 6.28), s = rand(0.6, 2.2) * k; spV[i].set(Math.cos(a) * s, rand(2, 4.5) * k, Math.sin(a) * s); }
  };

  // ---------- sound
  const whoosh = (k) => { A.noise(0.28, { f: 700, q: 2, gain: 0.07 + k * 0.06, to: 2600 }); A.tone(1800, { dur: 0.03, type: 'square', gain: 0.02, lp: 4000 }); };
  const thud = (k) => { A.tone(150 + rand(-20, 20), { dur: 0.14, gain: Math.min(0.2, 0.04 + k * 0.03), to: 70 }); A.noise(0.08, { f: 500, q: 0.8, type: 'lowpass', gain: Math.min(0.2, 0.04 + k * 0.03) }); };
  const clink = (k = 1, f0 = 2500) => { const f = f0 * rand(0.95, 1.05); A.tone(f, { dur: 0.6, type: 'triangle', gain: 0.06 * k }); A.tone(f * 1.5, { dur: 0.4, gain: 0.03 * k }); };
  const ding = () => { A.tone(1760, { dur: 1.6, gain: 0.07 }); A.tone(2637, { dur: 1.2, gain: 0.04 }); A.tone(3520, { dur: 0.8, gain: 0.02 }); };
  const plop = () => { A.tone(260, { dur: 0.16, gain: 0.22, to: 90 }); A.noise(0.25, { f: 1800, q: 0.7, type: 'highpass', gain: 0.07, to: 600 }); };
  const chime = () => [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => A.tone(f, { dur: 1.2, type: 'triangle', gain: 0.06, when: i * 0.07 }));
  const sad = () => { A.tone(392, { dur: 0.3, type: 'triangle', gain: 0.05 }); A.tone(330, { dur: 0.5, type: 'triangle', gain: 0.05, when: 0.18 }); };

  // ---------- DOM
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const H = hint(root, '');
  const setHint = (txt, ms = 200) => { H.hide(); if (txt) later(() => { if (step === 'done') return; H.el.firstChild.textContent = txt; H.show(); }, ms); };
  const E = endCard(root, copy.endSome, copy.end2, copy.replay);
  const dots = document.createElement('div'); dots.className = 'fl-count'; dots.innerHTML = '<i></i>'.repeat(FLICKS); root.appendChild(dots);
  const dotEls = [...dots.children];

  // ---------- state
  let step = 'play', phase = 'hop', phaseT = 0, stepT = 0, t = 0, fi = 0, endK = 0, doneFired = false;
  let cur = null;               // { g, body, fi, trail:[], bounces:[], restT, hit, flyT, last }
  const throws = [];            // per throw: { pts:[Vector3], land:Vector3|null, hit:id|null, bounces:[] }
  const hits = [];
  const drag = { on: false, x0: 0, y0: 0, samples: [], w: 1, h: 1 };
  let waitingHop = null;

  const nextDumpling = () => {
    if (fi >= FLICKS) return;
    const g = waiting[fi]; waitingHop = { g, from: g.position.clone(), t: 0 };
    phase = 'hop'; phaseT = 0;
  };

  // power and aim from a swipe
  const fromSwipe = (dxN, dyN, vyN) => {
    const p1 = clamp((dyN - 0.04) / 0.42), p2 = clamp((vyN - 0.4) / 3.2);
    const pw = clamp(0.5 * p1 + 0.5 * Math.max(p1 * 0.6, p2));
    const sp = 4.6 + 5.2 * pw, el = 0.74, yaw = clamp(Math.atan2(dxN * 1.2, Math.max(0.05, dyN)) * 0.85, -0.55, 0.55);
    return new CANNON.Vec3(Math.sin(yaw) * Math.cos(el) * sp, Math.sin(el) * sp, -Math.cos(yaw) * Math.cos(el) * sp);
  };
  const vNow = () => {
    const s = drag.samples, last = s[s.length - 1]; let first = s[0];
    for (let i = s.length - 1; i >= 0; i--) { if (last.t - s[i].t > 110) break; first = s[i]; }
    const dt = Math.max(16, last.t - first.t) / 1000;
    return { dx: (last.x - drag.x0) / drag.w, dy: (drag.y0 - last.y) / drag.h, vy: (first.y - last.y) / drag.h / dt };
  };

  const launch = (v) => {
    const g = waitingHop?.g || waiting[fi]; waitingHop = null;
    const body = new CANNON.Body({ mass: 0.2, material: mDump, linearDamping: 0.08, angularDamping: 0.35, shape: new CANNON.Sphere(R) });
    body.position.set(LAUNCH.x, LAUNCH.y, LAUNCH.z); body.velocity.copy(v);
    body.angularVelocity.set(-rand(5, 9), rand(-2, 2), rand(-1, 1));
    W.addBody(body);
    const th = { pts: [LAUNCH.clone()], land: null, hit: null, bounces: [], fi };
    throws.push(th);
    cur = { g, body, fi, th, restT: 0, flyT: 0, hit: null, hitT: 0, lastHit: 0, last: LAUNCH.clone(), inT: {} };
    body.addEventListener('collide', (e) => {
      const k = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (k < 0.6 || t - cur.lastHit < 0.07) return; cur.lastHit = t;
      g.userData.sqV = (g.userData.sqV || 0) + Math.min(8, k * 1.6);
      const b = e.body;
      if (b === tableBody) { thud(k); if (th.bounces.length < 8) th.bounces.push(new THREE.Vector3(body.position.x, 0, body.position.z)); }
      else if (b.mass === 0) { const T = targets.find((x) => x.body === b); clink(Math.min(1.2, k * 0.25), T?.id === 'glass' ? 3400 : T?.id === 'cup' ? 2700 : 2200); }
      else thud(k * 0.6);
    });
    dotEls[fi].classList.add('used');
    fi++; phase = 'fly'; phaseT = 0; whoosh(clamp(v.length() / 11)); H.hide();
  };

  const scoreHit = (T) => {
    cur.hit = T.id; cur.hitT = t; cur.th.hit = T.id; T.hits++; hits.push(T.id); dotEls[cur.fi].classList.add('hit');
    const p = new THREE.Vector3(cur.body.position.x, T.liquidY, cur.body.position.z);
    splash(p, T.col, T.id === 'glass' ? 60 : 36, T.id === 'glass' ? 0.8 : 0.7);
    if (T.id === 'glass') { ding(); plop(); } else if (T.id === 'cup') { clink(1.2, 2700); plop(); } else plop();
    cur.body.velocity.scale(0.15, cur.body.velocity); cur.body.angularVelocity.scale(0.2, cur.body.angularVelocity);
    setHint(copy[T.id], 60);
  };

  const settle = () => {
    const th = cur.th;
    const bp = cur.body.position;
    th.land = bp.y > -0.5 ? new THREE.Vector3(bp.x, bp.y, bp.z) : null;
    if (!cur.hit) { setHint(copy.miss, 60); sad(); }
    cur.body.type = CANNON.Body.STATIC; cur.body.mass = 0; cur.body.updateMassProperties(); cur.body.velocity.setZero(); cur.body.angularVelocity.setZero();
    if (bp.y < -0.5) { W.removeBody(cur.body); cur.g.visible = false; }
    landed.push(cur); cur = null;
    if (fi >= FLICKS) later(finish, 900);
    else { phase = 'between'; phaseT = 0; later(() => { if (step === 'play') { nextDumpling(); setHint(fi === FLICKS - 1 ? copy.last : copy.again, 500); } }, 900); }
  };
  const landed = [];

  // ---------- end + art
  let artEnv = null, artBg = P.a;
  const finish = () => {
    if (step !== 'play') return;
    step = 'done'; stepT = 0; H.hide(); aim.visible = false;
    const wine = hits.includes('glass');
    const n = hits.length;
    root.querySelector('.mg-end .l1>span').textContent = wine ? copy.endWine : n === 0 ? copy.endNone : n >= 4 ? copy.endMany : copy.endSome;
    root.classList.add('fl-done');
    chime();
    later(() => {
      if (step !== 'done') return;
      E.show();
      if (doneFired) return; doneFired = true;
      let shot = '', art = '';
      try { shot = snapshot(S, [...targets.map((x) => x.g), ...landed.filter((c) => c.g.visible).map((c) => c.g)], { dir: [0.5, 0.8, 1], pad: 1.1 }); } catch (_) { /* noop */ }
      try { art = drawArt(); } catch (e) { console.warn(e); }
      const score = targets.reduce((s, x) => s + x.hits * x.pts, 0);
      onDone({ art, snapshot: shot, flicks: FLICKS, hits: n, score, targets: hits.slice(), wine, bg: artBg });
    }, 1300);
  };

  const drawArt = () => {
    const N = 512, x = document.createElement('canvas'); x.width = x.height = N; const c = x.getContext('2d');
    artBg = P.a; artEnv = artEnv || bandEnv(S, '#1a0710', { hi: '#fff4e6', lo: P.a });
    // a chrome dot, rendered once with the flat-colour env
    const probe = makeDumpMesh(0); probe.userData.m.material = dumplingMat('#ffffff'); probe.userData.m.material.iridescence = 0.3; probe.userData.m.material.roughness = 0.08; scene.add(probe);
    const dot = renderObjs(S, [probe], { size: 160, dir: [0.25, 0.75, 0.6], pad: 1.05, env: artEnv }).canvas;
    scene.remove(probe); probe.userData.m.material.dispose();
    // project with a virtual 3/4 side camera, then fit everything into the square
    const vc = new THREE.PerspectiveCamera(18, 1, 0.1, 200); const AC = window.__flArtCam || [4.5, 5.5, 7.5]; vc.position.set(AC[0], AC[1], AC[2]); vc.lookAt(0, 0.6, -2.6); vc.updateMatrixWorld();
    const pr = (p) => { const v = p.clone().project(vc); return [v.x, -v.y]; };
    const shapes = targets.map((T) => {
      const circ = (y, r) => Array.from({ length: 33 }, (_, i) => pr(new THREE.Vector3(T.x + Math.cos(i / 32 * 6.283) * r, y, T.z + Math.sin(i / 32 * 6.283) * r)));
      if (T.id === 'glass') return { lines: [circ(0.0, 0.32), circ(1.55, 0.52), circ(1.2, 0.48)], segs: [[[0.035, 0.03], [0.035, 0.88]], [[-0.035, 0.03], [-0.035, 0.88]], [[0.52, 1.55], [0.53, 1.28], [0.4, 1.02], [0.12, 0.89]], [[-0.52, 1.55], [-0.53, 1.28], [-0.4, 1.02], [-0.12, 0.89]]].map((s) => s.map(([dx, y]) => pr(new THREE.Vector3(T.x, y, T.z + dx)))) };
      if (T.id === 'cup') return { lines: [circ(0.44, 0.4), circ(0.0, 0.25)], segs: [[[0.4, 0.44], [0.33, 0.18], [0.25, 0]], [[-0.4, 0.44], [-0.33, 0.18], [-0.25, 0]]].map((s) => s.map(([dx, y]) => pr(new THREE.Vector3(T.x, y, T.z + dx)))) };
      return { lines: [circ(0.36, 0.72), circ(0.0, 0.36)], segs: [[[0.72, 0.36], [0.55, 0.14], [0.36, 0]], [[-0.72, 0.36], [-0.55, 0.14], [-0.36, 0]]].map((s) => s.map(([dx, y]) => pr(new THREE.Vector3(T.x, y, T.z + dx)))) };
    });
    const paths = throws.map((th) => th.pts.filter((p) => p.y > -0.3 && Math.abs(p.x) < 3.2 && p.z > -9).map(pr));
    const all = [...paths.flat(), ...shapes.flatMap((s) => [...s.lines.flat(), ...s.segs.flat()]), pr(LAUNCH)];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    all.forEach(([a, b]) => { x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); });
    const pad = 54, sc = (N - pad * 2) / Math.max(x1 - x0, y1 - y0), ox = (N - (x1 - x0) * sc) / 2 - x0 * sc, oy = (N - (y1 - y0) * sc) / 2 - y0 * sc;
    const M = ([a, b]) => [a * sc + ox, b * sc + oy];
    c.fillStyle = artBg; c.fillRect(0, 0, N, N);
    c.lineCap = 'round'; c.lineJoin = 'round';
    // tableware in ink
    c.strokeStyle = '#07060d'; c.lineWidth = 3;
    shapes.forEach((s) => [...s.lines, ...s.segs].forEach((l) => { c.beginPath(); l.forEach((p, i) => { const [a, b] = M(p); i ? c.lineTo(a, b) : c.moveTo(a, b); }); c.stroke(); }));
    // the throws: glowing cream arcs
    c.save(); c.shadowColor = 'rgba(255,244,230,.85)'; c.shadowBlur = 10;
    paths.forEach((pts, i) => {
      if (pts.length < 2) return;
      c.strokeStyle = '#fff4e6'; c.lineWidth = throws[i].hit ? 5 : 3.2; c.globalAlpha = throws[i].hit ? 1 : 0.85;
      c.beginPath(); pts.forEach((p, j) => { const [a, b] = M(p); j ? c.lineTo(a, b) : c.moveTo(a, b); }); c.stroke();
    });
    c.restore(); c.globalAlpha = 1;
    // bounces: small cream dots; landings: chrome dumplings (ringed when they went in)
    c.fillStyle = '#fff4e6';
    throws.forEach((th) => th.bounces.forEach((b) => { const [a, bb] = M(pr(b)); c.beginPath(); c.arc(a, bb, 4, 0, 7); c.fill(); }));
    const ds = 70;
    throws.forEach((th) => {
      if (!th.land) return; const [a, b] = M(pr(th.land));
      if (th.hit) { c.strokeStyle = '#fff4e6'; c.lineWidth = 3; c.beginPath(); c.arc(a, b - ds * 0.12, ds * 0.78, 0, 7); c.stroke(); }
      c.fillStyle = 'rgba(7,6,13,.55)'; c.beginPath(); c.ellipse(a + 3, b + ds * 0.1, ds * 0.3, ds * 0.1, 0, 0, 7); c.fill();
      c.drawImage(dot, a - ds / 2, b - ds * 0.62, ds, ds);
    });
    return encode(x, 150000);
  };

  // ---------- input
  const unbind = pointer(root, {
    down(p) {
      if (!L.running) return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      if (step === 'done') { if (stepT > 1.6) reset(); return; }
      if (phase !== 'ready') return;
      Object.assign(drag, { on: true, x0: p.x, y0: p.y, w: p.w, h: p.h, samples: [{ x: p.x, y: p.y, t: p.t }] });
      phase = 'aim'; phaseT = 0; H.hide(); timers.forEach(clearTimeout); timers.clear();
    },
    move(p, isDown) { if (drag.on && isDown) { drag.samples.push({ x: p.x, y: p.y, t: p.t }); if (drag.samples.length > 40) drag.samples.shift(); } },
    up(p) {
      if (!drag.on) return; drag.on = false; aim.visible = false;
      drag.samples.push({ x: p.x, y: p.y, t: p.t });
      const s = vNow();
      if (s.dy < 0.05) { phase = 'ready'; setHint(copy.flick, 80); if (waiting[fi]) waiting[fi].userData.sqV = 4; return; }
      launch(fromSwipe(s.dx, s.dy, s.vy));
    },
  });

  const reset = () => {
    E.hide(); root.classList.remove('fl-done'); timers.forEach(clearTimeout); timers.clear();
    landed.splice(0).forEach((c) => { W.removeBody(c.body); scene.remove(c.g); });
    if (cur) { W.removeBody(cur.body); scene.remove(cur.g); cur = null; }
    targets.forEach((T) => (T.hits = 0));
    throws.length = 0; hits.length = 0; tN = 0; tGeo.setDrawRange(0, 0); fi = 0; doneFired = false; endK = 0;
    dotEls.forEach((d) => d.classList.remove('used', 'hit'));
    layWaiting(); step = 'play'; stepT = 0; nextDumpling(); setHint(copy.flick, 600);
  };

  // ---------- layout
  let portrait = false, camD = 10;
  S.onResize(() => { portrait = S.aspect < 0.9; tMat.uniforms.uSize.value = S.h * S.renderer.getPixelRatio() * 2.2; });
  const look = new THREE.Vector3(0, 0.3, -3.4);
  const camDir = new THREE.Vector3();
  const v3 = new THREE.Vector3();

  const L = loop((dt) => {
    t += dt; stepT += dt; phaseT += dt; tMat.uniforms.uCur.value = cur ? cur.fi : -1;

    // ---- next dumpling hops from the dish to the mark
    if (phase === 'hop' && waitingHop) {
      const h = waitingHop; h.t = Math.min(1, h.t + dt / 0.45);
      const k = h.t * h.t * (3 - 2 * h.t);
      h.g.position.lerpVectors(h.from, LAUNCH, k); h.g.position.y += Math.sin(k * Math.PI) * 0.6;
      h.g.rotation.y += dt * 4 * (1 - k);
      if (h.t >= 1) { phase = 'ready'; phaseT = 0; h.g.userData.sqV = 6; thud(0.8); }
    }
    // ---- aiming: the dumpling squats under the finger, dotted preview of the throw
    const hg = waiting[fi];
    if (phase === 'aim' && hg && drag.samples.length) {
      const s = vNow(), v = fromSwipe(s.dx, Math.max(0.05, s.dy), Math.max(s.vy, s.dy * 4));
      aim.visible = s.dy > 0.03;
      for (let i = 0; i < AIM; i++) {
        const tt = (i + 1) * 0.045;
        aPos[i * 3] = LAUNCH.x + v.x * tt; aPos[i * 3 + 1] = LAUNCH.y + v.y * tt - 0.5 * G * tt * tt; aPos[i * 3 + 2] = LAUNCH.z + v.z * tt;
      }
      aGeo.attributes.position.needsUpdate = true;
      hg.userData.squat = damp(hg.userData.squat || 0, clamp(s.dy * 2.2), 14, dt);
      hg.rotation.y = damp(hg.rotation.y, -Math.atan2(v.x, -v.z), 10, dt);
    } else if (hg) hg.userData.squat = damp(hg.userData.squat || 0, 0, 10, dt);

    // ---- physics + the flying one
    W.step(1 / 120, dt, 6);
    if (cur) {
      const b = cur.body, g = cur.g;
      g.position.set(b.position.x, b.position.y, b.position.z); g.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      cur.flyT += dt;
      // glow trail: evenly spaced points
      v3.set(b.position.x, b.position.y, b.position.z);
      const d = v3.distanceTo(cur.last), n = Math.floor(d / 0.03);
      for (let i = 1; i <= n; i++) pushTrail(cur.last.clone().lerp(v3, i / n), cur.fi);
      if (n) { cur.last.copy(v3); tGeo.setDrawRange(0, tN); tGeo.attributes.position.needsUpdate = true; tGeo.attributes.color.needsUpdate = true; tGeo.attributes.aF.needsUpdate = true; }
      if (cur.th.pts[cur.th.pts.length - 1].distanceTo(v3) > 0.08) cur.th.pts.push(v3.clone());
      // in a target?
      if (!cur.hit) for (const T of targets) {
        const rr = Math.hypot(b.position.x - T.x, b.position.z - T.z);
        if (rr < T.inner && b.position.y - R < T.rim - 0.04 && b.position.y - R > T.floor - 0.06) { cur.inT[T.id] = (cur.inT[T.id] || 0) + dt; if (cur.inT[T.id] > 0.12) { scoreHit(T); break; } }
      }
      const slow = b.velocity.length() < 0.12;
      cur.restT = slow ? cur.restT + dt : 0;
      if (cur.restT > 0.35 || b.position.y < -1.5 || cur.flyT > 6 || (cur.hit && t - cur.hitT > 0.9)) settle();
    }
    landed.forEach((c) => { c.g.position.set(c.body.position.x, c.body.position.y, c.body.position.z); });

    // ---- squish springs on all dumpling meshes
    new Set([...waiting, ...landed.map((c) => c.g), ...(cur ? [cur.g] : [])]).forEach((g) => {
      const u = g.userData; u.sqV = (u.sqV || 0) + (-(u.sq || 0) * 300 - (u.sqV || 0) * 12) * dt; u.sq = (u.sq || 0) + u.sqV * dt;
      const q = clamp((u.sq || 0) * 0.05 + (u.squat || 0) * 0.22, -0.25, 0.35);
      u.m.scale.set(1 + q * 0.6, 1 - q, 1 + q * 0.6);
    });
    // ---- splash
    let any = false;
    for (let i = 0; i < SPN; i++) {
      if (spL[i] >= 1) { spPos[i * 3 + 1] = -50; continue; }
      any = true; spL[i] += dt * 1.4; spV[i].y -= G * dt;
      spPos[i * 3] += spV[i].x * dt; spPos[i * 3 + 1] += spV[i].y * dt; spPos[i * 3 + 2] += spV[i].z * dt;
      if (spPos[i * 3 + 1] < 0.01) { spPos[i * 3 + 1] = 0.01; spV[i].set(0, 0, 0); }
    }
    if (any || spGeo.userData.dirty) { spGeo.attributes.position.needsUpdate = true; spGeo.userData.dirty = any; }

    // ---- camera: behind your plate, looking down the table; lifts at the end to see every arc
    endK = damp(endK, step === 'done' ? 1 : 0, 1.6, dt);
    const el = lerp(portrait ? 0.66 : 0.58, portrait ? 0.86 : 0.8, endK);
    camDir.set((portrait ? 0.16 : 0.3) + Math.sin(endK * 0.5) * 0.3, el, Math.sqrt(1 - el * el)).normalize();
    const fw = portrait ? 4.8 : 9.5, fh = portrait ? 9.4 : 7.4;
    camD = damp(camD, S.fitDist(fw, fh) * (portrait ? 0.92 : 1) * (1 + endK * (portrait ? 0.5 : 0.15)), 3, dt);
    look.set(0, 0.35, lerp(portrait ? -1.9 : -2.1, portrait ? -4.0 : -4.3, endK));
    if (cur && !reduced) look.z = lerp(look.z, clamp(cur.body.position.z * 0.25 - 2.2, -3.6, -2.2), 0.5);
    camera.position.copy(camDir).multiplyScalar(camD).add(look);
    camera.lookAt(look);
    S.render();
  });

  layWaiting();
  nextDumpling();
  S.render();
  root.__fl = {
    get phase() { return phase; }, get step() { return step; }, get fi() { return fi; }, hits, throws, targets,
    // test hook: fire a flick directly in world terms
    fire(vx, vy, vz) { if (phase === 'ready' || phase === 'aim') launch(new CANNON.Vec3(vx, vy, vz)); },
    drawArt: () => drawArt(), fromSwipe: (a, b, c) => { const v = fromSwipe(a, b, c); return [v.x, v.y, v.z]; },
  };
  return {
    start() { L.start(); if (step === 'play' && fi === 0) setHint(copy.flick, 600); },
    stop() { L.stop(); drag.on = false; },
    destroy() { L.stop(); A.stopAll(); timers.forEach(clearTimeout); unbind(); mats.forEach((m) => m.dispose()); dGeo.dispose(); S.dispose(); },
  };
}
