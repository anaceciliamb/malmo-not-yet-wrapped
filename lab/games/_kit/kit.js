// Shared kit for the chapter mini games. One WebGL context per game (stage()), transparent, fully disposed.
// Everything here is presentation plumbing; each game owns its mechanic + copy.
import * as THREE from 'three';
export { THREE };

export const PAL = {
  office: { a: '#c8ff3d', b: '#ffc93d', c: '#3df2ff', d: '#ff7a3d', e: '#7b2cff' },
  sajja: { a: '#ff3b2f', b: '#ffb13d', c: '#19d29a', d: '#ff8ab3', e: '#7b2cff' },
};
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---------- css (injected once per document; host page supplies the fonts)
const CSS = `
.mg{position:absolute;inset:0;overflow:hidden;container-type:size;touch-action:none;user-select:none;-webkit-user-select:none;
  -webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;cursor:pointer;outline:none;
  font-family:"Bricolage Grotesque",system-ui,sans-serif;color:#f6f1ea}
.mg:focus-visible{box-shadow:inset 0 0 0 2px rgba(246,241,234,.5)}
.mg canvas.mg-gl{position:absolute;inset:0;width:100%;height:100%;display:block}
.mg-hint{position:absolute;left:0;right:0;bottom:max(18px,7cqh);text-align:center;pointer-events:none;
  font-family:"Space Mono",ui-monospace,monospace;font-size:clamp(11px,3.4cqmin,15px);letter-spacing:.16em;text-transform:uppercase;
  transition:opacity .5s cubic-bezier(.16,1,.3,1),transform .5s cubic-bezier(.16,1,.3,1)}
.mg-hint.off{opacity:0;transform:translateY(10px)}
.mg-hint b{display:inline-block;font-weight:400;animation:mg-breathe 1.8s cubic-bezier(.76,0,.24,1) infinite}
@keyframes mg-breathe{50%{opacity:.45}}
.mg-end{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;
  pointer-events:none;padding:6cqmin;gap:.1em;text-shadow:0 2px 40px rgba(7,6,13,.45)}
.mg-end .l{display:block;overflow:hidden;padding:0 .06em .08em}
.mg-end .l>span{display:inline-block;transform:translateY(110%);transition:transform .9s cubic-bezier(.16,1,.3,1)}
.mg-end.on .l>span{transform:none}
.mg-end .l1{font-weight:800;letter-spacing:-.045em;line-height:.9;font-variation-settings:"wdth" 78;font-size:clamp(44px,17cqmin,190px)}
.mg-end .l2{font-family:"Instrument Serif",Georgia,serif;font-style:italic;font-weight:400;letter-spacing:-.01em;line-height:1;
  font-size:clamp(30px,10cqmin,120px)}
.mg-end .l2>span{transition-delay:.12s}
.mg-again{position:absolute;left:0;right:0;bottom:max(18px,7cqh);text-align:center;font-family:"Space Mono",ui-monospace,monospace;
  font-size:clamp(10px,3cqmin,13px);letter-spacing:.16em;text-transform:uppercase;opacity:0;transition:opacity .6s 1s;pointer-events:none;color:rgba(246,241,234,.6)}
.mg-again.on{opacity:1}
@media (prefers-reduced-motion:reduce){.mg-end .l>span{transition-duration:.01s}.mg-hint b{animation:none}}
`;
export function css(id, text) {
  if (document.getElementById(id)) return;
  const s = document.createElement('style'); s.id = id; s.textContent = text; document.head.appendChild(s);
}

// ---------- stage: root div + renderer + scene + camera, resize-aware
export function stage(el, { fov = 32, exposure = 1.15 } = {}) {
  css('mg-kit-css', CSS);
  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  const root = document.createElement('div'); root.className = 'mg'; root.tabIndex = 0;
  el.appendChild(root);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.className = 'mg-gl';
  root.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 100);
  const extra = [];
  const S = {
    root, renderer, scene, camera, w: 1, h: 1, aspect: 1, fns: [],
    keep(x) { extra.push(x); return x; },
    onResize(f) { S.fns.push(f); f(S); },
    render() { renderer.render(scene, camera); },
    // distance at which a w x h world rect fits the view
    fitDist(w, h) {
      const t = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      return Math.max(h / 2 / t, w / 2 / (t * S.aspect));
    },
    dispose() {
      ro.disconnect();
      const mats = new Set(), geos = new Set();
      scene.traverse((o) => {
        if (o.geometry) geos.add(o.geometry);
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m));
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); });
      extra.forEach((x) => x.dispose?.());
      scene.environment?.dispose?.();
      renderer.dispose(); renderer.forceContextLoss();
      root.remove();
    },
  };
  root.__S = S; // debug handle for the lab page
  const resize = () => {
    const r = root.getBoundingClientRect();
    S.w = Math.max(1, r.width); S.h = Math.max(1, r.height); S.aspect = S.w / S.h;
    renderer.setSize(S.w, S.h, false);
    camera.aspect = S.aspect; camera.updateProjectionMatrix();
    S.fns.forEach((f) => f(S));
  };
  const ro = new ResizeObserver(resize); ro.observe(root);
  resize();
  return S;
}

