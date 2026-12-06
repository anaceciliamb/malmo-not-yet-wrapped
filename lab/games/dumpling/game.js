// Chapter 2 · 18:00 Såjja · MAKE A DUMPLING
// One action at a time, ~30 s per dumpling:
//   1 roll    drag the pin; the dough ball spreads into a wrapper
//   2 fill    hold to scoop (pitch rises as it fills), let go to drop. Too much and it bulges, then leaks.
//   3 pleat   tap the edge: each tap pinches a pleat where you tapped and it stays in the final shape. Seal at 5+ (or 14).
//   4 coat    six cups of liquid metal, each named on the table: tap (or drag) one to lift it over the dumpling
//             (the rest go away), then hold to tip it and pour.
// Then: make another (up to 3) or done. onDone({ count, coatings[], art, dumplings[] }).
import { THREE, PAL, stage, chrome, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand, ss, snapshot } from '../_kit/kit.js';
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
  // the outro after Done (like the drink's): how many, then the stop
  end: { one: 'One dumpling.', many: '{n} dumplings.', stop: '18:00. Dinner.' },
});
const C = (p) => `dumpling:${p}`;

const P = PAL.sajja;
const NR = 48, NS = 192;               // wrapper rings x segments (+1 seam column for clean UVs)
const MAXP = 20, MINP = 3, MAXN = 3;   // pleats, pleats before sealing, dumplings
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

