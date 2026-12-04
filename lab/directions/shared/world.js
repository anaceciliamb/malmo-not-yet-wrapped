// One three.js world per page: chrome env, the three hero objects, and the shattering invite.
// Objects are lifted (and trimmed) from site/chapters/office.js, sajja.js, camping.js.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { onFrame, ptr, reduced } from './core.js';
import { makeSwarm } from './swarm.js';
export { THREE };

const V2 = (x, y) => new THREE.Vector2(x, y);
const ss = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };

export function createWorld(canvas, { fov = 35 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setClearColor(0, 0);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.1, 100); cam.position.z = 10;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const key = new THREE.DirectionalLight('#ffffff', 1.2); key.position.set(3, 4, 5); scene.add(key);
  const W = {
    THREE, renderer, scene, cam, before: new Set(),
    viewH: () => 2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.z,
    upp: () => W.viewH() / innerHeight, // world units per css px at z=0
    toWorld: (px, py) => new THREE.Vector3((px - innerWidth / 2) * W.upp(), (innerHeight / 2 - py) * W.upp(), 0),
    resize() { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight, false); W.before.forEach((f) => f.resize?.()); },
    paused: false,
  };
  W.resize(); addEventListener('resize', () => W.resize());
  W.swarm = makeSwarm(W, { dumplingGeo });
  onFrame((now, dt) => { if (W.paused) return; W.before.forEach((f) => f.frame?.(now, dt)); renderer.render(scene, cam); });
  return W;
}

// ---------- materials ----------
export const chrome = (col = '#ffffff', o = {}) => new THREE.MeshPhysicalMaterial({
  color: col, metalness: 1, roughness: 0.1, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 820],
  clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.5, ...o,
});
const brassMat = () => new THREE.MeshPhysicalMaterial({
  color: '#e9b450', metalness: 1, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1,
  iridescence: 0.35, iridescenceIOR: 1.5, iridescenceThicknessRange: [200, 520], envMapIntensity: 1.7,
});

// ---------- bugle + white glove ----------
export function makeBugle() {
  const g = new THREE.Group(), inner = new THREE.Group(); g.add(inner); inner.position.set(0, -0.4, 0);
  const brass = brassMat(), brass2 = brass.clone(); brass2.side = THREE.DoubleSide;
  const path = new THREE.CatmullRomCurve3([
    [-1.22, 0, 0], [0.7, 0, 0.02], [1.04, 0.05, 0.05], [1.16, 0.2, 0.06], [1.02, 0.36, 0.05], [0.62, 0.4, 0.04], [-0.8, 0.4, 0.04],
    [-1.13, 0.45, 0.03], [-1.24, 0.6, 0.02], [-1.1, 0.76, 0.01], [-0.76, 0.8, 0], [0.32, 0.8, 0],
  ].map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
  inner.add(new THREE.Mesh(new THREE.TubeGeometry(path, 200, 0.046, 16, false), brass));
  const bellPts = []; for (let i = 0; i <= 28; i++) { const y = (i / 28) * 0.9; bellPts.push(V2(0.046 + 0.38 * Math.pow(y / 0.9, 3.4), y)); }
  const bell = new THREE.Mesh(new THREE.LatheGeometry(bellPts, 56), brass2); bell.rotation.z = -Math.PI / 2; bell.position.set(0.3, 0.8, 0); inner.add(bell);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.426, 0.02, 10, 56), brass); rim.rotation.y = Math.PI / 2; rim.position.set(1.2, 0.8, 0); inner.add(rim);
  const mouth = new THREE.Mesh(new THREE.LatheGeometry([[0.046, 0], [0.05, 0.14], [0.062, 0.2], [0.09, 0.25], [0.095, 0.27], [0.07, 0.275], [0.04, 0.26]].map(([x, y]) => V2(x, y)), 32), brass2);
  mouth.rotation.z = Math.PI / 2; mouth.position.set(-1.22, 0, 0); inner.add(mouth);
  const fer = new THREE.TorusGeometry(0.058, 0.016, 8, 24);
  [0.12, 0.42, 0.62, 0.88].forEach((u) => { const f = new THREE.Mesh(fer, brass); f.position.copy(path.getPointAt(u)); f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), path.getTangentAt(u)); inner.add(f); });
  const cordMat = new THREE.MeshStandardMaterial({ color: '#ff7a3d', roughness: 0.55, metalness: 0.1 });
  inner.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.7, -0.02, 0.05], [-0.45, -0.32, 0.1], [-0.1, -0.42, 0.12], [0.3, -0.3, 0.1], [0.55, -0.02, 0.05]].map((p) => new THREE.Vector3(...p))), 60, 0.018, 8, false), cordMat));
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 18, 1, true), new THREE.MeshStandardMaterial({ color: '#ff7a3d', roughness: 0.8, side: THREE.DoubleSide }));
  tassel.position.set(-0.1, -0.58, 0.12); inner.add(tassel);
  // white glove resting on the valve section
  const glove = makeGlove(); glove.scale.setScalar(0.42); glove.position.set(-0.45, -0.12, 0.3); glove.rotation.set(0.3, -0.5, -1.9); inner.add(glove);
  g.userData.bellMouth = new THREE.Vector3(1.25, 0.4, 0);
  return g;
}
export function makeGlove() {
  const cloth = new THREE.MeshPhysicalMaterial({ color: '#f5f2ea', roughness: 0.86, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.08 });
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), cloth); palm.scale.set(0.42, 0.5, 0.17); g.add(palm);
  [[-0.27, 0.42, 0.34], [-0.09, 0.5, 0.4], [0.09, 0.49, 0.38], [0.26, 0.42, 0.3]].forEach(([x, y, l], i) => {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, l, 6, 12), cloth); f.position.set(x, y + l / 2, 0); f.rotation.z = (1.5 - i) * 0.08; g.add(f);
  });
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.3, 6, 12), cloth); th.position.set(-0.45, 0.05, 0.05); th.rotation.z = 0.9; g.add(th);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.36, 28, 1, true), cloth); cuff.position.y = -0.6; g.add(cuff);
  const roll = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.04, 10, 32), cloth); roll.rotation.x = Math.PI / 2; roll.position.y = -0.78; g.add(roll);
  const st = new THREE.MeshStandardMaterial({ color: '#2a2622' });
  [-0.12, 0, 0.12].forEach((x) => { const s = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.26, 3, 6), st); s.position.set(x, 0.02, 0.17); g.add(s); });
  return g;
}

