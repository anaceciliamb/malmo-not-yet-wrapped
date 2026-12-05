// Flow A · the physical layer. Everything here lives in bg.js's scene (one three.js context).
//
//   rig     camera-locked group registered to the DOM pass (same perspective as the CSS stage), so a 3D slab of
//           frosted glass sits exactly under the DOM text and tilts with it. Local unit = pass width; y up; z to camera.
//   slab    layer 3: drawn in the background pass, under the text. Its face shows a blurred copy of the objects behind
//           it (depth-occludes the sharp ones); its edges are a dielectric that catches the studio light.
//   results layer 2: drawn alone first and copied to an overlay canvas ABOVE the DOM text, so the glass, dumplings
//           and receipt sit in front of the pass. cannon-es runs the dumplings; the glass and receipt are scripted.
//   snapshot layer 4: the same builders, rendered once into a corner of the canvas and copied out for the wall.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const R = (a, b) => a + Math.random() * (b - a);
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeIO = (t) => { t = clamp(t, 0, 1); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

// ---------------------------------------------------------------- dimensions (pass-width units)
export const DIM = {
  T: .03,                                   // slab thickness
  glass: { r: .078, h: .43, x: .455 },      // Collins glass, standing at the lower right corner
  dump: .074,                               // dumpling scale (≈ .16 wide)
  receipt: { w: .34, L: .56, x: -.16 },
};
// what a wall card's results image covers, relative to the pass (x: -.5..5 is the card; y measured from the card centre)
export const REGION = { x0: -.62, x1: .78, top: .1, bottom: .8 }; // top: above the card's top edge; bottom: below its bottom edge

// ---------------------------------------------------------------- textures
const canvasTex = (w, h, draw, srgb = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};
const blobTex = () => canvasTex(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  [[0, .85], [.35, .5], [.7, .14], [1, 0]].forEach(([o, a]) => gr.addColorStop(o, `rgba(0,0,0,${a})`));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const fbmTex = (w, h, seed, f = 6) => canvasTex(w, h, (g) => {
  const r = rng(seed), grid = []; for (let i = 0; i < 64 * 64; i++) grid.push(r());
  const sm = (t) => t * t * (3 - 2 * t), at = (i, j) => grid[(((j % 64) + 64) % 64) * 64 + (((i % 64) + 64) % 64)];
  const n = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi); return lerp(lerp(at(xi, yi), at(xi + 1, yi), xf), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), xf), yf); };
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0, amp = .5; for (let o = 0; o < 4; o++) { const k = (1 << o) * f; v += amp * n(x / w * k, y / h * k * h / w); amp *= .5; }
    const k = (y * w + x) * 4, c = clamp((v - .1) * 300, 0, 255); img.data[k] = img.data[k + 1] = img.data[k + 2] = c; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}, false);
// gold leaf: voronoi flakes; seams darker and rougher
const crackleTex = (seed = 7) => {
  const w = 512, h = 256, r = rng(seed), pts = [];
  for (let i = 0; i < 70; i++) pts.push([r() * w, r() * h]);
  const data = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let d1 = 1e9, d2 = 1e9;
    for (const [px, py] of pts) for (const ox of [-w, 0, w]) { const dx = x - px - ox, dy = y - py, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    data[y * w + x] = Math.sqrt(d2) - Math.sqrt(d1);
  }
  const make = (fn, srgb) => canvasTex(w, h, (g) => { const img = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = fn(data[i], i); img.data[i * 4] = v[0]; img.data[i * 4 + 1] = v[1]; img.data[i * 4 + 2] = v[2]; img.data[i * 4 + 3] = 255; } g.putImageData(img, 0, 0); }, srgb);
  const seam = (d) => clamp(1 - d / 3.2, 0, 1);
  return {
    map: make((d, i) => { const s = seam(d), tone = 1 - .12 * ((i * 7919) % 13) / 13; const c = 255 * lerp(tone, .42, s); return [c, c * lerp(1, .9, s), c * lerp(1, .8, s)]; }, true),
    rough: make((d) => { const c = 255 * lerp(.16, .62, seam(d)); return [c, c, c]; }, false),
    bump: make((d) => { const c = 255 * (1 - seam(d) * .9); return [c, c, c]; }, false),
  };
};
const stripeTex = () => canvasTex(512, 256, (g, w, h) => {
  const img = g.createImageData(w, h), r = rng(3);
  const ph = []; for (let i = 0; i < 6; i++) ph.push([r() * 6, r() * 40 + 20, r() * 2 - 1]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0; for (const [p, f, sk] of ph) v += Math.sin((x + y * sk) / w * f + p);
    const c = clamp(128 + v * 34, 0, 255), k = (y * w + x) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = c; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}, false);
const flakeTex = () => { const t = canvasTex(256, 256, (g, w, h) => { const img = g.createImageData(w, h); for (let i = 0; i < w * h; i++) { img.data[i * 4] = 128 + R(-70, 70); img.data[i * 4 + 1] = 128 + R(-70, 70); img.data[i * 4 + 2] = 255; img.data[i * 4 + 3] = 255; } g.putImageData(img, 0, 0); }, false); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 3); return t; };

