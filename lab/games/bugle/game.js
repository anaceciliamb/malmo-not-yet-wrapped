// Chapter 1 · 16:00 office · BUGLE AT FOUR
// The office clock runs up to 16:00. Hold to fill your lungs (the bugle swells), let go as the second hand hits 12.
// Early or late: a raspberry. Hold too long: you run out of lungs. Miss 16:00 and the clock rewinds for another go,
// with a slightly bigger window each time. On time: the call sounds, pre-drinks are open.
import { THREE, PAL, stage, neonEnv, brass, cloth, makeGlove, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand, mf } from '../_kit/kit.js';

export const copy = {
  hint: 'Hold. Let go at 16:00.',
  end1: 'Pre-drinks.',
  end2: '16:00. Office.',
  again: 'Again',
};

const P = PAL.office;
const CALL = [[67, 0.13], [72, 0.13], [76, 0.13], [79, 0.42], [76, 0.15], [79, 0.7]];
const START = -9;          // seconds before 16:00:00 when the clock (re)starts
const FILL = 1.7;          // seconds to fill your lungs
const STYLE = `
.bg-clock{position:absolute;left:50%;top:46%;width:min(88cqw,78cqh);aspect-ratio:1;transform:translate(-50%,-50%);pointer-events:none;overflow:visible}
.bg-clock .face{fill:none;stroke:rgba(246,241,234,.16);stroke-width:.6}
.bg-clock .tk{stroke:rgba(246,241,234,.22);stroke-width:.6}
.bg-clock .tk.h{stroke:rgba(246,241,234,.5);stroke-width:1.4}
.bg-clock .tk.twelve{stroke:${P.b};stroke-width:2.4}
.bg-clock .hh{stroke:rgba(246,241,234,.55);stroke-width:3;stroke-linecap:round}
.bg-clock .mh{stroke:rgba(246,241,234,.55);stroke-width:2;stroke-linecap:round}
.bg-clock .sh{stroke:${P.b};stroke-width:1;stroke-linecap:round}
.bg-clock .hub{fill:${P.b}}
.bg-clock .win{fill:none;stroke:${P.b};stroke-opacity:.35;stroke-width:5;transition:stroke-dasharray .5s cubic-bezier(.34,1.56,.64,1)}
.bg-clock.flash .face{stroke:${P.b};stroke-width:2;transition:none}
.bg-time{position:absolute;left:max(16px,5cqw);top:max(16px,5cqh);pointer-events:none;
  font:400 clamp(12px,3.6cqmin,18px)/1 "Space Mono",monospace;letter-spacing:.1em;color:rgba(246,241,234,.7);font-variant-numeric:tabular-nums}
.bg-time b{color:${P.b};font-weight:400}
.mg.bg-done .bg-clock,.mg.bg-done .bg-time{opacity:0;transition:opacity 1s}
.mg.bg-done .mg-end{justify-content:flex-start;padding-top:12cqh}
`;

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-bugle2-css', STYLE);
  const S = stage(el, { fov: 30 });
  const { scene, camera, root } = S;
  const A = sfx(sound);
  neonEnv(S, [P.a, P.b, P.c, P.d]);
  const rim = (c, i, p) => { const l = new THREE.DirectionalLight(c, i); l.position.set(...p); scene.add(l); };
  rim(P.a, 2.2, [-6, 3, -4]); rim(P.c, 2.0, [7, 2, -3]); rim(P.e, 1.6, [0, -6, 3]); rim('#ffffff', 1.0, [2, 5, 8]);

  // ---------- office clock (SVG, behind the canvas) + digital readout
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '-100 -100 200 200'); svg.setAttribute('class', 'bg-clock'); svg.setAttribute('aria-hidden', 'true');
  let ticks = '';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, h = i % 5 === 0, r0 = h ? 80 : 86;
    ticks += `<line class="tk${h ? ' h' : ''}${i === 0 ? ' twelve' : ''}" x1="${(Math.sin(a) * r0).toFixed(2)}" y1="${(-Math.cos(a) * r0).toFixed(2)}" x2="${(Math.sin(a) * 92).toFixed(2)}" y2="${(-Math.cos(a) * 92).toFixed(2)}"/>`;
  }
  svg.innerHTML = `<circle class="face" r="96"/><circle class="win" r="89" transform="rotate(-90)"/>${ticks}
    <line class="hh" x1="0" y1="8" x2="0" y2="-46"/><line class="mh" x1="0" y1="10" x2="0" y2="-70"/><line class="sh" x1="0" y1="16" x2="0" y2="-88"/><circle class="hub" r="2.6"/>`;
  root.prepend(svg);
  const [hh, mh, sh] = ['.hh', '.mh', '.sh'].map((q) => svg.querySelector(q));
  const winArc = svg.querySelector('.win');
  const timeEl = document.createElement('div'); timeEl.className = 'bg-time'; timeEl.setAttribute('aria-hidden', 'true'); root.appendChild(timeEl);
  const C = 2 * Math.PI * 89;
  const setWin = (w) => { const len = (w / 60) * C; winArc.setAttribute('stroke-dasharray', `${len.toFixed(2)} ${(C - 2 * len).toFixed(2)} ${len.toFixed(2)} 0`); };
  const pad = (n) => String(n).padStart(2, '0');
  const drawClock = (s) => {
    const sec = 50 + 10 + s; // seconds past 15:59:00 (s=0 -> 60)
    const secA = sec * 6, minA = (59 + sec / 60) * 6, hrA = (3 + (59 + sec / 60) / 60) * 30;
    sh.setAttribute('transform', `rotate(${secA.toFixed(2)})`); mh.setAttribute('transform', `rotate(${minA.toFixed(2)})`); hh.setAttribute('transform', `rotate(${hrA.toFixed(2)})`);
    const total = Math.floor(15 * 3600 + 59 * 60 + sec);
    const H = Math.floor(total / 3600), M = Math.floor((total % 3600) / 60), Sx = total % 60;
    timeEl.innerHTML = H >= 16 ? `<b>${pad(H)}:${pad(M)}:${pad(Sx)}</b>` : `${pad(H)}:${pad(M)}:${pad(Sx)}`;
  };

  // ---------- bugle (v1 model)
  const V = (x, y) => new THREE.Vector2(x, y);
  const br = brass(), br2 = br.clone(); br2.side = THREE.DoubleSide;
  const bugle = new THREE.Group(); scene.add(bugle);
  const inner = new THREE.Group(); inner.position.set(-0.05, -0.4, 0); bugle.add(inner);
  const path = new THREE.CatmullRomCurve3([
    [-1.22, 0, 0], [0.7, 0, 0.02], [1.04, 0.05, 0.05], [1.16, 0.2, 0.06], [1.02, 0.36, 0.05], [0.62, 0.4, 0.04], [-0.8, 0.4, 0.04],
    [-1.13, 0.45, 0.03], [-1.24, 0.6, 0.02], [-1.1, 0.76, 0.01], [-0.76, 0.8, 0], [0.32, 0.8, 0],
  ].map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
  inner.add(new THREE.Mesh(new THREE.TubeGeometry(path, 220, 0.046, 16, false), br));
  const bellPts = []; for (let i = 0; i <= 28; i++) { const y = (i / 28) * 0.9; bellPts.push(V(0.046 + 0.38 * Math.pow(y / 0.9, 3.4), y)); }
  const bellPivot = new THREE.Group(); bellPivot.position.set(0.3, 0.8, 0); inner.add(bellPivot);
  const bell = new THREE.Mesh(new THREE.LatheGeometry(bellPts, 56), br2); bell.rotation.z = -Math.PI / 2; bellPivot.add(bell);
  const bellRim = new THREE.Mesh(new THREE.TorusGeometry(0.426, 0.02, 10, 56), br); bellRim.rotation.y = Math.PI / 2; bellRim.position.set(0.9, 0, 0); bellPivot.add(bellRim);
  const mpPts = [[0.046, 0], [0.05, 0.14], [0.062, 0.2], [0.09, 0.25], [0.095, 0.27], [0.07, 0.275], [0.04, 0.26]].map(([x, y]) => V(x, y));
  const mouth = new THREE.Mesh(new THREE.LatheGeometry(mpPts, 32), br2); mouth.rotation.z = Math.PI / 2; mouth.position.set(-1.22, 0, 0); inner.add(mouth);
  const ferGeo = new THREE.TorusGeometry(0.058, 0.016, 8, 24);
  [0.12, 0.42, 0.62, 0.88].forEach((u) => { const f = new THREE.Mesh(ferGeo, br); f.position.copy(path.getPointAt(u)); f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), path.getTangentAt(u)); inner.add(f); });
  const bellMouth = new THREE.Object3D(); bellMouth.position.set(0.95, 0, 0); bellPivot.add(bellMouth);
  const cordMat = new THREE.MeshStandardMaterial({ color: P.d, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.8 });
  inner.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.7, -0.02, 0.05], [-0.45, -0.32, 0.1], [-0.1, -0.42, 0.12], [0.3, -0.3, 0.1], [0.55, -0.02, 0.05]].map((p) => new THREE.Vector3(...p))), 60, 0.018, 8, false), cordMat));
  const tassel = new THREE.Group(); tassel.position.set(-0.1, -0.42, 0.12); inner.add(tassel);
  tassel.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), cordMat));
  const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 18, 1, true), new THREE.MeshStandardMaterial({ color: P.d, roughness: 0.8, side: THREE.DoubleSide }));
  skirt.position.y = -0.16; tassel.add(skirt);

  // white glove holding the lower tube
  const glove = makeGlove(1, cloth());
  glove.g.scale.setScalar(0.78); glove.g.position.set(-0.42, -0.27, -0.1); glove.g.rotation.set(0.25, 0, 0.12);
  glove.pose('grip'); inner.add(glove.g);

  // sound rings out of the bell
  const ringGeo = new THREE.TorusGeometry(0.42, 0.014, 6, 56);
  const rings = Array.from({ length: 8 }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: P.b, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    m.visible = false; scene.add(m); return { m, life: 0, dir: new THREE.Vector3(), s: 1 };
  });
  const tmpQ = new THREE.Quaternion();
  const emit = (col = P.b, s = 1) => {
    if (reduced) return;
    const r = rings.find((x) => x.life <= 0) || rings.reduce((a, b) => (a.life < b.life ? a : b));
    bellMouth.getWorldPosition(r.m.position);
    bugle.getWorldQuaternion(tmpQ); r.dir.set(1, 0, 0).applyQuaternion(tmpQ);
    r.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), r.dir);
    r.m.material.color.set(col); r.life = 1; r.s = s; r.m.visible = true;
  };

  // ---------- layout
  let portrait = false, baseRot = 0, dist = 8;
  S.onResize(() => {
    portrait = S.aspect < 0.9;
    baseRot = portrait ? 0.55 : 0.12;
    dist = portrait ? S.fitDist(3.1, 3.6) : S.fitDist(4.4, 3.3);
  });

  // ---------- sound
  const raspberry = (fromMidi, d = 0.6) => {
    if (!A.on) return; const ac = A.ac, t = ac.currentTime;
    const o = ac.createOscillator(), am = ac.createOscillator(), amg = ac.createGain(), g = ac.createGain(), lp = ac.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(mf(fromMidi || 55) * 0.5, t); o.frequency.exponentialRampToValueAtTime(48, t + d);
    am.type = 'square'; am.frequency.setValueAtTime(26, t); am.frequency.linearRampToValueAtTime(14, t + d);
    amg.gain.value = 0.07; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.11, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.1);
    am.connect(amg).connect(g.gain);
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(220, t + d);
    o.connect(lp).connect(g).connect(A.out); [o, am].forEach((x) => { x.start(t); x.stop(t + d + 0.15); });
    A.noise(0.35, { f: 500, q: 0.6, gain: 0.05, type: 'lowpass' });
  };
  const brassNote = (t, f, dur, g = 0.12) => {
    const ac = A.ac;
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain();
    o1.type = o2.type = 'sawtooth'; o1.frequency.value = f; o2.frequency.value = f * 1.004;
    lfo.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.007, t + Math.max(0.05, dur * 0.7));
    lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2.5;
    lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(f * 6, t + 0.04); lp.frequency.setTargetAtTime(f * 3.2, t + 0.06, 0.12);
    const e = ac.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + 0.025);
    e.gain.setValueAtTime(g * 0.85, t + dur * 0.75); e.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.09);
    o1.connect(lp); o2.connect(lp); lp.connect(e).connect(A.out);
    [o1, o2, lfo].forEach((o) => { o.start(t); o.stop(t + dur + 0.15); });
    A.track([o1, o2, lfo], t - ac.currentTime + dur);
  };

  // inhale: breathy noise sweeping up while you hold
  let inh = null;
  const inhaleStart = () => {
    if (!A.on) return; const ac = A.ac, t = ac.currentTime;
    const n = ac.createBufferSource(); n.buffer = A.noiseBuf(); n.loop = true;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4; bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(2600, t + FILL);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.15); g.gain.linearRampToValueAtTime(0.05, t + FILL);
    n.connect(bp).connect(g).connect(A.out); n.start(t); inh = { n, g };
  };
  const inhaleStop = () => { if (!inh) return; const x = inh; inh = null; const t = A.ac.currentTime; x.g.gain.cancelScheduledValues(t); x.g.gain.setTargetAtTime(0.0001, t, 0.03); x.n.stop(t + 0.3); };
  const tick = (k) => { A.noise(0.02, { f: 3200, q: 6, gain: 0.05 + k * 0.1 }); A.tone(1800, { dur: 0.02, type: 'square', gain: 0.01 + k * 0.02, lp: 4000 }); };
  const rewindSnd = () => { A.tone(900, { dur: 0.6, type: 'sawtooth', gain: 0.04, to: 180, lp: 2000 }); A.noise(0.6, { f: 2500, q: 2, gain: 0.05, to: 600 }); };
  const cough = () => { [0, 0.16, 0.3].forEach((w) => A.noise(0.1, { f: 700, q: 1.2, gain: 0.25, when: w, type: 'lowpass' })); };

  // ---------- state
  const H = hint(root, copy.hint);
  const E = endCard(root, copy.end1, copy.end2, copy.again);
  let mode = 'run', modeT = 0, t = 0, s = START, b = 0, hold = false, full = 0, fails = 0, win = 0.4, lastSec = Math.floor(START);
  let kick = 0, droop = 0, droopV = 0, shake = 0, lift = 0, press = 0, endY = 0, doneFired = false, rwFrom = 0;
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  setWin(win); drawClock(s);

  const fail = (kind) => {
    hold = false; inhaleStop(); fails++;
    win = Math.min(0.9, 0.4 + fails * 0.12); setWin(win);
    if (kind === 'cough') { cough(); shake = 1; droopV = -4; }
    else { raspberry(kind === 'weak' ? 50 : 62, kind === 'weak' ? 0.35 : 0.7); droopV = kind === 'weak' ? -3 : -6; }
    b = 0; kick = 0;
  };
  const winNow = () => {
    mode = 'win'; modeT = 0; hold = false; inhaleStop(); H.hide();
    svg.classList.add('flash'); later(() => svg.classList.remove('flash'), 140);
    const ac = A.on ? A.ac : null, t0 = ac ? ac.currentTime + 0.03 : 0;
    let tt = 0;
    CALL.forEach(([m, d]) => {
      if (ac) brassNote(t0 + tt, mf(m), d);
      later(() => { kick = 1; emit(m === 79 ? P.b : P.c, 1.2); }, tt * 1000 + 30);
      tt += d + 0.05;
    });
    later(() => {
      mode = 'done'; modeT = 0; root.classList.add('bg-done'); E.show();
      if (!doneFired) { doneFired = true; onDone(); }
    }, tt * 1000 + 350);
  };

  const unbind = pointer(root, {
    down() {
      if (!L.running) return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      if (mode === 'done') { if (modeT > 1.2) reset(); return; }
      if (mode !== 'run' || hold) return;
      hold = true; b = 0; full = 0; press = 1; H.hide(); inhaleStart();
    },
    up() {
      if (!hold) return;
      if (Math.abs(s) <= win && b >= 0.4) winNow();
      else fail(b < 0.4 ? 'weak' : 'time');
    },
  });

  const reset = () => {
    E.hide(); root.classList.remove('bg-done'); mode = 'run'; modeT = 0; s = START; fails = 0; win = 0.4; setWin(win); b = 0;
    later(() => H.show(), 500);
  };

  // ---------- frame
  const L = loop((dt) => {
    t += dt; modeT += dt;
    if (mode === 'run') {
      s += dt;
      const sec = Math.floor(s);
      if (sec !== lastSec) { lastSec = sec; if (s < 0.5) { tick(clamp(1 + s / 9)); kick = Math.max(kick, 0.15); } }
      if (s > win + 0.35) { // missed it: rewind
        if (hold) { hold = false; inhaleStop(); raspberry(55, 0.4); }
        mode = 'rewind'; modeT = 0; rwFrom = s; rewindSnd(); fails++; win = Math.min(0.9, 0.4 + fails * 0.12); setWin(win);
      }
    } else if (mode === 'rewind') {
      const k = clamp(modeT / 0.7), e = k * k * (3 - 2 * k);
      s = lerp(rwFrom, START + 2, e);
      if (k >= 1) { mode = 'run'; lastSec = Math.floor(s); }
    } else if (mode === 'win') s = damp(s, 0, 20, dt);
    if (mode !== 'done') drawClock(s);

    if (hold) {
      b = Math.min(1, b + dt / FILL);
      if (b >= 1) { full += dt; shake = Math.max(shake, 0.35 + full * 0.4); if (full > 1.1) fail('cough'); }
    }
    droopV += (-droop * 40 - droopV * 7) * dt; droop += droopV * dt;
    kick = Math.max(0, kick - dt * 5); press = Math.max(0, press - dt * 9);
    if (!hold) shake = Math.max(0, shake - dt * 2.5);
    lift = damp(lift, hold ? b * 0.7 : mode === 'win' ? 1.15 : 0, mode === 'win' ? 6 : 8, dt);
    endY = damp(endY, mode === 'done' ? 1 : 0, 3, dt);

    const wob = reduced ? 0.2 : 1, sh2 = shake * wob;
    bugle.position.set((portrait ? -0.1 : -0.05) + (Math.random() - 0.5) * 0.05 * sh2,
      Math.sin(t * 1.6) * 0.03 * wob + lift * 0.15 + (Math.random() - 0.5) * 0.05 * sh2 - endY * (portrait ? 0.9 : 0.75), 0);
    bugle.rotation.set(0.12 + Math.sin(t * 0.7) * 0.05 * wob, -0.35 + Math.sin(t * 0.5) * 0.08 * wob, baseRot + lift * 0.28 + droop * 0.6 + kick * 0.05 * wob);
    const sq = 1 - press * 0.05 + kick * 0.03, es = 1 - endY * 0.35;
    bugle.scale.set((1 / sq) * es, sq * es, es);
    // lungs -> the bell swells; breathing out flat -> it sags
    const inflate = 1 + (hold ? b * 0.22 + Math.sin(t * 30) * 0.01 * b : 0) + kick * 0.08 - Math.max(0, -droop) * 0.3;
    bellPivot.scale.set(1 + kick * 0.04, inflate, inflate);
    tassel.rotation.z = Math.sin(t * 2.2) * 0.15 + droopV * 0.05 + (Math.random() - 0.5) * sh2 * 0.4;

    camera.position.set(0, 0.15, dist * (1 - lift * 0.05));
    camera.lookAt(0, endY * -0.2, 0);
    rings.forEach((r) => {
      if (r.life <= 0) return;
      r.life -= dt * 1.6;
      if (r.life <= 0) { r.m.visible = false; return; }
      const k = 1 - r.life;
      r.m.position.addScaledVector(r.dir, dt * 2.4);
      r.m.scale.setScalar(bugle.scale.y * r.s * (1 + k * 2.4));
      r.m.material.opacity = r.life * 0.9;
    });
    S.render();
  });

  S.render();
  return {
    start() { L.start(); if (mode === 'run') later(() => H.show(), 300); },
    stop() { L.stop(); inhaleStop(); hold = false; },
    destroy() { L.stop(); inhaleStop(); A.stopAll(); timers.forEach(clearTimeout); unbind(); S.dispose(); },
  };
}
