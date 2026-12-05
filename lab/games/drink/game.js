// Make your crazy drink — 16:00, office pre-drinks.
//   1 pour     hold a bottle: it swings over the shaker glass and pours. Colours stack in layers.
//   2 shake    optional. The tin goes on; drag side to side and the layers turn into a gradient built from your colours.
//              Or pour as is: the layers become a poster-like pattern in the glass (drink/art.js).
//   3 serve    hold to tip the shaker into the glass.
//   4 garnish  one or two Christmas toppings, lined up on the bar in front of the glass: tap one, or drag it onto the glass.
//              Then name it and serve.
// onDone({ name, colors, layers, garnish, shaken, pattern, snapshot, art }) — snapshot: 256px PNG of the glass (transparent);
// art: 512px square PNG of just the liquid composition.
// The set (backdrop, reflections, bar top, contact shadows) lives in ./set.js. Every plain-string line is editable (?edit).
import { THREE, PAL, stage, chrome, loop, pointer, sfx, hint, endCard, css, clamp, lerp, damp, rand, ss, snapshot } from '../_kit/kit.js';
import { makeArt, gradientFor } from './art.js';
import { backdrop, barEnv, bar, blob, disposeBlob } from './set.js';
import { editable, bindCopy } from '../../_edit/copyedit.js';

export const copy = editable('drink', {
  pour: 'Hold a bottle to pour.',
  shakeBtn: 'Shake it',
  skipBtn: 'Pour as is',
  full: 'Full.',
  shake: 'Drag side to side.',
  serve: 'Hold to pour.',
  garnish: 'Tap or drag one or two.',
  doneBtn: 'Done',
  name: 'Name it.',
  serveBtn: 'Serve',
  noname: 'No name.',
  step: 'Step',
  end2: '16:00. Pre-drinks.',
  again: 'Again',
});
const NS = 'drink:';

const P = PAL.office;
const N = 64;          // cells per liquid column
const MAX = 0.9;       // shaker fill limit
const SHAKES = 8;      // good shakes to mix
const MAXG = 2;        // garnish limit

const BOTTLES = [
  { hex: '#c8ff3d', shape: 'tall' },
  { hex: '#ffb13d', shape: 'round' },
  { hex: '#ff3d9a', shape: 'square' },
  { hex: '#2ec5ff', shape: 'flask' },
  { hex: '#8a3dff', shape: 'slim' },
  { hex: '#eafcff', shape: 'soda', fizz: 1 },
];
const SHAPES = {
  tall: [[0, 0], [0.2, 0], [0.22, 0.03], [0.22, 0.86], [0.19, 0.98], [0.09, 1.08], [0.075, 1.36]],
  round: [[0, 0], [0.16, 0], [0.27, 0.12], [0.3, 0.38], [0.26, 0.62], [0.12, 0.78], [0.08, 0.86], [0.075, 1.12]],
  square: [[0, 0], [0.3, 0], [0.31, 0.03], [0.31, 0.78], [0.14, 0.9], [0.08, 0.95], [0.075, 1.16]],
  flask: [[0, 0], [0.28, 0], [0.3, 0.05], [0.22, 0.42], [0.1, 0.62], [0.075, 0.7], [0.07, 1.12]],
  slim: [[0, 0], [0.15, 0], [0.16, 0.04], [0.16, 1.08], [0.1, 1.18], [0.06, 1.26], [0.055, 1.46]],
  soda: [[0, 0], [0.18, 0], [0.2, 0.05], [0.17, 0.36], [0.21, 0.6], [0.2, 0.8], [0.1, 0.98], [0.07, 1.22]],
};

const STYLE = `
.dk-step{position:absolute;left:max(16px,5cqw);top:max(16px,5cqh);pointer-events:none;display:flex;gap:6px;align-items:center;
  font:400 clamp(10px,2.8cqmin,12px)/1 "Space Mono",monospace;letter-spacing:.14em;text-transform:uppercase;color:rgba(246,241,234,.6);transition:opacity .6s}
.dk-step i{display:block;width:clamp(14px,4cqmin,22px);height:2px;border-radius:2px;background:rgba(246,241,234,.22);transition:background .4s}
.dk-step i.on{background:${P.a}}
.dk-chips{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(18px,7cqh) + 38px);display:flex;gap:10px;flex-wrap:wrap;justify-content:center;max-width:92cqw}
.dk-chip.alt{background:rgba(7,6,13,.55);color:#f6f1ea;box-shadow:inset 0 0 0 1px rgba(246,241,234,.35)}
.dk-chip{position:relative;min-height:44px;padding:0 22px;border-radius:999px;border:0;
  background:#f6f1ea;color:#07060d;font:700 clamp(11px,3.2cqmin,13px)/1 "Space Mono",monospace;letter-spacing:.14em;text-transform:uppercase;cursor:pointer;
  transition:opacity .4s cubic-bezier(.16,1,.3,1),transform .4s cubic-bezier(.16,1,.3,1)}
.dk-chip.off{opacity:0;pointer-events:none;transform:translateY(8px)}
.dk-meter{position:absolute;left:50%;bottom:calc(max(18px,7cqh) + 30px);width:min(44cqw,220px);height:3px;border-radius:3px;background:rgba(246,241,234,.18);
  transform:translateX(-50%);overflow:hidden;opacity:0;transition:opacity .4s;pointer-events:none}
.dk-meter.on{opacity:1}
.dk-meter i{display:block;height:100%;width:0;background:${P.a};transition:width .15s}
.dk-name{position:absolute;left:50%;bottom:max(18px,7cqh);transform:translateX(-50%);display:flex;gap:8px;width:min(92cqw,440px);
  transition:opacity .4s cubic-bezier(.16,1,.3,1),transform .4s cubic-bezier(.16,1,.3,1)}
.dk-name.off{opacity:0;pointer-events:none;transform:translate(-50%,10px)}
.dk-name input{flex:1;min-width:0;min-height:48px;border-radius:999px;border:1px solid rgba(246,241,234,.3);background:rgba(7,6,13,.6);color:#f6f1ea;
  padding:0 20px;font:400 16px/1 "Space Mono",monospace;letter-spacing:.04em;outline:none;-webkit-appearance:none;appearance:none}
.dk-name label{position:relative;flex:1;min-width:0;display:flex}
.dk-name .dk-ph{position:absolute;left:21px;top:50%;transform:translateY(-50%);pointer-events:none;color:rgba(246,241,234,.5);
  font:400 16px/1 "Space Mono",monospace;letter-spacing:.04em;transition:opacity .2s}
.dk-name input:not(:placeholder-shown)+.dk-ph{opacity:0}
.dk-name input:focus{border-color:${P.a}}
.dk-name button{min-height:48px;padding:0 20px;border-radius:999px;border:0;background:#f6f1ea;color:#07060d;cursor:pointer;
  font:700 clamp(11px,3.2cqmin,13px)/1 "Space Mono",monospace;letter-spacing:.14em;text-transform:uppercase}
.mg.dk-done .dk-step{opacity:0}
.mg.dk .mg-end .l1{font-size:clamp(34px,12cqmin,140px);max-width:94cqw;overflow-wrap:anywhere}
.mg.dk-done .mg-end{justify-content:flex-end;padding-bottom:calc(max(18px,7cqh) + 26px)}
@container (max-aspect-ratio: 9/10) { .dk-chips{top:auto;right:auto;left:50%;transform:translateX(-50%);bottom:calc(max(18px,7cqh) + 38px);justify-content:center;max-width:92cqw} }
.mg.dk .ce{pointer-events:auto}
.mg.dk .mg-end:not(.on) .ce,.mg.dk .mg-again:not(.on).ce,.mg.dk .dk-name.off .ce,.mg.dk .dk-chip.off .ce,.mg.dk .mg-hint.off .ce{outline:none}
.mg.dk .mg-hint,.mg.dk .mg-again{text-shadow:0 1px 18px rgba(7,4,6,.8)}
@media (prefers-reduced-motion:reduce){.dk-chip,.dk-name{transition-duration:.01s}}
`;

// ---------- colour: mix in absorbance space (Beer-Lambert), so it blends like dye in water
const toA = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b].map((v) => -Math.log(Math.max(0.03, v))); };
const toSB = (v) => 255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

function addLiquid(col, A3, d, stir) {
  if (d <= 0) return;
  const from = col.level, to = Math.min(1, from + d);
  const i0 = Math.floor(from * N), i1 = Math.min(N - 1, Math.floor(to * N - 1e-6));
  for (let i = i0; i <= i1; i++) {
    const lo = i / N, hi = (i + 1) / N;
    const had = clamp((from - lo) * N), add = clamp((Math.min(to, hi) - Math.max(from, lo)) * N);
    const w = add / Math.max(1e-5, had + add);
    for (let k = 0; k < 3; k++) col.A[i * 3 + k] = lerp(col.A[i * 3 + k], A3[k], w);
  }
  col.level = to;
  if (stir > 0) diffuse(col, stir, 1, Math.max(0, i1 - 5), i1);
}
const tmpA = new Float32Array(N * 3);
// each good shake pulls the column toward the gradient its colours make (not toward a muddy average)
function toGradient(col, grad, m) {
  const n = Math.ceil(col.level * N); if (n < 1 || !grad) return;
  for (let i = 0; i < n; i++) {
    const c = grad.at(i / Math.max(1, n - 1));
    for (let k = 0; k < 3; k++) col.A[i * 3 + k] = lerp(col.A[i * 3 + k], -Math.log(Math.max(0.03, c[k])), m * (0.7 + 0.6 * Math.random()));
  }
}
function diffuse(col, D, iters = 1, lo = 0, hi = Math.ceil(col.level * N) - 1) {
  if (hi <= lo) return;
  for (let it = 0; it < iters; it++) {
    tmpA.set(col.A);
    for (let i = lo; i <= hi; i++) {
      const a = Math.max(lo, i - 1), b = Math.min(hi, i + 1);
      for (let k = 0; k < 3; k++) col.A[i * 3 + k] = tmpA[i * 3 + k] + D * 0.5 * (tmpA[a * 3 + k] + tmpA[b * 3 + k] - 2 * tmpA[i * 3 + k]);
    }
  }
}

