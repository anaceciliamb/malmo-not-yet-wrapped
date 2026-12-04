// Chapter 2 · 18:00 Såjja · DUMPLING TOWER
// Chopsticks swing a chrome dumpling over a plate on a turning lazy susan. Tap to let go.
// It lands with real physics (cannon-es): squish, wobble, slide. Ten high, or it topples. Both are art.
// onDone({ art, snapshot, dropped, stacked, height, toppled, bg })
import * as CANNON from 'cannon-es';
import { THREE, PAL, stage, chrome, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand, snapshot } from '../_kit/kit.js';
import { dumplingGeo, dumplingMat, makeChopsticks, makeSusan, TINTS } from '../_kit/sajja.js';
import { pearlEnv, pearlLights, bandEnv, renderObjs, encode, fadeTable, dimLacquer } from '../_kit/pearl.js';

export const copy = {
  drop: 'Tap to drop.',
  higher: 'Higher.',
  steady: 'Steady.',
  last: 'Last one.',
  win: 'Tower.',
  lose: 'Timber.',
  end2: 'Såjja. 18:00.',
  again: 'Again',
};

const P = PAL.sajja;
const MAX = 10;
const SC = 0.5;            // dumpling scale: ~1.1 wide, 0.8 tall
const COM = 0.24;          // body origin above the dumpling's base
const TOPY = 0.56;         // body origin -> top of the knot
const PLATE_Y = 0.12;      // plate surface
const TABLE_Y = -0.24;
const STYLE = `
.st-count{position:absolute;left:max(16px,5cqw);top:max(16px,5cqh);pointer-events:none;font:400 clamp(11px,3cqmin,13px)/1 "Space Mono",monospace;
  letter-spacing:.14em;color:rgba(246,241,234,.65);transition:opacity .6s}
.st-count b{font-weight:700;color:#f6f1ea}
.mg.st-done .st-count{opacity:0}
.mg.st-done .mg-end{justify-content:flex-start;padding-top:9cqh}
`;

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-stack-css', STYLE);
  const S = stage(el, { fov: 30, exposure: 1.0 });
  const { scene, camera, root } = S;
  const A = sfx(sound);
  pearlEnv(S);
  pearlLights(scene);
  const warm = new THREE.PointLight(P.b, 3, 9, 1.6); warm.position.set(-2.2, 2.5, 2); scene.add(warm);
  const pink = new THREE.PointLight(P.d, 2.5, 9, 1.6); pink.position.set(2.4, 1.2, 1.6); scene.add(pink);

  // ---------- table (fixed) + turning world (susan, plate, dumplings)
  const table = fadeTable(9); table.position.y = TABLE_Y; scene.add(table);
  const world = new THREE.Group(); scene.add(world);
  const susan = makeSusan({ chrome, radius: 2.05 }); world.add(susan.group); dimLacquer(susan.group, 0.3);
  const plateMat = new THREE.MeshPhysicalMaterial({ color: '#f6efe6', roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.6 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 0.9, 0.06, 72), plateMat); plate.position.y = 0.09; susan.disc.add(plate);
  const plateRim = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.022, 10, 96), chrome('#ffd9a0', { roughness: 0.1 })); plateRim.rotation.x = Math.PI / 2; plateRim.position.y = PLATE_Y; susan.disc.add(plateRim);

  // ---------- physics
  const W = new CANNON.World({ gravity: new CANNON.Vec3(0, -13, 0) });
  W.broadphase = new CANNON.SAPBroadphase(W);
  W.solver.iterations = 24; W.allowSleep = true;
  const mDump = new CANNON.Material('dump'), mPlate = new CANNON.Material('plate'), mTable = new CANNON.Material('table');
  W.addContactMaterial(new CANNON.ContactMaterial(mDump, mDump, { friction: 1.0, restitution: 0.0, contactEquationRelaxation: 4 }));
  W.addContactMaterial(new CANNON.ContactMaterial(mDump, mPlate, { friction: 0.55, restitution: 0.1, contactEquationRelaxation: 4 }));
  W.addContactMaterial(new CANNON.ContactMaterial(mDump, mTable, { friction: 0.4, restitution: 0.2 }));
  const base = new CANNON.Body({ mass: 0, material: mPlate });
  base.addShape(new CANNON.Cylinder(2.05, 2.0, 0.12, 32), new CANNON.Vec3(0, 0, 0));
  base.addShape(new CANNON.Cylinder(1.02, 0.9, 0.06, 32), new CANNON.Vec3(0, 0.09, 0));
  W.addBody(base);
  const floor = new CANNON.Body({ mass: 0, material: mTable, shape: new CANNON.Plane() });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0); floor.position.y = TABLE_Y; W.addBody(floor);
  const shapeSet = [
    [new CANNON.Cylinder(0.5, 0.44, 0.36, 16), 0.18 - COM],
    [new CANNON.Cylinder(0.34, 0.5, 0.3, 14), 0.51 - COM],
    [new CANNON.Cylinder(0.3, 0.34, 0.14, 12), 0.73 - COM],
  ];

  // ---------- dumplings
  const dGeo = dumplingGeo(); dGeo.scale(SC, SC, SC);
  const mats = TINTS.map((t) => dumplingMat(t));
  const dumps = [];
  let tintI = Math.floor(rand(0, TINTS.length));
  const makeDump = () => {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(dGeo, mats[tintI++ % mats.length]); mesh.position.y = -COM; g.add(mesh);
    return { g, mesh, body: null, sq: 0, sqV: 0, landed: false, landT: 0, lastHit: 0, yaw: rand(0, 6.28) };
  };

  // ---------- chopsticks rig (does not turn with the susan)
  const rig = new THREE.Group(); scene.add(rig);
  const chop = makeChopsticks({ len: 2.6 }); chop.g.rotation.set(-0.12, 0, 0.32); rig.add(chop.g);
  let held = null;
  const RIG = { x: 0, y: 3, vx: 0, open: 0, lift: 1, squeeze: 0 };

  // ---------- state
  let step = 'play', phase = 'arrive', stepT = 0, t = 0, phaseT = 0, swingT = rand(0, 6), dropped = 0, bestH = PLATE_Y, toppled = false, toppleT = 0;
  let spin = 0, spinV = 0.22, shake = 0, endK = 0, doneFired = false, artBg = P.a;
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const H = hint(root, '');
  const setHint = (txt) => { H.hide(); if (txt) later(() => { if (step !== 'play') return; H.el.firstChild.textContent = txt; H.show(); }, 220); };
  const E = endCard(root, copy.win, copy.end2, copy.again);
  const counter = document.createElement('div'); counter.className = 'st-count'; root.appendChild(counter);
  const setCount = () => { counter.innerHTML = `<b>${String(dropped).padStart(2, '0')}</b> / ${MAX}`; };
  setCount();

  // ---------- sound
  const squish = (k) => { A.noise(0.14, { f: 420 + k * 120, q: 0.9, type: 'lowpass', gain: Math.min(0.32, 0.08 + k * 0.05), to: 160 }); A.tone(170 + rand(-20, 20), { dur: 0.16, gain: Math.min(0.2, 0.05 + k * 0.03), to: 80 }); };
  const clink = (k) => { const f = rand(2300, 2700); A.tone(f, { dur: 0.5, type: 'triangle', gain: Math.min(0.08, 0.02 + k * 0.012) }); A.tone(f * 1.51, { dur: 0.32, gain: Math.min(0.04, 0.01 + k * 0.006) }); };
  const clack = () => { A.tone(2400, { dur: 0.04, type: 'square', gain: 0.03, lp: 5000 }); A.tone(3100, { dur: 0.03, type: 'square', gain: 0.02, when: 0.03, lp: 5000 }); };
  const creak = () => A.tone(rand(90, 120), { dur: 0.35, type: 'sawtooth', gain: 0.035, to: 70, lp: 600 });
  const wah = () => { A.tone(330, { dur: 0.9, type: 'sawtooth', gain: 0.05, to: 110, lp: 900 }); A.tone(247, { dur: 1.1, type: 'triangle', gain: 0.06, to: 82, when: 0.12 }); };
  const chime = () => [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => A.tone(f, { dur: 1.2, type: 'triangle', gain: 0.06, when: i * 0.07 }));

  // ---------- helpers
  const v3 = new THREE.Vector3(), q3 = new THREE.Quaternion(), up = new THREE.Vector3();
  const topOf = (d) => { const b = d.body; q3.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); up.set(0, TOPY, 0).applyQuaternion(q3); return b.position.y + up.y; };
  const towerH = () => dumps.reduce((m, d) => (d.landed ? Math.max(m, topOf(d)) : m), PLATE_Y);
  const fallen = () => dumps.filter((d) => d.body && d.body.position.y < TABLE_Y + 0.6 && Math.hypot(d.body.position.x, d.body.position.z) > 1.9).length;
  const swingA = () => Math.min(1.05, 0.42 + dropped * 0.07);
  const swingW = () => (2 * Math.PI) / Math.max(1.5, 2.5 - dropped * 0.08);
  const holdY = () => Math.max(bestH, PLATE_Y) + 1.45;

  const arrive = () => {
    if (dropped >= MAX) return;
    held = makeDump(); held.g.rotation.y = held.yaw; rig.add(held.g);
    phase = 'arrive'; phaseT = 0; RIG.lift = 1; RIG.open = 0;
  };
  const release = () => {
    if (!held) return;
    const d = held; held = null;
    d.g.getWorldPosition(v3);
    world.attach(d.g); // keeps its world transform, now in the turning frame
    const body = new CANNON.Body({ mass: 1, material: mDump, linearDamping: 0.04, angularDamping: 0.5, sleepSpeedLimit: 0.06, sleepTimeLimit: 0.8 });
    shapeSet.forEach(([sh, y]) => body.addShape(sh, new CANNON.Vec3(0, y, 0)));
    const lp = world.worldToLocal(v3.clone());
    body.position.set(lp.x, lp.y, lp.z);
    body.quaternion.set(d.g.quaternion.x, d.g.quaternion.y, d.g.quaternion.z, d.g.quaternion.w);
    // a quarter of the swing carries into the drop; rotate it into the turning frame
    const vx = RIG.vx * 0.08, c = Math.cos(-spin), s = Math.sin(-spin);
    body.velocity.set(vx * c, -0.6, -vx * s);
    body.angularVelocity.set(rand(-0.4, 0.4), rand(-1.5, 1.5), rand(-0.4, 0.4));
    body.addEventListener('collide', (e) => {
      const k = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (t - d.lastHit < 0.09 || k < 0.35) return; d.lastHit = t;
      if (!d.landed) {
        d.landed = true; d.landT = t; if (dropped >= 4 && step === 'play') creak();
        // dough is a bit sticky: a near-centred landing settles into the knot below
        const o = e.body;
        if (o.mass > 0 && o.position.y < body.position.y - 0.4) {
          const dx = o.position.x - body.position.x, dz = o.position.z - body.position.z;
          if (Math.hypot(dx, dz) < 0.26) { body.velocity.x += dx * 4; body.velocity.z += dz * 4; d.nest = true; }
        }
      }
      d.sqV += Math.min(9, k * 2.2);
      squish(k);
      if (e.body === base || e.body === floor) clink(k);
      if (!reduced) shake = Math.max(shake, Math.min(0.06, k * 0.01));
    });
    W.addBody(body); d.body = body; dumps.push(d);
    dropped++; setCount();
    phase = 'away'; phaseT = 0; RIG.open = 1; clack();
    H.hide();
  };

  const finish = (win) => {
    if (step !== 'play') return;
    step = 'done'; stepT = 0; phase = 'off'; RIG.lift = 1;
    if (held) { rig.remove(held.g); held = null; }
    root.querySelector('.mg-end .l1>span').textContent = win ? copy.win : copy.lose;
    root.classList.add('st-done'); H.hide();
    if (win) chime(); else wah();
    later(() => {
      if (step !== 'done') return;
      E.show();
      if (doneFired) return; doneFired = true;
      const objs = [...dumps.filter((d) => Math.hypot(d.body.position.x, d.body.position.z) < 4.2).map((d) => d.g), susan.disc];
      let shot = '', art = '';
      try { shot = snapshot(S, objs, { dir: [0, 0.35, 1], pad: 1.1 }); } catch (_) { /* noop */ }
      try { art = drawArt(objs); } catch (_) { /* noop */ }
      onDone({ art, snapshot: shot, dropped, stacked: stackedCount(), height: +(Math.max(0, towerH() - PLATE_Y)).toFixed(2), toppled, bg: artBg });
    }, 1100);
  };
  const stackedCount = () => dumps.filter((d) => d.body && d.body.position.y > PLATE_Y + COM + 0.35).length + (dumps.some((d) => d.body && Math.abs(d.body.position.y - (PLATE_Y + COM)) < 0.2) ? 1 : 0);

  // ---------- art: side view, chrome reflecting one flat colour, on that colour
  let artEnv = null;
  const drawArt = (objs) => {
    artBg = toppled ? P.d : P.a;
    artEnv = artEnv || bandEnv(S, artBg);
    const pd = plateRim.visible; susan.group.children.forEach((c) => { if (c !== susan.disc) c.visible = false; });
    // pure chrome for the print: no tint, less rainbow, so it mirrors the flat colour
    const saved = mats.map((m) => [m.color.getHex(), m.iridescence, m.roughness]);
    mats.forEach((m) => { m.color.set('#ffffff'); m.iridescence = 0.35; m.roughness = 0.08; });
    const r = renderObjs(S, objs, { size: 512, dir: toppled ? [0, 0.75, 0.66] : [0, 0.1, 1], pad: 1.16, env: artEnv, exposure: 1.0 });
    mats.forEach((m, i) => { m.color.setHex(saved[i][0]); m.iridescence = saved[i][1]; m.roughness = saved[i][2]; });
    susan.group.children.forEach((c) => (c.visible = true)); plateRim.visible = pd;
    const out = document.createElement('canvas'); out.width = out.height = 512;
    const x = out.getContext('2d');
    // a hard offset shadow in ink, then the chrome
    const sh = document.createElement('canvas'); sh.width = sh.height = 512; const sx = sh.getContext('2d');
    sx.drawImage(r.canvas, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = '#07060d'; sx.fillRect(0, 0, 512, 512);
    x.fillStyle = artBg; x.fillRect(0, 0, 512, 512);
    x.drawImage(sh, 12, 12);
    x.drawImage(r.canvas, 0, 0);
    return encode(out, 150000);
  };

  // ---------- input
  const unbind = pointer(root, {
    down() {
      if (!L.running) return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      if (step === 'done') { if (stepT > 1.6) reset(); return; }
      if (phase === 'ready') { phase = 'squeeze'; phaseT = 0; }
    },
    up() { if (phase === 'squeeze') release(); },
  });

  const reset = () => {
    E.hide(); root.classList.remove('st-done'); timers.forEach(clearTimeout); timers.clear();
    dumps.splice(0).forEach((d) => { W.removeBody(d.body); world.remove(d.g); });
    if (held) { rig.remove(held.g); held = null; }
    step = 'play'; stepT = 0; dropped = 0; bestH = PLATE_Y; toppled = false; toppleT = 0; doneFired = false; endK = 0;
    setCount(); arrive(); setHint(copy.drop);
  };

  // ---------- layout
  let portrait = false;
  S.onResize(() => { portrait = S.aspect < 0.9; });
  const camDir = new THREE.Vector3(0, 0.3, 1).normalize();
  const look = new THREE.Vector3(0, 1, 0);
  let camD = 10;

  const L = loop((dt) => {
    t += dt; stepT += dt; phaseT += dt;

    // ---- turning susan (visual frame; physics lives in this frame)
    spinV = damp(spinV, step === 'done' ? 0.12 : 0.22, 1, dt);
    spin += spinV * dt; world.rotation.y = spin;

    // ---- chopsticks: swing, squeeze, let go, fetch another
    swingT += dt * swingW();
    const A0 = swingA();
    const tx = Math.sin(swingT) * A0;
    RIG.vx = Math.cos(swingT) * A0 * swingW();
    if (phase === 'arrive') { RIG.lift = damp(RIG.lift, 0, 6, dt); if (phaseT > 0.7) { phase = 'ready'; phaseT = 0; } }
    else if (phase === 'away') { RIG.lift = damp(RIG.lift, 1, 3.5, dt); if (phaseT > 0.9) arrive(); }
    else if (phase === 'off') RIG.lift = damp(RIG.lift, 3, 2, dt);
    RIG.open = damp(RIG.open, phase === 'away' || phase === 'off' ? 1 : 0, 14, dt);
    RIG.squeeze = damp(RIG.squeeze, phase === 'squeeze' ? 1 : 0, 18, dt);
    chop.open(RIG.open - RIG.squeeze * 0.15);
    RIG.x = tx; RIG.y = damp(RIG.y, holdY(), 3, dt);
    const jit = phase === 'squeeze' && !reduced ? Math.sin(t * 70) * 0.012 : 0;
    rig.position.set(RIG.x + jit, RIG.y + RIG.lift * 3.2, 0);
    rig.rotation.z = -RIG.vx * 0.05;
    if (held) {
      held.mesh.scale.set(1 + RIG.squeeze * 0.06, 1 - RIG.squeeze * 0.08, 1 + RIG.squeeze * 0.06);
      // the knot sits in the tips
      held.g.position.y = -(0.8 - COM) - 0.02;
      held.g.rotation.z = Math.sin(t * 2.3) * 0.05 - RIG.vx * 0.04;
    }
    chop.g.position.set(0.0, -0.05, 0);

    // ---- physics
    W.step(1 / 120, dt, 6);
    dumps.forEach((d) => {
      const b = d.body;
      d.g.position.set(b.position.x, b.position.y, b.position.z);
      d.g.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      d.sqV += (-d.sq * 320 - d.sqV * 13) * dt; d.sq += d.sqV * dt;
      const q = clamp(d.sq * 0.05, -0.25, 0.3);
      d.mesh.scale.set(1 + q * 0.6, 1 - q, 1 + q * 0.6);
    });

    // ---- judge: height, collapse, fallers
    if (step === 'play') {
      const Hn = towerH();
      const last = dumps[dumps.length - 1];
      const settled = last && last.landed && t - last.landT > 0.8 && last.body.velocity.length() < 0.25;
      if (settled && Hn > bestH) {
        bestH = Hn;
        if (dropped === 1) setHint(copy.higher);
        else if (dropped === 5) setHint(copy.steady);
        else if (dropped === MAX - 1) setHint(copy.last);
      }
      if (!toppled && (Hn < bestH - 0.35 || fallen() >= 2)) { toppled = true; toppleT = 0; shake = reduced ? 0 : 0.12; phase = 'off'; RIG.open = 1; if (held) { rig.remove(held.g); held = null; } }
      if (toppled) { toppleT += dt; if (toppleT > 2.2) finish(false); }
      else if (dropped >= MAX && settled) finish(true);
    }

    // ---- camera: rises with the tower; pulls back for the end
    const Hc = toppled ? Math.max(1.2, towerH()) : Math.max(bestH, towerH());
    endK = damp(endK, step === 'done' ? 1 : 0, 2, dt);
    const fh = Math.max(3.4, Hc + (step === 'done' ? 1.4 : 2.4)), fw = (portrait ? 4.4 : 5.6) * (toppled ? 1.35 : 1);
    camD = damp(camD, S.fitDist(fw, fh) * (1 + endK * 0.12), 2.2, dt);
    look.y = damp(look.y, Math.max(0.6, Hc * 0.5 + (step === 'done' ? 0.25 : 0.55)) + endK * fh * (portrait ? 0.22 : 0.2), 2.2, dt);
    const el = lerp(0.3, 0.16, endK);
    camDir.set(Math.sin(endK * 0.35) * 0.4, el, 1).normalize();
    shake = Math.max(0, shake - dt * 0.25);
    camera.position.copy(camDir).multiplyScalar(camD).add(look);
    if (shake > 0) camera.position.add(v3.set(rand(-1, 1) * shake, rand(-1, 1) * shake, 0));
    camera.lookAt(look);
    S.render();
  });

  arrive();
  S.render();
  root.__st = { get phase() { return phase; }, get step() { return step; }, get dropped() { return dropped; }, get bestH() { return bestH; }, get toppled() { return toppled; }, dumps, rig, W, towerH, art: () => drawArt([...dumps.map((d) => d.g), susan.disc]) };
  return {
    start() { L.start(); if (step === 'play' && dropped === 0) setHint(copy.drop); },
    stop() { L.stop(); },
    destroy() { L.stop(); A.stopAll(); timers.forEach(clearTimeout); unbind(); mats.forEach((m) => m.dispose()); dGeo.dispose(); S.dispose(); },
  };
}
