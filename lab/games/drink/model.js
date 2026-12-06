// The drink itself: the coupe (glass + rim), its liquid (shader, bubbles, glitter) and the Christmas toppings.
// Shared by the game (game.js) and everything that shows the drink afterwards (the pass, the wall, stills),
// so the drink people see later is the one they made.
//
//   captureModel({ vessel, pours, shaken, garnish, vTop })  -> compact JSON (payload.model), ~0.5-1.5 KB
//   buildDrinkModel(model)                                -> THREE.Group, the coupe at game scale (base at y=0, ~1.67 tall)
//     userData: { dispose(), tick(t, dt), poke(strength), prepare(renderer) }
//     prepare(renderer): gives the glass, rim and toppings the game's own bar reflections (call before compiling);
//     done lazily on first render otherwise.
//
// model (v1): { v: 1, lv, vt, top, sh, pours: [[hex, amt]...], fz, gl, g: [{ id, p:[x,y,z], q:[x,y,z,w], s }] }
//   lv   fill level of the coupe (0..1 of the inside height)          vt  top of the poster projection (0..1)
//   top  meniscus colour (the column's top cell, sRGB hex)            sh  shaken: 1 gradient, 0 poster pattern
//   pours  the pours, exact amounts: the liquid picture is rebuilt from them (art.js is deterministic per pours)
//   fz   fizz (bubbles)   gl  glitter (the glitter jar)
//   g    toppings on the glass: id + final local transform relative to the coupe
import { THREE, clamp, lerp, rand, chrome } from '../_kit/kit.js';
import { makeArt } from './art.js';
import { barEnvMap } from './set.js';

export const N = 64;          // cells per liquid column
export const toSB = (v) => 255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

// ---------- liquid: a lathe of the vessel's inside, cut by a world-space surface plane.
// Back faces seen through the cut read as the surface, so it works tilted too.
// uWS: world size of one vessel unit (1 in the game; the pass/wall scale the drink down), keeps meniscus, glitter
// grain and bubble size proportional to the glass.
const LIQ_VS = `varying vec3 vW; varying vec3 vN; varying float vY; varying float vX;
void main(){ vY=position.y; vX=position.x; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
const LIQ_FS = `uniform sampler2D uCol, uArt; uniform float uY0, uH, uGlit, uT, uUseArt, uRimR, uVTop, uWS; uniform vec3 uP, uN, uTop;
varying vec3 vW; varying vec3 vN; varying float vY; varying float vX;
float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
void main(){
  float s = dot(vW - uP, uN) / uWS;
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
  if (uGlit > 0.) { float g = h3(floor(vW * 70. / uWS) + floor(uT * 7.)); col += step(1. - .012 * uGlit, g) * uGlit * vec3(1.8, 1.5, 2.); }
  float lum = dot(col, vec3(.2126, .7152, .0722));
  col = max(mix(vec3(lum), col, uUseArt > .5 ? 1.08 : 1.4), 0.);   // keep it loud
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`;
const BUB_VS = `attribute float kind; attribute float seed; uniform float uPx, uWS; varying float vK; varying float vS; varying vec3 vW;
void main(){ vK=kind; vS=seed; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vec4 mv=viewMatrix*w; gl_Position=projectionMatrix*mv;
  gl_PointSize = (kind > 1.5 ? 0. : (kind > .5 ? .05 : .035 + seed * .03)) * uWS * uPx / (-mv.z); }`;
const BUB_FS = `uniform vec3 uP, uN; uniform float uT, uWS; varying float vK; varying float vS; varying vec3 vW;
void main(){
  if (vK > 1.5 || dot(vW - uP, uN) > -.01 * uWS) discard;
  float d = length(gl_PointCoord - .5); if (d > .5) discard;
  if (vK < .5) { float a = smoothstep(.5, .38, d) * (.3 + .7 * smoothstep(.2, .42, d)); gl_FragColor = vec4(vec3(1.), a * .8); }
  else { float tw = .5 + .5 * sin(uT * 18. + vS * 60.); vec3 c = .6 + .4 * cos(6.2831 * (vS + vec3(0., .33, .67))); gl_FragColor = vec4(c * (1. + tw * 2.), smoothstep(.5, .1, d)); }
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- the coupe, and the glass/rim materials both vessels use
export const COUPE = {
  outer: [[0, 0], [0.42, 0], [0.43, 0.015], [0.4, 0.035], [0.06, 0.06], [0.035, 0.2], [0.035, 0.84], [0.07, 0.92], [0.8, 1.67]],
  inner: [[0, 0.95], [0.03, 0.95], [0.765, 1.655]], rimR: 0.8, rimY: 1.67,
};
export const glassMaterial = () => new THREE.MeshPhysicalMaterial({ color: '#eef4ff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.13, clearcoat: 1, clearcoatRoughness: 0.02,
  envMapIntensity: 2.2, iridescence: 0.5, iridescenceIOR: 1.4, iridescenceThicknessRange: [200, 600], depthWrite: false, side: THREE.DoubleSide });
export const rimMaterial = () => new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0.6, roughness: 0.08, clearcoat: 1, envMapIntensity: 2.4, emissive: '#ffffff', emissiveIntensity: 0.15 });