// ---------- liquid: a lathe of the vessel's inside, cut by a world-space surface plane.
// Back faces seen through the cut read as the surface, so it works tilted too.
const LIQ_VS = `varying vec3 vW; varying vec3 vN; varying float vY; varying float vX;
void main(){ vY=position.y; vX=position.x; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
const LIQ_FS = `uniform sampler2D uCol, uArt; uniform float uY0, uH, uGlit, uT, uUseArt, uRimR, uVTop; uniform vec3 uP, uN, uTop;
varying vec3 vW; varying vec3 vN; varying float vY; varying float vX;
float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
void main(){
  float s = dot(vW - uP, uN);
  if (s > 0.0) discard;
  vec3 V = normalize(cameraPosition - vW);
  vec3 col;
  float f = 1. - abs(dot(normalize(vN), V));
  if (uUseArt > .5) {
    // the poster, projected flat from the front so it reads as a picture inside the glass
    vec3 c = texture2D(uArt, vec2(vX / (2. * uRimR) + .5, clamp((vY - uY0) / (uVTop - uY0), 0., 1.))).rgb;
    col = gl_FrontFacing ? c * (.9 + .3 * f * f) + vec3(1.) * pow(f, 8.) * .2 : c * 1.08;
  } else if (gl_FrontFacing) {
    vec3 c = texture2D(uCol, vec2(.5, clamp((vY - uY0) / (uH - uY0), 0., 1.))).rgb;
    col = c * (.6 + .6 * f * f) + vec3(1.) * pow(f, 7.) * .3;
  } else {
    col = uTop * 1.25 + .03;
  }
  col += uTop * smoothstep(-.03, 0., s) * .8;             // bright meniscus line
  if (uGlit > 0.) { float g = h3(floor(vW * 70.) + floor(uT * 7.)); col += step(1. - .012 * uGlit, g) * uGlit * vec3(1.8, 1.5, 2.); }
  float lum = dot(col, vec3(.2126, .7152, .0722));
  col = max(mix(vec3(lum), col, uUseArt > .5 ? 1.08 : 1.4), 0.);   // keep it loud
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`;
const BUB_VS = `attribute float kind; attribute float seed; uniform float uPx; varying float vK; varying float vS; varying vec3 vW;
void main(){ vK=kind; vS=seed; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; gl_Position=projectionMatrix*mv;
  gl_PointSize = (kind > 1.5 ? 0. : (kind > .5 ? .05 : .035 + seed * .03)) * uPx / (-mv.z); }`;
const BUB_FS = `uniform vec3 uP, uN; uniform float uT; varying float vK; varying float vS; varying vec3 vW;
void main(){
  if (vK > 1.5 || dot(vW - uP, uN) > -.01) discard;
  float d = length(gl_PointCoord - .5); if (d > .5) discard;
  if (vK < .5) { float a = smoothstep(.5, .38, d) * (.3 + .7 * smoothstep(.2, .42, d)); gl_FragColor = vec4(vec3(1.), a * .8); }
  else { float tw = .5 + .5 * sin(uT * 18. + vS * 60.); vec3 c = .6 + .4 * cos(6.2831 * (vS + vec3(0., .33, .67))); gl_FragColor = vec4(c * (1. + tw * 2.), smoothstep(.5, .1, d)); }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function makeVessel({ outer, inner, rimR, rimY, glassMat, rimMat, segs = 56, NB = 60 }) {
  const g = new THREE.Group();
  const y0 = inner[0][1], H = inner[inner.length - 1][1];
  const col = { A: new Float32Array(N * 3), level: 0, fizz: 0, glit: 0 };
  const data = new Uint8Array(N * 4).fill(255);
  const tex = new THREE.DataTexture(data, 1, N); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const U = { uCol: { value: tex }, uY0: { value: y0 }, uH: { value: H }, uP: { value: new THREE.Vector3(0, -99, 0) }, uN: { value: new THREE.Vector3(0, 1, 0) },
    uTop: { value: new THREE.Color() }, uGlit: { value: 0 }, uT: { value: 0 }, uArt: { value: tex }, uUseArt: { value: 0 }, uRimR: { value: rimR }, uVTop: { value: H } };
  const liq = new THREE.Mesh(new THREE.LatheGeometry(inner.map(([r, y]) => new THREE.Vector2(r * 0.985, y)), segs),
    new THREE.ShaderMaterial({ uniforms: U, vertexShader: LIQ_VS, fragmentShader: LIQ_FS, side: THREE.DoubleSide }));
  liq.visible = false; g.add(liq);
  const glass = new THREE.Mesh(new THREE.LatheGeometry(outer.map(([r, y]) => new THREE.Vector2(r, y)), segs), glassMat);
  glass.renderOrder = 3; g.add(glass);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(rimR, 0.012, 8, 72), rimMat); rim.rotation.x = Math.PI / 2; rim.position.y = rimY; g.add(rim);
  // bubbles + glitter, in vessel space, cut by the same plane
  const bPos = new Float32Array(NB * 3), bKind = new Float32Array(NB).fill(2), bSeed = new Float32Array(NB).map(() => Math.random());
  const bA = new Float32Array(NB).map(() => rand(0, 6.283)), bR = new Float32Array(NB).map(() => Math.sqrt(Math.random()) * 0.8), bY = new Float32Array(NB);
  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3)); bGeo.setAttribute('kind', new THREE.BufferAttribute(bKind, 1)); bGeo.setAttribute('seed', new THREE.BufferAttribute(bSeed, 1));
  const BU = { uP: U.uP, uN: U.uN, uT: U.uT, uPx: { value: 800 } };
  const bub = new THREE.Points(bGeo, new THREE.ShaderMaterial({ uniforms: BU, vertexShader: BUB_VS, fragmentShader: BUB_FS, transparent: true, depthWrite: false }));
  bub.frustumCulled = false; bub.renderOrder = 2; g.add(bub);

  const rAt = (y) => { for (let i = 1; i < inner.length; i++) { const [r1, y1] = inner[i], [r0, yy0] = inner[i - 1]; if (y <= y1 || i === inner.length - 1) return lerp(r0, r1, clamp((y - yy0) / Math.max(1e-4, y1 - yy0))); } return 0; };
  const sl = { x: 0, z: 0, vx: 0, vz: 0 }, prevP = new THREE.Vector3(), prevV = new THREE.Vector3(), wp = new THREE.Vector3(), vel = new THREE.Vector3();
  let first = true;
  const V = {
    g, col, U, BU, liq, y0, H, rimR, rimY, rAt, sl,
    surfLocal: () => y0 + col.level * (H - y0),
    kick(x, z = 0) { sl.vx += x; sl.vz += z; },
    update(dt, t, lipY = null, wob = 1) {
      g.updateWorldMatrix(true, false);
      U.uT.value = t;
      const ly = V.surfLocal();
      U.uP.value.set(0, ly, 0).applyMatrix4(g.matrixWorld);
      if (lipY !== null) U.uP.value.y = Math.min(U.uP.value.y, lipY);
      // slosh: a damped spring pushed by how the glass moves
      g.getWorldPosition(wp);
      if (first) { prevP.copy(wp); first = false; }
      vel.copy(wp).sub(prevP).divideScalar(Math.max(dt, 1e-3)); prevP.copy(wp);
      sl.vx += (vel.x - prevV.x) * 0.5 * wob; sl.vz += (vel.z - prevV.z) * 0.5 * wob; prevV.copy(vel);
      sl.vx += (-sl.x * 70 - sl.vx * 4) * dt; sl.vz += (-sl.z * 70 - sl.vz * 4) * dt;
      sl.x = clamp(sl.x + sl.vx * dt, -0.45, 0.45); sl.z = clamp(sl.z + sl.vz * dt, -0.45, 0.45);
      U.uN.value.set(sl.x, 1, sl.z).normalize();
      // texture from the column
      const top = Math.max(0, Math.ceil(col.level * N) - 1);
      for (let i = 0; i < N; i++) {
        const j = Math.min(i, top);
        data[i * 4] = toSB(Math.exp(-col.A[j * 3])); data[i * 4 + 1] = toSB(Math.exp(-col.A[j * 3 + 1])); data[i * 4 + 2] = toSB(Math.exp(-col.A[j * 3 + 2]));
      }
      tex.needsUpdate = true;
      U.uTop.value.setRGB(Math.exp(-col.A[top * 3]), Math.exp(-col.A[top * 3 + 1]), Math.exp(-col.A[top * 3 + 2]), THREE.LinearSRGBColorSpace);
      U.uGlit.value = col.glit;
      liq.visible = col.level > 0.004;
      // bubbles rise, glitter swirls
      const nB = col.level > 0.02 ? Math.round(col.fizz * NB * 0.65) : 0, nG = col.level > 0.02 ? Math.round(col.glit * NB * 0.45) : 0;
      const hTop = ly - 0.02;
      for (let i = 0; i < NB; i++) {
        const k = i < nB ? 0 : i < nB + nG ? 1 : 2;
        if (k !== bKind[i]) { bKind[i] = k; bY[i] = rand(y0 + 0.02, Math.max(y0 + 0.03, hTop)); }
        if (k === 0) { bY[i] += dt * (0.2 + bSeed[i] * 0.4); bA[i] += dt * 0.3; if (bY[i] > hTop) { bY[i] = y0 + 0.02; bA[i] = rand(0, 6.283); } }
        else if (k === 1) { bA[i] += dt * (0.5 + bSeed[i] * 0.6 + Math.abs(sl.vx) * 2); bY[i] = clamp(bY[i] + Math.sin(t * 0.7 + bSeed[i] * 9) * dt * 0.05, y0 + 0.02, hTop); }
        const r = bR[i] * V.rAt(bY[i]);
        bPos[i * 3] = Math.cos(bA[i]) * r; bPos[i * 3 + 1] = bY[i]; bPos[i * 3 + 2] = Math.sin(bA[i]) * r;
      }
      bGeo.attributes.position.needsUpdate = true; bGeo.attributes.kind.needsUpdate = true;
    },
    reset() { col.level = 0; col.fizz = 0; col.glit = 0; col.A.fill(0); Object.assign(sl, { x: 0, z: 0, vx: 0, vz: 0 }); first = true; },
    dispose() { tex.dispose(); },
  };
  return V;
}