// ---------- chrome xiaolongbao in a steamer ----------
let dGeo;
export function dumplingGeo() {
  if (dGeo) return dGeo;
  let g = new THREE.SphereGeometry(1, 96, 64);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const y = v.y, t = (y + 1) / 2, phi = Math.atan2(v.z, v.x);
    let rr = Math.hypot(v.x, v.z), ny = y < 0 ? y * 0.5 : y * 0.92;
    rr *= 1 + 0.1 * Math.exp(-((t - 0.42) ** 2) / 0.03);
    const pinch = ss(0.5, 1.0, t); rr *= 1 - 0.5 * pinch * pinch;
    const amp = 0.085 * ss(0.32, 0.9, t) * (1 - ss(0.94, 1, t)), pleat = Math.sin(phi * 13 + t * 7.0);
    rr *= 1 + amp * pleat; ny += amp * 0.5 * pleat; ny += 0.2 * ss(0.86, 1.0, t);
    p.setXYZ(i, Math.cos(phi) * rr, ny, Math.sin(phi) * rr);
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4); g.computeVertexNormals(); g.translate(0, -0.12, 0);
  return (dGeo = g);
}
export const dumplingMat = (col = '#ffffff') => new THREE.MeshPhysicalMaterial({
  color: col, metalness: 1, roughness: 0.17, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [140, 720], clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 1.5,
});
export function makeDumpling(col) { const m = new THREE.Mesh(dumplingGeo(), dumplingMat(col)); const g = new THREE.Group(); g.add(m); return g; }
export function makeSteamer() {
  const g = new THREE.Group();
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d');
  for (let i = 0; i < 64; i++) { const v = 150 + Math.random() * 60; x.fillStyle = `rgb(${v + 60},${v + 20},${v - 60})`; x.fillRect(i * 8, 0, 8, 64); x.fillStyle = 'rgba(60,30,0,.5)'; x.fillRect(i * 8, 0, 1, 64); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(2, 1);
  const bamboo = new THREE.MeshPhysicalMaterial({ map: tex, color: '#ffe0a0', metalness: 0.65, roughness: 0.3, clearcoat: 1, iridescence: 0.3, envMapIntensity: 1.2, side: THREE.DoubleSide });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.6, 64, 1, true), bamboo); g.add(wall);
  const rimM = chrome('#ffd08a', { roughness: 0.2, iridescence: 0.4 });
  [0.3, -0.3].forEach((y) => { const r = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.05, 12, 80), rimM); r.rotation.x = Math.PI / 2; r.position.y = y; g.add(r); });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.34, 64), new THREE.MeshStandardMaterial({ color: '#3a2410', roughness: 0.8 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.2; g.add(floor);
  const tints = ['#ffffff', '#ffc2d6', '#ffd28a', '#b8ffe6', '#ffa999'];
  [[-0.55, 0.3], [0.55, 0.25], [0, -0.55], [0.05, 0.62], [-0.6, -0.45]].forEach(([px, pz], i) => {
    const d = makeDumpling(tints[i]); d.scale.setScalar(0.42); d.position.set(px, -0.02, pz); d.rotation.y = i; g.add(d);
  });
  const lid = new THREE.Group(); lid.position.set(0.25, 1.25, -0.2); lid.rotation.set(-0.5, 0, 0.35); g.add(lid);
  const lidW = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.35, 64, 1, true), bamboo); lid.add(lidW);
  const lidTop = new THREE.Mesh(new THREE.SphereGeometry(1.4, 64, 16, 0, Math.PI * 2, 0, 0.45), bamboo); lidTop.position.y = -1.08; lid.add(lidTop);
  const lr = new THREE.Mesh(new THREE.TorusGeometry(1.41, 0.05, 12, 80), rimM); lr.rotation.x = Math.PI / 2; lr.position.y = -0.17; lid.add(lr);
  g.userData.lid = lid; g.scale.setScalar(0.6); g.rotation.x = 0.45; lid.scale.setScalar(0.9);
  return g;
}