export function makeVessel({ outer, inner, rimR, rimY, glassMat, rimMat, segs = 56, NB = 60 }) {
  const g = new THREE.Group();
  const y0 = inner[0][1], H = inner[inner.length - 1][1];
  const col = { A: new Float32Array(N * 3), level: 0, fizz: 0, glit: 0 };
  const data = new Uint8Array(N * 4).fill(255);
  const tex = new THREE.DataTexture(data, 1, N); tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const U = { uCol: { value: tex }, uY0: { value: y0 }, uH: { value: H }, uP: { value: new THREE.Vector3(0, -99, 0) }, uN: { value: new THREE.Vector3(0, 1, 0) },
    uTop: { value: new THREE.Color() }, uGlit: { value: 0 }, uT: { value: 0 }, uArt: { value: tex }, uUseArt: { value: 0 }, uRimR: { value: rimR }, uVTop: { value: H }, uWS: { value: 1 } };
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
  const BU = { uP: U.uP, uN: U.uN, uT: U.uT, uPx: { value: 800 }, uWS: U.uWS };
  const bub = new THREE.Points(bGeo, new THREE.ShaderMaterial({ uniforms: BU, vertexShader: BUB_VS, fragmentShader: BUB_FS, transparent: true, depthWrite: false }));
  bub.frustumCulled = false; bub.renderOrder = 2; g.add(bub);

  const rAt = (y) => { for (let i = 1; i < inner.length; i++) { const [r1, y1] = inner[i], [r0, yy0] = inner[i - 1]; if (y <= y1 || i === inner.length - 1) return lerp(r0, r1, clamp((y - yy0) / Math.max(1e-4, y1 - yy0))); } return 0; };
  const sl = { x: 0, z: 0, vx: 0, vz: 0 }, prevP = new THREE.Vector3(), prevV = new THREE.Vector3(), wp = new THREE.Vector3(), vel = new THREE.Vector3();
  let first = true;
  const V = {
    g, col, U, BU, liq, glass, rim, bub, y0, H, rimR, rimY, rAt, sl,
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
export function canvasTex(draw, w = 256, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function buildCane(keep) {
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
export function buildBauble() {
  // a chrome bauble on a gold thread; hooks over the rim
  const g = new THREE.Group();
  const gold = new THREE.MeshPhysicalMaterial({ color: '#e9c27a', metalness: 1, roughness: 0.25, envMapIntensity: 1.6 });
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.2, 5), gold); thread.position.set(0.04, -0.1, 0); g.add(thread);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 6, 16, Math.PI), gold); hook.position.set(0.01, 0, 0); g.add(hook);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.15, 40, 28), new THREE.MeshPhysicalMaterial({ color: '#d8102a', metalness: 0.55, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.35, iridescenceIOR: 1.5, envMapIntensity: 1.8, emissive: '#4a0008', emissiveIntensity: 0.4 })); ball.position.set(0.04, -0.37, 0); g.add(ball);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.042, 0.05, 20), chrome('#ffd9a0', { iridescence: 0.2 })); cap.position.set(0.04, -0.215, 0); g.add(cap);
  return g;
}
export function buildOrange(keep) {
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
export function buildRosemary() {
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
export function buildStar() {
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
export function buildJar(glassMat, capMat) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 24), glassMat); body.renderOrder = 3; g.add(body);
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.15, 24), chrome('#ffffff', { roughness: 0.35, iridescence: 1, envMapIntensity: 2 })); fill.position.y = -0.02; g.add(fill);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.06, 24), capMat); cap.position.y = 0.12; g.add(cap);
  return g;
}
// toppings that stay on the glass (the glitter jar pours and goes: it lives on as `gl`)
const TOPPINGS = { star: () => buildStar(), bauble: () => buildBauble(), orange: (keep) => buildOrange(keep), candycane: (keep) => buildCane(keep), rosemary: () => buildRosemary() };