const crownOf = (n) => clamp((n - 5) / 12);   // 0 fat pouch .. 1 tight crown
const tacoOf = (n) => (n <= 3 ? 1 : n === 4 ? 0.85 : 0); // sealed with this few: a folded half-moon (only ever the final shape)
const mulberry = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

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
  // the rolled edge: a soft round bead of dough along the rim, so edges never read as thin blades
  const BM = 10, bPos = new Float32Array((NS + 1) * (BM + 1) * 3), bNor = new Float32Array(bPos.length), bIdx = [];
  for (let j = 0; j < NS; j++) for (let k = 0; k < BM; k++) { const a = j * (BM + 1) + k, b = a + BM + 1; bIdx.push(a, a + 1, b, b, a + 1, b + 1); }
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3).setUsage(THREE.DynamicDrawUsage));
  bGeo.setAttribute('normal', new THREE.BufferAttribute(bNor, 3).setUsage(THREE.DynamicDrawUsage));
  { const bUv = new Float32Array((NS + 1) * (BM + 1) * 2); for (let j = 0; j <= NS; j++) for (let k = 0; k <= BM; k++) { const o = (j * (BM + 1) + k) * 2; bUv[o] = j / NS; bUv[o + 1] = 1 - 0.02 * k / BM; } bGeo.setAttribute('uv', new THREE.BufferAttribute(bUv, 2)); }
  bGeo.setIndex(bIdx);
  const bMat = liquid(new THREE.MeshPhysicalMaterial({ color: '#efe5d6', roughness: 0.78, sheen: 0.25, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.8, envMapIntensity: 0.55, side: THREE.DoubleSide, emissive: '#2a1510', emissiveIntensity: 0.15 }), U, -1);
  const bead = new THREE.Mesh(bGeo, bMat); bead.frustumCulled = false; wrapper.add(bead);
  const beadCoat = new THREE.Mesh(bGeo, bMat); beadCoat.visible = false; beadCoat.frustumCulled = false; bead.add(beadCoat);

  // per-dumpling seeded quirks, so the same play never gives the same dumpling
  const seedForm = (seed) => {
    const r = mulberry(seed), R2 = (a, b) => a + (b - a) * r();
    return {
      seed, h2: R2(0, TAU), h3: R2(0, TAU), wr: R2(0, TAU), lump2: R2(0, TAU), lump3: R2(0, TAU), u0: R2(0.03, 0.1),
      squash: R2(0.84, 1.12), tiltA: R2(0, TAU), tilt: R2(0.02, 0.11), dentA: R2(0, TAU), dentT: R2(0.45, 0.78), dent: r() < 0.75 ? R2(0.05, 0.14) : 0,
      droop: R2(0, TAU), taco: R2(0, Math.PI), splitA: R2(0, TAU), twistDir: r() < 0.5 ? -1 : 1,
    };
  };
  const newSeed = () => (Math.random() * 2 ** 31) | 0;
  const W0 = { R: R_START, dome: 0.5, c: 0, cV: 0, cT: 0, twist: 0, twistT: 0, pleats: [], sq: 0, sqV: 0, hop: 0, hopV: 0, ovalX: 1, bulge: 0, tx: 0, tz: 0, tvx: 0, tvz: 0,
    lopX: 0, lopZ: 0, uneven: 0, sag: 0, split: 0, kg: 0, ks: 0, kn: 0, sealed: 0, tk: 0, tkT: 0 };
  const W = { ...W0, f: seedForm(newSeed()) };
  // what the pleats add up to: how bunched they are (lean), where the big gaps are (flaps), and taco vs crown
  const derive = () => {
    const n = W.pleats.length;
    let cx = 0, cz = 0; W.pleats.forEach((p) => { cx += Math.cos(p.phi); cz += Math.sin(p.phi); });
    const grow = W.sealed ? 1 : ss(3, 9, n);
    const cl = n >= 2 ? clamp((Math.hypot(cx, cz) / n - 0.22) / 0.55) * grow : 0;
    const taco = W.tk, flaps = [];
    if (n >= 2) {
      const sorted = W.pleats.map((p) => ((p.phi % TAU) + TAU) % TAU).sort((a, b) => a - b);
      // only the wrap-around gap adds a full turn (two pleats on the same spot are a zero gap, not a 360° one)
      sorted.forEach((a, i) => { let g = sorted[(i + 1) % n] - a; if (i === n - 1) g += TAU; const amt = 0.6 * clamp((g - 1.15) / 1.5) * (1 - taco) * grow; if (amt > 0.02) flaps.push({ phi: a + g / 2, amt, w: Math.min(g * 0.16, 0.42) }); });
    }
    return { n, crown: crownOf(n), taco, cl, clA: Math.atan2(cz, cx), flaps };
  };
  // Pleats are real geometry: each pinch is a fold ridge at the angle you tapped (wrapper frame), running from the
  // shoulder up into the knot. Few pleats: a folded half-moon. Many even ones: narrow ridges, a tight tall crown.
  // Fast pinches crumple, overlap and lean; gaps leave flaps; bunched pleats pull it over; the roll, the scoop and the
  // seal each leave their mark (lopsided wall, sag and wrinkles, lumps and a split seam, gaping/squashed/twisted knot).
  let sig = '', maxY = 0;
  const OOZ = new THREE.Vector3(), SH = { lx: 0, lz: 0, open: 0 }, RIM = { r: 1, y: 0 };
  const shape = () => {
    const f = W.f;
    const key = [W.R, W.c, W.twist, W.dome, W.bulge, W.ovalX, W.lopX, W.lopZ, W.uneven, W.sag, W.split, W.kg, W.ks, W.kn, W.tk, W.sealed, f.seed, ...W.pleats.map((p) => p.k)].map((x) => x.toFixed(4)).join();
    if (key === sig) return maxY;
    sig = key;
    const D = derive();
    const ec = W.c * W.c * (3 - 2 * W.c);
    const { n, crown, taco } = D;
    const sig0 = clamp((TAU / Math.max(n, 3)) * 0.22, 0.14, 0.32);   // never knife-thin
    const pl = W.pleats.map((p) => { const sg = sig0 * p.w; return { phi: p.phi, k0: p.k, a: p.a * p.k, lean: p.lean, inv: 1 / (2 * sg * sg), cr: (p.cr || 0) * p.k, ph: p.ph || 0 }; });
    const pinchK = 0.5 + 0.3 * crown + 0.14 * W.kn, squat = 0.32 - 0.14 * crown, lift0 = 0.07 + 0.1 * crown + 0.06 * W.kn;
    const bul = W.bulge, sag = W.sag * ec;
    const lopA = Math.min(0.6, Math.hypot(W.lopX, W.lopZ)), lopD = Math.atan2(W.lopZ, W.lopX);
    // lean: bunched pleats pull it over that way, plus this one's own tilt; a lean scoop droops its top
    const lx = (D.cl * 0.34 * Math.cos(D.clA) + f.tilt * Math.cos(f.tiltA)) * ec, lz = (D.cl * 0.34 * Math.sin(D.clA) + f.tilt * Math.sin(f.tiltA)) * ec;
    SH.lx = lx; SH.lz = lz; SH.open = D.flaps.reduce((m, q) => Math.max(m, q.amt), 0);
    const qx = Math.cos(f.droop) * sag * 0.4 * W.R * (1 - 0.6 * taco), qz = Math.sin(f.droop) * sag * 0.4 * W.R * (1 - 0.6 * taco);
    const twX = D.cl * 0.4 * f.twistDir * ec;
    const cT = Math.cos(f.taco), sT = Math.sin(f.taco);
    const puff = (0.4 + 0.45 * Math.min(F.amt, 1.2) + 0.35 * bul) * (1 - 0.45 * W.sag);
    const sq = lerp(1, f.squash, ec), sxz = 1 / Math.sqrt(sq);
    const OI = Math.round(0.84 * NR), OJ = Math.round((((f.splitA % TAU) + TAU) % TAU) / TAU * NS) % NS;
    let v = 0; maxY = 0;
    for (let i = 0; i <= NR; i++) {
      const t = i / NR, ring = i === 0 ? 1 : NC;
      const rimW = ss(0.42, 1, t), topW = ss(0.6, 1, t), twistT = (W.twist + twX) * ss(0.55, 1, t), pin1 = ss(0.8, 1, t);
      const domeY = W.dome * Math.pow(Math.max(0, 1 - t * t), 0.7);
      for (let j = 0; j < ring; j++) {
        const phi = (j / NS) * TAU;
        let ridge = 0, crum = 0;
        if (t > 0.3) for (const p of pl) {
          const d = wrapA(phi - p.phi - p.lean * (t - 0.75));
          ridge += p.a * Math.exp(-d * d * p.inv);
          if (p.cr) crum += p.cr * Math.exp(-d * d * p.inv * 0.3) * Math.sin(d * 34 + p.ph + t * 13);
        }
        let fl = 0; for (const q of D.flaps) { const d = wrapA(phi - q.phi); fl += q.amt * Math.exp(-d * d / (2 * q.w * q.w)); }
        fl = Math.min(fl, 1);
        let gs = 0; if (W.split) { const d = wrapA(phi - f.splitA); gs = W.split * Math.exp(-d * d / 0.18); }
        ridge = Math.min(ridge, 2.2) * (1 - 0.8 * gs) + crum * 0.35;
        const lp = lopA * Math.cos(phi - lopD) + W.uneven * (0.6 * Math.cos(2 * phi + f.h2) + 0.4 * Math.cos(3 * phi + f.h3));
        const wv = W.sag ? Math.sin(phi * 13 + 2.5 * Math.sin(phi * 3 + f.wr) + t * 10) * Math.sin(t * Math.PI) : 0;
        const lump = bul ? (0.55 * Math.cos(2 * phi + f.lump2) + 0.45 * Math.cos(3 * phi + f.lump3)) * Math.sin(Math.PI * t) : 0;
        // each pinch gathers the rim locally where you tapped; the pouch as a whole closes as pleats add up
        let gl = 0; if (!W.sealed) for (const p of pl) { const d = wrapA(phi - p.phi); gl += p.k0 * Math.exp(-d * d * 2.4); }
        const cL = Math.min(1, W.c + Math.min(gl, 1.4) * 0.12 * (1 - W.c));
        const ec = cL * cL * (3 - 2 * cL), thL = lerp(1e-4, 2.72, ec), rhoL = W.R / thL, pin0 = pin1 * ec;
        const ph = phi + twistT;
        const Rl = W.R * (1 + ridge * 0.02 * rimW) * (1 - 0.16 * lp);
        const s = t * Rl;
        let x, y, z;
        if (thL < 2e-3) { x = Math.cos(ph) * s * W.ovalX; z = Math.sin(ph) * s; y = 0; }
        else {
          const th = s / rhoL;
          let rr = rhoL * Math.sin(th); y = rhoL * (1 - Math.cos(th));
          // flap: the wrapper stops curling in and runs on, flat, outwards
          if (fl > 0 && th > 1.05) { const ex = (th - 1.05) * rhoL; rr = lerp(rr, rhoL * Math.sin(1.05) + ex * 0.86, fl); y = lerp(y, rhoL * (1 - Math.cos(1.05)) + ex * 0.42, fl); }
          x = Math.cos(ph) * rr; z = Math.sin(ph) * rr;
          x *= lerp(W.ovalX, 1, ec);
        }
        const open = Math.min(1, fl + gs);
        const out = (1 + ridge * rimW * (0.02 + 0.13 * ec) - (n ? 0.04 : 0) * ec * rimW) * (1 + bul * 0.2 * Math.sin(Math.PI * t) * ec) * (1 + 0.14 * lump * ec)
          * (1 + sag * (0.12 * ss(0.15, 0.5, t) * (1 - ss(0.5, 0.85, t)) + 0.05 * wv))
          * (1 + (W.kg * 0.45 * ss(0.78, 1, t) + W.ks * 0.28 * topW + gs * 0.32 * topW) * ec);
        x *= out; z *= out;
        y += ridge * rimW * 0.025 * (1 - ec) + ridge * topW * ec * lift0 * (1 - open) + crum * rimW * 0.04 * ec;
        const pinch = pin0 * (1 - Math.min(1, fl + 0.85 * gs + 0.55 * W.kg + 0.3 * W.ks));
        x *= 1 - pinchK * pinch; z *= 1 - pinchK * pinch; y += (0.08 + 0.12 * crown) * pinch * W.R;
        y += domeY * Math.max(0, 1 + 0.9 * lp);
        y *= (1 - squat * ec) * (1 + bul * 0.35 * ec) * (1 + 0.6 * lp * ec) * (1 - 0.34 * sag) * (1 - 0.34 * W.ks * topW * topW * ec);
        y += wv * sag * 0.04 - gs * topW * 0.14 * W.R * ec;
        // few pleats: folded in half instead, a half-moon sitting on its spine
        if (taco > 0) {
          const u = t * Math.cos(phi - f.taco), vv = t * Math.sin(phi - f.taco);
          const re = Math.sqrt(Math.max(1 - u * u, 1e-4)), w = Math.min(1, Math.abs(vv) / re), av = Math.abs(vv) * Rl, b = ec * 1.5;
          const v2 = (av * Math.cos(b) + puff * re * Math.sin(Math.PI * w) * 0.42 * Rl * ec) * (1 + 0.14 * lump * ec + 0.06 * wv * sag) * (1 + gs * 0.5 * w);
          const y2 = (av * Math.sin(b) * (1 + 0.5 * lp * ec) + ridge * rimW * 0.07 * W.R * ec * w) * (1 - 0.3 * sag) * (1 - gs * 0.25 * w) + domeY + wv * sag * 0.04;
          const u2 = u * Rl * (1 - 0.45 * ec), sg = vv < 0 ? -1 : 1;   // folding shortens it
          x = lerp(x, u2 * cT - sg * v2 * sT, taco); y = lerp(y, y2, taco); z = lerp(z, u2 * sT + sg * v2 * cT, taco);
        }
        // seeded body: a dent, an overall squash, the lean (shear) and the droop
        if (f.dent && ec > 0) { const da = wrapA(phi - f.dentA), dd = f.dent * ec * Math.exp(-da * da / 0.22 - (t - f.dentT) ** 2 / 0.02); x *= 1 - dd; z *= 1 - dd; y *= 1 - dd * 0.4; }
        y *= sq; x *= sxz; z *= sxz;
        x += lx * y + qx * topW * topW; z += lz * y + qz * topW * topW;
        if (ec > 0) y = Math.max(y, 0.01 * t);
        if (i === OI && j === OJ) OOZ.set(x, y, z);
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
    // rim bead: a tube around the last ring, tucked back over the edge
    let rr0 = 0, ry0 = 0;
    const rb = 1 + (NR - 1) * NC, br = 0.017 * clamp(W.R / R_FULL + 0.25, 0.6, 1);   // just a softened edge, a touch thicker than the sheet
    for (let j = 0; j <= NS; j++) {
      const jj = j % NS, A = (rb + jj) * 3, An = (rb + (jj + 1) % NS) * 3, Ap = (rb + (jj + NS - 1) % NS) * 3, In = A - NC * 6;
      const cx = pos[A], cy = pos[A + 1], cz = pos[A + 2];
      if (j < NS) { rr0 += Math.hypot(cx, cz) / NS; ry0 += cy / NS; }
      let tx = pos[An] - pos[Ap], ty = pos[An + 1] - pos[Ap + 1], tz = pos[An + 2] - pos[Ap + 2];
      const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
      let ex = cx - pos[In], ey = cy - pos[In + 1], ez = cz - pos[In + 2];
      const et = ex * tx + ey * ty + ez * tz; ex -= et * tx; ey -= et * ty; ez -= et * tz;
      const el = Math.hypot(ex, ey, ez) || 1; ex /= el; ey /= el; ez /= el;
      const bx = ty * ez - tz * ey, by = tz * ex - tx * ez, bz = tx * ey - ty * ex;
      for (let k = 0; k <= BM; k++) {
        const an = (k / BM) * TAU, co = Math.cos(an), si = Math.sin(an), o = (j * (BM + 1) + k) * 3;
        const nx = co * ex + si * bx, ny = co * ey + si * by, nz = co * ez + si * bz;
        bPos[o] = cx - ex * br + nx * br; bPos[o + 1] = cy - ey * br + ny * br; bPos[o + 2] = cz - ez * br + nz * br;
        bNor[o] = nx; bNor[o + 1] = ny; bNor[o + 2] = nz;
      }
    }
    bGeo.attributes.position.needsUpdate = true; bGeo.attributes.normal.needsUpdate = true;
    RIM.r = rr0; RIM.y = ry0;
    return maxY;
  };

  // ---------- filling (lumpy, glossy pink) + its coated twin
  const fillGeo = new THREE.SphereGeometry(0.36, 48, 32);
  {
    // a minced, savoury ball: soft lumps, warm brown with flecks of green
    const p = fillGeo.attributes.position, v = new THREE.Vector3(), col = new Float32Array(p.count * 3);
    const base = new THREE.Color('#9a5a3c'), lite = new THREE.Color('#c48a62'), herb = new THREE.Color('#5d7a34'), c = new THREE.Color();
    const hash = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(1 + 0.05 * Math.sin(v.x * 6 + 1) * Math.sin(v.y * 5) * Math.sin(v.z * 7 + 2) + 0.02 * Math.sin(v.x * 19) * Math.sin(v.y * 17 + 1) * Math.sin(v.z * 21));
      p.setXYZ(i, v.x, v.y, v.z);
      const q = (x) => Math.round(x * 22) / 22, h = hash(q(v.x), q(v.y), q(v.z));
      c.copy(base).lerp(lite, h * 0.6); if (h > 0.93) c.copy(herb);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    fillGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); fillGeo.computeVertexNormals();
  }
  const fillMat = liquid(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.6, clearcoat: 0.25, clearcoatRoughness: 0.35, envMapIntensity: 0.9 }), U, -1);
  const fill = new THREE.Mesh(fillGeo, fillMat); fill.visible = false; world.add(fill);
  const fillCoat = new THREE.Mesh(fillGeo, fillMat); fillCoat.visible = false; fill.add(fillCoat);
  // overfilled: filling squeezing out where the seam split
  const ooze = new THREE.Mesh(fillGeo, fillMat); ooze.visible = false; wrapper.add(ooze);
  const oozeCoat = new THREE.Mesh(fillGeo, fillMat); oozeCoat.visible = false; ooze.add(oozeCoat);
  const F = { x: 0, z: 0, y: 1.6, vy: 0, state: 'off', sq: 0, sqV: 0, amt: 0, holding: false, blip: 0 };
  const fillScale = () => 0.45 + 0.7 * F.amt;

  // drips (leaks) : little blobs with gravity that flatten into splats on the board
  const dripMat = new THREE.MeshPhysicalMaterial({ color: '#8f4f33', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.2 });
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
    const g = new THREE.Group(); const a = new THREE.Mesh(beadGeo, beadMat), b = new THREE.Mesh(beadGeo, beadMat); g.add(a, b); g.visible = false; wrapper.add(g);
    return { g, a, b, t: 1, j: 0 };
  });
  let pincerI = 0;
  // the rim as it is right now (deformed, cupped, drawn in): vertex j of the last ring, wrapper space
  const RIM0 = 1 + (NR - 1) * NC;
  const rimAt = (j, out) => { const o = (RIM0 + (((j % NS) + NS) % NS)) * 3; return out.set(pos[o], pos[o + 1], pos[o + 2]); };
  const _rv = new THREE.Vector3(), _sx = new Float32Array(NS), _sy = new Float32Array(NS);
  // screen px of every rim vertex; a tap on the rim takes the nearest one, a tap anywhere else takes the rim point
  // in the same direction from the rim's centre on screen
  const rimPick = (p) => {
    const w = root.clientWidth || 1, h = root.clientHeight || 1, tx = (p.nx + 1) * 0.5 * w, ty = (1 - p.ny) * 0.5 * h;
    wrapper.updateMatrixWorld(true);
    let cx = 0, cy = 0, best = 0, bd = Infinity;
    for (let j = 0; j < NS; j++) {
      rimAt(j, _rv).applyMatrix4(wrapper.matrixWorld).project(camera);
      _sx[j] = (_rv.x + 1) * 0.5 * w; _sy[j] = (1 - _rv.y) * 0.5 * h; cx += _sx[j] / NS; cy += _sy[j] / NS;
      const d = Math.hypot(_sx[j] - tx, _sy[j] - ty); if (d < bd) { bd = d; best = j; }
    }
    if (bd > 24) {
      const a = Math.atan2(ty - cy, tx - cx); let ba = Infinity;
      for (let j = 0; j < NS; j++) { const d = Math.abs(wrapA(Math.atan2(_sy[j] - cy, _sx[j] - cx) - a)); if (d < ba) { ba = d; best = j; } }
    }
    return { j: best, px: _sx[best], py: _sy[best], tx, ty };
  };

  // ---------- pour: a liquid metal stream
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1, 20, 1, true).translate(0, 0.5, 0), wMat); stream.visible = false; world.add(stream);

  // ---------- six vessels of liquid metal in an arc in front of the dumpling. Tap or drag one to pick it up; hold to tip it.
  const IDS = Object.keys(COATINGS);
  const cupGeo = new THREE.LatheGeometry([[0, 0], [0.17, 0], [0.2, 0.02], [0.215, 0.1], [0.222, 0.31], [0.236, 0.345], [0.222, 0.356], [0.198, 0.33], [0.19, 0.07], [0, 0.06]].map(([x, y]) => new THREE.Vector2(x, y)), 48);
  const cupMat = new THREE.MeshPhysicalMaterial({ color: '#1c1418', roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.2, side: THREE.DoubleSide });
  const cupRimGeo = new THREE.TorusGeometry(0.229, 0.011, 8, 48), cupRimMat = chrome('#ffe9d0', { roughness: 0.1 });
  const liqGeo = new THREE.CylinderGeometry(0.19, 0.19, 1, 40, 1, true).translate(0, 0.5, 0);
  const capGeo = new THREE.SphereGeometry(0.19, 40, 10, 0, TAU, 0, Math.PI / 2); capGeo.scale(1, 0.22, 1);   // domed meniscus
  const cardGeo = new THREE.PlaneGeometry(0.64, 0.26);
  const aniso = S.renderer.capabilities.getMaxAnisotropy();
  // mono caps, letter-spaced, wrapped to two lines, scaled to fit the card
  const cardTex = (txt, old) => {
    const c = document.createElement('canvas'); c.width = 640; c.height = 260; const x = c.getContext('2d');
    const words = String(txt || '').toUpperCase().split(/\s+/).filter(Boolean);
    const font = (fs) => `400 ${fs}px "Space Mono", ui-monospace, monospace`;
    const track = 0.14, wOf = (str, fs) => { x.font = font(fs); return [...str].reduce((a, ch) => a + x.measureText(ch).width + fs * track, -fs * track); };
    let lines = [words.join(' ')];
    if (words.length > 1) { let best = null; for (let k = 1; k < words.length; k++) { const l = [words.slice(0, k).join(' '), words.slice(k).join(' ')]; const w = Math.max(wOf(l[0], 60), wOf(l[1], 60)); if (!best || w < best.w) best = { l, w }; } if (best.w < wOf(lines[0], 60)) lines = best.l; }
    let fs = 78; while (fs > 30 && (Math.max(...lines.map((l) => wOf(l, fs))) > 610 || lines.length * fs * 1.15 > 250)) fs -= 2;
    x.fillStyle = '#f6f1ea'; x.textBaseline = 'middle'; x.font = font(fs);
    lines.forEach((l, li) => {
      let cx = (640 - wOf(l, fs)) / 2; const cy = 130 + (li - (lines.length - 1) / 2) * fs * 1.15;
      for (const ch of l) { x.fillText(ch, cx, cy); cx += x.measureText(ch).width + fs * track; }
    });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; old?.dispose(); return t;
  };
  const paintCards = () => vessels.forEach((v) => { v.card.material.map = cardTex(copy.coatings[v.id], v.card.material.map); v.card.material.needsUpdate = true; });
  const hitGeo = new THREE.SphereGeometry(0.36, 12, 8), hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const vessels = IDS.map((id, i) => {
    const g = new THREE.Group(), pivot = new THREE.Group(), body = new THREE.Group();
    pivot.position.y = 0.17; body.position.y = -0.17; g.add(pivot); pivot.add(body);
    body.add(new THREE.Mesh(cupGeo, cupMat));
    const rim = new THREE.Mesh(cupRimGeo, cupRimMat); rim.rotation.x = Math.PI / 2; rim.position.y = 0.345; body.add(rim);
    const lmat = COATINGS[id](); const liq = new THREE.Mesh(liqGeo, lmat); liq.position.y = 0.065; body.add(liq);
    const cap = new THREE.Mesh(capGeo, lmat); body.add(cap);
    const lip = new THREE.Object3D(); lip.position.set(-0.23, 0.35, 0); body.add(lip);
    const hit = new THREE.Mesh(hitGeo, hitMat); hit.position.y = 0.2; g.add(hit);
    const x = lerp(-1.6, 1.6, i / (IDS.length - 1));
    const home = new THREE.Vector3(x, 0, 1.2 - 0.35 * (x / 1.6) ** 2);
    g.position.copy(home); g.scale.setScalar(0.001); g.visible = false; world.add(g);
    // its name, printed flat on the board in front of it
    const cmat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const card = new THREE.Mesh(cardGeo, cmat); card.rotation.x = -Math.PI / 2; card.position.set(home.x, 0.004, home.z + 0.4); card.visible = false; world.add(card);
    const v = { id, i, g, pivot, liq, cap, lmat, lip, hit, home, card, cshow: 0, tilt: 0, lvl: 1, show: 0, hop: 0, hopV: 0 };
    hit.userData.v = v;
    return v;
  });
  const vHits = vessels.map((v) => v.hit);
  paintCards();
  document.fonts?.load('400 60px "Space Mono"').then(() => { if (alive) paintCards(); }).catch(() => {});
  let alive = true;
  const lipW = new THREE.Vector3(), dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1), pourPos = new THREE.Vector3();
  const hitVessel = (p) => { ndc.set(p.nx, p.ny); ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(vHits, false)[0]; return h ? h.object.userData.v : null; };
  const PO = { front: 10, top: 1, on: 0, holding: false, done: false, held: null, drag: false, moved: false, dragPt: new THREE.Vector3(), sx: 0, sy: 0 };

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
  // a renamed finish (copy editor) reprints the place cards
  root.addEventListener('copychange', (e) => { if (String(e.detail?.path || '').startsWith('coatings.')) paintCards(); });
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
  let dragging = false, rollDist = 0, rollSpeed = 0, rollX = 0;
  const RC = new Float32Array(6);   // how much rolling each band of the wrapper got

  const toFill = () => {
    go('fill'); setStep(1); setHint('fill');
    Object.assign(F, { state: 'spoon', amt: 0, y: 1.6, x: 0, z: 0 }); fill.visible = true; fill.material = fillMat;
    Object.assign(SP, { y: 4.5, tilt: 0, tiltV: 0 }); spoon.visible = true; meter.classList.remove('off'); whoosh();
  };
  const toPleat = () => { W.cT = 0.54; go('pleat'); setStep(2); setHint('pleat'); countEl.classList.remove('off'); countB.textContent = '0'; meter.classList.add('off'); };
  const toPour = () => {
    go('pour'); setStep(3); setHint('pick'); countEl.classList.add('off');
    cur = null; PO.held = null; PO.drag = false;
    vessels.forEach((v) => { v.g.position.copy(v.home); v.tilt = 0; v.lvl = 1; v.show = 0; v.cshow = 0; v.g.visible = true; v.card.visible = true; });
    wGeo.computeBoundingBox();
    PO.top = Math.max(wGeo.boundingBox.max.y, fill.visible ? fill.position.y - W.hop + 0.36 * fill.scale.y : 0) + 0.08;
    PO.front = PO.top + 0.25; PO.done = false; PO.on = 0;
  };
  // choose the metal: swaps the pour material (the dough stays until you pour)
  const pickFinish = (id) => {
    if (step !== 'pour' || PO.held || PO.front < PO.top) return;
    const first = !cur; cur = id;
    const v = vessels.find((w) => w.id === id);
    PO.held = v; v.hopV = 3; PO.dragPt.copy(v.g.position);
    const old = coatMesh.material !== wMat ? coatMesh.material : null;
    const cm = liquid(COATINGS[id](), U, 1); cm.side = THREE.DoubleSide;
    coatMesh.material = cm; beadCoat.material = cm; fillCoat.material = cm; oozeCoat.material = cm; stream.material = cm;
    coatMesh.visible = true; beadCoat.visible = true; fillCoat.visible = true; oozeCoat.visible = true;
    if (old) later(() => old.dispose(), 600);   // after the next frames have switched over
    A.tone(660 * Math.pow(2, v.i / 6), { dur: 0.25, type: 'triangle', gain: 0.06 }); A.tone(1900 + v.i * 90, { dur: 0.05, type: 'triangle', gain: 0.04 }); buzz(6);
    if (first) setHint('pour', 120);
  };
  const stats = () => {
    const sorted = W.pleats.map((p) => ((p.phi % TAU) + TAU) % TAU).sort((a, b) => a - b);
    const gaps = sorted.map((a, i) => { let g = sorted[(i + 1) % sorted.length] - a; if (i === sorted.length - 1) g += TAU; return g; });
    const mean = TAU / Math.max(1, gaps.length);
    const dev = Math.sqrt(gaps.reduce((acc, g) => acc + (g - mean) ** 2, 0) / Math.max(1, gaps.length)) / mean;
    const sloppy = W.pleats.filter((p) => p.sl > 0.4).length / Math.max(1, W.pleats.length);
    const evenness = clamp(1 - dev * 1.4 - sloppy * 0.55);
    const deg = (a) => +((((a % TAU) + TAU) % TAU) * 180 / Math.PI).toFixed(1);
    return {
      pleats: W.pleats.length, evenness: +evenness.toFixed(2), tidy: evenness >= 0.55, fill: +F.amt.toFixed(2), leaked: F.amt > 1.05,
      // enough to rebuild the same shape: pleat angles (degrees, dumpling frame, in pinch order), fold size, width, lean
      shape: { ...shapeData(deg), mesh: meshData() },
    };
  };
  // the wrapper exactly as folded: every 2nd ring, every 3rd segment, int16, base64 (~12 KB). The pass and the wall
  // rebuild this mesh (elements.js dumplingGeo) instead of approximating it from the numbers above.
  const meshData = () => {
    const RS = 2, SS = 3, nr = NR / RS, ns = NS / SS, n = 1 + nr * ns;
    let m = 0; for (let k = 0; k < pos.length; k++) m = Math.max(m, Math.abs(pos[k]));
    const q = new Int16Array(n * 3), k = 32767 / (m || 1);
    const put = (o, v) => { for (let c = 0; c < 3; c++) q[o * 3 + c] = Math.round(pos[v * 3 + c] * k); };
    put(0, 0); let o = 1;
    for (let i = RS; i <= NR; i += RS) for (let j = 0; j < NS; j += SS) put(o++, 1 + (i - 1) * NC + j);
    const b = new Uint8Array(q.buffer); let bin = '';
    for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return { v: 1, nr, ns, s: +m.toFixed(5), d: btoa(bin) };
  };

  // everything shape() needs to rebuild this one (angles in degrees, dumpling frame; seed re-derives the quirks)
  const shapeData = (deg) => {
    const D = derive(), f = W.f, r2 = (x) => +x.toFixed(2);
    const knot = D.taco > 0.5 ? 'fold' : W.kg > 0.5 ? 'gaping' : W.kn > 0.5 ? 'twist' : 'squashed';
    return {
      seed: f.seed, closure: r2(W.cT), twist: r2(W.twistT), crown: r2(D.crown), taco: r2(D.taco), tacoAxis: deg(f.taco), bulge: r2(W.bulge),
      pleats: W.pleats.map((p) => ({ deg: deg(p.phi), amp: r2(p.a), width: r2(p.w), lean: r2(p.lean), crumple: r2(p.cr) })),
      lean: { deg: deg(D.clA), amt: r2(D.cl) },
      flaps: D.flaps.map((q) => ({ deg: deg(q.phi), amt: r2(q.amt), width: r2(q.w) })),
      knot, knotMix: { gaping: r2(W.kg), squashed: r2(W.ks), twist: r2(W.kn) },
      wrapper: { lop: { deg: deg(Math.atan2(W.lopZ, W.lopX)), amt: r2(Math.min(0.6, Math.hypot(W.lopX, W.lopZ))) }, uneven: r2(W.uneven) },
      filling: { sag: r2(W.sag), bulge: r2(W.bulge), split: W.split ? { deg: deg(f.splitA), amt: r2(W.split) } : null },
      body: { squash: r2(f.squash), tilt: { deg: deg(f.tiltA), amt: r2(f.tilt) }, dent: f.dent ? { deg: deg(f.dentA), at: r2(f.dentT), depth: r2(f.dent) } : null, droop: deg(f.droop) },
    };
  };
  const pinch = (phi, gap) => {
    const k = W.pleats.length;
    // quick taps are sloppy: uneven fold size and width, leaning to one side
    const sl = clamp((0.45 - gap) / 0.3);
    phi += sl * rand(-0.05, 0.05);   // a few degrees of slop, no more: it lands where you tapped
    W.pleats.push({ phi, sl, a: rand(0.9, 1.1) * (1 + sl * rand(-0.5, 0.9)), w: 1 + rand(-0.12, 0.12) + sl * rand(-0.5, 1.3), lean: rand(-0.05, 0.05) + sl * rand(-0.95, 0.95), cr: sl * rand(0.5, 1), ph: rand(0, TAU), k: 0 });
    const n = k + 1;
    W.cT = 0.54 + 0.36 * Math.pow(clamp(n / 14), 0.85);   // slow: about 14 pinches to close it
    W.sqV -= 2.2; W.hopV += 1.2;
    const lp = phi - wrapper.rotation.y; W.tvx += Math.cos(-lp) * 1.4; W.tvz += Math.sin(-lp) * 1.4;
    squish(Math.min(k, 12)); buzz(8);
    countB.textContent = String(n); countB.classList.remove('bump'); void countB.offsetWidth; countB.classList.add('bump');
    // pincer beads at the rim
    const pc = pincers[pincerI++ % pincers.length];
    pc.j = Math.round(((((phi % TAU) + TAU) % TAU) / TAU) * NS) % NS; pc.t = 0; pc.g.visible = true;
    const ang = -Math.atan2(rimAt(pc.j, _rv).z, _rv.x); pc.g.position.copy(_rv); pc.g.rotation.y = ang;
    const rw = wrapper.localToWorld(_rv.clone()); world.worldToLocal(rw); const rr = Math.hypot(rw.x, rw.z), wa = Math.atan2(rw.z, rw.x);
    // overfilled: it squeezes out
    const over = clamp((F.amt - 1.05) / 0.35);
    if (over > 0 && n >= 3 && Math.random() < 0.35 + over * 0.6) {
      later(() => { drip(new THREE.Vector3(Math.cos(wa) * rr * 0.9, rw.y, Math.sin(wa) * rr * 0.9), new THREE.Vector3(Math.cos(wa) * 1.3, 1.4, Math.sin(wa) * 1.3), rand(0.8, 1.3)); dripSnd(); }, 90);
    }
    if (n >= MINP && step === 'pleat') { sealBtn.classList.remove('off'); if (n === MINP) setHint('seal', 120); }
    if (n >= MAXP) later(seal, 260);
  };
  const seal = () => {
    if (step !== 'pleat') return;
    go('sealing'); sealBtn.classList.add('off'); H.hide();
    // when you seal sets the knot: early gapes open, middling gets squashed, late twists neatly
    const ns = W.pleats.length, tc = tacoOf(ns);
    W.kg = clamp((8.5 - ns) / 2.5) * (1 - tc); W.ks = clamp(1 - Math.abs(ns - 10.5) / 3) * (1 - tc); W.kn = clamp((ns - 12) / 3);
    W.sealed = 1; W.tkT = tc;
    W.cT = 1 - 0.22 * W.kg; W.twistT = (0.05 + 0.1 * W.ks + 0.3 * W.kn + rand(0, 0.06)) * W.f.twistDir; twistSnd(); squish(6); W.sqV -= 3.5; W.hopV += 2;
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
    // outro: the result card goes, the count and the stop come up big (the pass holds it a moment before closing)
    res.classList.remove('on'); acts.classList.add('off');
    const n = made.length, E = endCard(root, n === 1 ? copy.end.one : copy.end.many.replace('{n}', String(n)), copy.end.stop, '');
    later(() => E.show(), 250);
    onDone({ count: made.length, coatings: made.map((m) => m.coating), art: art(), dumplings: made.map(({ coating, pleats, evenness, tidy, fill: f, leaked, shape: sh }) => ({ coating, pleats, evenness, tidy, fill: f, leaked, shape: sh })) });
  };
  btnAnother.onclick = () => {
    if (step !== 'result' || made.length >= MAXN) return;
    buzz(8); whoosh();
    // freeze this one as a separate object (plain coating, no pour front) and send it to the back
    const g = new THREE.Group();
    const mat = COATINGS[cur](); mat.side = THREE.DoubleSide;
    const m1 = new THREE.Mesh(wGeo.clone(), mat); m1.position.copy(wrapper.position); m1.rotation.copy(wrapper.rotation); m1.scale.copy(wrapper.scale); g.add(m1);
    m1.add(new THREE.Mesh(bGeo.clone(), mat));
    if (ooze.visible) { const m3 = new THREE.Mesh(fillGeo, mat); m3.position.copy(ooze.position); m3.scale.copy(ooze.scale); m1.add(m3); }
    if (fill.visible) { const m2 = new THREE.Mesh(fillGeo, mat); m2.position.copy(fill.position); m2.rotation.copy(fill.rotation); m2.scale.copy(fill.scale); g.add(m2); }
    const slot = SLOTS[parked.length];
    g.userData = { from: new THREE.Vector3(0, 0, 0), to: new THREE.Vector3(slot[0], 0, slot[1]), ry: slot[2], k: 0 };
    world.add(g); parked.push(g);
    reset();
  };

  const reset = () => {
    res.classList.remove('on'); acts.classList.add('off'); root.classList.remove('dp-result');
    go('roll'); setStep(0);
    Object.assign(W, W0, { pleats: [], sqV: -2, hopV: 2, f: seedForm(newSeed()) }); RC.fill(0); rollX = 0;
    Object.assign(F, { x: 0, z: 0, y: 1.6, vy: 0, state: 'off', sq: 0, sqV: 0, amt: 0, holding: false }); fill.visible = false; fillCoat.visible = false; oozeCoat.visible = false; ooze.visible = false;
    Object.assign(PIN, { z: 1.6, zT: 1.6, x: 0, roll: 0, gone: 0 });
    Object.assign(PO, { front: 10, on: 0, holding: false, done: false }); U.front.value = 100; U.seed.value = rand(0, 6.28);
    coatMesh.visible = false; beadCoat.visible = false; stream.visible = false; spoon.visible = false;
    drips.forEach((d) => { d.live = false; d.m.visible = false; });
    rollDist = 0; lastTap = 0; cur = null;
    sealBtn.classList.add('off'); countEl.classList.add('off'); meter.classList.add('off'); PO.held = null; PO.drag = false;
    setHint('roll');
  };

  const startPour = () => { PO.holding = true; H.hide(); if (!pourL) pourL = loopNoise(1300, 0.7); };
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
        if (kb) {
          // keyboard: no finger to follow, so it fills the biggest gap
          const sorted = W.pleats.map((q) => ((q.phi % TAU) + TAU) % TAU).sort((a, b) => a - b);
          let best = -Math.PI / 2, bg = -1;
          if (sorted.length) sorted.forEach((a, i) => { let g = (sorted[(i + 1) % sorted.length] - a); if (i === sorted.length - 1) g += TAU; if (g > bg) { bg = g; best = a + g / 2; } });
          phi = best;
        } else { const pk = rimPick(p); phi = (pk.j / NS) * TAU; }   // exactly where you tapped on the rim
        pinch(phi, gap);
      } else if (step === 'pour' && !PO.done) {
        if (kb) { if (!PO.held) pickFinish(IDS[0]); else startPour(); return; }
        const v = hitVessel(p);
        if (v && !PO.held) { pickFinish(v.id); PO.drag = true; PO.moved = false; PO.sx = p.x; PO.sy = p.y; return; }
        // nothing in hand yet: the vessels hop, left to right
        if (!PO.held) { vessels.forEach((w) => later(() => { w.hopV = 2.6; }, w.i * 60)); return; }
        startPour(); buzz(6);
      }
    },
    move(p, isDown) {
      if (isDown && step === 'pour' && PO.drag) {
        if (Math.hypot(p.x - PO.sx, p.y - PO.sy) > 10) PO.moved = true;
        ndc.set(p.nx, p.ny); ray.setFromCamera(ndc, camera); dragPlane.constant = -(PO.top + 0.5);
        if (PO.moved && ray.ray.intersectPlane(dragPlane, hitP)) PO.dragPt.set(clamp(hitP.x, -2, 2), hitP.y, clamp(hitP.z, -1.5, 2));
        return;
      }
      if (!isDown || !dragging || step !== 'roll' || kbRoll > 0) return;
      const h = toBoard(p); if (!h) return;
      PIN.zT = clamp(h.z, -1.9, 1.9); PIN.x = damp(PIN.x, clamp(h.x * 0.3, -0.4, 0.4), 8, 0.016);
    },
    up() {
      if (kbRoll <= 0) dragging = false;
      loopStop(rumble); rumble = null;
      if (step === 'fill') endScoop();
      if (step === 'pour' && PO.holding) endPour();
      PO.drag = false;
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
        // where you rolled: the band you skipped stays thick, so the wall comes out lopsided
        const bi = Math.min(5, Math.max(0, Math.floor((PIN.z / (W.R + 0.15) + 1) * 3)));
        RC[bi] += Math.abs(dz); rollX += PIN.x * Math.abs(dz);
        { let zb = 0, vs = 0; const m = rollDist / 6; for (let b = 0; b < 6; b++) { zb += RC[b] * ((b + 0.5) / 3 - 1); vs += (RC[b] - m) ** 2; }
          zb /= rollDist; const cv = Math.sqrt(vs / 6) / m, kk = ss(0.15, 0.7, k);
          W.lopZ = -zb * 1.2 * kk; W.lopX = -(rollX / rollDist) * 1.1 * kk; W.uneven = W.f.u0 + clamp(cv - 0.3, 0, 1.2) * 0.28 * kk; }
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
        W.bulge = clamp((F.amt - BAND[1]) / 0.5); W.sag = clamp((BAND[0] - F.amt) / 0.32); W.split = F.amt > 1.05 ? clamp((F.amt - 1) / 0.3) : 0;
        emit(6, new THREE.Vector3(F.x, 0.1, F.z), 0.3, 0.25, 0.5);
        if (F.amt > 1.05) for (let i = 0; i < 2; i++) { const a = rand(0, TAU); drip(new THREE.Vector3(F.x, 0.3, F.z), new THREE.Vector3(Math.cos(a) * 1.4, 1.2, Math.sin(a) * 1.4), rand(0.7, 1.1)); }
        later(toPleat, 450);
      }
    }
    if (F.state === 'rest') { F.x = damp(F.x, 0, 3 * W.c + 0.5, dt); F.z = damp(F.z, 0, 3 * W.c + 0.5, dt); }
    F.sqV += (-F.sq * 260 - F.sqV * 12) * dt; F.sq += F.sqV * dt;
    const fs = fillScale() * (1 - (F.amt > 1.05 ? 0.38 : 0.5) * ss(0.25, 0.62, W.c)) * (1 - 0.35 * SH.open);   // smaller still if a side gapes   // tucked well inside the pouch
    fill.position.set(F.x, F.y + (F.state === 'rest' ? Math.max(0, wrapH * 0.22 - 0.3 * fs) * ss(0.3, 1, W.c) : 0) + W.hop, F.z);
    if (F.state === 'rest') { const ry = wrapper.rotation.y, c = Math.cos(ry), s = Math.sin(ry), h = fill.position.y - W.hop; fill.position.x += (SH.lx * c + SH.lz * s) * h; fill.position.z += (-SH.lx * s + SH.lz * c) * h; }
    { const oz = W.split * ss(0.25, 0.9, W.c); ooze.visible = oz > 0.03; if (ooze.visible) { ooze.position.copy(OOZ).multiplyScalar(0.96); ooze.scale.set(0.24 + 0.2 * oz, (0.24 + 0.2 * oz) * 0.75, 0.24 + 0.2 * oz); } }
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
    W.tk = W.tkT ? damp(W.tk, W.tkT, 4, dt) : 0; if (Math.abs(W.tk - W.tkT) < 1e-3) W.tk = W.tkT;
    W.sqV += (-W.sq * 220 - W.sqV * 12) * dt; W.sq += W.sqV * dt;
    W.hopV -= dt * 14; W.hop = Math.max(0, W.hop + W.hopV * dt * 0.12); if (W.hop === 0 && W.hopV < 0) W.hopV = 0;
    W.tvx += (-W.tx * 160 - W.tvx * 9) * dt; W.tx += W.tvx * dt * 0.06;
    W.tvz += (-W.tz * 160 - W.tvz * 9) * dt; W.tz += W.tvz * dt * 0.06;
    pincers.forEach((pc) => {
      if (pc.t >= 1) { pc.g.visible = false; return; }
      pc.t = Math.min(1, pc.t + dt * 2.6);
      const close = ss(0, 0.25, pc.t), fade = 1 - ss(0.55, 1, pc.t);
      rimAt(pc.j, pc.g.position); pc.g.rotation.y = -Math.atan2(pc.g.position.z, pc.g.position.x);   // rides the rim as it draws in
      const sp = lerp(0.2, 0.06, close);
      pc.a.position.set(0, 0, -sp); pc.b.position.set(0, 0, sp);
      pc.g.scale.setScalar(fade * (1 + 0.25 * (1 - close)));
    });

    // ---- pour
    if (step === 'pour') {
      if (PO.holding && !PO.done && PO.held && PO.held.tilt > 1.2) {
        PO.front -= dt * (PO.top + 0.4) / 2.1;
        loopSet(pourL, 0.11, 1100 + (PO.top - PO.front) * 500);
        if (Math.random() < dt * 4) W.sqV -= 0.4;
        if (PO.front < -0.12) {
          PO.done = true; PO.holding = false; loopStop(pourL); pourL = null;
          chime(); W.hopV = 3.2; W.sqV -= 4; flash.material.opacity = 1; flash.scale.setScalar(0.4); buzz(14);
          emit(16, new THREE.Vector3(0, 0.4, 0), 0.8, 1.2, 1.1);
          go('reveal'); PO.held = null;
          later(showResult, 1300);
        }
      }
    }
    // ---- vessels
    const pouring = PO.holding && PO.held && PO.held.tilt > 1.2;
    pourPos.set(0.15, PO.top + 0.55 + Math.sin(t * 2.1) * 0.03 * wob, 0.05);
    vessels.forEach((v) => {
      // place cards are for choosing: all of them fade once a cup is in hand
      v.cshow = damp(v.cshow, step === 'pour' && !cur && stepT > 0.3 + v.i * 0.07 ? 1 : 0, cur ? 9 : 6, dt);
      v.card.material.opacity = 0.9 * v.cshow; v.card.visible = v.cshow > 0.01;
      if (!v.g.visible) return;
      const held = v === PO.held;
      const inPlay = step === 'pour' && (!cur || v.id === cur);   // once one is picked, the rest go
      v.show = damp(v.show, inPlay && stepT > 0.15 + v.i * 0.07 ? 1 : 0, inPlay ? 7 : 9, dt);
      const tgt = held ? (PO.drag && PO.moved ? PO.dragPt : pourPos) : v.home;
      v.g.position.x = damp(v.g.position.x, tgt.x, held ? 6 : 5, dt); v.g.position.z = damp(v.g.position.z, tgt.z, held ? 6 : 5, dt);
      v.g.position.y = damp(v.g.position.y, tgt.y, held ? 12 : 4, dt);
      v.hopV -= dt * 30; v.hop = Math.max(0, v.hop + v.hopV * dt * 0.1); if (v.hop === 0 && v.hopV < 0) v.hopV = 0;
      // in hand: it keeps dipping toward the dumpling, asking to be poured
      const tease = held && !PO.drag && !PO.done ? 0.3 * Math.pow(Math.max(0, Math.sin(t * 2.4)), 10) * wob : 0;
      v.tilt = damp(v.tilt, held && PO.holding ? 1.75 : tease, held && PO.holding ? 5 : 7, dt);
      v.pivot.rotation.z = v.tilt; v.pivot.position.y = 0.17 + v.hop;
      v.g.rotation.y = held ? 0 : Math.sin(t * 0.8 + v.i) * 0.15;
      v.g.scale.setScalar(Math.max(0.001, v.show * (held ? 1.25 : 1.12)));
      if (held) v.lvl = clamp((PO.front + 0.12) / (PO.top + 0.37));
      v.liq.scale.y = 0.06 + 0.22 * v.lvl; v.cap.position.y = 0.065 + v.liq.scale.y;
      if (v.show < 0.01 && !inPlay) v.g.visible = false;
    });
    // vessels hop in a ripple every few seconds until one is picked
    if (step === 'pour' && !PO.held && stepT > 1 && Math.floor(stepT / 2.4) !== Math.floor((stepT - dt) / 2.4)) vessels.forEach((w) => later(() => { w.hopV = 2; }, w.i * 70));
    PO.on = damp(PO.on, pouring ? 1 : 0, pouring ? 14 : 8, dt);
    if (step === 'pour' || step === 'reveal') {
      U.front.value = world.position.y + PO.front;
      U.center.value.copy(world.position);
      const topY = PO.top + W.hop;
      const src = PO.held || vessels.find((v) => v.id === cur);
      if (src) { src.g.updateWorldMatrix(true, true); src.lip.getWorldPosition(lipW); world.worldToLocal(lipW); }
      stream.visible = PO.on > 0.02 && !!src;
      stream.position.set(lipW.x, topY - 0.05, lipW.z);
      stream.scale.set(PO.on * (1 + Math.sin(t * 40) * 0.08), Math.max(0.05, lipW.y - topY + 0.05), PO.on * (1 + Math.cos(t * 37) * 0.08));
    }
    const gOp = step === 'pleat' && W.pleats.length < 2 ? 0.3 + 0.25 * Math.sin(t * 4) : 0;
    guide.material.opacity = damp(guide.material.opacity, gOp, 6, dt); guide.visible = guide.material.opacity > 0.01;
    guide.scale.setScalar(RIM.r + 0.09); guide.position.y = W.hop + RIM.y * wrapper.scale.y;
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
    const stepZoom = (portrait ? { fill: 0.9, pleat: 0.64, sealing: 0.5, pour: PO.held ? 0.68 : 0.82, reveal: 0.38, result: 0.36 } : { fill: 0.95, pleat: 0.82, sealing: 0.68, pour: PO.held ? 0.74 : 0.8, reveal: 0.56, result: 0.6 })[step] ?? 1;
    const dz = damp(camera.userData.z ?? dist, dist * stepZoom, 2.5, dt); camera.userData.z = dz;
    world.position.set(0, 0, 0);
    const elev = damp(camera.userData.e ?? 0.78, { roll: 0.8, rolled: 0.8, fill: 0.7, pleat: 0.62, sealing: 0.56, pour: PO.held ? 0.5 : 0.66, reveal: 0.56, result: 0.6 }[step] ?? 0.78, 2.5, dt); camera.userData.e = elev;
    camDir.set(0, elev, Math.sqrt(1 - elev * elev));
    camera.position.copy(camDir).multiplyScalar(dz);
    const look = { fill: 0.55, sealing: 0.35, pour: PO.held ? 0.6 : 0.35, reveal: 0.4 }[step] ?? 0.3;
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
      alive = false;
      L.stop(); loopStop(rumble); loopStop(pourL); A.stopAll(); timers.forEach(clearTimeout); unbind();
      parked.forEach((g) => g.traverse((o) => { if (o.isMesh && o.geometry !== fillGeo) o.geometry.dispose(); }));
      S.dispose();
    },
  };
}