// ---------- chrome karaoke mic in a santa hat ----------
export function makeMic() {
  const mic = new THREE.Group(), inner = new THREE.Group(); mic.add(inner);
  const m = chrome('#ffffff', { roughness: 0.14 });
  const prof = [[0, -2.2], [0.17, -2.2], [0.2, -2.14], [0.22, -1.6], [0.26, -0.6], [0.31, 0.05], [0.36, 0.2], [0.41, 0.32], [0.43, 0.38], [0.36, 0.41], [0, 0.41]].map(([x, y]) => V2(x, y));
  inner.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 72), m));
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#fff'; x.lineWidth = 9; x.beginPath();
  x.moveTo(0, 0); x.lineTo(64, 64); x.moveTo(64, 0); x.lineTo(0, 64); x.moveTo(-32, 32); x.lineTo(32, 96); x.moveTo(32, -32); x.lineTo(96, 32);
  x.moveTo(32, -32); x.lineTo(-32, 32); x.moveTo(96, 32); x.lineTo(32, 96); x.stroke();
  const gt = new THREE.CanvasTexture(c); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(26, 13);
  const gm = m.clone(); gm.alphaMap = gt; gm.alphaTest = 0.5; gm.side = THREE.DoubleSide; gm.roughness = 0.25;
  const grille = new THREE.Mesh(new THREE.SphereGeometry(0.62, 64, 40), gm); grille.position.y = 0.95; inner.add(grille);
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x0c0718, roughness: 0.5, metalness: 0.4, emissive: new THREE.Color('#ff2fd0'), emissiveIntensity: 0.15 });
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.57, 40, 28), coreMat); core.position.y = 0.95; inner.add(core);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.625, 0.04, 16, 80), m); band.position.y = 0.95; band.rotation.x = Math.PI / 2; inner.add(band);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 16, 64), m); collar.position.y = 0.39; collar.rotation.x = Math.PI / 2; inner.add(collar);
  const hat = new THREE.Group(); hat.position.set(0.04, 1.42, 0); hat.rotation.set(0.1, 0, -0.32); inner.add(hat);
  const velvet = new THREE.MeshPhysicalMaterial({ color: 0xd0123a, roughness: 0.75, sheen: 1, sheenColor: new THREE.Color('#ff7aa0'), sheenRoughness: 0.4 });
  const fluff = new THREE.MeshPhysicalMaterial({ color: 0xf6f1ea, roughness: 1, sheen: 1, sheenColor: new THREE.Color('#ffffff') });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.05, 48, 1, true), velvet); cone.position.y = 0.5; hat.add(cone);
  const brim = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.14, 20, 64), fluff); brim.rotation.x = Math.PI / 2; hat.add(brim);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), fluff); pom.position.y = 1.06; hat.add(pom);
  inner.scale.setScalar(0.62); inner.position.y = 0.2; mic.rotation.z = -0.35;
  mic.userData.core = coreMat;
  return mic;
}

