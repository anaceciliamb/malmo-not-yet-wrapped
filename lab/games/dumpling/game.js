// Chapter 2 · 18:00 Såjja · MAKE A DUMPLING
// One action at a time, ~30 s per dumpling:
//   1 roll    drag the pin; the dough ball spreads into a wrapper
//   2 fill    hold to scoop (pitch rises as it fills), let go to drop. Too much and it bulges, then leaks.
//   3 pleat   tap the edge: each tap pinches a pleat where you tapped and it stays in the final shape. Seal at 5+ (or 14).
//   4 coat    pick a finish, then hold to pour liquid metal over it.
// Then: make another (up to 3) or done. onDone({ count, coatings[], art, dumplings[] }).
import { THREE, PAL, stage, chrome, loop, pointer, sfx, hint, css, clamp, lerp, damp, rand, ss, snapshot } from '../_kit/kit.js';
import { editable, bindCopy } from '../../_edit/copyedit.js';
import { COATINGS, liquid, liquidUniforms } from './coatings.js';

export const copy = editable('dumpling', {
  hint: {
    roll: 'Roll it flat.',
    fill: 'Hold to scoop. Let go to drop.',
    more: 'A bit more.',
    pleat: 'Tap the edge to pinch.',
    seal: 'Pinch more, or seal it.',
    pick: 'Pick a finish.',
    pour: 'Hold to pour.',
    keep: 'Keep pouring.',
  },
  steps: { roll: 'Roll', fill: 'Fill', pleat: 'Pleat', coat: 'Coat' },
  pleats: 'pleats',
  seal: 'Seal',
  fold: { tidy: 'Tidy', messy: 'Messy' },
  fill: { lean: 'Lean.', right: 'Just right.', full: 'Generous.', over: 'Overfilled. It leaked.' },
  coatings: { titanium: 'Anodised titanium', oilslick: 'Oil slick', rosegold: 'Rose gold', goldleaf: 'Gold leaf', holo: 'Holo foil', enamel: 'Candy enamel' },
  result: { kicker: 'Dumpling', of: 'of', another: 'Make another', done: 'Done' },
});
const C = (p) => `dumpling:${p}`;

const P = PAL.sajja;
const NR = 48, NS = 192;               // wrapper rings x segments (+1 seam column for clean UVs)
const MAXP = 14, MINP = 5, MAXN = 3;   // pleats, pleats before sealing, dumplings
const R_START = 0.42, R_FULL = 1.15;
const FILL_MAX = 1.45;
const BAND = [0.5, 0.92];              // the "just right" scoop

const STYLE = `
.dp-steps{position:absolute;left:max(16px,5cqw);top:max(16px,4.5cqh);display:flex;gap:14px;pointer-events:none;
  font:400 clamp(10px,2.8cqmin,12px)/1 "Space Mono",monospace;letter-spacing:.14em;text-transform:uppercase;transition:opacity .6s}
.dp-steps span{color:rgba(246,241,234,.32);transition:color .4s;position:relative;padding-bottom:8px}
.dp-steps span::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;border-radius:2px;background:currentColor;transform:scaleX(0);transform-origin:left;transition:transform .5s cubic-bezier(.16,1,.3,1)}
.dp-steps span.on{color:#f6f1ea}.dp-steps span.on::after{transform:none;background:${P.b}}
.dp-steps span.ok{color:rgba(246,241,234,.62)}
.mg.dp-result .dp-steps{opacity:0}
.dp-count{position:absolute;left:0;right:0;top:max(48px,11cqh);text-align:center;pointer-events:none;transition:opacity .4s,transform .5s cubic-bezier(.16,1,.3,1)}
.dp-count.off{opacity:0;transform:translateY(-8px)}
.dp-count b{display:block;font-weight:800;letter-spacing:-.05em;line-height:.85;font-variation-settings:"wdth" 78;font-size:clamp(56px,19cqmin,120px);font-variant-numeric:tabular-nums}
.dp-count b.bump{animation:dp-bump .32s cubic-bezier(.2,1.6,.4,1)}
.dp-count span{display:block;margin-top:6px;font:400 clamp(10px,2.8cqmin,12px)/1 "Space Mono",monospace;letter-spacing:.16em;text-transform:uppercase;color:rgba(246,241,234,.6)}
@keyframes dp-bump{0%{transform:scale(1.22)}100%{transform:none}}
.dp-meter{position:absolute;left:50%;bottom:calc(max(18px,7cqh) + 34px);width:min(180px,48cqw);height:3px;margin-left:calc(min(180px,48cqw) / -2);
  border-radius:3px;background:rgba(246,241,234,.16);pointer-events:none;transition:opacity .4s}
.dp-meter.off{opacity:0}
.dp-meter i{position:absolute;top:-4px;bottom:-4px;border-left:1px solid rgba(246,241,234,.5);border-right:1px solid rgba(246,241,234,.5)}
.dp-meter u{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:#f6f1ea;width:0}
.dp-meter.hot u{background:${P.a}}
.dp-seal{position:absolute;left:50%;bottom:calc(max(18px,7cqh) + 40px);transform:translateX(-50%);min-height:48px;padding:0 30px;border-radius:999px;border:0;cursor:pointer;
  background:#f6f1ea;color:#07060d;font:700 clamp(11px,3.2cqmin,13px)/1 "Space Mono",monospace;letter-spacing:.16em;text-transform:uppercase;
  box-shadow:0 10px 30px rgba(0,0,0,.35);transition:opacity .4s,transform .5s cubic-bezier(.16,1,.3,1)}
.dp-seal.off{opacity:0;pointer-events:none;transform:translate(-50%,10px)}
.dp-seal:active{transform:translateX(-50%) scale(.96)}
.dp-res{position:absolute;left:0;right:0;top:max(40px,9cqh);padding:0 6cqw;text-align:center;pointer-events:none;text-shadow:0 2px 40px rgba(7,6,13,.5)}
.dp-res .k{font:400 clamp(10px,2.8cqmin,12px)/1 "Space Mono",monospace;letter-spacing:.16em;text-transform:uppercase;color:rgba(246,241,234,.6)}
.dp-res .l{display:block;overflow:hidden;padding:.02em .06em .1em}
.dp-res .l>span{display:inline-block;transform:translateY(110%);transition:transform .9s cubic-bezier(.16,1,.3,1)}
.dp-res.on .l>span{transform:none}
.dp-res .n{margin-top:12px;font-weight:800;letter-spacing:-.045em;line-height:.9;font-variation-settings:"wdth" 78;font-size:clamp(40px,13cqmin,120px)}
.dp-res .v{margin-top:10px;font:400 clamp(10px,2.8cqmin,12px)/1.5 "Space Mono",monospace;letter-spacing:.16em;text-transform:uppercase}
.dp-res .v>span{transition-delay:.1s}
.dp-res .f{font-family:"Instrument Serif",Georgia,serif;font-style:italic;font-size:clamp(24px,7cqmin,48px);line-height:1.05;letter-spacing:-.01em}
.dp-res .f>span{transition-delay:.18s}
.dp-res .k,.dp-res .k *{transition:opacity .6s}.dp-res:not(.on) .k{opacity:0}
.dp-acts{position:absolute;left:0;right:0;bottom:max(20px,6cqh);display:flex;justify-content:center;gap:10px;transition:opacity .5s .5s,transform .6s .5s cubic-bezier(.16,1,.3,1)}
.dp-acts.off{opacity:0;pointer-events:none;transform:translateY(10px);transition-delay:0s}
.dp-acts button{min-height:48px;padding:0 24px;border-radius:999px;border:0;cursor:pointer;font:700 clamp(11px,3.2cqmin,13px)/1 "Space Mono",monospace;letter-spacing:.16em;text-transform:uppercase}
.dp-acts .a{background:rgba(246,241,234,.12);color:#f6f1ea;box-shadow:inset 0 0 0 1px rgba(246,241,234,.3);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.dp-acts .d{background:#f6f1ea;color:#07060d}
.dp-acts button[hidden]{display:none}
.dp-sw{position:absolute;left:0;right:0;bottom:calc(max(18px,7cqh) + 34px);display:flex;flex-direction:column;align-items:center;gap:12px;transition:opacity .4s,transform .5s cubic-bezier(.16,1,.3,1)}
.dp-sw.off{opacity:0;pointer-events:none;transform:translateY(10px)}
.dp-sw .nm{min-height:1em;font:400 clamp(10px,2.8cqmin,12px)/1 "Space Mono",monospace;letter-spacing:.16em;text-transform:uppercase;color:#f6f1ea}
.dp-sw .row{display:flex;gap:clamp(8px,2.6cqmin,14px)}
.dp-sw button{width:44px;height:44px;border-radius:50%;border:0;cursor:pointer;padding:0;box-shadow:inset 0 0 0 1px rgba(255,255,255,.35),0 6px 16px rgba(0,0,0,.4);transition:transform .35s cubic-bezier(.2,1.6,.4,1),box-shadow .3s}
.dp-sw button[aria-pressed=true]{transform:translateY(-6px) scale(1.1);box-shadow:0 0 0 2px #07060d,0 0 0 3.5px #f6f1ea,0 10px 22px rgba(0,0,0,.45)}
.mg .mg-hint .ce{pointer-events:auto}
@media (prefers-reduced-motion:reduce){.dp-res .l>span{transition-duration:.01s}.dp-count b.bump{animation:none}}
`;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2;

