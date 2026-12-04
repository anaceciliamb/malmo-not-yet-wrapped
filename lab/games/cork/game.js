// Chapter 1 · 16:00 office · POP THE CORK
// Drag back and forth to shake the bottle. Pressure builds, the cork creeps up and fizz leaks. When it is ready,
// flick up: the cork flies across the office and lands wherever it lands. The camera follows it.
import { THREE, PAL, stage, neonEnv, chrome, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand } from '../_kit/kit.js';

export const copy = {
  shake: 'Drag to shake.',
  flick: 'Flick up.',
  end1: 'Pre-drinks.',
  end2: '16:00. Office.',
  again: 'Again',
};

const P = PAL.office;
const DESK_Y = -1.2;
const STYLE = `.mg.ck-done .mg-end{justify-content:flex-start;padding-top:10cqh}`;

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-cork2-css', STYLE);
  const S = stage(el, { fov: 32 });
  const { scene, camera, root } = S;
  const A = sfx(sound);
  neonEnv(S, [P.a, P.b, P.c, P.d]);
  const rim = (c, i, p) => { const l = new THREE.DirectionalLight(c, i); l.position.set(...p); scene.add(l); };
  rim(P.a, 1.8, [-6, 3, -4]); rim(P.c, 1.8, [7, 2, -3]); rim('#ffffff', 1.3, [2, 6, 8]);
  scene.add(new THREE.HemisphereLight('#fff6e0', '#14100a', 0.5));
  const V = (x, y) => new THREE.Vector2(x, y);

  // ---------- the office: a long desk running away from you, laptops, a mug, a plant
  const office = new THREE.Group(); scene.add(office);
  const desk = new THREE.Mesh(new THREE.BoxGeometry(5, 0.12, 12), new THREE.MeshPhysicalMaterial({ color: '#17130f', roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.3, envMapIntensity: 0.12 }));
  desk.position.set(0, DESK_Y - 0.06, -6.2); office.add(desk);
  const scrTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 160; const x = c.getContext('2d');
    x.fillStyle = '#10131c'; x.fillRect(0, 0, 256, 160);
    for (let r = 0; r < 10; r++) for (let k = 0; k < 6; k++) { x.fillStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.22})`; x.fillRect(8 + k * 41, 22 + r * 13, rand(14, 36), 6); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const bodyMat = chrome('#c9ced8', { roughness: 0.22, iridescence: 0.4 });
  const solids = []; // boxes the cork can bounce on
  [[-1.4, -2.6, 0.25, P.c], [1.3, -3.4, -0.3, P.a], [-1.2, -5.6, 0.1, '#7b8cff'], [1.4, -6.6, -0.2, P.b], [-1.3, -8.6, 0.2, '#ff6fb5'], [1.2, -9.6, 0, P.c]].forEach(([x, z, ry, col]) => {
    const g = new THREE.Group(); g.position.set(x, DESK_Y, z); g.rotation.y = ry; office.add(g);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.7), bodyMat).translateY(0.025));
    const hinge = new THREE.Group(); hinge.position.set(0, 0.05, -0.35); hinge.rotation.x = -1.85; g.add(hinge);
    hinge.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.035, 0.7), bodyMat).translateY(0.018).translateZ(0.35));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), new THREE.MeshBasicMaterial({ map: scrTex, color: col, toneMapped: false }));
    scr.rotation.x = Math.PI / 2; scr.position.set(0, -0.001, 0.35); hinge.add(scr);
    solids.push({ min: new THREE.Vector3(x - 0.5, DESK_Y, z - 0.3), max: new THREE.Vector3(x + 0.5, DESK_Y + 0.06, z + 0.35), o: hinge, kind: 'laptop' });
    solids.push({ min: new THREE.Vector3(x - 0.5, DESK_Y, z - 0.5), max: new THREE.Vector3(x + 0.5, DESK_Y + 0.68, z - 0.3), o: hinge, kind: 'screen' });
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3.2), new THREE.MeshPhysicalMaterial({ color: '#100d0a', roughness: 0.6, envMapIntensity: 0.2 }));
  wall.position.set(0, DESK_Y + 1.5, -12.2); office.add(wall);
  // mug (open top: the cork can drop in)
  const mug = new THREE.Group(); mug.position.set(0.15, DESK_Y, -4.6); office.add(mug);
  const mugPts = [[0, 0], [0.2, 0], [0.22, 0.02], [0.22, 0.42], [0.2, 0.42], [0.19, 0.04], [0, 0.04]].map(([x, y]) => V(x, y));
  mug.add(new THREE.Mesh(new THREE.LatheGeometry(mugPts, 40), chrome('#ffffff', { roughness: 0.12, side: THREE.DoubleSide })));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 10, 24, Math.PI), chrome('#ffffff')); handle.rotation.z = -Math.PI / 2; handle.position.set(0.22, 0.21, 0); mug.add(handle);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.19, 32), new THREE.MeshPhysicalMaterial({ color: '#2a140a', roughness: 0.05, clearcoat: 1 })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.32; mug.add(coffee);
  // plant
  const plant = new THREE.Group(); plant.position.set(-1.6, DESK_Y, -7.4); office.add(plant);
  plant.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.45, 32), chrome(P.d, { roughness: 0.2 })).translateY(0.22));
  const leafMat = new THREE.MeshPhysicalMaterial({ color: '#2fbf6a', roughness: 0.4, clearcoat: 0.6, side: THREE.DoubleSide });
  const leafGeo = new THREE.SphereGeometry(0.3, 12, 8);
  for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(leafGeo, leafMat); l.scale.set(0.35, 1, 0.12); l.position.set(Math.cos(i * 2.4) * 0.12, 0.75 + (i % 3) * 0.12, Math.sin(i * 2.4) * 0.12); l.rotation.set(Math.sin(i) * 0.6, i * 2.4, Math.cos(i) * 0.6); plant.add(l); }
  solids.push({ min: new THREE.Vector3(-1.9, DESK_Y, -7.7), max: new THREE.Vector3(-1.3, DESK_Y + 1.1, -7.1), o: plant, kind: 'plant' });

  // ---------- bottle + cork (v1 lathe)
  const rig = new THREE.Group(); scene.add(rig);
  const bottle = new THREE.Group(); bottle.position.y = -3.38; rig.add(bottle);
  const bPts = [[0, 0], [0.5, 0], [0.56, 0.03], [0.58, 0.12], [0.58, 1.85], [0.56, 2.02], [0.46, 2.3], [0.3, 2.6], [0.21, 2.82], [0.19, 3.22], [0.225, 3.27], [0.225, 3.38], [0.19, 3.42], [0, 3.42]].map(([x, y]) => V(x, y));
  bottle.add(new THREE.Mesh(new THREE.LatheGeometry(bPts, 72), chrome('#eafff0', { roughness: 0.06 })));
  const fPts = [[0.33, 2.52], [0.25, 2.72], [0.205, 2.86], [0.202, 3.24], [0.235, 3.28], [0.235, 3.4], [0.2, 3.44]].map(([x, y]) => V(x, y));
  bottle.add(new THREE.Mesh(new THREE.LatheGeometry(fPts, 64), chrome(P.b, { roughness: 0.28, iridescence: 0.5 })));
  const cork = new THREE.Group(); rig.add(cork);
  const corkMat = new THREE.MeshStandardMaterial({ color: '#d6a466', roughness: 0.75 });
  cork.add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.26, 28), corkMat).translateY(0.13));
  const cTop = new THREE.Mesh(new THREE.SphereGeometry(0.235, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), corkMat); cTop.scale.y = 0.75; cTop.position.y = 0.24; cork.add(cTop);
  const cCap = new THREE.Mesh(new THREE.CircleGeometry(0.15, 28), chrome(P.b, { roughness: 0.2 })); cCap.rotation.x = -Math.PI / 2; cCap.position.y = 0.42; cork.add(cCap);

  // foam droplets
  const NF = reduced ? 30 : 90;
  const foam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), chrome('#fff6dc', { roughness: 0.15, iridescence: 0.6 }), NF);
  foam.instanceMatrix.setUsage(THREE.DynamicDrawUsage); foam.frustumCulled = false; scene.add(foam);
  const FO = Array.from({ length: NF }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0, life: 0 }));
  const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), sv = new THREE.Vector3(), mouthW = new THREE.Vector3(), axisW = new THREE.Vector3();
  const spawn = (n, speed, spread, size) => {
    rig.updateMatrixWorld(); mouthW.set(0, 0.05, 0).applyMatrix4(rig.matrixWorld); axisW.set(0, 1, 0).applyQuaternion(rig.quaternion).normalize();
    let k = 0;
    for (const f of FO) {
      if (k >= n) break; if (f.life > 0) continue; k++;
      f.life = rand(0.6, 1.2); f.s = size * rand(0.5, 1.2);
      f.p.copy(mouthW).add(sv.set(rand(-0.08, 0.08), 0, rand(-0.08, 0.08)));
      f.v.copy(axisW).multiplyScalar(speed * rand(0.6, 1.1)).add(sv.set(rand(-1, 1), rand(-0.3, 0.6), rand(-1, 0.6)).multiplyScalar(spread));
    }
  };

  // ---------- layout: bottle in the foreground, the desk runs away behind it
  let portrait = false;
  const BASE = new THREE.Vector3(), HOME = new THREE.Vector3(), HOME_LOOK = new THREE.Vector3();
  S.onResize(() => {
    portrait = S.aspect < 0.9;
    BASE.set(portrait ? 0 : -1.1, -0.1, portrait ? 1.2 : 0.6);
    HOME.set(0, 1.1, portrait ? 9.5 : 7.4); HOME_LOOK.set(portrait ? 0 : -0.2, -0.5, -2);
    camera.position.copy(HOME); camera.lookAt(HOME_LOOK);
  });

  // ---------- sound
  const slosh = (v) => { A.noise(0.18, { f: 500 + v * 900, q: 1.4, gain: Math.min(0.2, 0.05 + v * 0.1) }); A.noise(0.12, { f: 6000, q: 0.7, gain: 0.02 + v * 0.03, type: 'highpass' }); };
  const creak = (k) => A.noise(0.12, { f: 900 + k * 1800, q: 14, gain: 0.16 });
  const pop = () => { A.noise(0.08, { f: 1400, q: 0.5, gain: 0.5, type: 'lowpass', to: 300 }); A.tone(260, { dur: 0.16, gain: 0.4, to: 70 }); A.noise(1.6, { f: 7000, q: 0.5, gain: 0.12, type: 'highpass', when: 0.04, attack: 0.05 }); };
  const bounce = (k, kind) => {
    if (kind === 'laptop' || kind === 'screen') { A.tone(1400 + rand(-80, 80), { dur: 0.12, type: 'triangle', gain: 0.08 * k }); A.noise(0.04, { f: 3000, q: 2, gain: 0.12 * k }); }
    else if (kind === 'plant') A.noise(0.25, { f: 1800, q: 0.6, gain: 0.14 * k });
    else { A.tone(220 + rand(0, 60), { dur: 0.07, gain: 0.25 * k, to: 120 }); A.noise(0.04, { f: 1200, q: 1, gain: 0.12 * k }); }
  };
  const plop = () => { A.tone(500, { dur: 0.18, gain: 0.25, to: 180 }); A.noise(0.25, { f: 900, q: 0.8, gain: 0.12, type: 'lowpass' }); };

  // ---------- state
  const H = hint(root, copy.shake);
  const E = endCard(root, copy.end1, copy.end2, copy.again);
  let mode = 'shake', modeT = 0, t = 0, pressure = 0, tilt = 0, tiltV = 0, tiltT = 0, lastX = 0, lastVX = 0, rise = 0, shake = 0, doneFired = false, still = 0, follow = 0, landed = null, flicked = false;
  const vel = new THREE.Vector3(), spin = new THREE.Vector3();
  let down = null;
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const setHint = (txt) => { if (H.el.firstChild.textContent === txt && !H.el.classList.contains('off')) return; H.hide(); later(() => { H.el.firstChild.textContent = txt; H.show(); }, 250); };

  const launch = (fx, fy) => {
    mode = 'fly'; modeT = 0; H.hide(); pop(); shake = 1; spawn(NF, 4.5, 1.1, 0.06);
    const wp = new THREE.Vector3(); cork.getWorldPosition(wp); scene.attach(cork); cork.position.copy(wp);
    const sp = 4.6 + clamp(fy, 0, 4) * 0.35;
    vel.set(clamp(fx, -1.5, 1.5) * 1.2 + rand(-0.5, 0.5) - BASE.x * 0.3, sp * 0.95, -sp * rand(0.55, 1.05));
    spin.set(rand(8, 16), rand(-6, 6), rand(-8, 8));
  };

  const unbind = pointer(root, {
    down(p) {
      if (!L.running) return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      if (mode === 'done') { if (modeT > 1.2) reset(); return; }
      down = p; lastX = p.x; lastVX = 0;
    },
    move(p, isDown) {
      if (!isDown || !down || mode !== 'shake') return;
      const vx = ((p.x - lastX) / p.w) / 0.016; lastX = p.x;
      tiltT = clamp(((p.x - down.x) / p.w) * 2.2, -0.6, 0.6);
      // shaking = changes of direction at speed
      if (Math.abs(vx) > 0.05) {
        if (Math.sign(vx) !== Math.sign(lastVX) && Math.abs(lastVX) > 0.5) {
          const k = clamp(Math.abs(lastVX) / 4);
          pressure = Math.min(1, pressure + 0.08 + k * 0.08); slosh(k); shake = Math.min(1, shake + 0.4); H.hide();
          if (pressure > 0.4) spawn(2 + Math.round(pressure * 4), 0.8, 0.3, 0.03);
          if (pressure >= 1) setHint(copy.flick);
        }
        lastVX = vx;
      }
    },
    up(p) {
      if (!down) return;
      const dy = (down.y - p.y) / p.h, dtm = Math.max(0.016, (p.t - down.t) / 1000), dxn = (p.x - down.x) / p.w;
      down = null; tiltT = 0;
      if (mode !== 'shake') return;
      const flick = dy / dtm; // box-heights per second, upward
      if (dy > 0.06 && flick > 0.8) {
        if (pressure >= 1) launch((dxn / dtm) * 0.3, flick); else { creak(pressure); shake = 0.6; spawn(3, 0.8, 0.2, 0.03); setHint(copy.shake); }
      } else if (pressure < 1 && pressure < 0.1) setHint(copy.shake);
    },
  });

  const reset = () => {
    E.hide(); root.classList.remove('ck-done'); mode = 'shake'; modeT = 0; pressure = 0; rise = 0; follow = 0; landed = null; still = 0;
    rig.add(cork); cork.position.set(0, 0, 0); cork.rotation.set(0, 0, 0); FO.forEach((f) => (f.life = 0));
    setHint(copy.shake);
  };

  const collide = (dt) => {
    const r = 0.18, p = cork.position;
    // office partitions: back wall and side screens keep the cork on the desk
    if (p.z < -12 + r && vel.z < 0) { p.z = -12 + r; vel.z = -vel.z * 0.4; bounce(0.7, 'desk'); }
    if (Math.abs(p.x) > 2.4 - r && Math.sign(vel.x) === Math.sign(p.x)) { p.x = Math.sign(p.x) * (2.4 - r); vel.x = -vel.x * 0.5; }
    const mx = p.x - mug.position.x, mz = p.z - mug.position.z;
    if (Math.hypot(mx, mz) < 0.2 && p.y < DESK_Y + 0.5 && p.y > DESK_Y + 0.2 && vel.y < 0) { landed = 'mug'; p.set(mug.position.x, DESK_Y + 0.38, mug.position.z); vel.set(0, 0, 0); plop(); return; }
    for (const s of solids) {
      if (p.x > s.min.x - r && p.x < s.max.x + r && p.z > s.min.z - r && p.z < s.max.z + r && p.y < s.max.y + r && p.y > s.min.y) {
        if (p.y - vel.y * dt >= s.max.y + r - 0.03) { p.y = s.max.y + r; if (vel.y < 0) { bounce(clamp(-vel.y / 6), s.kind); vel.y = Math.abs(vel.y) < 0.5 ? 0 : -vel.y * 0.45; vel.x *= 0.7; vel.z *= 0.7; spin.multiplyScalar(0.6); } }
        else { vel.z = Math.abs(vel.z) * 0.35; vel.x *= -0.5; bounce(0.8, s.kind); if (s.kind === 'screen') s.o.rotation.x += 0.12; if (s.kind === 'plant') s.o.rotation.z += rand(-0.15, 0.15); }
        return;
      }
    }
    if (p.y < DESK_Y + r && Math.abs(p.x) < 2.5 && p.z < -0.2 && p.z > -12.2) {
      p.y = DESK_Y + r;
      if (vel.y < -0.4) bounce(clamp(-vel.y / 6), 'desk');
      vel.y = Math.abs(vel.y) < 0.5 ? 0 : -vel.y * 0.45; vel.x *= 0.8; vel.z *= 0.8; spin.multiplyScalar(0.7);
      if (vel.y === 0) { vel.x *= 1 - dt * 3; vel.z *= 1 - dt * 3; } // rolling friction
    }
  };

  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), look = new THREE.Vector3(), cw = new THREE.Vector3();
  let camInit = false;
  const L = loop((dt) => {
    t += dt; modeT += dt;
    const wob = reduced ? 0.2 : 1;
    if (mode === 'shake') {
      if (!down && pressure < 1) pressure = Math.max(0, pressure - dt * 0.04);
      rise = damp(rise, pressure * 0.14 + (pressure >= 1 ? Math.abs(Math.sin(t * 24)) * 0.025 * wob : 0), 10, dt);
      if (pressure >= 1 && Math.random() < dt * 6) spawn(1, 0.6, 0.2, 0.025);
    }
    tiltV += ((tiltT - tilt) * 120 - tiltV * 10) * dt; tilt += tiltV * dt;
    shake = Math.max(mode === 'shake' ? pressure * 0.2 : 0, shake - dt * 3);
    rig.position.set(BASE.x + (Math.random() - 0.5) * shake * 0.05 * wob, BASE.y + (Math.random() - 0.5) * shake * 0.04 * wob, BASE.z);
    rig.rotation.set(-0.3 + (mode !== 'shake' ? -Math.exp(-modeT * 4) * 0.3 : 0), 0, -tilt + (portrait ? 0 : -0.12));
    if (mode === 'shake') { cork.position.set(0, rise, 0); cork.rotation.set(0, 0, (Math.random() - 0.5) * pressure * 0.08 * wob); }

    if (mode === 'fly') {
      if (!landed) {
        const n = 3; // substeps so fast corks do not tunnel through laptops
        for (let k = 0; k < n; k++) { vel.y -= (dt / n) * 9.8; cork.position.addScaledVector(vel, dt / n); collide(dt / n); if (landed) break; }
        cork.rotation.x += spin.x * dt; cork.rotation.y += spin.y * dt; cork.rotation.z += spin.z * dt;
        if (cork.position.y < DESK_Y - 4) landed = 'floor';
      }
      still = vel.length() < 0.3 || landed ? still + dt : 0;
      if (still > 0.7 || modeT > 7) {
        mode = 'landed'; modeT = 0;
        later(() => { mode = 'done'; modeT = 0; root.classList.add('ck-done'); E.show(); if (!doneFired) { doneFired = true; onDone(); } }, 600);
      }
    }
    follow = damp(follow, mode === 'shake' ? 0 : 1, 2.4, dt);

    let i = 0;
    for (const f of FO) {
      if (f.life > 0) { f.life -= dt; f.v.y -= dt * 5.5; f.v.multiplyScalar(1 - dt * 0.6); f.p.addScaledVector(f.v, dt); const s = f.s * clamp(f.life * 2); m4.compose(f.p, q0, sv.set(s, s, s)); }
      else m4.makeScale(0, 0, 0);
      foam.setMatrixAt(i++, m4);
    }
    foam.instanceMatrix.needsUpdate = true;

    // camera: frames bottle + desk, then chases the cork and settles over where it landed
    camPos.copy(HOME); camLook.copy(HOME_LOOK);
    if (follow > 0.001) {
      cork.getWorldPosition(cw);
      camPos.lerp(sv.set(cw.x * 0.5, Math.max(cw.y, DESK_Y) + 2.0, cw.z + (portrait ? 4.6 : 3.6)), follow);
      camLook.lerp(cw, follow);
    }
    if (!camInit) { camera.position.copy(camPos); look.copy(camLook); camInit = true; }
    camera.position.lerp(camPos, 1 - Math.exp(-dt * 4));
    look.lerp(camLook, 1 - Math.exp(-dt * 6));
    camera.lookAt(look);
    S.render();
  });

  S.render();
  return {
    start() { L.start(); if (mode === 'shake') later(() => H.show(), 300); },
    stop() { L.stop(); down = null; },
    destroy() { L.stop(); A.stopAll(); timers.forEach(clearTimeout); unbind(); S.dispose(); },
  };
}