export const makeHero = { office: makeBugle, sajja: makeSteamer, camping: makeMic };

// drag-to-spin with inertia + idle drift; attach to any element
export function spinner(obj, el, { idle = 0.25 } = {}) {
  const s = { vy: 0, vx: 0, ry: 0, rx: 0, down: false, lx: 0, ly: 0, moved: 0 };
  el.addEventListener('pointerdown', (e) => { s.down = true; s.lx = e.clientX; s.ly = e.clientY; s.moved = 0; });
  addEventListener('pointermove', (e) => {
    if (!s.down) return; const dx = e.clientX - s.lx, dy = e.clientY - s.ly; s.lx = e.clientX; s.ly = e.clientY; s.moved += Math.abs(dx) + Math.abs(dy);
    s.vy = dx * 0.012; s.vx = dy * 0.008;
  });
  addEventListener('pointerup', () => (s.down = false)); addEventListener('pointercancel', () => (s.down = false));
  s.frame = (now, dt) => {
    const k = dt / 16.7;
    s.ry += s.vy * k; s.rx = Math.max(-0.7, Math.min(0.7, s.rx + s.vx * k));
    if (!s.down) { s.vy *= Math.pow(0.94, k); s.vx *= Math.pow(0.9, k); s.rx *= Math.pow(0.97, k); s.ry += (reduced ? 0 : idle * 0.004) * k; }
    obj.rotation.y = s.ry + ptr.sx * 0.25; obj.rotation.x = s.rx - ptr.sy * 0.15;
  };
  return s;
}