// ---------- capture (game, at serve time)
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const hex2 = (v) => Math.round(v).toString(16).padStart(2, '0');
// garnish: [{ id, state, obj, to, q1, s1, surf, jar }] (the game's toppings that left the bar)
export function captureModel({ vessel, pours, shaken, garnish = [], vTop }) {
  const col = vessel.col, top = Math.max(0, Math.ceil(col.level * N) - 1);
  let gl = col.glit;
  const g = [];
  for (const G of garnish) {
    if (G.jar) { gl = 1; continue; }
    if (!TOPPINGS[G.id]) continue;
    const flying = G.state === 'fly';   // still on its way: where it lands
    const p = (flying ? G.to : G.obj.position).toArray(), q = (flying ? G.q1 : G.obj.quaternion).toArray(), s = flying ? G.s1 : G.obj.scale.x;
    if (G.surf) p[1] = vessel.surfLocal() + G.surf;   // floats on the surface
    g.push({ id: G.id, p: p.map(r4), q: q.map(r4), s: r4(s) });
  }
  return {
    v: 1, lv: r4(col.level), vt: r4(clamp(((vTop ?? vessel.surfLocal()) - vessel.y0) / (vessel.H - vessel.y0))),
    top: '#' + [0, 1, 2].map((k) => hex2(toSB(Math.exp(-col.A[top * 3 + k])))).join(''),
    sh: shaken ? 1 : 0, pours: pours.map((p) => [p.hex, p.amt]),
    fz: r4(col.fizz), gl: r4(gl), g: g.slice(0, 2),
  };
}

// ---------- rebuild (pass, wall, stills)
const isHex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
export const isDrinkModel = (m) => !!m && typeof m === 'object' && m.v === 1 && Array.isArray(m.pours);

// the liquid picture: same pours -> same picture; a few recent ones kept (the pass and the wall rebuild on toggles)
const artCache = new Map();
function artFor(pours, shaken) {
  const key = (shaken ? 's' : 'l') + JSON.stringify(pours);
  let a = artCache.get(key);
  if (!a) { a = makeArt(pours.map(([hex, amt]) => ({ hex, amt })), shaken); artCache.set(key, a); if (artCache.size > 4) artCache.delete(artCache.keys().next().value); }
  return a;
}
// the game's bar reflections, one per renderer
const envs = new WeakMap();
const envFor = (renderer) => { let rt = envs.get(renderer); if (!rt) { rt = barEnvMap(renderer); envs.set(renderer, rt); } return rt.texture; };

