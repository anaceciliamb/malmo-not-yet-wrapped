// The bar set for the drink game, in the pass background's look (lab/pass/bg/bg.js):
//   backdrop  aurora rings + a few out-of-focus party lights, drawn in clip space (also shows up in the reflection)
//   barEnv    studio env for reflections: dark dome, softboxes in the set colours, a string of warm fairy lights
//   bar       polished black stone with gold veins, a real (blurred) planar reflection, fading into the backdrop;
//             a lacquered front with a chrome nosing
//   blob      soft contact shadow for anything standing on the bar
import { THREE } from '../_kit/kit.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

export const SET = { colors: ['#ffb31a', '#ff2f5a', '#ff7a3d', '#7b2cff'], bg: '#0b0508', light: '#ffd9a0' };

const hex3 = (s) => { const v = parseInt(s.slice(1), 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };
const NOISE = `
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p*=2.03;a*=.5;}return v;}`;

// ---------------------------------------------------------------- backdrop
const BD_VS = `varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, .99999, 1.); }`;
const BD_FS = `uniform float uT, uAsp, uInt, uScale, uSpread; uniform vec3 uC[4]; uniform vec3 uBg, uLight; uniform vec2 uCenter;
varying vec2 vP;
${NOISE}
vec3 pal(float t){t=fract(t)*4.;
  vec3 c=mix(uC[0],uC[1],smoothstep(0.,1.,t));
  c=mix(c,uC[2],smoothstep(1.,2.,t)); c=mix(c,uC[3],smoothstep(2.,3.,t)); c=mix(c,uC[0],smoothstep(3.,4.,t)); return c;}
vec3 rings(vec2 uv,vec2 c,float t,float off){
  vec2 q=(uv-c)*vec2(1.,1.25)/uScale;
  float w=fbm(q*1.3+vec2(t*.07,-t*.05));
  float d=length(q)+.28*w+off;
  float band=pow(.5+.5*sin(d*9.-t*.9),2.2);
  float fall=exp(-max(d-uSpread,0.)*2.6)*smoothstep(.0,.35,d);
  return pal(d*.55-t*.05+w*.4)*band*fall;
}
void main(){
  vec2 uv = vec2(vP.x*uAsp, vP.y)*.5;
  float t = uT;
  vec3 col = vec3(0.);
  for(int k=0;k<3;k++){ float o=float(k-1)*.018; vec3 r=rings(uv,uCenter,t,o); col[k]+= (k==0?r.r:(k==1?r.g:r.b)); }
  col *= uInt;
  // a warm glow fills the middle of the rings
  { vec2 q=(uv-uCenter)*vec2(1.,1.25)/uScale; float d=length(q);
    col += mix(uC[0], uC[1], .5+.5*sin(t*.11))*exp(-d*d*9.)*.32*uInt + uLight*exp(-d*d*40.)*.08; }
  float vig = smoothstep(1.1,.15,length((uv-uCenter*.5)*vec2(.8,1.)));
  col = uBg + col*(.45+.55*vig);
  // party lights, way out of focus: soft discs with a faint brighter rim, drifting slowly
  for(int i=0;i<10;i++){
    float fi=float(i);
    vec2 p = vec2((h(vec2(fi,1.3))-.5)*max(uAsp,.9)*1.05, .02+h(vec2(fi,2.7))*.5);
    p += vec2(sin(t*.05+fi*1.9), cos(t*.04+fi*2.3))*.025;
    float r = mix(.014,.042,h(vec2(fi,3.1)));
    float d = length(uv-p);
    float disc = smoothstep(r, r*.82, d);
    float rim = smoothstep(r*.55, r*.9, d)*disc;
    float a = (disc*.7+rim*.3)*mix(.035,.12,h(vec2(fi,4.9)))*(.75+.25*sin(t*.6+fi*3.));
    vec3 c = mix(uLight, pal(h(vec2(fi,5.5))), step(.55,h(vec2(fi,6.2))));
    col += c*a;
  }
  col += (h(gl_FragCoord.xy+fract(t))-.5)*.02;
  gl_FragColor = vec4(pow(max(col,0.),vec3(2.2)),1.);
  #include <colorspace_fragment>
}`;

export function backdrop(S, { colors = SET.colors, bg = SET.bg, reduced = false } = {}) {
  const U = {
    uT: { value: 20 + Math.random() * 40 }, uAsp: { value: 1 }, uInt: { value: 1.55 }, uScale: { value: 1.2 }, uSpread: { value: 0.42 },
    uC: { value: colors.map((c) => new THREE.Vector3(...hex3(c))) }, uBg: { value: new THREE.Vector3(...hex3(bg)) },
    uLight: { value: new THREE.Vector3(...hex3(SET.light)) }, uCenter: { value: new THREE.Vector2(0, 0.16) },
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ uniforms: U, vertexShader: BD_VS, fragmentShader: BD_FS, depthTest: false, depthWrite: false, toneMapped: false }));
  mesh.frustumCulled = false; mesh.renderOrder = -100;
  S.scene.add(mesh);
  S.onResize(() => {
    U.uAsp.value = S.aspect;
    U.uScale.value = 1.2 * Math.min(1, Math.max(0.62, 0.55 + 0.45 * S.aspect / 1.2));
    U.uCenter.value.set(0, S.aspect < 0.9 ? 0.2 : 0.14);
  });
  return { mesh, U, update(dt) { U.uT.value += dt * (reduced ? 0.08 : 0.9); } };
}

