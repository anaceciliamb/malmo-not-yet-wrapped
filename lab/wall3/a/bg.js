// THE WALL (wall3/a) copy of flow D's bg.js. Changes: anchored objects can be `soft` (fade in place out of the depth,
// scale from .96, then the engine's own idle motion; handle.exit() recedes them), taps reach anchored objects anywhere
// (no calm-zone dead area), pulse(), `front` anchored objects (drawn on the overlay, above the DOM),
// opts.calm (elements every free object keeps clear of, e.g. the heading) and opts.scale (object size multiplier).
// Flow D copy of lab/pass/bg/bg.js (via flow C). Same aurora + objects, plus:
//   - every object reacts to a tap (bottle pops + foam on the pass, disco throws flecks, lanterns swing and knock,
//     bubbles pop and reform, dumplings squish, mic squeals and bounces, baubles jingle)
//   - RESULTS (elements.js) live IN the scene, in a foreground depth layer (sharp, same env + rim lights as the objects),
//     placed around the pass's DOM rect: peeking from its edges and tucked behind the frosted card, never over the UI.
//     They persist while the object set changes per row. Tappable like the objects.
//   - explode(): confetti of objects over the pass (fixed camera, overlay canvas above the pass)
//
//   import mountBg, { GRADIENTS } from './bg.js';
//   const bg = await mountBg(el, { gradient: 'afterglow', objects: 'mix', density: .6, reduced });
//   bg.setGradient('acid', 1000)        // id or { colors:[4 hex], bg?, aurora? }, crossfades in ms
//   bg.setObjects('sajja')              // 'mix' | 'office' | 'sajja' | 'camping' | 'none'
//   bg.burst(clientX, clientY)          // celebration: chrome baubles burst from a viewport point
//   bg.focus(elOrRect)                  // calm zone (Element or DOMRect in viewport px); null clears
//   bg.setPointer(nx, ny)               // -1..1 (y up). Window pointer is tracked automatically unless { pointer:false }
//   bg.pause(true|false)               // a full-screen game is open: stop the loop, hide the canvases
//   bg.destroy()
//
// Layers (both transparent-stacked inside `container`): aurora canvas (WebGL1 shader, half res) + one three.js canvas.
// Objects live at three depths: back (small, sharp), mid (large, sharp), near (huge, soft focus via a blurred
// half-res pass). Homes are laid out around the focus rect so nothing parks on the pass.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createFx, budgetDPR } from '../../flow/d/fx.js';
import { buildResult, COATINGS, dumplingGeo } from '../../flow/d/elements.js';
import { BG, L_FRAG } from '../../flow/d/bgtune.js';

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
const DEPTH = { back: [-7.5, -4.5], mid: [-1.6, 1.4], near: [5.2, 6.4] };
const CAM_Z = 12, FOV = 35;

