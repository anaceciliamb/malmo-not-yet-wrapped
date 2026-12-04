// Chapter 2 · 18:00 Såjja · STEAM
// The glass is fogged. Wipe it. Under it: a bamboo steamer full of chrome dumplings, which keeps puffing steam and
// fogging the glass back up. Clear enough of it and the fog lets go, the dumplings hop, dinner.
import { THREE, PAL, stage, neonEnv, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand } from '../_kit/kit.js';
import { dumplingGeo, dumplingMat, TINTS } from '../_kit/sajja.js';

export const copy = {
  hint: 'Wipe.',
  end1: 'Dinner.',
  end2: 'Såjja. 18:00.',
  again: 'Again',
};

const P = PAL.sajja;
const GOAL = 0.6;
const STYLE = `
.st-fog{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;transition:opacity .9s cubic-bezier(.16,1,.3,1)}
.mg.st-clear .st-fog{opacity:0}
.mg.st .mg-hint{color:#3a0f14}
.mg.st.st-clear .mg-hint{color:inherit}
.mg.st-done .mg-end{justify-content:flex-start;padding-top:12cqh}
`;

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-steam-css', STYLE);
  const S = stage(el, { fov: 30 });
  const { scene, camera, root } = S;
  root.classList.add('st');
  const A = sfx(sound);
  neonEnv(S, [P.a, P.b, P.c, P.d], { dome: '#2a1018' });
  scene.add(new THREE.HemisphereLight('#ffb08a', '#2a0508', 0.7));
  const key = new THREE.DirectionalLight('#ffd9b0', 1.5); key.position.set(2, 6, 3); scene.add(key);

  // ---------- steamer (from v1), seen from above
  const world = new THREE.Group(); scene.add(world);
  const bamboo = (() => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#c99a5b'; x.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 512; i += 10) { x.fillStyle = `rgba(${90 + Math.random() * 30},${55 + Math.random() * 20},20,${0.35 + Math.random() * 0.3})`; x.fillRect(i, 0, 2, 128); }
    for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(255,230,180,.12)'; x.fillRect(Math.random() * 512, 0, 1, 128); }
    x.fillStyle = 'rgba(60,30,10,.55)'; x.fillRect(0, 8, 512, 6); x.fillRect(0, 114, 512, 6);
    const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.x = 3; t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const bambooMat = new THREE.MeshStandardMaterial({ map: bamboo, roughness: 0.75, side: THREE.DoubleSide, emissive: '#2a1004', emissiveIntensity: 0.3 });
  const steamer = new THREE.Group(); world.add(steamer);
  steamer.add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.6, 96, 1, true), bambooMat));
  const rimGeo = new THREE.TorusGeometry(1.6, 0.06, 10, 96), rimMat = new THREE.MeshStandardMaterial({ color: '#a9773e', roughness: 0.6 });
  [0.3, -0.3].forEach((y) => { const r = new THREE.Mesh(rimGeo, rimMat); r.rotation.x = Math.PI / 2; r.position.y = y; steamer.add(r); });
  // parchment liner with holes
  const liner = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
    x.fillStyle = '#e9d9b8'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(150,110,60,${Math.random() * 0.08})`; x.fillRect(Math.random() * 512, Math.random() * 512, rand(4, 40), 1); }
    x.fillStyle = '#5a3418';
    for (let r = 40; r < 250; r += 34) for (let a = 0; a < Math.PI * 2; a += 34 / r) { x.beginPath(); x.arc(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, 4.5, 0, Math.PI * 2); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.56, 72), new THREE.MeshStandardMaterial({ map: liner, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -0.18; steamer.add(floor);
  // dumplings
  const dGeo = dumplingGeo();
  const SPOTS = [[0, 0], ...Array.from({ length: 6 }, (_, i) => [Math.cos(i * 1.047 + 0.3) * 0.95, Math.sin(i * 1.047 + 0.3) * 0.95])];
  const dumps = SPOTS.map(([x, z], i) => {
    const m = new THREE.Mesh(dGeo, dumplingMat(TINTS[i % TINTS.length]));
    m.position.set(x, -0.18, z); m.rotation.y = rand(0, 6); m.scale.setScalar(0.3); steamer.add(m);
    return { m, hop: 0, hv: 0, sq: 0, delay: 0, base: -0.18 };
  });

  // ---------- steam particles (soft sprites)
  const NP = reduced ? 50 : 140;
  const pPos = new Float32Array(NP * 3), pLife = new Float32Array(NP), pSize = new Float32Array(NP);
  const pVel = Array.from({ length: NP }, () => new THREE.Vector3());
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('life', new THREE.BufferAttribute(pLife, 1)); pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uH: { value: 800 }, uOp: { value: 0.18 } },
    vertexShader: `attribute float life; attribute float size; varying float vL; uniform float uH;
      void main(){ vL=life; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
      gl_PointSize = size*(1.6-life*.6)*uH/(-mv.z); }`,
    fragmentShader: `varying float vL; uniform float uOp;
      void main(){ vec2 d=gl_PointCoord-.5; float a=smoothstep(.5,.0,length(d)); a*=a; gl_FragColor=vec4(vec3(1.,.96,.94), a*uOp*sin(vL*3.1416)); }`,
  });
  const steamPts = new THREE.Points(pGeo, pMat); steamPts.frustumCulled = false; world.add(steamPts);
  const spawnP = (i, burst = 0) => {
    const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * 1.3;
    pPos[i * 3] = Math.cos(a) * r; pPos[i * 3 + 1] = rand(-0.1, 0.2); pPos[i * 3 + 2] = Math.sin(a) * r;
    pVel[i].set(rand(-0.1, 0.1) + Math.cos(a) * burst, rand(0.4, 0.9) * (1 + burst * 2), rand(-0.1, 0.1) + Math.sin(a) * burst);
    pLife[i] = 1e-3; pSize[i] = rand(0.5, 1.1) * (1 + burst);
  };
  for (let i = 0; i < NP; i++) { spawnP(i); pLife[i] = Math.random(); }

  // ---------- fog (2D canvas over the GL canvas): display = fogTex minus wipe mask; mask slowly fades = re-fog
  const fog = document.createElement('canvas'); fog.className = 'st-fog'; root.insertBefore(fog, root.querySelector('canvas').nextSibling);
  const fx = fog.getContext('2d');
  const tex = document.createElement('canvas'), tx = tex.getContext('2d');
  const mask = document.createElement('canvas'), mx = mask.getContext('2d', { willReadFrequently: true });
  let FS = 0.5, fw = 1, fh = 1;
  const paintTex = () => {
    tx.clearRect(0, 0, fw, fh);
    tx.fillStyle = 'rgba(248,226,228,0.92)'; tx.fillRect(0, 0, fw, fh);
    const blob = (x, y, r, c) => { const g = tx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); tx.fillStyle = g; tx.fillRect(x - r, y - r, r * 2, r * 2); };
    const m = Math.min(fw, fh);
    for (let i = 0; i < 26; i++) blob(rand(0, fw), rand(0, fh), rand(0.15, 0.45) * m, 'rgba(255,255,255,0.28)');
    for (let i = 0; i < 10; i++) blob(rand(0, fw), rand(0, fh), rand(0.2, 0.5) * m, 'rgba(255,138,179,0.16)');
    for (let i = 0; i < 6; i++) blob(rand(0, fw), rand(0, fh), rand(0.2, 0.5) * m, 'rgba(255,177,61,0.12)');
    // condensation beads
    const n = Math.round((fw * fh) / 80);
    for (let i = 0; i < n; i++) {
      const x = rand(0, fw), y = rand(0, fh), r = (Math.pow(Math.random(), 5) * 1.6 + 0.3) * FS * 2;
      tx.fillStyle = 'rgba(120,70,80,0.12)'; tx.beginPath(); tx.arc(x + r * 0.25, y + r * 0.35, r, 0, 7); tx.fill();
      tx.fillStyle = 'rgba(255,255,255,0.22)'; tx.beginPath(); tx.arc(x, y, r * 0.8, 0, 7); tx.fill();
    }
  };
  const composeFog = () => {
    fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, fw, fh); fx.drawImage(tex, 0, 0);
    fx.globalCompositeOperation = 'destination-out'; fx.drawImage(mask, 0, 0);
  };
  S.onResize(() => {
    FS = S.w * S.h > 600000 ? 0.4 : 0.5;
    const nw = Math.max(2, Math.round(S.w * FS)), nh = Math.max(2, Math.round(S.h * FS));
    if (nw === fw && nh === fh) return;
    // keep existing wipes across resizes
    const old = document.createElement('canvas'); old.width = fw; old.height = fh; old.getContext('2d').drawImage(mask, 0, 0);
    fw = fog.width = tex.width = mask.width = nw; fh = fog.height = tex.height = mask.height = nh;
    mx.drawImage(old, 0, 0, nw, nh); paintTex(); composeFog();
  });

  // ---------- layout
  let dist = 6;
  const camDir = new THREE.Vector3(0, 0.93, 0.36).normalize();
  S.onResize(() => { dist = S.aspect < 0.9 ? S.fitDist(3.6, 3.6) : S.fitDist(4.6, 3.6); pMat.uniforms.uH.value = S.h * 0.5; });

  // ---------- sound
  let squeal = null;
  const squealStart = () => {
    if (!A.on || squeal) return; const ac = A.ac, t = ac.currentTime;
    const n = ac.createBufferSource(); n.buffer = A.noiseBuf(); n.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.value = 1200;
    const g = ac.createGain(); g.gain.value = 0.0001;
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = 1400; const og = ac.createGain(); og.gain.value = 0.0001;
    n.connect(bp).connect(g).connect(A.out); o.connect(og).connect(A.out); n.start(t); o.start(t);
    squeal = { n, bp, g, o, og };
  };
  const squealSet = (v) => {
    if (!squeal) return; const t = A.ac.currentTime;
    squeal.g.gain.setTargetAtTime(Math.min(0.12, v * 0.05), t, 0.03); squeal.bp.frequency.setTargetAtTime(900 + v * 700, t, 0.04);
    // rubber-on-glass chirp only at speed
    squeal.og.gain.setTargetAtTime(v > 1.6 ? 0.025 : 0.0001, t, 0.02); squeal.o.frequency.setTargetAtTime(1300 + v * 260 + Math.random() * 120, t, 0.02);
  };
  const squealStop = () => { if (!squeal) return; const s = squeal; squeal = null; const t = A.ac.currentTime; s.g.gain.setTargetAtTime(0.0001, t, 0.03); s.og.gain.setTargetAtTime(0.0001, t, 0.02); s.n.stop(t + 0.3); s.o.stop(t + 0.3); };
  const puffSnd = () => A.noise(0.6, { f: 400, q: 0.7, gain: 0.12, type: 'lowpass', to: 1400, attack: 0.08 });
  const plop = (i) => { const f = [392, 440, 523.25, 587.33, 659.25, 783.99, 880][i % 7]; A.tone(f, { dur: 0.22, type: 'sine', gain: 0.16, to: f * 1.5 }); A.tone(f * 2, { dur: 0.1, gain: 0.03 }); };
  const whoosh = () => { A.noise(1.1, { f: 300, q: 0.6, gain: 0.22, to: 4000, attack: 0.15 }); };

  // ---------- state
  const H = hint(root, copy.hint);
  const E = endCard(root, copy.end1, copy.end2, copy.again);
  let mode = 'play', modeT = 0, t = 0, fadeAcc = 0, covT = 0, cover = 0, puffT = 2.2, endY = 0, doneFired = false;
  const puffs = [], drips = [], pv = new THREE.Vector3();
  let last = null, speed = 0;
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };

  const brush = (x, y, r) => {
    const g = mx.createRadialGradient(x, y, r * 0.35, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    mx.fillStyle = g; mx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const stroke = (a, b) => {
    const r = Math.min(fw, fh) * 0.12;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(d / (r * 0.25)));
    mx.globalCompositeOperation = 'source-over';
    for (let i = 1; i <= n; i++) brush(a.x + (dx * i) / n, a.y + (dy * i) / n, r);
    // a drip now and then off the bottom edge of the wipe
    if (!reduced && Math.random() < 0.12 && drips.length < 24) drips.push({ x: b.x + rand(-r, r) * 0.7, y: b.y + r * 0.8, v: rand(10, 26) * FS * 2, life: rand(0.8, 2.2), w: rand(1, 2.2) * FS * 2 });
  };

  const unbind = pointer(root, {
    down(p) {
      if (!L.running) return;
      if (mode === 'done') { if (modeT > 1.2) reset(); return; }
      if (mode !== 'play') return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      H.hide(); squealStart();
      last = { x: p.x * FS, y: p.y * FS, t: p.t }; stroke(last, last);
    },
    move(p, isDown) {
      if (!isDown || !last || mode !== 'play') return;
      const cur = { x: p.x * FS, y: p.y * FS, t: p.t };
      const v = Math.hypot(cur.x - last.x, cur.y - last.y) / FS / Math.max(8, cur.t - last.t); // px per ms
      speed = lerp(speed, v, 0.5);
      stroke(last, cur); last = cur;
    },
    up() { last = null; squealStop(); speed = 0; },
  });

  const reveal = () => {
    mode = 'reveal'; modeT = 0; root.classList.add('st-clear'); squealStop(); whoosh();
    for (let i = 0; i < NP; i++) if (Math.random() < 0.7) spawnP(i, 0.8);
    dumps.forEach((d, i) => { d.delay = 0.25 + i * 0.09; });
    later(() => {
      mode = 'done'; modeT = 0; root.classList.add('st-done'); E.show();
      if (!doneFired) { doneFired = true; onDone(); }
    }, 1700);
  };
  const reset = () => {
    E.hide(); root.classList.remove('st-clear', 'st-done'); mx.clearRect(0, 0, fw, fh); paintTex(); composeFog();
    mode = 'play'; modeT = 0; cover = 0; puffT = 2.2; puffs.length = 0; drips.length = 0;
    dumps.forEach((d) => { d.hop = 0; d.hv = 0; d.delay = 0; });
    later(() => H.show(), 400);
  };

  const L = loop((dt) => {
    t += dt; modeT += dt;
    if (mode === 'play') {
      // re-fog: fade the wipe mask in coarse steps (8-bit alpha would stall on tiny ones)
      fadeAcc += dt;
      if (fadeAcc > 0.1) { fadeAcc = 0; mx.globalCompositeOperation = 'destination-out'; mx.fillStyle = 'rgba(0,0,0,0.016)'; mx.fillRect(0, 0, fw, fh); }
      // the steamer puffs: a bloom of fog grows back somewhere over it
      puffT -= dt;
      if (puffT <= 0) {
        puffT = rand(1.4, 2.4);
        const c = new THREE.Vector3(rand(-0.9, 0.9), 0.3, rand(-0.9, 0.9)).project(camera);
        puffs.push({ x: (c.x * 0.5 + 0.5) * fw, y: (-c.y * 0.5 + 0.5) * fh, t: 0, r: Math.min(fw, fh) * rand(0.22, 0.32) });
        puffSnd(); for (let i = 0; i < 12; i++) spawnP(Math.floor(Math.random() * NP), 0.4);
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]; p.t += dt; const k = p.t / 0.6;
        const r = p.r * (0.4 + 0.6 * Math.min(1, k));
        const g = mx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, 'rgba(0,0,0,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        mx.globalCompositeOperation = 'destination-out'; mx.fillStyle = g; mx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
        if (k >= 1) puffs.splice(i, 1);
      }
      for (let i = drips.length - 1; i >= 0; i--) {
        const d = drips[i]; d.life -= dt; const y0 = d.y; d.y += d.v * dt; d.v *= 1 - dt * 0.6;
        mx.globalCompositeOperation = 'source-over'; mx.strokeStyle = 'rgba(255,255,255,.9)'; mx.lineWidth = d.w; mx.lineCap = 'round';
        mx.beginPath(); mx.moveTo(d.x, y0); mx.lineTo(d.x + rand(-0.3, 0.3), d.y); mx.stroke();
        if (d.life <= 0) drips.splice(i, 1);
      }
      composeFog();
      covT -= dt;
      if (covT <= 0) {
        covT = 0.2;
        const data = mx.getImageData(0, 0, fw, fh).data; let c = 0, n = 0;
        // only the glass over the steamer counts (its projected ellipse), so empty corners never need wiping
        const toPx = (v) => { v.project(camera); return { x: (v.x * 0.5 + 0.5) * fw, y: (-v.y * 0.5 + 0.5) * fh }; };
        world.updateMatrixWorld();
        const c0 = toPx(pv.set(0, 0, 0).applyMatrix4(world.matrixWorld)), cx = toPx(pv.set(1.5, 0, 0).applyMatrix4(world.matrixWorld)), cz = toPx(pv.set(0, 0, 1.5).applyMatrix4(world.matrixWorld));
        const rx = Math.max(4, Math.abs(cx.x - c0.x)), ry = Math.max(4, Math.abs(cz.y - c0.y));
        const st = Math.max(2, Math.round(Math.min(rx, ry) / 40));
        for (let y = Math.max(0, Math.floor(c0.y - ry)); y < Math.min(fh, c0.y + ry); y += st) for (let x = Math.max(0, Math.floor(c0.x - rx)); x < Math.min(fw, c0.x + rx); x += st) {
          const ex = (x - c0.x) / rx, ey = (y - c0.y) / ry; if (ex * ex + ey * ey > 1) continue;
          n++; if (data[(y * fw + x) * 4 + 3] > 150) c++;
        }
        cover = c / Math.max(1, n);
        if (cover >= GOAL) reveal();
      }
      squealSet(speed); speed *= Math.exp(-dt * 8);
    }

    // steam
    for (let i = 0; i < NP; i++) {
      pLife[i] += dt * 0.45;
      if (pLife[i] >= 1) { if (mode === 'done') { pLife[i] = 1; continue; } spawnP(i); }
      pPos[i * 3] += pVel[i].x * dt; pPos[i * 3 + 1] += pVel[i].y * dt; pPos[i * 3 + 2] += pVel[i].z * dt;
      pVel[i].x += Math.sin(t * 0.7 + i) * dt * 0.05;
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.life.needsUpdate = true; pGeo.attributes.size.needsUpdate = true;
    pMat.uniforms.uOp.value = damp(pMat.uniforms.uOp.value, mode === 'play' ? 0.2 : mode === 'reveal' ? 0.35 : 0.12, 3, dt);

    // dumplings: idle breathing; hop in a wave on reveal (squash, stretch, land)
    dumps.forEach((d, i) => {
      if (mode !== 'play' && d.delay > 0) { d.delay -= dt; if (d.delay <= 0) { d.hv = reduced ? 1.2 : 3.2; d.sq = -0.35; plop(i); } }
      d.hv -= dt * 14; d.hop += d.hv * dt;
      if (d.hop <= 0) { if (d.hv < -2) d.sq = 0.35 * Math.min(1, -d.hv / 6); d.hop = 0; d.hv = 0; }
      d.sq = damp(d.sq, 0, 9, dt);
      const breathe = Math.sin(t * 2.2 + i) * 0.02;
      const sy = 1 - d.sq + breathe + (d.hop > 0 ? Math.min(0.25, d.hv * 0.05) : 0);
      d.m.scale.set(0.3 / Math.sqrt(sy), 0.3 * sy, 0.3 / Math.sqrt(sy));
      d.m.position.y = d.base + d.hop * 0.25;
    });

    endY = damp(endY, mode === 'done' ? 1 : 0, 2.2, dt);
    world.position.set(0, -endY * 0.6, endY * (S.aspect < 0.9 ? 1.5 : 1.9)); world.scale.setScalar(1 - endY * 0.15);
    world.rotation.y = Math.sin(t * 0.2) * 0.1 * (reduced ? 0 : 1);
    camera.position.copy(camDir).multiplyScalar(dist * (1 - (mode === 'reveal' ? Math.min(1, modeT) * 0.06 : 0)));
    camera.lookAt(0, -0.1 - endY * 0.3, 0);
    S.render();
  });

  S.render();
  return {
    start() { L.start(); if (mode === 'play') later(() => H.show(), 300); },
    stop() { L.stop(); squealStop(); },
    destroy() { L.stop(); squealStop(); A.stopAll(); timers.forEach(clearTimeout); unbind(); S.dispose(); },
  };
}