// ---------------------------------------------------------------- environment
export function barEnv(S, { colors = SET.colors } = {}) {
  const rt = barEnvMap(S.renderer, { colors });
  S.scene.environment = rt.texture;
  S.keep(rt);
}
// the same env as a render target, for any renderer (the drink model on the pass/wall reflects the bar it was made at)
export function barEnvMap(renderer, { colors = SET.colors } = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color('#1a1018').lerp(new THREE.Color(colors[3]), 0.08), side: THREE.BackSide })));
  const box = new THREE.BoxGeometry(1, 1, 1);
  const c = (i) => new THREE.Color(colors[i]);
  // [colour, position, scale, intensity]
  [[c(0), [-8, 1, -1], [0.3, 14, 9], 2.2], [c(1), [8, 2, 1], [0.3, 12, 8], 2.0], [c(2), [0, -8, 2], [16, 0.3, 8], 1.4], [c(3), [1, 8, -3], [10, 0.3, 7], 1.8],
    [c(1).lerp(c(3), 0.5), [-2, 0, 9], [10, 9, 0.3], 1.4], [c(0).offsetHSL(0.5, 0, 0), [4, -1, -9], [9, 10, 0.3], 1.2],
    [new THREE.Color('#fff3e2'), [0, 7, 7], [6, 0.3, 2], 3.2], [new THREE.Color('#ffe6c8'), [0, 4, 11], [9, 3, 0.3], 1.6], [new THREE.Color('#ffffff'), [0, 10, 1], [5, 0.3, 5], 2.2], [new THREE.Color('#ffffff'), [-6, 5, 3], [0.3, 2, 4], 3], [new THREE.Color('#ffffff'), [6, 4, 5], [0.3, 1.5, 3], 2.2]].forEach(([col, p, s, m]) => {
    const b = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: col.multiplyScalar(m) }));
    b.position.set(...p); b.scale.set(...s); b.lookAt(0, 0, 0); room.add(b);
  });
  // a sagging string of warm fairy lights across the front: tiny sparkles in every chrome surface
  const dot = new THREE.SphereGeometry(0.12, 8, 6), warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(SET.light).multiplyScalar(9) });
  for (let i = 0; i < 26; i++) {
    const k = i / 25, x = (k - 0.5) * 22, y = 6.5 - Math.sin(k * Math.PI) * 2.4 + Math.sin(k * 40) * 0.15;
    const d = new THREE.Mesh(dot, warm); d.position.set(x, y, 9 - Math.abs(k - 0.5) * 6); room.add(d);
  }
  const rt = pmrem.fromScene(room, 0.02);
  const geos = new Set(), mats = new Set();
  room.traverse((o) => { if (o.isMesh) { geos.add(o.geometry); mats.add(o.material); } });
  geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose());
  pmrem.dispose();
  return rt;
}

