// Result charms: meshes that hang off the glass pass, in CSS px (origin = viewport bottom-left, y up, z toward camera).
// bg.js maps that space onto a fixed (non-parallax) camera and draws it ABOVE the pass.
//   drink     martini glass at the pass's lower-right corner. Liquid in the drink's colours (gradient if shaken, bands if
//             layered). The name is printed on a paper flag on a cocktail stick. Rocks on a spring, the flag flutters.
//   dumplings chrome xiaolongbao in metallic coatings. Fall in, bounce, settle in a pile at the pass's foot. Squishable.
//   karaoke   thermal receipt printed out of a slit in the pass. Verlet strip: dangles, flutters, swings when the pass moves.
// Common API: { group, layout(P, H), tick(dt, t, ptr), hit(x, y) -> score|0, poke(x, y), kick(p), rest(), arrive(), dispose() }
// P is the pass rect in viewport px {x, y, w, h}; all sizes scale with k = P.w / 300.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { copy } from './copy.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const R = (a, b) => a + Math.random() * (b - a);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V2 = (x, y) => new THREE.Vector2(x, y);
const canvasTex = (w, h, draw, srgb = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};
// damped spring, substepped (stable for stiff jelly)
class Spring {
  constructor(k, c, x = 0) { this.k = k; this.c = c; this.x = x; this.v = 0; this.to = x; }
  step(dt) { const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n; for (let i = 0; i < n; i++) { this.v += (-this.k * (this.x - this.to) - this.c * this.v) * h; this.x += this.v * h; } return this.x; }
  snap(x = this.to) { this.x = x; this.v = 0; }
}
const chrome = (col = '#ffffff', o = {}) => new THREE.MeshPhysicalMaterial({ color: col, metalness: 1, roughness: .1, iridescence: .6, iridescenceIOR: 1.6, iridescenceThicknessRange: [180, 700], clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.6, ...o });

// ===================================================================== shared resources (lazy, module-level)
const shared = {};
const once = (k, f) => (shared[k] ||= f());
export function disposeShared() { Object.values(shared).forEach((x) => x?.dispose?.()); for (const k in shared) delete shared[k]; }

// xiaolongbao with UVs (for textured coatings) and seam-free normals
function dumplingGeometry() {
  const g = new THREE.SphereGeometry(1, 96, 64);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const y = v.y, t = (y + 1) / 2, phi = Math.atan2(v.z, v.x);
    let rr = Math.hypot(v.x, v.z), ny = y < 0 ? y * .5 : y * .92;
    rr *= 1 + .1 * Math.exp(-((t - .42) ** 2) / .03);
    const pinch = ss(.5, 1, t); rr *= 1 - .5 * pinch * pinch;
    const amp = .085 * ss(.32, .9, t) * (1 - ss(.94, 1, t)), pleat = Math.sin(phi * 13 + t * 7);
    rr *= 1 + amp * pleat; ny += amp * .5 * pleat; ny += .2 * ss(.86, 1, t);
    p.setXYZ(i, Math.cos(phi) * rr, ny, Math.sin(phi) * rr);
  }
  const tmp = g.clone(); tmp.deleteAttribute('normal'); tmp.deleteAttribute('uv');
  const m = mergeVertices(tmp, 1e-4); m.computeVertexNormals();
  const key = (x, y, z) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
  const map = new Map(), mp = m.attributes.position, mn = m.attributes.normal;
  for (let i = 0; i < mp.count; i++) map.set(key(mp.getX(i), mp.getY(i), mp.getZ(i)), i);
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const j = map.get(key(p.getX(i), p.getY(i), p.getZ(i))); if (j != null) n.setXYZ(i, mn.getX(j), mn.getY(j), mn.getZ(j)); }
  tmp.dispose(); m.dispose();
  g.translate(0, -.12, 0); g.computeBoundingSphere();
  return g;
}