// ---------------------------------------------------------------- dumpling coatings
// Six finishes. The dinner game's result picks which ones you get (see coatingsFor in app.js).
export const COATINGS = [
  { id: 'titanium', name: 'Anodised titanium' },
  { id: 'oilslick', name: 'Oil slick' },
  { id: 'rosegold', name: 'Rose gold' },
  { id: 'goldleaf', name: 'Gold leaf' },
  { id: 'holo', name: 'Holographic foil' },
  { id: 'candy', name: 'Candy enamel' },
];
const coatingFactory = () => {
  const cache = {}, tex = {};
  const T = (k, f) => (tex[k] ||= f());
  const make = {
    titanium: () => new THREE.MeshPhysicalMaterial({ color: '#a7b2ff', metalness: 1, roughness: .2, iridescence: 1, iridescenceIOR: 2.25, iridescenceThicknessRange: [250, 560], iridescenceThicknessMap: T('fbmA', () => fbmTex(256, 128, 11, 3)), clearcoat: .35, clearcoatRoughness: .2, envMapIntensity: 1.7 }),
    oilslick: () => new THREE.MeshPhysicalMaterial({ color: '#9a9ab4', metalness: 1, roughness: .07, iridescence: 1, iridescenceIOR: 1.3, iridescenceThicknessRange: [160, 1100], iridescenceThicknessMap: T('fbmB', () => fbmTex(256, 128, 29, 5)), clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 2.2 }),
    rosegold: () => new THREE.MeshPhysicalMaterial({ color: '#f7bfae', metalness: 1, roughness: .14, clearcoat: .7, clearcoatRoughness: .08, iridescence: .18, iridescenceIOR: 1.5, iridescenceThicknessRange: [300, 420], envMapIntensity: 1.7 }),
    goldleaf: () => { const c = T('crackle', () => crackleTex()); return new THREE.MeshPhysicalMaterial({ color: '#f6c860', map: c.map, metalness: 1, roughness: 1, roughnessMap: c.rough, bumpMap: c.bump, bumpScale: 2.2, envMapIntensity: 1.8 }); },
    holo: () => new THREE.MeshPhysicalMaterial({ color: '#eef0ff', metalness: 1, roughness: .1, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [120, 980], iridescenceThicknessMap: T('stripe', stripeTex), envMapIntensity: 1.9 }),
    candy: () => new THREE.MeshPhysicalMaterial({ color: '#d8133c', metalness: .55, roughness: .38, normalMap: T('flake', flakeTex), normalScale: new THREE.Vector2(.35, .35), clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: 1.5 }),
  };
  return {
    get: (id) => (cache[id] ||= (make[id] || make.rosegold)()),
    dispose: () => { Object.values(cache).forEach((m) => m.dispose()); Object.values(tex).forEach((t) => (t.isTexture ? t.dispose() : Object.values(t).forEach((x) => x.dispose()))); },
  };
};

// xiaolongbao from bg.js, rebuilt with UVs (texture-mapped coatings) and seam-free normals
const dumplingGeometry = () => {
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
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
  g.translate(0, -.12, 0);
  const w = g.clone(); w.deleteAttribute('normal'); w.deleteAttribute('uv');
  const m = mergeVertices(w, 1e-4); m.computeVertexNormals();
  const key = (a, b, c) => `${Math.round(a * 1e4)},${Math.round(b * 1e4)},${Math.round(c * 1e4)}`;
  const mp = m.attributes.position, mn = m.attributes.normal, idx = new Map();
  for (let i = 0; i < mp.count; i++) idx.set(key(mp.getX(i), mp.getY(i), mp.getZ(i)), i);
  const n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const j = idx.get(key(p.getX(i), p.getY(i), p.getZ(i))); if (j !== undefined) n.setXYZ(i, mn.getX(j), mn.getY(j), mn.getZ(j)); }
  w.dispose(); m.dispose();
  return g;
};
const DUMP_BOTTOM = -.62; // geometry base (scaled by DIM.dump)