export function buildDrinkModel(model) {
  const own = new Set(), keep = (x) => { own.add(x); return x; };
  const glassMat = glassMaterial(), rimMat = rimMaterial();
  const V = makeVessel({ ...COUPE, glassMat, rimMat });
  const root = new THREE.Group(); root.name = 'drink:model'; root.add(V.g);
  // liquid
  const pours = (Array.isArray(model.pours) ? model.pours : []).slice(0, 64).filter((p) => Array.isArray(p) && isHex(p[0]) && num(p[1]) > 0).map(([h, a]) => [h.toLowerCase(), num(a)]);
  const shaken = !!model.sh;
  const art = artFor(pours, shaken);
  const artTex = keep(new THREE.CanvasTexture(art.canvas)); artTex.colorSpace = THREE.SRGBColorSpace;
  const lv = clamp(num(model.lv, 0.9)), vt = clamp(num(model.vt, lv)) || lv;
  V.col.level = lv; V.col.fizz = clamp(num(model.fz)); V.col.glit = clamp(num(model.gl));
  const tc = new THREE.Color(isHex(model.top) ? model.top : (pours[pours.length - 1]?.[0] || '#c8ff3d'));   // linear
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) V.col.A[i * 3 + k] = -Math.log(Math.max(0.03, [tc.r, tc.g, tc.b][k]));
  V.U.uArt.value = artTex; V.U.uUseArt.value = 1; V.U.uVTop.value = V.y0 + vt * (V.H - V.y0);
  // toppings, where they sat on the glass
  const seen = new Set();
  for (const G of (Array.isArray(model.g) ? model.g : []).slice(0, 2)) {
    const make = G && TOPPINGS[G.id]; if (!make || seen.has(G.id)) continue; seen.add(G.id);
    const o = make(keep), p = Array.isArray(G.p) ? G.p : [], q = Array.isArray(G.q) ? G.q : [];
    o.position.set(num(p[0]), num(p[1], V.rimY), num(p[2]));
    o.quaternion.set(num(q[0]), num(q[1]), num(q[2]), num(q[3], 1)).normalize();
    o.scale.setScalar(clamp(num(G.s, 1), 0.2, 4));
    V.g.add(o);
  }
  // bubble size in px needs the target's height and the camera's fov (set per draw, no allocation)
  const px = new THREE.Vector2();
  V.bub.onBeforeRender = (renderer, scene, camera) => {
    const rt = renderer.getRenderTarget(), h = rt ? rt.height : renderer.getDrawingBufferSize(px).y;
    V.BU.uPx.value = camera.isPerspectiveCamera ? (h * 0.5 * camera.zoom) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) : h;
  };
  // reflections: the game's bar env on the glass, rim and toppings
  let prepared = false;
  const prepare = (renderer) => {
    if (prepared || !renderer) return; prepared = true;
    const env = envFor(renderer);
    root.traverse((o) => { if (!o.material) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.isMeshStandardMaterial) { m.envMap = env; m.needsUpdate = true; } }); });
  };
  V.glass.onBeforeRender = (renderer) => { if (!prepared) prepare(renderer); };
  const e = V.g.matrixWorld.elements;
  const tick = (t = 0, dt = 1 / 60) => {
    V.g.updateWorldMatrix(true, false);
    const ws = Math.hypot(e[4], e[5], e[6]) || 1;     // world size of one coupe unit
    V.U.uWS.value = ws;
    V.update(Math.min(dt, 0.1), t, null, Math.min(4, 1 / ws));   // slosh in glass units, like in the game
  };
  tick(0, 1 / 60);
  root.userData = {
    kind: 'drink', model: true, tick, prepare,
    poke(p = 1) { V.kick((Math.random() - 0.5) * 0.9 * p, (Math.random() - 0.5) * 0.5 * p); },   // a tap sloshes it
    dispose() {
      V.bub.onBeforeRender = V.glass.onBeforeRender = () => {};
      const mats = new Set(), geos = new Set();
      root.traverse((o) => { if (o.geometry) geos.add(o.geometry); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m)); });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => { for (const k of ['map', 'emissiveMap']) if (m[k] && m[k].isTexture && m[k] !== artTex) own.add(m[k]); m.dispose(); });
      own.forEach((x) => x.dispose?.());
      V.dispose();
    },
  };
  return root;
}