// tileable voronoi: gold-leaf colour / roughness / bump, reused as foil crinkle
function crackleMaps() {
  const S = 256, N = 34, pts = [];
  for (let i = 0; i < N; i++) pts.push([Math.random() * S, Math.random() * S, Math.random()]);
  const col = document.createElement('canvas'), rough = document.createElement('canvas'), bump = document.createElement('canvas');
  [col, rough, bump].forEach((c) => { c.width = c.height = S; });
  const ci = col.getContext('2d').createImageData(S, S), ri = rough.getContext('2d').createImageData(S, S), bi = bump.getContext('2d').createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let d1 = 1e9, d2 = 1e9, id = 0;
    for (let k = 0; k < N; k++) {
      let dx = Math.abs(x - pts[k][0]), dy = Math.abs(y - pts[k][1]); dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy);
      const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; id = k; } else if (d < d2) d2 = d;
    }
    const e = Math.sqrt(d2) - Math.sqrt(d1), crack = 1 - ss(.4, 2.2, e), tone = pts[id][2];
    const o = (y * S + x) * 4;
    // leaf tones: pale lemon gold -> deep warm gold; cracks show dark red bole
    const r = lerp(lerp(255, 214, tone), 92, crack), g = lerp(lerp(222, 160, tone), 34, crack), b = lerp(lerp(140, 70, tone), 22, crack);
    ci.data[o] = r; ci.data[o + 1] = g; ci.data[o + 2] = b; ci.data[o + 3] = 255;
    const rv = lerp(lerp(.12, .34, tone), .85, crack) * 255; ri.data[o] = ri.data[o + 1] = ri.data[o + 2] = rv; ri.data[o + 3] = 255;
    const bv = (1 - crack) * (.85 + .15 * tone) * 255; bi.data[o] = bi.data[o + 1] = bi.data[o + 2] = bv; bi.data[o + 3] = 255;
  }
  col.getContext('2d').putImageData(ci, 0, 0); rough.getContext('2d').putImageData(ri, 0, 0); bump.getContext('2d').putImageData(bi, 0, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const out = { map: T(col, true), rough: T(rough), bump: T(bump) };
  out.dispose = () => { out.map.dispose(); out.rough.dispose(); out.bump.dispose(); };
  return out;
}
// interference-thickness swirl (green channel), for oil slick + holo foil
function swirlMap(freq = 1, bands = 3) {
  const t = canvasTex(256, 256, (g, w, h) => {
    const im = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w * Math.PI * 2, v = y / h * Math.PI * 2;
      const warp = Math.sin(u * 2 * freq + Math.sin(v * 3) * 1.5) + Math.sin(v * 2 * freq + Math.cos(u * 3) * 1.2);
      const val = .5 + .5 * Math.sin(warp * bands + u + v);
      const o = (y * w + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = val * 255; im.data[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// ===================================================================== coatings
export const COATINGS = {
  titanium: () => new THREE.MeshPhysicalMaterial({ color: '#d4d6e6', metalness: 1, roughness: .24, iridescence: 1, iridescenceIOR: 2.2, iridescenceThicknessRange: [300, 470], iridescenceThicknessMap: once('swirlSoft', () => swirlMap(.5, 1.2)), clearcoat: .4, clearcoatRoughness: .2, envMapIntensity: 1.7 }),
  oilslick: () => new THREE.MeshPhysicalMaterial({ color: '#34343e', metalness: 1, roughness: .06, iridescence: 1, iridescenceIOR: 1.55, iridescenceThicknessRange: [120, 1000], iridescenceThicknessMap: once('swirl', () => swirlMap(1, 3)), clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 2.2 }),
  rosegold: () => new THREE.MeshPhysicalMaterial({ color: '#f5b8a2', metalness: 1, roughness: .15, clearcoat: .6, clearcoatRoughness: .1, iridescence: .12, iridescenceIOR: 1.4, envMapIntensity: 1.7 }),
  goldleaf: () => { const c = once('crackle', crackleMaps); return new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: c.map, roughnessMap: c.rough, roughness: 1, bumpMap: c.bump, bumpScale: 2.2, metalness: 1, clearcoat: .25, clearcoatRoughness: .3, envMapIntensity: 1.9 }); },
  holo: () => { const c = once('crackle', crackleMaps); return new THREE.MeshPhysicalMaterial({ color: '#f4f6ff', metalness: 1, roughness: .07, bumpMap: c.bump, bumpScale: .9, iridescence: 1, iridescenceIOR: 1.3, iridescenceThicknessRange: [250, 1300], iridescenceThicknessMap: once('swirlHolo', () => swirlMap(2, 6)), clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 2 }); },
  enamel: () => new THREE.MeshPhysicalMaterial({ color: '#e0103e', metalness: .55, roughness: .3, clearcoat: 1, clearcoatRoughness: .02, sheen: .4, sheenColor: new THREE.Color('#ff7a9a'), envMapIntensity: 1.5 }),
};
export const COATING_IDS = Object.keys(COATINGS);

// ===================================================================== drink
const BOWL0 = 60, BOWL1 = 122, RIM = 56, FILL = .8;
const bowlR = (t) => 4.5 + (RIM - 4.5) * Math.pow(t, .9);
const LIQ_V = `varying float vH; varying vec3 vN; varying vec3 vV; uniform float uY0; uniform float uY1;
  void main(){ vH = clamp((position.y - uY0) / (uY1 - uY0), 0., 1.); vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const LIQ_F = `uniform vec3 uC[4]; uniform float uN; uniform float uShaken; uniform float uT; varying float vH; varying vec3 vN; varying vec3 vV;
  vec3 grad(float h){ float x = h * (uN - 1.); vec3 c = uC[0];
    c = mix(c, uC[1], smoothstep(0., 1., x)); c = mix(c, uC[2], smoothstep(1., 2., x) * step(2.5, uN)); c = mix(c, uC[3], smoothstep(2., 3., x) * step(3.5, uN)); return c; }
  vec3 bands(float h){ float x = h * uN; float i = floor(x); float f = fract(x); vec3 a = uC[0];
    if (i >= 1.) a = uC[1]; if (i >= 2.) a = uC[2]; if (i >= 3.) a = uC[3];
    float edge = smoothstep(.0, .06, f) * smoothstep(1., .94, f);
    return a * (.82 + .18 * edge) + vec3(.12) * (1. - smoothstep(0., .04, f)) * step(.5, i); }
  void main(){
    float h = vH + sin(vH * 9. + uT * .8) * .012 * uShaken;
    vec3 c = mix(bands(h), grad(h), uShaken);
    float facing = clamp(dot(normalize(vN), normalize(vV)), 0., 1.);
    c *= .6 + .55 * facing;
    c += pow(1. - facing, 3.) * .35;
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
  }`;
const FLAG_V = `uniform float uT; uniform float uAmp; uniform float uW; varying vec2 vUv; varying float vS;
  void main(){ vUv = uv; vec3 p = position; float u = clamp(-p.x / uW, 0., 1.);
    float w = sin(-p.x * .085 - uT * 7.) * (2. + 7. * uAmp) * u + sin(-p.x * .05 - uT * 4.3 + p.y * .1) * 1.2 * u;
    p.z += w; p.y -= u * u * 2.5 * (1. - uAmp * .5); vS = cos(-p.x * .085 - uT * 7.) * u * (.3 + uAmp * .7);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`;
const FLAG_F = `uniform sampler2D map; varying vec2 vUv; varying float vS;
  void main(){ vec2 uv = vUv; if (!gl_FrontFacing) uv.x = 1. - uv.x; vec4 t = texture2D(map, uv); if (t.a < .5) discard;
    vec3 c = t.rgb * (.9 + .14 * vS); if (!gl_FrontFacing) c = mix(c, vec3(.95,.93,.88), .55);
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
  }`;

function flagTexture(name, colors) {
  const H = 96, pad = 26, notch = 22, stripe = 8;
  const font = (s) => `italic ${s}px "Instrument Serif", Georgia, serif`;
  const m = document.createElement('canvas').getContext('2d');
  let size = 60; m.font = font(size);
  const MAXW = 560;
  let tw = m.measureText(name).width; if (tw > MAXW) { size = Math.floor(size * MAXW / tw); m.font = font(size); tw = m.measureText(name).width; }
  const W = Math.ceil(tw + pad * 2 + notch + stripe);
  const tex = canvasTex(W, H, (g) => {
    g.fillStyle = '#f6f1ea'; g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, H); g.lineTo(0, H); g.lineTo(notch, H / 2); g.closePath(); g.fill(); // swallowtail on the far end
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(255,255,255,.0)'); gr.addColorStop(1, 'rgba(120,100,80,.08)'); g.fillStyle = gr; g.fill();
    colors.forEach((c, i) => { g.fillStyle = c; g.fillRect(W - stripe, i * H / colors.length, stripe, H / colors.length + 1); });
    g.fillStyle = '#16131b'; g.font = font(size); g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillText(name, notch + (W - notch - stripe) / 2, H / 2 + 3);
  });
  return { tex, aspect: W / H };
}

export function makeDrink(r, opts = {}) {
  const group = new THREE.Group(), inner = new THREE.Group(); group.add(inner);
  const mats = [], geos = [], texs = [];
  const colors = (r.colors?.length ? r.colors : ['#ff3d9a', '#ffb13d']).slice(0, 4);
  // glass
  const prof = [[0, 0], [34, 0], [35, 1.4], [33.6, 3], [7, 4.6], [3.2, 8.5], [2.6, 30], [2.7, 50], [3.6, 56], [5.4, BOWL0]];
  for (let i = 1; i <= 24; i++) { const t = i / 24; prof.push([bowlR(t), BOWL0 + (BOWL1 - BOWL0) * t]); }
  prof.push([RIM + .9, BOWL1 + .6], [RIM + .4, BOWL1 + 1.3]);
  const glassG = new THREE.LatheGeometry(prof.map(([x, y]) => V2(x, y)), 72); geos.push(glassG);
  const glassM = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: .03, transparent: true, premultipliedAlpha: true, side: THREE.DoubleSide, depthWrite: false,
    envMapIntensity: 2.4, clearcoat: 1, clearcoatRoughness: .02, iridescence: .5, iridescenceIOR: 1.35, iridescenceThicknessRange: [200, 600] });
  glassM.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      float frs = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
      float lum = dot(outgoingLight, vec3(.3, .59, .11));
      gl_FragColor.a = clamp(.06 + pow(frs, 2.2) * .9 + lum * .55, 0., 1.);`);
  };
  mats.push(glassM);
  const glass = new THREE.Mesh(glassG, glassM); glass.renderOrder = 3;
  // liquid
  const yTop = BOWL0 + (BOWL1 - BOWL0) * FILL, lp = [[0, BOWL0 + 1.2]];
  for (let i = 1; i <= 18; i++) { const t = (i / 18) * FILL; lp.push([Math.max(.5, bowlR(t) - 1.6), BOWL0 + 1.2 + (BOWL1 - BOWL0) * t]); }
  lp.push([0, yTop + 1.2]);
  const liqG = new THREE.LatheGeometry(lp.map(([x, y]) => V2(x, y)), 64); geos.push(liqG);
  const C = [0, 1, 2, 3].map((i) => new THREE.Color(colors[Math.min(i, colors.length - 1)]));
  const liqM = new THREE.ShaderMaterial({ vertexShader: LIQ_V, fragmentShader: LIQ_F, uniforms: { uC: { value: C }, uN: { value: colors.length }, uShaken: { value: r.shaken ? 1 : 0 }, uT: { value: 0 }, uY0: { value: BOWL0 + 1.2 }, uY1: { value: yTop + 1.2 } } });
  mats.push(liqM);
  const liquid = new THREE.Mesh(liqG, liqM); liquid.renderOrder = 1;
  // cocktail stick + chrome cherry + paper flag
  const a = new THREE.Vector3(10, 74, 4), b = new THREE.Vector3(-30, 162, 9);
  const stickG = new THREE.CylinderGeometry(1.15, 1.15, a.distanceTo(b), 10); geos.push(stickG);
  const goldM = chrome('#ffd27a', { roughness: .2, iridescence: .3 }); mats.push(goldM);
  const stick = new THREE.Mesh(stickG, goldM); stick.position.copy(a).add(b).multiplyScalar(.5);
  stick.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  const cherryG = new THREE.SphereGeometry(8.5, 32, 20); geos.push(cherryG);
  const cherryM = chrome(colors[colors.length - 1], { roughness: .08, iridescence: .8 }); mats.push(cherryM);
  const cherry = new THREE.Mesh(cherryG, cherryM); cherry.position.lerpVectors(a, b, .42);
  const name = (r.name || copy.stub.drink.noname).trim();
  const ft = flagTexture(name, colors); texs.push(ft.tex);
  const fh = 25, fw = Math.min(200, fh * ft.aspect);
  const flagG = new THREE.PlaneGeometry(fw, fh, 24, 3); flagG.translate(-fw / 2, 0, 0); geos.push(flagG);
  const flagM = new THREE.ShaderMaterial({ vertexShader: FLAG_V, fragmentShader: FLAG_F, side: THREE.DoubleSide, uniforms: { map: { value: ft.tex }, uT: { value: 0 }, uAmp: { value: 0 }, uW: { value: fw } } });
  mats.push(flagM);
  const flag = new THREE.Mesh(flagG, flagM); flag.position.copy(b).add(new THREE.Vector3(.8, -fh / 2 - 2, 1.5)); flag.renderOrder = 4;
  inner.add(liquid, glass, stick, cherry, flag);
  inner.rotation.y = -.25;

  const S = { k: 1, ax: 0, ay: 0, H: 1 };
  const px = new Spring(140, 15), py = new Spring(140, 15), tilt = new Spring(90, 5), sq = new Spring(380, 11);
  let flut = 0, drop = null, t0 = 0;
  const api = {
    kind: 'office', group,
    layout(P, H) {
      S.k = P.w / 300 * .9; S.H = H;
      px.to = P.x + P.w - 40 * S.k; py.to = H - (P.y + P.h + 58 * S.k);
      if (!api.placed) { px.snap(); py.snap(); api.placed = true; }
    },
    tick(dt, t, ptr) {
      t0 = t; px.step(dt); py.step(dt); tilt.step(dt); sq.step(dt);
      let dy = 0;
      if (drop) {
        drop.v -= 2600 * dt; drop.y += drop.v * dt;
        if (drop.y <= 0) { drop.y = 0; if (Math.abs(drop.v) > 160) { sq.v += drop.v * .0016; opts.onLand?.(clamp(-drop.v / 1400, .2, 1)); drop.v *= -.32; tilt.v += R(-.6, .6); } else drop = null; }
        dy = drop ? drop.y : 0;
      }
      flut = Math.max(0, flut - dt * .45);
      group.position.set(px.x, py.x + dy, 10);
      group.scale.set(S.k * (1 - sq.x * .5), S.k * (1 + sq.x), S.k * (1 - sq.x * .5));
      group.rotation.z = tilt.x - (px.v * .0009);
      inner.rotation.y = -.25 + ptr.x * .25 + Math.sin(t * .4) * .06; inner.rotation.x = -ptr.y * .08;
      liqM.uniforms.uT.value = t; flagM.uniforms.uT.value = t; flagM.uniforms.uAmp.value = clamp(.12 + flut + Math.abs(tilt.v) * .15 + Math.abs(px.v) * .002, 0, 1);
    },
    hit(x, y) {
      const k = S.k, cx = px.x, by = S.H - py.x;
      const inGlass = Math.abs(x - cx) < RIM * k * 1.05 && y < by && y > by - (BOWL1 + 8) * k;
      const inFlag = x < cx - 20 * k && x > cx - (40 + fw) * k && Math.abs(y - (by - 150 * k)) < 22 * k;
      return inGlass || inFlag ? 1 : 0;
    },
    poke(x) { const dir = x < px.x ? 1 : -1; tilt.v += dir * 3.4; sq.v -= 2.2; flut = 1; opts.sfx?.clink(); },
    kick(p = 1) { tilt.v += R(-5, 5) * p; sq.v -= 3 * p; flut = 1; drop = { y: 0, v: 500 * p }; },
    arrive() { drop = { y: S.H * .55 + 160, v: -300 }; tilt.snap(R(-.25, .25)); flut = 1; },
    rest() { drop = null; px.snap(); py.snap(); tilt.snap(0); sq.snap(0); flut = 0; api.tick(0, t0, { x: 0, y: 0 }); },
    dispose() { geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); texs.forEach((x) => x.dispose()); },
  };
  return api;
}