// ------------------------------------------------------------------ utils
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeIO = (t) => { t = clamp(t, 0, 1); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeBack = (t) => { t = clamp(t, 0, 1); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const easeElastic = (t) => { t = clamp(t, 0, 1); return t === 0 || t === 1 ? t : Math.pow(2, -9 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI) / 3.2) + 1; };
class Sp { // damped spring, substepped
  constructor(k, c) { this.k = k; this.c = c; this.x = 0; this.v = 0; }
  step(dt) { if (Math.abs(this.x) < 1e-5 && Math.abs(this.v) < 1e-5) { this.x = this.v = 0; return 0; } const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (-this.k * this.x - this.c * this.v) * h; this.x += this.v * h; } return this.x; }
}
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
    const b = this.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const vs = sh(gl.VERTEX_SHADER, A_VERT);
    // both styles compiled up front; which one runs (and Liquid's settings) comes from the pass's bgtune.js
    const prog = (src, names) => {
      const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, src)); gl.linkProgram(pr);
      const u = {}; names.forEach((k) => (u[k] = gl.getUniformLocation(pr, k)));
      return { pr, u, loc: gl.getAttribLocation(pr, 'p') };
    };
    this.progs = {
      rings: prog(A_FRAG, ['uRes', 'uT', 'uC', 'uBg', 'uInt', 'uScale', 'uFocus', 'uSpread', 'uPtr', 'uMode', 'uCenter']),
      liquid: prog(L_FRAG, ['uRes', 'uT', 'uC', 'uBg', 'uInt', 'uScale', 'uWarp', 'uHole', 'uGrain', 'uBright']),
    };
    this.time = 20 + Math.random() * 60; this.ltime = 20 + Math.random() * 60;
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
    const go = (dt / 1000) * (1 + this.pulse * 1.5) * (this.reduced ? 0 : 1);
    this.time += go * c.speed; this.ltime += go * BG.speed;
    const P = BG.style === 'liquid' ? this.progs.liquid : this.progs.rings;
    gl.useProgram(P.pr); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.enableVertexAttribArray(P.loc); gl.vertexAttribPointer(P.loc, 2, gl.FLOAT, false, 0, 0);
    if (P === this.progs.liquid) {
      const u = P.u;
      gl.uniform2f(u.uRes, this.c.width, this.c.height); gl.uniform1f(u.uT, this.ltime);
      gl.uniform3fv(u.uC, c.col); gl.uniform3fv(u.uBg, c.bg); gl.uniform1f(u.uInt, c.intensity * (1 + this.pulse * .6));
      gl.uniform1f(u.uScale, BG.scale); gl.uniform1f(u.uWarp, BG.warp); gl.uniform1f(u.uHole, BG.hole);
      gl.uniform1f(u.uGrain, BG.grain); gl.uniform1f(u.uBright, BG.bright);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }
    this.u = P.u;
    gl.uniform2f(this.u.uRes, this.c.width, this.c.height);
    gl.uniform1f(this.u.uT, this.time);
    gl.uniform3fv(this.u.uC, c.col); gl.uniform3fv(this.u.uBg, c.bg);
    gl.uniform1f(this.u.uInt, c.intensity * (1 + this.pulse * .6)); gl.uniform1f(this.u.uScale, c.scale * (1 + this.pulse * .12) * clamp(.55 + .45 * (this.c.width / this.c.height) / 1.2, .72, 1)); // portrait: tighter bloom
    gl.uniform2f(this.u.uFocus, c.focus[0], c.focus[1]); gl.uniform1f(this.u.uSpread, c.spread);
    gl.uniform2f(this.u.uPtr, ptr.x, ptr.y); gl.uniform1f(this.u.uMode, c.mode);
    gl.uniform2f(this.u.uCenter, this.center[0], this.center[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  destroy() { const gl = this.gl; if (!gl) return; Object.values(this.progs).forEach((p) => gl.deleteProgram(p.pr)); gl.deleteBuffer(this.buf); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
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
    uniforms: { uT: { value: Math.random() * 10 }, uA: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vec4 wp = modelMatrix * vec4(position,1.); vP = position; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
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
      return { node, mats: [m], tick: (t) => { m.uniforms.uT.value = t; } };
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
          const w = new THREE.Mesh(wireG(), wireM); w.position.y = 1.1; w.scale.y = 40; n.add(w);
          const FN = 34, fp = new Float32Array(FN * 3), fc = new Float32Array(FN * 3), fg = new THREE.BufferGeometry();
          for (let k = 0; k < FN; k++) {
            const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = 1.25 + Math.random() * 1.6, s = Math.sqrt(1 - u * u);
            fp.set([Math.cos(th) * s * r, u * r * .8, Math.sin(th) * s * r], k * 3); fc.set([1, 1, 1], k * 3);
          }
          fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
          const pts = new THREE.Points(fg, fm); n.add(pts); this.fleckGeo = fg; this.flecks = fc;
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
      return { node, mats: [glass, foilM, labelM, corkM], cork, dispose: () => { labelGeo.dispose(); corkGeos.forEach((g) => g.dispose()); } };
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
      return { node, mats: [brass, brass2, cordM, skirtM], bell, rim, tassel, dispose: () => tg.forEach((g) => g.dispose()) };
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
        node, mats: [m, gold, tasselM, strM, haloM],
        extras(n) {
          const w = new THREE.Mesh(wireG(), strM); w.position.y = .76; w.scale.y = 40; n.add(w);
          const halo = new THREE.Sprite(haloM); halo.scale.setScalar(3.4); n.add(halo);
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
      return { node, mats, btn: btnM, dispose: () => bg.dispose() };
    },
  };
  return { B, dispose: () => own.forEach((x) => x.dispose()) };
}

// resting orientation + motion personality per kind
const POSE = {
  drink: () => ({ e: [.08, 0, R(-.06, .06)], spin: 0, sway: .07 }),
  ticket: () => ({ e: [-.12, R(-.12, .12), R(.06, .14)], spin: 0, sway: .06 }),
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
  container.prepend(root);
  const sfx = opts.sfx || null;
  const overHost = opts.overlay || null;
  let oCan = null, octx = null, oDirty = false;
  if (overHost) {
    oCan = document.createElement('canvas'); oCan.className = 'fx-charms';
    Object.assign(oCan.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' });
    overHost.appendChild(oCan); octx = oCan.getContext('2d');
  }
  let passRect = null;  // live pass rect (viewport px), read every frame
  const fx = overHost ? createFx(overHost, { getPass: () => passRect, onSplat: () => sfx?.splat() }) : null;

  let W = Math.max(1, container.clientWidth), H = Math.max(1, container.clientHeight);
  const aurora = new Aurora(aCan, reduced); aurora.set(grad, 0); aurora.resize(W, H);

  // ---------- three
  const renderer = new THREE.WebGLRenderer({ canvas: tCan, alpha: true, antialias: true, powerPreference: 'high-performance' });
  // phones 2x (the ticket's print needs it); big screens capped by total pixels (see fx.js)
  // resolution: start at the pixel budget (smooth anywhere), then step up toward the screen's own density
  // while frames keep pace; step back down (and stay there) if they don't. Phones start and stay at 2x.
  let dprNow = budgetDPR(W, H), dprCeil = Math.min(devicePixelRatio || 1, 2), fT = [], fPrev = 0;
  const DPR = () => dprNow;
  const adaptRes = (now) => {
    const d = now - fPrev; fPrev = now;
    if (d > 100 || document.hidden) { fT.length = 0; return; }   // paused, hidden, a hitch: start over
    fT.push(d); if (fT.length < 90) return;
    fT.sort((x, y) => x - y); const med = fT[45], ref = Math.min(16.7, fT[4]); fT.length = 0;
    const floor = budgetDPR(W, H);
    let next = dprNow;
    if (med > ref * 1.3 && dprNow > floor) { next = Math.max(floor, dprNow - .25); dprCeil = next; }
    else if (med < ref * 1.12 && dprNow < dprCeil) next = Math.min(dprCeil, dprNow + .25);
    if (next === dprNow) return;
    dprNow = next; renderer.setPixelRatio(dprNow); renderer.setSize(W, H, false); sizeRT();
    if (oCan) { oCan.width = tCan.width; oCan.height = tCan.height; oDirty = true; }
  };
  renderer.setPixelRatio(DPR()); renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0); renderer.autoClear = false;
  const sizeOverlay = () => { if (oCan) { oCan.width = tCan.width; oCan.height = tCan.height; } fx?.resize(W, H); };
  sizeOverlay();
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, W / H, .1, 80); camera.position.set(0, 0, CAM_Z);
  const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const halfH = (z) => (CAM_Z - z) * TAN;
  // charms: CSS-px space (origin bottom-left, y up) seen by a fixed camera, drawn above the pass
  const CH = 2;
  const charmCam = new THREE.PerspectiveCamera(FOV, W / H, .1, 80); charmCam.position.set(0, 0, CAM_Z); charmCam.layers.set(CH);
  const charmRoot = new THREE.Group(); scene.add(charmRoot);
  const placeRoot = () => { const hh = halfH(0); charmRoot.position.set(-hh * (W / H), -hh, 0); charmRoot.scale.setScalar(2 * hh / H); charmCam.aspect = W / H; charmCam.updateProjectionMatrix(); };
  placeRoot();
  const setLayer = (o, l) => o.traverse((x) => x.layers.set(l));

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
  const rtA = new THREE.WebGLRenderTarget(2, 2, rtOpts), rtB = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
  const quadGeo = new THREE.PlaneGeometry(2, 2), qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const blurMat = new THREE.ShaderMaterial({ vertexShader: Q_VERT, fragmentShader: BLUR_FRAG, uniforms: { tMap: { value: null }, uStep: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false, toneMapped: false });
  const compMat = new THREE.ShaderMaterial({ vertexShader: Q_VERT, fragmentShader: COMP_FRAG, uniforms: { tMap: { value: rtA.texture }, uOp: { value: 1 } }, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  const quad = new THREE.Mesh(quadGeo, blurMat); quad.frustumCulled = false;
  const qScene = new THREE.Scene(); qScene.add(quad);
  const sizeRT = () => { const s = DPR() * .5; rtA.setSize(Math.max(2, Math.round(W * s)), Math.max(2, Math.round(H * s))); rtB.setSize(rtA.width, rtA.height); };
  sizeRT();

  const lib = makeLibrary();

  // ---------- state
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  let focusRect = null, focusEl = null;      // container-relative px {x,y,w,h}
  let objects = [], dying = [], fly = null, nextFly = reduced ? Infinity : 3.5;
  let time = 0, last = performance.now(), raf = 0, visible = true, held = false, alive = true, gradTween = null;
  const mobile = () => W < 760 || matchMedia('(hover: none)').matches;
  const aspect = () => W / H;
  const sizeK = () => clamp(aspect() * 1.3, .62, 1);

  // ---------- objects
  const makeObj = (kind, cls, frac, o = {}, layer = cls === 'near' ? 1 : 0) => {
    const b = o.b || lib.B[kind](o);
    const node = b.node;
    const box = new THREE.Box3().setFromObject(node), sph = box.getBoundingSphere(new THREE.Sphere());
    node.position.sub(sph.center);
    b.extras?.(node);
    const norm = new THREE.Group(); norm.scale.setScalar(1 / sph.radius); norm.add(node);
    const tilt = new THREE.Group(), outer = new THREE.Group();
    tilt.add(norm); outer.add(tilt);
    const pose = (POSE[kind] || POSE.drink)();
    tilt.rotation.set(...pose.e);
    outer.traverse((x) => x.layers.set(layer));
    const obj = {
      kind, cls, frac, o, b, outer, tilt, norm, pose, layer, ph: Math.random() * 100,
      size: 1, home: new THREE.Vector3(), cur: null, kick: new THREE.Vector3(), kv: new THREE.Vector3(), spinV: 0,
      appear: 0, appearV: 0, delay: 0,
      // reactions: squash (jelly), hop (in sizes), roll; lantern pendulum; bubble pop; hover; screen-space circle
      j: { sq: new Sp(kind === 'bubble' ? 520 : 320, kind === 'bubble' ? 5 : 7.5), hop: new Sp(70, 7), rz: new Sp(46, 3.6), sa: 0, sv: 0 },
      pop: null, corkFree: null, recork: null, flash: 0, hover: 0, hoverT: 0, sx: -999, sy: -999, sr: 0,
    };
    b.tint?.(cols);
    return obj;
  };
  const disposeObj = (o) => { scene.remove(o.outer); if (o.b.cork?.parent === scene) scene.remove(o.b.cork); o.b.mats.forEach((m) => m.dispose()); o.b.dispose?.(); };

  const listFor = (name) => {
    const all = (SETS[name] || []).filter(([k]) => !(opts.skip || []).includes(k));   // opts.skip: kinds left out (phones: the big ones)
    const lo = mobile() ? 3 : 3, hi = Math.min(all.length, mobile() ? 7 : 10);
    const n = Math.round(lerp(lo, hi, density));
    return all.slice(0, Math.min(all.length, n));
  };

  // place homes around the focus rect: seeded best-of-N in an isotropic screen space (x scaled by aspect, y in -1..1)
  const layout = (snap = false) => {
    const A = aspect(), portrait = A < .8, k = sizeK() * (opts.scale ?? 1), rand = rng(1234 + setName.length * 77 + Math.round(A * 10));
    let fr = null;
    if (focusRect) {
      const pad = Math.min(W, H) * .02;
      const zx = focusRect.w * .14, zb = focusRect.w * .6; // keep the charm zone (below + beside the pass) clear too
      fr = { x0: ((focusRect.x - pad - zx) / W * 2 - 1) * A, x1: ((focusRect.x + focusRect.w + pad + zx) / W * 2 - 1) * A, y0: 1 - (focusRect.y + focusRect.h + pad + zb) / H * 2, y1: 1 - (focusRect.y - pad) / H * 2 };
    }
    const placed = [];
    resultZones = zonesFor(A);
    // calm zones: every class keeps clear of these (text the room must not sit on)
    const cb = container.getBoundingClientRect();
    const calmZ = (opts.calm || []).filter(Boolean).map((el) => {
      const r = el.getBoundingClientRect(), x = r.left - cb.left, y = r.top - cb.top;
      return { x0: (x / W * 2 - 1) * A, x1: ((x + r.width) / W * 2 - 1) * A, y0: 1 - (y + r.height) / H * 2, y1: 1 - y / H * 2 };
    });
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
          const allow = portrait ? { back: -.25, mid: -.12, near: .2 }[o.cls] : { back: .55, mid: .8, near: .6 }[o.cls];
          const pen = r * allow - d;
          if (pen > 0) s += (pen / r) * (o.cls === 'near' ? 3 : 6);
        }
        for (const p of placed) {
          const d = Math.hypot(X - p.X, Y - p.Y), want = (r + p.r) * (p.cls === o.cls ? 1.2 : .8);
          if (d < want) s += (want - d) / want * 4;
        }
        if (o.cls !== 'back') for (const z of resultZones) { // keep the results readable
          const dx = Math.max(z.x0 - X, 0, X - z.x1), dy = Math.max(z.y0 - Y, 0, Y - z.y1), d = Math.hypot(dx, dy);
          const pen = r * (o.cls === 'near' ? .9 : .6) - d; if (pen > 0) s += (pen / r) * (o.cls === 'near' ? 5 : 4);
        }
        for (const z of calmZ) {
          const dx = Math.max(z.x0 - X, 0, X - z.x1), dy = Math.max(z.y0 - Y, 0, Y - z.y1);
          const inside = dx === 0 && dy === 0;
          const d = inside ? -Math.min(X - z.x0, z.x1 - X, Y - z.y0, z.y1 - Y) : Math.hypot(dx, dy);
          const pen = r * .9 - d; if (pen > 0) s += (pen / r) * 9;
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

  let setToken = 0;
  const setObjects = async (name, first = false) => {
    if (!SETS[name]) name = 'mix';
    const tok = ++setToken; setName = name;
    const old = objects; objects = [];
    old.forEach((o) => { o.leaving = true; if (reduced) o.appear = 0; dying.push(o); });
    if (fly) { fly.leaving = true; dying.push(fly); fly = null; }
    const next = listFor(name).map(([k, c, f, o]) => makeObj(k, c, f, o));
    await compileThen(next);
    if (tok !== setToken || !alive) { next.forEach(disposeObj); return; }
    objects = next;
    layout(true);
    objects.forEach((o, i) => { o.appear = reduced ? 1 : 0; o.delay = first ? .15 + i * .12 : .5 + i * .1; scene.add(o.outer); });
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
  const doBurst = (cx, cy) => {
    const r = container.getBoundingClientRect();
    const nx = ((cx ?? r.left + W / 2) - r.left) / W * 2 - 1, ny = -(((cy ?? r.top + H / 2) - r.top) / H * 2 - 1);
    aurora.pulse = Math.min(1.4, aurora.pulse + 1);
    if (reduced) { requestFrame(1200); return; }
    ray.setFromCamera(new THREE.Vector2(nx, ny), camera); ray.ray.intersectPlane(plane, hit);
    burst.forEach((b, i) => {
      const a = Math.random() * Math.PI * 2, sp = R(2.2, 6.5);
      b.p.copy(hit); b.v.set(Math.cos(a) * sp, Math.sin(a) * sp * .85 + 1.2, R(-1, 3.2));
      b.life = R(2.6, 3.8); b.t = 0; b.max = R(.09, .26) * (i < 4 ? 1.6 : 1);
    });
    // shove the floaters away from the burst
    const hp = new THREE.Vector3();
    objects.forEach((o) => {
      hp.copy(hit).setZ(o.outer.position.z);
      const d = o.outer.position.clone().sub(hp); const dist = Math.max(.6, d.length());
      d.setZ(0).normalize().multiplyScalar(5 / (1 + dist * .5));
      o.kv.add(d); o.spinV += R(1.5, 3) * (Math.random() < .5 ? -1 : 1);
    });
  };

  // ================================================================ play: reactions to taps
  const toScreen = (v) => { tmp3.copy(v).project(camera); return [(tmp3.x + 1) / 2 * W, (1 - tmp3.y) / 2 * H]; };
  const qW = new THREE.Quaternion(), upV = new THREE.Vector3(), corkW = new THREE.Vector3(), CORK_HOME = new THREE.Vector3(0, 3.38, 0);
  let busyUntil = 0;
  const busy = (ms = 3000) => { busyUntil = Math.max(busyUntil, performance.now() + ms); requestFrame(ms); };

  const popBottle = (o) => {
    const cork = o.b.cork;
    o.b.node.getWorldQuaternion(qW); upV.set(0, 1, 0).applyQuaternion(qW).normalize();
    cork.getWorldPosition(corkW);
    const s = o.size;
    scene.attach(cork);
    o.corkFree = { t: 0, v: upV.clone().multiplyScalar(s * R(9, 11)).add(new THREE.Vector3(R(-1, 1), R(0, 1), R(0, 2)).multiplyScalar(s)), spin: new THREE.Vector3(R(8, 16), R(-6, 6), R(-10, 10)), g: s * 14, s0: cork.scale.x };
    // recoil
    o.kv.addScaledVector(upV, -s * 2.2); o.j.rz.v += (upV.x > 0 ? 1 : -1) * 2.6; o.j.sq.v -= 2.5;
    // foam: from the neck, in screen space, onto the glass
    const [nx, ny] = toScreen(corkW), [ex, ey] = toScreen(corkW.clone().addScaledVector(upV, s));
    let dx = ex - nx, dy = ey - ny; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
    fx?.spray(nx, ny, dx, dy, mobile() ? .85 : 1);
    aurora.pulse = Math.min(.3, aurora.pulse + .15);
    sfx?.pop();
  };
  function stepCork(o, dt) {
    const cork = o.b.cork;
    if (o.corkFree) {
      const c = o.corkFree; c.t += dt;
      c.v.y -= c.g * dt; cork.position.addScaledVector(c.v, dt);
      cork.rotation.x += c.spin.x * dt; cork.rotation.y += c.spin.y * dt; cork.rotation.z += c.spin.z * dt;
      cork.scale.setScalar(Math.max(1e-4, c.s0 * (1 - ss(1.2, 1.7, c.t))));
      if (c.t > 2.4) { o.b.node.add(cork); cork.position.copy(CORK_HOME); cork.rotation.set(0, 0, 0); cork.scale.setScalar(1e-4); o.corkFree = null; o.recork = 0; }
    } else if (o.recork != null) {
      o.recork += dt; cork.scale.setScalar(Math.max(1e-4, easeBack(o.recork / .5)));
      if (o.recork > .5) { cork.scale.setScalar(1); o.recork = null; }
    }
  }
  function burstBubble(o) {
    fx?.ring(o.sx, o.sy, { r0: o.sr * .8, r1: o.sr * 1.5, dur: .5, color: '#ffffff', width: 1.5 });
    fx?.ring(o.sx, o.sy, { r0: o.sr * .5, r1: o.sr * 1.2, dur: .7, color: cols[1].getStyle(), width: 1, delay: .05 });
    fx?.mist(o.sx, o.sy, o.sr * .85, Math.round(clamp(o.sr / 3, 16, 46)));
    sfx?.bubble();
  }
  const swingLantern = (o, x) => {
    // aim for the nearest lantern within reach so they knock; otherwise swing away from the tap
    let tgt = null, best = 1e9;
    objects.forEach((q) => { if (q === o || q.kind !== 'lantern' || q.leaving) return; const d = Math.hypot(q.sx - o.sx, q.sy - o.sy); if (d < best) { best = d; tgt = q; } });
    let dir = x < o.sx ? 1 : -1, A = .5;
    if (tgt) { const travel = best - (o.sr + tgt.sr) * .45; if (travel < o.sr * 3.2 * .78) { dir = Math.sign(tgt.sx - o.sx) || 1; A = Math.asin(clamp(travel / (o.sr * 3.2), .15, .78)) + .12; } }
    o.j.sv += dir * A * 2.83; o.j.sq.v -= 1.2; sfx?.swish();
  };
  const knocks = (now) => {
    const ls = objects.filter((q) => q.kind === 'lantern' && !q.leaving && q.appear > .8);
    for (let i = 0; i < ls.length; i++) for (let k = i + 1; k < ls.length; k++) {
      const a = ls[i], b = ls[k], d = Math.hypot(b.sx - a.sx, b.sy - a.sy);
      if (d > (a.sr + b.sr) * .62) continue;
      const rel = (a.j.sv - b.j.sv) * Math.sign(b.sx - a.sx);
      if (rel < .12 || now - (a.knock || 0) < 220) continue;
      const va = a.j.sv, vb = b.j.sv; a.j.sv = vb * .82 - Math.sign(b.sx - a.sx) * .15; b.j.sv = va * .82 + Math.sign(b.sx - a.sx) * .15;
      a.j.sq.v -= 1.5; b.j.sq.v -= 1.5; a.knock = b.knock = now;
      sfx?.knock(clamp(rel / 1.6, .3, 1));
    }
  };
  const react = (o, x, y) => {
    const side = x < o.sx ? 1 : -1;
    switch (o.kind) {
      case 'bottle': if (!o.corkFree && o.recork == null) popBottle(o); else { o.j.rz.v += side * 3; sfx?.clink(); } break;
      case 'disco': o.spinV += 7; o.j.hop.v += .7; fx?.flecks(o.sx, o.sy, 1.3); sfx?.disco(); break;
      case 'lantern': swingLantern(o, x); break;
      case 'bubble': if (!o.pop) { o.pop = { t: 0 }; o.j.sq.v += 9; sfx?.wobble(); } else if (o.pop.t < .2) o.pop.t = .2; break;
      case 'dumpling': o.j.sq.v -= 9; o.j.hop.v += 2.2; o.spinV += side * 3; sfx?.squish(o.layer ? .8 : 1.1); break;
      case 'mic': o.j.hop.v += 3; o.j.rz.v += side * 5; o.j.sq.v -= 3; o.flash = 1; sfx?.squeal();
        [0, .12, .24].forEach((d) => fx?.ring(o.sx, o.sy, { r0: o.sr * .5, r1: o.sr * 1.9, dur: .7, delay: d, color: cols[d ? 2 : 0].getStyle(), width: 1.5 })); break;
      case 'bauble': o.j.rz.v += side * 5; o.spinV += 6; o.j.hop.v += 1; sfx?.jingle(); break;
      case 'coupe': o.j.rz.v += side * 4; o.j.sq.v -= 3; sfx?.clink(); break;
      case 'drink': o.j.rz.v += side * 3; o.j.sq.v -= 2.5; o.j.hop.v += 1; o.b.node.userData?.poke?.(1); sfx?.clink(); break;
      case 'bugle': { // the boss's attempt: the recording, and a wheezy wobble + bell shake driven by its loudness
        const b = sfx?.bugle ? sfx.bugle() : { dur: 3.85, level: () => .5 };
        o.wheeze = { t: 0, dur: b.dur, level: b.level, lv: 0 }; o.j.hop.v += .8; o.j.rz.v += side * 1.2; busy(b.dur * 1000 + 600); break;
      }
      default: o.j.sq.v -= 4;
    }
  };
  const pick = (x, y) => {
    let best = null, bs = Infinity;
    for (const o of [...objects, ...anchored]) {
      if (o.leaving || !o.outer.visible || o.appear < .5 || o.sr < 4 || (o.pop && o.pop.t > .26)) continue;
      const q = Math.hypot(x - o.sx, y - o.sy) / o.sr;
      const lim = o.kind === 'bottle' || o.kind === 'mic' ? .62 : .82;
      if (q > lim) continue;
      const sc = q + (o.layer ? .35 : 0);
      if (sc < bs) { bs = sc; best = o; }
    }
    return best;
  };
  const isUI = (el) => el && el.closest && el.closest('button, a, input, textarea, select, label, [data-ui]');
  const inRect = (x, y, r) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

  // ================================================================ results: foreground layer of the scene, around the pass
  const RZ = 3.4;                       // in front of the mid objects (-1.6..1.4), behind the soft near layer (5.2+)
  const pieces = [];                    // { kind, el, outer, slot(P) -> {x, y, s, rx, ry, rz, dz}, j, drop, cur }
  let resultsOn = true, rtime = 0, ctime = 0, resultZones = [], drinkStyle = opts.drinkStyle || 'martini';
  const payloads = {};
  const readPass = () => {
    if (!(focusEl instanceof Element)) { passRect = focusRect; return; }
    const r = focusEl.getBoundingClientRect(), c = container.getBoundingClientRect();
    passRect = r.width > 0 ? { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height } : null;
  };
  // slots in viewport px around the pass rect P. s = px size of the element's larger side.
  // dumplings: few and big (the bg's mid dumpling size), peeking from behind the pass edges. [x, y, size] from P.
  const DUMP_M = [(P, H) => [P.x + P.w * .5, P.y + P.h + clamp((H - P.y - P.h) * .36, 50, 90), 116], (P) => [P.x - 4, P.y + P.h * .42, 124], (P) => [P.x + P.w * .1, P.y + 2, 112]];
  const DUMP_D = [(P, H, k) => [P.x + P.w * .16, P.y + P.h + 34 * k, 210 * k], (P, H, k) => [P.x + P.w + 70 * k, P.y + 26 * k, 190 * k], (P, H, k) => [P.x - 120 * k, P.y + P.h * .56, 180 * k]];
  const slotFor = (kind, i = 0) => (P) => {
    const m = mobile(), Pb = P.y + P.h, k = clamp(P.h / 640, .8, 1.15);
    if (kind === 'drink') {
      if (m) { const free = H - Pb - 46, sz = clamp(free - 6, 120, 250); return { x: P.x + P.w - sz * .36, y: H - 46 - sz / 2, s: sz, rx: .12, ry: 0, rz: 0, dz: .4 }; }
      const sz = clamp(P.h * .62, 250, 440), et = drinkStyle === 'etched', gm = !!payloads.drink?.model; return { x: P.x + P.w + sz * (et || gm ? .42 : .2), y: Pb + sz * .08 - sz / 2 + 60, s: sz * (et ? .9 : 1), rx: .1, ry: et || gm ? 0 : Math.PI, rz: 0, dz: .4 };
    }
    if (kind === 'karaoke') {   // the mic: peeks over the pass's top-right corner on phones, top-left on desktop
      if (m) { const sz = 156; return { x: P.x + P.w - 46, y: P.y + 34, s: sz, rx: 0, ry: 0, rz: -.2, dz: -.5 }; }
      const sz = clamp(P.h * .62, 260, 420); return { x: P.x - sz * .16, y: P.y + sz * .32, s: sz, rx: 0, ry: 0, rz: 0, dz: -.6 };
    }
    const [x, y, sz] = (m ? DUMP_M : DUMP_D)[i % 3](P, H, k);
    return { x, y, s: sz, rx: 0, ry: 0, rz: 0, dz: (i % 3) * .2 };
  };
  // result zones in the isotropic layout space (for keeping near objects off them)
  const zonesFor = (A) => {
    readPass(); if (!passRect) return [];
    return pieces.map((p) => {
      const q = p.slot(passRect), hw = q.s * .5;
      return { x0: ((q.x - hw) / W * 2 - 1) * A, x1: ((q.x + hw) / W * 2 - 1) * A, y0: 1 - (q.y + hw) / H * 2, y1: 1 - (q.y - hw) / H * 2 };
    });
  };
  const mkPiece = (kind, el, slot) => {
    const outer = new THREE.Group(); outer.add(el); outer.traverse((x) => x.layers.set(0));
    return { kind, el, outer, slot, j: { sq: new Sp(330, 8), hop: new Sp(120, 9), rz: new Sp(60, 4.5) }, spin: 0, spinA: 0, drop: null, cur: null, ph: Math.random() * 10 };
  };
  const clearKind = (kind) => {
    for (let i = pieces.length - 1; i >= 0; i--) if (pieces[i].kind === kind) { const p = pieces[i]; scene.remove(p.outer); p.dispose?.(); pieces.splice(i, 1); }
  };
  const setResult = async (kind, payload, { arrive = true } = {}) => {
    clearKind(kind);
    payloads[kind] = payload || null;
    if (!payload) { busy(300); return; }
    const made = [];
    if (kind === 'dumplings') {
      const pile = buildResult('dumplings', payload);
      pile.userData.items.slice(0, 3).forEach((item, i) => {
        item.parent.remove(item); item.position.set(0, 0, 0);
        const b = new THREE.Box3().setFromObject(item), sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
        const holder = new THREE.Group(), inner = new THREE.Group(); inner.add(item); item.position.sub(c);
        inner.scale.setScalar(1 / Math.max(sz.x, sz.y)); holder.add(inner);
        const p = mkPiece('dumplings', holder, slotFor('dumplings', i)); p.idx = i; made.push(p);
      });
      const disp = pile.userData.dispose; made[0].dispose = disp;
    } else {
      const el = buildResult(kind, payload, { drinkStyle }); el.userData.prepare?.(renderer); const p = mkPiece(kind, el, slotFor(kind)); p.dispose = () => el.userData.dispose(); made.push(p);
    }
    const g = new THREE.Group(); made.forEach((p) => g.add(p.outer));
    try { await renderer.compileAsync(g, camera, scene); } catch (e) { /* optimisation only */ }
    made.forEach((p) => g.remove(p.outer));
    if (!alive || payloads[kind] !== payload) { made.forEach((p) => p.dispose?.()); return; }
    clearKind(kind);
    made.forEach((p, i) => {
      p.outer.visible = resultsOn; scene.add(p.outer); pieces.push(p);
      if (arrive && !reduced) p.drop = { y: -(H * .7 + 120 + i * 40), v: 0, delay: i * .12, land: 0 };
    });
    layout(); busy(4500);
  };
  const setDrinkStyle = (st) => { drinkStyle = st; if (payloads.drink) setResult('drink', payloads.drink, { arrive: false }); };
  const pokePiece = (p, x) => {
    const side = p.cur && x < p.cur.x ? 1 : -1;
    if (p.kind === 'drink') { p.j.rz.v += side * 2.6; p.j.sq.v -= 2; p.j.hop.v += 1.2; p.el.userData.poke?.(1); sfx?.clink(); }
    else if (p.kind === 'dumplings') { p.j.sq.v -= 9; p.j.hop.v += 3; p.spin += side * 7; sfx?.squish(1 + ((p.idx || 0) - 2) * .08); }
    else if (p.kind === 'karaoke') {
      p.j.hop.v += 3; p.j.rz.v += side * 4; p.j.sq.v -= 2.5; p.el.userData.poke?.(1);
      if (p.cur) [0, .12, .24].forEach((d) => fx?.ring(p.cur.x, p.cur.y - p.cur.s * .3, { r0: p.cur.s * .12, r1: p.cur.s * .6, dur: .7, delay: d, color: cols[d ? 2 : 0].getStyle(), width: 1.5 }));
      if (!opts.onResult?.('karaoke')) sfx?.squeal();
      return;
    }
    opts.onResult?.(p.kind);
  };
  const hitPiece = (x, y) => {
    if (!resultsOn || !pieces.length) return null;
    ray.setFromCamera(new THREE.Vector2(x / W * 2 - 1, -(y / H * 2 - 1)), camera);
    const hits = ray.intersectObjects(pieces.map((p) => p.outer), true);
    for (const h of hits) { let o = h.object; while (o && !pieces.some((p) => p.outer === o)) o = o.parent; if (o) return pieces.find((p) => p.outer === o); }
    return null;
  };
  const stepPieces = (dt) => {
    rtime += dt; readPass();
    if (!passRect) return;
    for (const p of pieces) {
      const q = p.slot(passRect);
      if (!p.cur) p.cur = { ...q }; else { const a = 1 - Math.exp(-dt * 7); for (const k of ['x', 'y', 's']) p.cur[k] += (q[k] - p.cur[k]) * a; Object.assign(p.cur, { rx: q.rx, ry: q.ry, rz: q.rz, dz: q.dz }); }
      const J = p.j; J.sq.step(dt); J.hop.step(dt); J.rz.step(dt);
      let dy = 0;
      if (p.drop) {
        const d = p.drop;
        if (d.delay > 0) { d.delay -= dt; dy = d.y; }
        else {
          d.v += 3000 * dt; d.y += d.v * dt;
          if (d.y >= 0) { d.y = 0; if (d.v > 220) { J.sq.v += d.v * .0028; J.rz.v += R(-.8, .8); sfx?.land(clamp(d.v / 1600, .15, 1)); d.v *= -.3; } else p.drop = null; }
          dy = p.drop ? d.y : 0;
        }
      }
      p.spin *= Math.exp(-dt * 2.5); p.spinA += p.spin * dt; if (p.kind !== 'dumplings') p.spinA *= Math.exp(-dt * 1.8);
      const z = RZ + (p.cur.dz || 0), hh = halfH(z), A = aspect(), u = 2 * hh / H;
      const sx = p.cur.x + (p.dx || 0), sy = p.cur.y + (p.dy || 0) + dy - J.hop.x * p.cur.s * .25;
      p.outer.position.set((sx / W * 2 - 1) * A * hh, (1 - sy / H * 2) * hh, z);
      const sc = Math.max(1e-4, p.cur.s * u);
      p.outer.scale.set(sc * (1 - J.sq.x * .5), sc * (1 + J.sq.x), sc * (1 - J.sq.x * .5));
      p.outer.rotation.set(p.cur.rx - ptr.y * .08, p.cur.ry + ptr.x * .22 + Math.sin(rtime * .4 + p.ph) * .07 + p.spinA, p.cur.rz + J.rz.x + Math.sin(rtime * .5 + p.ph) * .015);
      p.el.userData.tick?.(rtime, dt);
      p.outer.visible = resultsOn && !(p.drop && p.drop.delay > 0);
    }
  };

  // ================================================================ explosion: confetti of objects over the pass
  const CONF = ['bottle', 'lantern', 'dumpling', 'disco', 'mic', 'bauble', 'bubble', 'coupe', 'dumpling', 'bauble', 'lantern', 'disco'];
  let confPool = null, confetti = [];
  const buildConfetti = () => {
    const n = mobile() ? 22 : 32, list = [];
    for (let i = 0; i < n; i++) {
      const kind = CONF[i % CONF.length], b = lib.B[kind]({ c: i % 4, top: 0 });
      const node = b.node, sph = new THREE.Box3().setFromObject(node).getBoundingSphere(new THREE.Sphere());
      node.position.sub(sph.center);
      const norm = new THREE.Group(); norm.scale.setScalar(1 / sph.radius); norm.add(node);
      const g = new THREE.Group(); g.add(norm); setLayer(g, CH); b.tint?.(cols);
      list.push({ b, g, kind });
    }
    return list;
  };
  const prepareExplosion = async () => {
    if (confPool || reduced) return;
    confPool = buildConfetti();
    const g = new THREE.Group(); confPool.forEach((c) => g.add(c.g)); scene.add(g);
    try { await renderer.compileAsync(g, charmCam, scene); } catch (e) { /* optimisation only */ }
    confPool.forEach((c) => g.remove(c.g)); scene.remove(g);
  };
  const explode = (cx, cy) => {
    readPass();
    const p = passRect;
    cx ??= p ? p.x + p.w / 2 : W / 2; cy ??= p ? p.y + p.h / 2 : H / 2;
    doBurst(cx, cy);
    aurora.pulse = Math.min(1.8, aurora.pulse + 1.2);
    pieces.forEach((p) => { p.j.hop.v += R(4, 8); p.j.sq.v -= 4; p.spin += R(-8, 8); p.j.rz.v += R(-3, 3); p.el.userData.poke?.(1); });
    fx?.flecks(cx, cy, 1.6); fx?.mist(cx, cy, 40, 60);
    [0, .1, .22].forEach((d, i) => fx?.ring(cx, cy, { r0: 20, r1: Math.max(W, H) * (.45 + i * .15), dur: 1.1, delay: d, color: cols[i].getStyle(), width: 3 - i }));
    busy(5000);
    if (reduced) return;
    const pool = confPool || buildConfetti(); confPool = null;
    const k = clamp(Math.min(W, H) / 800, .55, 1.2);
    pool.forEach((c, i) => {
      const a = (i / pool.length) * Math.PI * 2 + R(-.2, .2), sp = R(700, 1600) * k;
      c.p = new THREE.Vector3(cx + R(-30, 30), H - cy + R(-30, 30), R(0, 60));
      c.v = new THREE.Vector3(Math.cos(a) * sp, Math.sin(a) * sp * .85 + 520 * k, R(-150, 450));
      c.size = R(24, 54) * k * (c.kind === "bottle" || c.kind === "mic" ? 1.4 : 1); c.spin = new THREE.Vector3(R(-7, 7), R(-7, 7), R(-7, 7));
      c.t = -i * .006; c.life = R(2.4, 3.6);
      c.g.position.copy(c.p); c.g.scale.setScalar(1e-4); charmRoot.add(c.g);
    });
    confetti.push(...pool);
  };
  const stepConfetti = (dt) => {
    for (let i = confetti.length - 1; i >= 0; i--) {
      const c = confetti[i]; c.t += dt; if (c.t < 0) continue;
      c.v.y -= 1700 * dt; c.v.multiplyScalar(Math.exp(-dt * .7)); c.p.addScaledVector(c.v, dt);
      c.g.position.copy(c.p);
      c.g.rotation.x += c.spin.x * dt; c.g.rotation.y += c.spin.y * dt; c.g.rotation.z += c.spin.z * dt;
      c.g.scale.setScalar(Math.max(1e-4, c.size * easeBack(c.t / .3) * (1 - ss(c.life - .5, c.life, c.t))));
      c.b.tick?.(ctime);
      if (c.t > c.life || c.p.y < -200) { charmRoot.remove(c.g); c.b.mats.forEach((m) => m.dispose()); c.b.dispose?.(); confetti.splice(i, 1); }
    }
  };

  // ================================================================ pointer: tap to play, hover affordance
  // front anchored objects sit above the page: they take taps first, even over UI
  const frontAt = (x, y) => {
    let best = null, bs = Infinity;
    for (const o of anchored) {
      if (!o.front || !o.outer.visible || o.appear < .5 || o.leaving) continue;
      const q = Math.hypot(x - o.sx, y - o.sy) / Math.max(1, o.sr);
      if (q < .5 && q < bs) { bs = q; best = o; }
    }
    return best;
  };

  // ---------- drag: grab any object, move it, throw it. A tap (no move) still plays its trick.
  let drag = null;
  const flung = new Set();
  const posOf = (t) => t.cur && t.slot ? [t.cur.x + (t.dx || 0), t.cur.y + (t.dy || 0)] : [t.sx, t.sy];
  const tapIt = (t, x, y) => { if (t.slot) { pokePiece(t, x); opts.onPoke?.(t.kind); } else { react(t, x, y); opts.onPoke?.(t.kind); } busy(); };
  const startDrag = (e, t) => {
    const x = e.clientX, y = e.clientY;
    drag = { t, id: e.pointerId, x0: x, y0: y, dx0: t.dx || 0, dy0: t.dy || 0, lx: x, ly: y, lt: performance.now(), vx: 0, vy: 0, moved: false };
    flung.delete(t); t.vx = t.vy = 0;
  };
  const onDragMove = (e) => {
    const d = drag; if (!d || e.pointerId !== d.id) return;
    const x = e.clientX, y = e.clientY, t = d.t, now = performance.now();
    if (!d.moved) {
      if (Math.hypot(x - d.x0, y - d.y0) < 7) return;
      d.moved = true; t.held = true; t.j.sq.v -= 2.5; if (!t.slot) t.hoverT = 1;
      document.body.style.cursor = 'grabbing'; sfx?.swish?.();
    }
    t.dx = d.dx0 + x - d.x0; t.dy = d.dy0 + y - d.y0;
    const dtm = Math.max(1, now - d.lt), k = .45;
    d.vx += ((x - d.lx) / dtm * 1000 - d.vx) * k; d.vy += ((y - d.ly) / dtm * 1000 - d.vy) * k;
    t.j.rz.v += clamp(-(x - d.lx) * .03, -1.2, 1.2);   // leans into the move
    d.lx = x; d.ly = y; d.lt = now;
    busy(800);
  };
  const onDragEnd = (e) => {
    const d = drag; if (!d || e.pointerId !== d.id) return;
    drag = null; const t = d.t; t.held = false;
    if (!d.moved) { if (e.type === 'pointerup') tapIt(t, e.clientX, e.clientY); return; }
    if (!t.slot && t !== hovered) t.hoverT = 0;
    document.body.style.cursor = '';
    if (performance.now() - d.lt > 90) d.vx = d.vy = 0;   // held still before letting go: it stays put
    t.vx = clamp(d.vx, -1800, 1800); t.vy = clamp(d.vy, -1800, 1800);
    t.j.sq.v += 2; if (Math.hypot(t.vx, t.vy) > 60) flung.add(t);
    busy(2500);
  };
  const stepFling = (dt) => {
    for (const t of flung) {
      t.dx += t.vx * dt; t.dy += t.vy * dt;
      const f = Math.exp(-dt * 3.4); t.vx *= f; t.vy *= f;
      const [x, y] = posOf(t), m = 20;   // bounce off the screen edges
      if ((x < m && t.vx < 0) || (x > W - m && t.vx > 0)) { t.vx *= -.55; t.j.sq.v -= 2; t.j.rz.v += t.vx * .004; }
      if ((y < m && t.vy < 0) || (y > H - m && t.vy > 0)) { t.vy *= -.55; t.j.sq.v += 2; }
      if (t.slot) t.spin += t.vx * dt * .004;
      if (Math.hypot(t.vx, t.vy) < 8) flung.delete(t);
    }
  };
  // phones: a finger on an object moves the object, not the page
  const onTouch = (e) => { const p = e.touches[0]; if (p && e.touches.length === 1 && grabbable(p.clientX, p.clientY, e.target)) e.preventDefault(); };
  // the wall: objects on a pass card or a poster just play (the rail swipes there); anywhere else they can be grabbed
  const grabbable = (x, y, target) => {
    const fo = frontAt(x, y); if (fo) return fo;
    if (isUI(target) || (opts.noDrag && target?.closest?.(opts.noDrag))) return null;
    return hitPiece(x, y) || pick(x, y);
  };
  const onDown = (e) => {
    if (!alive || (e.button != null && e.button > 0)) return;
    sfx?.unlock();
    const x = e.clientX, y = e.clientY;
    const t = grabbable(x, y, e.target);
    if (t) { startDrag(e, t); e.stopPropagation(); return; }   // the rail doesn't also start a swipe
    if (isUI(e.target)) return;
    const pc = hitPiece(x, y);
    if (pc) { pokePiece(pc, x); busy(); opts.onPoke?.(pc.kind); return; }
    const o = pick(x, y);
    if (o) { react(o, x, y); busy(); opts.onPoke?.(o.kind); }
  };
  let hovered = null, hoverCursor = false;
  const onHover = (e) => {
    if (e.pointerType !== 'mouse' || drag) return;
    const x = e.clientX, y = e.clientY;
    let hit = null, over = false;
    if (!isUI(e.target)) {
      over = !!hitPiece(x, y); if (!over) { hit = pick(x, y); over = !!hit; }
    }
    if (hit !== hovered) { if (hovered) hovered.hoverT = 0; hovered = hit; if (hit) { hit.hoverT = 1; busy(600); } }
    if (over !== hoverCursor) { hoverCursor = over; document.body.style.cursor = over ? 'pointer' : ''; }
  };
  addEventListener('pointerdown', onDown, true);
  addEventListener('pointermove', onDragMove, { passive: true });
  addEventListener('pointerup', onDragEnd); addEventListener('pointercancel', onDragEnd);
  addEventListener('touchstart', onTouch, { passive: false });
  addEventListener('pointermove', onHover, { passive: true });

  // ---------- frame
  const tmpV = new THREE.Vector3(), tmp3 = new THREE.Vector3();
  // soft objects fade with their appear (opacity on every material, restored exactly once fully in)
  const fadeObj = (o, ap) => {
    const a = ap >= .999 ? 1 : Math.max(0, ap);
    if (o.fadeA === a) return; o.fadeA = a;
    o.outer.traverse((x) => {
      if (!x.isMesh) return;
      (Array.isArray(x.material) ? x.material : [x.material]).forEach((m) => {
        const u = m.userData.op0 ||= { o: m.opacity, t: m.transparent };
        m.opacity = u.o * a; m.transparent = a < 1 ? true : u.t;
      });
    });
  };
  const stepObj = (o, dt) => {
    // appear / leave
    if (o.leaving) o.appear = Math.max(0, o.appear - dt / 1.1);
    else if (o.delay > 0) o.delay -= dt;
    else o.appear = Math.min(1, o.appear + dt / 1.6);
    const ap = o.leaving ? easeIO(o.appear) : easeOut(o.appear);
    // relocate softly when the layout changes
    if (!o.anchor) o.cur.lerp(o.home, 1 - Math.exp(-dt * .9));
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
    const lift = o.soft ? 0 : (1 - ap) * s * 1.2;
    o.outer.position.copy(o.cur).add(tmpV).add(o.kick); o.outer.position.y -= lift;
    if (o.dx || o.dy) { const u = 2 * halfH(o.outer.position.z) / H; o.outer.position.x += (o.dx || 0) * u; o.outer.position.y -= (o.dy || 0) * u; }   // dragged / thrown
    if (o.soft) o.outer.position.z -= (1 - ap) * 1.4;   // soft: comes forward out of the depth, no rise
    if (!o.anchor && scrollOff) o.outer.position.y += scrollOff * { back: .35, mid: .7, near: 1.3 }[o.cls] * 2 * halfH(o.cur.z) / H;
    // reactions
    const J = o.j; J.sq.step(dt); J.hop.step(dt); J.rz.step(dt);
    let sw = 0;
    if (o.kind === 'lantern') { // pendulum about a pivot far above: lateral swing + slight rise
      J.sv += (-8 * Math.sin(J.sa) - .42 * J.sv) * dt; J.sa += J.sv * dt; sw = J.sa;
      const L = s * 3.2; o.outer.position.x += Math.sin(sw) * L; o.outer.position.y += (1 - Math.cos(sw)) * L;
    }
    o.outer.position.y += J.hop.x * s;
    o.hover += (o.hoverT - o.hover) * (1 - Math.exp(-dt * 10));
    let pk = 1;
    if (o.pop) { // bubble: wobble -> pop -> gone -> elastic reform
      const p = o.pop; p.t += dt;
      if (p.t >= .2 && !p.popped) { p.popped = true; burstBubble(o); }
      pk = p.t < .2 ? 1 : p.t < .26 ? 1 - (p.t - .2) / .06 : p.t < 1.7 ? 0 : easeElastic((p.t - 1.7) / 1.1);
      if (p.t > 2.8) o.pop = null;
    }
    const sc = Math.max(1e-4, s * (o.soft ? .96 + .04 * ap : .35 + .65 * ap) * (1 + o.hover * .045) * pk);
    o.outer.scale.set(sc * (1 - J.sq.x * .5), sc * (1 + J.sq.x), sc * (1 - J.sq.x * .5));
    o.outer.rotation.z = sw + J.rz.x;
    o.outer.visible = ap > .002 && pk > .002;
    if (o.soft) fadeObj(o, ap);
    if (o.b.cork) stepCork(o, dt);
    if (o.b.btn) { o.flash *= Math.exp(-dt * 3); o.b.btn.emissiveIntensity = .6 + o.flash * 5; }
    if (o.wheeze) { // bugle: breathes with the recording; the bell shakes on the loud bits, the tassel flaps
      const w = o.wheeze; w.t += dt;
      const env = ss(0, .08, w.t) * (1 - ss(w.dur - .25, w.dur, w.t)), k = reduced ? .35 : 1;
      w.lv += (clamp(w.level(), 0, 1) * env - w.lv) * (1 - Math.exp(-dt * 18));
      const lv = w.lv * k, t2 = w.t;
      o.outer.scale.x *= 1 + lv * .07 * (.6 + .4 * Math.sin(t2 * 9.7)); o.outer.scale.y *= 1 - lv * .045;
      o.outer.rotation.z += lv * (.05 * Math.sin(t2 * 17.3) + .03 * Math.sin(t2 * 41)) + env * .04 * Math.sin(t2 * 2.3);
      o.outer.position.y += lv * o.size * .05 * Math.sin(t2 * 6.1);
      if (o.b.bell) { const sh = 1 + lv * .16 + lv * .05 * Math.sin(t2 * 53); o.b.bell.scale.set(sh, 1 + lv * .1, sh); o.b.bell.rotation.x = lv * .12 * Math.sin(t2 * 37); o.b.rim.scale.setScalar(sh); }
      if (o.b.tassel) o.b.tassel.rotation.z = lv * .6 * Math.sin(t2 * 11) + env * .15 * Math.sin(t2 * 3);
      if (w.t > w.dur) { o.wheeze = null; if (o.b.bell) { o.b.bell.scale.set(1, 1, 1); o.b.bell.rotation.x = 0; o.b.rim.scale.setScalar(1); } if (o.b.tassel) o.b.tassel.rotation.z = 0; }
    }
    // screen circle for picking
    tmp3.copy(o.outer.position).project(camera);
    o.sx = (tmp3.x + 1) / 2 * W; o.sy = (1 - tmp3.y) / 2 * H; o.sr = s * ap * pk / Math.max(.5, (camera.position.z - o.outer.position.z) * TAN) * H / 2;
    // rotation: spin + sway + pointer lean
    o.tilt.rotation.y += (o.pose.spin + o.spinV) * dt;
    o.tilt.rotation.x = o.pose.e[0] + Math.sin(t * .37 + ph) * o.pose.sway + ptr.y * -.12;
    o.tilt.rotation.z = o.pose.e[2] + Math.sin(t * .29 + ph * 1.3) * o.pose.sway * .8 + ptr.x * -.08;
    o.b.tick?.(t);
  };

  // ================================================================ anchored objects: live scene objects pinned to DOM elements
  // (the wall: drinks + dumplings around each pass, the bugle by the heading). They float, drift, spin and react
  // like the bg objects, and follow their element as the page scrolls. spec: { kind: 'drink'|'dumpling'|<bg kind>,
  // payload, drinkStyle, coating, shape (dumpling game), x, y (centre, in fractions of the element box), s (diameter in element widths),
  // z (depth), par (scroll parallax: + lags behind the element, - runs ahead) }
  const anchored = [];
  let scrollOff = 0, scrollV = 0, lastSY = typeof scrollY === 'number' ? scrollY : 0;
  const anchor = async (el, specs) => {
    const made = specs.map((sp) => {
      let b;
      if (sp.kind === 'drink') {
        const d = buildResult('drink', sp.payload, { drinkStyle: sp.drinkStyle }); d.userData.prepare?.(renderer);
        b = { node: d, mats: [], dispose: () => d.userData.dispose(), tick: (t) => d.userData.tick?.(t, 1 / 60) };
      } else if (sp.kind === 'ticket') {   // the karaoke ticket: floating paper (flow/d/ticket3d.js)
        const d = buildResult('karaoke', sp.payload, { ticket: sp.ticket });
        b = { node: d, mats: [], dispose: () => d.userData.dispose(), tick: (t) => d.userData.tick?.(t, 1 / 60) };
      } else if (sp.kind === 'dumpling' && COATINGS[sp.coating]) {
        b = lib.B.dumpling({}); const m = COATINGS[sp.coating]();
        b.node.traverse((x) => { if (x.isMesh) { x.material = m; if (sp.shape) { x.geometry = dumplingGeo(sp.shape); if (x.geometry.userData.sheet) m.side = THREE.DoubleSide; } } }); b.mats.forEach((q) => q.dispose()); b.mats = [m]; b.tint = null;
      }
      const o = makeObj(sp.kind, 'mid', 0, { ...(sp.o || {}), b });
      o.anchor = { el, ...sp }; o.appear = reduced ? 1 : 0; o.delay = reduced ? 0 : sp.delay ?? R(0, .25);
      o.soft = !!sp.soft;
      if (sp.front) { o.front = true; setLayer(o.outer, CH); }   // front: drawn on the overlay, above the DOM (the hero drink)
      return o;
    });
    await compileThen(made);
    if (!alive) { made.forEach(disposeObj); return { dispose() {} }; }
    made.forEach((o) => { anchored.push(o); scene.add(o.outer); });
    requestFrame(600);
    const dispose = () => { made.forEach((o) => { const i = anchored.indexOf(o); if (i >= 0) anchored.splice(i, 1); disposeObj(o); }); };
    // recede back into the scene the way bg objects leave: appear runs down (fade + back into depth), then dispose
    const exit = () => { made.forEach((o) => { o.leaving = true; }); busy(1400); setTimeout(dispose, 1300); };
    return { objects: made, dispose, exit };
  };
  const stepAnchored = (dt) => {
    if (!anchored.length) return;
    const c = container.getBoundingClientRect(), rects = new Map(), A = aspect();
    for (const o of anchored) {
      const a = o.anchor;
      let r = rects.get(a.el); if (!r) { r = a.el.getBoundingClientRect(); rects.set(a.el, r); }
      const sPx = a.vh ? a.vh * H : a.s * r.width, cy0 = r.top - c.top + r.height * a.y;
      const cx = r.left - c.left + r.width * a.x, cy = cy0 + (a.par || 0) * (r.top - c.top + r.height / 2 - H / 2);
      if (cy < -sPx * 1.2 || cy > H + sPx * 1.2 || cx < -sPx || cx > W + sPx) { o.outer.visible = false; o.seen = false; continue; }
      const z = a.z ?? 2.2, hh = halfH(z);
      o.home.set((cx / W * 2 - 1) * A * hh, (1 - cy / H * 2) * hh, z);
      if (!o.cur) o.cur = o.home.clone();
      if (!o.seen || reduced) { o.cur.copy(o.home); o.seen = true; } else o.cur.lerp(o.home, 1 - Math.exp(-dt * (a.lag ?? 9)));
      o.size = sPx / 2 * 2 * hh / H;
      stepObj(o, dt);
    }
  };
  const onScroll = () => requestFrame(400);
  if (opts.scroll) addEventListener('scroll', onScroll, { passive: true });

  let runUntil = 0;
  const requestFrame = (ms = 0) => { runUntil = Math.max(runUntil, performance.now() + ms); if (!raf && alive && visible && !held) raf = requestAnimationFrame(loop); };

  const render = () => {
    // 1) charms + confetti with the fixed camera, copied to the overlay canvas above the pass
    if (octx) {
      const has = charmRoot.children.some((g) => g.visible) || anchored.some((o) => o.front && o.outer.visible);
      if (has) {
        renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, charmCam);
        octx.clearRect(0, 0, oCan.width, oCan.height); octx.drawImage(tCan, 0, 0); oDirty = true;
      } else if (oDirty) { octx.clearRect(0, 0, oCan.width, oCan.height); oDirty = false; }
    }
    // 2) the background
    const hasNear = objects.some((o) => o.layer === 1 && o.outer.visible) || (fly && fly.outer.visible) || dying.some((o) => o.layer === 1 && o.outer.visible);
    if (hasNear) {
      camera.layers.set(1);
      renderer.setRenderTarget(rtA); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera);
      quad.material = blurMat;
      const px = Math.min(W, H) / 900 * 1.6;  // blur scales with viewport
      for (let pass = 0; pass < 2; pass++) {
        const st = px * (pass ? 2.2 : 1);
        blurMat.uniforms.tMap.value = rtA.texture; blurMat.uniforms.uStep.value.set(st / rtA.width, 0);
        renderer.setRenderTarget(rtB); renderer.clear(); renderer.render(qScene, qCam);
        blurMat.uniforms.tMap.value = rtB.texture; blurMat.uniforms.uStep.value.set(0, st / rtA.height);
        renderer.setRenderTarget(rtA); renderer.clear(); renderer.render(qScene, qCam);
      }
    }
    renderer.setRenderTarget(null); renderer.clear();
    camera.layers.set(0); renderer.render(scene, camera);
    if (hasNear) { quad.material = compMat; renderer.render(qScene, qCam); }
  };

  const loop = (now) => {
    raf = 0;
    if (!alive) return;
    adaptRes(now);
    const dtMs = Math.min(64, now - last); last = now;
    const dt = dtMs / 1000;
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
    // camera parallax
    camera.position.set(ptr.x * .6, ptr.y * .4, CAM_Z); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    // objects
    if (opts.scroll && dt > 0) { // scroll velocity -> a soft lag in the free objects (depth while the page moves)
      const sy = scrollY, v = (sy - lastSY) / dt; lastSY = sy;
      scrollV += (clamp(v, -4000, 4000) - scrollV) * (1 - Math.exp(-dt * 6));
      scrollOff = reduced ? 0 : clamp(scrollV * .035, -70, 70);
    }
    objects.forEach((o) => stepObj(o, dt));
    stepAnchored(dt);
    knocks(now);
    // results follow the live pass rect
    ctime += dt; stepPieces(dt);
    stepConfetti(dt);
    stepFling(dt);
    const fxOn = fx ? fx.tick(dt) : false;
    for (let i = dying.length - 1; i >= 0; i--) { const o = dying[i]; stepObj(o, dt); if (o.appear <= 0) { disposeObj(o); dying.splice(i, 1); } }
    if (fly) { stepObj(fly, dt); if (fly.done) { disposeObj(fly); fly = null; nextFly = time + R(14, 24); } }
    else if (time > nextFly && !reduced && !document.hidden) { nextFly = Infinity; spawnFly(); }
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
    render();
    const keep = !reduced || Math.abs(scrollV) > 2 || anchored.some((o) => o.outer.visible && o.appear < 1) || now < runUntil || now < busyUntil || fxOn || confetti.length || gradTween || aurora.busy || aurora.pulse > .01 || dying.length || objects.some((o) => o.appear < 1) || any;
    if (keep && visible && !held) raf = requestAnimationFrame(loop);
  };

  // ---------- gradient
  const setGradient = (g, ms = 1000) => {
    grad = resolveGradient(g);
    const dur = Math.max(0, ms);
    aurora.set(grad, dur);
    root.style.transitionDuration = dur + 'ms'; root.style.backgroundColor = grad.bg;
    const target = grad.colors.map((h) => new THREE.Color(h));
    fx?.setColors(grad.colors);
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
  const onResize = () => {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    if (w === W && h === H) return;
    const wasMobile = mobile(); W = w; H = h; dprNow = Math.max(budgetDPR(W, H), Math.min(dprNow, dprCeil)); fT.length = 0;
    renderer.setPixelRatio(DPR()); renderer.setSize(W, H, false); sizeRT(); sizeOverlay(); placeRoot();
    camera.aspect = W / H; camera.updateProjectionMatrix();
    aurora.resize(W, H); readFocus();
    if (wasMobile !== mobile()) setObjects(setName); else layout();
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
  fx?.setColors(grad.colors);
  if (opts.focus) focus(opts.focus);
  await setObjects(setName, true);
  last = performance.now(); requestFrame(600);

  return {
    get gradient() { return grad; },
    get objects() { return setName; },
    setGradient,
    setObjects: (s) => setObjects(s),
    setDensity: (d) => { density = clamp(d, 0, 1); return setObjects(setName); },
    burst: doBurst,
    focus,
    setResult,
    setDrinkStyle,
    anchor,
    get results() { return [...new Set(pieces.map((p) => p.kind))]; },
    get _pieces() { return pieces.map((p) => ({ k: p.kind, ...(p.cur ? { x: Math.round(p.cur.x), y: Math.round(p.cur.y), s: Math.round(p.cur.s) } : {}), v: p.outer.visible })); },
    // a game is open over the page: stop rendering and hide both canvases (two live WebGL contexts are too much on iPhone)
    pause(on) {
      held = !!on;
      root.style.visibility = held ? 'hidden' : ''; if (oCan) oCan.style.visibility = held ? 'hidden' : '';
      if (held) { cancelAnimationFrame(raf); raf = 0; } else { last = performance.now(); requestFrame(600); }
    },
    get paused() { return held; },
    frontAt: (x, y) => !!frontAt(x, y),
    pulse(v = .6) { aurora.pulse = Math.min(1.6, aurora.pulse + v); requestFrame(1500); },
    resultsVisible(v) { resultsOn = !!v; pieces.forEach((p) => (p.outer.visible = resultsOn)); busy(300); },
    pokeResult(kind) { pieces.filter((p) => p.kind === kind).forEach((p) => { p.j.hop.v += 2; p.j.sq.v -= 2; }); busy(); },
    prepareExplosion,
    explode,
    react(kind) { const o = objects.find((q) => q.kind === kind && !q.leaving); if (o) { react(o, o.sx - 1, o.sy); busy(); } return !!o; },
    get _fx() { return fx; },
    _tick(sec = 1) { for (let i = 0; i < sec * 60; i++) { cancelAnimationFrame(raf); raf = 0; loop(last + 1000 / 60); } },
    _debug: { spawn: () => spawnFly(), step(sec) { for (let i = 0; i < sec * 60; i++) { time += 1 / 60; objects.forEach((o) => stepObj(o, 1 / 60)); if (fly) { stepObj(fly, 1 / 60); } for (let j = dying.length - 1; j >= 0; j--) { stepObj(dying[j], 1 / 60); if (dying[j].appear <= 0) { disposeObj(dying[j]); dying.splice(j, 1); } } } render(); },  renderMs(n = 20) { const gl = renderer.getContext(), px = new Uint8Array(4); const t = performance.now(); for (let i = 0; i < n; i++) { render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - t) / n; }, get count() { return objects.length; }, get list() { return objects.map((o) => ({ k: o.kind, x: Math.round(o.sx), y: Math.round(o.sy), r: Math.round(o.sr), ap: +o.appear.toFixed(2), v: o.outer.visible })); }, get fly() { return fly?.kind || null; } },
    setPointer: (x, y) => { ptr.tx = clamp(x, -1, 1); ptr.ty = clamp(y, -1, 1); requestFrame(); },
    destroy() {
      alive = false; cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect(); focusRO?.disconnect();
      removeEventListener('pointermove', onPtr); document.removeEventListener('visibilitychange', onVis);
      removeEventListener('pointerdown', onDown); removeEventListener('pointerdown', onDown, true); removeEventListener('pointermove', onDragMove); removeEventListener('pointerup', onDragEnd); removeEventListener('pointercancel', onDragEnd); removeEventListener('touchstart', onTouch); removeEventListener('pointermove', onHover);
      pieces.forEach((p) => p.dispose?.()); confetti.forEach((c) => c.b.mats.forEach((m) => m.dispose()));
      fx?.destroy(); oCan?.remove();
      [...objects, ...dying, ...anchored, ...(fly ? [fly] : [])].forEach(disposeObj);
      removeEventListener('scroll', onScroll);
      lib.dispose(); burstGeo.dispose(); burstMat.dispose(); burstMesh.dispose();
      envRT?.dispose(); pmrem.dispose(); domeGeo.dispose(); domeMat.dispose(); panelGeo.dispose(); panels.forEach((p) => p.m.dispose());
      rtA.dispose(); rtB.dispose(); quadGeo.dispose(); blurMat.dispose(); compMat.dispose();
      renderer.dispose(); renderer.forceContextLoss?.(); aurora.destroy();
      root.remove();
    },
  };
}