// neon studio environment (from v1 office): dark dome + coloured softboxes -> chrome reads dark with neon streaks
export function neonEnv(S, cols, { dome = '#2a2140', k = 1 } = {}) {
  const pmrem = new THREE.PMREMGenerator(S.renderer);
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: dome, side: THREE.BackSide })));
  const box = new THREE.BoxGeometry(1, 1, 1);
  [[cols[0], [-8, 1, -1], [0.3, 14, 9], 2.2], [cols[2], [8, 2, 1], [0.3, 12, 8], 2.2], [cols[3], [0, -8, 2], [16, 0.3, 8], 2],
    [cols[1], [1, 8, -3], [10, 0.3, 7], 2.2], ['#7b5cff', [-2, 0, 9], [10, 9, 0.3], 1.8], ['#ff3d9a', [4, -1, -9], [9, 10, 0.3], 1.6],
    ['#ffffff', [0, 7, 7], [6, 0.3, 2], 3], ['#ffffff', [-6, 5, 3], [0.3, 2, 4], 3], [cols[2], [-6, -5, 6], [5, 5, 0.3], 1.6]].forEach(([c, p, s, m]) => {
    const b = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(m * k) }));
    b.position.set(...p); b.scale.set(...s); b.lookAt(0, 0, 0); room.add(b);
  });
  const rt = pmrem.fromScene(room, 0.025);
  S.scene.environment = rt.texture;
  S.keep(rt);
  room.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  pmrem.dispose();
}

export const chrome = (col = '#ffffff', o = {}) => new THREE.MeshPhysicalMaterial({
  color: col, metalness: 1, roughness: 0.1, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 820],
  clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.5, ...o,
});
export const brass = () => new THREE.MeshPhysicalMaterial({
  color: '#e9b450', metalness: 1, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1,
  iridescence: 0.35, iridescenceIOR: 1.5, iridescenceThicknessRange: [200, 520], envMapIntensity: 1.7,
});
export const cloth = () => new THREE.MeshPhysicalMaterial({
  color: '#f5f2ea', roughness: 0.86, metalness: 0, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.4,
  envMapIntensity: 1.1, emissive: '#ffffff', emissiveIntensity: 0.12, side: THREE.DoubleSide,
});

// ---------- white glove (from v1 office): palm + two-segment fingers + thumb + flared cuff; palm faces +z, fingers +y
const POSES = {
  open: [[0.08, 0.04, 0.08, 0.14], 0.1], point: [[0, 1, 1, 1], 0.9], grip: [[0.9, 0.95, 0.95, 0.9], 0.65],
  thumbs: [[1.05, 1.05, 1.05, 1.05], -0.15], present: [[0.04, 0.06, 0.1, 0.16], 0.35], push: [[0.95, 1.0, 1.0, 0.95], -0.1],
};
export function makeGlove(side = 1, mat = cloth()) {
  const stitchMat = new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.9 });
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 12);
  const g = new THREE.Group(), hand = new THREE.Group(); g.add(hand);
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mat); palm.scale.set(0.26, 0.3, 0.1); hand.add(palm);
  const fingers = [[0.165, 0.2], [0.055, 0.23], [-0.055, 0.21], [-0.16, 0.16]].map(([x, len]) => {
    const p1 = new THREE.Group(); p1.position.set(x * side, 0.25, 0); p1.rotation.z = -x * side * 0.35; hand.add(p1);
    const a = new THREE.Mesh(cap(0.054, len * 0.5), mat); a.position.y = len * 0.25 + 0.03; p1.add(a);
    const p2 = new THREE.Group(); p2.position.y = len * 0.5 + 0.06; p1.add(p2);
    const b = new THREE.Mesh(cap(0.051, len * 0.4), mat); b.position.y = len * 0.2 + 0.03; p2.add(b);
    return { p1, p2 };
  });
  const t1 = new THREE.Group(); t1.position.set(0.21 * side, -0.06, 0.03); hand.add(t1);
  const ta = new THREE.Mesh(cap(0.06, 0.1), mat); ta.position.y = 0.08; t1.add(ta);
  const t2 = new THREE.Group(); t2.position.y = 0.17; t1.add(t2);
  const tb = new THREE.Mesh(cap(0.056, 0.08), mat); tb.position.y = 0.06; t2.add(tb);
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.22, 24), mat); wrist.position.y = -0.3; wrist.scale.z = 0.55; hand.add(wrist);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.34, 28, 1, true), mat); cuff.position.y = -0.55; cuff.scale.z = 0.62; g.add(cuff);
  const roll = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.028, 10, 32), mat); roll.rotation.x = Math.PI / 2; roll.scale.y = 0.62; roll.position.y = -0.72; g.add(roll);
  const stg = new THREE.CapsuleGeometry(0.009, 0.2, 3, 6);
  [-0.08, 0, 0.08].forEach((x) => { const st = new THREE.Mesh(stg, stitchMat); st.position.set(x, 0.03, -0.097); st.rotation.z = x * 1.2; hand.add(st); });
  const G = {
    g, hand, side, fingers, t1, t2, tip: tb, curl: [0, 0, 0, 0], tuck: 0,
    pose(name, k = 1) {
      const [c, tk] = POSES[name];
      fingers.forEach((f, i) => { G.curl[i] = lerp(G.curl[i], c[i], k); f.p1.rotation.x = G.curl[i] * 1.35; f.p2.rotation.x = G.curl[i] * 1.55; });
      G.tuck = lerp(G.tuck, tk, k);
      t1.rotation.set(G.tuck * 0.7, 0, -side * (0.95 - G.tuck * 0.9)); t2.rotation.x = Math.max(0, G.tuck) * 0.9;
    },
  };
  G.pose('open');
  return G;
}