// ===================================================================== dumplings
const SLOTS = {
  1: [[0, 0]], 2: [[-.5, 0], [.5, 0]], 3: [[-.5, 0], [.5, 0], [0, 1]], 4: [[-1, 0], [0, 0], [1, 0], [-.5, 1]],
  5: [[-1, 0], [0, 0], [1, 0], [-.5, 1], [.55, 1]], 6: [[-1, 0], [0, 0], [1, 0], [-.5, 1], [.5, 1], [0, 2]],
};
export function makeDumplings(r, opts = {}) {
  const group = new THREE.Group();
  const geo = once('dumplingGeo', dumplingGeometry);
  const n = clamp(r.count | 0 || 3, 1, 6);
  const coats = (r.coatings?.length ? r.coatings : COATING_IDS).filter((c) => COATINGS[c]);
  const SC = 22, DX = 44, DY = 27;
  const items = SLOTS[n].map(([sx, sy], i) => {
    const mat = COATINGS[coats[i % coats.length]]();
    const mesh = new THREE.Mesh(geo, mat); mesh.position.y = .62 * SC; mesh.scale.setScalar(SC);
    const pivot = new THREE.Group(); pivot.add(mesh); group.add(pivot);
    const yaw = R(0, Math.PI * 2), lean = sy > 0 ? R(-.28, .28) : R(-.12, .12);
    mesh.rotation.set(R(-.08, .12), yaw, 0); pivot.rotation.z = lean;
    return { pivot, mesh, mat, sx: sx * DX + R(-2, 2), sy: sy * DY, lean, z: 30 - sy * 6 + (sx === 0 ? 4 : 0), drop: null, sq: new Spring(420, 8), hop: new Spring(260, 9), spin: 0 };
  });
  const S = { k: 1, H: 1 };
  const cx = new Spring(120, 13), cy = new Spring(120, 13);
  let t0 = 0;
  const api = {
    kind: 'sajja', group,
    layout(P, H) {
      S.k = P.w / 300; S.H = H;
      cx.to = P.x + P.w * .6; cy.to = H - (P.y + P.h + 36 * S.k);
      if (!api.placed) { cx.snap(); cy.snap(); api.placed = true; }
    },
    tick(dt, t, ptr) {
      t0 = t; cx.step(dt); cy.step(dt);
      group.position.set(cx.x, cy.x, 0); group.scale.setScalar(S.k);
      items.forEach((d, i) => {
        d.sq.step(dt); d.hop.step(dt);
        let dy = 0;
        if (d.drop) {
          if (d.drop.delay > 0) { d.drop.delay -= dt; dy = d.drop.y; }
          else {
            d.drop.v -= 2400 * dt; d.drop.y += d.drop.v * dt;
            if (d.drop.y <= 0) {
              d.drop.y = 0;
              if (Math.abs(d.drop.v) > 120) { d.sq.v += d.drop.v * .0026; opts.onLand?.(clamp(-d.drop.v / 1300, .15, .8), i); d.drop.v *= -.38; d.spin = R(-2, 2); }
              else d.drop = null;
            }
            dy = d.drop ? d.drop.y : 0;
          }
        }
        d.spin *= Math.exp(-dt * 3);
        d.mesh.rotation.y += d.spin * dt;
        const s = d.sq.x;
        d.pivot.position.set(d.sx - cx.v * .012 * (d.sy / DY), d.sy + dy + Math.max(0, d.hop.x), d.z);
        d.pivot.scale.set(1 - s * .55, 1 + s, 1 - s * .55);
        d.pivot.rotation.z = d.lean + ptr.x * -.05 + Math.sin(t * .7 + i) * .015;
        d.pivot.visible = !(d.drop && d.drop.delay > 0);
      });
    },
    hit(x, y) {
      let best = 0;
      const k = S.k, by = S.H - cy.x;
      items.forEach((d) => {
        const dx = x - (cx.x + d.sx * k), dy = y - (by - (d.sy + 16) * k);
        const q = Math.hypot(dx / (26 * k), dy / (22 * k)); if (q < 1) best = Math.max(best, 2 - q);
      });
      return best;
    },
    poke(x, y) {
      const k = S.k, by = S.H - cy.x;
      let hit = null, bd = 1e9;
      items.forEach((d) => { const dd = Math.hypot(x - (cx.x + d.sx * k), y - (by - (d.sy + 16) * k)); if (dd < bd) { bd = dd; hit = d; } });
      if (!hit) return;
      hit.sq.v -= 7; hit.hop.v += 240; hit.spin = R(-4, 4);
      items.forEach((d) => { if (d === hit) return; const dist = Math.hypot(d.sx - hit.sx, d.sy - hit.sy); if (dist < DX * 1.4) { d.hop.v += 120; d.sq.v -= 2.4; } });
      opts.sfx?.squish(1 + (items.indexOf(hit) - 2) * .08);
    },
    kick(p = 1) { items.forEach((d) => { d.hop.v += R(200, 420) * p; d.sq.v -= 5 * p; d.spin = R(-6, 6); }); },
    arrive() {
      items.forEach((d, i) => { d.drop = { y: S.H * .5 + 120 + d.sy * 3, v: -200, delay: i * .14 }; });
    },
    rest() { cx.snap(); cy.snap(); items.forEach((d) => { d.drop = null; d.sq.snap(0); d.hop.snap(0); d.spin = 0; }); api.tick(0, t0, { x: 0, y: 0 }); },
    dispose() { items.forEach((d) => d.mat.dispose()); },
  };
  return api;
}

