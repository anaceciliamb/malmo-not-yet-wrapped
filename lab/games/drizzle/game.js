// Spin & drizzle — 18:00, Såjja. The plate is the artwork.
//   1 drizzle  a plate turns on the lazy susan. Hold over it to drizzle the picked sauce; flick to spin it harder.
//              Spin + pour = rings, spirals, splatters. Five sauces.
//   2 place    tap the plate to set up to three chrome dumplings. Serve.
// onDone({ sauces, spins, dumplings, art, snapshot }) — art: 512px PNG of the plate (transparent outside), snapshot: 256px 3D plate.
import { THREE, PAL, stage, neonEnv, chrome, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand } from '../_kit/kit.js';
import { snapshot } from '../_kit/kit.js';
import { dumplingGeo, dumplingMat, makeSusan, TINTS } from '../_kit/sajja.js';

export const copy = {
  drizzle: 'Hold to drizzle. Flick to spin.',
  next: 'Dumplings',
  place: 'Tap to place a dumpling.',
  serve: 'Serve',
  sauces: ['Soy', 'Chilli oil', 'Sesame', 'Scallion', 'Mayo'],
  end1: 'Dinner.',
  end2: 'Såjja. 18:00.',
  again: 'Again',
};

const P = PAL.sajja;
const SAUCES = [
  { id: 'soy', hex: '#2a1206', halo: 'rgba(60,24,8,.28)', w: 12, kind: 'line' },
  { id: 'chilli', hex: '#ff2a12', halo: 'rgba(255,120,20,.32)', w: 11, kind: 'line', flakes: '#7a0a00' },
  { id: 'sesame', hex: '#e9a93c', halo: 'rgba(255,200,90,.3)', w: 9, kind: 'line', seeds: '#fff3d6' },
  { id: 'scallion', hex: '#2fcf6a', halo: null, w: 12, kind: 'rings' },
  { id: 'mayo', hex: '#fffaf0', halo: 'rgba(110,70,30,.55)', w: 14, kind: 'line' },
];
const PLATE_R = 1.55, ART = 512, MAXD = 3;
const STYLE = `
.mg.dz .mg-hint{bottom:calc(max(14px,4cqh) + 62px)}
.dz-sauces{position:absolute;left:50%;bottom:max(14px,4cqh);transform:translateX(-50%);display:flex;gap:10px;transition:opacity .5s,transform .5s cubic-bezier(.16,1,.3,1)}
.dz-sauces.off{opacity:0;pointer-events:none;transform:translate(-50%,12px)}
.dz-sauces button{width:46px;height:46px;border-radius:50%;border:0;cursor:pointer;box-shadow:inset 0 0 0 2px rgba(246,241,234,.25),0 4px 14px rgba(0,0,0,.35);
  transition:transform .3s cubic-bezier(.16,1,.3,1),box-shadow .3s}
.dz-sauces button[aria-pressed=true]{transform:translateY(-6px) scale(1.08);box-shadow:inset 0 0 0 2px rgba(7,6,13,.4),0 0 0 3px #f6f1ea,0 8px 20px rgba(0,0,0,.4)}
.dz-chip{position:absolute;right:max(14px,4cqw);top:max(10px,3.4cqh);min-height:44px;padding:0 22px;border-radius:999px;border:0;background:#f6f1ea;color:#07060d;cursor:pointer;
  font:700 clamp(11px,3.2cqmin,13px)/1 "Space Mono",monospace;letter-spacing:.14em;text-transform:uppercase;transition:opacity .4s,transform .4s cubic-bezier(.16,1,.3,1)}
.dz-chip.off{opacity:0;pointer-events:none;transform:translateY(-8px)}
.mg.dz-done .mg-end{justify-content:flex-start;padding-top:8cqh}
@container (max-aspect-ratio: 9/10) { .dz-chip,.dz-chip.off{top:auto;right:auto;left:50%;transform:translateX(-50%);bottom:calc(max(18px,7cqh) + 120px);justify-content:center;max-width:92cqw} }
@media (prefers-reduced-motion:reduce){.dz-sauces,.dz-chip,.dz-sauces button{transition-duration:.01s}}
`;

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-drizzle-css', STYLE);
  const S = stage(el, { fov: 30 });
  const { scene, camera, root } = S;
  root.classList.add('dz');
  const A = sfx(sound);
  neonEnv(S, [P.a, P.b, P.c, P.d], { dome: '#2a1018' });
  scene.add(new THREE.HemisphereLight('#ffe2cc', '#2a0508', 0.8));
  const key = new THREE.DirectionalLight('#fff0e0', 1.5); key.position.set(2.5, 6, 3.5); scene.add(key);
  const wob = reduced ? 0.3 : 1;

  const world = new THREE.Group(); scene.add(world);
  const { group: susan, disc } = makeSusan({ chrome }); world.add(susan);

  // ---------- plate: ceramic rim + a painted top (the artwork)
  const cv = document.createElement('canvas'); cv.width = cv.height = ART;
  const cx = cv.getContext('2d');
  const paintBase = () => {
    cx.clearRect(0, 0, ART, ART);
    const g = cx.createRadialGradient(ART / 2, ART / 2, 0, ART / 2, ART / 2, ART / 2);
    g.addColorStop(0, '#f7f1e6'); g.addColorStop(0.78, '#efe6d6'); g.addColorStop(0.9, '#e6dac6'); g.addColorStop(1, '#d9caaf');
    cx.fillStyle = g; cx.beginPath(); cx.arc(ART / 2, ART / 2, ART / 2, 0, 7); cx.fill();
    cx.strokeStyle = 'rgba(160,120,60,.35)'; cx.lineWidth = 2; cx.beginPath(); cx.arc(ART / 2, ART / 2, ART * 0.455, 0, 7); cx.stroke();
  };
  paintBase();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; S.keep(tex);
  const plate = new THREE.Group(); plate.position.y = 0.07; disc.add(plate);
  const ceramic = new THREE.MeshPhysicalMaterial({ color: '#efe6d6', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.8 });
  const rimPts = [[PLATE_R * 0.78, 0], [PLATE_R * 0.8, 0], [PLATE_R * 1.0, 0.07], [PLATE_R * 1.04, 0.1], [PLATE_R * 1.02, 0.11], [PLATE_R * 0.98, 0.09], [PLATE_R * 0.995, 0.06]].map(([r, y]) => new THREE.Vector2(r, y));
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(PLATE_R * 0.8, PLATE_R * 0.7, 0.04, 72), ceramic); foot.position.y = 0.02; plate.add(foot);
  plate.add(new THREE.Mesh(new THREE.LatheGeometry(rimPts, 96), ceramic).translateY(0.02));
  const top = new THREE.Mesh(new THREE.CircleGeometry(PLATE_R, 96), new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.6 }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.045; plate.add(top);
  const goldRim = new THREE.Mesh(new THREE.TorusGeometry(PLATE_R * 1.035, 0.012, 8, 128), chrome('#ffd9a0', { roughness: 0.12 })); goldRim.rotation.x = Math.PI / 2; goldRim.position.y = 0.125; plate.add(goldRim);

  // ---------- squeeze bottle that follows your hand
  const bottle = new THREE.Group(); world.add(bottle);
  const bodyMat = new THREE.MeshPhysicalMaterial({ color: SAUCES[0].hex, roughness: 0.2, clearcoat: 1, envMapIntensity: 1.2, transmission: 0, emissive: SAUCES[0].hex, emissiveIntensity: 0.15 });
  const body = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.22, 0.04], [0.22, 0.6], [0.2, 0.66], [0, 0.66]].map(([r, y]) => new THREE.Vector2(r, y)), 32), bodyMat);
  body.rotation.x = Math.PI; body.position.y = 0.92; bottle.add(body);
  const capM = chrome('#ffffff', { roughness: 0.1 });
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.12, 32), capM); cap.position.y = 0.24; bottle.add(cap);
  const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.24, 20), capM); nozzle.rotation.x = Math.PI; nozzle.position.y = 0.06; bottle.add(nozzle);
  bottle.visible = false;
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
  stream.visible = false; world.add(stream);

  // ---------- dumplings
  const dGeo = dumplingGeo();
  const dumps = [];
  const DS = 0.24;

  // ---------- layout
  let dist = 8;
  const camDir = new THREE.Vector3(0, 0.9, 0.44).normalize();
  S.onResize(() => { dist = S.aspect < 0.9 ? S.fitDist(4.3, 4.3) : S.fitDist(5.0, 4.1); });

  // ---------- sound
  let sizzle = null;
  const sizzleStart = () => {
    if (!A.on || sizzle) return; const ac = A.ac, t0 = ac.currentTime;
    const n = ac.createBufferSource(); n.buffer = A.noiseBuf(); n.loop = true;
    const hp = ac.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3800; hp.Q.value = 0.7;
    const g = ac.createGain(); g.gain.value = 0.0001; n.connect(hp).connect(g).connect(A.out); n.start(t0);
    g.gain.setTargetAtTime(0.06, t0, 0.05); sizzle = { n, g, hp };
  };
  const sizzleStop = () => { if (!sizzle) return; const s = sizzle; sizzle = null; const t0 = A.ac.currentTime; s.g.gain.setTargetAtTime(0.0001, t0, 0.05); s.n.stop(t0 + 0.4); };
  const drip = (k = 1) => A.tone(rand(500, 900) * k, { dur: 0.06, gain: 0.08, to: rand(1400, 2000) * k });
  const click = (v) => A.tone(2200 + v * 900, { dur: 0.02, type: 'square', gain: 0.012 + v * 0.02, lp: 4000 });
  const whoosh = () => A.noise(0.4, { f: 400, q: 0.8, gain: 0.1, to: 2400 });
  const plop = () => { A.tone(300, { dur: 0.12, gain: 0.2, to: 120 }); A.tone(2600, { dur: 0.25, type: 'triangle', gain: 0.03, when: 0.03 }); };
  const chime = () => [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => A.tone(f, { dur: 1.2, type: 'triangle', gain: 0.06, when: i * 0.07 }));

  // ---------- DOM
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const H = hint(root, '');
  const setHint = (txt) => { H.hide(); later(() => { H.el.firstChild.textContent = txt; H.show(); }, 260); };
  const E = endCard(root, copy.end1, copy.end2, copy.again);
  const shield = (x) => ['pointerdown', 'keydown', 'keyup'].forEach((ev) => x.addEventListener(ev, (e) => e.stopPropagation()));
  const bar = document.createElement('div'); bar.className = 'dz-sauces'; root.appendChild(bar); shield(bar);
  let sel = 0;
  const swatches = SAUCES.map((s, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.style.background = s.hex; b.setAttribute('aria-label', copy.sauces[i]); b.title = copy.sauces[i];
    b.onclick = () => { sel = i; swatches.forEach((x, j) => x.setAttribute('aria-pressed', j === i)); bodyMat.color.set(s.hex); bodyMat.emissive.set(s.hex); A.tone(700 + i * 90, { dur: 0.06, gain: 0.06 }); };
    b.setAttribute('aria-pressed', i === 0); bar.appendChild(b); return b;
  });
  const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'dz-chip off'; root.appendChild(chip); shield(chip);
  const showChip = (txt, fn) => { chip.textContent = txt; chip.onclick = fn; chip.classList.remove('off'); };
  const hideChip = () => chip.classList.add('off');

  // ---------- state
  let step = 'drizzle', stepT = 0, t = 0, doneFired = false, endK = 0;
  let spin = 0, omega = 1.1, lastClick = 0, spins = 0, painted = 0;
  const used = new Set();
  const D = { down: false, x: 0, y: 0, nx: 0, ny: 0, hist: [], prev: null, flow: 0, dripT: 0 };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitW = new THREE.Vector3(), v1 = new THREE.Vector3();
  const hitPlate = (nx, ny) => { ndc.set(nx, ny); ray.setFromCamera(ndc, camera); const h = ray.intersectObject(top, false); return h.length ? h[0] : null; };
  const toCanvas = (uv) => [uv.x * ART, (1 - uv.y) * ART];

  // sauce brush: a line from the last plate-space point to this one, so spinning draws spirals
  const stroke = (a, b, s, k) => {
    const w = s.w * (0.7 + k * 0.6);
    cx.lineCap = 'round'; cx.lineJoin = 'round';
    if (s.kind === 'rings') { // chopped scallion: little green rings along the path
      const n = Math.max(1, Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9));
      for (let i = 0; i < n; i++) {
        if (Math.random() > 0.55) continue;
        const x = lerp(a[0], b[0], i / n) + rand(-5, 5), y = lerp(a[1], b[1], i / n) + rand(-5, 5);
        cx.strokeStyle = Math.random() < 0.3 ? '#bff5c9' : s.hex; cx.lineWidth = rand(3, 4.5);
        cx.beginPath(); cx.ellipse(x, y, rand(5, 8), rand(4, 6.5), rand(0, 3), 0, 7); cx.stroke();
      }
      return;
    }
    if (s.halo) { cx.strokeStyle = s.halo; cx.lineWidth = w * 2.3; cx.beginPath(); cx.moveTo(...a); cx.lineTo(...b); cx.stroke(); }
    cx.strokeStyle = s.hex; cx.lineWidth = w; cx.beginPath(); cx.moveTo(...a); cx.lineTo(...b); cx.stroke();
    cx.strokeStyle = 'rgba(255,255,255,.35)'; cx.lineWidth = Math.max(1, w * 0.22); cx.beginPath(); cx.moveTo(a[0] - w * 0.18, a[1] - w * 0.18); cx.lineTo(b[0] - w * 0.18, b[1] - w * 0.18); cx.stroke();
    if (s.seeds && Math.random() < 0.6) { cx.fillStyle = s.seeds; for (let i = 0; i < 2; i++) { cx.beginPath(); cx.ellipse(b[0] + rand(-w, w) * 1.5, b[1] + rand(-w, w) * 1.5, 2.2, 1.2, rand(0, 3), 0, 7); cx.fill(); } }
    if (s.flakes && Math.random() < 0.5) { cx.fillStyle = s.flakes; cx.beginPath(); cx.arc(b[0] + rand(-w, w), b[1] + rand(-w, w), rand(1, 2.2), 0, 7); cx.fill(); }
  };
  const splat = (c, s, n = 8) => {
    if (s.kind === 'rings') return;
    cx.fillStyle = s.hex;
    for (let i = 0; i < n; i++) { const a = rand(0, 6.28), r = rand(4, 26); cx.beginPath(); cx.arc(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, rand(1.5, s.w * 0.6), 0, 7); cx.fill(); }
  };

  const toPlace = () => {
    if (step !== 'drizzle') return;
    step = 'place'; stepT = 0; hideChip(); bar.classList.add('off'); D.down = false; sizzleStop();
    setHint(copy.place); whoosh();
  };
  const finish = () => {
    if (step !== 'place') return;
    step = 'done'; stepT = 0; hideChip(); H.hide(); chime();
    dumps.forEach((d, i) => (d.delay = 0.1 + i * 0.12));
    later(() => {
      let shot = '';
      try { shot = snapshot(S, [plate], { dir: [0, 1, 0.55] }); } catch (_) { /* noop */ }
      root.classList.add('dz-done'); E.show();
      if (!doneFired) {
        doneFired = true;
        onDone({ sauces: SAUCES.filter((s) => used.has(s.id)).map((s) => s.id), spins: +spins.toFixed(1), dumplings: dumps.length, art: cv.toDataURL('image/png'), snapshot: shot });
      }
    }, 1200);
  };

  const unbind = pointer(root, {
    down(p, e) {
      if (!L.running) return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      if (step === 'done') { if (stepT > 1.5) reset(); return; }
      const kb = e && e.type === 'keydown';
      if (step === 'drizzle') {
        Object.assign(D, { down: true, nx: kb ? rand(-0.3, 0.3) : p.nx, ny: kb ? rand(-0.4, 0.1) : p.ny, prev: null, hist: [[p.x, p.y, p.t]] });
        H.hide(); sizzleStart();
        const h = hitPlate(D.nx, D.ny);
        if (h) { splat(toCanvas(h.uv), SAUCES[sel]); tex.needsUpdate = true; drip(); }
      } else if (step === 'place' && dumps.length < MAXD) {
        const h = hitPlate(p.nx, p.ny); if (!h) return;
        plate.worldToLocal(v1.copy(h.point));
        const r = Math.hypot(v1.x, v1.z), lim = PLATE_R * 0.72;
        if (r > lim) { v1.x *= lim / r; v1.z *= lim / r; }
        const m = new THREE.Mesh(dGeo, dumplingMat(TINTS[dumps.length % TINTS.length])); m.scale.setScalar(DS); m.rotation.y = rand(0, 6);
        plate.add(m); const d = { m, x: v1.x, z: v1.z, y: 2.4, vy: 0, sq: 0, sqV: 0, delay: 0, hop: 0, hv: 0 }; dumps.push(d); whoosh(); H.hide();
        if (dumps.length === 1) later(() => step === 'place' && showChip(copy.serve, finish), 500);
        if (dumps.length >= MAXD) later(finish, 900);
      }
    },
    move(p, isDown) {
      if (!isDown || !D.down) return;
      D.nx = p.nx; D.ny = p.ny; D.hist.push([p.x, p.y, p.t]); if (D.hist.length > 6) D.hist.shift();
    },
    up(p) {
      if (!D.down) return;
      D.down = false; sizzleStop();
      // a flick spins the plate: tangential speed around the plate's centre on screen
      const h0 = D.hist[0], h1 = D.hist[D.hist.length - 1];
      const dtm = Math.max(16, h1[2] - h0[2]) / 1000;
      const vx = (h1[0] - h0[0]) / dtm / p.w, vy = (h1[1] - h0[1]) / dtm / p.h;
      if (Math.hypot(vx, vy) > 0.9 && performance.now() - h1[2] < 120) {
        v1.set(0, 0.1, 0); disc.localToWorld(v1); v1.project(camera);
        const rx = (p.x / p.w) - (v1.x + 1) / 2, ry = (p.y / p.h) - (1 - v1.y) / 2;
        const tq = (rx * vy - ry * vx) / Math.max(0.05, rx * rx + ry * ry);
        omega = clamp(omega - tq * 1.4, -12, 12);
        whoosh();
      }
    },
  });

  const reset = () => {
    E.hide(); root.classList.remove('dz-done'); step = 'drizzle'; stepT = 0; hideChip(); bar.classList.remove('off');
    paintBase(); tex.needsUpdate = true; dumps.splice(0).forEach((d) => { plate.remove(d.m); d.m.material.dispose(); });
    omega = 1.1; spins = 0; painted = 0; used.clear(); doneFired = false;
    setHint(copy.drizzle);
  };

  const L = loop((dt) => {
    t += dt; stepT += dt;
    // ---- the table turns; friction is light so a flick keeps it going a while
    const base = step === 'drizzle' ? 1.1 * Math.sign(omega || 1) : step === 'place' ? 0.35 * Math.sign(omega || 1) : 0;
    omega = lerp(omega, base, 1 - Math.exp(-dt * (step === 'done' ? 1.6 : 0.35)));
    const prevSpin = spin;
    spin += omega * dt; spins += Math.abs(spin - prevSpin) / (Math.PI * 2);
    disc.rotation.y = spin;
    const cl = Math.floor(spin * 12 / (Math.PI * 2));
    if (cl !== lastClick) { lastClick = cl; click(clamp(Math.abs(omega) / 8)); }

    // ---- drizzle
    stream.visible = false;
    const h = step === 'drizzle' && D.down ? hitPlate(D.nx, D.ny) : null;
    if (h) {
      const s = SAUCES[sel]; used.add(s.id);
      const c = toCanvas(h.uv);
      // speed of the plate under the nozzle -> thinner line when fast
      const k = D.prev ? clamp(1 - Math.hypot(c[0] - D.prev[0], c[1] - D.prev[1]) / 40) : 1;
      if (D.prev) stroke(D.prev, c, s, k);
      D.prev = c; painted += dt; tex.needsUpdate = true;
      bottle.visible = true;
      world.worldToLocal(hitW.copy(h.point));
      bottle.position.set(hitW.x, damp(bottle.position.y, hitW.y + 0.55, 14, dt), hitW.z);
      bottle.rotation.set(Math.sin(t * 9) * 0.04 * wob, 0, 0.15 + Math.sin(t * 7) * 0.05 * wob);
      bottle.updateMatrixWorld();
      v1.set(0, -0.06, 0); bottle.localToWorld(v1); world.worldToLocal(v1);
      stream.visible = s.kind !== 'rings'; stream.position.copy(v1); stream.scale.set(0.012 + s.w * 0.002, Math.max(0.02, v1.y - hitW.y), 0.012 + s.w * 0.002);
      stream.material.color.set(s.hex);
      D.dripT -= dt; if (D.dripT <= 0) { D.dripT = rand(0.1, 0.22); drip(s.kind === 'rings' ? 1.4 : 1); }
      if (sizzle) sizzle.hp.frequency.setTargetAtTime(2600 + Math.abs(omega) * 300, A.ac.currentTime, 0.05);
    } else {
      D.prev = D.down ? D.prev : null;
      if (D.down && step === 'drizzle') {
        // off the plate: the bottle still follows, nothing lands
        ndc.set(D.nx, D.ny); ray.setFromCamera(ndc, camera);
        const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2);
        if (ray.ray.intersectPlane(pl, hitW)) { world.worldToLocal(hitW); bottle.visible = true; bottle.position.set(hitW.x, hitW.y + 0.55, hitW.z); }
        D.prev = null;
      } else bottle.visible = false;
    }
    if (step === 'drizzle' && painted > 1.2 && chip.classList.contains('off')) showChip(copy.next, toPlace);

    // ---- dumplings drop in and wobble
    dumps.forEach((d) => {
      if (d.y > 0) { d.vy -= dt * 22; d.y = Math.max(0, d.y + d.vy * dt); if (d.y === 0) { d.sqV = -6; plop(); } }
      if (d.delay > 0) { d.delay -= dt; if (d.delay <= 0) { d.hv = reduced ? 1.2 : 2.6; plop(); } }
      d.hv -= dt * 14; d.hop = Math.max(0, d.hop + d.hv * dt); if (d.hop === 0) d.hv = Math.max(0, d.hv);
      d.sqV += (-d.sq * 240 - d.sqV * 12) * dt; d.sq += d.sqV * dt;
      const sq = d.sq * wob;
      d.m.position.set(d.x, 0.05 + d.y + d.hop * 0.15, d.z);
      d.m.scale.set(DS * (1 - sq * 0.4), DS * (1 + sq), DS * (1 - sq * 0.4));
    });

    // ---- camera
    endK = damp(endK, step === 'done' ? 1 : 0, 2.2, dt);
    // plate sits a little high while you work (sauce bar below), and drops low for the end card
    const tz = lerp(0.3, -1.1, endK);
    camera.position.copy(camDir).multiplyScalar(dist * (1 + endK * 0.18)).add(v1.set(0, 0, tz));
    camera.lookAt(0, 0, tz);
    S.render();
  });

  setHint(copy.drizzle);
  S.render();
  // lab/test handle
  root.__dz = { get step() { return step; }, chip, swatches, plateAt(u, v) { const w = new THREE.Vector3((u - 0.5) * 2 * PLATE_R, 0.12, (v - 0.5) * 2 * PLATE_R); disc.localToWorld(w).project(camera); return [(w.x + 1) / 2, (1 - w.y) / 2]; } };
  return {
    start() { L.start(); },
    stop() { L.stop(); D.down = false; sizzleStop(); },
    destroy() { L.stop(); sizzleStop(); A.stopAll(); timers.forEach(clearTimeout); unbind(); dumps.forEach((d) => d.m.material.dispose()); S.dispose(); },
  };
}