// studio env: the bg engine's dark dome + softboxes, but with neutral key panels so each coating reads as its own metal
function studioEnv(S) {
  const pmrem = new THREE.PMREMGenerator(S.renderer);
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: '#2a1922', side: THREE.BackSide })));
  const box = new THREE.BoxGeometry(1, 1, 1);
  [['#ffffff', [0, 9, 3], [12, 0.3, 6], 2.4], ['#fff3e6', [-8, 2, 2], [0.3, 10, 6], 1.8], ['#ffe9dc', [8, 3, -1], [0.3, 9, 7], 1.5],
    ['#ffffff', [0, 4, 9], [7, 3, 0.3], 1.6], ['#fff6ee', [2, 6, -8], [9, 4, 0.3], 1.2], [P.a, [-5, -2, -8], [8, 6, 0.3], 1.3], [P.b, [6, -3, 6], [6, 4, 0.3], 1.1],
    [P.d, [-7, -5, 5], [5, 5, 0.3], 1.0], ['#7b5cff', [5, 1, -9], [6, 8, 0.3], 0.9], ['#2a1a20', [0, -9, 0], [20, 0.3, 20], 1]].forEach(([c, p, sc, m]) => {
    const b = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(m) }));
    b.position.set(...p); b.scale.set(...sc); b.lookAt(0, 0, 0); room.add(b);
  });
  const rt = pmrem.fromScene(room, 0.03);
  S.scene.environment = rt.texture; S.keep(rt);
  room.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  pmrem.dispose();
}

