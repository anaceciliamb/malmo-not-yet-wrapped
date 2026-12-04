// Chapter 2 · 18:00 Såjja · LAZY SUSAN
// Dumplings ride a spinning lazy susan. Your chopsticks hover over the front. Tap to grab as one passes.
// Two other pairs of chopsticks across the table are also hungry. Plate empties either way; the susan slows; dinner.
import { THREE, PAL, stage, neonEnv, chrome, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand } from '../_kit/kit.js';
import { dumplingGeo, dumplingMat, makeChopsticks, TINTS } from '../_kit/sajja.js';

export const copy = {
  hint: 'Tap to grab.',
  end1: 'Dinner.',
  end2: 'Såjja. 18:00.',
  again: 'Again',
};

const P = PAL.sajja;
const N = 8, R = 1.45, DS = 0.27, TOP = 0.07;
const STYLE = `.mg.su-done .mg-end{justify-content:flex-start;padding-top:12cqh}`;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-susan-css', STYLE);
  const S = stage(el, { fov: 30 });
  const { scene, camera, root } = S;
  const A = sfx(sound);
  neonEnv(S, [P.a, P.b, P.c, P.d], { dome: '#2a1018' });
  scene.add(new THREE.HemisphereLight('#ffb08a', '#2a0508', 0.6));
  const key = new THREE.DirectionalLight('#ffd9b0', 1.4); key.position.set(3, 6, 5); scene.add(key);
  const rimL = new THREE.DirectionalLight(P.a, 1.6); rimL.position.set(-5, 2, -4); scene.add(rimL);

  // ---------- lazy susan
  const world = new THREE.Group(); scene.add(world);
  const disc = new THREE.Group(); world.add(disc);
  const lacquer = new THREE.MeshPhysicalMaterial({ color: '#5a0a0e', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.2, metalness: 0.2 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.0, 0.12, 96), lacquer); disc.add(top);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.035, 12, 120), chrome('#ffd9a0', { roughness: 0.12 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.05; disc.add(rim);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.012, 8, 96), chrome('#ffd9a0', { roughness: 0.2 })); inner.rotation.x = Math.PI / 2; inner.position.y = TOP; disc.add(inner);
  // sauce dish in the middle
  const V2 = (x, y) => new THREE.Vector2(x, y);
  const dish = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.42, 0], [0.5, 0.04], [0.56, 0.14], [0.6, 0.16], [0.55, 0.14], [0.46, 0.05], [0, 0.05]].map(([x, y]) => V2(x, y)), 64), chrome('#ffffff', { side: THREE.DoubleSide }));
  dish.position.y = TOP; disc.add(dish);
  const sauce = new THREE.Mesh(new THREE.CircleGeometry(0.47, 48), new THREE.MeshPhysicalMaterial({ color: '#1a0603', roughness: 0.05, clearcoat: 1, envMapIntensity: 1.4 }));
  sauce.rotation.x = -Math.PI / 2; sauce.position.y = TOP + 0.1; disc.add(sauce);
  // base (static)
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.18, 48), chrome('#ffb13d', { roughness: 0.3 })); base.position.y = -0.15; world.add(base);

  // dumplings
  const dGeo = dumplingGeo();
  const D = Array.from({ length: N }, (_, i) => {
    const m = new THREE.Mesh(dGeo, dumplingMat(TINTS[i % TINTS.length]));
    const phi = (i / N) * Math.PI * 2;
    m.scale.setScalar(DS); m.rotation.y = rand(0, 6);
    return { m, phi, state: 'plate', t: 0, from: new THREE.Vector3(), who: null, s: DS };
  });
  const placeOnDisc = (d) => {
    disc.add(d.m); d.m.position.set(Math.sin(d.phi) * R, TOP, Math.cos(d.phi) * R); d.m.scale.setScalar(DS); d.m.visible = true; d.state = 'plate';
  };
  D.forEach(placeOnDisc);

  // front marker (where your chopsticks land)
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.33, 0.36, 48), new THREE.MeshBasicMaterial({ color: P.b, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }));
  marker.rotation.x = -Math.PI / 2; marker.position.set(0, TOP + 0.005, R); world.add(marker);

  // ---------- chopsticks
  const up = new THREE.Vector3(0, 1, 0);
  const mkPair = (opts, theta, lean) => {
    const c = makeChopsticks(opts); c.g.scale.setScalar(0.95); world.add(c.g);
    const dir = new THREE.Vector3(Math.sin(theta) * lean, 1, Math.cos(theta) * lean).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
    const hover = new THREE.Vector3(Math.sin(theta) * R, 0.95, Math.cos(theta) * R);
    return { c, theta, dir, q, hover, tip: hover.clone(), open: 1, state: 'hover', t: 0, wait: 0, d: null, twist: 0 };
  };
  const me = mkPair({ color: '#c3121a', band: '#ffc93d' }, 0, 0.0);
  // player's pair leans in from the front-right toward the camera
  me.dir.set(0.55, 0.45, 1).normalize(); me.q.setFromUnitVectors(up, me.dir); me.hover.y = 0.62;
  const rivals = [
    mkPair({ color: '#15121a', band: '#ffc93d' }, 2.35, 0.9),
    mkPair({ color: '#efe6d2', band: '#19d29a' }, -2.35, 0.9),
  ];
  const resetRivals = () => { rivals[0].wait = 2.6; rivals[1].wait = 4.2; rivals.forEach((r) => { r.state = 'hover'; r.tip.copy(r.hover); r.d = null; }); };
  resetRivals();

  // ---------- layout
  let dist = 9;
  const camDir = new THREE.Vector3(0, 0.62, 0.78).normalize();
  S.onResize(() => { dist = S.aspect < 0.9 ? S.fitDist(4.6, 3.8) : S.fitDist(5.6, 4.4); });

  // ---------- sound
  const clack = () => { A.noise(0.05, { f: 2600, q: 5, gain: 0.35 }); A.tone(1900, { dur: 0.05, type: 'triangle', gain: 0.06 }); A.noise(0.04, { f: 3400, q: 6, gain: 0.25, when: 0.05 }); };
  const pinch = () => { A.tone(420, { dur: 0.12, type: 'sine', gain: 0.18, to: 640 }); A.noise(0.05, { f: 1800, q: 3, gain: 0.08 }); };
  const munch = () => { [0, 0.11, 0.21].forEach((w, i) => { A.noise(0.07, { f: 900 - i * 150, q: 1.2, gain: 0.22, when: w, type: 'lowpass' }); A.tone(150 - i * 15, { dur: 0.06, gain: 0.12, when: w }); }); };
  const steal = () => { A.noise(0.25, { f: 500, q: 0.8, gain: 0.08, to: 2200 }); A.tone(660, { dur: 0.09, type: 'triangle', gain: 0.05, when: 0.02, to: 880 }); };
  const chime = () => { [523.25, 659.25, 783.99].forEach((f, i) => A.tone(f, { dur: 1.4, type: 'triangle', gain: 0.06, when: i * 0.09 })); };

  // ---------- state
  const H = hint(root, copy.hint);
  const E = endCard(root, copy.end1, copy.end2, copy.again);
  let outT = 0, mode = 'play', modeT = 0, t = 0, spin = 0, omega = 0.9, bob = 0, endY = 0, doneFired = false, eaten = 0;
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const angleOf = (d) => wrap(d.phi + spin);
  const onPlate = () => D.filter((d) => d.state === 'plate');
  const at = (theta, w) => onPlate().find((d) => Math.abs(wrap(angleOf(d) - theta)) < w);
  const tmp = new THREE.Vector3(), mouth = new THREE.Vector3(), lowV = new THREE.Vector3(), hiV = new THREE.Vector3(), rLowV = new THREE.Vector3();

  const grab = (pair, d) => {
    d.state = pair === me ? 'mine' : 'theirs'; d.who = pair; pair.d = d;
    scene.attach(d.m); d.m.getWorldPosition(d.from);
  };

  const unbind = pointer(root, {
    down() {
      if (!L.running) return;
      if (mode === 'done') { if (modeT > 1.2) reset(); return; }
      if (mode !== 'play' || me.state !== 'hover') return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      H.hide(); me.state = 'antic'; me.t = 0;
    },
  });

  const reset = () => {
    E.hide(); root.classList.remove('su-done');
    D.forEach(placeOnDisc); me.state = 'hover'; me.d = null; me.tip.copy(me.hover); resetRivals();
    mode = 'play'; modeT = 0; omega = 0.9; eaten = 0; spin = rand(0, 6);
    later(() => H.show(), 400);
  };

  const L = loop((dt) => {
    t += dt; modeT += dt; outT = mode === 'play' ? 0 : outT + dt;
    const left = onPlate().length;
    if (mode === 'play') omega = damp(omega, 0.9 + (1 - left / N) * 0.9, 2, dt);
    else omega = damp(omega, 0, 1.6, dt);
    spin += omega * dt; disc.rotation.y = spin;

    // marker glows when a dumpling is in reach
    const ready = mode === 'play' && at(0, 0.17);
    marker.material.opacity = damp(marker.material.opacity, ready ? 0.95 : 0.3, 14, dt);
    marker.scale.setScalar(damp(marker.scale.x, ready ? 1.08 : 1, 14, dt));

    // ---- my chopsticks
    const hov = me.hover, low = lowV.set(0, TOP + DS * 0.75, R);
    me.t += dt;
    if (me.state === 'hover') {
      me.tip.set(hov.x + Math.sin(t * 1.3) * 0.03, hov.y + Math.sin(t * 2.1) * 0.04, hov.z); me.open = damp(me.open, 1, 10, dt);
    } else if (me.state === 'antic') { // little lift before the stab
      me.tip.y = damp(me.tip.y, hov.y + 0.22, 30, dt); me.open = damp(me.open, 1.25, 20, dt);
      if (me.t > 0.07) { me.state = 'plunge'; me.t = 0; }
    } else if (me.state === 'plunge') {
      const k = clamp(me.t / 0.11); me.tip.lerpVectors(hiV.set(hov.x, hov.y + 0.22, hov.z), low, k * k);
      if (k >= 1) {
        const d = at(0, 0.17);
        if (d) { grab(me, d); me.state = 'carry'; me.t = 0; pinch(); bob = 0.4; }
        else { me.state = 'miss'; me.t = 0; clack(); bob = -0.25; }
      }
    } else if (me.state === 'miss') {
      me.open = me.t < 0.08 ? 0 : damp(me.open, 1, 8, dt);
      me.tip.y = low.y - 0.05 + Math.sin(clamp(me.t / 0.35) * Math.PI) * 0.35;
      if (me.t > 0.35) { me.state = 'hover'; }
    } else if (me.state === 'carry') { // up to the camera, munch
      me.open = damp(me.open, 0, 30, dt);
      camera.getWorldDirection(mouth); mouth.multiplyScalar(1.6).add(camera.position); mouth.y -= 0.45;
      const k = clamp(me.t / 0.5), e = 1 - Math.pow(1 - k, 3);
      me.tip.lerpVectors(low, mouth, e);
      if (k >= 1) { me.state = 'back'; me.t = 0; munch(); bob = 1; me.d.state = 'gone'; me.d.m.visible = false; me.d = null; eaten++; }
    } else if (me.state === 'back') {
      me.tip.lerp(hov, 1 - Math.exp(-dt * 10)); me.open = damp(me.open, 1, 6, dt);
      if (me.t > 0.35) me.state = 'hover';
    }
    if (me.d) { me.d.m.position.copy(me.tip).add(tmp.set(0, -DS * 0.75, 0)); me.d.m.scale.setScalar(DS * (1 + clamp(me.t / 0.5) * 0.5)); me.d.m.rotation.y += dt * 2; }

    // ---- rivals
    rivals.forEach((r) => {
      r.t += dt;
      const rLow = rLowV.set(r.hover.x, TOP + DS * 0.75, r.hover.z);
      if (r.state === 'hover') {
        r.tip.set(r.hover.x, r.hover.y + Math.sin(t * 1.7 + r.theta) * 0.05, r.hover.z); r.open = damp(r.open, 0.6, 6, dt);
        if (mode === 'play') {
          r.wait -= dt * (left <= 2 ? 2 : 1);
          if (r.wait <= 0) { r.open = damp(r.open, 1.1, 10, dt); const d = at(r.theta, 0.12); if (d) { r.state = 'plunge'; r.t = 0; r.target = d; d.state = 'claimed'; } }
        }
      } else if (r.state === 'plunge') {
        const k = clamp(r.t / 0.12); r.tip.lerpVectors(r.hover, rLow, k * k);
        if (k >= 1) { grab(r, r.target); r.state = 'lift'; r.t = 0; steal(); }
      } else if (r.state === 'lift') {
        r.open = damp(r.open, 0, 30, dt);
        const k = clamp(r.t / 0.8), e = k * k;
        r.tip.copy(rLow).addScaledVector(r.dir, e * 6).y += e * 1.5;
        if (k >= 1) { r.d.state = 'gone'; r.d.m.visible = false; r.d = null; r.state = 'return'; r.t = 0; }
      } else if (r.state === 'return') {
        r.tip.lerp(r.hover, 1 - Math.exp(-dt * 4));
        if (r.t > 0.9) { r.state = 'hover'; r.wait = rand(2.6, 4.4); }
      }
      if (mode !== 'play' && r.state === 'hover') r.tip.copy(r.hover).addScaledVector(r.dir, outT * outT * 5);
      if (r.d) { r.d.m.position.copy(r.tip).add(tmp.set(0, -DS * 0.75, 0)); }
      r.c.g.position.copy(r.tip); r.c.g.quaternion.copy(r.q); r.c.open(r.open);
    });

    // ---- pose my pair: tilt more as it goes to your mouth
    if (mode === 'done' && me.state === 'hover') me.tip.copy(hov).addScaledVector(me.dir, Math.min(4, modeT * modeT * 5));
    me.c.g.position.copy(me.tip);
    me.c.g.quaternion.copy(me.q);
    if (me.state === 'carry') me.c.g.rotateX(-clamp(me.t / 0.5) * 0.5);
    me.c.open(me.open);

    // ---- end of dinner
    if (mode === 'play' && left === 0 && !me.d && rivals.every((r) => !r.d)) {
      mode = 'end'; modeT = 0; H.hide(); chime();
      if (eaten === 0) [300, 700].forEach((ms) => later(() => { if (me.state === 'hover') { me.state = 'miss'; me.t = 0; clack(); } }, ms));
    }
    if (mode === 'end' && modeT > 1.0) {
      mode = 'done'; modeT = 0; root.classList.add('su-done'); E.show();
      if (!doneFired) { doneFired = true; onDone(); }
    }
    endY = damp(endY, mode === 'done' ? 1 : 0, 2.5, dt);

    // camera: bob on bites, settle low at the end
    bob = damp(bob, 0, 6, dt);
    const wob = reduced ? 0.2 : 1;
    world.position.y = -endY * 1.4;
    camera.position.copy(camDir).multiplyScalar(dist);
    camera.position.y += bob * 0.12 * wob;
    camera.lookAt(0, 0.1 - bob * 0.06 * wob - endY * 0.2, 0.15);
    S.render();
  });

  S.render();
  return {
    start() { L.start(); if (mode === 'play') later(() => H.show(), 300); },
    stop() { L.stop(); },
    destroy() { L.stop(); A.stopAll(); timers.forEach(clearTimeout); unbind(); S.dispose(); },
  };
}