// ---------------------------------------------------------------- bar top
const BAR_VS = `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
void main(){ vUv = textureMatrix*vec4(position,1.); vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const BAR_FS = `uniform vec3 color, uVein; uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uFar, uRefl; uniform vec3 uPool;
varying vec4 vUv; varying vec3 vW;
${NOISE}
void main(){
  vec3 V = normalize(cameraPosition - vW);
  float F = .05 + .95*pow(1. - clamp(V.y, 0., 1.), 5.);
  // portoro-ish stone: near black, a few fine gold veins, very low contrast
  vec2 q = vW.xz*.42 + vec2(3.1, 7.7);
  float w = fbm(q + vec2(fbm(q*.7), fbm(q*.7 + 4.2))*1.8);
  float vein = pow(1. - abs(w*2. - 1.), 48.);
  float vein2 = pow(1. - abs(fbm(q*2.6 + 9.)*2. - 1.), 60.);
  vec3 base = color*(.8 + .4*fbm(q*3.3)) + uVein*(vein*.01 + vein2*.004);
  // reflection: a touch of stone waviness, softly blurred
  vec2 uv = vUv.xy/vUv.w + (vec2(n(vW.xz*7.), n(vW.zx*7. + 3.)) - .5)*.005;
  vec3 r = vec3(0.); float tw = 0.;
  for(int x=-2;x<=2;x++) for(int y=-2;y<=2;y++){
    float wg = exp(-float(x*x+y*y)*.35);
    r += texture2D(tDiffuse, uv + vec2(float(x), float(y))*uTexel*3.6).rgb*wg; tw += wg;
  }
  r /= tw;
  vec3 col = base + r*mix(.05, .75, F)*uRefl;
  // a warm pool of light on the stone around the glass, like a pin spot over the bar
  vec2 pc = vW.xz - vec2(0., .7);
  col += uPool*(exp(-dot(pc, pc)*.16)*.9 + exp(-dot(pc, pc)*.9)*.5)*(.85 + .3*fbm(q*5.));
  float a = smoothstep(uFar, uFar + 3., vW.z);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function bar(S, { front = 2.6, back = -7 } = {}) {
  const g = new THREE.Group();
  const D = front - back;
  const geo = new THREE.PlaneGeometry(40, D);
  const top = new Reflector(geo, {
    textureWidth: 512, textureHeight: 512, clipBias: 0.002, multisample: 0,
    shader: {
      name: 'BarTop', vertexShader: BAR_VS, fragmentShader: BAR_FS,
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTexel: { value: new THREE.Vector2(1 / 512, 1 / 512) }, uFar: { value: back + 0.2 }, uRefl: { value: 1 }, uPool: { value: new THREE.Color('#ff9a52').multiplyScalar(0.026) }, uVein: { value: new THREE.Color('#d9a24a') } },
    },
  });
  top.material.uniforms.color.value = new THREE.Color('#0a0708');
  top.material.uniforms.uFar.value = back + 0.4;
  top.material.transparent = true;
  top.rotation.x = -Math.PI / 2; top.position.set(0, 0, (front + back) / 2); top.renderOrder = -1;
  g.add(top);
  // chrome nosing + lacquered front
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 40, 24, 1), new THREE.MeshPhysicalMaterial({
    color: '#f4e7d2', metalness: 1, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.8 }));
  nose.rotation.z = Math.PI / 2; nose.position.set(0, -0.055, front); g.add(nose);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(40, 6), new THREE.MeshPhysicalMaterial({
    color: '#0a0608', roughness: 0.4, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.3 }));
  face.position.set(0, -3.11, front + 0.03); g.add(face);
  S.scene.add(g);
  const rtSize = () => {
    const pr = S.renderer.getPixelRatio(), w = Math.max(64, Math.round(S.w * pr * 0.5)), h = Math.max(64, Math.round(S.h * pr * 0.5));
    top.getRenderTarget().setSize(w, h); top.material.uniforms.uTexel.value.set(1 / w, 1 / h);
  };
  S.onResize(rtSize);
  return { g, top, dispose() { top.dispose(); } };
}

// ---------------------------------------------------------------- contact shadows
let blobTex = null;
export function blob(S, w = 1, d = w, opacity = 0.6) {
  if (!blobTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.35, 'rgba(0,0,0,.6)'); gr.addColorStop(0.7, 'rgba(0,0,0,.15)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    blobTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex, color: '#000', transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.scale.set(w, d, 1); m.position.y = 0.004; m.renderOrder = 0;
  m.userData.op = opacity;
  return m;
}
export const disposeBlob = () => { blobTex?.dispose(); blobTex = null; };