// ---------------------------------------------------------------- builders (used live and for snapshots)
function makeBuilders() {
  const own = [];
  const K = (x) => { own.push(x); return x; };
  const coat = coatingFactory();
  const dumpG = K(dumplingGeometry());
  const blob = K(blobTex());
  const shadowM = K(new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, toneMapped: false, color: '#000000' }));
  const shadowG = K(new THREE.PlaneGeometry(1, 1)); shadowG.rotateX(-Math.PI / 2);
  const additive = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

  const shadow = (sx, sz, op = .5) => { const m = new THREE.Mesh(shadowG, shadowM.clone()); m.material.opacity = op; m.scale.set(sx, 1, sz); m.renderOrder = -1; return m; };

  // --- drink: a heavy Collins glass. The name is sand-etched up the front, reading bottom to top like a spine.
  const glass = (drink) => {
    const { r, h } = DIM.glass, base = .06, wall = .0075;
    const grp = new THREE.Group(), mats = [], geos = [];
    const prof = [[0, 0], [r * .94, 0], [r, .01], [r, h - .002], [r - .002, h + .0015], [r - wall + .001, h], [r - wall, h - .01], [r - wall, base + .012], [r - wall - .01, base], [0, base]].map(([x, y]) => new THREE.Vector2(x, y));
    const shellG = new THREE.LatheGeometry(prof, 72); geos.push(shellG);
    // clear glass = reflections added on top (alpha untouched) + a thin dark refraction edge
    const refl = new THREE.MeshPhysicalMaterial({ color: '#000000', metalness: 0, roughness: .03, ior: 1.5, specularIntensity: 1, envMapIntensity: 3.2, clearcoat: 1, clearcoatRoughness: .02, side: THREE.DoubleSide, ...additive });
    const edge = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vN; varying vec3 vV; void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 3.5) * .55; gl_FragColor = vec4(vec3(.015,.012,.03)*a, a); }',
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    mats.push(refl, edge);
    const shellEdge = new THREE.Mesh(shellG, edge); shellEdge.renderOrder = 1;
    const shell = new THREE.Mesh(shellG, refl); shell.renderOrder = 4;
    // the thick base: a dense, bright slug of glass
    const baseG = new THREE.CylinderGeometry(r - wall - .002, r * .93, base - .004, 48); geos.push(baseG);
    const baseM = new THREE.MeshPhysicalMaterial({ color: '#d8e4ff', metalness: 0, roughness: .12, transmission: 0, transparent: true, opacity: .16, envMapIntensity: 2.5, depthWrite: false }); mats.push(baseM);
    const baseMesh = new THREE.Mesh(baseG, baseM); baseMesh.position.y = base / 2;
    // liquid
    const cols = (drink.colors?.length ? drink.colors : ['#ff3d9a', '#ffb13d']).slice(0, 3).map((c) => new THREE.Color(c));
    while (cols.length < 3) cols.push(cols[cols.length - 1].clone());
    const n = Math.max(1, Math.min(3, drink.colors?.length || 2));
    const lh = h * .66, lr = r - wall - .0015;
    const liqG = new THREE.CylinderGeometry(lr, lr - .002, lh, 56, 24); liqG.translate(0, lh / 2, 0); geos.push(liqG);
    const liq = new THREE.ShaderMaterial({
      uniforms: { uC: { value: cols }, uN: { value: n }, uShaken: { value: drink.shaken ? 1 : 0 }, uT: { value: 0 }, uSlosh: { value: new THREE.Vector2() }, uH: { value: lh } },
      transparent: true,
      vertexShader: `uniform vec2 uSlosh; uniform float uH; varying float vY; varying vec3 vN; varying vec3 vV; varying float vA; varying float vTop;
        void main(){ vec3 p = position; float k = p.y / uH; p.y += (p.x * uSlosh.x + p.z * uSlosh.y) * k * k;
          vY = k; vA = atan(p.z, p.x); vTop = step(.999, k) * step(.5, normal.y);
          vec4 mv = modelViewMatrix * vec4(p, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uC[3]; uniform float uN; uniform float uShaken; uniform float uT; varying float vY; varying vec3 vN; varying vec3 vV; varying float vA; varying float vTop;
        vec3 grad(float t){ t = clamp(t, 0., 1.) * (uN - 1.); vec3 c = uC[0]; c = mix(c, uC[1], smoothstep(0., 1., t)); c = mix(c, uC[2], smoothstep(1., 2., t)); return c; }
        void main(){
          vec3 c;
          if (uShaken > .5) { float w = .05 * sin(vA * 2. + vY * 9. + uT * .6) + .03 * sin(vA * 5. - vY * 14.); c = grad(vY + w); }
          else { float y = vY + .012 * sin(vA * 3. + uT * .4); c = uC[0];
            for (int i = 1; i < 3; i++) { float b = float(i) / uN; if (float(i) < uN) c = mix(c, uC[i], smoothstep(b - .012, b + .012, y)); } }
          float f = 1. - abs(dot(normalize(vN), normalize(vV)));
          c *= mix(1.12, .5, f * f);                                     // thicker at the silhouette
          c += pow(max(0., dot(reflect(-normalize(vV), normalize(vN)), normalize(vec3(-.4, .7, .6)))), 30.) * .35;
          if (vTop > .5) c = mix(c, vec3(1.), .18);                       // meniscus
          gl_FragColor = vec4(c * .96, .96);
          #include <colorspace_fragment>
        }`,
    });
    mats.push(liq);
    const liquid = new THREE.Mesh(liqG, liq); liquid.position.y = base + .002; liquid.renderOrder = 0;
    // etched name
    const name = String(drink.name || 'Untitled').trim();
    const etchTex = canvasTex(256, 1024, (g, w, hh) => {
      g.clearRect(0, 0, w, hh); g.fillStyle = '#fff';
      g.save(); g.translate(w / 2, hh - 70); g.rotate(-Math.PI / 2);
      const up = name.toUpperCase(); let fs = 128;
      g.font = `700 ${fs}px "Bricolage Grotesque", system-ui, sans-serif`; g.letterSpacing = '6px';
      const fit = hh - 140; let mw = g.measureText(up).width; if (mw > fit) { fs = Math.max(46, fs * fit / mw); g.font = `700 ${fs}px "Bricolage Grotesque", system-ui, sans-serif`; mw = g.measureText(up).width; }
      g.textBaseline = 'middle'; g.textAlign = 'left';
      // sandblast: draw, then knock out speckles
      g.fillText(up, 0, 0, fit); g.restore();
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(0,0,0,${R(.15, .6)})`; g.fillRect(R(0, w), R(0, hh), 1.5, 1.5); }
      g.globalCompositeOperation = 'source-over';
    }, false);
    const etchArc = 1.35;
    const etchG = new THREE.CylinderGeometry(r + .0009, r + .0009, h * .8, 48, 1, true, -etchArc / 2, etchArc); etchG.translate(0, h * .12 + h * .4, 0); geos.push(etchG);
    const etchM = new THREE.MeshStandardMaterial({ color: '#f3f6ff', roughness: .5, metalness: 0, alphaMap: etchTex, transparent: true, opacity: .9, envMapIntensity: 1.1, emissive: '#ffffff', emissiveIntensity: .22, depthWrite: false }); mats.push(etchM);
    const etch = new THREE.Mesh(etchG, etchM); etch.renderOrder = 3;
    const body = new THREE.Group(); body.add(liquid, baseMesh, shellEdge, etch, shell);
    const sh = shadow(r * 3.6, r * 2.2, .6); sh.position.y = .0015;
    grp.add(sh, body);
    return { group: grp, body, shadow: sh, liq, dispose: () => { geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); etchTex.dispose(); sh.material.dispose(); } };
  };

  const dumpling = (id) => { const m = new THREE.Mesh(dumpG, coat.get(id)); m.scale.setScalar(DIM.dump); return m; };

  // --- receipt: thermal paper strip, printed from a slot in the pass's bottom edge
  const receipt = (k, copy) => {
    const { w: rw, L } = DIM.receipt, SEG = 72;
    const PX = 320, PH = Math.round(PX * L / rw);
    const tex = canvasTex(PX, PH, (g, w, h) => {
      g.fillStyle = '#f3f0e8'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(80,70,60,${R(.02, .06)})`; g.fillRect(R(0, w), R(0, h), 1, 1); }
      const ink = '#1d1b18', mono = '"Space Mono", ui-monospace, monospace', pad = 30;
      g.fillStyle = ink; g.textBaseline = 'alphabetic';
      let y = 58;
      const line = (txt, size, weight = 400, align = 'left', track = 0) => { g.font = `${weight} ${size}px ${mono}`; g.letterSpacing = `${track}px`; g.textAlign = align; g.fillText(txt, align === 'left' ? pad : align === 'right' ? w - pad : w / 2, y); };
      const rule = () => { g.save(); g.setLineDash([6, 6]); g.strokeStyle = 'rgba(29,27,24,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(pad, y); g.lineTo(w - pad, y); g.stroke(); g.restore(); };
      line(copy.head, 15, 700, 'left', 2); line(copy.date, 15, 400, 'right', 0); y += 20; rule(); y += 38;
      line(copy.queue, 15, 400, 'left', 3); y += 62;
      line(`${copy.no} ${String(k.queue ?? 1).padStart(2, '0')}`, 58, 700, 'left', -2); y += 24; rule(); y += 48;
      // song: wrap to two lines max
      g.font = `700 36px ${mono}`; g.letterSpacing = '0px';
      const words = String(k.song || '').split(' '); const lines = []; let cur = '';
      for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (g.measureText(t).width > w - pad * 2 && cur) { lines.push(cur); cur = wd; } else cur = t; }
      if (cur) lines.push(cur);
      lines.slice(0, 3).forEach((ln) => { line(ln, 36, 700, 'left', -1); y += 42; });
      y += 2; line(String(k.artist || ''), 22, 400); y += 26; rule(); y += 40;
      line(copy.eta, 14, 400, 'left', 2); line(String(k.eta || ''), 22, 700, 'right'); y += 24; rule(); y += 36;
      line(copy.keep, 14, 400, 'left', 0); y += 24;
      // barcode
      const r0 = rng(hash(k.song + k.queue)); let x = pad; g.fillStyle = ink;
      while (x < w - pad - 4) { const bw = 1 + Math.floor(r0() * 4); if (r0() > .4) g.fillRect(x, y, bw, 46); x += bw + 1 + Math.floor(r0() * 2); }
      // torn bottom edge
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(0, h);
      for (let i = 0; i <= 40; i++) g.lineTo(i / 40 * w, h - (i % 2 ? 10 : 2) - R(0, 4));
      g.lineTo(w, h); g.closePath(); g.fill(); g.globalCompositeOperation = 'source-over';
    });
    const geo = new THREE.PlaneGeometry(rw, L, 1, SEG);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: .85, metalness: 0, side: THREE.DoubleSide, alphaTest: .5, envMapIntensity: .45, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .42 });
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 2;
    const pos = geo.attributes.position;
    // shape: printed length P (0..L), curl 0..1, sway. Rows are ordered top (s=0) to bottom (s=L).
    const shape = (P, curl, sway = 0) => {
      const ds = L / SEG, Lc = .17, Rc = .05;
      let y = 0, z = 0, prev = null;
      for (let j = 0; j <= SEG; j++) {
        const d = j * ds - (L - P);            // distance below the slot along the paper (<= 0: still inside the printer)
        if (d <= 0) { pos.setXYZ(j * 2, -rw / 2, 0, 0); pos.setXYZ(j * 2 + 1, rw / 2, 0, 0); continue; }
        if (prev === null) { y = -d; z = 0; }
        else {
          const free = d - Math.max(0, P - Lc);   // the last Lc of hanging paper rolls forward
          const ang = (free > 0 ? curl * free / Rc : 0) + sway * d * 2.2;
          y -= Math.cos(ang) * (d - prev); z += Math.sin(ang) * (d - prev);
        }
        prev = d;
        pos.setXYZ(j * 2, -rw / 2, y, z); pos.setXYZ(j * 2 + 1, rw / 2, y, z);
      }
      pos.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
    };
    shape(0, 0);
    return { mesh, shape, dispose: () => { geo.dispose(); mat.dispose(); tex.dispose(); } };
  };

  return { glass, dumpling, receipt, shadow, coat, dispose: () => { coat.dispose(); own.forEach((x) => x.dispose()); } };
}