// ---------- frame loop
export function loop(fn) {
  let id = 0, last = 0, run = false;
  const tick = (t) => { if (!run) return; const dt = Math.min(0.05, last ? (t - last) / 1000 : 1 / 60); last = t; fn(dt, t / 1000); id = requestAnimationFrame(tick); };
  const api = {
    start() { if (run) return; run = true; last = 0; id = requestAnimationFrame(tick); (window.__mgLoops ||= new Set()).add(api); },
    stop() { run = false; cancelAnimationFrame(id); window.__mgLoops?.delete(api); },
    get running() { return run; },
    // test hook: advance simulated time without rAF (lab page uses it when the tab is throttled)
    step(sec, h = 1 / 60) { let tt = performance.now() / 1000; for (let s = 0; s < sec; s += h) fn(h, (tt += h)); },
  };
  return api;
}

// ---------- pointer (+ space/enter as a "press" for keyboard users). Coordinates in box px and NDC.
export function pointer(root, { down, move, up }) {
  const rect = () => root.getBoundingClientRect();
  const pos = (cx, cy) => { const r = rect(); const x = cx - r.left, y = cy - r.top; return { x, y, nx: (x / r.width) * 2 - 1, ny: -((y / r.height) * 2 - 1), t: performance.now(), w: r.width, h: r.height }; };
  let active = null, key = false;
  const d = (e) => {
    if (active !== null || (e.button != null && e.button > 0)) return;
    active = e.pointerId; try { root.setPointerCapture(e.pointerId); } catch (_) { /* noop */ }
    e.preventDefault(); root.focus({ preventScroll: true });
    down?.(pos(e.clientX, e.clientY), e);
  };
  const m = (e) => { if (active !== null && e.pointerId !== active) return; move?.(pos(e.clientX, e.clientY), active !== null, e); };
  const u = (e) => { if (e.pointerId !== active) return; active = null; up?.(pos(e.clientX, e.clientY), e); };
  const kd = (e) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && !key && active === null) { key = true; e.preventDefault(); const r = rect(); down?.(pos(r.left + r.width / 2, r.top + r.height * 0.6), e); } };
  const ku = (e) => { if ((e.code === 'Space' || e.code === 'Enter') && key) { key = false; e.preventDefault(); const r = rect(); up?.(pos(r.left + r.width / 2, r.top + r.height * 0.45), e); } };
  const cm = (e) => e.preventDefault();
  root.addEventListener('pointerdown', d); root.addEventListener('pointermove', m);
  root.addEventListener('pointerup', u); root.addEventListener('pointercancel', u);
  root.addEventListener('keydown', kd); root.addEventListener('keyup', ku); root.addEventListener('contextmenu', cm);
  return () => {
    root.removeEventListener('pointerdown', d); root.removeEventListener('pointermove', m);
    root.removeEventListener('pointerup', u); root.removeEventListener('pointercancel', u);
    root.removeEventListener('keydown', kd); root.removeEventListener('keyup', ku); root.removeEventListener('contextmenu', cm);
  };
}