// ---------- garnish builders (origin = the point that touches the glass)
function canvasTex(draw, w = 256, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function buildCane(keep) {
  // a candy cane hooked over the rim: hook at the origin, straight part hanging outside
  const tex = keep(canvasTex((x, w, h) => { x.fillStyle = '#fff6ee'; x.fillRect(0, 0, w, h); x.fillStyle = '#ff2a3a'; for (let i = -h; i < w; i += 22) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 11, 0); x.lineTo(i + 11 + h, h); x.lineTo(i + h, h); x.fill(); } }, 256, 32));
  tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(3, 1);
  const pts = [];
  for (let i = 0; i <= 12; i++) { const a = Math.PI - (i / 12) * Math.PI; pts.push(new THREE.Vector3(Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0)); }
  pts.push(new THREE.Vector3(0.09, -0.2, 0), new THREE.Vector3(0.09, -0.55, 0));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.03, 12, false),
    new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.2, clearcoat: 1, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.15 })));
  return g;
}
function buildBauble() {
  // a chrome bauble on a gold thread; hooks over the rim
  const g = new THREE.Group();
  const gold = new THREE.MeshPhysicalMaterial({ color: '#e9c27a', metalness: 1, roughness: 0.25, envMapIntensity: 1.6 });
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 5), gold); thread.position.set(0.04, -0.1, 0); g.add(thread);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 6, 16, Math.PI), gold); hook.position.set(0.01, 0, 0); g.add(hook);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 40, 28), new THREE.MeshPhysicalMaterial({ color: '#d8102a', metalness: 0.55, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.35, iridescenceIOR: 1.5, envMapIntensity: 1.8, emissive: '#4a0008', emissiveIntensity: 0.4 })); ball.position.set(0.04, -0.37, 0); g.add(ball);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.05, 20), chrome('#ffd9a0', { iridescence: 0.2 })); cap.position.set(0.04, -0.215, 0); g.add(cap);
  return g;
}
function buildOrange(keep) {
  // an orange wheel: peel, pith ring, segments
  const tex = keep(canvasTex((x, w) => {
    const c = w / 2; x.fillStyle = '#ff7a12'; x.beginPath(); x.arc(c, c, c, 0, 7); x.fill();
    x.fillStyle = '#fff1d8'; x.beginPath(); x.arc(c, c, c * 0.9, 0, 7); x.fill();
    for (let i = 0; i < 10; i++) {
      const a0 = (i / 10) * Math.PI * 2 + 0.045, a1 = ((i + 1) / 10) * Math.PI * 2 - 0.045;
      const gr = x.createRadialGradient(c, c, c * 0.1, c, c, c * 0.84); gr.addColorStop(0, '#ffc25a'); gr.addColorStop(1, i % 2 ? '#ff8f1f' : '#ff9a2a');
      x.fillStyle = gr; x.beginPath(); x.moveTo(c, c); x.arc(c, c, c * 0.84, a0, a1); x.closePath(); x.fill();
    }
    x.globalAlpha = 0.35; x.strokeStyle = '#fff6e0'; x.lineWidth = 1.2;
    for (let i = 0; i < 160; i++) { const a = Math.random() * 6.283, r0 = c * (0.15 + Math.random() * 0.55); x.beginPath(); x.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0); x.lineTo(c + Math.cos(a) * (r0 + 10), c + Math.sin(a) * (r0 + 10)); x.stroke(); }
    x.globalAlpha = 1; x.fillStyle = '#fff1d8'; x.beginPath(); x.arc(c, c, c * 0.07, 0, 7); x.fill();
  }, 512, 512));
  const face = new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15, emissive: '#ff8a1a', emissiveIntensity: 0.18, emissiveMap: tex });
  const peel = new THREE.MeshPhysicalMaterial({ color: '#ff7a12', roughness: 0.42, clearcoat: 0.6, emissive: '#c84a00', emissiveIntensity: 0.15 });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 56), [peel, face, face]); m.rotation.x = Math.PI / 2;
  const g = new THREE.Group(); g.add(m); return g;
}
function buildRosemary() {
  // a rosemary sprig: a woody stem, needles in a loose spiral (one instanced mesh)
  const g = new THREE.Group();
  const stemM = new THREE.MeshStandardMaterial({ color: '#6b5a3a', roughness: 0.7 });
  const crv = new THREE.CatmullRomCurve3([[0, 0, 0], [0.01, 0.2, 0.005], [-0.01, 0.42, 0], [0.012, 0.62, -0.005]].map((p) => new THREE.Vector3(...p)));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(crv, 24, 0.009, 6, false), stemM));
  const ndl = new THREE.CylinderGeometry(0.004, 0.009, 0.13, 5).translate(0, 0.065, 0);
  const NN = 64;
  const im = new THREE.InstancedMesh(ndl, new THREE.MeshPhysicalMaterial({ color: '#2f6e4c', roughness: 0.5, sheen: 1, sheenColor: new THREE.Color('#bfe8cf'), emissive: '#0c3a22', emissiveIntensity: 0.3 }), NN);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < NN; i++) {
    const k = i / (NN - 1), y = 0.08 + k * 0.54, a = i * 2.4;
    crv.getPointAt(Math.min(1, y / 0.62), p);
    e.set(Math.sin(a) * 1.05, 0, -Math.cos(a) * 1.05); q.setFromEuler(e);
    const s = 0.75 + 0.45 * Math.sin(k * Math.PI) - k * 0.25; sc.set(1, s, 1);
    im.setMatrixAt(i, m4.compose(p, q, sc));
  }
  g.add(im);
  return g;
}
function buildStar() {
  // a gold tree-top star; origin between its two lower points, so it can stand on the rim (or the bar)
  const R = 0.17, r = 0.072, sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r : R; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.018, bevelSegments: 3 });
  geo.translate(0, R * Math.cos(Math.PI / 5) + 0.012, -0.015);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: '#ffcf70', metalness: 1, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2.6, emissive: '#a8700f', emissiveIntensity: 0.55 })));
  return g;
}
function buildJar(glassMat, capMat) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 24), glassMat); body.renderOrder = 3; g.add(body);
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.15, 24), chrome('#ffffff', { roughness: 0.35, iridescence: 1, envMapIntensity: 2 })); fill.position.y = -0.02; g.add(fill);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.06, 24), capMat); cap.position.y = 0.12; g.add(cap);
  return g;
}