// ---------------------------------------------------------------- slab
function makeSlab() {
  const T = DIM.T, bv = .005;
  const cap = new THREE.ShaderMaterial({
    uniforms: { tFrost: { value: null }, uOn: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uSheen: { value: 0 } },
    transparent: false, depthWrite: true, toneMapped: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform sampler2D tFrost; uniform float uOn; uniform vec2 uRes; uniform float uSheen; varying vec2 vP;
      void main(){
        vec4 c = uOn > .5 ? texture2D(tFrost, gl_FragCoord.xy / uRes) : vec4(0.);
        float a = clamp(c.a, 0., 1.);
        gl_FragColor = vec4(a > .0001 ? c.rgb / max(c.a, .0001) : vec3(0.), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 col = mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb, vec3(.3,.59,.11))), .1) * 1.05 + .04;
        float fa = a * .9;
        float band = exp(-pow((vP.x * .9 + vP.y * .45 - uSheen) * 3.,2.)) * .035;
        gl_FragColor = vec4(col * fa + band, fa + band);
      }`,
  });
  const rim = new THREE.MeshPhysicalMaterial({ color: '#000000', metalness: 0, roughness: .06, ior: 1.5, specularIntensity: 1, envMapIntensity: 2.6, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), [cap, rim]);
  mesh.renderOrder = -10; mesh.layers.set(3); mesh.frustumCulled = false;
  let key = '';
  const build = (a, rad) => {
    const k = a.toFixed(4) + rad.toFixed(4); if (k === key) return; key = k;
    const w = 1 - bv * 2, h = a - bv * 2, r = Math.max(.001, rad - bv), x = -w / 2, y = -h / 2;
    const s = new THREE.Shape();
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    const g = new THREE.ExtrudeGeometry(s, { depth: T - bv * 2, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 4, curveSegments: 12 });
    g.translate(0, 0, -(T - bv * 2) / 2);
    mesh.geometry.dispose(); mesh.geometry = g;
  };
  return { mesh, cap, rim, build, dispose: () => { mesh.geometry.dispose(); cap.dispose(); rim.dispose(); } };
}

// ================================================================== mount
export default async function mountProps(bg, { passEl, glassEl, fxCanvas, sound, copy }) {
  const { scene, camera, renderer, canvas, CAM_Z, TAN } = bg.three;
  const reduced = bg.reduced;
  await Promise.all([document.fonts.load('700 40px "Bricolage Grotesque"'), document.fonts.load('400 20px "Space Mono"'), document.fonts.load('700 20px "Space Mono"')]).catch(() => {});
  const B = makeBuilders();
  const snd = (n, a) => sound?.play(n, a);

  // ---------- rig
  const rig = new THREE.Group(); scene.add(rig);
  const res = new THREE.Group(); rig.add(res);
  const slab = makeSlab(); rig.add(slab.mesh);
  const rect = { x: 0, y: 0, w: 1, h: 1 };
  let a = 1.5, W = 1, H = 1;
  const tilt = { x: 0, y: 0 }, shakeS = { amp: 0, t: 0 };
  let visible = true, hideK = 1;
  const readRect = () => {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight;
    rect.x = passEl.offsetLeft; rect.y = passEl.offsetTop; rect.w = passEl.offsetWidth; rect.h = passEl.offsetHeight;
    a = rect.h / Math.max(1, rect.w);
    const rad = parseFloat(getComputedStyle(passEl).borderTopLeftRadius) || 22;
    slab.build(a, rad / rect.w);
  };
  readRect();
  const P = () => (H / 2) / TAN;
  const stages = [glassEl.parentElement, passEl.parentElement];
  const vQ = new THREE.Quaternion(), vE = new THREE.Euler(), vP = new THREE.Vector3();
  let time = 0;
  const placeRig = (dt) => {
    time += dt;
    const ptr = bg.pointer;
    const tx = reduced ? 0 : -ptr.y * .045 + Math.sin(time * .45) * .006, ty = reduced ? 0 : ptr.x * .06 + Math.sin(time * .31 + 1) * .008;
    tilt.x += (tx - tilt.x) * (1 - Math.exp(-dt * 5)); tilt.y += (ty - tilt.y) * (1 - Math.exp(-dt * 5));
    shakeS.amp *= Math.exp(-dt * 6); shakeS.t += dt;
    const sx = shakeS.amp * Math.sin(shakeS.t * 57) , sy = shakeS.amp * .6 * Math.cos(shakeS.t * 43), sr = shakeS.amp * .0016 * Math.sin(shakeS.t * 37);
    const wpp = 2 * CAM_Z * TAN / H;
    const cx = rect.x + rect.w / 2 + sx, cy = rect.y + rect.h / 2 + sy;
    vP.set((cx - W / 2) * wpp, -(cy - H / 2) * wpp, -CAM_Z);
    camera.updateMatrixWorld();
    rig.position.copy(vP).applyMatrix4(camera.matrixWorld);
    rig.quaternion.copy(camera.quaternion).multiply(vQ.setFromEuler(vE.set(tilt.x, tilt.y, sr)));
    rig.scale.setScalar(rect.w * wpp);
    rig.updateMatrixWorld(true);
    // DOM: same perspective and rotation, so text, CSS glass and 3D slab stay registered
    const per = P().toFixed(1) + 'px';
    stages.forEach((s) => { if (s.style.perspective !== per) s.style.perspective = per; });
    const tf = `translate3d(${sx.toFixed(2)}px,${sy.toFixed(2)}px,0) rotateX(${(-tilt.x * 57.2958).toFixed(3)}deg) rotateY(${(tilt.y * 57.2958).toFixed(3)}deg) rotateZ(${(-sr * 57.2958).toFixed(3)}deg)`;
    glassEl.style.transform = tf; passEl.style.transform = tf;
    slab.cap.uniforms.uSheen.value = tilt.y * 6 - tilt.x * 4 + .2;
  };

  // ---------- physics (dumplings)
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9, 0), allowSleep: true });
  world.defaultContactMaterial.friction = .5; world.defaultContactMaterial.restitution = .28;
  const floor = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() }); floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0); world.addBody(floor);
  const slabBody = new CANNON.Body({ mass: 0 }); world.addBody(slabBody);
  const walls = [[1, 0, 0, -.55], [-1, 0, 0, .62], [0, 0, -1, .32]].map(([nx, , nz, d]) => {
    const b = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
    b.quaternion.setFromVectors(new CANNON.Vec3(0, 0, 1), new CANNON.Vec3(nx, 0, nz)); b.position.set(nx ? d : 0, 0, nz ? d : 0); world.addBody(b); return b;
  });
  void walls;
  const setPhysDims = () => {
    floor.position.set(0, -a / 2, 0);
    slabBody.shapes.length = 0; slabBody.shapeOffsets.length = 0; slabBody.shapeOrientations.length = 0;
    slabBody.addShape(new CANNON.Box(new CANNON.Vec3(.5, a / 2, DIM.T / 2 + .004)));
  };
  setPhysDims();

  // ---------- items
  const items = { drink: null, dumplings: null, karaoke: null };
  const S = DIM.dump;
  const floorY = () => -a / 2;

  const clearItem = (k) => {
    const it = items[k]; if (!it) return;
    if (it.group) res.remove(it.group);
    it.bodies?.forEach((b) => world.removeBody(b)); if (it.body) world.removeBody(it.body);
    it.dispose?.(); items[k] = null;
  };

  // drink ---------------------------------------------------------------
  const glassRest = () => ({ x: DIM.glass.x, z: DIM.T / 2 + DIM.glass.r + .006 });
  const setDrink = (drink, animate) => {
    clearItem('drink');
    const g = B.glass(drink); const rest = glassRest();
    const it = items.drink = { group: g.group, g, kind: 'drink', anim: null, slosh: new THREE.Vector2(), sloshV: new THREE.Vector2(), rock: 0, rockV: 0, hop: 0, hopV: 0, x: rest.x, z: rest.z };
    g.group.traverse((x) => x.layers.set(2)); res.add(g.group);
    const body = new CANNON.Body({ mass: 0, shape: new CANNON.Cylinder(DIM.glass.r, DIM.glass.r, DIM.glass.h, 16) });
    body.position.set(rest.x, floorY() + DIM.glass.h / 2, rest.z); world.addBody(body); it.body = body;
    if (animate && !reduced) {
      const startX = (W - rect.x) / rect.w - .5 + .25;
      it.anim = { t: 0, dur: .78, from: new THREE.Vector2(Math.max(1.05, startX), rest.z + .22), to: new THREE.Vector2(rest.x, rest.z), hit: false };
      it.x = it.anim.from.x; it.z = it.anim.from.y;
      snd('slide');
    }
    return new Promise((res2) => { it.done = res2; if (!it.anim) res2(); });
  };
  const stepDrink = (dt) => {
    const it = items.drink; if (!it) return;
    const g = it.g;
    if (it.anim) {
      const A = it.anim; A.t += dt; const u = clamp(A.t / A.dur, 0, 1), s = u * (2 - .75 * u) / 1.25;
      it.x = lerp(A.from.x, A.to.x, s); it.z = lerp(A.from.y, A.to.y, s);
      // the liquid lags while it slides: lean the surface back, rock the glass on its base a touch
      it.sloshV.x += -(1 - u) * 2.2 * dt;
      if (u >= 1 && !A.hit) {
        A.hit = true; it.anim = null;
        // clink against the pass: rebound, rock, slosh, the pass takes the hit
        it.rockV += 1.3; it.sloshV.x += 2.6; it.sloshV.y -= 1.4; it.bump = { t: 0 };
        shake(3.2); snd('clink', { gain: .16 });
        const p = new THREE.Vector3(it.x - DIM.glass.r * .4, floorY() + DIM.glass.h * .55, DIM.T / 2).applyMatrix4(rig.matrixWorld);
        for (let i = 0; i < 14; i++) bg.emit(p, new THREE.Vector3(R(-1.5, 1.5), R(-.5, 2), R(0, 2)), new THREE.Color(1, 1, 1), R(.25, .6), R(.03, .07), 3, 2);
        setTimeout(() => it.done?.(), 600);
      }
    }
    if (it.bump) { it.bump.t += dt; const b = Math.exp(-it.bump.t * 7) * Math.sin(Math.min(it.bump.t * 30, Math.PI)) * .012; it.zOff = b; if (it.bump.t > 1) it.bump = null; } else it.zOff = 0;
    // springs
    it.rockV += (-it.rock * 160 - it.rockV * 9) * dt; it.rock += it.rockV * dt;
    it.hopV += (-9 * (it.hop > 0 ? 1 : 0)) * dt; it.hop += it.hopV * dt; if (it.hop < 0) { if (it.hopV < -.6) { snd('clink', { gain: .08 }); it.rockV += it.hopV * -1.2; } it.hop = 0; it.hopV = -it.hopV * .25; if (Math.abs(it.hopV) < .2) it.hopV = 0; }
    it.sloshV.x += (-it.slosh.x * 90 - it.sloshV.x * 2.2) * dt; it.sloshV.y += (-it.slosh.y * 90 - it.sloshV.y * 2.2) * dt;
    it.slosh.addScaledVector(it.sloshV, dt);
    g.group.position.set(it.x, floorY() + it.hop, it.z + it.zOff);
    // rock about the base edge nearest the pass
    g.body.rotation.z = it.rock * .06; g.body.rotation.x = -it.rock * .03; g.body.position.y = Math.abs(it.rock) * .004;
    g.liq.uniforms.uSlosh.value.set(clamp(it.slosh.x, -.6, .6) * .5, clamp(it.slosh.y, -.6, .6) * .5);
    g.liq.uniforms.uT.value = time;
    g.shadow.material.opacity = .6 * (1 - clamp(it.hop * 6, 0, .8));
  };

  // dumplings -----------------------------------------------------------
  const restLayout = (n, seed) => {
    const r = rng(seed), out = [];
    const xs = [-.38, -.2, .02, .2, -.06, .3].slice(0, n);
    xs.forEach((x, i) => out.push({ p: [x + (r() - .5) * .05, floorY() - DUMP_BOTTOM * S, .1 + (i % 2) * .12 + r() * .05], q: new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - .5) * .25, r() * 6.28, (r() - .5) * .25)).toArray() }));
    return out;
  };
  const setDumplings = (d, { animate, transforms } = {}) => {
    clearItem('dumplings');
    const n = clamp(d.count | 0 || 3, 1, 6), coatings = (d.coatings?.length ? d.coatings : ['rosegold']);
    const group = new THREE.Group(); res.add(group);
    const it = items.dumplings = { group, meshes: [], bodies: [], shadows: [], kind: 'dumplings', t: 0, dropping: !!(animate && !reduced), settled: false };
    const shape = new CANNON.Cylinder(.55 * S, 1.0 * S, 1.6 * S, 12);
    const rest = transforms?.length === n ? transforms : restLayout(n, hash(coatings.join()) + n);
    for (let i = 0; i < n; i++) {
      const m = B.dumpling(coatings[i % coatings.length]); m.layers.set(2); group.add(m);
      const sh = B.shadow(S * 2.6, S * 2.2, .55); sh.layers.set(2); group.add(sh);
      const b = new CANNON.Body({ mass: 1, linearDamping: .08, angularDamping: .35, sleepSpeedLimit: .04, sleepTimeLimit: .6 });
      b.addShape(shape, new CANNON.Vec3(0, .18 * S, 0));
      if (it.dropping) {
        const x = lerp(-.34, .26, n === 1 ? .5 : i / (n - 1)) + R(-.03, .03);
        b.position.set(x, R(.75, 1.15) + a / 2 * .2, R(.12, .32));
        b.quaternion.setFromEuler(R(-1, 1), R(0, 6), R(-1, 1));
        b.angularVelocity.set(R(-4, 4), R(-3, 3), R(-4, 4)); b.velocity.set(R(-.2, .2), R(-1, 0), R(0, .2));
        b.delay = .12 + i * .16; m.visible = false; sh.visible = false;
      } else {
        const tr = rest[i]; b.position.set(...tr.p); b.quaternion.set(...tr.q); b.sleep(); b.delay = 0;
      }
      b.lastHit = 0;
      b.addEventListener('collide', (e) => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > .5 && time - b.lastHit > .08) { b.lastHit = time; snd('thud', { v }); } });
      it.meshes.push(m); it.bodies.push(b); it.shadows.push(sh);
      if (!it.dropping) world.addBody(b);
    }
    syncDumplings();
    return new Promise((r2) => { it.done = r2; if (!it.dropping) { it.settled = true; r2(); } });
  };
  const syncDumplings = () => {
    const it = items.dumplings; if (!it) return;
    it.bodies.forEach((b, i) => {
      const m = it.meshes[i], sh = it.shadows[i];
      m.position.set(b.position.x, b.position.y, b.position.z); m.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
      const hgt = b.position.y - (floorY() - DUMP_BOTTOM * S);
      sh.position.set(b.position.x, floorY() + .001, b.position.z);
      const k = clamp(1 - hgt * 2.2, 0, 1); sh.material.opacity = .55 * k; sh.scale.set(S * 2.6 * (1.4 - .4 * k), 1, S * 2.2 * (1.4 - .4 * k));
    });
  };
  const stepDumplings = (dt) => {
    const it = items.dumplings; if (!it) return;
    it.t += dt;
    if (it.dropping) it.bodies.forEach((b, i) => { if (b.delay > 0) { b.delay -= dt; if (b.delay <= 0) { world.addBody(b); it.meshes[i].visible = true; it.shadows[i].visible = true; } } });
    if (!it.settled && it.dropping && it.t > 1.2) {
      const asleep = it.bodies.every((b) => b.sleepState === CANNON.Body.SLEEPING || b.velocity.length() < .03);
      if (asleep || it.t > 6) { it.settled = true; it.dropping = false; it.done?.(); }
    }
  };

  // receipt -------------------------------------------------------------
  const setReceipt = (k, animate) => {
    clearItem('karaoke');
    const r = B.receipt(k, copy.receipt);
    const group = new THREE.Group(); group.add(r.mesh); r.mesh.layers.set(2); res.add(group);
    const it = items.karaoke = { group, r, kind: 'karaoke', print: animate && !reduced ? 0 : 1, curl: animate && !reduced ? 0 : 1, t: 0, flutter: 0, flutterV: 0 };
    if (animate && !reduced) snd('print');
    it.dispose = r.dispose;
    stepReceipt(0);
    return new Promise((r2) => { it.done = r2; if (it.print >= 1) r2(); });
  };
  const stepReceipt = (dt) => {
    const it = items.karaoke; if (!it) return;
    it.t += dt;
    const L = DIM.receipt.L;
    if (it.print < 1) {
      // thermal printers feed in short pulls
      const steps = 9, dur = 1.75, u = clamp(it.t / dur, 0, 1), st = Math.floor(u * steps), f = u * steps - st;
      it.print = clamp((st + easeOut(clamp(f * 2.2, 0, 1))) / steps, 0, 1);
      if (u >= 1) { it.print = 1; it.t0 = it.t; }
    } else if (it.curl < 1) {
      it.curl = easeIO(clamp((it.t - (it.t0 ?? 0)) / 1.3, 0, 1));
      if (it.curl >= 1) it.done?.();
    }
    it.flutterV += (-it.flutter * 40 - it.flutterV * 3) * dt; it.flutter += it.flutterV * dt;
    const sway = (reduced ? 0 : Math.sin(time * .9) * .012 + Math.sin(time * 1.7 + 1) * .006) + it.flutter;
    it.r.shape(L * it.print, .9 * it.curl + Math.abs(it.flutter) * .6, sway);
    it.group.position.set(DIM.receipt.x, floorY(), 0);
    it.group.rotation.z = sway * .15;
  };

  // ---------- public bits
  const shake = (px) => { if (reduced) return; shakeS.amp = Math.max(shakeS.amp, px); shakeS.t = 0; };
  const blast = () => {
    if (reduced) return;
    shake(14);
    const d = items.dumplings;
    if (d) { d.bodies.forEach((b) => { b.wakeUp(); b.velocity.set(R(-1.2, 1.2), R(2.8, 4.2), R(.2, 1.2)); b.angularVelocity.set(R(-9, 9), R(-6, 6), R(-9, 9)); }); d.settled = false; d.dropping = true; d.t = 0; d.done = null; }
    const g = items.drink; if (g) { g.hopV = 1.25; g.hop = .001; g.rockV += 4; g.sloshV.set(R(-4, 4), R(-3, 3)); }
    const k = items.karaoke; if (k) k.flutterV += 1.6;
  };
  const dumplingTransforms = () => items.dumplings?.bodies.map((b) => ({ p: [b.position.x, b.position.y, b.position.z], q: [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w] })) || null;

  // ---------- hooks
  const ctx2d = fxCanvas.getContext('2d');
  let fxDirty = true;
  bg.hooks.fx = {
    need: () => visible && !!(items.drink || items.dumplings || items.karaoke),
    copy(src) {
      if (fxCanvas.width !== canvas.width || fxCanvas.height !== canvas.height) { fxCanvas.width = canvas.width; fxCanvas.height = canvas.height; }
      if (!src) { if (fxDirty) { ctx2d.clearRect(0, 0, fxCanvas.width, fxCanvas.height); fxDirty = false; } return; }
      ctx2d.clearRect(0, 0, fxCanvas.width, fxCanvas.height); ctx2d.drawImage(src, 0, 0); fxDirty = true;
    },
  };
  const ndc = new THREE.Vector2();
  bg.hooks.frost = {
    need() {
      if (!visible || hideK < .01) { slab.cap.uniforms.uOn.value = 0; return false; }
      const x0 = rect.x / W * 2 - 1, x1 = (rect.x + rect.w) / W * 2 - 1, y0 = 1 - (rect.y + rect.h) / H * 2, y1 = 1 - rect.y / H * 2, A = W / H, m = .12;
      const any = bg.layer0Circles().some(([x, y, r]) => { const dx = Math.max(x0 - m - x, 0, x - x1 - m) * A, dy = Math.max(y0 - m - y, 0, y - y1 - m); return dx * dx + dy * dy < r * r; });
      slab.cap.uniforms.uOn.value = any ? 1 : 0;
      return any;
    },
    tex(t) { slab.cap.uniforms.tFrost.value = t; renderer.getDrawingBufferSize(slab.cap.uniforms.uRes.value); },
  };
  void ndc;
  bg.hooks.resize = () => { readRect(); setPhysDims(); };
  const ro = new ResizeObserver(() => { readRect(); setPhysDims(); }); ro.observe(passEl);
  bg.hooks.tick.push((dt) => {
    placeRig(dt);
    if (items.dumplings && (items.dumplings.dropping || !items.dumplings.settled)) world.step(1 / 120, dt, 6);
    stepDrink(dt); stepDumplings(dt); syncDumplings(); stepReceipt(dt);
    slab.mesh.visible = visible;
    res.visible = visible;
  });

  // ---------- snapshot for the wall (rendered into the corner of the main canvas, copied out, then the next frame repaints)
  const snapCam = new THREE.PerspectiveCamera(bg.three.FOV, 1, .01, 50); snapCam.layers.set(4);
  const snapshot = (state, { width = 320, aspect = 520 / 340 } = {}) => {
    const g = new THREE.Group(), disposers = [];
    const fy = -aspect / 2;
    if (state.drink) { const gl = B.glass(state.drink); const r0 = glassRest(); gl.group.position.set(r0.x, fy, r0.z); g.add(gl.group); disposers.push(gl.dispose); }
    if (state.dumplings) {
      const n = clamp(state.dumplings.count | 0 || 3, 1, 6), cs = state.dumplings.coatings?.length ? state.dumplings.coatings : ['rosegold'];
      const tf = state.dumplingTf?.length === n ? state.dumplingTf : restLayout(n, hash(cs.join()) + n);
      const dy = fy - floorY();
      tf.forEach((t, i) => { const m = B.dumpling(cs[i % cs.length]); m.position.set(t.p[0], t.p[1] + dy, t.p[2]); m.quaternion.fromArray(t.q); g.add(m); const sh = B.shadow(S * 2.6, S * 2.2, .55); sh.position.set(t.p[0], fy + .001, t.p[2]); g.add(sh); disposers.push(() => sh.material.dispose()); });
    }
    if (state.karaoke) { const r = B.receipt(state.karaoke, copy.receipt); r.shape(DIM.receipt.L, .9, 0); r.mesh.position.set(DIM.receipt.x, fy, 0); g.add(r.mesh); disposers.push(r.dispose); }
    g.traverse((x) => x.layers.set(4)); g.position.set(0, -60, 0); scene.add(g); g.updateMatrixWorld(true);
    const rx0 = REGION.x0, rx1 = REGION.x1, ry1 = aspect / 2 + REGION.top, ry0 = -aspect / 2 - REGION.bottom;
    const rw = rx1 - rx0, rh = ry1 - ry0, asp = rw / rh;
    const d = 6; // far enough for a gentle perspective; framing solved for the pass plane (z = 0)
    snapCam.aspect = asp; snapCam.fov = 2 * Math.atan(rh / 2 / d) * 180 / Math.PI; snapCam.updateProjectionMatrix();
    snapCam.position.set((rx0 + rx1) / 2, -60 + (ry0 + ry1) / 2, d); snapCam.lookAt(snapCam.position.x, snapCam.position.y, 0); snapCam.updateMatrixWorld();
    const pr = renderer.getPixelRatio(), cw = canvas.width / pr, ch = canvas.height / pr;
    const vw = Math.min(width, cw), vh = Math.min(vw / asp, ch); const ww = vh * asp;
    const prevSc = renderer.getScissorTest();
    renderer.setRenderTarget(null); renderer.setViewport(0, 0, ww, vh); renderer.setScissor(0, 0, ww, vh); renderer.setScissorTest(true);
    renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, snapCam);
    const out = document.createElement('canvas'); out.width = Math.round(ww * pr); out.height = Math.round(vh * pr);
    out.getContext('2d').drawImage(canvas, 0, canvas.height - out.height, out.width, out.height, 0, 0, out.width, out.height);
    renderer.setScissorTest(prevSc); renderer.setViewport(0, 0, cw, ch); renderer.setScissor(0, 0, cw, ch);
    scene.remove(g); disposers.forEach((f) => f());
    bg.requestFrame(100);
    return out.toDataURL('image/png');
  };

  return {
    setDrink, setDumplings, setReceipt, clearItem, blast, shake, snapshot, dumplingTransforms,
    clearAll() { ['drink', 'dumplings', 'karaoke'].forEach(clearItem); },
    setVisible(v) { visible = v; bg.requestFrame(300); },
    get rect() { return rect; },
    _debug: { items, world, tilt },
  };
}
