// Metallic coatings for the dumpling game. Same ids as flow/d/elements.js COATINGS so the payload maps 1:1.
// Each coating is a MeshPhysicalMaterial; liquid() adds a pour front (coat above, dough below) with drips.
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const shared = {};
const once = (k, f) => (shared[k] ||= f());

function crackleMaps() {
  const S = 256, N = 40, pts = [], r = rng(7);
  for (let i = 0; i < N; i++) pts.push([r() * S, r() * S, r()]);
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const col = mk(), rough = mk(), bump = mk();
  const ci = col.getContext('2d').createImageData(S, S), ri = rough.getContext('2d').createImageData(S, S), bi = bump.getContext('2d').createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let d1 = 1e9, d2 = 1e9, id = 0;
    for (let k = 0; k < N; k++) {
      let dx = Math.abs(x - pts[k][0]), dy = Math.abs(y - pts[k][1]); dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy);
      const d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; id = k; } else if (d < d2) d2 = d;
    }
    const e = Math.sqrt(d2) - Math.sqrt(d1), crack = 1 - ss(0.4, 2.2, e), tone = pts[id][2];
    const o = (y * S + x) * 4;
    ci.data[o] = lerp(lerp(255, 222, tone), 70, crack); ci.data[o + 1] = lerp(lerp(226, 168, tone), 26, crack); ci.data[o + 2] = lerp(lerp(150, 78, tone), 30, crack); ci.data[o + 3] = 255;
    const rv = lerp(lerp(0.1, 0.32, tone), 0.8, crack) * 255; ri.data[o] = ri.data[o + 1] = ri.data[o + 2] = rv; ri.data[o + 3] = 255;
    const bv = (1 - crack) * (0.85 + 0.15 * tone) * 255; bi.data[o] = bi.data[o + 1] = bi.data[o + 2] = bv; bi.data[o + 3] = 255;
  }
  col.getContext('2d').putImageData(ci, 0, 0); rough.getContext('2d').putImageData(ri, 0, 0); bump.getContext('2d').putImageData(bi, 0, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: T(col, true), rough: T(rough), bump: T(bump) };
}
function swirlMap(freq = 1, bands = 3, rep = 1) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), im = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x / S) * Math.PI * 2, v = (y / S) * Math.PI * 2;
    const warp = Math.sin(u * 2 * freq + Math.sin(v * 3) * 1.5) + Math.sin(v * 2 * freq + Math.cos(u * 3) * 1.2);
    const val = 0.5 + 0.5 * Math.sin(warp * bands + u + v);
    const o = (y * S + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = val * 255; im.data[o + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, 1); return t;
}
// fine anisotropic lines (brushed metal) used as a roughness map
function brushedMap() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(3);
  g.fillStyle = '#4a4a4a'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) { const v = 40 + r() * 90; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, r() * S, S, 0.6 + r() * 1.2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 2); return t;
}

export const COATINGS = {
  // blue -> violet heat tint, soft satin
  titanium: () => new THREE.MeshPhysicalMaterial({ color: '#c7cdf2', metalness: 1, roughness: 0.2, roughnessMap: once('brushed', brushedMap), iridescence: 1, iridescenceIOR: 2.2, iridescenceThicknessRange: [290, 470],
    iridescenceThicknessMap: once('swirlSoft', () => swirlMap(0.5, 1.2)), clearcoat: 0.5, clearcoatRoughness: 0.15, envMapIntensity: 1.8 }),
  // near-black mirror with petrol rainbow swirls
  oilslick: () => new THREE.MeshPhysicalMaterial({ color: '#a4a2b4', metalness: 1, roughness: 0.1, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [200, 900],
    iridescenceThicknessMap: once('swirl', () => swirlMap(1, 3, 2)), clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.6 }),
  rosegold: () => new THREE.MeshPhysicalMaterial({ color: '#ffc2ad', metalness: 1, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 2.4 }),
  goldleaf: () => { const c = once('crackle', crackleMaps); return new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: c.map, roughnessMap: c.rough, roughness: 1, bumpMap: c.bump, bumpScale: 2.4, metalness: 1, clearcoat: 0.3, clearcoatRoughness: 0.25, envMapIntensity: 2 }); },
  holo: () => { const c = once('crackle', crackleMaps); return new THREE.MeshPhysicalMaterial({ color: '#f4f6ff', metalness: 1, roughness: 0.13, bumpMap: c.bump, bumpScale: 0.8, iridescence: 1, iridescenceIOR: 1.3, iridescenceThicknessRange: [250, 1300],
    iridescenceThicknessMap: once('swirlHolo', () => swirlMap(2, 6, 2)), clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 2.6 }); },
  // cherry candy over metal
  enamel: () => new THREE.MeshPhysicalMaterial({ color: '#e3103f', metalness: 0.6, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.02, sheen: 0.4, sheenColor: new THREE.Color('#ff7a9a'), envMapIntensity: 1.6 }),
};
export const COATING_IDS = Object.keys(COATINGS);

// liquid front: side +1 keeps what is above the front (the coat), -1 what is below (the dough).
// U = { front: {value}, center: {value: Vector3}, seed: {value} } in world space; drips hang lower at a few angles.
export function liquid(mat, U, side) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uFront = U.front; s.uniforms.uCtr = U.center; s.uniforms.uSeed = U.seed; s.uniforms.uSide = { value: side };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform float uFront; uniform vec3 uCtr; uniform float uSeed; uniform float uSide;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        vec3 lp = vWP - uCtr; float ang = atan(lp.z, lp.x);
        float drip = pow(max(0., sin(ang * 5. + uSeed)), 6.) * .16 + pow(max(0., sin(ang * 3. - uSeed * 1.7)), 12.) * .12 + sin(ang * 13. + uSeed) * .012;
        float dF = lp.y - (uFront - drip);
        if (dF * uSide < 0.) discard;`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        if (uSide > 0.) gl_FragColor.rgb += vec3(1., .97, .94) * smoothstep(.07, 0., dF) * .55;`);
  };
  mat.customProgramCacheKey = () => `liquid${side}`;
  return mat;
}
export const liquidUniforms = () => ({ front: { value: 100 }, center: { value: new THREE.Vector3() }, seed: { value: Math.random() * 6.28 } });