export default async function mount(el, { onDone = () => {}, sound, reduced = false } = {}) {
  css('mg-drink-css', STYLE);
  const S = stage(el, { fov: 30, exposure: 1.1 });
  const { scene, camera, root } = S;
  root.classList.add('dk');
  const A = sfx(sound);
  // ---------- the set: aurora backdrop, festive studio reflections, a polished stone bar
  const BG = backdrop(S, { reduced });
  barEnv(S);
  scene.add(new THREE.HemisphereLight('#ffe9d2', '#1a0b12', 0.7));
  const key = new THREE.DirectionalLight('#fff1de', 1.7); key.position.set(2, 6, 4); scene.add(key);
  const rimL = new THREE.DirectionalLight('#ff4f6a', 1.3); rimL.position.set(-4, 3, -4); scene.add(rimL);
  const rimR = new THREE.DirectionalLight('#ffb31a', 1.1); rimR.position.set(5, 2.5, -3); scene.add(rimR);
  const wob = reduced ? 0.3 : 1;
  const keep = (x) => S.keep(x);
  const BAR = bar(S, { front: 8.5 });

  const world = new THREE.Group(); scene.add(world);
  const chromeMat = chrome('#ffffff', { roughness: 0.1 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#eef4ff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.13, clearcoat: 1, clearcoatRoughness: 0.02,
    envMapIntensity: 2.2, iridescence: 0.5, iridescenceIOR: 1.4, iridescenceThicknessRange: [200, 600], depthWrite: false, side: THREE.DoubleSide });
  const rimMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0.6, roughness: 0.08, clearcoat: 1, envMapIntensity: 2.4, emissive: '#ffffff', emissiveIntensity: 0.15 });

  // ---------- layout. BH: bottle homes on the bar [x, z], flanking the shaker. GS: topping slots [x, z], in front of the glass.
  const L = { wide: true, sc: 0.85, mixX: -0.85, coupeX: 0.8, dist: 8, ty: 1.4, BH: [], GS: [], gsc: 1, cell: 1 };

  // ---------- vessels
  const mix = makeVessel({
    outer: [[0, 0], [0.4, 0], [0.42, 0.03], [0.5, 1.55]], inner: [[0, 0.12], [0.39, 0.12], [0.475, 1.52]],
    rimR: 0.5, rimY: 1.55, glassMat, rimMat,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.11, 48), glassMat); base.position.y = 0.06; base.renderOrder = 3; mix.g.add(base);
  const mixRig = new THREE.Group(); mixRig.add(mix.g); world.add(mixRig);
  const LIP = new THREE.Vector3(0.5, 1.55, 0);
  // the tin: an upside-down chrome cup that caps the glass for shaking
  const tin = new THREE.Group();
  const tinBody = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.56, 1.1, 56, 1, true), chrome('#ffffff', { roughness: 0.14, side: THREE.DoubleSide })); tin.add(tinBody);
  const tinTop = new THREE.Mesh(new THREE.CircleGeometry(0.44, 56), chromeMat); tinTop.rotation.x = -Math.PI / 2; tinTop.position.y = 0.55; tin.add(tinTop);
  const tinRing = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.02, 8, 56), chromeMat); tinRing.rotation.x = Math.PI / 2; tinRing.position.y = -0.55; tin.add(tinRing);
  tin.visible = false; mixRig.add(tin);
  const TIN_Y = 1.15 + 0.55;

  const coupe = makeVessel({
    outer: [[0, 0], [0.42, 0], [0.43, 0.015], [0.4, 0.035], [0.06, 0.06], [0.035, 0.2], [0.035, 0.84], [0.07, 0.92], [0.8, 1.67]],
    inner: [[0, 0.95], [0.03, 0.95], [0.765, 1.655]], rimR: 0.8, rimY: 1.67, glassMat, rimMat,
  });
  const coupeRig = new THREE.Group(); coupeRig.add(coupe.g); world.add(coupeRig); coupeRig.visible = false;
  const coaster = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.025, 64), chrome('#ffffff', { roughness: 0.2 })); coaster.position.y = 0.0125; coaster.scale.setScalar(0.001); coupeRig.add(coaster);
  const C = { x: 6, sq: 0, sqV: 0, hop: 0, hopV: 0, spin: 0 };
  // contact shadows: everything stands on the bar
  const mixShadow = blob(S, 1.35, 1.35, 0.7); world.add(mixShadow);
  const coupeShadow = blob(S, 1.25, 1.25, 0.65); coupeRig.add(coupeShadow);

  // ---------- bottles
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const proxyGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  const bottles = BOTTLES.map((b, i) => {
    const g = new THREE.Group();
    const pts = SHAPES[b.shape], top = pts[pts.length - 1];
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), b.shape === 'square' ? 4 : 32),
      new THREE.MeshPhysicalMaterial({ color: b.hex, emissive: b.hex, emissiveIntensity: b.fizz ? 0.06 : 0.2, metalness: 0.35, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05,
        envMapIntensity: 1.3, transparent: !!b.fizz, opacity: b.fizz ? 0.55 : 1, depthWrite: !b.fizz }));
    if (b.shape === 'square') body.rotation.y = Math.PI / 4;
    g.add(body);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.03, top[0] * 1.05, 0.16, 20), chromeMat); spout.position.y = top[1] + 0.08; g.add(spout);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(top[0] * 1.12, 0.02, 8, 24), chromeMat); collar.rotation.x = Math.PI / 2; collar.position.y = top[1] - 0.04; g.add(collar);
    world.add(g);
    const proxy = new THREE.Mesh(proxyGeo, hidden); proxy.userData.i = i; world.add(proxy);
    const rMax = Math.max(...pts.map((q) => q[0]));
    const sh = blob(S, rMax * 2.6, rMax * 2.6, 0.75); world.add(sh);
    return { ...b, i, g, proxy, sh, rMax, tipY: top[1] + 0.16, h: top[1], A3: toA(b.hex), k: 0, glugT: 0 };
  });

  // ---------- garnish: Christmas toppings. rest: how it lies on the bar (Euler), ds: display scale, tgt: its place on the glass.
  const onRim = (a, dy = 0) => [0.8 * Math.cos(a), 1.67 + dy, 0.8 * Math.sin(a)];
  const GARN = [
    { id: 'star', obj: buildStar(), rest: [0, 0.25, 0], ds: 1.2, tgt: () => [onRim(-Math.PI / 2 - 0.55, -0.01), [0, 0.2, 0.06]] },
    { id: 'glitter', obj: buildJar(glassMat, chromeMat), rest: [0, 0.4, 0], ds: 1.2, tgt: () => [[0.12, 1.67 + 0.5, 0.05], [0, 0, 2.3]], jar: 1 },
    { id: 'bauble', obj: buildBauble(), rest: [0, 0.6, Math.PI / 2 + 0.42], ds: 1, tgt: () => [onRim(2.85), [0, -2.85, 0]] },
    { id: 'orange', obj: buildOrange(keep), rest: [0, 0.35, 0], ds: 1.05, tgt: () => [onRim(0.55, 0.1), [0, -0.55, 0]] },
    { id: 'candycane', obj: buildCane(keep), rest: [0, 0.3, 1.255], ds: 1.05, tgt: () => [onRim(-0.5), [0, 0.5, 0]] },
    { id: 'rosemary', obj: buildRosemary(), rest: [0, 0.5, -Math.PI / 2], ds: 1.15, tgt: (sy) => [[-0.16, sy - 0.12, 0.02], [0.15, 0, 0.42]], surf: -0.12 },
  ].map((G, i) => {
    world.add(G.obj);
    // resting pose: lowest point on the bar, footprint centred on the slot
    G.obj.rotation.set(...G.rest); G.obj.position.set(0, 0, 0); G.obj.scale.setScalar(1); G.obj.updateMatrixWorld(true);
    const bx = new THREE.Box3().setFromObject(G.obj), ctr = bx.getCenter(new THREE.Vector3()), sz = bx.getSize(new THREE.Vector3());
    const proxy = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), hidden); proxy.userData.gi = i; world.add(proxy);
    const sh = blob(S, 1, 1, 0.7); sh.userData.w = Math.max(0.3, sz.x * 1.3); sh.userData.d = Math.max(0.3, sz.z * 1.7); world.add(sh);
    return {
      ...G, i, proxy, sh, state: 'shelf', t: 0, from: new THREE.Vector3(), q0: new THREE.Quaternion(), s0: 1, to: new THREE.Vector3(), q1: new THREE.Quaternion(), fade: 1,
      off: new THREE.Vector3(-ctr.x, -bx.min.y, -ctr.z), qRest: new THREE.Quaternion().setFromEuler(new THREE.Euler(...G.rest)), ht: sz.y,
      h: 1.4, vh: 0, delay: 0, out: 0, lift: 0, pos: new THREE.Vector3(), drag: new THREE.Vector3(),
    };
  });
  GARN.forEach((G) => { G.obj.visible = false; G.sh.visible = false; });
  const homeOf = (G, out = new THREE.Vector3()) => {
    const [x, z] = L.GS[G.i] || [0, 0], s = L.gsc * G.ds;
    return out.set(x, 0, z).addScaledVector(G.off, s);
  };

  // ---------- pour stream + splash/sparkle particles (world space)
  const stream = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, -0.5, 0),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }));
  stream.visible = false; stream.renderOrder = 1; world.add(stream);
  const NPS = reduced ? 40 : 120;
  const sPos = new Float32Array(NPS * 3), sCol = new Float32Array(NPS * 3), sLife = new Float32Array(NPS).fill(1), sSize = new Float32Array(NPS), sTw = new Float32Array(NPS);
  const sVel = Array.from({ length: NPS }, () => new THREE.Vector3());
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3)); sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  sGeo.setAttribute('life', new THREE.BufferAttribute(sLife, 1)); sGeo.setAttribute('size', new THREE.BufferAttribute(sSize, 1)); sGeo.setAttribute('tw', new THREE.BufferAttribute(sTw, 1));
  const spMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uPx: { value: 800 }, uT: { value: 0 } },
    vertexShader: `attribute float life; attribute float size; attribute vec3 color; attribute float tw; uniform float uPx; varying float vL; varying vec3 vC; varying float vTw;
      void main(){ vL=life; vC=color; vTw=tw; vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv; gl_PointSize=size*uPx/(-mv.z); }`,
    fragmentShader: `uniform float uT; varying float vL; varying vec3 vC; varying float vTw;
      void main(){ if(vL>=1.) discard; float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.15,d);
        float tw = vTw > .5 ? (.4 + .6 * sin(uT * 30. + vL * 50.)) : 0.; gl_FragColor=vec4(vC * (1. + tw * 2.), a * (1. - vL * vL));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sparks = new THREE.Points(sGeo, spMat); sparks.frustumCulled = false; sparks.renderOrder = 4; world.add(sparks);
  const tc = new THREE.Color();
  const emit = (n, at, colr, { spread = 0.08, up = 1, size = 0.05, tw = 0, vx = 0 } = {}) => {
    let k = 0;
    for (let i = 0; i < NPS && k < n; i++) {
      if (sLife[i] < 1) continue; k++;
      const a = rand(0, Math.PI * 2);
      sPos[i * 3] = at.x + Math.cos(a) * spread; sPos[i * 3 + 1] = at.y; sPos[i * 3 + 2] = at.z + Math.sin(a) * spread;
      sVel[i].set(Math.cos(a) * rand(0.3, 1.1) + vx, rand(0.8, 2.2) * up, Math.sin(a) * rand(0.3, 1.1));
      if (typeof colr === 'function') colr(tc); else tc.copy(colr);
      sCol[i * 3] = tc.r; sCol[i * 3 + 1] = tc.g; sCol[i * 3 + 2] = tc.b;
      sLife[i] = 0; sSize[i] = size * rand(0.6, 1.3); sTw[i] = tw;
    }
  };
  const flash = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 64), new THREE.MeshBasicMaterial({ color: P.a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  flash.rotation.x = -Math.PI / 2; flash.position.y = 0.03; coupeRig.add(flash);

  S.onResize(() => {
    const wide = S.aspect >= 0.9;
    Object.assign(L, wide
      ? { wide, sc: 0.85, mixX: -0.85, coupeX: 0.8, dist: S.fitDist(6.6, 3.9), ty: 1.3, gsc: 1.1, cell: 1.05,
        BH: [[-3.0, -1.5], [-2.2, -1.0], [-1.4, -0.55], [1.4, -0.55], [2.2, -1.0], [3.0, -1.5]],
        GS: [[-1.5, 1.35], [0.5, 1.5], [1.5, 1.35], [-2.45, 1.05], [-0.5, 1.5], [2.45, 1.05]] }
      : { wide, sc: 0.6, mixX: -0.6, coupeX: 0.55, dist: S.fitDist(3.9, 4.7), ty: 1.25, gsc: 1.5, cell: 1.15,
        BH: [[-1.62, -1.5], [-1.25, -0.95], [-0.86, -0.5], [0.86, -0.5], [1.25, -0.95], [1.62, -1.5]],
        GS: [[-1.15, 1.25], [0, 1.3], [1.15, 1.25], [-1.2, 2.75], [0, 2.85], [1.2, 2.75]] });
    const px = (S.h * S.renderer.getPixelRatio() * 0.5) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    [mix, coupe].forEach((v) => (v.BU.uPx.value = px));
    spMat.uniforms.uPx.value = px;
  });

  // ---------- sound
  const glug = (lv) => { const f = 150 + lv * 520; A.tone(f * rand(0.9, 1.1), { dur: 0.07, gain: 0.12, to: f * 1.5 }); A.noise(0.05, { f: 700 + lv * 900, q: 2.5, gain: 0.07 }); };
  const clink = (f = 2600, g = 0.06, when = 0) => { A.tone(f, { dur: 0.4, type: 'triangle', gain: g, when }); A.tone(f * 1.51, { dur: 0.22, gain: g * 0.5, when }); };
  const clunk = () => { A.tone(150, { dur: 0.2, gain: 0.3, to: 70 }); A.tone(1250, { dur: 0.3, type: 'triangle', gain: 0.05 }); A.noise(0.06, { f: 2400, q: 1, gain: 0.1 }); };
  const rattle = (v) => { A.noise(0.07, { f: 2600, q: 1.5, gain: 0.16 * v }); for (let i = 0; i < 3; i++) A.tone(rand(2200, 3600), { dur: 0.05, type: 'triangle', gain: 0.05 * v, when: i * 0.022 }); };
  const pop = () => { A.tone(420, { dur: 0.12, gain: 0.25, to: 1300 }); A.noise(0.3, { f: 5000, q: 0.5, gain: 0.08, type: 'highpass' }); };
  const plop = () => { A.tone(360, { dur: 0.12, gain: 0.2, to: 140 }); A.noise(0.1, { f: 900, q: 1, gain: 0.1, type: 'lowpass' }); };
  const whoosh = () => A.noise(0.4, { f: 500, q: 0.8, gain: 0.1, to: 2600 });
  const sparkleS = () => { for (let i = 0; i < 7; i++) A.tone(rand(3000, 6000), { dur: 0.08, gain: 0.03, when: i * 0.07 }); };
  const fizzS = () => A.noise(0.14, { f: 6500, q: 0.7, gain: 0.04, type: 'highpass' });
  const chime = () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => A.tone(f, { dur: 1.1, type: 'triangle', gain: 0.06, when: i * 0.06 }));

  // ---------- DOM
  const H = hint(root, '');
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); };
  const timers = new Set();
  // every visible line is a [data-copy] span, so ?edit can reach it (lab/_edit/copyedit.js)
  const txt = (k) => { const sp = document.createElement('span'); sp.dataset.copy = NS + k; sp.textContent = copy[k]; return sp; };
  const setHint = (k) => { H.hide(); later(() => { H.el.firstChild.replaceChildren(txt(k)); bindCopy(root); H.show(); }, 260); };
  const E = endCard(root, '', copy.end2, copy.again);
  let l1 = root.querySelector('.mg-end .l1>span');
  root.querySelector('.mg-end .l2>span').dataset.copy = NS + 'end2'; root.querySelector('.mg-again').dataset.copy = NS + 'again';
  const stepEl = document.createElement('div'); stepEl.className = 'dk-step'; stepEl.setAttribute('aria-hidden', 'true');
  stepEl.innerHTML = '<i></i>'.repeat(4); stepEl.prepend(txt('step')); root.appendChild(stepEl);
  const bars = [...stepEl.querySelectorAll('i')];
  const setStep = (n) => bars.forEach((b, i) => b.classList.toggle('on', i < n));
  const shield = (x) => ['pointerdown', 'keydown', 'keyup'].forEach((ev) => x.addEventListener(ev, (e) => e.stopPropagation()));
  const chips = document.createElement('div'); chips.className = 'dk-chips'; root.appendChild(chips); shield(chips);
  const chip2 = document.createElement('button'); chip2.type = 'button'; chip2.className = 'dk-chip alt off'; chips.appendChild(chip2);
  const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'dk-chip off'; chips.appendChild(chip);
  const meter = document.createElement('div'); meter.className = 'dk-meter'; meter.innerHTML = '<i></i>'; root.appendChild(meter);
  const form = document.createElement('form'); form.className = 'dk-name off'; form.autocomplete = 'off';
  form.innerHTML = '<label><input type="text" maxlength="28" enterkeyhint="done" spellcheck="false" placeholder=" "></label><button type="submit"></button>';
  const input = form.querySelector('input'), ph = txt('name'); ph.className = 'dk-ph'; ph.id = 'dk-ph-' + Math.random().toString(36).slice(2, 8);
  input.after(ph); input.setAttribute('aria-labelledby', ph.id);
  form.querySelector('button').append(txt('serveBtn')); root.appendChild(form); shield(form);
  const showChip = (k, fn) => { chip.replaceChildren(txt(k)); chip.onclick = fn; chip.classList.remove('off'); bindCopy(root); };
  const hideChip = () => { chip.classList.add('off'); chip2.classList.add('off'); };
  const showChip2 = (k, fn) => { chip2.replaceChildren(txt(k)); chip2.onclick = fn; chip2.classList.remove('off'); bindCopy(root); };

  // ---------- state
  let step = 'pour', stepT = 0, t = 0, doneFired = false, endK = 0;
  let active = -1, holding = false, shotLeft = 0, kbI = 0, fullT = 0;
  const pours = [];
  let shaken = false, grad = null, art = null, artTex = null;
  const SH = { x: 0, xT: 0, v: 0, lastSign: 0, shakes: 0, dragging: false, x0: 0, base: 0, kbS: 1 };
  const T = { y: 5, vy: 0, state: 'off', t: 0 };
  const SV = { k: 0, hold: false, L0: 0, moved: 0, done: false, glugT: 0, x: 0 };
  let gCount = 0, drag = null, hot = 0;
  const go = (s) => { step = s; stepT = 0; };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const pick = (p, list) => { ndc.set(p.nx, p.ny); ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(list, false); return h.length ? h[0].object : null; };

  const toShake = () => {
    if (step !== 'pour') return;
    go('shake'); setStep(1); hideChip(); holding = false; active = -1; shotLeft = 0;
    T.state = 'drop'; T.y = 5; T.vy = 0; tin.visible = true; whoosh(); H.hide();
    shaken = true; grad = gradientFor(pours.map((p) => ({ hex: p.hex, amt: p.amt })));
  };
  const pourAsIs = () => { if (step !== 'pour') return; hideChip(); holding = false; active = -1; shotLeft = 0; shaken = false; H.hide(); toServe(); };
  const toServe = () => {
    go('serve'); setStep(2); meter.classList.remove('on'); coupeRig.visible = true; C.x = 6; SV.L0 = Math.max(0.05, mix.col.level); SV.moved = 0; SV.done = false; whoosh();
    // the picture the glass will hold: a gradient if shaken, a pattern from the layers if not
    art = makeArt(pours.map((p) => ({ hex: p.hex, amt: p.amt })), shaken);
    artTex?.dispose(); artTex = new THREE.CanvasTexture(art.canvas); artTex.colorSpace = THREE.SRGBColorSpace;
    const finalLv = Math.min(0.93, 0.93 * Math.cbrt(SV.L0 / 0.9));
    coupe.U.uArt.value = artTex; coupe.U.uUseArt.value = 1; coupe.U.uVTop.value = coupe.y0 + finalLv * (coupe.H - coupe.y0);
    later(() => setHint('serve'), 500);
  };
  const toGarnish = () => {
    go('garnish'); setStep(3); setHint('garnish');
    // the toppings drop onto the bar one after another
    GARN.forEach((G, i) => { G.h = 1.2; G.vh = 0; G.delay = 0.15 + i * 0.09; G.out = 0; G.lift = 0; homeOf(G, G.pos); G.pos.y += G.h; });
    later(() => step === 'garnish' && showChip('doneBtn', toName), 900); };
  const toName = () => {
    if (step !== 'garnish') return;
    go('name'); setStep(4); hideChip(); H.hide();
    later(() => { if (step !== 'name') return; form.classList.remove('off'); try { input.focus({ preventScroll: true }); } catch (_) { /* noop */ } }, 450);
  };
  const sampleColors = () => (art ? art.palette.slice() : []);
  const serveIt = () => {
    if (step !== 'name') return;
    const name = (input.value || '').replace(/\s+/g, ' ').trim().slice(0, 28) || copy.noname;
    input.blur(); form.classList.add('off');
    C.spin = 0; coupeRig.rotation.y = 0; S.render();
    let shot = '';
    const op = glassMat.opacity; glassMat.opacity = 0.32; // a bit more glass so it reads on paper of any colour
    try { shot = snapshot(S, [coupe.g], { dir: [0, 0.3, 1] }); } catch (_) { /* noop */ }
    glassMat.opacity = op;
    { const fresh = document.createElement('span'); l1.replaceWith(fresh); l1 = fresh; }
    l1.textContent = name; if (name === copy.noname) l1.dataset.copy = NS + 'noname'; else delete l1.dataset.copy;
    bindCopy(root);
    go('done'); root.classList.add('dk-done');
    chime(); clink(3136, 0.07, 0.05); clink(3520, 0.05, 0.17);
    C.hopV = 4; C.sqV -= 3; flash.material.opacity = 1; flash.scale.setScalar(0.5);
    later(() => E.show(), 350);
    const payload = {
      name, colors: sampleColors(), shaken, pattern: art?.style || null,
      layers: pours.map((p) => ({ color: p.hex, amount: +p.amt.toFixed(3) })),
      garnish: GARN.filter((G) => G.state !== 'shelf' && G.state !== 'drag').map((G) => G.id),
      snapshot: shot,
      art: art ? art.canvas.toDataURL('image/png') : '',
    };
    later(() => { if (!doneFired) { doneFired = true; onDone(payload); } }, 900);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); serveIt(); });

  const launchGarnish = (G) => {
    if ((G.state !== 'shelf' && G.state !== 'drag') || gCount >= MAXG || step !== 'garnish') return;
    if (drag?.G === G) drag = null;
    gCount++; G.state = 'fly'; G.t = 0;
    coupe.g.updateWorldMatrix(true, false);
    coupe.g.attach(G.obj);
    G.from.copy(G.obj.position); G.q0.copy(G.obj.quaternion); G.s0 = G.obj.scale.x; G.s1 = G.jar ? 1 : Math.max(1, L.gsc * G.ds * 0.8);
    const [p, r] = G.tgt(coupe.surfLocal());
    G.to.set(...p); G.q1.setFromEuler(new THREE.Euler(...r));
    whoosh(); H.hide();
    if (gCount >= MAXG) { hideChip(); later(toName, 1100); }
  };
  const landGarnish = (G) => {
    G.state = 'on'; C.sqV -= G.surf ? 2.2 : 1.4;
    const wp = new THREE.Vector3(); G.obj.getWorldPosition(wp);
    if (G.surf) { plop(); coupe.kick(rand(-0.4, 0.4), rand(-0.3, 0.3)); emit(10, wp, tc.copy(coupe.U.uTop.value), { spread: 0.1, up: 0.9, size: 0.05 }); }
    else if (G.jar) { G.state = 'pour'; G.t = 0; sparkleS(); }
    else clink(rand(2400, 3000), 0.05);
  };

  // dragging a topping: it follows the finger on a plane facing the camera, through its own place on the bar
  const dPlane = new THREE.Plane(), dHit = new THREE.Vector3(), dN = new THREE.Vector3(), dTmp = new THREE.Vector3(), rimC = new THREE.Vector3();
  const dragTo = (p, G) => {
    ndc.set(p.nx, p.ny); ray.setFromCamera(ndc, camera);
    camera.getWorldDirection(dN).negate();
    homeOf(G, dTmp); dTmp.y += 0.35;
    dPlane.setFromNormalAndCoplanarPoint(dN, dTmp);
    if (ray.ray.intersectPlane(dPlane, dHit)) { G.drag.copy(dHit); G.drag.y = Math.max(0.05, G.drag.y - 0.12 * L.gsc); }
  };
  // screen distance from the pointer to the middle of the glass's mouth, against the mouth's radius on screen
  const overGlass = (p) => {
    coupeRig.updateWorldMatrix(true, false);
    rimC.set(0, 1.45, 0); coupeRig.localToWorld(rimC);
    dTmp.copy(rimC).project(camera);
    const sx = (dTmp.x + 1) / 2 * p.w, sy = (1 - dTmp.y) / 2 * p.h;
    dTmp.set(0.8, 1.45, 0); coupeRig.localToWorld(dTmp); dTmp.project(camera);
    const rr = Math.abs((dTmp.x + 1) / 2 * p.w - sx);
    return Math.hypot(p.x - sx, (p.y - sy) * 1.2) < Math.max(60, rr * 1.35);
  };
  const unbind = pointer(root, {
    down(p, e) {
      if (!L_.running) return;
      try { sound?.ac?.resume?.(); } catch (_) { /* noop */ }
      const kb = e && e.type === 'keydown';
      if (step === 'done') { if (stepT > 1.5) reset(); return; }
      if (step === 'pour') {
        if (mix.col.level >= MAX - 0.002) return;
        let i = -1;
        if (kb) { i = kbI % bottles.length; kbI++; } else { const o = pick(p, bottles.map((b) => b.proxy)); if (o) i = o.userData.i; }
        if (i < 0) return;
        if (active !== i) { active = i; shotLeft = 0.05; clink(rand(1800, 2300), 0.04); }
        holding = true; H.hide();
      } else if (step === 'shake' && T.state === 'on') {
        SH.dragging = true; SH.x0 = p.x; SH.base = SH.xT; SH.w = p.w; H.hide();
        if (kb) { SH.kbS = -SH.kbS; SH.xT = SH.kbS * 0.6; }
      } else if (step === 'serve' && C.x < 0.3 + (L.coupeX) && !SV.done) {
        SV.hold = true; H.hide();
      } else if (step === 'garnish') {
        if (kb) { const G = GARN.find((x) => x.state === 'shelf' && x.h < 0.05); if (G) launchGarnish(G); return; }
        if (gCount >= MAXG) return;
        const o = pick(p, GARN.map((G) => G.proxy));
        if (o) { const G = GARN[o.userData.gi]; if (G.state !== 'shelf') return; G.state = 'drag'; drag = { G, x0: p.x, y0: p.y, t0: p.t, moved: false }; dragTo(p, G); H.hide(); clink(rand(1900, 2300), 0.03); }
      }
    },
    move(p, isDown) {
      if (isDown && drag) { if (Math.hypot(p.x - drag.x0, p.y - drag.y0) > 9) drag.moved = true; dragTo(p, drag.G); drag.over = drag.moved && overGlass(p); return; }
      if (!isDown || step !== 'shake' || !SH.dragging) return;
      const span = L.wide ? 2.6 : 1.6;
      SH.xT = clamp(SH.base + ((p.x - SH.x0) / p.w) * span * 1.6, -span / 2, span / 2);
    },
    up(p) {
      if (drag) {
        const { G, moved, t0 } = drag; drag = null;
        // a tap, or a drop over the glass, puts it on; anywhere else it goes back to its place
        if ((!moved && p.t - t0 < 500) || overGlass(p)) launchGarnish(G); else { G.state = 'shelf'; whoosh(); }
      }
      holding = false; SH.dragging = false; SV.hold = false; if (step === 'shake') SH.xT = 0; },
  });

  const reset = () => {
    E.hide(); root.classList.remove('dk-done'); go('pour'); setStep(0); hideChip(); form.classList.add('off'); input.value = ''; meter.classList.remove('on');
    mix.reset(); coupe.reset(); pours.length = 0; shaken = false; grad = null; art = null; coupe.U.uUseArt.value = 0; active = -1; holding = false; shotLeft = 0; fullT = 0; gCount = 0;
    Object.assign(SH, { x: 0, xT: 0, v: 0, lastSign: 0, shakes: 0, dragging: false });
    Object.assign(T, { y: 5, vy: 0, state: 'off', t: 0 }); tin.visible = false;
    Object.assign(SV, { k: 0, hold: false, L0: 0, moved: 0, done: false });
    Object.assign(C, { x: 6, sq: 0, sqV: 0, hop: 0, hopV: 0, spin: 0 }); coupeRig.visible = false; coupeRig.rotation.y = 0; coaster.scale.setScalar(0.001);
    GARN.forEach((G) => { world.attach(G.obj); G.state = 'shelf'; G.fade = 1; G.obj.visible = false; G.sh.visible = false; G.h = 1.4; G.vh = 0; G.out = 0; G.lift = 0; });
    drag = null; hot = 0;
    mixRig.rotation.set(0, 0, 0);
    endK = 0; doneFired = false;
    setHint('pour');
  };

  // scratch
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), mixTop = new THREE.Vector3(), lipW = new THREE.Vector3(), camT = new THREE.Vector3();
  const camDir = new THREE.Vector3(0, 0.3, 0.95).normalize();
  let camEl = 0.3;
  const qTmp = new THREE.Quaternion(), eTmp = new THREE.Euler();

  const L_ = loop((dt) => {
    t += dt; stepT += dt;
    spMat.uniforms.uT.value = t;

    // ---- bottles stand on the bar, flanking the shaker; after pouring they slide off to the sides
    const bOut = damp(bottles[0].out ?? 0, step === 'pour' ? 0 : 1, 2.6, dt); bottles[0].out = bOut;
    bottles.forEach((b, i) => {
      if (i !== active) b.k = damp(b.k, 0, 6, dt);
      const [bx, bz] = L.BH[i], hx = bx + Math.sign(bx) * ss(0, 1, bOut) * 4.5, hy = 0, hz = bz;
      const e = ss(0, 1, b.k), sc = lerp(L.sc, L.wide ? 0.85 : 0.7, e), a = 2.2 * ss(0.15, 0.9, b.k);
      // pour pose: spout over the glass, body up and to the right
      mix.g.getWorldPosition(mixTop); world.worldToLocal(mixTop);
      const sx = mixTop.x + 0.14, sy = 1.55 + 0.42, sz = 0.05;
      const px = sx + Math.sin(2.2) * b.tipY * sc, py = sy - Math.cos(2.2) * b.tipY * sc;
      b.g.position.set(lerp(hx, px, e), lerp(hy, py, e) + Math.sin(Math.PI * e) * 0.5, lerp(hz, sz, e) + Math.sin(Math.PI * e) * 0.3);
      b.g.rotation.set(0, 0, a); b.g.scale.setScalar(sc);
      b.g.visible = bOut < 0.98;
      b.sh.position.set(hx, 0.004, hz); b.sh.scale.set(b.rMax * 2.7 * L.sc, b.rMax * 2.7 * L.sc, 1);
      b.sh.material.opacity = b.sh.userData.op * (1 - ss(0, 0.35, b.k)); b.sh.visible = b.g.visible;
      b.proxy.position.set(hx, 0.75 * L.sc, hz); b.proxy.scale.set(L.wide ? 0.75 : 0.42, 1.7 * L.sc, 0.6);
    });

    // ---- pour
    stream.visible = false;
    if (step === 'pour') {
      const full = mix.col.level >= MAX - 0.002;
      if (active >= 0) {
        const b = bottles[active];
        if ((holding || shotLeft > 0) && !full) {
          b.k = damp(b.k, 1, 6, dt);
          if (b.k > 0.9) {
            const d = Math.min(0.2 * dt, MAX - mix.col.level);
            addLiquid(mix.col, b.A3, d, 0.35);
            if (b.fizz) mix.col.fizz = clamp(mix.col.fizz + d * 3);
            shotLeft = Math.max(0, shotLeft - d);
            const last = pours[pours.length - 1];
            if (last && last.i === active) last.amt += d; else pours.push({ i: active, hex: b.hex, amt: d });
            // stream from the spout to the surface
            b.g.updateWorldMatrix(true, false);
            v1.set(0, b.tipY, 0); b.g.localToWorld(v1); world.worldToLocal(v1);
            const sy = mix.U.uP.value.y;
            stream.visible = true; stream.position.copy(v1);
            stream.scale.set(0.028 + Math.sin(t * 40) * 0.004, Math.max(0.05, v1.y - sy), 0.028);
            stream.material.color.set(b.hex);
            b.glugT -= dt; if (b.glugT <= 0) { b.glugT = rand(0.08, 0.14); glug(mix.col.level); if (b.fizz && Math.random() < 0.5) fizzS(); }
            if (Math.random() < dt * 30) emit(1, v2.set(v1.x, sy, v1.z), tc.set(b.hex), { spread: 0.05, up: 0.7, size: 0.04 });
            mix.kick(rand(-0.15, 0.15) * wob, rand(-0.1, 0.1) * wob);
          }
        } else { b.k = damp(b.k, 0, 6, dt); if (b.k < 0.05) active = -1; }
      }
      if (mix.col.level >= 0.25) { if (chip.classList.contains('off') && !full && stepT > 0) { showChip('shakeBtn', toShake); showChip2('skipBtn', pourAsIs); } }
      if (full) { fullT += dt; if (fullT > 0.05 && fullT - dt <= 0.05) { setHint('full'); showChip('shakeBtn', toShake); showChip2('skipBtn', pourAsIs); } }
    }

    // ---- shake
    if (T.state === 'drop') {
      T.vy -= dt * 26; T.y += T.vy * dt;
      if (T.y <= TIN_Y) { T.y = TIN_Y; T.state = 'on'; clunk(); mix.kick(0, -0.4); setHint('shake'); meter.classList.add('on'); }
    } else if (T.state === 'pop') {
      T.vy -= dt * 14; T.y += T.vy * dt; T.t += dt; tin.rotation.z += dt * 3;
      if (T.t > 1.2) { T.state = 'off'; tin.visible = false; }
    }
    tin.position.y = T.y;
    if (step === 'shake') {
      const prev = SH.x;
      SH.x = damp(SH.x, SH.xT, 16, dt);
      const v = (SH.x - prev) / Math.max(dt, 1e-3);
      const sgn = Math.sign(v);
      if (sgn && SH.lastSign && sgn !== SH.lastSign && Math.abs(SH.v) > 1.4 && T.state === 'on') {
        const hit = clamp(Math.abs(SH.v) / 4, 0.4, 1);
        SH.shakes += hit; toGradient(mix.col, grad, 0.2 + 0.12 * hit); diffuse(mix.col, 0.9, 4); rattle(hit); mix.kick(-SH.v * 0.25 * wob);
        if (mix.col.fizz > 0) mix.col.fizz = clamp(mix.col.fizz + 0.08);
        if (SH.shakes >= SHAKES) {
          T.state = 'pop'; T.vy = 6; T.t = 0; pop(); SH.xT = 0; SH.dragging = false;
          v1.set(0, 1.8, 0); mixRig.localToWorld(v1); world.worldToLocal(v1);
          emit(16, v1, (c) => c.copy(mix.U.uTop.value), { spread: 0.2, up: 1.3, size: 0.05 });
          H.hide(); later(toServe, 700);
        }
      }
      if (sgn) SH.lastSign = sgn;
      SH.v = v;
      meter.firstChild.style.width = `${clamp(SH.shakes / SHAKES) * 100}%`;
    } else SH.x = damp(SH.x, 0, 8, dt);

    // ---- mixing rig placement
    const station = step === 'serve' ? L.mixX : (step === 'garnish' || step === 'name' || step === 'done') ? -7 : 0;
    SV.x = damp(SV.x, station, step === 'serve' ? 3 : 2.2, dt);
    let lipY = null;
    if (step === 'serve') {
      SV.k = damp(SV.k, SV.hold && !SV.done ? 1 : 0, 4.5, dt);
      const e = ss(0, 1, SV.k);
      const tilt = lerp(1.05, 1.95, clamp(1 - mix.col.level / SV.L0)) * ss(0.1, 0.9, SV.k);
      // put the lip just over the far rim of the coupe
      const lx = C.x - 0.3, ly = 1.67 + 0.36;
      const c = Math.cos(tilt), s = Math.sin(tilt);
      const rx = LIP.x * c + LIP.y * s, ry = -LIP.x * s + LIP.y * c;
      mixRig.position.set(lerp(SV.x, lx - rx, e), lerp(0, ly - ry, e) + Math.sin(Math.PI * e) * 0.2, lerp(0, 0.1, e));
      mixRig.rotation.z = -tilt;
      lipW.copy(LIP); mix.g.localToWorld(lipW);
      if (SV.k > 0.86 && mix.col.level > 0.002) {
        lipY = lipW.y + 0.01;
        const d = Math.min(mix.col.level, 0.34 * dt);
        const ti = Math.max(0, Math.ceil(mix.col.level * N) - 1);
        const a3 = [mix.col.A[ti * 3], mix.col.A[ti * 3 + 1], mix.col.A[ti * 3 + 2]];
        mix.col.level -= d; SV.moved += d;
        const target = Math.min(0.93, 0.93 * Math.cbrt(SV.moved / 0.9));
        addLiquid(coupe.col, a3, target - coupe.col.level, 0.25);
        coupe.col.fizz = mix.col.fizz;
        // stream
        v1.copy(lipW); world.worldToLocal(v1);
        const sy = coupe.U.uP.value.y - world.position.y;
        stream.visible = true; stream.position.copy(v1); stream.position.x += 0.02;
        stream.scale.set(0.04 + Math.sin(t * 35) * 0.006, Math.max(0.05, v1.y - sy), 0.04);
        stream.material.color.copy(mix.U.uTop.value);
        SV.glugT -= dt; if (SV.glugT <= 0) { SV.glugT = rand(0.07, 0.12); glug(coupe.col.level * 0.8 + 0.2); }
        if (Math.random() < dt * 25) emit(1, v2.set(v1.x + 0.02, sy, v1.z), (cc) => cc.copy(mix.U.uTop.value), { spread: 0.05, up: 0.6, size: 0.04 });
        coupe.kick(rand(-0.12, 0.12) * wob, rand(-0.1, 0.1) * wob);
        if (mix.col.level <= 0.002) { mix.col.level = 0; SV.done = true; SV.hold = false; H.hide(); later(toGarnish, 700); }
      }
    } else {
      SV.k = damp(SV.k, 0, 5, dt);
      mixRig.position.set(SV.x + SH.x, (step === 'shake' && T.state === 'on' ? Math.abs(Math.sin(SH.x * 2)) * 0.08 : 0), 0);
      mixRig.rotation.z = step === 'shake' ? clamp(-SH.v * 0.035, -0.35, 0.35) * wob : damp(mixRig.rotation.z, 0, 6, dt);
    }
    mixRig.visible = SV.x > -6.5;
    mixShadow.position.set(mixRig.position.x, 0.004, mixRig.position.z); mixShadow.visible = mixRig.visible;
    mixShadow.material.opacity = mixShadow.userData.op * (1 - ss(0, 0.6, mixRig.position.y));

    // ---- coupe
    const cx = step === 'serve' ? L.coupeX : 0;
    if (coupeRig.visible) C.x = damp(C.x, cx, 3.2, dt);
    C.sqV += (-C.sq * 240 - C.sqV * 12) * dt; C.sq += C.sqV * dt;
    C.hopV -= dt * 16; C.hop = Math.max(0, C.hop + C.hopV * dt * 0.15); if (C.hop === 0 && C.hopV < 0) C.hopV = 0;
    if (step === 'name' && !reduced) C.spin += dt * 0.5;
    coupeRig.position.set(C.x, 0, step === 'serve' ? 0.15 : 0.1);
    coupeRig.rotation.y = step === 'name' ? Math.sin(C.spin) * 0.45 : damp(coupeRig.rotation.y, step === 'done' ? Math.sin(t * 0.6) * 0.15 * wob : 0, 3, dt);
    const csq = C.sq * wob;
    coupe.g.scale.set(1 - csq * 0.3, 1 + csq, 1 - csq * 0.3); coupe.g.position.y = C.hop;
    coaster.scale.setScalar(damp(coaster.scale.x, step === 'done' ? 1 : 0.001, 6, dt)); coaster.visible = coaster.scale.x > 0.01;
    flash.material.opacity = damp(flash.material.opacity, 0, 2.6, dt); flash.scale.setScalar(damp(flash.scale.x, 2.0, 3, dt));

    // ---- garnish
    hot = damp(hot, drag?.over ? 1 : 0, 10, dt);
    rimMat.emissiveIntensity = 0.15 + hot * 1.4;
    const gOn = step === 'garnish' || step === 'name' || step === 'done', gOut = step === 'garnish' ? 0 : 1;
    GARN.forEach((G, i) => {
      if (G.state === 'shelf' || G.state === 'drag') {
        const s = L.gsc * G.ds, live = gOn && (step !== 'garnish' || stepT > G.delay);
        // drop onto the bar with a small bounce
        if (live && G.state === 'shelf' && (G.h > 0 || G.vh !== 0)) {
          G.vh -= 24 * dt; G.h += G.vh * dt;
          if (G.h <= 0) { G.h = 0; if (G.vh < -1.5 && !reduced) { G.vh = -G.vh * 0.3; if (stepT < 2) clink(rand(2600, 3400), 0.018); } else G.vh = 0; }
          if (reduced) { G.h = 0; G.vh = 0; }
        }
        G.lift = damp(G.lift, G.state === 'drag' ? 1 : 0, 12, dt);
        G.out = damp(G.out, gOut, 4, dt);
        homeOf(G, v1); v1.y += G.h;
        if (G.state === 'drag') v1.copy(G.drag);
        if (G.state === 'drag' || G.lift > 0.01) G.pos.lerp(v1, 1 - Math.exp(-16 * dt)); else G.pos.copy(v1);
        G.obj.position.copy(G.pos);
        G.obj.quaternion.copy(G.qRest);
        if (G.lift > 0.01) { eTmp.set(0, 0, Math.sin(t * 5 + i) * 0.06 * G.lift * wob); qTmp.setFromEuler(eTmp); G.obj.quaternion.premultiply(qTmp); }
        const k = 1 - ss(0, 1, G.out);
        G.obj.scale.setScalar(Math.max(0.001, s * (1 + 0.1 * G.lift) * k));
        G.obj.visible = live && k > 0.02;
        // shadow under the footprint, softer and fainter as it lifts
        const hgt = Math.max(0, G.pos.y - G.off.y * s);
        G.sh.position.set(G.pos.x - G.off.x * s, 0.004, G.pos.z - G.off.z * s);
        G.sh.scale.set(G.sh.userData.w * s * (1 + hgt * 0.8), G.sh.userData.d * s * (1 + hgt * 0.8), 1);
        G.sh.material.opacity = G.sh.userData.op * (1 - ss(0, 1.1, hgt)) * k;
        G.sh.visible = G.obj.visible;
        homeOf(G, v2); G.proxy.position.set(v2.x - G.off.x * s, 0.28 * s, v2.z - G.off.z * s); G.proxy.scale.setScalar(L.cell);
      } else {
        G.sh.visible = false;
      }
      if (G.state === 'fly') {
        G.t += dt; const e = ss(0, 1, G.t / 0.6);
        G.obj.position.lerpVectors(G.from, G.to, e); G.obj.position.y += Math.sin(Math.PI * e) * 0.9;
        G.obj.quaternion.slerpQuaternions(G.q0, G.q1, e); G.obj.scale.setScalar(lerp(G.s0, G.s1, e));
        if (G.t >= 0.6) landGarnish(G);
      } else if (G.state === 'pour') { // glitter jar sprinkles, then goes
        G.t += dt;
        G.obj.rotation.z = 2.3 + Math.sin(G.t * 30) * 0.15 * wob;
        if (G.t < 0.9 && Math.random() < dt * 60) { G.obj.getWorldPosition(v1); world.worldToLocal(v1); v1.x -= 0.1; emit(2, v1, (c) => c.setHSL(Math.random(), 0.9, 0.7), { spread: 0.05, up: -0.2, size: 0.035, tw: 1 }); }
        coupe.col.glit = clamp(G.t / 0.9);
        if (G.t > 0.9) { G.fade = damp(G.fade, 0, 8, dt); G.obj.scale.setScalar(Math.max(0.001, G.fade)); if (G.fade < 0.02) { G.obj.visible = false; G.state = 'used'; } }
      } else if (G.state === 'on' && G.surf) {
        G.obj.position.y = coupe.surfLocal() + G.surf;
      }
    });

    // ---- particles
    for (let i = 0; i < NPS; i++) {
      if (sLife[i] >= 1) continue;
      sLife[i] = Math.min(1, sLife[i] + dt * (sTw[i] ? 1.1 : 2.2));
      sVel[i].y -= dt * (sTw[i] ? 2.5 : 9);
      sPos[i * 3] += sVel[i].x * dt * 0.4; sPos[i * 3 + 1] += sVel[i].y * dt * 0.5; sPos[i * 3 + 2] += sVel[i].z * dt * 0.4;
    }
    sGeo.attributes.position.needsUpdate = true; sGeo.attributes.life.needsUpdate = true; sGeo.attributes.color.needsUpdate = true;
    sGeo.attributes.size.needsUpdate = true; sGeo.attributes.tw.needsUpdate = true;

    // ---- camera
    endK = damp(endK, step === 'done' ? 1 : 0, 2.4, dt);
    const zoom = { pour: 1, shake: 0.92, serve: 0.95, garnish: L.wide ? 1.04 : 1, name: L.wide ? 0.8 : 0.62, done: L.wide ? 1.25 : 0.72 }[step] ?? 1;
    const ty = { pour: L.ty, shake: L.ty - 0.1, serve: L.ty - 0.05, garnish: L.wide ? 0.55 : 0.4, name: 1.05, done: L.wide ? 0.4 : 0.5 }[step] ?? L.ty;
    // garnish: look down on the bar so the line-up reads, and centre between the glass and the toppings
    const el = step === 'garnish' ? (L.wide ? 0.5 : 0.62) : 0.3, tz = step === 'garnish' ? (L.wide ? 0.75 : 1.55) : 0;
    camEl = damp(camEl, el, 2.4, dt); camDir.set(0, camEl, 0.95).normalize();
    const dz = damp(camera.userData.z ?? L.dist, L.dist * zoom, 2.4, dt); camera.userData.z = dz;
    camT.y = damp(camT.y || L.ty, ty, 2.4, dt); camT.z = damp(camT.z, tz, 2.4, dt);
    camera.position.copy(camDir).multiplyScalar(dz).add(camT);
    camera.lookAt(camT);
    BG.update(dt);
    // looking down at the line-up, the drink's mirror image would sit among the toppings: let the stone go satin
    const RU = BAR.top.material.uniforms.uRefl; RU.value = damp(RU.value, step === 'garnish' ? 0.18 : 1, 2.4, dt);

    // ---- vessels last (they read their world pose)
    mix.update(dt, t, lipY, wob);
    coupe.update(dt, t, null, wob);
    S.render();
  });

  const L0 = L_;
  // lab/test handle: where things are on screen (fractions of the box)
  root.__dk = {
    get step() { return step; }, mix, coupe,
    at(kind, i) { const o = kind === 'b' ? bottles[i].proxy : GARN[i].proxy; const v = o.getWorldPosition(new THREE.Vector3()).project(camera); return [(v.x + 1) / 2, (1 - v.y) / 2]; },
    input, form, chip,
  };
  setHint('pour'); bindCopy(root);
  mix.update(0.016, 0); coupe.update(0.016, 0);
  S.render();
  return {
    start() { L0.start(); },
    stop() { L0.stop(); holding = false; SV.hold = false; SH.dragging = false; },
    destroy() { L0.stop(); A.stopAll(); timers.forEach(clearTimeout); unbind(); mix.dispose(); coupe.dispose(); BAR.dispose(); S.dispose(); disposeBlob(); },
  };
}