// ---------- the shattering invite ----------
export const INVITE_AR = 1024 / 572;
export async function makeInvite(W, url, { gx = 32, gy = 18 } = {}) {
  const tex = await new THREE.TextureLoader().loadAsync(url);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const AR = INVITE_AR, pos = [], uv = [], cen = [], cuv = [], rnd = [];
  for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++) {
    const x0 = x / gx, x1 = (x + 1) / gx, y0 = y / gy, y1 = (y + 1) / gy;
    const tris = Math.random() < 0.5 ? [[[x0, y0], [x1, y0], [x1, y1]], [[x0, y0], [x1, y1], [x0, y1]]] : [[[x0, y0], [x1, y0], [x0, y1]], [[x1, y0], [x1, y1], [x0, y1]]];
    for (const tri of tris) {
      const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, r = [Math.random(), Math.random(), Math.random(), Math.random()];
      for (const [u, v] of tri) { pos.push((u - 0.5) * AR, v - 0.5, 0); uv.push(u, v); cen.push((cx - 0.5) * AR, cy - 0.5, 0); cuv.push(cx, cy); rnd.push(...r); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('aCenter', new THREE.Float32BufferAttribute(cen, 3)); geo.setAttribute('aCuv', new THREE.Float32BufferAttribute(cuv, 2));
  geo.setAttribute('aRand', new THREE.Float32BufferAttribute(rnd, 4));
  const U = {
    uMap: { value: tex }, uP: { value: 0 }, uT: { value: 0 }, uTilt: { value: new THREE.Vector2() }, uHit: { value: new THREE.Vector2() },
    uRegA: { value: new THREE.Vector4(2, 2, 2, 2) }, uRegB: { value: new THREE.Vector4(2, 2, 2, 2) }, uRP: { value: 0 }, uLift: { value: 0 }, uDim: { value: 0 },
    uOrbit: { value: new THREE.Vector3(0, 0, 0) }, uRad: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: U,
    vertexShader: `
      attribute vec3 aCenter; attribute vec2 aCuv; attribute vec4 aRand;
      uniform float uP,uT,uRP,uLift,uDim,uRad; uniform vec2 uTilt,uHit; uniform vec4 uRegA,uRegB; uniform vec3 uOrbit;
      varying vec2 vUv; varying float vA; varying float vGlow; varying float vIn;
      mat3 rot(vec3 a,float t){a=normalize(a);float s=sin(t),c=cos(t),o=1.-c;
        return mat3(o*a.x*a.x+c,o*a.x*a.y-a.z*s,o*a.z*a.x+a.y*s, o*a.x*a.y+a.z*s,o*a.y*a.y+c,o*a.y*a.z-a.x*s, o*a.z*a.x-a.y*s,o*a.y*a.z+a.x*s,o*a.z*a.z+c);}
      float inR(vec4 r){return step(r.x,aCuv.x)*step(aCuv.x,r.z)*step(r.y,aCuv.y)*step(aCuv.y,r.w);}
      void main(){
        vUv=uv;
        float isIn=max(inR(uRegA),inR(uRegB)); vIn=isIn;
        float dist=length(aCenter.xy-uHit);
        float p=clamp((uP*1.6-dist*.35-aRand.w*.15),0.,1.);
        float e=1.-pow(1.-p,3.);
        float pr=clamp(uRP*1.5-aRand.w*.5,0.,1.)*isIn; float er=pr<.5?4.*pr*pr*pr:1.-pow(-2.*pr+2.,3.)/2.;
        vec3 local=position-aCenter;
        local=rot(aRand.xyz-.5, e*(4.+aRand.x*8.)+er*(3.+aRand.y*5.)+er*uT*(aRand.z-.5)*.6)*local;
        vec3 dir=normalize(vec3(aCenter.xy-uHit+(aRand.xy-.5)*.4,.9+aRand.z*1.6));
        vec3 c=aCenter+dir*e*(2.5+aRand.y*9.)+vec3(0.,-e*e*1.2,0.);
        // region flight: orbit as debris around uOrbit
        float an=aRand.x*6.2832+uT*.08*(aRand.y-.3);
        float rr=uRad*(.55+aRand.y*.9);
        vec3 tgt=uOrbit+vec3(cos(an)*rr*1.5,sin(an)*rr*.9,(aRand.z-.5)*1.4+.6);
        c=mix(c,tgt,er); c.z+=sin(pr*3.1416)*1.2;
        c.z+=isIn*uLift*(.05+aRand.z*.08)*(1.-er);
        c.z+=sin(uT*1.2+aCenter.x*2.+aCenter.y*3.)*.008*(1.-e);
        vec3 wp=local+c;
        float settle=(1.-e)*(1.-er);
        wp=rot(vec3(1,0,0),-uTilt.y*.18*settle)*rot(vec3(0,1,0),uTilt.x*.25*settle)*wp;
        vA=(1.-smoothstep(.55,1.,e))*(1.-uDim*.94*(1.-isIn))*(1.-er*.2);
        vGlow=e+isIn*uLift*.3;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(wp,1.);
      }`,
    fragmentShader: `
      uniform sampler2D uMap; varying vec2 vUv; varying float vA; varying float vGlow; varying float vIn;
      void main(){ vec4 c=texture2D(uMap,vUv);
        c.rgb+=vec3(.9,1.,.4)*vGlow*.35*(1.-vGlow)*4.;
        gl_FragColor=vec4(c.rgb,c.a*vA); }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 5;
  const inv = {
    mesh, U, AR,
    // place the poster in a css-px rect
    fit(r) {
      const u = W.upp(); mesh.scale.setScalar(r.h * u);
      mesh.position.set((r.x + r.w / 2 - innerWidth / 2) * u, (innerHeight / 2 - (r.y + r.h / 2)) * u, 0);
    },
    // largest poster rect inside a box
    contain(x, y, w, h) { let pw = w, ph = w / AR; if (ph > h) { ph = h; pw = h * AR; } return { x: x + (w - pw) / 2, y: y + (h - ph) / 2, w: pw, h: ph }; },
    hit(cx, cy) {
      const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1), W.cam);
      const h = rc.intersectObject(mesh)[0]; if (h) { const lp = mesh.worldToLocal(h.point.clone()); U.uHit.value.set(lp.x, lp.y); return { u: lp.x / AR + 0.5, v: lp.y + 0.5 }; }
      return null;
    },
    frame(now) { U.uT.value = now / 1000; U.uTilt.value.set(ptr.sx, ptr.sy); },
  };
  W.before.add(inv); W.scene.add(mesh);
  return inv;
}
