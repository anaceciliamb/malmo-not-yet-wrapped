// Chapter 2 · 18:00 Såjja · SPIN THE TABLE
// A lazy susan with five dishes. The dumplings are at the far side. Grab the table and flick it; it is heavy,
// it spins, it slows, it clicks. Stop the steamer in front of you (the gold mark). Miss: flick again.
import { THREE, PAL, stage, neonEnv, chrome, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand } from '../_kit/kit.js';
import { dumplingGeo, dumplingMat, makeSusan, bambooTex, TINTS } from '../_kit/sajja.js';

export const copy = {
  hint: 'Flick the table. Stop the dumplings in front of you.',
  miss: 'Again.',
  end1: 'Dinner.',
  end2: 'Såjja. 18:00.',
  again: 'Again',
};

const P = PAL.sajja;
const R = 1.42, TOP = 0.07, WIN = 0.3;
const STYLE = `.mg.sp-done .mg-end{justify-content:flex-start;padding-top:10cqh}`;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-spin-css', STYLE);
  const S = stage(el, { fov: 30 });
  const { scene, camera, root } = S;
  const A = sfx(sound);
  neonEnv(S, [P.a, P.b, P.c, P.d], { dome: '#2a1018' });
  scene.add(new THREE.HemisphereLight('#ffb08a', '#2a0508', 0.6));
  const key = new THREE.DirectionalLight('#ffd9b0', 1.4); key.position.set(3, 6, 5); scene.add(key);

  const world = new THREE.Group(); scene.add(world);
  const { group: susan, disc } = makeSusan({ chrome }); world.add(susan);
  const V2 = (x, y) => new THREE.Vector2(x, y);
  const place = (obj, i) => { const a = (i / 5) * Math.PI * 2 + Math.PI; obj.position.set(Math.sin(a) * R, TOP, Math.cos(a) * R); obj.userData.a = a; disc.add(obj); return obj; };

  // 0: the steamer with dumplings (the one you want). Starts at the far side.
  const steamer = new THREE.Group();
  const bt = bambooTex(2); S.keep(bt);
  steamer.add(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.26, 48, 1, true), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.75, side: THREE.DoubleSide, emissive: '#2a1004', emissiveIntensity: 0.3 })).translateY(0.13));
  steamer.add(new THREE.Mesh(new THREE.CircleGeometry(0.49, 40), new THREE.MeshStandardMaterial({ color: '#e9d9b8', roughness: 0.9 })).rotateX(-Math.PI / 2).translateZ(0.04));
  const dGeo = dumplingGeo();
  const dumps = [[-0.2, -0.12], [0.2, -0.12], [0, 0.2]].map(([x, z], i) => { const d = new THREE.Mesh(dGeo, dumplingMat(TINTS[i])); d.scale.setScalar(0.17); d.position.set(x, 0.05, z); d.rotation.y = rand(0, 6); steamer.add(d); return { m: d, hop: 0, v: 0, delay: 0 }; });
  place(steamer, 0);
  // 1: noodles
  const bowlPts = [[0, 0], [0.18, 0], [0.22, 0.03], [0.4, 0.2], [0.44, 0.24], [0.42, 0.25], [0.37, 0.2], [0, 0.04]].map(([x, y]) => V2(x, y));
  const bowl = new THREE.Group(); bowl.add(new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 48), chrome('#ffffff', { side: THREE.DoubleSide })));
  const broth = new THREE.Mesh(new THREE.CircleGeometry(0.38, 40), new THREE.MeshPhysicalMaterial({ color: '#a8561e', roughness: 0.1, clearcoat: 1 })); broth.rotation.x = -Math.PI / 2; broth.position.y = 0.18; bowl.add(broth);
  const noodleMat = new THREE.MeshPhysicalMaterial({ color: '#ffd98a', roughness: 0.35, clearcoat: 0.5 });
  for (let i = 0; i < 5; i++) { const n = new THREE.Mesh(new THREE.TorusGeometry(0.12 + i * 0.035, 0.014, 6, 40, 4.5), noodleMat); n.rotation.set(-Math.PI / 2, 0, i * 1.3); n.position.y = 0.19; bowl.add(n); }
  place(bowl, 1);
  // 2: greens
  const plate = new THREE.Group(); plate.add(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.04, 48), chrome('#ffffff')).translateY(0.02));
  const greenMat = new THREE.MeshPhysicalMaterial({ color: P.c, roughness: 0.3, clearcoat: 0.8 });
  for (let i = 0; i < 7; i++) { const g = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.3, 4, 8), greenMat); g.rotation.set(Math.PI / 2, 0, i * 0.5 + rand(-0.2, 0.2)); g.position.set(rand(-0.15, 0.15), 0.07 + i * 0.012, rand(-0.15, 0.15)); plate.add(g); }
  place(plate, 2);
  // 3: soy dish
  const soy = new THREE.Group(); soy.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.08, 32), chrome(P.b)).translateY(0.04));
  const sauce = new THREE.Mesh(new THREE.CircleGeometry(0.18, 32), new THREE.MeshPhysicalMaterial({ color: '#1a0603', roughness: 0.05, clearcoat: 1 })); sauce.rotation.x = -Math.PI / 2; sauce.position.y = 0.081; soy.add(sauce);
  place(soy, 3);
  // 4: teapot-ish (sphere + spout)
  const pot = new THREE.Group(); const pb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 32, 20), chrome(P.d)); pb.scale.y = 0.8; pb.position.y = 0.22; pot.add(pb);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.26, 12), chrome(P.d)); spout.rotation.z = -1; spout.position.set(0.3, 0.3, 0); pot.add(spout);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), chrome(P.b)); knob.position.y = 0.46; pot.add(knob);
  place(pot, 4);

  // front mark
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.6, 48), new THREE.MeshBasicMaterial({ color: P.b, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false }));
  mark.rotation.x = -Math.PI / 2; mark.position.set(0, TOP + 0.005, R); world.add(mark);

  // steam over the dumplings
  const NP = reduced ? 20 : 50;
  const pPos = new Float32Array(NP * 3), pLife = new Float32Array(NP);
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('life', new THREE.BufferAttribute(pLife, 1));
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uH: { value: 800 }, uK: { value: 0.5 } },
    vertexShader: `attribute float life; varying float vL; uniform float uH; void main(){ vL=life; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=(.25+life*.5)*uH/(-mv.z); }`,
    fragmentShader: `varying float vL; uniform float uK; void main(){ float a=smoothstep(.5,0.,length(gl_PointCoord-.5)); gl_FragColor=vec4(1.,.97,.95,a*a*uK*sin(vL*3.1416)); }`,
  });
  const steam = new THREE.Points(pGeo, pMat); steam.frustumCulled = false; scene.add(steam);
  const sw = new THREE.Vector3();
  for (let i = 0; i < NP; i++) pLife[i] = Math.random();

  // ---------- layout
  let dist = 9;
  const camDir = new THREE.Vector3(0, 0.62, 0.78).normalize();
  S.onResize(() => { dist = S.aspect < 0.9 ? S.fitDist(4.6, 3.8) : S.fitDist(5.6, 4.4); pMat.uniforms.uH.value = S.h * 0.5; });

  // ---------- sound
  const click = (k) => { A.noise(0.02, { f: 2400 + k * 800, q: 5, gain: 0.08 + k * 0.08 }); };
  const thunk = () => { A.tone(120, { dur: 0.15, gain: 0.25, to: 60 }); A.noise(0.05, { f: 800, gain: 0.1, type: 'lowpass' }); };
  const plop = (i) => { const f = [523.25, 659.25, 783.99][i % 3]; A.tone(f, { dur: 0.2, gain: 0.14, to: f * 1.5 }); };
  const chime = () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => A.tone(f, { dur: 1.2, type: 'triangle', gain: 0.06, when: i * 0.08 }));
  const meh = () => { A.tone(330, { dur: 0.18, type: 'triangle', gain: 0.06, to: 280 }); A.tone(262, { dur: 0.3, type: 'triangle', gain: 0.06, when: 0.18, to: 220 }); };

  // ---------- state
  const H = hint(root, copy.hint);
  const E = endCard(root, copy.end1, copy.end2, copy.again);
  let grabSpin = 0, dragRad = 0, mode = 'play', modeT = 0, t = 0, spin = 0, omega = 0, grabbed = false, lastX = 0, lastT = 0, moved = false, lastClick = 0, endY = 0, doneFired = false, spun = false;
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const pxPerRad = () => { const a = new THREE.Vector3(0, TOP, R).project(camera), b = new THREE.Vector3(R * Math.sin(0.1), TOP, R * Math.cos(0.1)).project(camera); return Math.max(20, Math.abs(b.x - a.x) * 0.5 * S.w / 0.1); };
  const steamerAngle = () => wrapA(steamer.userData.a + spin);

  const unbind = pointer(root, {
    down(p) {
      if (!L.running) return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      if (mode === 'done') { if (modeT > 1.2) reset(); return; }
      if (mode !== 'play') return;
      grabbed = true; lastX = p.x; lastT = p.t; moved = false; H.hide(); grabSpin = spin; dragRad = 0; omega = 0;
      if (Math.abs(omega) > 0.5) thunk(); // grabbing a spinning table
    },
    move(p, isDown) {
      if (!grabbed || !isDown) return;
      const d = (p.x - lastX) / pxPerRad(), dtm = Math.max(0.008, (p.t - lastT) / 1000);
      // the table is heavy: it only gives a little under your hand, the rest goes into the flick
      dragRad += d; spin = grabSpin + 0.35 * Math.tanh(dragRad / 0.5); omega = lerp(omega, d / dtm, 0.5); lastX = p.x; lastT = p.t; moved = true;
    },
    up(p) {
      if (!grabbed) return; grabbed = false;
      if (p.t - lastT > 90) omega *= 0.2; // held still before letting go: no flick
      omega = clamp(omega * 1.1, -14, 14); if (Math.abs(omega) > 0.3) spun = true;
    },
  });

  const reset = () => {
    E.hide(); root.classList.remove('sp-done'); mode = 'play'; modeT = 0; spin = rand(-0.5, 0.5); omega = 0; spun = false;
    dumps.forEach((d) => { d.hop = 0; d.v = 0; d.delay = 0; });
    later(() => { H.el.firstChild.textContent = copy.hint; H.show(); }, 400);
  };
  spin = rand(-0.5, 0.5);

  const L = loop((dt) => {
    t += dt; modeT += dt;
    if (!grabbed) {
      // heavy table: friction grows as it slows, so it settles rather than drifting forever
      omega *= Math.exp(-dt * (0.55 + 0.9 / (1 + Math.abs(omega))));
      if (Math.abs(omega) < 0.06) omega = 0;
      spin += omega * dt;
    }
    // bearing clicks every 1/12 of a turn
    const cl = Math.floor(spin * 12 / (Math.PI * 2));
    if (cl !== lastClick) { lastClick = cl; if (spun) click(clamp(Math.abs(omega) / 8)); }
    disc.rotation.y = spin;

    const off = Math.abs(steamerAngle());
    const near = off < WIN;
    mark.material.opacity = damp(mark.material.opacity, near ? 0.95 : 0.35, 10, dt);
    if (mode === 'play' && spun && !grabbed && omega === 0) {
      if (near) {
        mode = 'win'; modeT = 0; chime();
        dumps.forEach((d, i) => (d.delay = 0.15 + i * 0.12));
        later(() => { mode = 'done'; modeT = 0; root.classList.add('sp-done'); E.show(); if (!doneFired) { doneFired = true; onDone(); } }, 1500);
      } else {
        spun = false; meh();
        later(() => { H.el.firstChild.textContent = copy.miss; H.show(); }, 200);
      }
    }
    if (mode === 'win') spin = lerp(spin, spin - steamerAngle(), 1 - Math.exp(-dt * 4)); // nudge it home

    dumps.forEach((d, i) => {
      if (d.delay > 0) { d.delay -= dt; if (d.delay <= 0) { d.v = reduced ? 1.5 : 3; plop(i); } }
      d.v -= dt * 14; d.hop = Math.max(0, d.hop + d.v * dt); if (d.hop === 0) d.v = Math.max(0, d.v);
      const sq = d.hop > 0 ? 1 + Math.min(0.25, Math.abs(d.v) * 0.05) : 1;
      d.m.position.y = 0.05 + d.hop * 0.15; d.m.scale.set(0.17 / Math.sqrt(sq), 0.17 * sq, 0.17 / Math.sqrt(sq));
    });

    // steam rising from the steamer wherever it is
    steamer.getWorldPosition(sw); sw.sub(world.position); steam.position.copy(world.position);
    for (let i = 0; i < NP; i++) {
      pLife[i] += dt * 0.5;
      if (pLife[i] >= 1) { pLife[i] = 0; pPos[i * 3] = sw.x + rand(-0.3, 0.3); pPos[i * 3 + 1] = sw.y + 0.25; pPos[i * 3 + 2] = sw.z + rand(-0.3, 0.3); }
      pPos[i * 3 + 1] += dt * 0.5; pPos[i * 3] += Math.sin(t + i) * dt * 0.05;
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.life.needsUpdate = true;
    pMat.uniforms.uK.value = mode === 'win' || mode === 'done' ? 0.8 : 0.4;

    endY = damp(endY, mode === 'done' ? 1 : 0, 2.2, dt);
    world.position.y = -endY * 1.2;
    camera.position.copy(camDir).multiplyScalar(dist);
    camera.lookAt(0, 0.1 - endY * 0.2, 0.2);
    S.render();
  });

  S.render();
  return {
    start() { L.start(); if (mode === 'play') later(() => H.show(), 300); },
    stop() { L.stop(); grabbed = false; },
    destroy() { L.stop(); A.stopAll(); timers.forEach(clearTimeout); unbind(); S.dispose(); },
  };
}