const crownOf = (n) => clamp((n - 4) / 9);   // 0 fat pouch .. 1 tight crown
const SWATCH = {
  titanium: 'linear-gradient(135deg,#9fb0ff,#6d5cff 35%,#5fd1ff 62%,#b58cff)',
  oilslick: 'conic-gradient(from 40deg,#34343e,#7b2cff,#19d29a,#ffb13d,#ff3d9a,#34343e)',
  rosegold: 'linear-gradient(135deg,#ffe6dc,#e7a08a 42%,#fff1ea 58%,#c47e6d)',
  goldleaf: 'linear-gradient(135deg,#fff4c6,#d6a038 42%,#fff0b0 58%,#9c6c18)',
  holo: 'conic-gradient(from 10deg,#eef2ff,#ffc2ef,#c2fff1,#fff7c2,#c8d4ff,#eef2ff)',
  enamel: 'radial-gradient(circle at 35% 30%,#ffa0b6,#e3103f 48%,#760820)',
};

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-dumpling-css-v2', STYLE);
  const S = stage(el, { fov: 30 });
  const { scene, camera, root } = S;
  const A = sfx(sound);
  studioEnv(S);
  scene.add(new THREE.HemisphereLight('#ffe2cc', '#2a0508', 0.8));
  const key = new THREE.DirectionalLight('#fff0e0', 1.7); key.position.set(2.5, 6, 3.5); scene.add(key);
  const rimL = new THREE.DirectionalLight(P.d, 1.5); rimL.position.set(-4, 2, -4); scene.add(rimL);
  const rimR = new THREE.DirectionalLight(P.c, 0.9); rimR.position.set(5, 1.5, -3); scene.add(rimR);

  const world = new THREE.Group(); scene.add(world);
  // ---------- board: lacquer disc, faint flour, chrome rim
  const flourTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
    x.fillStyle = '#300a0e'; x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1800; i++) { const r = Math.hypot(Math.random() - 0.5, Math.random() - 0.5); x.fillStyle = `rgba(255,240,225,${Math.random() * 0.12 * (1 - r)})`; x.beginPath(); x.arc(Math.random() * 512, Math.random() * 512, Math.random() * 2, 0, 7); x.fill(); }
    const g = x.createRadialGradient(256, 256, 0, 256, 256, 256); g.addColorStop(0, 'rgba(255,235,220,.12)'); g.addColorStop(1, 'rgba(255,235,220,0)'); x.fillStyle = g; x.fillRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const board = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.12, 96), [
    new THREE.MeshPhysicalMaterial({ color: '#4a0e12', roughness: 0.3, clearcoat: 1, envMapIntensity: 1 }),
    new THREE.MeshPhysicalMaterial({ map: flourTex, roughness: 0.6, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    new THREE.MeshStandardMaterial({ color: '#2a0508' }),
  ]);
  board.position.y = -0.06; world.add(board);
  const boardRim = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.03, 10, 120), chrome('#ffd9a0', { roughness: 0.12 })); boardRim.rotation.x = Math.PI / 2; world.add(boardRim);

  // ---------- the wrapper: one morphing polar mesh (seam column duplicated so textured coatings wrap cleanly)
  const NC = NS + 1, nV = 1 + NR * NC;
  const pos = new Float32Array(nV * 3), uv = new Float32Array(nV * 2);
  const idx = [];
  uv[0] = 0.5; uv[1] = 0;
  for (let i = 1; i <= NR; i++) for (let j = 0; j <= NS; j++) {
    const v = 1 + (i - 1) * NC + j; uv[v * 2] = j / NS; uv[v * 2 + 1] = i / NR;
    if (j === NS) continue;
    const a = v, b = v + 1;
    if (i === 1) idx.push(0, b, a);
    else { const c = a - NC, d = b - NC; idx.push(c, d, a, d, b, a); }
  }
  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  wGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  wGeo.setIndex(idx);
  const U = liquidUniforms();
  const wMat = liquid(new THREE.MeshPhysicalMaterial({
    color: '#f4ece0', metalness: 0, roughness: 0.7, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.5,
    clearcoat: 0.15, clearcoatRoughness: 0.4, envMapIntensity: 0.9, side: THREE.DoubleSide, emissive: '#2a1510', emissiveIntensity: 0.15,
  }), U, -1);
  const wrapper = new THREE.Mesh(wGeo, wMat); world.add(wrapper);
  const coatMesh = new THREE.Mesh(wGeo, wMat); coatMesh.visible = false; wrapper.add(coatMesh); // material set at pour time

  const W = { R: R_START, dome: 0.5, c: 0, cV: 0, cT: 0, twist: 0, twistT: 0, pleats: [], sq: 0, sqV: 0, hop: 0, hopV: 0, ovalX: 1, bulge: 0, tx: 0, tz: 0, tvx: 0, tvz: 0 };
  // Pleats are real geometry: each pinch is a fold ridge at the angle you tapped (wrapper frame), running from the
  // shoulder up into the knot. Few pleats: wide soft folds on a fat, squat pouch. Many: narrow ridges, a tight tall crown.
  // Sloppy (fast) pinches are fatter or thinner, lean sideways and stand up unevenly.
  let sig = '', maxY = 0;
  const shape = () => {
    const key = [W.R, W.c, W.twist, W.dome, W.bulge, W.ovalX, ...W.pleats.map((p) => p.k)].map((x) => x.toFixed(4)).join();
    if (key === sig) return maxY;
    sig = key;
    const ec = W.c * W.c * (3 - 2 * W.c);
    const thMax = lerp(1e-4, 2.72, ec);
    const rho = W.R / thMax;
    const n = W.pleats.length, crown = crownOf(n);
    const sig0 = clamp((TAU / Math.max(n, 3)) * 0.2, 0.085, 0.3);
    const pl = W.pleats.map((p) => { const sg = sig0 * p.w; return { phi: p.phi, a: p.a * p.k, lean: p.lean, inv: 1 / (2 * sg * sg) }; });
    const pinchK = 0.5 + 0.3 * crown, squat = 0.32 - 0.14 * crown, lift = 0.07 + 0.1 * crown;
    const bul = W.bulge;
    let v = 0; maxY = 0;
    for (let i = 0; i <= NR; i++) {
      const t = i / NR, ring = i === 0 ? 1 : NC;
      const rimW = ss(0.42, 1, t), topW = ss(0.6, 1, t), twistT = W.twist * ss(0.55, 1, t), pinch = ss(0.8, 1, t) * ec;
      const domeY = W.dome * Math.pow(Math.max(0, 1 - t * t), 0.7);
      for (let j = 0; j < ring; j++) {
        const phi = (j / NS) * TAU;
        let ridge = 0;
        if (t > 0.3) for (const p of pl) { const d = wrapA(phi - p.phi - p.lean * (t - 0.75)); ridge += p.a * Math.exp(-d * d * p.inv); }
        ridge = Math.min(ridge, 1.6);
        const ph = phi + twistT;
        const s = t * W.R * (1 + ridge * 0.02 * rimW);
        let x, y, z;
        if (thMax < 2e-3) { x = Math.cos(ph) * s * W.ovalX; z = Math.sin(ph) * s; y = 0; }
        else {
          const th = s / rho, rr = rho * Math.sin(th);
          x = Math.cos(ph) * rr; z = Math.sin(ph) * rr; y = rho * (1 - Math.cos(th));
          x *= lerp(W.ovalX, 1, ec);
        }
        // fold: stands up at the rim while open; a raised ridge (and a slight valley between) once closed
        const out = (1 + ridge * rimW * (0.03 + 0.2 * ec) - (n ? 0.05 : 0) * ec * rimW) * (1 + bul * 0.2 * Math.sin(Math.PI * t) * ec);
        x *= out; z *= out;
        y += ridge * rimW * 0.05 * (1 - ec) + ridge * topW * ec * lift;
        x *= 1 - pinchK * pinch; z *= 1 - pinchK * pinch; y += (0.08 + 0.12 * crown) * pinch * W.R;
        y += domeY;
        y *= (1 - squat * ec) * (1 + bul * 0.35 * ec);
        if (ec > 0) y = Math.max(y, 0.01 * t);
        if (y > maxY) maxY = y;
        pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; v++;
      }
    }
    wGeo.attributes.position.needsUpdate = true;
    wGeo.computeVertexNormals();
    // weld the seam normals
    const nm = wGeo.attributes.normal.array;
    for (let i = 1; i <= NR; i++) {
      const a = (1 + (i - 1) * NC) * 3, b = (1 + (i - 1) * NC + NS) * 3;
      for (let k = 0; k < 3; k++) { const m = (nm[a + k] + nm[b + k]) * 0.5; nm[a + k] = m; nm[b + k] = m; }
      const l = Math.hypot(nm[a], nm[a + 1], nm[a + 2]) || 1; for (let k = 0; k < 3; k++) { nm[a + k] /= l; nm[b + k] = nm[a + k]; }
    }
    return maxY;
  };

  // ---------- filling (lumpy, glossy pink) + its coated twin
  const fillGeo = new THREE.SphereGeometry(0.36, 48, 32);
  { const p = fillGeo.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + 0.07 * Math.sin(v.x * 11) * Math.sin(v.y * 9) * Math.sin(v.z * 13)); p.setXYZ(i, v.x, v.y, v.z); } fillGeo.computeVertexNormals(); }
  const fillMat = liquid(new THREE.MeshPhysicalMaterial({ color: '#ff8ab3', roughness: 0.42, sheen: 1, sheenColor: new THREE.Color('#ffd0e0'), clearcoat: 0.5, clearcoatRoughness: 0.15, envMapIntensity: 1.1 }), U, -1);
  const fill = new THREE.Mesh(fillGeo, fillMat); fill.visible = false; world.add(fill);
  const fillCoat = new THREE.Mesh(fillGeo, fillMat); fillCoat.visible = false; fill.add(fillCoat);
  const F = { x: 0, z: 0, y: 1.6, vy: 0, state: 'off', sq: 0, sqV: 0, amt: 0, holding: false, blip: 0 };
  const fillScale = () => 0.45 + 0.7 * F.amt;

  // drips (leaks) : little blobs with gravity that flatten into splats on the board
  const dripMat = new THREE.MeshPhysicalMaterial({ color: '#c8335f', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.2 });
  const dripGeo = new THREE.SphereGeometry(0.055, 16, 12);
  const drips = Array.from({ length: 9 }, () => { const m = new THREE.Mesh(dripGeo, dripMat); m.visible = false; world.add(m); return { m, v: new THREE.Vector3(), live: false, sq: 0, sqV: 0, s: 1 }; });
  let dripI = 0;
  const drip = (at, vel, s = 1) => {
    const d = drips[dripI++ % drips.length];
    d.m.position.copy(at); d.v.copy(vel); d.live = true; d.s = s; d.sq = 0; d.sqV = 0; d.m.visible = true; d.m.scale.setScalar(s);
  };

  // ---------- rolling pin
  const pin = new THREE.Group();
  const pinBody = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.3, 40), chrome('#ffffff', { roughness: 0.08 }));
  pinBody.rotation.z = Math.PI / 2; pin.add(pinBody);
  const hGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.55, 20), hMat = new THREE.MeshPhysicalMaterial({ color: '#c3121a', roughness: 0.22, clearcoat: 1, envMapIntensity: 1.1 });
  [-1, 1].forEach((s) => { const h = new THREE.Mesh(hGeo, hMat); h.rotation.z = Math.PI / 2; h.position.x = s * 1.42; pin.add(h); });
  world.add(pin);
  const PIN = { z: 1.6, zT: 1.6, x: 0, roll: 0, gone: 0 };

  // ---------- spoon (chrome soup spoon): bowl + handle
  const spoon = new THREE.Group();
  const spoonMat = chrome('#ffffff', { roughness: 0.07 });
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, TAU, Math.PI / 2, Math.PI / 2), spoonMat);
  bowl.scale.set(0.46, 0.2, 0.36); spoon.add(bowl);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(1, 0.03, 8, 48), spoonMat); lip.rotation.x = Math.PI / 2; lip.scale.set(0.46, 0.36, 1); spoon.add(lip);
  const handle = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.9, 6, 16), spoonMat);
  handle.rotation.z = -(Math.PI / 2 - 0.35); handle.position.set(0.86, 0.17, 0); handle.scale.z = 0.6; spoon.add(handle);
  spoon.scale.setScalar(1.3); spoon.visible = false; world.add(spoon);
  const SP = { y: 4.5, tilt: 0, tiltV: 0, x: 0 };

  // ---------- pincer: two chrome beads that clamp where you tap
  const beadGeo = new THREE.SphereGeometry(0.075, 20, 14), beadMat = chrome('#ffe9d0', { roughness: 0.08 });
  const pincers = Array.from({ length: 3 }, () => {
    const g = new THREE.Group(); const a = new THREE.Mesh(beadGeo, beadMat), b = new THREE.Mesh(beadGeo, beadMat); g.add(a, b); g.visible = false; world.add(g);
    return { g, a, b, t: 1 };
  });
  let pincerI = 0;

  // ---------- pour: a liquid metal stream
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1, 20, 1, true).translate(0, 0.5, 0), wMat); stream.visible = false; world.add(stream);
  const PO = { front: 10, top: 1, on: 0, holding: false, done: false };

  // reveal ring
  const flash = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 64), new THREE.MeshBasicMaterial({ color: P.b, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  flash.rotation.x = -Math.PI / 2; flash.position.y = 0.05; world.add(flash);
  // edge guide: a thin pulsing line on the rim until you have pinched a couple of times
  const guide = new THREE.Mesh(new THREE.TorusGeometry(1, 0.008, 6, 160), new THREE.MeshBasicMaterial({ color: '#f6f1ea', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  guide.rotation.x = Math.PI / 2; world.add(guide);

  // flour puffs (soft sprites)
  const NP = reduced ? 30 : 80;
  const pPos = new Float32Array(NP * 3), pLife = new Float32Array(NP).fill(1), pSize = new Float32Array(NP);
  const pVel = Array.from({ length: NP }, () => new THREE.Vector3());
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('life', new THREE.BufferAttribute(pLife, 1)); pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
  const pMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uH: { value: 800 } },
    vertexShader: `attribute float life; attribute float size; varying float vL; uniform float uH;
      void main(){ vL=life; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=size*(.6+life*1.4)*uH/(-mv.z); }`,
    fragmentShader: `varying float vL; void main(){ float a=smoothstep(.5,0.,length(gl_PointCoord-.5)); a*=a; if(vL>=1.) discard; gl_FragColor=vec4(1.,.97,.95,a*.45*sin(vL*3.1416)); }`,
  });
  const puffs = new THREE.Points(pGeo, pMat); puffs.frustumCulled = false; world.add(puffs);
  const emit = (n, at, spread, up, size = 1) => {
    let k = 0;
    for (let i = 0; i < NP && k < n; i++) {
      if (pLife[i] < 1) continue; k++;
      const a = rand(0, TAU);
      pPos[i * 3] = at.x + Math.cos(a) * spread; pPos[i * 3 + 1] = at.y; pPos[i * 3 + 2] = at.z + Math.sin(a) * spread;
      pVel[i].set(Math.cos(a) * rand(0.2, 0.8), rand(0.6, 1.4) * up, Math.sin(a) * rand(0.2, 0.8));
      pLife[i] = 0; pSize[i] = rand(0.4, 0.9) * size;
    }
  };

  // finished dumplings wait at the back of the board
  const parked = [];
  const SLOTS = [[-1.5, -1.1, 0.5], [1.5, -1.1, -0.6]];

  // ---------- layout
  let dist = 8, portrait = false;
  const camDir = new THREE.Vector3(0, 0.78, 0.63).normalize();
  S.onResize(() => { portrait = S.aspect < 0.9; dist = portrait ? S.fitDist(4.9, 5.2) : S.fitDist(6.4, 5.0); pMat.uniforms.uH.value = S.h * 0.5; });

  // ---------- sound
  const loopNoise = (f, q, type = 'bandpass') => {
    if (!A.on) return null; const ac = A.ac, t = ac.currentTime;
    const n = ac.createBufferSource(); n.buffer = A.noiseBuf(); n.loop = true;
    const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ac.createGain(); g.gain.value = 0.0001; n.connect(fl).connect(g).connect(A.out); n.start(t, Math.random());
    return { n, fl, g };
  };
  const loopSet = (L, gain, f) => { if (!L) return; const t = A.ac.currentTime; L.g.gain.setTargetAtTime(Math.max(0.0001, gain), t, 0.04); if (f) L.fl.frequency.setTargetAtTime(f, t, 0.05); };
  const loopStop = (L) => { if (!L) return; const t = A.ac.currentTime; L.g.gain.setTargetAtTime(0.0001, t, 0.05); try { L.n.stop(t + 0.4); } catch (_) { /* noop */ } };
  let rumble = null, pourL = null;
  const splat = (k = 1) => { A.noise(0.16, { f: 700, q: 0.8, gain: 0.32 * k, type: 'lowpass', to: 140 }); A.tone(200, { dur: 0.16, gain: 0.24 * k, to: 70 }); };
  const squish = (k) => {
    A.noise(0.11, { f: 1100, q: 1.1, gain: 0.26, type: 'lowpass', to: 260 });
    A.tone(230 + k * 26, { dur: 0.12, gain: 0.2, to: 110 + k * 12 });
    A.tone(1500 + k * 90, { dur: 0.035, type: 'triangle', gain: 0.035, when: 0.02 });
  };
  const blip = (k) => A.tone(170 + k * 260, { dur: 0.07, gain: 0.07, to: 230 + k * 300 });
  const dripSnd = () => { A.tone(rand(620, 820), { dur: 0.06, gain: 0.08, to: 260 }); A.noise(0.04, { f: 1800, q: 2, gain: 0.05 }); };
  const twistSnd = () => { A.tone(520, { dur: 0.25, type: 'triangle', gain: 0.08, to: 880 }); A.noise(0.18, { f: 2400, q: 3, gain: 0.08 }); };
  const chime = () => [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => A.tone(f, { dur: 1.2, type: 'triangle', gain: 0.06, when: i * 0.07 }));
  const whoosh = () => A.noise(0.5, { f: 400, q: 0.8, gain: 0.1, to: 2400 });
  const buzz = (ms) => { if (reduced || !navigator.vibrate || !navigator.userActivation?.hasBeenActive) return; try { navigator.vibrate(ms); } catch (_) { /* noop */ } };

  // ---------- DOM
  const H = hint(root, '');
  // copyedit binds a path once per element, so every dynamic line gets a fresh span
  const slot = (host, path) => { host.innerHTML = `<span data-copy="${C(path)}"></span>`; };
  const setHint = (path, delay = 260) => { H.hide(); later(() => { slot(H.el.firstChild, `hint.${path}`); bindCopy(root); H.show(); }, delay); };
  const shield = (x) => ['pointerdown', 'keydown', 'keyup'].forEach((ev) => x.addEventListener(ev, (e) => e.stopPropagation()));
  const stepsEl = document.createElement('div'); stepsEl.className = 'dp-steps'; stepsEl.setAttribute('aria-hidden', 'true');
  stepsEl.innerHTML = ['roll', 'fill', 'pleat', 'coat'].map((k) => `<span data-copy="${C(`steps.${k}`)}"></span>`).join('');
  root.appendChild(stepsEl);
  const stepSpans = [...stepsEl.children];
  const setStep = (n) => stepSpans.forEach((s, i) => { s.classList.toggle('on', i === n); s.classList.toggle('ok', i < n); });
  const countEl = document.createElement('div'); countEl.className = 'dp-count off'; countEl.setAttribute('aria-live', 'polite');
  countEl.innerHTML = `<b>0</b><span data-copy="${C('pleats')}"></span>`; root.appendChild(countEl);
  const countB = countEl.querySelector('b');
  const meter = document.createElement('div'); meter.className = 'dp-meter off'; meter.setAttribute('aria-hidden', 'true');
  meter.innerHTML = `<i style="left:${(BAND[0] / FILL_MAX) * 100}%;right:${100 - (BAND[1] / FILL_MAX) * 100}%"></i><u></u>`; root.appendChild(meter);
  const meterU = meter.querySelector('u');
  const sealBtn = document.createElement('button'); sealBtn.type = 'button'; sealBtn.className = 'dp-seal off'; sealBtn.innerHTML = `<span data-copy="${C('seal')}"></span>`; root.appendChild(sealBtn); shield(sealBtn);
  const res = document.createElement('div'); res.className = 'dp-res'; res.setAttribute('aria-live', 'polite');
  res.innerHTML = `<div class="k"><span data-copy="${C('result.kicker')}"></span> <span class="no"></span> <span data-copy="${C('result.of')}"></span> ${MAXN}</div>
    <span class="l n"><span></span></span>
    <span class="l v"><span><b class="pc"></b> <span data-copy="${C('pleats')}"></span> · <span class="td"></span></span></span>
    <span class="l f"><span></span></span>`;
  root.appendChild(res);
  const acts = document.createElement('div'); acts.className = 'dp-acts off';
  acts.innerHTML = `<button type="button" class="a"><span data-copy="${C('result.another')}"></span></button><button type="button" class="d"><span data-copy="${C('result.done')}"></span></button>`;
  root.appendChild(acts); shield(acts);
  const [btnAnother, btnDone] = acts.querySelectorAll('button');
  const sw = document.createElement('div'); sw.className = 'dp-sw off';
  sw.innerHTML = `<div class="nm" aria-live="polite"></div><div class="row"></div>`; root.appendChild(sw); shield(sw);
  const swName = sw.querySelector('.nm');
  const swBtns = Object.keys(COATINGS).map((id) => {
    const b = document.createElement('button'); b.type = 'button'; b.style.background = SWATCH[id]; b.setAttribute('aria-pressed', 'false');
    b.setAttribute('aria-label', copy.coatings[id]); b.dataset.id = id; b.onclick = () => pickFinish(id); sw.querySelector('.row').appendChild(b); return b;
  });
  bindCopy(root);

  // ---------- state machine
  let step = 'roll', stepT = 0, t = 0, lastTap = 0, endY = 0, wrapH = 0, kbRoll = 0, doneFired = false;
  const made = [];       // { coating, pleats, tidy, fill, leaked }
  let cur = null;        // current coat material id
  const timers = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const go = (s) => { step = s; stepT = 0; };
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.15), hitP = new THREE.Vector3(), ndc = new THREE.Vector2();
  const toBoard = (p) => { ndc.set(p.nx, p.ny); ray.setFromCamera(ndc, camera); return ray.ray.intersectPlane(plane, hitP) ? hitP : null; };
  let dragging = false, rollDist = 0, rollSpeed = 0;

  const toFill = () => {
    go('fill'); setStep(1); setHint('fill');
    Object.assign(F, { state: 'spoon', amt: 0, y: 1.6, x: 0, z: 0 }); fill.visible = true; fill.material = fillMat;
    Object.assign(SP, { y: 4.5, tilt: 0, tiltV: 0 }); spoon.visible = true; meter.classList.remove('off'); whoosh();
  };
  const toPleat = () => { go('pleat'); setStep(2); setHint('pleat'); countEl.classList.remove('off'); countB.textContent = '0'; meter.classList.add('off'); };
  const toPour = () => {
    go('pour'); setStep(3); setHint('pick'); countEl.classList.add('off');
    cur = null; swName.innerHTML = ''; swBtns.forEach((b) => b.setAttribute('aria-pressed', 'false')); sw.classList.remove('off');
    wGeo.computeBoundingBox();
    PO.top = Math.max(wGeo.boundingBox.max.y, fill.visible ? fill.position.y - W.hop + 0.36 * fill.scale.y : 0) + 0.08;
    PO.front = PO.top + 0.25; PO.done = false; PO.on = 0;
  };
  // choose the metal: swaps the pour material (the dough stays until you pour)
  const pickFinish = (id) => {
    if (step !== 'pour' || PO.holding || PO.front < PO.top) return;
    const first = !cur; cur = id;
    swBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
    slot(swName, `coatings.${id}`); bindCopy(root);
    const old = coatMesh.material !== wMat ? coatMesh.material : null;
    const cm = liquid(COATINGS[id](), U, 1); cm.side = THREE.DoubleSide;
    coatMesh.material = cm; fillCoat.material = cm; stream.material = cm;
    coatMesh.visible = true; fillCoat.visible = true;
    if (old) later(() => old.dispose(), 600);   // after the next frames have switched over
    A.tone(660 * Math.pow(2, swBtns.findIndex((b) => b.dataset.id === id) / 6), { dur: 0.25, type: 'triangle', gain: 0.06 }); W.sqV -= 1.2; buzz(6);
    if (first) setHint('pour', 120);
  };
  const stats = () => {
    const sorted = W.pleats.map((p) => ((p.phi % TAU) + TAU) % TAU).sort((a, b) => a - b);
    const gaps = sorted.map((a, i) => { let g = sorted[(i + 1) % sorted.length] - a; if (g <= 0) g += TAU; return g; });
    const mean = TAU / Math.max(1, gaps.length);
    const dev = Math.sqrt(gaps.reduce((acc, g) => acc + (g - mean) ** 2, 0) / Math.max(1, gaps.length)) / mean;
    const sloppy = W.pleats.filter((p) => p.sl > 0.4).length / Math.max(1, W.pleats.length);
    const evenness = clamp(1 - dev * 1.4 - sloppy * 0.35);
    const deg = (a) => +((((a % TAU) + TAU) % TAU) * 180 / Math.PI).toFixed(1);
    return {
      pleats: W.pleats.length, evenness: +evenness.toFixed(2), tidy: evenness >= 0.55, fill: +F.amt.toFixed(2), leaked: F.amt > 1.05,
      // enough to rebuild the same shape: pleat angles (degrees, dumpling frame, in pinch order), fold size, width, lean
      shape: { pleats: W.pleats.map((p) => ({ deg: deg(p.phi), amp: +p.a.toFixed(2), width: +p.w.toFixed(2), lean: +p.lean.toFixed(2) })), twist: +W.twistT.toFixed(2), crown: +crownOf(W.pleats.length).toFixed(2), bulge: +W.bulge.toFixed(2) },
    };
  };

  const pinch = (phi, gap) => {
    const k = W.pleats.length;
    // quick taps are sloppy: uneven fold size and width, leaning to one side
    const sl = clamp((0.45 - gap) / 0.3);
    W.pleats.push({ phi, sl, a: rand(0.9, 1.1) * (1 + 0.3 * sl) + rand(-0.25, 0.25) * sl, w: 1 + rand(-0.12, 0.12) + sl * rand(-0.35, 0.7), lean: rand(-0.05, 0.05) + sl * rand(-0.55, 0.55), k: 0 });
    const n = k + 1;
    W.cT = 0.86 * (1 - Math.exp(-n / 3.6));
    W.sqV -= 2.2; W.hopV += 1.2;
    const lp = phi - wrapper.rotation.y; W.tvx += Math.cos(-lp) * 1.4; W.tvz += Math.sin(-lp) * 1.4;
    squish(Math.min(k, 12)); buzz(8);
    countB.textContent = String(n); countB.classList.remove('bump'); void countB.offsetWidth; countB.classList.add('bump');
    // pincer beads at the rim
    const pc = pincers[pincerI++ % pincers.length];
    const rr = W.R * lerp(1, 0.62, W.c), ang = phi - wrapper.rotation.y;
    pc.g.position.set(Math.cos(ang) * rr, 0.12 + W.c * 0.45, Math.sin(ang) * rr); pc.g.rotation.y = -ang; pc.t = 0; pc.g.visible = true;
    // overfilled: it squeezes out
    const over = clamp((F.amt - 1.05) / 0.35);
    if (over > 0 && n >= 3 && Math.random() < 0.35 + over * 0.6) {
      later(() => { drip(new THREE.Vector3(Math.cos(ang) * rr * 0.9, 0.35 + W.c * 0.4, Math.sin(ang) * rr * 0.9), new THREE.Vector3(Math.cos(ang) * 1.3, 1.4, Math.sin(ang) * 1.3), rand(0.8, 1.3)); dripSnd(); }, 90);
    }
    if (n >= MINP && step === 'pleat') { sealBtn.classList.remove('off'); if (n === MINP) setHint('seal', 120); }
    if (n >= MAXP) later(seal, 260);
  };
  const seal = () => {
    if (step !== 'pleat') return;
    go('sealing'); sealBtn.classList.add('off'); H.hide();
    W.cT = 1; W.twistT = rand(0.18, 0.3) * (Math.random() < 0.5 ? -1 : 1); twistSnd(); squish(6); W.sqV -= 3.5; W.hopV += 2;
    if (F.amt > 1.05) later(() => { for (let i = 0; i < 2; i++) { const a = rand(0, TAU); drip(new THREE.Vector3(0, wrapH + 0.1, 0), new THREE.Vector3(Math.cos(a) * 1.2, 1.8, Math.sin(a) * 1.2), rand(0.9, 1.4)); } dripSnd(); splat(0.6); }, 320);
    later(toPour, 900);
  };
  sealBtn.onclick = () => { buzz(12); seal(); };

  const showResult = () => {
    go('result'); setStep(4); H.hide();
    const st = stats();
    made.push({ coating: cur, ...st });
    const n = made.length;
    res.querySelector('.no').textContent = String(n);
    slot(res.querySelector('.n>span'), `coatings.${cur}`);
    res.querySelector('.pc').textContent = String(st.pleats);
    slot(res.querySelector('.td'), `fold.${st.tidy ? 'tidy' : 'messy'}`);
    const fk = st.leaked ? 'over' : st.fill < BAND[0] ? 'lean' : st.fill > BAND[1] ? 'full' : 'right';
    slot(res.querySelector('.f>span'), `fill.${fk}`);
    bindCopy(root);
    root.classList.add('dp-result'); res.classList.add('on');
    btnAnother.hidden = n >= MAXN;
    acts.classList.remove('off');
  };

  const art = () => {
    // all dumplings together, 3/4 view, transparent
    const objs = [wrapper, fill];
    const keep = parked.map((g) => ({ g, p: g.position.clone(), s: g.scale.x }));
    const ARR = parked.length === 1 ? [[-0.95, -0.5]] : [[-0.8, -0.75], [0.8, -0.75]];
    parked.forEach((g, i) => { g.position.set(ARR[i][0], 0, ARR[i][1]); g.scale.setScalar(0.9); objs.push(g); });
    const vis = stream.visible; stream.visible = false;
    let url = '';
    try { url = snapshot(S, objs, { size: 512, dir: [0, 0.85, 1], pad: 1.1 }); } catch (_) { /* noop */ }
    keep.forEach(({ g, p, s }) => { g.position.copy(p); g.scale.setScalar(s); });
    stream.visible = vis;
    return url;
  };
  btnDone.onclick = () => {
    if (doneFired || step !== 'result') return;
    doneFired = true; buzz(10); chime();
    onDone({ count: made.length, coatings: made.map((m) => m.coating), art: art(), dumplings: made.map(({ coating, pleats, evenness, tidy, fill: f, leaked, shape: sh }) => ({ coating, pleats, evenness, tidy, fill: f, leaked, shape: sh })) });
  };
  btnAnother.onclick = () => {
    if (step !== 'result' || made.length >= MAXN) return;
    buzz(8); whoosh();
    // freeze this one as a separate object (plain coating, no pour front) and send it to the back
    const g = new THREE.Group();
    const mat = COATINGS[cur](); mat.side = THREE.DoubleSide;
    const m1 = new THREE.Mesh(wGeo.clone(), mat); m1.position.copy(wrapper.position); m1.rotation.copy(wrapper.rotation); m1.scale.copy(wrapper.scale); g.add(m1);
    if (fill.visible) { const m2 = new THREE.Mesh(fillGeo, mat); m2.position.copy(fill.position); m2.rotation.copy(fill.rotation); m2.scale.copy(fill.scale); g.add(m2); }
    const slot = SLOTS[parked.length];
    g.userData = { from: new THREE.Vector3(0, 0, 0), to: new THREE.Vector3(slot[0], 0, slot[1]), ry: slot[2], k: 0 };
    world.add(g); parked.push(g);
    reset();
  };

  const reset = () => {
    res.classList.remove('on'); acts.classList.add('off'); root.classList.remove('dp-result');
    go('roll'); setStep(0);
    Object.assign(W, { R: R_START, dome: 0.5, c: 0, cV: 0, cT: 0, twist: 0, twistT: 0, pleats: [], sq: 0, sqV: -2, hop: 0, hopV: 2, ovalX: 1, bulge: 0, tx: 0, tz: 0, tvx: 0, tvz: 0 });
    Object.assign(F, { x: 0, z: 0, y: 1.6, vy: 0, state: 'off', sq: 0, sqV: 0, amt: 0, holding: false }); fill.visible = false; fillCoat.visible = false;
    Object.assign(PIN, { z: 1.6, zT: 1.6, x: 0, roll: 0, gone: 0 });
    Object.assign(PO, { front: 10, on: 0, holding: false, done: false }); U.front.value = 100; U.seed.value = rand(0, 6.28);
    coatMesh.visible = false; stream.visible = false; spoon.visible = false;
    drips.forEach((d) => { d.live = false; d.m.visible = false; });
    rollDist = 0; lastTap = 0; cur = null;
    sealBtn.classList.add('off'); countEl.classList.add('off'); meter.classList.add('off'); sw.classList.add('off');
    setHint('roll');
  };

  const startPour = () => { PO.holding = true; H.hide(); sw.classList.add('off'); if (!pourL) pourL = loopNoise(1300, 0.7); };
  const endPour = () => { PO.holding = false; loopStop(pourL); pourL = null; if (step === 'pour' && !PO.done) setHint('keep', 400); };
  const endScoop = () => {
    if (!F.holding) return; F.holding = false;
    if (F.amt < 0.15) { setHint('more', 100); return; }
    F.state = 'drop'; F.vy = 0.5; SP.tiltV = 9; meter.classList.add('off'); H.hide();
  };

  const unbind = pointer(root, {
    down(p, e) {
      if (!L.running) return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      const kb = e?.type === 'keydown';
      if (step === 'roll') {
        H.hide();
        if (kb) { kbRoll = 0.45; dragging = true; PIN.zT = PIN.z > 0 ? -1.2 : 1.2; return; }
        const h = toBoard(p); dragging = true; if (!rumble) rumble = loopNoise(260, 1.5, 'lowpass');
        if (h) { PIN.zT = clamp(h.z, -1.9, 1.9); PIN.x = clamp(h.x * 0.3, -0.4, 0.4); }
      } else if (step === 'fill' && F.state === 'spoon') {
        F.holding = true; H.hide(); buzz(6);
      } else if (step === 'pleat' && W.pleats.length < MAXP) {
        H.hide();
        const now = performance.now();
        const gap = lastTap ? clamp((now - lastTap) / 1000, 0.08, 1.2) : 0.6; lastTap = now;
        let phi;
        const hb = kb ? null : toBoard(p);
        const rimR = W.R * lerp(1, 0.62, W.c);
        if (hb && Math.hypot(hb.x, hb.z) > rimR * 0.45) phi = Math.atan2(hb.z, hb.x) + wrapper.rotation.y + rand(-0.04, 0.04);
        else {
          // a tap in the middle fills the biggest gap; quick taps land sloppier
          const sorted = W.pleats.map((q) => ((q.phi % TAU) + TAU) % TAU).sort((a, b) => a - b);
          let best = -Math.PI / 2, bg = -1;
          if (sorted.length) sorted.forEach((a, i) => { let g = (sorted[(i + 1) % sorted.length] - a); if (g <= 0) g += TAU; if (g > bg) { bg = g; best = a + g / 2; } });
          phi = best + (0.6 - Math.min(0.6, gap)) * rand(-0.9, 0.9) + rand(-0.06, 0.06);
        }
        pinch(phi, gap);
      } else if (step === 'pour' && !PO.done) {
        if (!cur) { setHint('pick', 0); W.sqV -= 1; return; }
        startPour(); buzz(6);
      }
    },
    move(p, isDown) {
      if (!isDown || !dragging || step !== 'roll' || kbRoll > 0) return;
      const h = toBoard(p); if (!h) return;
      PIN.zT = clamp(h.z, -1.9, 1.9); PIN.x = damp(PIN.x, clamp(h.x * 0.3, -0.4, 0.4), 8, 0.016);
    },
    up() {
      if (kbRoll <= 0) dragging = false;
      loopStop(rumble); rumble = null;
      if (step === 'fill') endScoop();
      if (step === 'pour' && PO.holding) endPour();
    },
  });

  const L = loop((dt) => {
    t += dt; stepT += dt;
    const wob = reduced ? 0.25 : 1;

    // ---- roll
    if (kbRoll > 0) { kbRoll -= dt; if (kbRoll <= 0) dragging = false; }
    PIN.gone = damp(PIN.gone, step === 'roll' ? 0 : 1, 4, dt);
    if (step === 'roll') {
      const prevZ = PIN.z;
      PIN.z = damp(PIN.z, PIN.zT, 18, dt);
      const dz = PIN.z - prevZ;
      PIN.roll -= dz / 0.15;
      rollSpeed = damp(rollSpeed, Math.abs(dz) / dt, 10, dt);
      loopSet(rumble, Math.min(0.3, (Math.abs(PIN.z) < W.R + 0.2 ? rollSpeed * 0.4 : rollSpeed * 0.1) * 0.25), 180 + rollSpeed * 100);
      if (Math.abs(PIN.z) < W.R + 0.15 && dragging) {
        rollDist += Math.abs(dz);
        const k = clamp(rollDist / 4.6);
        W.R = lerp(R_START, R_FULL, 1 - Math.pow(1 - k, 1.6));
        W.dome = lerp(0.5, 0.02, Math.pow(k, 0.7));
        W.ovalX = 1 - 0.12 * Math.sin(k * Math.PI);
        if (Math.abs(dz) > 0.02) { W.sqV -= Math.abs(dz) * 3; if (Math.random() < 0.3) emit(1, new THREE.Vector3(rand(-1, 1), 0.1, PIN.z), 0.2, 0.2, 0.5); }
        if (k >= 1) { dragging = false; kbRoll = 0; loopStop(rumble); rumble = null; W.sqV -= 3; splat(0.5); later(toFill, 250); go('rolled'); }
      }
    }
    pin.position.set(PIN.x + PIN.gone * 4.5, 0.15 + W.dome * 0.6 * ss(0.4, 0, Math.abs(PIN.z) / Math.max(0.3, W.R)) + PIN.gone * 0.8, PIN.z);
    pin.rotation.set(PIN.roll, 0, 0);
    pin.visible = PIN.gone < 0.98;

    // ---- spoon + filling
    const spoonOn = step === 'fill' && F.state === 'spoon';
    SP.y = damp(SP.y, spoonOn || (step === 'fill' && stepT < 1.6) ? 1.55 : 4.5, spoonOn ? 6 : 3, dt);
    SP.x = Math.sin(t * 1.3) * 0.22 * wob;
    SP.tiltV += (-SP.tilt * 60 - SP.tiltV * 6) * dt + (F.state === 'drop' && SP.tilt < 0.9 ? 30 * dt : 0); SP.tilt += SP.tiltV * dt;
    spoon.position.set(SP.x, SP.y, 0.15); spoon.rotation.set(0, 0, -SP.tilt * 0.9 + (F.holding ? Math.sin(t * 30) * 0.01 : 0));
    spoon.visible = SP.y < 4.4;
    if (F.state === 'spoon') {
      if (F.holding) {
        const prev = F.amt;
        F.amt = Math.min(FILL_MAX, F.amt + dt * (0.55 - F.amt * 0.08));
        F.blip -= dt; if (F.blip <= 0) { F.blip = 0.16; blip(F.amt / FILL_MAX); }
        if (F.amt > 1.1 && Math.random() < dt * 2.2) { drip(new THREE.Vector3(SP.x + rand(-0.3, 0.3), SP.y - 0.05, 0.15 + rand(-0.15, 0.15)), new THREE.Vector3(rand(-0.3, 0.3), -0.2, rand(-0.2, 0.2)), rand(0.6, 0.9)); }
        if (prev < BAND[1] && F.amt >= BAND[1]) buzz(4);
        F.sqV += Math.sin(t * 17) * 3 * dt;
      }
      F.x = SP.x; F.y = SP.y + 0.04 + 0.2 * fillScale() * 0.6; F.z = 0.15;
      meterU.style.width = `${(F.amt / FILL_MAX) * 100}%`; meter.classList.toggle('hot', F.amt > 1.05);
    } else if (F.state === 'drop') {
      F.vy -= dt * 22; F.y += F.vy * dt; F.x = damp(F.x, F.x * 0.6, 2, dt);
      const rest = 0.3 * fillScale() * 0.9;
      if (F.y <= rest) {
        F.y = rest; F.state = 'rest'; F.sqV = -8; splat(0.7 + F.amt * 0.3); W.sqV -= 2 + F.amt * 2; W.hopV += 0.6;
        W.bulge = clamp((F.amt - BAND[1]) / 0.5);
        emit(6, new THREE.Vector3(F.x, 0.1, F.z), 0.3, 0.25, 0.5);
        if (F.amt > 1.05) for (let i = 0; i < 2; i++) { const a = rand(0, TAU); drip(new THREE.Vector3(F.x, 0.3, F.z), new THREE.Vector3(Math.cos(a) * 1.4, 1.2, Math.sin(a) * 1.4), rand(0.7, 1.1)); }
        later(toPleat, 450);
      }
    }
    if (F.state === 'rest') { F.x = damp(F.x, 0, 3 * W.c + 0.5, dt); F.z = damp(F.z, 0, 3 * W.c + 0.5, dt); }
    F.sqV += (-F.sq * 260 - F.sqV * 12) * dt; F.sq += F.sqV * dt;
    const fs = fillScale() * (1 - (F.amt > 1.05 ? 0.15 : 0.42) * ss(0.4, 1, W.c));   // tucked inside; overfill still pokes out
    fill.position.set(F.x, F.y + (F.state === 'rest' ? Math.max(0, wrapH * 0.42 - 0.3 * fs) * ss(0.3, 1, W.c) : 0) + W.hop, F.z);
    fill.scale.set((1 - F.sq * 0.5) * fs, (1 + F.sq) * fs * (F.state === 'rest' ? 0.85 : 1), (1 - F.sq * 0.5) * fs);
    if (F.state === 'spoon') fill.rotation.y += dt * 0.8;

    // ---- drips
    drips.forEach((d) => {
      if (!d.live) return;
      if (d.m.position.y > 0.03) {
        d.v.y -= dt * 14; d.m.position.addScaledVector(d.v, dt);
        if (Math.hypot(d.m.position.x, d.m.position.z) > 2.2) d.v.multiplyScalar(0.5);
        if (d.m.position.y <= 0.03) { d.m.position.y = 0.03; d.sqV = -9; if (Math.random() < 0.6) dripSnd(); }
        d.m.scale.setScalar(d.s);
      } else {
        d.sqV += (-d.sq * 200 - d.sqV * 10) * dt; d.sq += d.sqV * dt;
        const flat = 0.45 + d.sq * 0.4;
        d.m.scale.set(d.s * (1.25 - d.sq * 0.4), d.s * flat, d.s * (1.25 - d.sq * 0.4));
      }
    });

    // ---- pleats + closure (springs, so every tap squashes)
    W.pleats.forEach((p) => (p.k = damp(p.k, 1, 14, dt)));
    W.cV += ((W.cT - W.c) * 90 - W.cV * 11) * dt; W.c = clamp(W.c + W.cV * dt, 0, 1);
    W.twist = damp(W.twist, W.twistT, 5, dt);
    W.sqV += (-W.sq * 220 - W.sqV * 12) * dt; W.sq += W.sqV * dt;
    W.hopV -= dt * 14; W.hop = Math.max(0, W.hop + W.hopV * dt * 0.12); if (W.hop === 0 && W.hopV < 0) W.hopV = 0;
    W.tvx += (-W.tx * 160 - W.tvx * 9) * dt; W.tx += W.tvx * dt * 0.06;
    W.tvz += (-W.tz * 160 - W.tvz * 9) * dt; W.tz += W.tvz * dt * 0.06;
    pincers.forEach((pc) => {
      if (pc.t >= 1) { pc.g.visible = false; return; }
      pc.t = Math.min(1, pc.t + dt * 2.6);
      const close = ss(0, 0.25, pc.t), fade = 1 - ss(0.55, 1, pc.t);
      const sp = lerp(0.2, 0.06, close);
      pc.a.position.set(0, 0, -sp); pc.b.position.set(0, 0, sp);
      pc.g.scale.setScalar(fade * (1 + 0.25 * (1 - close)));
    });

    // ---- pour
    if (step === 'pour') {
      if (PO.holding && !PO.done) {
        PO.front -= dt * (PO.top + 0.4) / 2.1;
        loopSet(pourL, 0.11, 1100 + (PO.top - PO.front) * 500);
        if (Math.random() < dt * 4) W.sqV -= 0.4;
        if (PO.front < -0.12) {
          PO.done = true; PO.holding = false; loopStop(pourL); pourL = null;
          chime(); W.hopV = 3.2; W.sqV -= 4; flash.material.opacity = 1; flash.scale.setScalar(0.4); buzz(14);
          emit(16, new THREE.Vector3(0, 0.4, 0), 0.8, 1.2, 1.1);
          go('reveal');
          later(showResult, 1300);
        }
      }
    }
    PO.on = damp(PO.on, PO.holding ? 1 : 0, PO.holding ? 14 : 8, dt);
    if (step === 'pour' || step === 'reveal') {
      U.front.value = world.position.y + PO.front;
      U.center.value.copy(world.position);
      const topY = PO.top + W.hop;
      stream.visible = PO.on > 0.02;
      stream.position.set(0, topY - 0.05, 0);
      stream.scale.set(PO.on * (1 + Math.sin(t * 40) * 0.08), 6, PO.on * (1 + Math.cos(t * 37) * 0.08));
    }
    const gOp = step === 'pleat' && W.pleats.length < 2 ? 0.3 + 0.25 * Math.sin(t * 4) : 0;
    guide.material.opacity = damp(guide.material.opacity, gOp, 6, dt); guide.visible = guide.material.opacity > 0.01;
    guide.scale.setScalar(W.R * lerp(1.06, 0.7, W.c)); guide.position.y = 0.03 + W.c * 0.3;
    flash.material.opacity = damp(flash.material.opacity, 0, 3, dt); flash.scale.setScalar(damp(flash.scale.x, 2.2, 3, dt));

    // ---- parked dumplings slide to the back
    parked.forEach((g) => {
      const u = g.userData; u.k = Math.min(1, u.k + dt * 1.4); const e = ss(0, 1, u.k);
      g.position.lerpVectors(u.from, u.to, e); g.position.y = Math.sin(e * Math.PI) * 0.8;
      g.scale.setScalar(lerp(1, 0.5, e)); g.rotation.y = u.ry * e;
    });

    // ---- shape + squash
    wrapH = shape();
    const sq = W.sq * wob;
    wrapper.scale.set(1 - sq * 0.4, 1 + sq, 1 - sq * 0.4);
    wrapper.position.y = W.hop;
    // result: one slow turn so the pleats show under the metal
    const turn = step === 'result' ? ss(0.4, reduced ? 0.5 : 3.4, stepT) * TAU : 0;
    wrapper.rotation.set(W.tz * wob, W.c * 0.3 + Math.sin(t * 0.4) * 0.05 * wob + turn, -W.tx * wob);

    // ---- puffs
    for (let i = 0; i < NP; i++) {
      if (pLife[i] >= 1) continue;
      pLife[i] = Math.min(1, pLife[i] + dt * 0.7);
      pPos[i * 3] += pVel[i].x * dt; pPos[i * 3 + 1] += pVel[i].y * dt; pPos[i * 3 + 2] += pVel[i].z * dt;
      pVel[i].multiplyScalar(1 - dt * 0.8);
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.life.needsUpdate = true; pGeo.attributes.size.needsUpdate = true;

    // ---- camera: a touch closer each step; low and centred under the result text at the end
    endY = damp(endY, step === 'result' ? 1 : 0, 2.2, dt);
    const stepZoom = (portrait ? { fill: 0.9, pleat: 0.64, sealing: 0.5, pour: 0.44, reveal: 0.38, result: 0.36 } : { fill: 0.95, pleat: 0.82, sealing: 0.68, pour: 0.6, reveal: 0.56, result: 0.6 })[step] ?? 1;
    const dz = damp(camera.userData.z ?? dist, dist * stepZoom, 2.5, dt); camera.userData.z = dz;
    world.position.set(0, 0, 0);
    const elev = damp(camera.userData.e ?? 0.78, { roll: 0.8, rolled: 0.8, fill: 0.7, pleat: 0.62, sealing: 0.56, pour: 0.52, reveal: 0.56, result: 0.6 }[step] ?? 0.78, 2.5, dt); camera.userData.e = elev;
    camDir.set(0, elev, Math.sqrt(1 - elev * elev));
    camera.position.copy(camDir).multiplyScalar(dz);
    const look = { fill: 0.55, sealing: 0.35, pour: 0.42, reveal: 0.4 }[step] ?? 0.3;
    camera.userData.ly = damp(camera.userData.ly ?? 0.3, look + endY * (portrait ? 0.32 : 0.5), 3, dt);
    camera.lookAt(0, camera.userData.ly, 0);
    S.render();
  });

  wrapH = shape();
  setStep(0);
  S.render();
  return {
    start() { L.start(); if (step === 'roll' && stepT < 0.5) setHint('roll'); },
    stop() { L.stop(); loopStop(rumble); rumble = null; loopStop(pourL); pourL = null; dragging = false; },
    destroy() {
      L.stop(); loopStop(rumble); loopStop(pourL); A.stopAll(); timers.forEach(clearTimeout); unbind();
      parked.forEach((g) => g.traverse((o) => { if (o.isMesh && o.geometry !== fillGeo) o.geometry.dispose(); }));
      S.dispose();
    },
  };
}