// ---------- sound: thin layer over the site's Sound (js/audio.js). Silent when sound is off or absent.
export function sfx(sound) {
  const bufs = new WeakMap();
  const live = new Set();
  const A = {
    get on() { return !!(sound && sound.on && sound.ac && sound.out); },
    get ac() { return sound?.ac; },
    get out() { return sound?.out; },
    noiseBuf() {
      const ac = A.ac; if (bufs.has(ac)) return bufs.get(ac);
      const len = ac.sampleRate * 2, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      bufs.set(ac, b); return b;
    },
    track(nodes, until) { const rec = { nodes, until }; live.add(rec); setTimeout(() => live.delete(rec), Math.max(0, until * 1000) + 200); return rec; },
    tone(f, { dur = 0.15, type = 'sine', gain = 0.15, when = 0, to = null, attack = 0.006, q = 0, lp = 0 } = {}) {
      if (!A.on) return; const ac = A.ac, t = ac.currentTime + when;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let n = o; if (lp) { const f2 = ac.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp; f2.Q.value = q; o.connect(f2); n = f2; }
      n.connect(g).connect(A.out); o.start(t); o.stop(t + dur + 0.05);
      A.track([o], when + dur);
    },
    noise(dur = 0.3, { f = 1200, q = 1, type = 'bandpass', gain = 0.2, when = 0, to = null, attack = 0.005 } = {}) {
      if (!A.on) return; const ac = A.ac, t = ac.currentTime + when;
      const s = ac.createBufferSource(); s.buffer = A.noiseBuf(); s.loop = true;
      const fl = ac.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
      if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(fl).connect(g).connect(A.out); s.start(t, Math.random()); s.stop(t + dur + 0.05);
      A.track([s], when + dur);
    },
    stopAll() { live.forEach((r) => r.nodes.forEach((n) => { try { n.stop(); } catch (_) { /* noop */ } })); live.clear(); },
  };
  return A;
}

// ---------- DOM bits
export function hint(root, text) {
  const el = document.createElement('div'); el.className = 'mg-hint off'; el.innerHTML = `<b></b>`; el.firstChild.textContent = text;
  root.appendChild(el);
  return { el, show() { el.classList.remove('off'); }, hide() { el.classList.add('off'); } };
}
export function endCard(root, l1, l2, again) {
  const el = document.createElement('div'); el.className = 'mg-end';
  el.innerHTML = `<span class="l l1"><span></span></span><span class="l l2"><span></span></span>`;
  el.querySelector('.l1>span').textContent = l1; el.querySelector('.l2>span').textContent = l2;
  const ag = document.createElement('div'); ag.className = 'mg-again'; ag.textContent = again;
  root.appendChild(el); root.appendChild(ag);
  return {
    show() { el.classList.add('on'); ag.classList.add('on'); },
    hide() { el.classList.remove('on'); ag.classList.remove('on'); },
  };
}

// ---------- snapshot: render just `objs` (framed, transparent background) into a small PNG dataURL.
// Uses a corner of the live canvas (no second context, no buffer realloc), read back in the same task.
export function snapshot(S, objs, { size = 256, dir = [0, 0.32, 1], pad = 1.08, fov = 22 } = {}) {
  const { renderer, scene } = S;
  const keep = new Set(); objs.forEach((o) => o.traverse((c) => keep.add(c)));
  const hidden = [];
  scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.visible && !keep.has(o)) { o.visible = false; hidden.push(o); } });
  // frame the visible meshes only, fitting their box as seen from `dir`
  const box = new THREE.Box3(), bb = new THREE.Box3();
  objs.forEach((o) => { o.updateWorldMatrix(true, true); o.traverseVisible((c) => {
    if (!c.isMesh || !c.material?.visible) return;
    if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
    box.union(bb.copy(c.geometry.boundingBox).applyMatrix4(c.matrixWorld));
  }); });
  const ctr = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(fov, 1, 0.01, 200);
  const d = new THREE.Vector3(...dir).normalize();
  const tn = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const hgt = sz.y * Math.sqrt(1 - d.y * d.y) + Math.max(sz.x, sz.z) * Math.abs(d.y);
  const span = Math.max(hgt, Math.max(sz.x, sz.z)) * pad;
  cam.position.copy(ctr).addScaledVector(d, span / 2 / tn + Math.max(sz.x, sz.z) / 2);
  cam.lookAt(ctr);
  const cv = renderer.domElement, pr = renderer.getPixelRatio();
  const px = Math.max(1, Math.floor(Math.min(size * 1.5, cv.width, cv.height)));
  const vs = px / pr;
  let url = '';
  try {
    renderer.setScissorTest(true); renderer.setScissor(0, 0, vs, vs); renderer.setViewport(0, 0, vs, vs);
    renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
    const out = document.createElement('canvas'); out.width = out.height = size;
    out.getContext('2d').drawImage(cv, 0, cv.height - px, px, px, 0, 0, size, size);
    url = out.toDataURL('image/png');
  } finally {
    renderer.setScissorTest(false); renderer.setViewport(0, 0, S.w, S.h);
    hidden.forEach((o) => (o.visible = true));
    S.render();
  }
  return url;
}
