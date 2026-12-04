// Chapter 2 · 18:00 Såjja · MAKE A DUMPLING
// Four quick steps, cooking-game style:
//   1 roll   drag the pin back and forth, the dough ball spreads into a wrapper
//   2 fill   the filling swings overhead; tap to drop it (off-centre is fine)
//   3 pinch  tap around the edge: each tap pinches a pleat where you tapped, so everyone's silhouette differs
//   4 steam  tap: the steamer drops over it, rattles, lifts: the dough has turned to chrome
//   5 glaze  pick a glaze colour. onDone({ pleats, pleatAngles, evenness, glaze, snapshot, art })
// One morphing mesh: a polar disc wrapped onto a shrinking sphere, with pleat ridges where you tapped.
import { THREE, PAL, stage, neonEnv, chrome, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand, ss, snapshot } from '../_kit/kit.js';
import { bambooTex } from '../_kit/sajja.js';

export const copy = {
  roll: 'Roll it flat.',
  fill: 'Tap to drop the filling.',
  pinch: 'Tap around the edge to pinch.',
  glaze: 'Pick a glaze.',
  done: 'Done',
  glazes: ['Chrome', 'Gold', 'Chilli', 'Jade', 'Blush', 'Ink'],
  steam: 'Tap to steam.',
  step: 'Step',
  end1: 'Dinner.',
  end2: 'Såjja. 18:00.',
  again: 'Again',
};

