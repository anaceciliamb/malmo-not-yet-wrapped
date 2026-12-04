// Play with your food — 18:00, Såjja. What you shouldn't do as an adult at an office dinner.
//   1 tip    hold: the bowl tips and the noodles slump out onto the tablecloth (rope physics, a dozen strands)
//   2 play   drag through the noodles to push them, or grab one and pull it: you draw line art with wet noodles.
//            Sauces: hold to pour; they pool, stain the cloth, tint the noodles, smear when you drag through.
//            Shrimp: chopsticks pick one up, drag, let go to drop it on the art.
// onDone({ art, snapshot, strands, sauces, shrimps }) — art: 512px top-down graphic of the table; snapshot: 256px 3D.
import { THREE, PAL, stage, neonEnv, chrome, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand, snapshot } from '../_kit/kit.js';
import { makeChopsticks } from '../_kit/sajja.js';

export const copy = {
  tip: 'Tip the bowl.',
  play: 'Play with your food.',
  tools: ['Hand', 'Soy', 'Chilli', 'Sesame', 'Shrimp'],
  done: 'Done.',
  end1: 'Dinner.',
  end2: 'Såjja. 18:00.',
  again: 'Again',
};

const P = PAL.sajja;
const NS = 12, NP = 48, SEG = 0.085, RAD = 0.045, RING = 8;
const BOUND = 3.0, CL = 1024, CW = 10, ART = 512, VIEW = 3.2;
const CLOTH = '#2433c9', NOODLE = '#ffd25e';
const TOOLS = [
  { id: 'hand', bg: '#f6f1ea' },
  { id: 'soy', bg: '#2a1106', hex: '#2a1106', tint: 0.75 },
  { id: 'chilli', bg: '#ff2a14', hex: '#ff2a14', tint: 0.6 },
  { id: 'sesame', bg: '#d99a2b', hex: '#d99a2b', tint: 0.45 },
  { id: 'shrimp', bg: '#ff8a66' },
];
const MAX_SHRIMP = 6;
const STYLE = `
.mg.nd .mg-hint{bottom:calc(max(14px,4cqh) + 66px)}
.nd-tools{position:absolute;left:50%;bottom:max(14px,4cqh);transform:translateX(-50%);display:flex;gap:8px;transition:opacity .5s,transform .5s cubic-bezier(.16,1,.3,1)}
.nd-tools.off{opacity:0;pointer-events:none;transform:translate(-50%,12px)}
.nd-tools button{width:52px;height:52px;border-radius:50%;border:0;cursor:pointer;font:700 9px/1 "Space Mono",monospace;letter-spacing:.06em;text-transform:uppercase;
  box-shadow:inset 0 0 0 2px rgba(246,241,234,.22),0 4px 14px rgba(0,0,0,.35);transition:transform .3s cubic-bezier(.16,1,.3,1),box-shadow .3s}
.nd-tools button[aria-pressed=true]{transform:translateY(-6px) scale(1.06);box-shadow:0 0 0 3px #f6f1ea,0 8px 20px rgba(0,0,0,.4)}
.nd-chip{position:absolute;right:max(14px,4cqw);top:max(10px,3.4cqh);min-height:44px;padding:0 22px;border-radius:999px;border:0;background:#f6f1ea;color:#07060d;cursor:pointer;
  font:700 clamp(11px,3.2cqmin,13px)/1 "Space Mono",monospace;letter-spacing:.14em;text-transform:uppercase;transition:opacity .4s,transform .4s}
.nd-chip.off{opacity:0;pointer-events:none;transform:translateY(-8px)}
.mg.nd-done .mg-end{justify-content:flex-start;padding-top:6cqh}
@media (prefers-reduced-motion:reduce){.nd-tools,.nd-chip,.nd-tools button{transition-duration:.01s}}
`;

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-noodles-css', STYLE);
  const S = stage(el, { fov: 30, exposure: 1.05 });
  const { scene, camera, root } = S;
  root.classList.add('nd');
  const A = sfx(sound);
  neonEnv(S, [P.a, P.b, P.c, P.d], { dome: '#1a1030' });
  scene.add(new THREE.HemisphereLight('#fff2e0', '#141030', 1.0));
  const key = new THREE.DirectionalLight('#fff4e6', 1.5); key.position.set(-2, 7, 3); scene.add(key);
  const wob = reduced ? 0.3 : 1;
  const world = new THREE.Group(); scene.add(world);

  // ---------- tablecloth: one canvas holds the weave and every stain
  const cv = document.createElement('canvas'); cv.width = cv.height = CL;
  const cx = cv.getContext('2d');
  const paintCloth = () => {
    cx.fillStyle = CLOTH; cx.fillRect(0, 0, CL, CL);
    cx.globalAlpha = 0.05; cx.fillStyle = '#000';
    for (let i = 0; i < CL; i += 4) { cx.fillRect(i, 0, 1, CL); cx.fillRect(0, i, CL, 1); }
    cx.globalAlpha = 1;
  };
  paintCloth();
  const clothTex = new THREE.CanvasTexture(cv); clothTex.colorSpace = THREE.SRGBColorSpace; clothTex.anisotropy = 4; S.keep(clothTex);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(CW, CW), new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.92, envMapIntensity: 0.4 }));
  cloth.rotation.x = -Math.PI / 2; world.add(cloth);
  const W2C = CL / CW;
  const toC = (x, z) => [(x + CW / 2) * W2C, (z + CW / 2) * W2C];

  // ---------- noodles: verlet ropes
  const N = NS * NP;
  const Pp = new Float32Array(N * 3), Q = new Float32Array(N * 3), tint = new Float32Array(N * 3), rel = new Float32Array(NS);
  const base = new THREE.Color(NOODLE);
  const strandGeo = [], strandMesh = [];
  const nMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.6,
    sheenColor: new THREE.Color('#fff3c4'), emissive: '#3a2000', emissiveIntensity: 0.35, envMapIntensity: 0.9 });
  for (let s = 0; s < NS; s++) {
    const g = new THREE.BufferGeometry(), nv = NP * RING;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const idx = [];
    for (let i = 0; i < NP - 1; i++) for (let j = 0; j < RING; j++) {
      const a = i * RING + j, b = i * RING + ((j + 1) % RING), c = a + RING, d = b + RING;
      idx.push(a, c, b, b, c, d);
    }
    g.setIndex(idx);
    const m = new THREE.Mesh(g, nMat); m.frustumCulled = false; world.add(m);
    strandGeo.push(g); strandMesh.push(m);
  }
  const resetNoodles = () => {
    for (let k = 0; k < N; k++) { tint[k * 3] = base.r; tint[k * 3 + 1] = base.g; tint[k * 3 + 2] = base.b; }
    rel.fill(0);
  };
  resetNoodles();
  const tv = new THREE.Vector3(), sv = new THREE.Vector3(), uv2 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), pv = new THREE.Vector3();
  const buildStrands = () => {
    for (let s = 0; s < NS; s++) {
      const pos = strandGeo[s].attributes.position.array, nor = strandGeo[s].attributes.normal.array, col = strandGeo[s].attributes.color.array;
      let lastSide = null;
      for (let i = 0; i < NP; i++) {
        const k = s * NP + i, a = s * NP + Math.max(0, i - 1), b = s * NP + Math.min(NP - 1, i + 1);
        tv.set(Pp[b * 3] - Pp[a * 3], Pp[b * 3 + 1] - Pp[a * 3 + 1], Pp[b * 3 + 2] - Pp[a * 3 + 2]);
        if (tv.lengthSq() < 1e-10) tv.set(1, 0, 0);
        tv.normalize();
        sv.crossVectors(tv, up); if (sv.lengthSq() < 1e-6) sv.copy(lastSide || new THREE.Vector3(0, 0, 1)); sv.normalize(); lastSide = sv.clone();
        uv2.crossVectors(sv, tv).normalize();
        const end = Math.min(i, NP - 1 - i), r = RAD * (end === 0 ? 0.55 : end === 1 ? 0.85 : 1);
        for (let j = 0; j < RING; j++) {
          const an = (j / RING) * Math.PI * 2, c = Math.cos(an), sn = Math.sin(an);
          pv.copy(sv).multiplyScalar(c).addScaledVector(uv2, sn);
          const o = (i * RING + j) * 3;
          nor[o] = pv.x; nor[o + 1] = pv.y; nor[o + 2] = pv.z;
          pos[o] = Pp[k * 3] + pv.x * r; pos[o + 1] = Pp[k * 3 + 1] + pv.y * r * 0.8; pos[o + 2] = Pp[k * 3 + 2] + pv.z * r;
          col[o] = tint[k * 3]; col[o + 1] = tint[k * 3 + 1]; col[o + 2] = tint[k * 3 + 2];
        }
      }
      strandGeo[s].attributes.position.needsUpdate = true; strandGeo[s].attributes.normal.needsUpdate = true; strandGeo[s].attributes.color.needsUpdate = true;
    }
  };

  // ---------- bowl (tips toward the middle of the table)
  const B = new THREE.Vector3(-2.15, 0, -2.2), dir = B.clone().multiplyScalar(-1).setY(0).normalize();
  const BR = 0.78, BH = 0.5;
  const pivot = new THREE.Group(); world.add(pivot);
  const lip = B.clone().addScaledVector(dir, BR).setY(BH);
  pivot.position.copy(lip); pivot.rotation.y = Math.atan2(-dir.z, dir.x);
  const bowl = new THREE.Group(); bowl.position.set(-BR, -BH, 0); pivot.add(bowl);
  const bowlPts = [[0, 0], [0.3, 0], [0.34, 0.04], [0.7, 0.4], [BR, BH], [BR - 0.04, BH], [0.66, 0.42], [0, 0.08]].map(([x, y]) => new THREE.Vector2(x, y));
  bowl.add(new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 64), chrome('#ffffff', { side: THREE.DoubleSide })));
  const mound = new THREE.Mesh(new THREE.TorusKnotGeometry(0.32, 0.09, 120, 12, 3, 5), new THREE.MeshPhysicalMaterial({ color: NOODLE, roughness: 0.3, clearcoat: 1, emissive: '#3a2000', emissiveIntensity: 0.35 }));
  mound.rotation.x = Math.PI / 2; mound.scale.set(1, 1, 0.5); mound.position.y = 0.3; bowl.add(mound);
  const BW = { tilt: 0, tiltT: 0, vt: 0, lift: 0, holding: false, spillT: 0 };

  // ---------- shrimp dish + shrimps
  const D = new THREE.Vector3(2.3, 0, -2.4);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.48, 0.08, 48), chrome(P.b, { roughness: 0.18 })); dish.position.copy(D).setY(0.04); world.add(dish);
  const shrimpTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 16; const x = c.getContext('2d');
    x.fillStyle = '#ff8a66'; x.fillRect(0, 0, 256, 16);
    for (let i = 0; i < 9; i++) { x.fillStyle = 'rgba(255,240,230,.75)'; x.fillRect(i * 28 + 4, 0, 8, 16); x.fillStyle = 'rgba(200,40,20,.5)'; x.fillRect(i * 28 + 14, 0, 4, 16); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  S.keep(shrimpTex);
  const shrimpMat = new THREE.MeshPhysicalMaterial({ map: shrimpTex, roughness: 0.3, clearcoat: 1, emissive: '#ff5a30', emissiveIntensity: 0.15 });
  const tailMat = new THREE.MeshPhysicalMaterial({ color: '#ff4a2a', roughness: 0.3, clearcoat: 1 });
  const shrimpGeo = (() => {
    const pts = []; for (let i = 0; i <= 20; i++) { const a = 0.3 + (i / 20) * 4.4; pts.push(new THREE.Vector3(Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15)); }
    const crv = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(crv, 40, 1, 10, false);
    const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { const u = Math.floor(i / 11) / 40; v.fromBufferAttribute(p, i); crv.getPointAt(Math.min(1, u), c); v.sub(c).multiplyScalar(0.075 * (1 - u * 0.65)).add(c); v.y *= 0.8; p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals(); return g;
  })();
  const tailGeo = new THREE.ConeGeometry(0.06, 0.12, 3); tailGeo.scale(1, 1, 0.35);
  const makeShrimp = () => {
    const g = new THREE.Group(); g.add(new THREE.Mesh(shrimpGeo, shrimpMat));
    const a = 4.7; [-0.5, 0.5].forEach((o) => { const t = new THREE.Mesh(tailGeo, tailMat); t.position.set(Math.cos(a) * 0.15, 0.01, Math.sin(a) * 0.15); t.rotation.set(Math.PI / 2, 0, a + o); g.add(t); });
    return g;
  };
  for (let i = 0; i < 4; i++) { const s = makeShrimp(); s.position.set(D.x + rand(-0.2, 0.2), 0.12 + i * 0.03, D.z + rand(-0.2, 0.2)); s.rotation.y = rand(0, 6); s.userData.deco = 1; world.add(s); }
  const shrimps = [];
  const chop = makeChopsticks({ len: 2.0 }); chop.g.visible = false; world.add(chop.g);
  const CH = { k: 0, carry: null, open: 0 };

  // ---------- sauce stream
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0), new THREE.MeshPhysicalMaterial({ color: '#2a1106', roughness: 0.1, clearcoat: 1 }));
  stream.visible = false; world.add(stream);

  // ---------- layout
  let dist = 8;
  const camDir = new THREE.Vector3(0, 0.93, 0.36).normalize();
  S.onResize(() => { dist = S.fitDist(VIEW * 2 + 0.3, VIEW * 2 + 0.3); });

  // ---------- sound
  let squish = null;
  const loopNoise = (f, q, type) => {
    const ac = A.ac, n = ac.createBufferSource(); n.buffer = A.noiseBuf(); n.loop = true;
    const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ac.createGain(); g.gain.value = 0.0001; n.connect(fl).connect(g).connect(A.out); n.start(); return { n, fl, g };
  };
  const squishSet = (v) => {
    if (!A.on) return; if (!squish) squish = loopNoise(500, 2, 'bandpass');
    const t0 = A.ac.currentTime; squish.g.gain.setTargetAtTime(Math.min(0.22, v * 0.12), t0, 0.04); squish.fl.frequency.setTargetAtTime(350 + v * 300, t0, 0.05);
  };
  const slop = () => { A.tone(rand(140, 220), { dur: 0.18, gain: 0.22, to: 60 }); A.noise(0.16, { f: 700, q: 1.2, gain: 0.14, type: 'lowpass', to: 200 }); };
  const scrape = () => A.noise(0.5, { f: 2200, q: 6, gain: 0.05, to: 1400 });
  const trickle = () => A.tone(rand(700, 1300), { dur: 0.05, gain: 0.05, to: rand(1500, 2400) });
  const clack = () => { A.tone(2400, { dur: 0.04, type: 'square', gain: 0.03, lp: 5000 }); A.tone(3100, { dur: 0.03, type: 'square', gain: 0.02, when: 0.03, lp: 5000 }); };
  const plop = () => { A.tone(280, { dur: 0.12, gain: 0.2, to: 110 }); A.noise(0.08, { f: 800, q: 1, gain: 0.1, type: 'lowpass' }); };
  const chime = () => [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => A.tone(f, { dur: 1.2, type: 'triangle', gain: 0.06, when: i * 0.07 }));

  // ---------- DOM
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const H = hint(root, '');
  const setHint = (txt) => { H.hide(); later(() => { H.el.firstChild.textContent = txt; H.show(); }, 260); };
  const E = endCard(root, copy.end1, copy.end2, copy.again);
  const shield = (x) => ['pointerdown', 'keydown', 'keyup'].forEach((ev) => x.addEventListener(ev, (e) => e.stopPropagation()));
  const bar = document.createElement('div'); bar.className = 'nd-tools off'; root.appendChild(bar); shield(bar);
  let tool = 0;
  const toolBtns = TOOLS.map((t, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = copy.tools[i]; b.style.background = t.bg;
    b.style.color = i === 0 || i === 3 || i === 4 ? '#07060d' : '#f6f1ea';
    b.onclick = () => { tool = i; toolBtns.forEach((x, j) => x.setAttribute('aria-pressed', j === i)); A.tone(600 + i * 120, { dur: 0.06, gain: 0.05 }); };
    b.setAttribute('aria-pressed', i === 0); bar.appendChild(b); return b;
  });
  const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'nd-chip off'; chip.textContent = copy.done; root.appendChild(chip); shield(chip);

  // ---------- state
  let step = 'tip', stepT = 0, t = 0, doneFired = false, endK = 0;
  const F = { down: false, x: 0, z: 0, px: 0, pz: 0, on: false, grab: -1, hold: 0, speed: 0, nx: 0, ny: 0, dripT: 0 };
  const used = new Set();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  const toTable = (nx, ny) => { ndc.set(nx, ny); ray.setFromCamera(ndc, camera); if (!ray.ray.intersectPlane(plane, hit)) return null; world.worldToLocal(hit); return hit; };

  const toPlay = () => { step = 'play'; stepT = 0; setHint(copy.play); bar.classList.remove('off'); later(() => step === 'play' && chip.classList.remove('off'), 2500); };
  const finish = () => {
    if (step !== 'play') return;
    step = 'done'; stepT = 0; chip.classList.add('off'); bar.classList.add('off'); H.hide(); F.down = false; F.grab = -1; chime();
    squishSet(0);
    later(() => {
      let shot = '';
      try { shot = snapshot(S, [...strandMesh, ...shrimps.map((s) => s.g)], { dir: [0, 1, 0.3] }); } catch (_) { /* noop */ }
      root.classList.add('nd-done'); E.show();
      if (!doneFired) { doneFired = true; onDone({ art: drawArt(), snapshot: shot, strands: NS, sauces: [...used], shrimps: shrimps.length }); }
    }, 900);
  };
  chip.onclick = finish;

  const unbind = pointer(root, {
    down(p, e) {
      if (!L.running) return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      if (step === 'done') { if (stepT > 1.5) reset(); return; }
      const kb = e && e.type === 'keydown';
      if (step === 'tip') { BW.holding = true; H.hide(); scrape(); return; }
      if (step !== 'play') return;
      const h = toTable(kb ? rand(-0.4, 0.4) : p.nx, kb ? rand(-0.3, 0.3) : p.ny); if (!h) return;
      Object.assign(F, { down: true, x: h.x, z: h.z, px: h.x, pz: h.z, nx: p.nx, ny: p.ny, hold: 0, grab: -1 });
      H.hide();
      const tl = TOOLS[tool];
      if (tl.id === 'hand') {
        // grab the nearest noodle point if you pressed right on one; otherwise you push
        let best = 0.17 * 0.17, bi = -1;
        for (let k = 0; k < N; k++) { const dx = Pp[k * 3] - h.x, dz = Pp[k * 3 + 2] - h.z, d = dx * dx + dz * dz; if (d < best) { best = d; bi = k; } }
        F.grab = bi; if (bi >= 0) slop();
      } else if (tl.id === 'shrimp') {
        if (shrimps.length >= MAX_SHRIMP) { F.down = false; return; }
        const g = makeShrimp(); g.rotation.y = rand(0, 6); world.add(g); CH.carry = { g, y: 0.32, vy: 0, sq: 0 }; chop.g.visible = true; CH.open = 0; clack();
      } else { used.add(tl.id); }
    },
    move(p, isDown) { if (isDown && F.down) { F.nx = p.nx; F.ny = p.ny; } },
    up() {
      BW.holding = false;
      if (!F.down) return;
      F.down = false; F.grab = -1; squishSet(0);
      if (CH.carry) { const c = CH.carry; CH.carry = null; c.vy = 0; c.falling = true; shrimps.push(c); CH.open = 1; clack(); }
    },
  });

  // ---------- art: the table, flat, as a graphic
  const drawArt = () => {
    const out = document.createElement('canvas'); out.width = out.height = ART; const x = out.getContext('2d');
    const [sx, sy] = toC(-VIEW, -VIEW), span = VIEW * 2 * W2C;
    x.drawImage(cv, sx, sy, span, span, 0, 0, ART, ART);
    const k = ART / (VIEW * 2), X = (wx) => (wx + VIEW) * k, Z = (wz) => (wz + VIEW) * k, w = RAD * 2 * k * 1.15;
    x.lineCap = 'round'; x.lineJoin = 'round';
    const path = (s) => { x.beginPath(); for (let i = 0; i < NP; i++) { const o = (s * NP + i) * 3; if (i) x.lineTo(X(Pp[o]), Z(Pp[o + 2])); else x.moveTo(X(Pp[o]), Z(Pp[o + 2])); } };
    for (let s = 0; s < NS; s++) { path(s); x.strokeStyle = 'rgba(5,8,40,.35)'; x.lineWidth = w * 1.5; x.stroke(); }
    const c = new THREE.Color();
    for (let s = 0; s < NS; s++) {
      for (let i = 0; i < NP - 1; i++) {
        const a = (s * NP + i) * 3, b = a + 3;
        c.setRGB((tint[a] + tint[b]) / 2, (tint[a + 1] + tint[b + 1]) / 2, (tint[a + 2] + tint[b + 2]) / 2, THREE.LinearSRGBColorSpace);
        x.strokeStyle = '#' + c.getHexString(); x.lineWidth = w;
        x.beginPath(); x.moveTo(X(Pp[a]), Z(Pp[a + 2])); x.lineTo(X(Pp[b]), Z(Pp[b + 2])); x.stroke();
      }
    }
    x.save(); x.translate(-w * 0.18, -w * 0.18);
    for (let s = 0; s < NS; s++) { path(s); x.strokeStyle = 'rgba(255,255,255,.42)'; x.lineWidth = w * 0.24; x.stroke(); }
    x.restore();
    shrimps.forEach(({ g }) => {
      x.save(); x.translate(X(g.position.x), Z(g.position.z)); x.rotate(-g.rotation.y);
      x.lineWidth = 0.13 * k; x.strokeStyle = '#ff8a66'; x.beginPath(); x.arc(0, 0, 0.15 * k, 0.3, 4.7); x.stroke();
      x.lineWidth = 0.03 * k; x.strokeStyle = 'rgba(255,240,230,.8)';
      for (let a = 0.6; a < 4.5; a += 0.5) { x.beginPath(); x.arc(0, 0, 0.15 * k, a, a + 0.12); x.stroke(); }
      x.fillStyle = '#ff4a2a'; x.beginPath(); const tx = Math.cos(4.7) * 0.15 * k, ty = Math.sin(4.7) * 0.15 * k;
      x.moveTo(tx, ty); x.lineTo(tx + 0.1 * k, ty - 0.08 * k); x.lineTo(tx + 0.1 * k, ty + 0.08 * k); x.fill();
      x.restore();
    });
    // a little grain so it prints like a riso
    const img = x.getImageData(0, 0, ART, ART), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    x.putImageData(img, 0, 0);
    return out.toDataURL('image/png');
  };

  const reset = () => {
    E.hide(); root.classList.remove('nd-done'); step = 'tip'; stepT = 0; chip.classList.add('off'); bar.classList.add('off');
    paintCloth(); clothTex.needsUpdate = true; resetNoodles(); used.clear();
    shrimps.splice(0).forEach((s) => world.remove(s.g));
    Object.assign(BW, { tilt: 0, tiltT: 0, vt: 0, lift: 0, holding: false, spillT: 0 }); mound.scale.set(1, 1, 0.5); mound.visible = true;
    tool = 0; toolBtns.forEach((x, j) => x.setAttribute('aria-pressed', j === 0));
    doneFired = false; setHint(copy.tip);
  };

  // ---------- physics
  const G = 14;
  const pinned = (s, i) => i >= rel[s];
  const step_ = (h) => {
    const lx = lip.x, ly = lip.y + 0.02, lz = lip.z;
    for (let s = 0; s < NS; s++) {
      const floorY = RAD + s * 0.006;
      for (let i = 0; i < NP; i++) {
        const k = (s * NP + i) * 3;
        if (pinned(s, i)) { Pp[k] = Q[k] = lx; Pp[k + 1] = Q[k + 1] = ly; Pp[k + 2] = Q[k + 2] = lz; continue; }
        const onF = Pp[k + 1] <= floorY + 1e-3;
        const fr = onF ? 0.82 : 0.995;
        const vx = (Pp[k] - Q[k]) * fr, vy = (Pp[k + 1] - Q[k + 1]) * 0.995, vz = (Pp[k + 2] - Q[k + 2]) * fr;
        Q[k] = Pp[k]; Q[k + 1] = Pp[k + 1]; Q[k + 2] = Pp[k + 2];
        Pp[k] += vx; Pp[k + 1] += vy - G * h * h; Pp[k + 2] += vz;
      }
    }
    for (let it = 0; it < 10; it++) {
      for (let s = 0; s < NS; s++) {
        for (let i = 0; i < NP - 1; i++) {
          const pa = pinned(s, i), pb = pinned(s, i + 1); if (pa && pb) continue;
          const a = (s * NP + i) * 3, b = a + 3;
          const dx = Pp[b] - Pp[a], dy = Pp[b + 1] - Pp[a + 1], dz = Pp[b + 2] - Pp[a + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6, df = (d - SEG) / d;
          const wa = pa ? 0 : pb ? 1 : 0.5, wb = pb ? 0 : pa ? 1 : 0.5;
          Pp[a] += dx * df * wa; Pp[a + 1] += dy * df * wa; Pp[a + 2] += dz * df * wa;
          Pp[b] -= dx * df * wb; Pp[b + 1] -= dy * df * wb; Pp[b + 2] -= dz * df * wb;
        }
        if (it & 1) for (let i = 0; i < NP - 2; i++) { // a little stiffness: smooth curves, not kinks
          if (pinned(s, i + 2)) break;
          const a = (s * NP + i) * 3, b = a + 6;
          const dx = Pp[b] - Pp[a], dz = Pp[b + 2] - Pp[a + 2], d = Math.hypot(dx, dz) || 1e-6, rest = SEG * 1.9;
          if (d < rest) { const df = ((d - rest) / d) * 0.08; Pp[a] += dx * df; Pp[a + 2] += dz * df; Pp[b] -= dx * df; Pp[b + 2] -= dz * df; }
        }
      }
      // the finger
      if (F.down && step === 'play' && TOOLS[tool].id === 'hand') {
        if (F.grab >= 0) { const k = F.grab * 3; Pp[k] = F.x; Pp[k + 2] = F.z; Pp[k + 1] = Math.max(Pp[k + 1], RAD); }
        else {
          const rf = 0.2;
          for (let k = 0; k < N; k++) {
            const o = k * 3, dx = Pp[o] - F.x, dz = Pp[o + 2] - F.z, d2 = dx * dx + dz * dz;
            if (d2 < rf * rf) { const d = Math.sqrt(d2) || 1e-4, m = rf / d; const nx = F.x + dx * m, nz = F.z + dz * m; Q[o] += nx - Pp[o]; Q[o + 2] += nz - Pp[o + 2]; Pp[o] = nx; Pp[o + 2] = nz; F.on = true; }
          }
        }
      }
      for (let s = 0; s < NS; s++) {
        const floorY = RAD + s * 0.006;
        for (let i = 0; i < NP; i++) {
          if (pinned(s, i)) continue;
          const o = (s * NP + i) * 3;
          if (Pp[o + 1] < floorY) Pp[o + 1] = floorY;
          Pp[o] = clamp(Pp[o], -BOUND, BOUND); Pp[o + 2] = clamp(Pp[o + 2], -BOUND, BOUND);
        }
      }
    }
  };

  const L = loop((dt) => {
    t += dt; stepT += dt;

    // ---- bowl
    if (step === 'tip') {
      if (BW.holding) BW.tiltT = Math.min(1.55, BW.tiltT + dt * 1.3);
      if (BW.tiltT > 1.05 && BW.spillT === 0) { BW.spillT = 0.001; slop(); }
    }
    BW.vt += ((BW.tiltT - BW.tilt) * 60 - BW.vt * 9) * dt; BW.tilt += BW.vt * dt;
    pivot.rotation.z = -BW.tilt;
    if (BW.spillT > 0 && step === 'tip') {
      BW.spillT += dt;
      // noodles slide out over the lip: each strand head-first, one after another
      let all = true;
      for (let s = 0; s < NS; s++) {
        const t0 = s * 0.16;
        if (BW.spillT > t0 && rel[s] < NP) {
          const before = Math.floor(rel[s]);
          rel[s] = Math.min(NP, rel[s] + dt * 26);
          for (let i = before; i < Math.floor(rel[s]); i++) { // give each released point a shove forward
            const o = (s * NP + i) * 3, sp = rand(0.035, 0.06), sd = ((s * 7) % NS / NS - 0.5) * 1.6 + rand(-0.25, 0.25);
            const dx = dir.x * Math.cos(sd) - dir.z * Math.sin(sd), dz = dir.x * Math.sin(sd) + dir.z * Math.cos(sd);
            Q[o] = Pp[o] - dx * sp; Q[o + 2] = Pp[o + 2] - dz * sp; Q[o + 1] = Pp[o + 1] + 0.01;
          }
          if (Math.random() < dt * 5) slop();
          if (rel[s] >= NP) { // the last bit leaves the bowl: the strand flops out across the cloth
            const a = Math.atan2(dir.z, dir.x) + ((s * 5) % NS / (NS - 1) - 0.5) * 2.4, sp = rand(0.09, 0.15);
            for (let i = 0; i < NP; i++) { const o = (s * NP + i) * 3, f = sp * (0.4 + 0.6 * i / NP); Q[o] = Pp[o] - Math.cos(a) * f; Q[o + 2] = Pp[o + 2] - Math.sin(a) * f; }
          }
        }
        if (rel[s] < NP) all = false;
      }
      mound.scale.setScalar(Math.max(0.05, 1 - rel.reduce((a, b) => a + b, 0) / (N))); mound.scale.z *= 0.5;
      if (all && BW.spillT > NS * 0.16 + 2.2) { toPlay(); }
    }
    BW.lift = damp(BW.lift, step === 'tip' ? 0 : 1, 2, dt);
    pivot.position.set(lip.x - dir.x * BW.lift * 1.5, lip.y + BW.lift * 4, lip.z - dir.z * BW.lift * 1.5);
    pivot.visible = BW.lift < 0.98;
    mound.visible = step === 'tip';

    // ---- finger
    if (F.down && step === 'play') {
      const h = toTable(F.nx, F.ny);
      if (h) { F.px = F.x; F.pz = F.z; F.x = h.x; F.z = h.z; }
      const sp = Math.hypot(F.x - F.px, F.z - F.pz) / Math.max(dt, 1e-3);
      F.speed = damp(F.speed, sp, 10, dt); F.hold += dt;
      const tl = TOOLS[tool];
      if (tl.id === 'hand') {
        squishSet((F.on || F.grab >= 0) ? F.speed * 0.6 : 0); F.on = false;
        // smear any sauce under the finger along its path
        const [ax, ay] = toC(F.px, F.pz), [bx, by] = toC(F.x, F.z);
        if (sp > 0.05) {
          const px = cx.getImageData(Math.round(ax), Math.round(ay), 1, 1).data, cc = new THREE.Color(CLOTH);
          if (Math.abs(px[0] / 255 - cc.r) + Math.abs(px[1] / 255 - cc.g) + Math.abs(px[2] / 255 - cc.b) > 0.25) {
            cx.strokeStyle = `rgba(${px[0]},${px[1]},${px[2]},.35)`; cx.lineWidth = 0.22 * W2C; cx.lineCap = 'round';
            cx.beginPath(); cx.moveTo(ax, ay); cx.lineTo(bx, by); cx.stroke(); clothTex.needsUpdate = true;
          }
        }
      } else if (tl.hex) {
        // pour: it pools where you hold and trails where you drag; noodles nearby take the colour
        const [ax, ay] = toC(F.px, F.pz), [bx, by] = toC(F.x, F.z);
        const r = Math.min(0.42, 0.12 + F.hold * 0.12) * W2C;
        const gr = cx.createRadialGradient(bx, by, 0, bx, by, r);
        gr.addColorStop(0, tl.hex + 'cc'); gr.addColorStop(0.7, tl.hex + '88'); gr.addColorStop(1, tl.hex + '00');
        cx.fillStyle = gr; cx.beginPath(); cx.arc(bx, by, r, 0, 7); cx.fill();
        cx.strokeStyle = tl.hex + 'aa'; cx.lineWidth = 0.1 * W2C; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(ax, ay); cx.lineTo(bx, by); cx.stroke();
        if (tl.id === 'chilli' && Math.random() < 0.4) { cx.fillStyle = 'rgba(255,220,180,.6)'; cx.beginPath(); cx.arc(bx + rand(-r, r) * 0.5, by + rand(-r, r) * 0.5, rand(2, 4), 0, 7); cx.fill(); }
        if (tl.id === 'sesame' && Math.random() < 0.7) { cx.fillStyle = '#fff3d6'; for (let i = 0; i < 3; i++) { cx.beginPath(); cx.ellipse(bx + rand(-r, r), by + rand(-r, r), 4, 2.2, rand(0, 3), 0, 7); cx.fill(); } }
        clothTex.needsUpdate = true;
        const sc = new THREE.Color(tl.hex), rr = 0.15 + Math.min(0.25, F.hold * 0.1);
        for (let k = 0; k < N; k++) {
          const o = k * 3, d = Math.hypot(Pp[o] - F.x, Pp[o + 2] - F.z);
          if (d < rr) { const m = dt * 2.5 * (1 - d / rr) * tl.tint; tint[o] = lerp(tint[o], sc.r, m); tint[o + 1] = lerp(tint[o + 1], sc.g, m); tint[o + 2] = lerp(tint[o + 2], sc.b, m); }
        }
        stream.visible = true; stream.position.set(F.x, 0.02, F.z); stream.scale.set(0.025 + Math.sin(t * 30) * 0.004, 3, 0.025); stream.material.color.set(tl.hex);
        F.dripT -= dt; if (F.dripT <= 0) { F.dripT = rand(0.08, 0.16); trickle(); }
      }
    }
    if (!(F.down && step === 'play' && TOOLS[tool].hex)) stream.visible = false;

    // ---- chopsticks + shrimps
    if (CH.carry) {
      const c = CH.carry; c.g.position.set(F.x, c.y, F.z); c.g.rotation.y += dt * 0.2 * wob;
    }
    CH.open = damp(CH.open, CH.carry ? 0 : 1, 10, dt); chop.open(CH.open);
    if (chop.g.visible) {
      chop.g.position.set(F.x + 0.02, CH.carry ? 0.3 : damp(chop.g.position.y, 1.6, 3, dt), F.z);
      chop.g.rotation.set(0.95, 0, -0.35);
      if (!CH.carry && chop.g.position.y > 1.4) chop.g.visible = false;
    }
    shrimps.forEach((c) => {
      if (c.falling) { c.vy -= dt * 14; c.y += c.vy * dt; if (c.y <= 0.05) { c.y = 0.05; c.falling = false; c.sqV = -6; plop(); } }
      c.sqV = (c.sqV || 0) + (-(c.sq || 0) * 240 - (c.sqV || 0) * 12) * dt; c.sq = (c.sq || 0) + c.sqV * dt;
      c.g.position.y = c.y; const q = c.sq * wob; c.g.scale.set(1 - q * 0.3, 1 + q, 1 - q * 0.3);
    });

    // ---- noodles
    const sub = 2; for (let i = 0; i < sub; i++) step_(Math.min(dt, 1 / 30) / sub);
    buildStrands();

    // ---- camera: a little tilted while you play; flat on top at the end, like the print
    endK = damp(endK, step === 'done' ? 1 : 0, 2.4, dt);
    const d = camDir.clone().lerp(new THREE.Vector3(0, 1, 0.0005), endK).normalize();
    camera.position.copy(d).multiplyScalar(dist * (1 + endK * 0.25)).add(new THREE.Vector3(0, 0, -endK * 0.9));
    camera.lookAt(0, 0, -endK * 0.9);
    S.render();
  });

  setHint(copy.tip);
  buildStrands(); S.render();
  root.__nd = { get step() { return step; }, toolBtns, chip, chop, stream, CH, at(x, z) { const v = new THREE.Vector3(x, 0, z); world.localToWorld(v).project(camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; }, Pp };
  return {
    start() { L.start(); },
    stop() { L.stop(); F.down = false; squishSet(0); },
    destroy() { L.stop(); A.stopAll(); if (squish) { try { squish.n.stop(); } catch (_) { /* noop */ } } timers.forEach(clearTimeout); unbind(); S.dispose(); },
  };
}
