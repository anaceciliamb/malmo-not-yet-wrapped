// Flow A ("Physical") copy of lab/pass/bg/bg.js. Additions: tactile object reactions (pick/react), a shared spark pool
// (foam, flecks, droplets), camera-truck set changes, a blast + swirl for MIX, and render hooks so the pass slab
// (frosted with a blurred copy of what's behind it) and the result props share this one three.js context.
// Pass background: v1 aurora rings + a few large, slow, beautifully lit v1 objects.
//
//   import mountBg, { GRADIENTS } from './bg.js';
//   const bg = await mountBg(el, { gradient: 'afterglow', objects: 'mix', density: .6, reduced });
//   bg.setGradient('acid', 1000)        // id or { colors:[4 hex], bg?, aurora? }, crossfades in ms
//   bg.setObjects('sajja')              // 'mix' | 'office' | 'sajja' | 'camping' | 'none'
//   bg.burst(clientX, clientY)          // celebration: chrome baubles burst from a viewport point
//   bg.focus(elOrRect)                  // calm zone (Element or DOMRect in viewport px); null clears
//   bg.setPointer(nx, ny)               // -1..1 (y up). Window pointer is tracked automatically unless { pointer:false }
//   bg.destroy()
//
// Layers (both transparent-stacked inside `container`): aurora canvas (WebGL1 shader, half res) + one three.js canvas.
// Objects live at three depths: back (small, sharp), mid (large, sharp), near (huge, soft focus via a blurred
// half-res pass). Homes are laid out around the focus rect so nothing parks on the pass.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// ------------------------------------------------------------------ gradients
// colors feed the aurora palette, the chrome's studio reflections, the rim lights and the bauble tints.
export const GRADIENTS = [
  { id: 'afterglow', name: 'Afterglow', colors: ['#ff3fd2', '#7b2cff', '#3d4bff', '#ff6ad5'], bg: '#07060d', aurora: { mode: 1, scale: 1.45, intensity: 1.2, spread: .3, speed: 1 } },
  { id: 'acid', name: 'Acid', colors: ['#c8ff3d', '#3df2ff', '#19e6b0', '#eaff5a'], bg: '#030a09', aurora: { mode: 0, scale: 1.05, intensity: 1.15, spread: .27, speed: 1 } },
  { id: 'brass', name: 'Brass', colors: ['#ffb31a', '#ff5a1f', '#ffd84a', '#ff2f5a'], bg: '#0c0705', aurora: { mode: 0, scale: 1.1, intensity: 1.2, spread: .27, speed: .9 } },
  { id: 'ice', name: 'Ice', colors: ['#3df2ff', '#7b5cff', '#3d7bff', '#b45cff'], bg: '#05060f', aurora: { mode: 1, scale: 1.2, intensity: 1.15, spread: .28, speed: 1 } },
  { id: 'lantern', name: 'Lantern', colors: ['#ff2a1f', '#ff9a1f', '#ff3d8a', '#ffc23d'], bg: '#120406', aurora: { mode: 1, scale: 1.35, intensity: 1.2, spread: .3, speed: .85 } },
  { id: 'silver', name: 'Silver', colors: ['#eef0ff', '#8a91a8', '#cfd5ea', '#5d637a'], bg: '#070709', aurora: { mode: 1, scale: 1.25, intensity: .8, spread: .3, speed: .8 } },
  { id: 'wrapped', name: 'Wrapped', colors: ['#c8ff3d', '#3df2ff', '#7b2cff', '#ff4fd8'], bg: '#07060d', aurora: { mode: 0, scale: 1, intensity: 1, spread: .25, speed: 1 } },
  { id: 'karaoke', name: 'Karaoke', colors: ['#ff2fd0', '#3d5bff', '#9b5cff', '#3df2ff'], bg: '#07061a', aurora: { mode: 1, scale: 1.1, intensity: 1.1, spread: .27, speed: 1.1 } },
];
const AUR_DEFAULT = { mode: 0, scale: 1.1, intensity: 1, spread: .26, speed: 1 };

// ------------------------------------------------------------------ object sets
// [kind, depth class, screen radius as a fraction of half the viewport height, opts]. Ordered by priority:
// density trims from the end. 'near' = soft focus, close to camera.
const SETS = {
  mix: [
    ['bottle', 'mid', .44], ['disco', 'back', .3, { top: 1 }], ['bubble', 'near', .62], ['lantern', 'mid', .3, { top: 1 }],
    ['dumpling', 'mid', .27], ['mic', 'mid', .4], ['bauble', 'back', .26, { c: 0 }], ['coupe', 'mid', .34],
    ['bugle', 'mid', .36], ['bauble', 'near', .5, { c: 2 }], ['lantern', 'back', .22, { top: 1 }], ['dumpling', 'back', .17], ['bubble', 'mid', .2],
  ],
  office: [
    ['bottle', 'mid', .46], ['coupe', 'mid', .32], ['disco', 'back', .3, { top: 1 }], ['bubble', 'near', .62], ['bugle', 'mid', .34],
    ['bauble', 'back', .22, { c: 0 }], ['bauble', 'near', .5, { c: 2 }], ['bauble', 'mid', .2, { c: 1 }], ['bubble', 'mid', .22], ['bauble', 'back', .18, { c: 3 }],
  ],
  sajja: [
    ['lantern', 'mid', .34, { top: 1 }], ['dumpling', 'mid', .3], ['lantern', 'back', .26, { top: 1 }], ['dumpling', 'near', .58],
    ['dumpling', 'back', .2], ['lantern', 'mid', .26, { top: 1 }], ['bubble', 'mid', .2], ['dumpling', 'mid', .2], ['lantern', 'back', .2, { top: 1 }],
  ],
  camping: [
    ['mic', 'mid', .44], ['disco', 'mid', .32, { top: 1 }], ['bubble', 'near', .62], ['disco', 'back', .22, { top: 1 }],
    ['mic', 'back', .26], ['bauble', 'near', .5, { c: 0 }], ['bubble', 'mid', .22], ['bauble', 'back', .2, { c: 2 }], ['disco', 'back', .16, { top: 1 }],
  ],
  none: [],
};
const FLY = { mix: ['bubble', 'bauble', 'dumpling', 'disco'], office: ['bubble', 'bauble'], sajja: ['dumpling', 'bubble'], camping: ['bubble', 'disco', 'bauble'], none: [] };
const DEPTH = { back: [-7.5, -4.5], mid: [-3.4, -2.3], near: [5.2, 6.4] }; // sharp objects stay behind the pass slab (it frosts them)
const CAM_Z = 12, FOV = 35;

// ------------------------------------------------------------------ utils
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeIO = (t) => { t = clamp(t, 0, 1); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const hex3 = (s) => { const v = parseInt(String(s).replace('#', ''), 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };
const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const R = (a, b) => a + Math.random() * (b - a);
const resolveGradient = (g) => {
  if (g && typeof g === 'object') return { id: g.id || 'custom', name: g.name || 'Custom', colors: g.colors.slice(0, 4), bg: g.bg || '#07060d', aurora: { ...AUR_DEFAULT, ...(g.aurora || {}) } };
  const f = GRADIENTS.find((x) => x.id === g) || GRADIENTS[0];
  return { ...f, aurora: { ...AUR_DEFAULT, ...f.aurora } };
};

// ================================================================== aurora (adapted from site/js/aurora.js)
// Changes vs v1: sized to its container, mode crossfades continuously, the centred bloom follows the focus rect,
// timed crossfades (ms) instead of a fixed ease, and a burst pulse.
const A_VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const A_FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uT; uniform vec3 uC[4]; uniform vec3 uBg;
uniform float uInt; uniform float uScale; uniform vec2 uFocus; uniform float uSpread; uniform vec2 uPtr; uniform float uMode; uniform vec2 uCenter;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p*=2.03;a*=.5;}return v;}
vec3 pal(float t){t=fract(t)*4.;
  vec3 c=mix(uC[0],uC[1],smoothstep(0.,1.,t));
  c=mix(c,uC[2],smoothstep(1.,2.,t)); c=mix(c,uC[3],smoothstep(2.,3.,t)); c=mix(c,uC[0],smoothstep(3.,4.,t)); return c;}
