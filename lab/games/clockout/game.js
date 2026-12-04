// Chapter 1 · 16:00 office · CLOCK OUT
// The office clock says 15:40. Drag the minute hand round to 16:00. Time does not want to go faster: the hand lags
// behind your finger, shudders, and creeps back when you let go. Get it to the top: the bell rings and every laptop
// in the office slams shut, back row first.
import { THREE, PAL, stage, neonEnv, chrome, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand } from '../_kit/kit.js';

export const copy = {
  hint: 'Drag the minute hand to 16:00.',
  end1: 'Clocked out.',
  end2: '16:00. Pre-drinks.',
  again: 'Again',
};

const P = PAL.office;
const M0 = 40; // start at 15:40
const STYLE = `
.co-time{position:absolute;left:max(16px,5cqw);top:max(16px,5cqh);pointer-events:none;
  font:400 clamp(12px,3.6cqmin,18px)/1 "Space Mono",monospace;letter-spacing:.1em;color:rgba(246,241,234,.7);font-variant-numeric:tabular-nums}
.co-time b{color:${P.b};font-weight:400}
.mg.co-done .co-time{opacity:0;transition:opacity 1s}
.mg.co-done .mg-end{justify-content:flex-start;padding-top:10cqh}
`;

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-clockout-css', STYLE);
  const S = stage(el, { fov: 30 });
  const { scene, camera, root } = S;
  const A = sfx(sound);
  neonEnv(S, [P.a, P.b, P.c, P.d]);
  const rim = (c, i, p) => { const l = new THREE.DirectionalLight(c, i); l.position.set(...p); scene.add(l); };
  rim(P.a, 1.8, [-6, 3, -4]); rim(P.c, 1.8, [7, 2, -3]); rim('#ffffff', 1.4, [2, 6, 8]);
  scene.add(new THREE.HemisphereLight('#fff6e0', '#14100a', 0.5));

  // ---------- wall clock
  const clock = new THREE.Group(); scene.add(clock);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.09, 20, 96), chrome('#ffffff', { roughness: 0.08 })); clock.add(ring);
  const face = new THREE.Mesh(new THREE.CircleGeometry(1.06, 72), new THREE.MeshPhysicalMaterial({ color: '#0d0c08', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.2, envMapIntensity: 0.15 }));
  face.position.z = -0.02; clock.add(face);
  const tickMat = new THREE.MeshBasicMaterial({ color: '#f6f1ea', toneMapped: false });
  const tickHi = new THREE.MeshBasicMaterial({ color: P.b, toneMapped: false });
  for (let i = 0; i < 60; i++) {
    const h = i % 5 === 0, a = (i / 60) * Math.PI * 2;
    const tk = new THREE.Mesh(new THREE.PlaneGeometry(h ? 0.035 : 0.014, h ? 0.16 : 0.07), i === 0 ? tickHi : tickMat);
    const r = h ? 0.9 : 0.94; tk.position.set(Math.sin(a) * r, Math.cos(a) * r, 0); tk.rotation.z = -a; clock.add(tk);
  }
  const handMat = chrome('#ffffff', { roughness: 0.15 });
  const mkHand = (w, len, mat) => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.03), mat); m.position.y = len / 2 - 0.12; g.add(m); clock.add(g); return g; };
  const hourH = mkHand(0.085, 0.62, handMat); hourH.position.z = 0.03;
  const minH = mkHand(0.05, 0.98, handMat); minH.position.z = 0.06;
  const grip = new THREE.Mesh(new THREE.CircleGeometry(0.07, 24), new THREE.MeshBasicMaterial({ color: P.b, toneMapped: false })); grip.position.set(0, 0.78, 0.02); minH.add(grip);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 24), chrome(P.b)); cap.rotation.x = Math.PI / 2; cap.position.z = 0.09; clock.add(cap);
  // a glow ring at 12 that tells you where to go
  const goal = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 32), new THREE.MeshBasicMaterial({ color: P.b, transparent: true, opacity: 0.6, toneMapped: false }));
  goal.position.set(0, 0.78, 0.07); clock.add(goal);

  // ---------- laptops
  const scrTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 160; const x = c.getContext('2d');
    x.fillStyle = '#10131c'; x.fillRect(0, 0, 256, 160);
    x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, 0, 256, 14);
    for (let r = 0; r < 10; r++) for (let k = 0; k < 6; k++) { x.fillStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.22})`; x.fillRect(8 + k * 41, 22 + r * 13, rand(14, 36), 6); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const bodyMat = chrome('#c9ced8', { roughness: 0.22, iridescence: 0.4 });
  const keyMat = new THREE.MeshStandardMaterial({ color: '#16161b', roughness: 0.6 });
  const baseGeo = new THREE.BoxGeometry(1, 0.05, 0.7), lidGeo = new THREE.BoxGeometry(1, 0.035, 0.7), keyGeo = new THREE.PlaneGeometry(0.86, 0.38), scrGeo = new THREE.PlaneGeometry(0.9, 0.6);
  const SCR = [P.c, P.a, '#7b8cff', P.b, '#ff6fb5', P.c, P.a, '#7b8cff', P.b];
  const laptops = SCR.map((col) => {
    const g = new THREE.Group(); scene.add(g);
    const base = new THREE.Mesh(baseGeo, bodyMat); base.position.y = 0.025; g.add(base);
    const keys = new THREE.Mesh(keyGeo, keyMat); keys.rotation.x = -Math.PI / 2; keys.position.set(0, 0.051, -0.06); g.add(keys);
    const hinge = new THREE.Group(); hinge.position.set(0, 0.05, -0.35); g.add(hinge);
    const lid = new THREE.Mesh(lidGeo, bodyMat); lid.position.set(0, 0.018, 0.35); hinge.add(lid);
    const scr = new THREE.Mesh(scrGeo, new THREE.MeshBasicMaterial({ map: scrTex, color: new THREE.Color(col), toneMapped: false }));
    scr.rotation.x = Math.PI / 2; scr.position.set(0, -0.0005, 0.35); hinge.add(scr);
    const open = -1.9 + rand(-0.12, 0.12);
    return { g, hinge, scr, col: new THREE.Color(col), open, a: open, v: 0, state: 'open', delay: 0, sq: 0, sqV: 0, shut: false };
  });

  // ---------- layout
  let dist = 9, portrait = false;
  const clockPos = new THREE.Vector3();
  S.onResize(() => {
    portrait = S.aspect < 0.9;
    if (portrait) {
      clockPos.set(0, 1.85, -1.2);
      const rows = [[-1.15, 0, 1.15], [-1.15, 0, 1.15]];
      laptops.forEach((l, i) => {
        const r = Math.floor(i / 3), c = i % 3; l.g.visible = i < 6;
        if (i < 6) l.g.position.set(rows[r][c], -1.1 + r * -0.15, -0.3 + r * 1.25);
      });
      dist = S.fitDist(3.9, 5.6);
    } else {
      clockPos.set(0, 1.35, -1.4);
      laptops.forEach((l, i) => {
        l.g.visible = true;
        if (i < 5) l.g.position.set(-2.6 + i * 1.3, -0.95, -0.35); else l.g.position.set(-1.95 + (i - 5) * 1.3, -1.05, 0.9);
      });
      dist = S.fitDist(7.2, 4.6);
    }
    clock.position.copy(clockPos);
  });

  // ---------- sound
  const tickSnd = (k) => { A.noise(0.025, { f: 2600 + k * 1500, q: 6, gain: 0.12 }); A.tone(1200 + k * 900, { dur: 0.03, type: 'square', gain: 0.02, lp: 4000 }); };
  const creak = (v) => A.noise(0.12, { f: 300 + v * 500, q: 12, gain: Math.min(0.14, v * 0.12) });
  const bell = () => { for (let i = 0; i < 16; i++) { A.tone(i % 2 ? 2093 : 1975.5, { dur: 0.09, type: 'triangle', gain: 0.07, when: i * 0.05 }); } A.tone(988, { dur: 1.4, type: 'sine', gain: 0.05, when: 0.8 }); };
  const slam = (k) => { A.noise(0.06, { f: 1800 - k * 80, q: 1.4, gain: 0.3 }); A.tone(160 - k * 6, { dur: 0.08, gain: 0.25, to: 70 }); };
  const whir = () => A.noise(0.5, { f: 300, q: 0.7, gain: 0.08, to: 900 });

  // ---------- state
  const H = hint(root, copy.hint);
  const E = endCard(root, copy.end1, copy.end2, copy.again);
  const timeEl = document.createElement('div'); timeEl.className = 'co-time'; timeEl.setAttribute('aria-hidden', 'true'); root.appendChild(timeEl);
  let mode = 'play', modeT = 0, t = 0, m = M0, target = M0, dragging = false, prevA = 0, lastMin = M0, tension = 0, shake = 0, endY = 0, doneFired = false, creakT = 0;
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const proj = new THREE.Vector3();
  const angleAt = (p) => { // clockwise angle from 12 o'clock, around the projected clock centre
    proj.copy(clock.position).project(camera);
    const cx = (proj.x * 0.5 + 0.5) * p.w, cy = (-proj.y * 0.5 + 0.5) * p.h;
    return Math.atan2(p.x - cx, -(p.y - cy));
  };
  const pad = (n) => String(n).padStart(2, '0');
  const drawTime = () => { const mm = Math.floor(m + 1e-4); timeEl.innerHTML = mm >= 60 ? '<b>16:00</b>' : `15:${pad(mm)}`; };

  const unbind = pointer(root, {
    down(p) {
      if (!L.running) return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      if (mode === 'done') { if (modeT > 1.2) reset(); return; }
      if (mode !== 'play') return;
      dragging = true; prevA = angleAt(p); target = m; H.hide();
    },
    move(p, isDown) {
      if (!dragging || !isDown || mode !== 'play') return;
      const a = angleAt(p); let d = a - prevA; d = Math.atan2(Math.sin(d), Math.cos(d)); prevA = a;
      target = clamp(target + (d / (Math.PI * 2)) * 60, M0 - 2, 61);
      // the finger may only run a few minutes ahead of the hand
      target = Math.min(target, m + 6);
    },
    up() { dragging = false; },
  });

  const reset = () => {
    E.hide(); root.classList.remove('co-done'); mode = 'play'; modeT = 0; m = target = M0; lastMin = M0;
    laptops.forEach((l) => { l.state = 'open'; l.a = l.open; l.v = 0; l.shut = false; l.scr.material.color.copy(l.col); });
    later(() => H.show(), 400);
  };

  const L = loop((dt) => {
    t += dt; modeT += dt;
    const wob = reduced ? 0.2 : 1;
    if (mode === 'play') {
      const prog = clamp((m - M0) / (60 - M0));
      if (dragging) {
        // resistance: the hand follows the finger slowly, slower the closer it gets to four
        const k = lerp(5, 1.6, prog);
        m += (target - m) * (1 - Math.exp(-k * dt));
        tension = damp(tension, Math.max(0, target - m), 12, dt);
      } else {
        // let go and time drags it back
        m = Math.max(M0, m - dt * lerp(0.6, 2.6, prog)); target = m; tension = damp(tension, 0, 8, dt);
      }
      creakT -= dt; if (tension > 0.6 && creakT <= 0) { creakT = 0.16; creak(tension / 6); }
      const mm = Math.floor(m);
      if (mm !== lastMin) { if (mm > lastMin) tickSnd(clamp((mm - M0) / 20)); lastMin = mm; }
      if (m >= 59.75) {
        m = 60; mode = 'ring'; modeT = 0; dragging = false; bell(); shake = 1;
        // back row first, then the front: a wave of lids
        laptops.forEach((l) => { l.delay = 0.35 + (l.g.position.z + 1) * 0.18 + (l.g.position.x + 3) * 0.04 + rand(0, 0.05); l.state = 'wait'; });
      }
    }
    if (mode === 'ring' && modeT > 2.4) {
      mode = 'done'; modeT = 0; root.classList.add('co-done'); E.show();
      if (!doneFired) { doneFired = true; onDone(); }
    }
    drawTime();

    // hands: minute shudders under tension; hour follows
    const shud = Math.sin(t * 61) * Math.min(1, tension / 4) * 0.035 * wob;
    minH.rotation.z = -((m / 60) * Math.PI * 2) + shud;
    hourH.rotation.z = -(((15 + m / 60) % 12) / 12) * Math.PI * 2;
    goal.material.opacity = mode === 'play' ? 0.35 + 0.35 * Math.sin(t * 4) : damp(goal.material.opacity, 0, 6, dt);
    goal.scale.setScalar(1 + (mode === 'play' ? 0.15 * Math.sin(t * 4) : 0));
    shake = Math.max(0, shake - dt * 1.2);
    clock.position.set(clockPos.x + Math.sin(t * 70) * shake * 0.04 * wob, clockPos.y - endY * (portrait ? 1.3 : 1.0), clockPos.z);
    clock.scale.setScalar(1 - endY * 0.2);
    clock.rotation.z = Math.sin(t * 55) * shake * 0.05 * wob;

    // laptops: lids on springs. Slam = big angular kick toward 0, bounce off the base.
    laptops.forEach((l, i) => {
      if (l.state === 'wait') { l.delay -= dt; if (l.delay <= 0) { l.state = 'slam'; l.v = 14; whir(); } }
      if (l.state === 'slam') {
        l.v += 40 * dt; l.a += l.v * dt;
        if (l.a >= 0) { l.a = 0; if (!l.shut) { l.shut = true; slam(i); l.sqV -= 6; } l.v = -l.v * 0.28; if (Math.abs(l.v) < 0.4) { l.v = 0; l.state = 'shut'; } }
      } else if (l.state === 'open') {
        l.a = l.open + Math.sin(t * 1.3 + i) * 0.01;
      }
      l.hinge.rotation.x = l.a;
      if (l.shut) l.scr.material.color.lerp(new THREE.Color('#000000'), 1 - Math.exp(-dt * 10));
      else if (mode === 'play') { const fl = 0.85 + 0.15 * Math.sin(t * (6 + i) + i); l.scr.material.color.copy(l.col).multiplyScalar(fl); }
      l.sqV += (-l.sq * 300 - l.sqV * 16) * dt; l.sq += l.sqV * dt;
      l.g.scale.set(1 - l.sq * 0.3, 1 + l.sq, 1 - l.sq * 0.3);
    });

    endY = damp(endY, mode === 'done' ? 1 : 0, 2.2, dt);
    camera.position.set(0, 0.9 - endY * 0.3, dist);
    camera.lookAt(0, (portrait ? 0.25 : 0.15) + endY * 0.5, 0);
    S.render();
  });

  drawTime();
  S.render();
  return {
    start() { L.start(); if (mode === 'play') later(() => H.show(), 300); },
    stop() { L.stop(); dragging = false; },
    destroy() { L.stop(); A.stopAll(); timers.forEach(clearTimeout); unbind(); S.dispose(); },
  };
}