// ===================================================================== karaoke receipt
const REC_V = `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float uV0;
  void main(){ vUv = vec2(uv.x, uV0 + uv.y * (1. - uV0)); vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const REC_F = `uniform sampler2D map; uniform vec3 uTint; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main(){ vec4 t = texture2D(map, vUv); if (t.a < .5) discard;
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
    float l = .74 + .3 * clamp(dot(n, normalize(vec3(-.35, .55, .8))), 0., 1.);
    float sp = pow(max(dot(reflect(-normalize(vV), n), normalize(vec3(.25, .5, .85))), 0.), 30.) * .1;
    vec3 c = gl_FrontFacing ? t.rgb : vec3(.9, .88, .83);
    c = c * l * mix(vec3(1.), uTint, .1) + sp;
    gl_FragColor = vec4(c, 1.);
    #include <colorspace_fragment>
  }`;

function receiptTexture(r, W, H) {
  return canvasTex(W, H, (g) => {
    const ink = '#1b1a21', mute = 'rgba(27,26,33,.62)', M = 26;
    const mono = (s, wt = 400) => `${wt} ${s}px "Space Mono", ui-monospace, monospace`;
    // paper with torn zigzag bottom
    g.fillStyle = '#f5f2ea'; g.beginPath(); g.moveTo(0, 0); g.lineTo(W, 0);
    const zz = 14, zh = 10; let x = W; g.lineTo(W, H - zh);
    for (let i = 0; x > 0; i++) { x -= zz / 2; g.lineTo(Math.max(0, x), H - (i % 2 ? zh : 0)); }
    g.lineTo(0, H - zh); g.closePath(); g.fill();
    // thermal paper: faint grey grain
    const im = g.getImageData(0, 0, W, H), d = im.data;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 10) continue; const n = (Math.random() - .5) * 8; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(im, 0, 0);
    let y = M;
    const center = (s, f, c = ink) => { g.font = f; g.fillStyle = c; g.textAlign = 'center'; g.fillText(s, W / 2, y); };
    const lr = (a, b, f, c = ink) => { g.font = f; g.fillStyle = c; g.textAlign = 'left'; g.fillText(a, M, y); g.textAlign = 'right'; g.fillText(b, W - M, y); };
    const rule = () => { g.strokeStyle = 'rgba(27,26,33,.55)'; g.setLineDash([6, 5]); g.lineWidth = 2; g.beginPath(); g.moveTo(M, y); g.lineTo(W - M, y); g.stroke(); g.setLineDash([]); };
    const wrap = (s, f, max, lh) => { g.font = f; g.fillStyle = ink; g.textAlign = 'left'; const words = String(s).split(' '); let line = '', lines = 0;
      for (const w of words) { const test = line ? line + ' ' + w : w; if (g.measureText(test).width > max && line) { g.fillText(line, M, y); y += lh; line = w; if (++lines === 2) { line = ''; break; } } else line = test; }
      if (line) { g.fillText(line, M, y); y += lh; } };
    g.textBaseline = 'alphabetic';
    y += 22; center(copy.receipt.head.toUpperCase(), mono(22, 700));
    y += 30; lr(copy.receipt.date, copy.receipt.day.toUpperCase(), mono(19), mute);
    y += 18; rule();
    y += 30; g.font = mono(17); g.fillStyle = mute; g.textAlign = 'left'; g.fillText(copy.receipt.queue.toUpperCase(), M, y);
    y += 100; center(String(r.queue ?? 7).padStart(2, '0'), mono(118, 700));
    y += 22; rule();
    y += 42; wrap(r.song || '', mono(28, 700), W - M * 2, 34);
    y += 0; g.font = mono(22); g.fillStyle = mute; g.textAlign = 'left'; g.fillText(r.artist || '', M, y);
    y += 22; rule();
    y += 40; lr(copy.receipt.eta.toUpperCase(), r.eta || '22:40', mono(26, 700));
    y += 20; // barcode
    let bx = M; g.fillStyle = ink; while (bx < W - M) { const bw = [2, 3, 3, 6][Math.floor(Math.random() * 4)]; if (Math.random() > .3) g.fillRect(bx, y, bw, 40); bx += bw + 3; }
    y += 66; center(copy.receipt.foot, mono(16), mute);
  });
}

export function makeReceipt(r, opts = {}) {
  const group = new THREE.Group();
  const M = 16, COLS = 3, RW = 100, RL = 152;
  const tex = receiptTexture(r, 368, Math.round(368 * RL / RW));
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(M * COLS * 3), uv = new Float32Array(M * COLS * 2), idx = [];
  for (let i = 0; i < M; i++) for (let j = 0; j < COLS; j++) { uv[(i * COLS + j) * 2] = j / (COLS - 1); uv[(i * COLS + j) * 2 + 1] = i / (M - 1); }
  for (let i = 0; i < M - 1; i++) for (let j = 0; j < COLS - 1; j++) { const a = i * COLS + j, b = a + 1, c = a + COLS, d = c + 1; idx.push(a, c, b, b, c, d); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
  // texture v runs top->bottom in canvas; flip so v=0 is the slot end
  tex.flipY = false;
  const mat = new THREE.ShaderMaterial({ vertexShader: REC_V, fragmentShader: REC_F, side: THREE.DoubleSide, uniforms: { map: { value: tex }, uTint: { value: new THREE.Color('#ffffff') }, uV0: { value: 0 } } });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 0; group.add(mesh);
  // verlet chain in px (y up)
  const P = [], O = [];
  for (let i = 0; i < M; i++) { P.push(new THREE.Vector3()); O.push(new THREE.Vector3()); }
  const tw = new Float32Array(M), twv = new Float32Array(M);
  const S = { k: 1, H: 1, sx: 0, sy: 0, len: 0, print: 1, seg: 0 };
  let wind = 0, t0 = 0, printing = false;
  const tmp = new THREE.Vector3();
  const place = () => { for (let i = 0; i < M; i++) { P[i].set(S.sx + Math.sin(i * .2) * .5, S.sy - S.seg * i, i * i * .02); O[i].copy(P[i]); } };
  const api = {
    kind: 'camping', group,
    layout(P_, H) {
      S.k = P_.w / 300; S.H = H;
      S.sx = P_.x + P_.w * .085 + RW * S.k / 2; S.sy = H - (P_.y + P_.h - P_.w * .1);
      S.len = RL * S.k;
      if (api.placed && Math.hypot(P[0].x - S.sx, P[0].y - S.sy) > S.len * .5) { const dx = S.sx - P[0].x, dy = S.sy - P[0].y; for (let i = 0; i < M; i++) { P[i].x += dx; P[i].y += dy; O[i].x += dx; O[i].y += dy; } }
      if (!api.placed) { S.seg = S.len * S.print / (M - 1); place(); api.placed = true; }
    },
    tick(dt, t) {
      t0 = t;
      if (printing) { S.print = Math.min(1, S.print + dt / 1.25); if (S.print >= 1) printing = false; }
      S.seg = Math.max(.01, S.len * S.print / (M - 1));
      mat.uniforms.uV0.value = 1 - S.print;
      const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
      if (printing || S.print < 1) { // feeding out of the slot: straight down, with a slight curl toward camera
        for (let i = 0; i < M; i++) { const u = i / (M - 1); P[i].set(S.sx + Math.sin(t * 6 + i) * .4 * u, S.sy - S.seg * i, 30 * u * u * S.print); O[i].copy(P[i]); }
      } else
      for (let s = 0; s < n; s++) {
        for (let i = 2; i < M; i++) {
          const p = P[i], o = O[i];
          const vx = (p.x - o.x) * .994, vy = (p.y - o.y) * .994, vz = (p.z - o.z) * .99;
          o.copy(p);
          const u = i / (M - 1);
          const fz = (Math.sin(t * 2.1 + i * .6) * 90 + Math.sin(t * 3.7 + i * 1.3) * 50) * (.35 + wind * 3) * u + 170 * u;   // flutter + curl toward camera
          const fx = Math.sin(t * 1.3 + i * .4) * 60 * wind * u;
          p.x += vx + fx * h * h; p.y += vy - 900 * h * h; p.z += vz + fz * h * h;
        }
        P[0].set(S.sx, S.sy, 0); P[1].set(S.sx, S.sy - S.seg, 0);
        for (let it = 0; it < 6; it++) {
          for (let i = 1; i < M; i++) {
            const a = P[i - 1], b = P[i]; tmp.subVectors(b, a); const d = tmp.length() || 1e-6, diff = (d - S.seg) / d;
            if (i === 1) continue;
            if (i === 2) b.addScaledVector(tmp, -diff); else { a.addScaledVector(tmp, diff * .5); b.addScaledVector(tmp, -diff * .5); }
          }
          for (let i = 2; i < M; i++) { // paper stiffness: keep i-2..i nearly straight
            const a = P[i - 2], b = P[i]; tmp.subVectors(b, a); const d = tmp.length() || 1e-6, want = S.seg * 1.96;
            if (d < want) { const diff = (d - want) / d * .25; if (i > 3) a.addScaledVector(tmp, diff * .5); b.addScaledVector(tmp, -diff * (i > 3 ? .5 : 1)); }
          }
          P[0].set(S.sx, S.sy, 0); P[1].set(S.sx, S.sy - S.seg, 0);
          // the slot holds the paper's first stretch pointing down: it can swing, never fold back over the slot
          const ix = S.sx, iy = S.sy - S.seg * 2;
          P[2].x += (ix - P[2].x) * .35; P[2].y += (iy - P[2].y) * .5;
          if (P[3].y > P[2].y - S.seg * .3) P[3].y = P[2].y - S.seg * .3;
          for (let i = 3; i < M; i++) if (P[i].y > S.sy - S.seg * 1.5) P[i].y = S.sy - S.seg * 1.5; // never above the slot
        }
      }
      wind = Math.max(0, wind - dt * .5);
      for (let i = 0; i < M; i++) { twv[i] += (-60 * tw[i] - 4 * twv[i]) * dt; tw[i] += twv[i] * dt; }
      // build strip
      const half = RW * S.k / 2;
      for (let i = 0; i < M; i++) {
        const p = P[i], a = tw[i] * (i / (M - 1)), ca = Math.cos(a), sa = Math.sin(a);
        for (let j = 0; j < COLS; j++) {
          const s = (j / (COLS - 1)) * 2 - 1, o = (i * COLS + j) * 3;
          pos[o] = p.x + s * half * ca; pos[o + 1] = p.y; pos[o + 2] = p.z + s * half * sa - (j === 1 ? 2.2 * S.k : 0);
        }
      }
      geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
    },
    hit(x, y) {
      const half = RW * S.k / 2;
      for (let i = 0; i < M; i++) { const sx = P[i].x, sy = S.H - P[i].y; if (Math.abs(x - sx) < half && Math.abs(y - sy) < S.seg * .6 + 2) return 1.5; }
      return 0;
    },
    poke(x) {
      const dir = x < S.sx ? 1 : -1;
      for (let i = 2; i < M; i++) { const u = i / (M - 1); O[i].z -= R(1, 2.2) * u * S.k; O[i].x -= dir * R(1, 2.2) * u * S.k; twv[i] += dir * R(3, 6) * u; }
      wind = 1; opts.sfx?.paper();
    },
    kick(p = 1) { for (let i = 2; i < M; i++) { const u = i / (M - 1); O[i].z -= R(1.5, 3) * u * p; O[i].x += R(-2.5, 2.5) * u * p; twv[i] += R(-8, 8) * u; } wind = 1; },
    breeze(v) { wind = Math.min(1, wind + v); },
    arrive() { S.print = 0; printing = true; opts.sfx?.print(); },
    rest() { printing = false; S.print = 1; S.seg = S.len / (M - 1); for (let i = 0; i < M; i++) { tw[i] = twv[i] = 0; } place(); for (let i = 0; i < M; i++) { P[i].z = 26 * Math.pow(i / (M - 1), 2) * 1.2; P[i].y = S.sy - S.seg * i * .995; O[i].copy(P[i]); } wind = 0; api.tick(0, t0); },
    get _geo() { return { pos: Array.from(pos).map(Math.round), tw: Array.from(tw).map((x) => +x.toFixed(2)), vis: group.visible, k: S.k }; },
    get _pts() { return P.map((p) => [Math.round(p.x), Math.round(p.y), Math.round(p.z)]).concat([[S.sx, S.sy, S.seg]]); },
    get slot() { return { x: S.sx, y: S.H - S.sy, w: RW * S.k }; },
    dispose() { geo.dispose(); mat.dispose(); tex.dispose(); },
  };
  return api;
}

export const MAKERS = { office: makeDrink, sajja: makeDumplings, camping: makeReceipt };