vec3 rings(vec2 uv,vec2 c,float t,float off){
  vec2 q=(uv-c)*vec2(1.,1.25)/uScale;
  float w=fbm(q*1.3+vec2(t*.07,-t*.05));
  float d=length(q)+.28*w+off;
  float band=.5+.5*sin(d*9.-t*.9);
  band=pow(band,2.2);
  float fall=exp(-max(d-uSpread,0.)*2.6)*smoothstep(.0,.35,d);
  return pal(d*.55-t*.05+w*.4)*band*fall;
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y;
  float t=uT;
  vec2 fa0=vec2(uFocus.x,.5+uFocus.y)+uPtr*.04, fb=vec2(-uFocus.x,-.5-uFocus.y)-uPtr*.04;
  vec2 fa=mix(fa0,uCenter+uPtr*.05,uMode);
  vec3 col=vec3(0.);
  for(int k=0;k<3;k++){ float o=float(k-1)*.018;
    vec3 r=rings(uv,fa,t,o)+rings(uv,fb,t+3.,o)*(1.-uMode);
    col[k]+= (k==0?r.r:(k==1?r.g:r.b)); }
  col*=uInt;
  float vig=smoothstep(1.25,.2,length(uv*vec2(.8,1.)));
  col=uBg+col*(.55+.45*vig);
  col+= (h(gl_FragCoord.xy+fract(t))-.5)*.025;
  gl_FragColor=vec4(col,1.);
}`;

class Aurora {
  constructor(canvas, reduced) {
    this.c = canvas; this.reduced = reduced; this.pulse = 0;
    const gl = this.gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
    const pr = this.pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, A_VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, A_FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
    const b = this.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; ['uRes', 'uT', 'uC', 'uBg', 'uInt', 'uScale', 'uFocus', 'uSpread', 'uPtr', 'uMode', 'uCenter'].forEach((k) => (this.u[k] = gl.getUniformLocation(pr, k)));
    this.time = 20 + Math.random() * 60;
    this.center = [0, 0]; this.centerT = [0, 0];
  }
  static state(g) { const a = g.aurora; return { col: g.colors.flatMap(hex3), bg: hex3(g.bg), intensity: a.intensity, speed: a.speed, scale: a.scale, spread: a.spread, mode: a.mode, focus: [...(a.focus || [0, 0])] }; }
  set(g, ms) {
    const to = Aurora.state(g);
    if (!this.cur || ms <= 0) { this.cur = to; this.from = null; this.to = to; return; }
    this.from = JSON.parse(JSON.stringify(this.cur)); this.to = to; this.t0 = performance.now(); this.dur = ms;
  }
  get busy() { return !!this.from; }
  resize(w, h) {
    if (!this.gl) return;
    const s = Math.min(devicePixelRatio || 1, 1.5) * .5; // half res: it's a blur anyway
    this.c.width = Math.max(2, Math.round(w * s)); this.c.height = Math.max(2, Math.round(h * s));
    this.gl.viewport(0, 0, this.c.width, this.c.height);
  }
  frame(now, dt, ptr) {
    const gl = this.gl; if (!gl || !this.cur) return;
    if (this.from) {
      const k = easeIO((now - this.t0) / this.dur), f = this.from, t = this.to, c = this.cur;
      c.col = f.col.map((v, i) => lerp(v, t.col[i], k)); c.bg = f.bg.map((v, i) => lerp(v, t.bg[i], k));
      for (const key of ['intensity', 'speed', 'scale', 'spread', 'mode']) c[key] = lerp(f[key], t[key], k);
      c.focus = f.focus.map((v, i) => lerp(v, t.focus[i], k));
      if (k >= 1) this.from = null;
    }
    const kc = 1 - Math.exp(-dt / 600);
    this.center[0] = lerp(this.center[0], this.centerT[0], kc); this.center[1] = lerp(this.center[1], this.centerT[1], kc);
    this.pulse *= Math.exp(-dt / 900);
    const c = this.cur;
    this.time += (dt / 1000) * c.speed * (1 + this.pulse * 1.5) * (this.reduced ? 0 : 1);
    gl.useProgram(this.pr);
    gl.uniform2f(this.u.uRes, this.c.width, this.c.height);
    gl.uniform1f(this.u.uT, this.time);
    gl.uniform3fv(this.u.uC, c.col); gl.uniform3fv(this.u.uBg, c.bg);
    gl.uniform1f(this.u.uInt, c.intensity * (1 + this.pulse * .6)); gl.uniform1f(this.u.uScale, c.scale * (1 + this.pulse * .12) * clamp(.55 + .45 * (this.c.width / this.c.height) / 1.2, .72, 1)); // portrait: tighter bloom
    gl.uniform2f(this.u.uFocus, c.focus[0], c.focus[1]); gl.uniform1f(this.u.uSpread, c.spread);
    gl.uniform2f(this.u.uPtr, ptr.x, ptr.y); gl.uniform1f(this.u.uMode, c.mode);
    gl.uniform2f(this.u.uCenter, this.center[0], this.center[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  destroy() { const gl = this.gl; if (!gl) return; gl.deleteProgram(this.pr); gl.deleteBuffer(this.buf); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}

// ================================================================== 3D: materials + geometry lifted from v1 chapters
const V2 = (x, y) => new THREE.Vector2(x, y);
const chromeMat = (col = '#ffffff', o = {}) => new THREE.MeshPhysicalMaterial({   // office.js chrome()
  color: col, metalness: 1, roughness: .1, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 820],
  clearcoat: 1, clearcoatRoughness: .06, envMapIntensity: 1.5, ...o,
});
const canvasTex = (w, h, draw, srgb = true) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};

function makeLibrary() {
  const own = [];               // shared geometry/textures, disposed on destroy
  const K = (x) => { own.push(x); return x; };
  const geo = {};
  const lazy = (k, f) => () => (geo[k] ||= K(f()));

  // --- office: bauble
  const bauble = lazy('bauble', () => new THREE.SphereGeometry(1, 64, 40));
  const capG = lazy('cap', () => new THREE.CylinderGeometry(.09, .1, .12, 20));
  const loopG = lazy('loop', () => new THREE.TorusGeometry(.06, .016, 10, 24));
  // --- office: bottle / foil / coupe
  const bottleG = lazy('bottle', () => new THREE.LatheGeometry([[0, 0], [.5, 0], [.56, .03], [.58, .12], [.58, 1.85], [.56, 2.02], [.46, 2.3], [.3, 2.6], [.21, 2.82], [.19, 3.22], [.225, 3.27], [.225, 3.38], [.19, 3.42], [0, 3.42]].map(([x, y]) => V2(x, y)), 72));
  const foilG = lazy('foil', () => new THREE.LatheGeometry([[.33, 2.52], [.25, 2.72], [.205, 2.86], [.202, 3.24], [.235, 3.28], [.235, 3.4], [.2, 3.44]].map(([x, y]) => V2(x, y)), 64));
  const coupeG = lazy('coupe', () => new THREE.LatheGeometry([[.001, 0], [.55, 0], [.56, .035], [.14, .08], [.06, .22], [.045, .95], [.07, 1.06], [.18, 1.1], [.45, 1.16], [.68, 1.28], [.8, 1.42], [.84, 1.52], [.83, 1.54], [.79, 1.45], [.66, 1.32], [.44, 1.2], [.2, 1.15], [.001, 1.14]].map(([x, y]) => V2(x, y)), 72));
  const labelTex = lazy('labelTex', () => canvasTex(1024, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f6f1ea'); gr.addColorStop(1, '#e7ddcb');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c89a3a'; g.fillRect(0, 18, w, 6); g.fillRect(0, h - 24, w, 6);
    g.fillStyle = '#16120a'; const cx = w * .75, cy = h / 2, r = 52;   // four-point star, the site's ✦
    g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * .28 : r; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.fill();
  }));
  // --- office: bugle
  const BUGLE = [[-1.22, 0, 0], [.7, 0, .02], [1.04, .05, .05], [1.16, .2, .06], [1.02, .36, .05], [.62, .4, .04], [-.8, .4, .04], [-1.13, .45, .03], [-1.24, .6, .02], [-1.1, .76, .01], [-.76, .8, 0], [.32, .8, 0]];
  const bPath = new THREE.CatmullRomCurve3(BUGLE.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', .5);
  const bugleTube = lazy('bugleTube', () => new THREE.TubeGeometry(bPath, 220, .046, 16, false));
  const bellG = lazy('bell', () => { const pts = []; for (let i = 0; i <= 28; i++) { const y = (i / 28) * .9; pts.push(V2(.046 + .38 * Math.pow(y / .9, 3.4), y)); } return new THREE.LatheGeometry(pts, 56); });
  const bellRimG = lazy('bellRim', () => new THREE.TorusGeometry(.426, .02, 10, 56));
  const mouthG = lazy('mouth', () => new THREE.LatheGeometry([[.046, 0], [.05, .14], [.062, .2], [.09, .25], [.095, .27], [.07, .275], [.04, .26]].map(([x, y]) => V2(x, y)), 32));
  const ferruleG = lazy('ferrule', () => new THREE.TorusGeometry(.058, .016, 8, 24));
  const cordG = lazy('cord', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-.7, -.02, .05], [-.45, -.32, .1], [-.1, -.42, .12], [.3, -.3, .1], [.55, -.02, .05]].map((p) => new THREE.Vector3(...p))), 60, .018, 8, false));
  // --- sajja: xiaolongbao
  const dumplingG = lazy('dumpling', () => {
    let g = new THREE.SphereGeometry(1, 96, 64);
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
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g = mergeVertices(g, 1e-4); g.computeVertexNormals(); g.translate(0, -.12, 0);
    return g;
  });
  // --- sajja: lantern
  const lanternG = lazy('lantern', () => {
    const pts = []; const N = 48;
    for (let i = 0; i <= N; i++) { const y = -.6 + 1.2 * (i / N), yn = y / .66; pts.push(V2(Math.max(.6 * Math.sqrt(Math.max(0, 1 - yn * yn)), .2), y)); }
    let g = new THREE.LatheGeometry(pts, 80);
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const rib = 1 - .035 * Math.pow(Math.abs(Math.cos((v.y / .6) * Math.PI * 4.5)), 6); p.setXYZ(i, v.x * rib, v.y, v.z * rib); }
    g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-4); g.computeVertexNormals(); return g;
  });
  const lCapG = lazy('lcap', () => new THREE.CylinderGeometry(.22, .25, .09, 32));
  const lHookG = lazy('lhook', () => new THREE.TorusGeometry(.06, .015, 8, 20));
  const lTassG = lazy('ltass', () => new THREE.CylinderGeometry(.025, .1, .42, 16, 1, true));
  const lTassStrG = lazy('ltstr', () => new THREE.CylinderGeometry(.012, .012, .22, 6));
  const wireG = lazy('wire', () => { const g = new THREE.CylinderGeometry(.008, .008, 1, 5); g.translate(0, .5, 0); return g; });
  const haloTex = lazy('halo', () => canvasTex(128, 128, (x) => {
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    [[0, 1], [.12, .62], [.3, .26], [.5, .09], [.75, .02], [1, 0]].forEach(([o, al]) => gr.addColorStop(o, `rgba(255,255,255,${al})`));
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  }));
  // --- camping: mic + disco
  const micBodyG = lazy('mic', () => new THREE.LatheGeometry([[0, -2.2], [.17, -2.2], [.2, -2.14], [.22, -1.6], [.26, -.6], [.31, .05], [.36, .2], [.41, .32], [.43, .38], [.36, .41], [0, .41]].map(([x, y]) => V2(x, y)), 72));
  const grilleG = lazy('grille', () => new THREE.SphereGeometry(.62, 64, 40));
  const coreG = lazy('core', () => new THREE.SphereGeometry(.57, 40, 28));
  const bandG = lazy('band', () => new THREE.TorusGeometry(.625, .04, 16, 80));
  const collarG = lazy('collar', () => new THREE.TorusGeometry(.42, .045, 16, 64));
  const grilleTex = lazy('grilleTex', () => {
    const t = canvasTex(64, 64, (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 9;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h);
      g.moveTo(-w / 2, h / 2); g.lineTo(w / 2, h * 1.5); g.moveTo(w / 2, -h / 2); g.lineTo(w * 1.5, h / 2);
      g.moveTo(w / 2, -h / 2); g.lineTo(-w / 2, h / 2); g.moveTo(w * 1.5, h / 2); g.lineTo(w / 2, h * 1.5); g.stroke();
    }, false);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 13); return t;
  });
  const hatConeG = lazy('hatCone', () => new THREE.ConeGeometry(.5, 1.05, 48, 1, true));
  const hatBrimG = lazy('hatBrim', () => new THREE.TorusGeometry(.5, .14, 20, 64));
  const hatPomG = lazy('hatPom', () => new THREE.SphereGeometry(.16, 24, 16));
  const discoG = lazy('disco', () => new THREE.SphereGeometry(1, 48, 28));
  const discoCapG = lazy('discoCap', () => new THREE.CylinderGeometry(.12, .16, .18, 24));
  const tileTex = lazy('tiles', () => canvasTex(1024, 512, (g, w, h) => {
    const cx = 48, cy = 28;
    for (let y = 0; y < cy; y++) for (let x = 0; x < cx; x++) { const v = 170 + Math.random() * 85; g.fillStyle = `rgb(${v | 0},${v | 0},${(v + 6) | 0})`; g.fillRect(x * w / cx, y * h / cy, w / cx, h / cy); }
    g.strokeStyle = '#151018'; g.lineWidth = 4; g.beginPath();
    for (let x = 0; x <= cx; x++) { g.moveTo(x * w / cx, 0); g.lineTo(x * w / cx, h); }
    for (let y = 0; y <= cy; y++) { g.moveTo(0, y * h / cy); g.lineTo(w, y * h / cy); }
    g.stroke();
  }));
  const fleckTex = lazy('fleck', () => canvasTex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  }));
  const bubbleG = lazy('bubble', () => new THREE.SphereGeometry(1, 64, 48));

  // soap film (office.js dive bubble)
  const bubbleMat = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { uT: { value: Math.random() * 10 }, uA: { value: 1 }, uWob: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float uWob; uniform float uT;
      void main(){ vec3 q = position * (1. + uWob * (sin(position.y*5.+uT*9.)*.6 + sin(position.x*4.-uT*11.)*.4));
        vec4 wp = modelMatrix * vec4(q,1.); vP = position; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float uT; uniform float uA; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      vec3 pal(float t){ return .5 + .5*cos(6.2831*(t + vec3(0.,.33,.67))); }
      void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vV)));
        float fr = pow(f, 2.2);
        float swirl = sin(vP.y*3. + uT*.8 + sin(vP.x*4. + uT)*1.2)*.5 + .5;
        vec3 c = pal(fr*1.4 + swirl*.35 + uT*.05) * (fr*1.3 + .06);
        c += vec3(1.) * pow(max(0., dot(reflect(-vV, vN), normalize(vec3(-.4,.7,.6)))), 40.) * .9;
        c *= uA; gl_FragColor = vec4(c, clamp(max(c.r, max(c.g, c.b)), 0., 1.)); }`,
  });
  // paper lantern (sajja.js)
  const LVERT = `varying vec3 vPos; varying vec3 vN; varying vec3 vV;
    void main(){ vPos=position; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;
  const LFRAG = `uniform vec3 uBase; uniform vec3 uHot; uniform float uGlow;
    varying vec3 vPos; varying vec3 vN; varying vec3 vV;
    float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
    void main(){
      float facing=clamp(dot(normalize(vN),normalize(vV)),0.,1.);
      float yy=vPos.y/0.6;
      float core=pow(facing,1.3)*(1.-yy*yy*.55);
      vec3 col=mix(uBase*.35,uBase,smoothstep(0.,.5,core));
      col=mix(col,uHot,smoothstep(.45,1.,core));
      col+=uHot*pow(core,5.)*.7;
      float rib=1.-smoothstep(0.,.05,abs(fract(yy*2.25+.5)-.5));
      col*=1.-rib*.45;
      float phi=atan(vPos.z,vPos.x);
      col*=1.-.08*(1.-smoothstep(.0,.15,abs(sin(phi*12.))));
      col*=.93+.07*h(floor(vPos*60.));
      col+=uBase*pow(1.-facing,3.)*.25;
      col*=uGlow;
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`;
  const LCOLS = [['#ff3b2f', '#ffcf7a'], ['#ff6a1f', '#ffe29a'], ['#0fbf8c', '#c9ffe9'], ['#ff4f7d', '#ffd1e0']];
  let lanternN = 0, micN = 0;

  // each builder returns { node, mats[], extras(node) adds unbounded bits (strings, halos) after normalisation, tint?(colors) }
  const B = {
    bauble(o) {
      const node = new THREE.Group(), m = chromeMat('#ffffff', { roughness: .07, iridescence: .45 }), capM = chromeMat('#ffc93d', { roughness: .25, iridescence: .3 });
      node.add(new THREE.Mesh(bauble(), m));
      const cap = new THREE.Mesh(capG(), capM); cap.position.y = 1.03; node.add(cap);
      const lp = new THREE.Mesh(loopG(), capM); lp.position.y = 1.13; node.add(lp);
      const ci = o.c ?? Math.floor(Math.random() * 4);
      return { node, mats: [m, capM], tint: (cols) => m.color.copy(cols[ci]) };
    },
    bubble() {
      const m = bubbleMat(), node = new THREE.Group(); node.add(new THREE.Mesh(bubbleG(), m));
      return { node, mats: [m], tick: (t) => { m.uniforms.uT.value = t; }, wob: (v) => { m.uniforms.uWob.value = v; } };
    },
    disco() {
      const node = new THREE.Group();
      const m = new THREE.MeshPhysicalMaterial({ map: tileTex(), metalness: 1, roughness: .06, flatShading: true, envMapIntensity: 1.7, iridescence: .5, iridescenceIOR: 1.6, iridescenceThicknessRange: [200, 700] });
      const capM = chromeMat('#ffffff', { roughness: .14 });
      node.add(new THREE.Mesh(discoG(), m));
      const cap = new THREE.Mesh(discoCapG(), capM); cap.position.y = 1.02; node.add(cap);
      const wireM = new THREE.MeshBasicMaterial({ color: '#4a4658' });
      const fm = new THREE.PointsMaterial({ size: .07, map: fleckTex(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .85 });
      return {
        node, mats: [m, capM, wireM, fm],
        extras(n) {
          const w = new THREE.Mesh(wireG(), wireM); w.position.y = 1.1; w.scale.y = 40; w.userData.noPick = true; n.add(w);
          const FN = 34, fp = new Float32Array(FN * 3), fc = new Float32Array(FN * 3), fg = new THREE.BufferGeometry();
          for (let k = 0; k < FN; k++) {
            const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = 1.25 + Math.random() * 1.6, s = Math.sqrt(1 - u * u);
            fp.set([Math.cos(th) * s * r, u * r * .8, Math.sin(th) * s * r], k * 3); fc.set([1, 1, 1], k * 3);
          }
          fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
          const pts = new THREE.Points(fg, fm); pts.userData.noPick = true; n.add(pts); this.fleckGeo = fg; this.flecks = fc;
        },
        tint(cols) { if (!this.flecks) return; const fc = this.flecks; for (let k = 0; k < fc.length / 3; k++) { const c = k % 3 ? cols[k % 4] : { r: 1, g: 1, b: 1 }; fc[k * 3] = c.r; fc[k * 3 + 1] = c.g; fc[k * 3 + 2] = c.b; } this.fleckGeo.attributes.color.needsUpdate = true; },
        dispose() { this.fleckGeo?.dispose(); },
      };
    },
    bottle() {
      const node = new THREE.Group();
      const glass = chromeMat('#eafff0', { roughness: .06 }), foilM = chromeMat('#ffc93d', { roughness: .28, iridescence: .5 });
      const labelM = new THREE.MeshStandardMaterial({ map: labelTex(), roughness: .45, metalness: .1, envMapIntensity: .6 });
      const corkM = new THREE.MeshStandardMaterial({ color: '#d6a466', roughness: .75, metalness: 0 });
      node.add(new THREE.Mesh(bottleG(), glass), new THREE.Mesh(foilG(), foilM));
      const labelGeo = new THREE.CylinderGeometry(.587, .587, .78, 72, 1, true);
      const label = new THREE.Mesh(labelGeo, labelM); label.position.y = 1.05; label.rotation.y = Math.PI; node.add(label);
      const cork = new THREE.Group(); cork.position.y = 3.38;
      const corkGeos = [new THREE.CylinderGeometry(.17, .16, .26, 28), new THREE.SphereGeometry(.235, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.CylinderGeometry(.235, .235, .05, 28)];
      const a = new THREE.Mesh(corkGeos[0], corkM); a.position.y = .13;
      const b = new THREE.Mesh(corkGeos[1], corkM); b.scale.y = .75; b.position.y = .24;
      const c = new THREE.Mesh(corkGeos[2], foilM); c.position.y = .25;
      cork.add(a, b, c); node.add(cork);
      return { node, mats: [glass, foilM, labelM, corkM], cork, corkY: 3.38, neckY: 3.42, dispose: () => { labelGeo.dispose(); corkGeos.forEach((g) => g.dispose()); } };
    },
    coupe() {
      const node = new THREE.Group();
      const m = chromeMat('#e8fbff', { side: THREE.DoubleSide });
      const liq = new THREE.MeshPhysicalMaterial({ color: '#ffc93d', emissive: '#ffc93d', emissiveIntensity: .35, roughness: .15, metalness: .3, iridescence: .6, envMapIntensity: 1 });
      node.add(new THREE.Mesh(coupeG(), m));
      const lg = new THREE.CircleGeometry(.72, 48), l = new THREE.Mesh(lg, liq); l.rotation.x = -Math.PI / 2; l.position.y = 1.38; node.add(l);
      return { node, mats: [m, liq], dispose: () => lg.dispose() };
    },
    bugle() {
      const node = new THREE.Group();
      const brass = new THREE.MeshPhysicalMaterial({ color: '#e9b450', metalness: 1, roughness: .2, clearcoat: 1, clearcoatRoughness: .1, iridescence: .35, iridescenceIOR: 1.5, iridescenceThicknessRange: [200, 520], envMapIntensity: 1.7 });
      const brass2 = brass.clone(); brass2.side = THREE.DoubleSide;
      const cordM = new THREE.MeshStandardMaterial({ color: '#ff7a3d', roughness: .55, metalness: .1, envMapIntensity: .8 });
      const skirtM = new THREE.MeshStandardMaterial({ color: '#ff7a3d', roughness: .8, side: THREE.DoubleSide });
      node.add(new THREE.Mesh(bugleTube(), brass));
      const bell = new THREE.Mesh(bellG(), brass2); bell.rotation.z = -Math.PI / 2; bell.position.set(.3, .8, 0); node.add(bell);
      const rim = new THREE.Mesh(bellRimG(), brass); rim.rotation.y = Math.PI / 2; rim.position.set(1.2, .8, 0); node.add(rim);
      const mouth = new THREE.Mesh(mouthG(), brass2); mouth.rotation.z = Math.PI / 2; mouth.position.set(-1.22, 0, 0); node.add(mouth);
      [.12, .42, .62, .88].forEach((u) => { const f = new THREE.Mesh(ferruleG(), brass); f.position.copy(bPath.getPointAt(u)); f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), bPath.getTangentAt(u)); node.add(f); });
      node.add(new THREE.Mesh(cordG(), cordM));
      const tg = [new THREE.SphereGeometry(.05, 14, 10), new THREE.ConeGeometry(.075, .26, 18, 1, true)];
      const tassel = new THREE.Group(); tassel.position.set(-.1, -.42, .12);
      const skirt = new THREE.Mesh(tg[1], skirtM); skirt.position.y = -.16; tassel.add(new THREE.Mesh(tg[0], cordM), skirt); node.add(tassel);
      return { node, mats: [brass, brass2, cordM, skirtM], dispose: () => tg.forEach((g) => g.dispose()) };
    },
    lantern() {
      const [base, hot] = LCOLS[lanternN++ % LCOLS.length];
      const node = new THREE.Group();
      const m = new THREE.ShaderMaterial({ vertexShader: LVERT, fragmentShader: LFRAG, uniforms: { uBase: { value: new THREE.Color(base) }, uHot: { value: new THREE.Color(hot) }, uGlow: { value: 1.05 } } });
      const gold = new THREE.MeshPhysicalMaterial({ color: '#e8b04a', metalness: 1, roughness: .3, clearcoat: .6, envMapIntensity: 1.3 });
      const tasselM = new THREE.MeshStandardMaterial({ color: '#ff3b2f', emissive: '#7a0a05', roughness: .8 });
      const strM = new THREE.MeshBasicMaterial({ color: '#5a2a1a' });
      const haloM = new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(hot).lerp(new THREE.Color(base), .5).multiplyScalar(.55), transparent: true, depthWrite: false, toneMapped: false,
        blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); // pure additive glow, leaves canvas alpha alone
      node.add(new THREE.Mesh(lanternG(), m));
      const capT = new THREE.Mesh(lCapG(), gold); capT.position.y = .63;
      const capB = new THREE.Mesh(lCapG(), gold); capB.position.y = -.63; capB.rotation.x = Math.PI;
      const hook = new THREE.Mesh(lHookG(), gold); hook.position.y = .72;
      const ts = new THREE.Mesh(lTassStrG(), tasselM); ts.position.y = -.78;
      const tf = new THREE.Mesh(lTassG(), tasselM); tf.position.y = -1.08;
      node.add(capT, capB, hook, ts, tf);
      return {
        node, mats: [m, gold, tasselM, strM, haloM], glow: m,
        extras(n) {
          const w = new THREE.Mesh(wireG(), strM); w.position.y = .76; w.scale.y = 40; w.userData.noPick = true; n.add(w);
          const halo = new THREE.Sprite(haloM); halo.scale.setScalar(3.4); halo.userData.noPick = true; n.add(halo); this.halo = haloM; this.haloBase = haloM.color.clone();
        },
      };
    },
    dumpling(o) {
      const node = new THREE.Group();
      const m = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 1, roughness: .17, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [140, 720], clearcoat: .6, clearcoatRoughness: .12, envMapIntensity: 1.5 });
      node.add(new THREE.Mesh(dumplingG(), m));
      const ci = o.c ?? Math.floor(Math.random() * 4), white = new THREE.Color('#ffffff');
      return { node, mats: [m], tint: (cols) => m.color.copy(cols[ci]).lerp(white, .62) };
    },
    mic() {
      const node = new THREE.Group();
      const chrome = chromeMat('#ffffff', { roughness: .14, clearcoatRoughness: .08, envMapIntensity: 1.4 });
      const grilleM = chrome.clone(); grilleM.alphaMap = grilleTex(); grilleM.alphaTest = .5; grilleM.side = THREE.DoubleSide; grilleM.roughness = .25;
      const coreM = new THREE.MeshStandardMaterial({ color: 0x0c0718, roughness: .5, metalness: .4 });
      const btnM = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .4, emissive: new THREE.Color('#3df2ff'), emissiveIntensity: .6 });
      node.add(new THREE.Mesh(micBodyG(), chrome));
      const grille = new THREE.Mesh(grilleG(), grilleM); grille.position.y = .95; node.add(grille);
      const core = new THREE.Mesh(coreG(), coreM); core.position.y = .95; node.add(core);
      const band = new THREE.Mesh(bandG(), chrome); band.position.y = .95; band.rotation.x = Math.PI / 2; node.add(band);
      const collar = new THREE.Mesh(collarG(), chrome); collar.position.y = .39; collar.rotation.x = Math.PI / 2; node.add(collar);
      const bg = new THREE.BoxGeometry(.09, .28, .05), btn = new THREE.Mesh(bg, btnM); btn.position.set(0, -.55, .29); btn.rotation.x = -.05; node.add(btn);
      const mats = [chrome, grilleM, coreM, btnM];
      if (micN++ % 2 === 0) { // santa hat from the invite, on every other mic
        const velvet = new THREE.MeshPhysicalMaterial({ color: 0xd0123a, roughness: .75, sheen: 1, sheenColor: new THREE.Color('#ff7aa0'), sheenRoughness: .4 });
        const fluff = new THREE.MeshPhysicalMaterial({ color: 0xf6f1ea, roughness: 1, sheen: 1, sheenColor: new THREE.Color('#ffffff') });
        const hat = new THREE.Group(); hat.position.set(.04, 1.42, 0); hat.rotation.set(.1, 0, -.32);
        const cone = new THREE.Mesh(hatConeG(), velvet); cone.position.y = .5;
        const brim = new THREE.Mesh(hatBrimG(), fluff); brim.rotation.x = Math.PI / 2;
        const pom = new THREE.Mesh(hatPomG(), fluff); pom.position.y = 1.06;
        hat.add(cone, brim, pom); node.add(hat); mats.push(velvet, fluff);
      }
      return { node, mats, dispose: () => bg.dispose() };
    },
  };
  return { B, dispose: () => own.forEach((x) => x.dispose()) };
}

// resting orientation + motion personality per kind
const POSE = {
  bauble: () => ({ e: [R(-.2, .2), R(0, 6), R(-.25, .25)], spin: R(.1, .18), sway: .12 }),
  bubble: () => ({ e: [0, 0, 0], spin: .05, sway: 0 }),
  disco: () => ({ e: [.08, R(0, 6), .04], spin: .22, sway: .04 }),
  bottle: () => ({ e: [.18, R(0, 6), (Math.random() < .5 ? -1 : 1) * R(.25, .4)], spin: .12, sway: .08 }),
  coupe: () => ({ e: [.3, 0, R(-.25, .25)], spin: .1, sway: .08 }),
  bugle: () => ({ e: [R(.2, .5), R(-.6, .6), R(-.2, .25)], spin: .07, sway: .14 }),
  lantern: () => ({ e: [0, R(0, 6), 0], spin: .08, sway: .06 }),
  dumpling: () => ({ e: [R(.25, .55), R(0, 6), R(-.25, .25)], spin: .1, sway: .12 }),
  mic: () => ({ e: [.25, R(-.4, .4), (Math.random() < .5 ? -1 : 1) * R(.35, .55)], spin: .12, sway: .1 }),
};

// ================================================================== soft-focus pass shaders
const Q_VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const BLUR_FRAG = `uniform sampler2D tMap; uniform vec2 uStep; varying vec2 vUv;
  void main(){ vec4 s=texture2D(tMap,vUv)*.1964825501511404;
    s+=(texture2D(tMap,vUv+uStep*1.411764705882353)+texture2D(tMap,vUv-uStep*1.411764705882353))*.2969069646728344;
    s+=(texture2D(tMap,vUv+uStep*3.2941176470588234)+texture2D(tMap,vUv-uStep*3.2941176470588234))*.09447039785044732;
    s+=(texture2D(tMap,vUv+uStep*5.176470588235294)+texture2D(tMap,vUv-uStep*5.176470588235294))*.010381362401148057;
    gl_FragColor=s; }`;
const COMP_FRAG = `uniform sampler2D tMap; uniform float uOp; varying vec2 vUv;
  void main(){ vec4 c=texture2D(tMap,vUv); float a=clamp(c.a,0.,1.);
    gl_FragColor=vec4(a>.0001?c.rgb/max(c.a,.0001):vec3(0.),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor=vec4(gl_FragColor.rgb*a*uOp,a*uOp); }`;

// ================================================================== mount
export default async function mountBg(container, opts = {}) {
  const reduced = opts.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  let density = clamp(opts.density ?? .6, 0, 1);
  let setName = opts.objects || 'mix';
  let grad = resolveGradient(opts.gradient || 'afterglow');

  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  const root = document.createElement('div');
  root.className = 'pbg'; root.setAttribute('aria-hidden', 'true');
  Object.assign(root.style, { position: 'absolute', inset: '0', overflow: 'hidden', pointerEvents: 'none', background: grad.bg, transition: 'background-color 1s' });
  const aCan = document.createElement('canvas'), tCan = document.createElement('canvas');
  for (const c of [aCan, tCan]) { Object.assign(c.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block' }); root.appendChild(c); }
  if (opts.threeParent) { opts.threeParent.appendChild(tCan); tCan.setAttribute('aria-hidden', 'true'); } // lets the DOM pass glass sit between aurora and objects
  container.prepend(root);
  const snd = (name, arg) => opts.sound?.play?.(name, arg);

  let W = Math.max(1, container.clientWidth), H = Math.max(1, container.clientHeight);
  const aurora = new Aurora(aCan, reduced); aurora.set(grad, 0); aurora.resize(W, H);

  // ---------- three
  const renderer = new THREE.WebGLRenderer({ canvas: tCan, alpha: true, antialias: true, powerPreference: 'high-performance' });
  const DPR = () => Math.min(devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(DPR()); renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0); renderer.autoClear = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, W / H, .1, 80); camera.position.set(0, 0, CAM_Z);
  const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const halfH = (z) => (CAM_Z - z) * TAN;

  // neon studio env (office.js): dark dome + softboxes in the gradient's colours -> chrome reads dark with coloured streaks
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new THREE.Scene();
  const domeGeo = new THREE.SphereGeometry(20, 32, 16), domeMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  room.add(new THREE.Mesh(domeGeo, domeMat));
  const panelGeo = new THREE.BoxGeometry(1, 1, 1);
  // [colour index or hex, position, scale, intensity]
  const PANELS = [[0, [-8, 1, -1], [.3, 14, 9], 2.2], [2, [8, 2, 1], [.3, 12, 8], 2.2], [3, [0, -8, 2], [16, .3, 8], 2], [1, [1, 8, -3], [10, .3, 7], 2.2],
    [-12, [-2, 0, 9], [10, 9, .3], 1.8], [-30, [4, -1, -9], [9, 10, .3], 1.6], ['#ffffff', [0, 7, 7], [6, .3, 2], 3], ['#ffffff', [-6, 5, 3], [.3, 2, 4], 3], [-40, [-6, -5, 6], [5, 5, .3], 1.6]];
  const panels = PANELS.map(([ci, p, s, k]) => {
    const m = new THREE.MeshBasicMaterial(); const b = new THREE.Mesh(panelGeo, m); b.position.set(...p); b.scale.set(...s); b.lookAt(0, 0, 0); room.add(b);
    return { m, ci, k };
  });
  let envRT = null;
  const cols = [0, 1, 2, 3].map(() => new THREE.Color()), colFrom = cols.map((c) => c.clone()), colTo = cols.map((c) => c.clone());
  const tmpC = new THREE.Color();
  const rebuildEnv = () => {
    domeMat.color.set('#1c1530').lerp(cols[1], .12);
    panels.forEach((p) => {
      if (typeof p.ci === 'string') p.m.color.set(p.ci);
      else if (p.ci === -12) p.m.color.copy(cols[1]).lerp(cols[2], .5);
      else if (p.ci === -30) p.m.color.copy(cols[0]).offsetHSL(.5, 0, 0);          // one complementary softbox: keeps the v1 multi-hue rim
      else if (p.ci === -40) p.m.color.copy(cols[2]).offsetHSL(.33, 0, 0);
      else p.m.color.copy(cols[p.ci]);
      p.m.color.multiplyScalar(p.k);
    });
    const next = pmrem.fromScene(room, .025);
    scene.environment = next.texture; envRT?.dispose(); envRT = next;
  };
  const rims = [[0, 2.2, [-6, 3, -4]], [2, 2.0, [7, 2, -3]], [3, 1.6, [0, -6, 3]], ['#ffffff', .8, [2, 5, 8]]].map(([ci, i, p]) => {
    const l = new THREE.DirectionalLight(typeof ci === 'string' ? ci : '#fff', i); l.position.set(...p); l.layers.enableAll(); scene.add(l); return { l, ci };
  });
  const hemi = new THREE.HemisphereLight('#bfb6ff', '#140a18', .35); hemi.layers.enableAll(); scene.add(hemi);
  const applyCols = () => { rims.forEach((r) => { if (typeof r.ci === 'number') r.l.color.copy(cols[r.ci]); }); objects.forEach((o) => o.b.tint?.(cols)); fly?.b.tint?.(cols); burstMesh && burstCols(); };

  // soft focus: near layer -> half-res RT -> separable gaussian x2 -> premultiplied composite
  const rtOpts = { type: THREE.HalfFloatType, depthBuffer: true };
  const rtA = new THREE.WebGLRenderTarget(2, 2, rtOpts), rtF = new THREE.WebGLRenderTarget(2, 2, rtOpts), rtB = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
  const quadGeo = new THREE.PlaneGeometry(2, 2), qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blurMat = new THREE.ShaderMaterial({ vertexShader: Q_VERT, fragmentShader: BLUR_FRAG, uniforms: { tMap: { value: null }, uStep: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, toneMapped: false });
  const compMat = new THREE.ShaderMaterial({ vertexShader: Q_VERT, fragmentShader: COMP_FRAG, uniforms: { tMap: { value: rtA.texture }, uOp: { value: 1 } }, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  const quad = new THREE.Mesh(quadGeo, blurMat); quad.frustumCulled = false;
  const qScene = new THREE.Scene(); qScene.add(quad);
  const sizeRT = () => { const s = DPR() * .5; rtA.setSize(Math.max(2, Math.round(W * s)), Math.max(2, Math.round(H * s))); rtB.setSize(rtA.width, rtA.height); rtF.setSize(rtA.width, rtA.height); };
  sizeRT();

  const lib = makeLibrary();

  // ---------- state
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  let focusRect = null, focusEl = null;      // container-relative px {x,y,w,h}
  let objects = [], dying = [], fly = null, nextFly = reduced ? Infinity : 3.5;
  let time = 0, last = performance.now(), raf = 0, visible = true, alive = true, gradTween = null;
  const mobile = () => W < 760 || matchMedia('(hover: none)').matches;
  const aspect = () => W / H;
  const sizeK = () => clamp(aspect() * 1.3, .62, 1);

  // ---------- objects
  const makeObj = (kind, cls, frac, o = {}, layer = cls === 'near' ? 1 : 0) => {
    const b = lib.B[kind](o);
    const node = b.node;
    const box = new THREE.Box3().setFromObject(node), sph = box.getBoundingSphere(new THREE.Sphere());
    node.position.sub(sph.center);
    b.extras?.(node);
    const norm = new THREE.Group(); norm.scale.setScalar(1 / sph.radius); norm.add(node);
    const tilt = new THREE.Group(), fx = new THREE.Group(), outer = new THREE.Group();
    tilt.add(norm); fx.add(tilt); outer.add(fx);       // fx: reactions (swing, squish, recoil) sit between placement and pose
    const pose = POSE[kind]();
    tilt.rotation.set(...pose.e);
    outer.traverse((x) => x.layers.set(layer));
    const obj = {
      kind, cls, frac, o, b, outer, fx, tilt, norm, pose, layer, ph: Math.random() * 100,
      size: 1, home: new THREE.Vector3(), cur: null, kick: new THREE.Vector3(), kv: new THREE.Vector3(), spinV: 0,
      appear: 0, appearV: 0, delay: 0, rx: null,
    };
    outer.userData.obj = obj;
    b.tint?.(cols);
    return obj;
  };
  const disposeObj = (o) => {
    scene.remove(o.outer);
    const ck = o.b.cork; if (ck && ck.parent && ck.parent !== o.b.node) ck.parent.remove(ck);
    for (let i = corks.length - 1; i >= 0; i--) if (corks[i].o === o) corks.splice(i, 1);
    o.b.mats.forEach((m) => m.dispose()); o.b.dispose?.();
  };

  const listFor = (name) => {
    const all = SETS[name] || [];
    const lo = 3, hi = Math.min(all.length, mobile() ? 7 : 10);
    const n = Math.round(lerp(lo, hi, density));
    return all.slice(0, Math.min(all.length, n));
  };

  // place homes around the focus rect: seeded best-of-N in an isotropic screen space (x scaled by aspect, y in -1..1)
  const layout = (snap = false) => {
    const A = aspect(), portrait = A < .8, k = sizeK(), rand = rng(1234 + setName.length * 77 + Math.round(A * 10));
    let fr = null;
    if (focusRect) {
      const pad = Math.min(W, H) * .02;
      fr = { x0: ((focusRect.x - pad) / W * 2 - 1) * A, x1: ((focusRect.x + focusRect.w + pad) / W * 2 - 1) * A, y0: 1 - (focusRect.y + focusRect.h + pad) / H * 2, y1: 1 - (focusRect.y - pad) / H * 2 };
    }
    const placed = [];
    const order = objects.map((o, i) => i).sort((a, b) => objects[b].frac - objects[a].frac);
    for (const i of order) {
      const o = objects[i]; const r = o.frac * k * (o.cls === 'mid' ? 1.1 : 1);
      let best = null, bestS = Infinity;
      for (let n = 0; n < 140; n++) {
        const inset = o.cls === 'mid' ? -r * .35 : r * .35;
        const X = (rand() * 2 - 1) * (A + inset), Y = o.o.top ? lerp(.22, .8, rand()) : (rand() * 2 - 1) * (1 + inset / 2);
        let s = 0;
        if (fr) { // circle vs rect penetration
          const dx = Math.max(fr.x0 - X, 0, X - fr.x1), dy = Math.max(fr.y0 - Y, 0, Y - fr.y1);
          const inside = dx === 0 && dy === 0;
          const d = inside ? -Math.min(X - fr.x0, fr.x1 - X, Y - fr.y0, fr.y1 - Y) : Math.hypot(dx, dy);
          const allow = portrait ? { back: -.1, mid: .05, near: .25 }[o.cls] : { back: .55, mid: .7, near: .6 }[o.cls];
          const pen = r * allow - d;
          if (pen > 0) s += (pen / r) * (o.cls === 'near' ? 3 : 6);
        }
        for (const p of placed) {
          const d = Math.hypot(X - p.X, Y - p.Y), want = (r + p.r) * (p.cls === o.cls ? 1.2 : .8);
          if (d < want) s += (want - d) / want * 4;
        }
        const outX = Math.max(0, Math.abs(X) - A), outY = Math.max(0, Math.abs(Y) - 1);
        s += (outX + outY) / r * (o.cls === 'mid' ? (portrait ? 7 : 5) : 2.5);                                  // up to ~35% crop is cheap, more is not
        if (o.cls === 'near') s += Math.max(0, A * .55 - Math.abs(X)) * .8 + Math.max(0, .5 - Math.abs(Y)) * .4; // near ones hug the edges
        s += rand() * .05;
        if (s < bestS) { bestS = s; best = { X, Y }; }
      }
      placed.push({ X: best.X, Y: best.Y, r, cls: o.cls });
      const [z0, z1] = DEPTH[o.cls]; const z = lerp(z0, z1, rand());
      const hh = halfH(z);
      o.home.set(best.X * hh, best.Y * hh, z);
      o.size = r * hh;
      if (snap || !o.cur) o.cur = o.home.clone();
    }
  };

  const compileThen = async (list) => {
    const g = new THREE.Group(); list.forEach((o) => g.add(o.outer));
    try { await renderer.compileAsync(g, camera, scene); } catch (e) { /* compileAsync is an optimisation only */ }
    list.forEach((o) => g.remove(o.outer));
  };

  // set changes. mode 'fade' (v1), 'pan' (a camera truck: old set slides out, new slides in, real parallax because every
  // object travels the same world distance), 'swirl' (MIX arrives on a spiral around the pass).
  const PAN_DUR = 1.8;
  let setToken = 0, camTravel = null;
  const retire = (list) => list.forEach((o) => { o.leaving = true; if (reduced) o.appear = 0; dying.push(o); });
  const setObjects = async (name, { mode = 'fade', dir = 1, delay = 0 } = {}, first = false) => {
    if (!SETS[name]) name = 'mix';
    if (reduced) mode = 'fade';
    const tok = ++setToken; setName = name;
    if (mode === 'fade') { retire(objects); objects = []; if (fly) { fly.leaving = true; dying.push(fly); fly = null; } }
    const next = listFor(name).map(([k, c, f, o]) => makeObj(k, c, f, o));
    await compileThen(next);
    if (tok !== setToken || !alive) { next.forEach(disposeObj); return; }
    const old = objects; objects = next;
    layout(true);
    if (mode === 'pan') {
      const D = 2.3 * halfH(-7.5) * aspect() + 3;
      const outs = [...old, ...(fly ? [fly] : [])]; fly = null;
      outs.forEach((o) => { o.pan = { t: 0, dur: PAN_DUR, from: o.panX || 0, to: -dir * D, out: true }; });
      retire(outs);
      objects.forEach((o) => { o.appear = 1; o.delay = 0; o.pan = { t: 0, dur: PAN_DUR, from: dir * D, to: 0 }; o.panX = dir * D; scene.add(o.outer); });
      camTravel = { t: 0, dur: PAN_DUR, dir };
      snd('whoosh');
    } else if (mode === 'swirl') {
      retire(old);
      objects.forEach((o, i) => { o.appear = 1; o.delay = 0; o.swirl = { t: 0, delay: delay + i * .06, dur: 2.1, spin: (i % 2 ? 1 : -1) * R(1.6, 2.6) }; scene.add(o.outer); });
    } else {
      objects.forEach((o, i) => { o.appear = reduced ? 1 : 0; o.delay = first ? .15 + i * .12 : .5 + i * .1; scene.add(o.outer); });
    }
    nextFly = reduced ? Infinity : time + (first ? 3 : 8);
    kick();
  };

  // ---------- flyby: one object drifts slowly past close to camera, soft
  const spawnFly = async () => {
    const kinds = FLY[setName]; if (!kinds?.length) return;
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const f = makeObj(kind, 'near', .5, {}, 1);
    await compileThen([f]);
    if (!alive) return disposeObj(f);
    const z = R(6.6, 7.6), hh = halfH(z), A = aspect(), dir = Math.random() < .5 ? 1 : -1;
    f.size = (mobile() ? .5 : .42) * hh * R(.9, 1.15);
    const sx = -dir * (A + .8) * hh, ex = dir * (A + .8) * hh, y0 = R(-.75, .75) * hh, y1 = y0 + R(-.35, .35) * hh;
    f.path = { a: new THREE.Vector3(sx, y0, z), b: new THREE.Vector3(ex, y1, z - R(.3, 1.2)), t: 0, dur: R(17, 24) };
    f.appear = 1; f.cur = f.path.a.clone(); f.home.copy(f.cur);
    scene.add(f.outer); fly = f;
  };

  // ---------- burst
  const NBURST = 20;
  let burstMesh = null; const burst = [];
  const dummy = new THREE.Object3D(), zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  const burstMat = chromeMat('#ffffff', { roughness: .07, iridescence: .5 });
  const burstGeo = new THREE.SphereGeometry(1, 32, 20);
  burstMesh = new THREE.InstancedMesh(burstGeo, burstMat, NBURST);
  burstMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); burstMesh.frustumCulled = false;
  for (let i = 0; i < NBURST; i++) { burstMesh.setMatrixAt(i, zeroM); burst.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 0, max: 0 }); }
  function burstCols() { for (let i = 0; i < NBURST; i++) burstMesh.setColorAt(i, tmpC.copy(cols[i % 4]).lerp(new THREE.Color('#ffffff'), i % 5 === 0 ? .7 : .1)); burstMesh.instanceColor.needsUpdate = true; }
  scene.add(burstMesh);
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -2), hit = new THREE.Vector3();
  ray.layers.enableAll();
  const toNdc = (cx, cy) => { const r = container.getBoundingClientRect(); return new THREE.Vector2(((cx ?? r.left + W / 2) - r.left) / W * 2 - 1, -(((cy ?? r.top + H / 2) - r.top) / H * 2 - 1)); };
  const doBurst = (cx, cy) => {
    aurora.pulse = Math.min(1.4, aurora.pulse + 1);
    if (reduced) { requestFrame(1200); return; }
    ray.setFromCamera(toNdc(cx, cy), camera); ray.ray.intersectPlane(plane, hit);
    burst.forEach((b, i) => {
      const a = Math.random() * Math.PI * 2, sp = R(2.2, 6.5);
      b.p.copy(hit); b.v.set(Math.cos(a) * sp, Math.sin(a) * sp * .85 + 1.2, R(-1, 3.2));
      b.life = R(2.6, 3.8); b.t = 0; b.max = R(.09, .26) * (i < 4 ? 1.6 : 1);
    });
    shove(hit, 5);
  };
  const shove = (p, k) => {
    const hp = new THREE.Vector3();
    objects.forEach((o) => {
      hp.copy(p).setZ(o.outer.position.z);
      const d = o.outer.position.clone().sub(hp); const dist = Math.max(.6, d.length());
      d.setZ(0).normalize().multiplyScalar(k / (1 + dist * .5));
      o.kv.add(d); o.spinV += R(.3, .6) * k * (Math.random() < .5 ? -1 : 1);
    });
  };

  // ---------- sparks: one additive point pool for champagne foam, disco flecks, bubble droplets
  const NSP = 760;
  const sp = { p: new Float32Array(NSP * 3), v: new Float32Array(NSP * 3), life: new Float32Array(NSP), max: new Float32Array(NSP), g: new Float32Array(NSP), drag: new Float32Array(NSP), n: 0, alive: 0 };
  const spGeo = new THREE.BufferGeometry();
  const spCol = new Float32Array(NSP * 3), spSz = new Float32Array(NSP), spA = new Float32Array(NSP), spS = new Float32Array(NSP);
  spGeo.setAttribute('position', new THREE.BufferAttribute(sp.p, 3).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aCol', new THREE.BufferAttribute(spCol, 3).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aSize', new THREE.BufferAttribute(spSz, 1).setUsage(THREE.DynamicDrawUsage));
  spGeo.setAttribute('aAlpha', new THREE.BufferAttribute(spA, 1).setUsage(THREE.DynamicDrawUsage));
  const spMat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec3 aCol; attribute float aSize; attribute float aAlpha; uniform float uScale; varying vec3 vC; varying float vA;
      void main(){ vC=aCol; vA=aAlpha; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=max(1.,aSize*uScale/max(.2,-mv.z)); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.0,d); a=a*a*(.55+.45*smoothstep(.5,.0,d)); gl_FragColor=vec4(vC*a*vA,0.); }`,
  });
  const spPts = new THREE.Points(spGeo, spMat); spPts.frustumCulled = false; spPts.layers.enableAll(); scene.add(spPts);
  spPts.layers.disable(2); spPts.layers.disable(4);
  const emit = (p, v, col, life, size, g = 9, drag = .8) => {
    const i = sp.n; sp.n = (sp.n + 1) % NSP;
    sp.p.set([p.x, p.y, p.z], i * 3); sp.v.set([v.x, v.y, v.z], i * 3);
    spCol.set([col.r, col.g, col.b], i * 3); spS[i] = size; sp.life[i] = life; sp.max[i] = life; sp.g[i] = g; sp.drag[i] = drag;
  };
  const stepSparks = (dt) => {
    let alive = 0;
    for (let i = 0; i < NSP; i++) {
      if (sp.life[i] <= 0) { spA[i] = 0; spSz[i] = 0; continue; }
      alive++; sp.life[i] -= dt; const j = i * 3, dr = Math.exp(-sp.drag[i] * dt);
      sp.v[j + 1] -= sp.g[i] * dt; sp.v[j] *= dr; sp.v[j + 1] *= dr; sp.v[j + 2] *= dr;
      sp.p[j] += sp.v[j] * dt; sp.p[j + 1] += sp.v[j + 1] * dt; sp.p[j + 2] += sp.v[j + 2] * dt;
      const k = sp.life[i] / sp.max[i]; spA[i] = clamp(k * 2.2, 0, 1); spSz[i] = spS[i] * (.6 + .4 * k);
    }
    sp.alive = alive;
    spGeo.attributes.position.needsUpdate = true; spGeo.attributes.aAlpha.needsUpdate = true; spGeo.attributes.aSize.needsUpdate = true; spGeo.attributes.aCol.needsUpdate = true;
    spPts.visible = alive > 0;
  };

  // ---------- reactions (tap a background object)
  const V = () => new THREE.Vector3();
  const corks = [];
  const white = new THREE.Color('#ffffff'), gold = new THREE.Color('#ffe2a8');
  const hangSwing = (o, amp = .5) => {
    const p = o.outer.position, L = Math.max(o.size * 2, halfH(p.z) + o.size - p.y);
    const Ll = L / o.size;
    o.rx = { type: 'swing', t: 0, L: Ll, A: (Math.random() < .5 ? -1 : 1) * amp / Ll, w: clamp(Math.sqrt(9.8 / L) * 1.6, 2.2, 4.2), d: .55 };
  };
  const REACT = {
    bottle(o) {
      const b = o.b;
      if (o.popped) { o.rx = { type: 'wobble', t: 0 }; snd('clunk'); return; }
      o.popped = true; o.rx = { type: 'recoil', t: 0 };
      o.outer.updateMatrixWorld(true);
      const neck = b.node.localToWorld(V().set(0, b.neckY, 0));
      const up = V().set(0, 1, 0).transformDirection(b.node.matrixWorld);
      const S = o.size;
      scene.attach(b.cork);
      const cv = V().set(0, 1, 0).transformDirection(b.node.matrixWorld).multiplyScalar(S * 2.2 + 5).add(V().set(R(-1, 1), R(.5, 1.5), R(5, 8)));
      corks.push({ o, m: b.cork, v: cv, w: V().set(R(8, 16), R(-6, 6), R(-12, 12)), t: 0 });
      // the gush leans toward the middle of the frame (bottles live near the edges), the cork keeps the bottle's axis
      const inward = V().set(-neck.x, -neck.y, 0).normalize();
      const aim = up.clone().setZ(0).normalize().lerp(inward, .45 + .35 * clamp(neck.y / halfH(neck.z), 0, 1)).normalize();
      up.copy(aim);
      const side = V().crossVectors(up, V().set(0, 0, 1)).normalize();
      for (let i = 0; i < 230; i++) {
        const sp0 = R(.15, 1) ** .7, cone = R(-.8, .8) * (1 - sp0 * .5);
        const v = up.clone().multiplyScalar((S * 1.3 + 2) * sp0 * R(.6, 1.3)).addScaledVector(side, cone * (S * 1.1 + .9)).add(V().set(0, 0, R(2.5, 7) * sp0));
        emit(neck, v, i % 7 === 0 ? gold : white.clone().multiplyScalar(R(.55, 1)), R(.9, 2.2), S * R(.05, .13) + .03, R(2.6, 4.5), R(1, 2));
      }
      for (let i = 0; i < 26; i++) { const v = up.clone().multiplyScalar(R(.3, 1.2)).add(V().set(R(-1, 1), R(0, 1), R(-.4, .8)).multiplyScalar(R(.3, 1))); emit(neck, v, tmpC.copy(cols[i % 4]).lerp(white, .5).clone(), R(1.8, 3.4), S * R(.025, .05) + .02, -.35, .6); }
      aurora.pulse = Math.min(1.6, aurora.pulse + 1.2);
      shove(neck, 3.2);
      snd('pop', { power: 1 });
      o.regrow = 5.5;
    },
    disco(o) {
      o.spinV += R(9, 13); hangSwing(o, .35);
      const c = o.outer.position;
      for (let i = 0; i < 70; i++) {
        const a = R(0, Math.PI * 2), sp1 = R(2.5, 9), u = R(-.35, .35);
        const v = V().set(Math.cos(a) * sp1, Math.sin(a) * sp1 * .7 + u, R(0, 4));
        emit(V().copy(c).addScaledVector(v, o.size * .1), v, i % 3 ? tmpC.copy(cols[i % 4]).lerp(white, .35).clone() : white, R(.7, 1.6), R(.05, .12) + o.size * .03, 0, .9);
      }
      aurora.pulse = Math.min(1.4, aurora.pulse + .55);
      snd('shimmer');
    },
    lantern(o) { hangSwing(o, .55); o.flare = 0; snd('knock'); },
    bubble(o) {
      if (o.rx?.type === 'pop' && o.rx.t < 2) return;
      o.rx = { type: 'pop', t: 0 };
      const c = o.outer.position;
      for (let i = 0; i < 60; i++) {
        const d = V().set(R(-1, 1), R(-1, 1), R(-1, 1)).normalize();
        emit(V().copy(c).addScaledVector(d, o.size * .95), d.clone().multiplyScalar(R(.6, 2.2) + o.size * .6), tmpC.setHSL(Math.random(), .9, .72).clone(), R(.5, 1.2), R(.03, .07) + o.size * .02, 2.5, 1.2);
      }
      snd('plip');
    },
    dumpling(o) { o.rx = { type: 'squish', t: 0 }; snd('boop'); },
    mic(o) { o.rx = { type: 'bounce', t: 0, h: .32 }; aurora.pulse = Math.min(1.3, aurora.pulse + .3); snd('squeal'); },
    bauble(o) { o.rx = { type: 'jingle', t: 0 }; o.spinV += R(3, 5) * (Math.random() < .5 ? -1 : 1); snd('jingle'); },
    coupe(o) { o.rx = { type: 'wobble', t: 0 }; snd('clink'); },
    bugle(o) { o.rx = { type: 'bounce', t: 0, h: .2 }; snd('toot'); },
  };
  const applyReact = (o, dt) => {
    const fx = o.fx; fx.position.set(0, 0, 0); fx.rotation.set(0, 0, 0); fx.scale.set(1, 1, 1);
    if (o.flare !== undefined && o.b.glow) {
      o.flare += dt; const k = Math.exp(-o.flare * 1.6);
      o.b.glow.uniforms.uGlow.value = 1.05 + 1.1 * k;
      if (o.b.halo) o.b.halo.color.copy(o.b.haloBase).multiplyScalar(1 + 1.6 * k);
      if (o.flare > 4) o.flare = undefined;
    }
    if (o.regrow !== undefined) { o.regrow -= dt; if (o.regrow <= 0) { o.regrow = undefined; o.corkGrow = 0; const ck = o.b.cork; ck.parent?.remove(ck); o.b.node.add(ck); ck.visible = true; ck.position.set(0, o.b.corkY, 0); ck.rotation.set(0, 0, 0); ck.scale.setScalar(1e-4); ck.traverse((x) => x.layers.set(o.layer)); } }
    if (o.corkGrow !== undefined) { o.corkGrow += dt; const e = o.corkGrow / .7; o.b.cork.scale.setScalar(Math.max(1e-4, e >= 1 ? 1 : 1 - Math.exp(-6 * e) * Math.cos(9 * e))); if (e >= 1) { o.corkGrow = undefined; o.popped = false; } }
    const r = o.rx; if (!r) return;
    r.t += dt; const t = r.t, e = Math.exp;
    switch (r.type) {
      case 'swing': { const th = r.A * e(-r.d * t) * Math.sin(r.w * t); fx.rotation.z = th; fx.position.set(r.L * Math.sin(th), r.L * (1 - Math.cos(th)), 0); if (t > 8) o.rx = null; break; }
      case 'squish': { const k = e(-4.5 * t) * Math.cos(15 * t) * .3; fx.scale.set(1 + k * .75, 1 - k, 1 + k * .75); fx.position.y = -k * .5; if (t > 1.6) o.rx = null; break; }
      case 'bounce': { fx.position.y = e(-2.6 * t) * Math.abs(Math.sin(t * 7.5)) * r.h; fx.rotation.z = e(-2.8 * t) * Math.sin(t * 13) * .16; if (t > 2.6) o.rx = null; break; }
      case 'recoil': { fx.position.y = -e(-6 * t) * Math.sin(Math.min(t * 22, Math.PI)) * .14; fx.rotation.z = e(-2.2 * t) * Math.sin(t * 8.5) * .2; fx.rotation.x = e(-2.6 * t) * Math.sin(t * 7) * .1; if (t > 3.5) o.rx = null; break; }
      case 'wobble': { fx.rotation.z = e(-3 * t) * Math.sin(12 * t) * .13; fx.rotation.x = e(-3 * t) * Math.sin(9 * t) * .07; if (t > 2) o.rx = null; break; }
      case 'jingle': { fx.rotation.z = e(-2.5 * t) * Math.sin(15 * t) * .2; fx.rotation.x = e(-2.5 * t) * Math.sin(11 * t) * .1; if (t > 2.2) o.rx = null; break; }
      case 'pop': {
        if (t < 1.25) fx.scale.setScalar(1e-4);
        else { const q = t - 1.25, k = 1 - e(-5.5 * q) * Math.cos(9 * q); fx.scale.setScalar(Math.max(1e-4, k)); o.b.wob?.(.09 * e(-2.2 * q)); if (q > 2.6) { o.rx = null; o.b.wob?.(0); } }
        break;
      }
      default: o.rx = null;
    }
  };
  const stepCorks = (dt) => {
    for (const c of corks) {
      c.t += dt; c.v.y -= 9.8 * dt; c.m.position.addScaledVector(c.v, dt);
      c.m.rotation.x += c.w.x * dt; c.m.rotation.y += c.w.y * dt; c.m.rotation.z += c.w.z * dt;
      if (c.t > 2.6) c.m.visible = false;
    }
    for (let i = corks.length - 1; i >= 0; i--) if (corks[i].t > 2.6) corks.splice(i, 1);
  };
  const pickables = () => [...objects, ...(fly ? [fly] : [])].filter((o) => o.outer.visible && !o.blast && !o.pan && !o.swirl && o.appear > .6);
  const pick = (cx, cy) => {
    ray.setFromCamera(toNdc(cx, cy), camera);
    const meshes = [];
    pickables().forEach((o) => o.outer.traverse((x) => { if ((x.isMesh) && !x.userData.noPick && x.visible) meshes.push(x); }));
    const hits = ray.intersectObjects(meshes, false);
    for (const h of hits) { let n = h.object; while (n && !n.userData.obj) n = n.parent; if (n) return n.userData.obj; }
    // generous fallback for small/soft things: nearest centre within its screen radius
    let best = null, bd = Infinity; const ndc = toNdc(cx, cy), pv = V();
    for (const o of pickables()) {
      pv.copy(o.outer.position).project(camera); const rr = o.size / halfH(o.outer.position.z) * 1.05;
      const d = Math.hypot((pv.x - ndc.x) * aspect(), pv.y - ndc.y);
      if (d < rr && d < bd) { bd = d; best = o; }
    }
    return best;
  };
  const react = (o) => { if (!o) return false; (REACT[o.kind] || REACT.dumpling)(o); requestFrame(3000); return true; };

  // ---------- explosion (all three stops done): everything blown outward, MIX swirls back in
  const explode = (cx, cy) => {
    ray.setFromCamera(toNdc(cx, cy), camera); const hp = V(); ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), hp);
    if (!reduced) {
      const all = [...objects, ...(fly ? [fly] : [])]; fly = null; objects = [];
      all.forEach((o) => {
        const d = o.outer.position.clone().sub(hp); d.z = 0; if (d.lengthSq() < 1e-4) d.set(R(-1, 1), R(-1, 1), 0); d.normalize();
        o.blast = { t: 0, p: V(), v: d.multiplyScalar(R(10, 17)).setZ(R(-1, 6)) }; o.spinV += R(5, 10) * (Math.random() < .5 ? -1 : 1); o.rx = null; o.leaving = true; dying.push(o);
      });
      for (let i = 0; i < 160; i++) { const a = R(0, Math.PI * 2), s1 = R(3, 14); emit(hp, V().set(Math.cos(a) * s1, Math.sin(a) * s1 * .8, R(0, 6)), i % 4 ? tmpC.copy(cols[i % 4]).lerp(white, .3).clone() : white, R(.8, 2), R(.06, .16), 1.5, 1.1); }
      doBurst(cx, cy);
      aurora.pulse = 1.8;
    }
    return setObjects('mix', { mode: 'swirl', delay: .45 });
  };

  // ---------- frame
  const tmpV = new THREE.Vector3();
  const stepObj = (o, dt) => {
    // appear / leave
    const travelling = o.pan || o.blast;
    if (o.leaving) { if (!travelling) o.appear = Math.max(0, o.appear - dt / 1.1); }
    else if (o.delay > 0) o.delay -= dt;
    else o.appear = Math.min(1, o.appear + dt / 1.6);
    const ap = o.leaving ? easeIO(o.appear) : easeOut(o.appear);
    // relocate softly when the layout changes
    o.cur.lerp(o.home, 1 - Math.exp(-dt * .9));
    // spring kick (bursts)
    o.kv.addScaledVector(o.kick, -6 * dt); o.kv.multiplyScalar(Math.exp(-dt * 2.4)); o.kick.addScaledVector(o.kv, dt);
    o.spinV *= Math.exp(-dt * 1.1);
    const t = time, s = o.size, ph = o.ph;
    const amp = s * .22;
    tmpV.set(Math.sin(t * .11 + ph) * amp + Math.sin(t * .041 + ph * 2) * amp * .6, Math.sin(t * .13 + ph * 1.7) * amp * .8, Math.sin(t * .07 + ph * .6) * amp * .5);
    if (o.path) { // flyby
      o.path.t += dt / o.path.dur; const u = o.path.t;
      o.cur.lerpVectors(o.path.a, o.path.b, u + .08 * Math.sin(u * Math.PI * 2)); // eases down while it crosses the middle
      tmpV.multiplyScalar(.5); tmpV.y += Math.sin(u * Math.PI) * s * .3;
      if (u >= 1) o.done = true;
    }
    let lift = (1 - ap) * s * 1.2, sc = .35 + .65 * ap;
    o.outer.position.copy(o.cur).add(tmpV).add(o.kick);
    if (o.pan) {
      const p = o.pan; p.t += dt; const k = easeIO(clamp(p.t / p.dur, 0, 1));
      o.panX = lerp(p.from, p.to, k); lift = 0; sc = 1;
      if (k >= 1) { if (p.out) o.done = true; else { o.pan = null; o.panX = 0; } }
    }
    if (o.panX) o.outer.position.x += o.panX;
    if (o.swirl) {
      const w = o.swirl; w.t += dt; const k = easeOut(clamp((w.t - w.delay) / w.dur, 0, 1)), q = 1 - k, a = q * w.spin, r = 1 + q * 1.8;
      const x = o.outer.position.x, y = o.outer.position.y;
      o.outer.position.x = (x * Math.cos(a) - y * Math.sin(a)) * r; o.outer.position.y = (x * Math.sin(a) + y * Math.cos(a)) * r; o.outer.position.z -= q * 3;
      sc = .25 + .75 * k; lift = 0;
      if (k >= 1) o.swirl = null;
    }
    if (o.blast) {
      const bl = o.blast; bl.t += dt; bl.p.addScaledVector(bl.v, dt); bl.v.multiplyScalar(Math.exp(-dt * .9)); bl.v.y -= 3 * dt;
      o.outer.position.add(bl.p); sc = 1 + bl.t * .25; lift = 0;
      if (bl.t > 1.7) o.done = true;
    }
    o.outer.position.y -= lift;
    o.outer.scale.setScalar(Math.max(1e-4, s * sc));
    o.outer.visible = (o.pan || o.blast || o.swirl) ? true : ap > .002;
    // rotation: spin + sway + pointer lean
    o.tilt.rotation.y += (o.pose.spin + o.spinV) * dt;
    o.tilt.rotation.x = o.pose.e[0] + Math.sin(t * .37 + ph) * o.pose.sway + ptr.y * -.12;
    o.tilt.rotation.z = o.pose.e[2] + Math.sin(t * .29 + ph * 1.3) * o.pose.sway * .8 + ptr.x * -.08;
    applyReact(o, dt);
    o.b.tick?.(t);
  };

  let runUntil = 0;
  const requestFrame = (ms = 0) => { runUntil = Math.max(runUntil, performance.now() + ms); if (!raf && alive && visible) raf = requestAnimationFrame(loop); };

  // ---------- render hooks (pass slab + result props)
  //   hooks.fx     = { need(): bool, copy(canvas|null) }   layer 2 is drawn alone first, copied to an overlay above the DOM text
  //   hooks.frost  = { need(): bool, tex(texture) }        layer 0 blurred into rtF for the slab's frosted face (layer 3)
  //   hooks.tick   = [fn(dt, time)]
  const hooks = { fx: null, frost: null, tick: [] };
  const blurRT = (rt, px) => {
    quad.material = blurMat;
    for (let pass = 0; pass < 2; pass++) {
      const st = px * (pass ? 2.2 : 1);
      blurMat.uniforms.tMap.value = rt.texture; blurMat.uniforms.uStep.value.set(st / rt.width, 0);
      renderer.setRenderTarget(rtB); renderer.clear(); renderer.render(qScene, qCam);
      blurMat.uniforms.tMap.value = rtB.texture; blurMat.uniforms.uStep.value.set(0, st / rt.height);
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(qScene, qCam);
    }
  };
  const render = () => {
    renderer.setClearColor(0, 0);
    if (hooks.fx) {
      if (hooks.fx.need()) { renderer.setRenderTarget(null); renderer.clear(); camera.layers.set(2); renderer.render(scene, camera); hooks.fx.copy(tCan); }
      else hooks.fx.copy(null);
    }
    const hasNear = objects.some((o) => o.layer === 1 && o.outer.visible) || (fly && fly.outer.visible) || dying.some((o) => o.layer === 1 && o.outer.visible);
    if (hasNear) {
      camera.layers.set(1);
      renderer.setRenderTarget(rtA); renderer.clear(); renderer.render(scene, camera);
      blurRT(rtA, Math.min(W, H) / 900 * 1.6);  // blur scales with viewport
    }
    if (hooks.frost && hooks.frost.need()) {
      camera.layers.set(0);
      renderer.setRenderTarget(rtF); renderer.clear(); renderer.render(scene, camera);
      blurRT(rtF, 1.25); hooks.frost.tex(rtF.texture);
    }
    renderer.setRenderTarget(null); renderer.clear();
    camera.layers.set(0); camera.layers.enable(3); renderer.render(scene, camera);
    if (hasNear) { quad.material = compMat; renderer.render(qScene, qCam); }
  };

  let dolly = 0, dollyT = 0;
  const dbg = { paused: false };
  const tick = (dt, now) => {
    const dtMs = dt * 1000;
    if (!reduced) time += dt;
    // pointer smoothing
    ptr.x += (ptr.tx - ptr.x) * (1 - Math.exp(-dt * 2.2)); ptr.y += (ptr.ty - ptr.y) * (1 - Math.exp(-dt * 2.2));
    // gradient crossfade (colours of env / rims / tints); env re-baked at ~10 Hz during the fade
    if (gradTween) {
      const k = easeIO((now - gradTween.t0) / gradTween.ms);
      cols.forEach((c, i) => c.copy(colFrom[i]).lerp(colTo[i], k));
      applyCols();
      if (now - gradTween.env > 90 || k >= 1) { rebuildEnv(); gradTween.env = now; }
      if (k >= 1) gradTween = null;
    }
    aurora.frame(now, dtMs, { x: ptr.x, y: ptr.y });
    // camera: pointer parallax, a dolly + roll while a set change trucks across, and a slow pull-back for the wall
    let ck = 0, cdir = 0;
    if (camTravel) { camTravel.t += dt; const k = clamp(camTravel.t / camTravel.dur, 0, 1); ck = Math.sin(Math.PI * easeIO(k)); cdir = camTravel.dir; if (k >= 1) camTravel = null; }
    dolly += (dollyT - dolly) * (1 - Math.exp(-dt * 1.6));
    camera.position.set(ptr.x * .6 + cdir * ck * .5, ptr.y * .4, CAM_Z + ck * 1.6 + dolly); camera.lookAt(0, 0, 0);
    camera.rotateZ(-cdir * ck * .028);
    camera.updateMatrixWorld();
    // objects
    objects.forEach((o) => stepObj(o, dt));
    for (let i = dying.length - 1; i >= 0; i--) { const o = dying[i]; stepObj(o, dt); if (o.appear <= 0 || o.done) { disposeObj(o); dying.splice(i, 1); } }
    if (fly) { stepObj(fly, dt); if (fly.done) { disposeObj(fly); fly = null; nextFly = time + R(14, 24); } }
    else if (time > nextFly && !reduced && !document.hidden) { nextFly = Infinity; spawnFly(); }
    stepCorks(dt); stepSparks(dt);
    // burst
    let any = false;
    for (let i = 0; i < NBURST; i++) {
      const b = burst[i];
      if (b.life <= 0) { burstMesh.setMatrixAt(i, zeroM); continue; }
      any = true; b.t += dt; b.life -= dt;
      b.v.y -= 2.4 * dt; b.v.multiplyScalar(Math.exp(-dt * .9)); b.p.addScaledVector(b.v, dt);
      if (b.p.z > 6.5) { b.p.z = 6.5; b.v.z = 0; }
      const s = b.max * easeOut(b.t / .25) * ss(0, .7, b.life);
      dummy.position.copy(b.p); dummy.rotation.set(b.t * 2 + i, b.t * 1.4, 0); dummy.scale.setScalar(Math.max(1e-4, s)); dummy.updateMatrix();
      burstMesh.setMatrixAt(i, dummy.matrix);
    }
    burstMesh.instanceMatrix.needsUpdate = true; burstMesh.visible = any;
    hooks.tick.forEach((f) => f(dt, time, now));
    return any;
  };
  const loop = (now) => {
    raf = 0;
    if (!alive) return;
    if (dbg.paused) { last = now; raf = requestAnimationFrame(loop); return; }
    const dtMs = Math.min(64, now - last); last = now;
    const any = tick(dtMs / 1000, now);
    render();
    const keep = !reduced || now < runUntil || gradTween || aurora.busy || aurora.pulse > .01 || dying.length || objects.some((o) => o.appear < 1 || o.rx) || any || sp.alive || corks.length || camTravel || Math.abs(dollyT - dolly) > .01;
    if (keep && visible) raf = requestAnimationFrame(loop);
  };

  // ---------- gradient
  const setGradient = (g, ms = 1000) => {
    grad = resolveGradient(g);
    const dur = Math.max(0, ms);
    aurora.set(grad, dur);
    root.style.transitionDuration = dur + 'ms'; root.style.backgroundColor = grad.bg;
    const target = grad.colors.map((h) => new THREE.Color(h));
    if (dur === 0) { cols.forEach((c, i) => c.copy(target[i])); applyCols(); rebuildEnv(); gradTween = null; }
    else { colFrom.forEach((c, i) => c.copy(cols[i])); colTo.forEach((c, i) => c.copy(target[i])); gradTween = { t0: performance.now(), ms: dur, env: 0 }; }
    requestFrame(dur + 50);
    return grad;
  };

  // ---------- focus
  const readFocus = () => {
    if (!focusEl) return;
    const r = focusEl.getBoundingClientRect ? focusEl.getBoundingClientRect() : focusEl;
    const c = container.getBoundingClientRect();
    focusRect = { x: (r.left ?? r.x) - c.left, y: (r.top ?? r.y) - c.top, w: r.width, h: r.height };
    // aurora's centred bloom sits behind the pass
    aurora.centerT = [((focusRect.x + focusRect.w / 2) - W / 2) / H, (H / 2 - (focusRect.y + focusRect.h / 2)) / H];
  };
  let focusRO = null;
  const focus = (target) => {
    focusRO?.disconnect(); focusRO = null;
    focusEl = target || null;
    if (!focusEl) { focusRect = null; aurora.centerT = [0, 0]; }
    else { readFocus(); if (focusEl instanceof Element) { focusRO = new ResizeObserver(() => { readFocus(); layout(); requestFrame(2500); }); focusRO.observe(focusEl); } }
    layout(); requestFrame(2500);
  };

  // ---------- resize / visibility / pointer
  const sizeSparks = () => { spMat.uniforms.uScale.value = H * DPR() / (2 * TAN); };
  sizeSparks();
  const onResize = () => {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    if (w === W && h === H) return;
    const wasMobile = mobile(); W = w; H = h;
    renderer.setPixelRatio(DPR()); renderer.setSize(W, H, false); sizeRT(); sizeSparks();
    camera.aspect = W / H; camera.updateProjectionMatrix();
    aurora.resize(W, H); readFocus();
    if (wasMobile !== mobile()) setObjects(setName); else layout();
    hooks.resize?.(W, H);
    requestFrame(2500);
  };
  const ro = new ResizeObserver(onResize); ro.observe(container);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { last = performance.now(); requestFrame(100); } }, { threshold: 0 });
  io.observe(container);
  const onVis = () => { if (!document.hidden) { last = performance.now(); requestFrame(100); } };
  document.addEventListener('visibilitychange', onVis);
  const onPtr = (e) => {
    const r = container.getBoundingClientRect();
    ptr.tx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1); ptr.ty = clamp(-(((e.clientY - r.top) / r.height) * 2 - 1), -1, 1);
    if (!reduced) requestFrame();
  };
  if (opts.pointer !== false && !reduced) addEventListener('pointermove', onPtr, { passive: true });
  function kick() { requestFrame(reduced ? 300 : 0); }

  // ---------- go
  cols.forEach((c, i) => c.set(grad.colors[i])); rebuildEnv(); applyCols();
  if (opts.focus) focus(opts.focus);
  await setObjects(setName, {}, true);
  last = performance.now(); requestFrame(600);

  return {
    get gradient() { return grad; },
    get objects() { return setName; },
    get reduced() { return reduced; },
    get pointer() { return ptr; },
    three: { THREE, scene, camera, renderer, canvas: tCan, CAM_Z, FOV, TAN },
    hooks, requestFrame, emit, pick, react, explode,
    // screen circles (ndc, y units) of the sharp layer, so the pass slab only pays for its frosted copy when something is behind it
    layer0Circles: () => [...objects, ...dying].filter((o) => o.layer === 0 && o.outer.visible).map((o) => { const p = o.outer.position, v = p.clone().project(camera); return [v.x, v.y, o.outer.scale.x * 1.15 / halfH(p.z)]; }),
    setGradient,
    setObjects: (s, o) => setObjects(s, o),
    setDensity: (d) => { density = clamp(d, 0, 1); return setObjects(setName); },
    setDolly: (z) => { dollyT = z; requestFrame(3000); },
    burst: doBurst,
    focus,
    _debug: {
      pause(v = true) { dbg.paused = v; if (!v) requestFrame(500); },
      spawn: () => spawnFly(),
      step(sec) { let now = performance.now(); for (let i = 0; i < sec * 60; i++) { now += 1000 / 60; tick(1 / 60, now); } last = performance.now(); render(); },
      renderMs(n = 20) { const gl = renderer.getContext(), px = new Uint8Array(4); const t = performance.now(); for (let i = 0; i < n; i++) { render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t) / n; },
      get count() { return objects.length; }, get fly() { return fly?.kind || null; }, get list() { return objects.map((o) => o.kind); },
      screenOf(kind) { const o = objects.find((x) => x.kind === kind && x.outer.visible); if (!o) return null; const p = o.outer.position.clone().project(camera); const r = container.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * W, y: r.top + (1 - p.y) / 2 * H }; },
    },
    setPointer: (x, y) => { ptr.tx = clamp(x, -1, 1); ptr.ty = clamp(y, -1, 1); requestFrame(); },
    destroy() {
      alive = false; cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect(); focusRO?.disconnect();
      removeEventListener('pointermove', onPtr); document.removeEventListener('visibilitychange', onVis);
      [...objects, ...dying, ...(fly ? [fly] : [])].forEach(disposeObj);
      lib.dispose(); burstGeo.dispose(); burstMat.dispose(); burstMesh.dispose(); spGeo.dispose(); spMat.dispose();
      envRT?.dispose(); pmrem.dispose(); domeGeo.dispose(); domeMat.dispose(); panelGeo.dispose(); panels.forEach((p) => p.m.dispose());
      rtA.dispose(); rtB.dispose(); rtF.dispose(); quadGeo.dispose(); blurMat.dispose(); compMat.dispose();
      renderer.dispose(); renderer.forceContextLoss?.(); aurora.destroy();
      root.remove(); tCan.remove();
    },
  };
}