const P = PAL.sajja;
const NR = 44, NS = 120;            // wrapper mesh rings x segments
const PLEATS = 9;
const R_START = 0.42, R_FULL = 1.15; // wrapper radius: dough ball -> rolled
const STYLE = `
.dp-step{position:absolute;left:max(16px,5cqw);top:max(16px,5cqh);pointer-events:none;display:flex;gap:6px;align-items:center;
  font:400 clamp(10px,2.8cqmin,12px)/1 "Space Mono",monospace;letter-spacing:.14em;text-transform:uppercase;color:rgba(246,241,234,.6);transition:opacity .6s}
.dp-step i{display:block;width:clamp(14px,4cqmin,22px);height:2px;border-radius:2px;background:rgba(246,241,234,.22);transition:background .4s}
.dp-step i.on{background:${P.b}}
.mg.dp-done .dp-step{opacity:0}
.dp-glaze{position:absolute;left:50%;bottom:max(14px,4cqh);transform:translateX(-50%);display:flex;gap:10px;transition:opacity .5s,transform .5s cubic-bezier(.16,1,.3,1)}
.dp-glaze.off{opacity:0;pointer-events:none;transform:translate(-50%,12px)}
.dp-glaze button{width:44px;height:44px;border-radius:50%;border:0;cursor:pointer;box-shadow:inset 0 0 0 2px rgba(246,241,234,.25),0 4px 14px rgba(0,0,0,.35);transition:transform .3s cubic-bezier(.16,1,.3,1),box-shadow .3s}
.dp-glaze button[aria-pressed=true]{transform:translateY(-6px) scale(1.08);box-shadow:0 0 0 3px #f6f1ea,0 8px 20px rgba(0,0,0,.4)}
.mg.dp-glazing .mg-hint{bottom:calc(max(14px,4cqh) + 62px)}
.dp-chip{position:absolute;right:max(14px,4cqw);top:max(10px,3.4cqh);min-height:44px;padding:0 22px;border-radius:999px;border:0;background:#f6f1ea;color:#07060d;cursor:pointer;
  font:700 clamp(11px,3.2cqmin,13px)/1 "Space Mono",monospace;letter-spacing:.14em;text-transform:uppercase;transition:opacity .4s,transform .4s}
.dp-chip.off{opacity:0;pointer-events:none;transform:translateY(-8px)}
@container (max-aspect-ratio: 9/10) { .dp-chip,.dp-chip.off{top:auto;right:auto;left:50%;transform:translateX(-50%);bottom:calc(max(18px,7cqh) + 120px);justify-content:center;max-width:92cqw} }
.mg.dp-done .mg-end{justify-content:flex-start;padding-top:10cqh}
`;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const GLAZES = ['#ffffff', '#ffc65a', '#ff4a3a', '#3dffb0', '#ff9ac8', '#7d6bff'];

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-dumpling-css', STYLE);
  const S = stage(el, { fov: 30 });
  const { scene, camera, root } = S;
  const A = sfx(sound);
  neonEnv(S, [P.a, P.b, P.c, P.d], { dome: '#2a1018' });
  scene.add(new THREE.HemisphereLight('#ffe2cc', '#2a0508', 0.9));
  const key = new THREE.DirectionalLight('#fff0e0', 1.8); key.position.set(2.5, 6, 3.5); scene.add(key);
  const rimL = new THREE.DirectionalLight(P.d, 1.4); rimL.position.set(-4, 2, -4); scene.add(rimL);

  const world = new THREE.Group(); scene.add(world);
  // ---------- board: dark lacquer disc with a dusting of flour
  const flourTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
    x.fillStyle = '#3a0c10'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) { const r = Math.hypot(Math.random() - 0.5, Math.random() - 0.5); x.fillStyle = `rgba(255,240,225,${Math.random() * 0.18 * (1 - r)})`; x.beginPath(); x.arc(Math.random() * 512, Math.random() * 512, Math.random() * 2.2, 0, 7); x.fill(); }
    const g = x.createRadialGradient(256, 256, 0, 256, 256, 256); g.addColorStop(0, 'rgba(255,235,220,.16)'); g.addColorStop(1, 'rgba(255,235,220,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const board = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.12, 96), [
    new THREE.MeshPhysicalMaterial({ color: '#4a0e12', roughness: 0.3, clearcoat: 1, envMapIntensity: 1 }),
    new THREE.MeshStandardMaterial({ map: flourTex, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ color: '#2a0508' }),
  ]);
  board.position.y = -0.06; world.add(board);
  const boardRim = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.03, 10, 120), chrome('#ffd9a0', { roughness: 0.12 })); boardRim.rotation.x = Math.PI / 2; world.add(boardRim);

  // ---------- the wrapper: one morphing polar mesh
  const nV = 1 + NR * NS;
  const pos = new Float32Array(nV * 3), uv = new Float32Array(nV * 2);
  const idx = [];
  for (let i = 1; i <= NR; i++) for (let j = 0; j < NS; j++) {
    const v = 1 + (i - 1) * NS + j; uv[v * 2] = j / NS; uv[v * 2 + 1] = i / NR;
    const jn = (j + 1) % NS;
    const a = v, b = 1 + (i - 1) * NS + jn;
    if (i === 1) idx.push(0, b, a);
    else { const c = 1 + (i - 2) * NS + j, d = 1 + (i - 2) * NS + jn; idx.push(c, d, a, d, b, a); }
  }
  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  wGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  wGeo.setIndex(idx);
  // dough -> chrome at the end. Start every feature > 0 so the shader never recompiles mid-game.
  const DOUGH = { color: new THREE.Color('#f4ece0'), metal: 0, rough: 0.72, irid: 0.001, sheen: 1, env: 0.9 };
  const CHROME = { color: new THREE.Color('#ffffff'), metal: 1, rough: 0.16, irid: 1, sheen: 0, env: 1.6 };
  const wMat = new THREE.MeshPhysicalMaterial({
    color: DOUGH.color.clone(), metalness: 0, roughness: DOUGH.rough, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.5,
    iridescence: 0.001, iridescenceIOR: 1.7, iridescenceThicknessRange: [140, 720], clearcoat: 0.001, clearcoatRoughness: 0.12,
    envMapIntensity: 0.9, side: THREE.DoubleSide, emissive: '#2a1510', emissiveIntensity: 0.15,
  });
  const wrapper = new THREE.Mesh(wGeo, wMat); world.add(wrapper);

  // the shape state
  const W = { R: R_START, dome: 0.5, c: 0, cV: 0, cT: 0, twist: 0, twistT: 0, pleats: [], sq: 0, sqV: 0, hop: 0, hopV: 0, ovalX: 1 };
  const shape = () => {
    const ec = W.c * W.c * (3 - 2 * W.c);
    const thMax = lerp(1e-4, 2.72, ec);
    const rho = W.R / thMax;
    let v = 0;
    for (let i = 0; i <= NR; i++) {
      const t = i / NR, ring = i === 0 ? 1 : NS;
      for (let j = 0; j < ring; j++) {
        const phi = (j / NS) * Math.PI * 2;
        // pleat ridges near the rim, where you tapped
        let ridge = 0;
        for (const p of W.pleats) { const d = wrapA(phi - p.phi); ridge += p.a * p.k * Math.exp(-(d * d) / (2 * 0.085 * 0.085)); }
        const rimW = ss(0.42, 1, t);
        const ph = phi + W.twist * ss(0.55, 1, t);
        const s = t * W.R * (1 + ridge * 0.015 * rimW);
        let x, y, z;
        if (thMax < 2e-3) { x = Math.cos(ph) * s * W.ovalX; z = Math.sin(ph) * s; y = 0; }
        else {
          const th = s / rho;
          const rr = rho * Math.sin(th);
          x = Math.cos(ph) * rr; z = Math.sin(ph) * rr; y = rho * (1 - Math.cos(th));
          x *= lerp(W.ovalX, 1, ec);
        }
        // pleats stand up as folds; the knot pinches together at the top
        const fold = ridge * rimW * (0.05 + 0.16 * ec);
        const out = 1 + fold * (0.25 + ec * 0.6);
        x *= out; z *= out; y += fold * 0.25;
        const pinch = ss(0.8, 1, t) * ec;
        x *= 1 - 0.55 * pinch; z *= 1 - 0.55 * pinch; y += 0.12 * pinch * W.R;
        // dough ball dome (shrinks as you roll), flattened base once wrapped
        y += W.dome * Math.pow(Math.max(0, 1 - t * t), 0.7);
        // squat it: xiaolongbao are wider than tall, with a flat bottom
        y *= 1 - 0.22 * ec;
        if (ec > 0) y = Math.max(y, 0.01 * t);
        pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; v++;
      }
    }
    wGeo.attributes.position.needsUpdate = true;
    wGeo.computeVertexNormals();
    // wrapped height, for the filling + lid
    return rho * (1 - Math.cos(thMax));
  };

  // ---------- filling
  const fill = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 4), new THREE.MeshPhysicalMaterial({ color: P.d, roughness: 0.45, sheen: 1, sheenColor: new THREE.Color('#ffd0e0'), clearcoat: 0.4, envMapIntensity: 1.1 }));
  { const p = fill.geometry.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + 0.06 * Math.sin(v.x * 11) * Math.sin(v.y * 9) * Math.sin(v.z * 13)); p.setXYZ(i, v.x, v.y, v.z); } fill.geometry.computeVertexNormals(); }
  fill.visible = false; world.add(fill);
  const F = { x: 0, z: 0, y: 2.4, vy: 0, state: 'off', sq: 0, sqV: 0 };

  // ---------- rolling pin
  const pin = new THREE.Group();
  const pinBody = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.3, 40), chrome('#ffffff', { roughness: 0.08 }));
  pinBody.rotation.z = Math.PI / 2; pin.add(pinBody);
  const hGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.55, 20), hMat = new THREE.MeshPhysicalMaterial({ color: '#c3121a', roughness: 0.22, clearcoat: 1, envMapIntensity: 1.1 });
  [-1, 1].forEach((s) => { const h = new THREE.Mesh(hGeo, hMat); h.rotation.z = Math.PI / 2; h.position.x = s * 1.42; pin.add(h); });
  world.add(pin);
  const PIN = { z: 1.6, zT: 1.6, x: 0, y: 0.6, roll: 0, gone: 0 };

  // ---------- steamer (drops over the dumpling at the end)
  const bt = bambooTex(4); S.keep(bt);
  const bMat = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.75, side: THREE.DoubleSide, emissive: '#2a1004', emissiveIntensity: 0.3 });
  const steamer = new THREE.Group(); world.add(steamer);
  steamer.add(new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.6, 72, 1, true), bMat).translateY(0.3));
  const lid = new THREE.Group(); steamer.add(lid);
  const lidTex = bambooTex(10); S.keep(lidTex);
  const lidMat = new THREE.MeshStandardMaterial({ map: lidTex, roughness: 0.8, emissive: '#2a1004', emissiveIntensity: 0.3 });
  const lidTop = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.3, 0.35, 72), lidMat); lidTop.position.y = 0.78; lid.add(lidTop);
  const lidRim = new THREE.Mesh(new THREE.TorusGeometry(1.29, 0.05, 10, 72), new THREE.MeshStandardMaterial({ color: '#a9773e', roughness: 0.6 })); lidRim.rotation.x = Math.PI / 2; lidRim.position.y = 0.6; lid.add(lidRim);
  steamer.visible = false;
  const ST = { y: 4, vy: 0, state: 'off', t: 0, lift: 0 };

  // steam puffs (soft sprites)
  const NP = reduced ? 30 : 90;
  const pPos = new Float32Array(NP * 3), pLife = new Float32Array(NP).fill(1), pSize = new Float32Array(NP);
  const pVel = Array.from({ length: NP }, () => new THREE.Vector3());
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('life', new THREE.BufferAttribute(pLife, 1)); pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uH: { value: 800 } },
    vertexShader: `attribute float life; attribute float size; varying float vL; uniform float uH;
      void main(){ vL=life; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=size*(.6+life*1.4)*uH/(-mv.z); }`,
    fragmentShader: `varying float vL; void main(){ float a=smoothstep(.5,0.,length(gl_PointCoord-.5)); a*=a; if(vL>=1.) discard; gl_FragColor=vec4(1.,.97,.95,a*.5*sin(vL*3.1416)); }`,
  });
  const puffs = new THREE.Points(pGeo, pMat); puffs.frustumCulled = false; world.add(puffs);
  const emit = (n, at, spread, up, size = 1) => {
    let k = 0;
    for (let i = 0; i < NP && k < n; i++) {
      if (pLife[i] < 1) continue; k++;
      const a = rand(0, Math.PI * 2);
      pPos[i * 3] = at.x + Math.cos(a) * spread; pPos[i * 3 + 1] = at.y; pPos[i * 3 + 2] = at.z + Math.sin(a) * spread;
      pVel[i].set(Math.cos(a) * rand(0.2, 0.8), rand(0.6, 1.4) * up, Math.sin(a) * rand(0.2, 0.8));
      pLife[i] = 0; pSize[i] = rand(0.4, 0.9) * size;
    }
  };

  // sparkle ring for the reveal
  const flash = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 64), new THREE.MeshBasicMaterial({ color: P.b, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  flash.rotation.x = -Math.PI / 2; flash.position.y = 0.05; world.add(flash);

  // ---------- layout
  let dist = 8, portrait = false;
  const camDir = new THREE.Vector3(0, 0.78, 0.63).normalize();
  S.onResize(() => { portrait = S.aspect < 0.9; dist = portrait ? S.fitDist(4.9, 5.2) : S.fitDist(6.4, 5.0); pMat.uniforms.uH.value = S.h * 0.5; });

  // ---------- sound
  let rumble = null;
  const rumbleStart = () => {
    if (!A.on || rumble) return; const ac = A.ac, t = ac.currentTime;
    const n = ac.createBufferSource(); n.buffer = A.noiseBuf(); n.loop = true;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 1.5;
    const g = ac.createGain(); g.gain.value = 0.0001; n.connect(lp).connect(g).connect(A.out); n.start(t);
    rumble = { n, lp, g };
  };
  const rumbleSet = (v) => { if (!rumble) return; const t = A.ac.currentTime; rumble.g.gain.setTargetAtTime(Math.min(0.35, v * 0.25), t, 0.04); rumble.lp.frequency.setTargetAtTime(180 + v * 260, t, 0.05); };
  const rumbleStop = () => { if (!rumble) return; const r = rumble; rumble = null; const t = A.ac.currentTime; r.g.gain.setTargetAtTime(0.0001, t, 0.05); r.n.stop(t + 0.4); };
  const splat = () => { A.noise(0.14, { f: 600, q: 0.8, gain: 0.35, type: 'lowpass', to: 150 }); A.tone(210, { dur: 0.16, gain: 0.25, to: 70 }); };
  const pinchSnd = (k) => { A.noise(0.05, { f: 1400 + k * 120, q: 2, gain: 0.12 }); A.tone(320 + k * 45, { dur: 0.09, type: 'sine', gain: 0.14, to: 420 + k * 60 }); };
  const twistSnd = () => { A.tone(520, { dur: 0.25, type: 'triangle', gain: 0.08, to: 880 }); A.noise(0.18, { f: 2400, q: 3, gain: 0.08 }); };
  const thud = () => { A.tone(110, { dur: 0.22, gain: 0.35, to: 55 }); A.noise(0.08, { f: 900, q: 1, gain: 0.15, type: 'lowpass' }); };
  const hiss = (d) => A.noise(d, { f: 5200, q: 0.6, gain: 0.08, type: 'highpass', attack: 0.2 });
  const rattle = () => { A.noise(0.03, { f: 1800, q: 4, gain: 0.12 }); A.tone(900 + Math.random() * 200, { dur: 0.03, type: 'triangle', gain: 0.03 }); };
  const chime2 = (i) => A.tone(880 * Math.pow(2, i / 6), { dur: 0.3, type: 'triangle', gain: 0.05 });
  const chime = () => [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => A.tone(f, { dur: 1.2, type: 'triangle', gain: 0.06, when: i * 0.07 }));
  const whoosh = () => A.noise(0.5, { f: 400, q: 0.8, gain: 0.12, to: 2400 });

  // ---------- step UI
  const H = hint(root, '');
  const setHint = (txt) => { H.hide(); later(() => { H.el.firstChild.textContent = txt; H.show(); }, 260); };
  const E = endCard(root, copy.end1, copy.end2, copy.again);
  const stepEl = document.createElement('div'); stepEl.className = 'dp-step'; stepEl.setAttribute('aria-hidden', 'true');
  stepEl.innerHTML = '<span></span>' + '<i></i>'.repeat(5); stepEl.firstChild.textContent = copy.step;
  root.appendChild(stepEl);
  const bars = [...stepEl.querySelectorAll('i')];
  const setStep = (n) => bars.forEach((b, i) => b.classList.toggle('on', i < n));
  const shield = (x) => ['pointerdown', 'keydown', 'keyup'].forEach((ev) => x.addEventListener(ev, (e) => e.stopPropagation()));
  const glazeBar = document.createElement('div'); glazeBar.className = 'dp-glaze off'; root.appendChild(glazeBar); shield(glazeBar);
  let glaze = 0;
  const glazeBtns = GLAZES.map((hex, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', copy.glazes[i]); b.title = copy.glazes[i];
    b.style.background = i === 0 ? 'linear-gradient(135deg,#fff,#9aa3b5 45%,#fff 60%,#7d8596)' : hex;
    b.onclick = () => { glaze = i; CHROME.color.set(hex); glazeBtns.forEach((x, j) => x.setAttribute('aria-pressed', j === i)); W.sqV -= 2; chime2(i); };
    b.setAttribute('aria-pressed', i === 0); glazeBar.appendChild(b); return b;
  });
  const doneChip = document.createElement('button'); doneChip.type = 'button'; doneChip.className = 'dp-chip off'; doneChip.textContent = copy.done; root.appendChild(doneChip); shield(doneChip);

  // ---------- state machine
  let step = 'roll', stepT = 0, t = 0, doneFired = false, lastTap = 0, endY = 0, chromeK = 0, wrapH = 0;
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const go = (s) => { step = s; stepT = 0; };
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.15), hitP = new THREE.Vector3(), ndc = new THREE.Vector2();
  const toBoard = (p) => { ndc.set(p.nx, p.ny); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, hitP) ? hitP : null; };
  let dragging = false, lastZ = 0, rollDist = 0, rollSpeed = 0;

  const toFill = () => { go('fill'); setStep(1); setHint(copy.fill); F.state = 'swing'; F.y = 3; fill.visible = true; PIN.gone = 1; whoosh(); };
  const toPinch = () => { go('pinch'); setStep(2); setHint(copy.pinch); };
  const toSteam = () => { go('steam'); setStep(3); setHint(copy.steam); };

  const finish = () => {
    if (step !== 'glaze') return;
    go('done'); setStep(5); H.hide(); glazeBar.classList.add('off'); doneChip.classList.add('off');
    root.classList.remove('dp-glazing'); root.classList.add('dp-done'); E.show(); chime(); W.hopV = 3; W.sqV -= 3;
    if (doneFired) return;
    doneFired = true;
    // payload for the party pass: your dumpling (3/4 view) + its silhouette from above as the art
    const sorted = W.pleats.map((p) => ((p.phi % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).sort((a, b) => a - b);
    const gaps = sorted.map((a, i) => { let g = sorted[(i + 1) % sorted.length] - a; if (g <= 0) g += Math.PI * 2; return g; });
    const mean = (Math.PI * 2) / Math.max(1, gaps.length);
    const dev = Math.sqrt(gaps.reduce((acc, g) => acc + (g - mean) ** 2, 0) / Math.max(1, gaps.length)) / mean;
    let shot = '', art = '';
    try { shot = snapshot(S, [wrapper], { dir: [0, 0.55, 1] }); art = snapshot(S, [wrapper], { size: 512, dir: [0, 1, 0.0001], pad: 1.2 }); } catch (_) { /* noop */ }
    onDone({ pleats: W.pleats.length, pleatAngles: sorted.map((a) => +(a * 180 / Math.PI).toFixed(1)), evenness: +clamp(1 - dev * 2).toFixed(2), glaze: copy.glazes[glaze].toLowerCase(), snapshot: shot, art });
  };
  doneChip.onclick = finish;

  const unbind = pointer(root, {
    down(p) {
      if (!L.running) return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      if (step === 'done') { if (stepT > 1.2) reset(); return; }
      if (step === 'roll') {
        const h = toBoard(p); dragging = true; H.hide(); rumbleStart();
        if (h) { PIN.zT = clamp(h.z, -1.9, 1.9); PIN.x = clamp(h.x * 0.3, -0.4, 0.4); lastZ = PIN.zT; }
      } else if (step === 'fill' && F.state === 'swing') {
        F.state = 'drop'; F.vy = -1; H.hide();
      } else if (step === 'pinch' && W.pleats.length < PLEATS) {
        H.hide();
        const k = W.pleats.length, now = performance.now();
        const gap = lastTap ? clamp((now - lastTap) / 1000, 0.08, 1.2) : 0.6; lastTap = now;
        // quick taps -> sloppier spacing and fatter folds. That is the charm.
        const jit = (0.6 - Math.min(0.6, gap)) * 0.45 + rand(-0.08, 0.08);
        // where you tap around the edge is where the pleat goes (in the wrapper's own frame); a tap in the middle takes the next slot
        let phi = -Math.PI / 2 + (k / PLEATS) * Math.PI * 2 + jit;
        const hb = toBoard(p);
        if (hb && Math.hypot(hb.x, hb.z) > 0.25) phi = Math.atan2(hb.z, hb.x) + wrapper.rotation.y + rand(-0.05, 0.05);
        W.pleats.push({ phi, a: rand(0.7, 1.3) * (gap < 0.25 ? 1.3 : 1), k: 0 });
        W.cT = (k + 1) / PLEATS; W.sqV -= 2.2; W.hopV += 1.4; pinchSnd(k);
        if (W.pleats.length === PLEATS) later(() => { W.twistT = rand(0.7, 1.0) * (Math.random() < 0.5 ? -1 : 1); twistSnd(); W.sqV -= 3; later(toSteam, 650); }, 300);
      } else if (step === 'steam' && ST.state === 'off') {
        H.hide(); ST.state = 'drop'; ST.y = 3.2; ST.vy = 0; steamer.visible = true; whoosh();
      }
    },
    move(p, isDown) {
      if (!isDown || !dragging || step !== 'roll') return;
      const h = toBoard(p); if (!h) return;
      PIN.zT = clamp(h.z, -1.9, 1.9); PIN.x = damp(PIN.x, clamp(h.x * 0.3, -0.4, 0.4), 8, 0.016);
    },
    up() { dragging = false; rumbleStop(); },
  });

  const reset = () => {
    E.hide(); root.classList.remove('dp-done'); go('roll'); setStep(0);
    Object.assign(W, { R: R_START, dome: 0.5, c: 0, cV: 0, cT: 0, twist: 0, twistT: 0, pleats: [], sq: 0, sqV: 0, hop: 0, hopV: 0, ovalX: 1 });
    Object.assign(F, { x: 0, z: 0, y: 2.4, vy: 0, state: 'off', sq: 0, sqV: 0 }); fill.visible = false;
    Object.assign(PIN, { z: 1.6, zT: 1.6, x: 0, roll: 0, gone: 0 });
    Object.assign(ST, { y: 4, vy: 0, state: 'off', t: 0, lift: 0 }); steamer.visible = false;
    chromeK = 0; rollDist = 0; lastTap = 0; glaze = 0; CHROME.color.set(GLAZES[0]); glazeBtns.forEach((x, j) => x.setAttribute('aria-pressed', j === 0));
    glazeBar.classList.add('off'); doneChip.classList.add('off'); root.classList.remove('dp-glazing');
    setHint(copy.roll);
  };

  const L = loop((dt) => {
    t += dt; stepT += dt;
    const wob = reduced ? 0.25 : 1;

    // ---- roll
    PIN.gone = damp(PIN.gone, step === 'roll' ? 0 : 1, 4, dt);
    if (step === 'roll') {
      const prevZ = PIN.z;
      PIN.z = damp(PIN.z, PIN.zT, 18, dt);
      const dz = PIN.z - prevZ;
      PIN.roll -= dz / 0.15;
      rollSpeed = damp(rollSpeed, Math.abs(dz) / dt, 10, dt);
      rumbleSet(Math.abs(PIN.z) < W.R + 0.2 ? rollSpeed * 0.4 : rollSpeed * 0.1);
      if (Math.abs(PIN.z) < W.R + 0.15 && dragging) {
        rollDist += Math.abs(dz);
        const k = clamp(rollDist / 5.5);            // ~3 good strokes
        W.R = lerp(R_START, R_FULL, 1 - Math.pow(1 - k, 1.6));
        W.dome = lerp(0.5, 0.02, Math.pow(k, 0.7));
        W.ovalX = 1 - 0.12 * Math.sin(k * Math.PI);   // a bit oval mid-roll, round when done
        if (Math.abs(dz) > 0.02 && Math.random() < 0.3) emit(1, new THREE.Vector3(rand(-1, 1), 0.1, PIN.z), 0.2, 0.2, 0.5);
        if (k >= 1 && step === 'roll') { dragging = false; rumbleStop(); toFill(); }
      }
    }
    pin.position.set(PIN.x + PIN.gone * 4.5, 0.15 + W.dome * 0.6 * ss(0.4, 0, Math.abs(PIN.z) / Math.max(0.3, W.R)) + PIN.gone * 0.8, PIN.z);
    pin.rotation.set(PIN.roll, 0, 0);
    pin.visible = PIN.gone < 0.98;

    // ---- filling
    if (F.state === 'swing') {
      F.y = damp(F.y, 1.9, 5, dt); F.x = Math.sin(t * 1.7) * 0.45 * (reduced ? 0.6 : 1); F.z = Math.sin(t * 1.1) * 0.12;
    } else if (F.state === 'drop') {
      F.vy -= dt * 22; F.y += F.vy * dt;
      const rest = 0.3;
      if (F.y <= rest) { F.y = rest; F.state = 'rest'; F.sqV = -7; splat(); W.sqV -= 2.5; emit(6, new THREE.Vector3(F.x, 0.1, F.z), 0.3, 0.25, 0.5); later(toPinch, 450); }
    }
    if (F.state === 'rest') { F.x = damp(F.x, F.x * (1 - W.c), 3, dt); F.z = damp(F.z, F.z * (1 - W.c), 3, dt); }
    F.sqV += (-F.sq * 260 - F.sqV * 14) * dt; F.sq += F.sqV * dt;
    fill.position.set(F.x, F.y + (F.state === 'rest' ? Math.max(0, wrapH * 0.45 - 0.3) * ss(0.5, 1, W.c) : 0) + W.hop, F.z);
    const fk = 1 - 0.3 * ss(0.5, 1, W.c);
    fill.scale.set((1 - F.sq * 0.5) * fk, (1 + F.sq) * fk, (1 - F.sq * 0.5) * fk);
    fill.rotation.y += dt * (F.state === 'swing' ? 1.2 : 0);

    // ---- pleats + closure (springs, so every tap squashes)
    W.pleats.forEach((p) => (p.k = damp(p.k, 1, 14, dt)));
    W.cV += ((W.cT - W.c) * 90 - W.cV * 11) * dt; W.c = clamp(W.c + W.cV * dt, 0, 1);
    W.twist = damp(W.twist, W.twistT, 5, dt);
    W.sqV += (-W.sq * 220 - W.sqV * 12) * dt; W.sq += W.sqV * dt;
    W.hopV -= dt * 14; W.hop = Math.max(0, W.hop + W.hopV * dt * 0.12); if (W.hop === 0 && W.hopV < 0) W.hopV = 0;

    // ---- steamer
    if (ST.state === 'drop') {
      ST.vy -= dt * 26; ST.y += ST.vy * dt;
      if (ST.y <= 0) { ST.y = 0; ST.state = 'steam'; ST.t = 0; thud(); hiss(1.8); emit(14, new THREE.Vector3(0, 0.2, 0), 1.3, 0.4, 1); }
    } else if (ST.state === 'steam') {
      ST.t += dt;
      lid.position.y = Math.abs(Math.sin(ST.t * 31)) * 0.035 * wob; lid.rotation.z = Math.sin(ST.t * 23) * 0.02 * wob;
      if (Math.random() < dt * 14) rattle();
      if (Math.random() < dt * 22) emit(1, new THREE.Vector3(0, 0.9, 0), rand(1.0, 1.3), 1, 1.1);
      chromeK = clamp((ST.t - 0.6) / 1.0);
      if (ST.t > 1.8) { ST.state = 'lift'; ST.t = 0; whoosh(); emit(30, new THREE.Vector3(0, 0.6, 0), 0.6, 1.6, 1.4); }
    } else if (ST.state === 'lift') {
      ST.t += dt; ST.lift = ss(0, 0.8, ST.t);
      if (ST.t > 0.25 && !ST.flashed) { ST.flashed = 1; chime(); W.hopV = 3.2; W.sqV -= 4; flash.material.opacity = 1; flash.scale.setScalar(0.4); }
      if (ST.t > 1.4) {
        ST.state = 'gone'; steamer.visible = false; go('glaze'); setStep(4); setHint(copy.glaze);
        root.classList.add('dp-glazing'); glazeBar.classList.remove('off'); later(() => step === 'glaze' && doneChip.classList.remove('off'), 600);
      }
    }
    steamer.position.y = ST.y + ST.lift * 4.5; steamer.position.x = ST.lift * 1.5;
    if (ST.state === 'off') ST.flashed = 0;
    flash.material.opacity = damp(flash.material.opacity, 0, 3, dt); flash.scale.setScalar(damp(flash.scale.x, 2.2, 3, dt));

    // ---- material: dough -> chrome
    wMat.color.copy(DOUGH.color).lerp(CHROME.color, chromeK);
    wMat.metalness = lerp(DOUGH.metal, CHROME.metal, chromeK); wMat.roughness = lerp(DOUGH.rough, CHROME.rough, chromeK);
    wMat.iridescence = lerp(DOUGH.irid, CHROME.irid, chromeK); wMat.sheen = lerp(1, 0.001, chromeK);
    wMat.clearcoat = lerp(0.001, 0.6, chromeK); wMat.envMapIntensity = lerp(DOUGH.env, CHROME.env, chromeK);
    wMat.emissiveIntensity = lerp(0.15, 0, chromeK);

    // ---- shape + squash
    wrapH = shape();
    const sq = W.sq * wob;
    wrapper.scale.set(1 - sq * 0.4, 1 + sq, 1 - sq * 0.4);
    wrapper.position.y = W.hop;
    wrapper.rotation.y = W.c * 0.3 + Math.sin(t * 0.4) * 0.05 * wob;

    // ---- steam particles
    for (let i = 0; i < NP; i++) {
      if (pLife[i] >= 1) continue;
      pLife[i] = Math.min(1, pLife[i] + dt * 0.7);
      pPos[i * 3] += pVel[i].x * dt; pPos[i * 3 + 1] += pVel[i].y * dt; pPos[i * 3 + 2] += pVel[i].z * dt;
      pVel[i].multiplyScalar(1 - dt * 0.8);
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.life.needsUpdate = true; pGeo.attributes.size.needsUpdate = true;

    // ---- camera: a touch closer each step; settles low at the end
    endY = damp(endY, step === 'done' ? 1 : 0, 2.2, dt);
    const stepZoom = { roll: 1, fill: 0.92, pinch: 0.62, steam: 0.78, glaze: 0.45, done: 0.6 }[step] ?? 1;
    const dz = damp(camera.userData.z ?? dist, dist * stepZoom, 2.5, dt); camera.userData.z = dz;
    world.position.set(0, -endY * 0.35, endY * (portrait ? 0.7 : 0.8));
    const elev = damp(camera.userData.e ?? 0.78, { roll: 0.8, fill: 0.74, pinch: 0.56, steam: 0.6, glaze: 0.6, done: 0.62 }[step] ?? 0.78, 2.5, dt); camera.userData.e = elev;
    camDir.set(0, elev, Math.sqrt(1 - elev * elev));
    camera.position.copy(camDir).multiplyScalar(dz);
    camera.lookAt(0, 0.3 - endY * 0.2, 0);
    S.render();
  });

  wrapH = shape();
  S.render();
  return {
    start() { L.start(); if (step === 'roll' && stepT < 0.5) setHint(copy.roll); },
    stop() { L.stop(); rumbleStop(); dragging = false; },
    destroy() { L.stop(); rumbleStop(); A.stopAll(); timers.forEach(clearTimeout); unbind(); S.dispose(); },
  };
}
