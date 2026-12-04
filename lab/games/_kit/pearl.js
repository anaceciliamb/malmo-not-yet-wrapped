// Pearl kit: the v1 chrome/iridescent dumpling look (room env + palette panels), plus art helpers
// (render a set of objects into a 2D canvas from the live context; encode small JPEG/WebP).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PAL } from './kit.js';

// v1 environment: soft room + coloured panels => warm chrome with a rainbow rim. Returns the env texture.
export function pearlEnv(S, { k = 1 } = {}) {
  const P = PAL.sajja;
  const pmrem = new THREE.PMREMGenerator(S.renderer);
  const room = new RoomEnvironment();
  const box = new THREE.BoxGeometry(1, 1, 1);
  [[P.a, 7, [-9, 2, 0], [0.5, 8, 10]], [P.b, 6, [0, 10, 0], [10, 0.5, 6]], [P.c, 5, [9, 0, 2], [0.5, 6, 6]],
    [P.d, 6, [0, 1, -9], [8, 5, 0.5]], ['#7b2cff', 4, [0, -6, 6], [10, 0.5, 4]], ['#ffffff', 3, [3, 6, 8], [5, 0.4, 1.4]]].forEach(([c, m, p, s]) => {
    const b = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(m * k) }));
    b.position.set(...p); b.scale.set(...s); room.add(b);
  });
  const rt = pmrem.fromScene(room, 0.035);
  room.traverse((o) => { if (o.isMesh && o.geometry !== box) { o.geometry.dispose(); o.material.dispose(); } else if (o.isMesh) o.material.dispose(); });
  box.dispose(); pmrem.dispose();
  S.keep(rt);
  S.scene.environment = rt.texture;
  return rt.texture;
}

// art environment: a dome of one colour with a few white and ink strips => chrome that reflects a flat colour, poster-like
export function bandEnv(S, bg, { hi = '#fff4e6', lo = '#07060d' } = {}) {
  const pmrem = new THREE.PMREMGenerator(S.renderer);
  const room = new THREE.Scene();
  const mats = [];
  const M = (c, m = 1) => { const x = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(m), side: THREE.BackSide }); mats.push(x); return x; };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), M(bg, 1)); room.add(dome);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const strip = (c, m, p, s) => { const mm = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(m) }); mats.push(mm); const b = new THREE.Mesh(box, mm); b.position.set(...p); b.scale.set(...s); b.lookAt(0, 0, 0); room.add(b); };
  strip(hi, 4, [0, 9, 3], [14, 0.6, 1.6]);
  strip(hi, 3, [-8, 2, 5], [0.5, 9, 2]);
  strip(hi, 2.5, [7, 4, 6], [0.5, 6, 1.2]);
  strip(lo, 1, [0, -7, 4], [16, 0.5, 9]);
  strip(lo, 1, [0, 1, -9], [16, 3, 0.5]);
  strip(lo, 1, [9, -1, 0], [0.5, 2.5, 14]);
  const rt = pmrem.fromScene(room, 0.02);
  dome.geometry.dispose(); box.dispose(); mats.forEach((m) => m.dispose()); pmrem.dispose();
  S.keep(rt);
  return rt.texture;
}

export function pearlLights(scene) {
  const P = PAL.sajja;
  scene.add(new THREE.HemisphereLight('#ffd9c4', '#2a0508', 0.7));
  const key = new THREE.DirectionalLight('#ffe7cf', 1.6); key.position.set(3, 7, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(P.d, 1.6); rim.position.set(-5, 3, -5); scene.add(rim);
  const rim2 = new THREE.DirectionalLight(P.c, 0.9); rim2.position.set(6, 2, -4); scene.add(rim2);
  return { key, rim, rim2 };
}

// Render `objs` alone with a camera looking along -dir (ortho, framed tight) into a transparent canvas.
// Uses a corner of the live canvas (one context), read back in the same task.
export function renderObjs(S, objs, { size = 512, dir = [0, 0, 1], up = [0, 1, 0], pad = 1.12, env = null, exposure = null, center = null } = {}) {
  const { renderer, scene } = S;
  const keep = new Set(); objs.forEach((o) => o.traverse((c) => keep.add(c)));
  const hidden = [];
  scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.visible && !keep.has(o)) { o.visible = false; hidden.push(o); } });
  const d = new THREE.Vector3(...dir).normalize();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 400);
  cam.up.set(...up);
  // frame: project bbox corners of visible meshes into camera space
  const pts = [], bb = new THREE.Box3(), v = new THREE.Vector3();
  objs.forEach((o) => { o.updateWorldMatrix(true, true); o.traverseVisible((c) => {
    if (!c.isMesh || !c.material?.visible) return;
    if (!c.geometry.boundingBox) c.geometry.computeBoundingBox();
    bb.copy(c.geometry.boundingBox);
    for (let i = 0; i < 8; i++) pts.push(v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(c.matrixWorld).clone());
  }); });
  const ctr = center ? new THREE.Vector3(...center) : new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
  cam.position.copy(ctr).addScaledVector(d, 60); cam.lookAt(ctr); cam.updateMatrixWorld();
  let hx = 0.01, hy = 0.01; const inv = cam.matrixWorldInverse;
  pts.forEach((p) => { p.applyMatrix4(inv); hx = Math.max(hx, Math.abs(p.x)); hy = Math.max(hy, Math.abs(p.y)); });
  const h = Math.max(hx, hy) * pad;
  Object.assign(cam, { left: -h, right: h, top: h, bottom: -h }); cam.updateProjectionMatrix();
  const cv = renderer.domElement, pr = renderer.getPixelRatio();
  const px = Math.max(1, Math.floor(Math.min(size * 1.25, cv.width, cv.height)));
  const vs = px / pr;
  const out = document.createElement('canvas'); out.width = out.height = size;
  const env0 = scene.environment, ex0 = renderer.toneMappingExposure;
  try {
    if (env) scene.environment = env;
    if (exposure) renderer.toneMappingExposure = exposure;
    renderer.setScissorTest(true); renderer.setScissor(0, 0, vs, vs); renderer.setViewport(0, 0, vs, vs);
    renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam);
    const x = out.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.drawImage(cv, 0, cv.height - px, px, px, 0, 0, size, size);
  } finally {
    scene.environment = env0; renderer.toneMappingExposure = ex0;
    renderer.setScissorTest(false); renderer.setViewport(0, 0, S.w, S.h);
    hidden.forEach((o) => (o.visible = true));
    S.render();
  }
  return { canvas: out, cam, half: h };
}

// encode a canvas as WebP (or JPEG where WebP encoding isn't supported, e.g. iOS Safari) under maxBytes
export function encode(canvas, maxBytes = 150000) {
  const bytes = (u) => Math.floor((u.length - u.indexOf(',') - 1) * 0.75);
  const webp = canvas.toDataURL('image/webp', 0.9).startsWith('data:image/webp');
  const type = webp ? 'image/webp' : 'image/jpeg';
  let q = 0.9, url = canvas.toDataURL(type, q);
  while (bytes(url) > maxBytes && q > 0.35) { q -= 0.1; url = canvas.toDataURL(type, q); }
  return url;
}

// a dark lacquer table that fades out at the edges into the page behind (transparent stage)
export function fadeTable(radius = 9, { color = '#120204', env = 0.12 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#fff'); g.addColorStop(1, '#000');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const a = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 72), new THREE.MeshPhysicalMaterial({
    color, roughness: 0.85, metalness: 0, envMapIntensity: env, alphaMap: a, transparent: true, depthWrite: false,
  }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = -1;
  return m;
}
// tone down lacquer surfaces that read too pale in the bright room env
export function dimLacquer(obj, k = 0.35, deep = '#3a0408') {
  obj.traverse((o) => {
    const m = o.isMesh && o.material; if (!m || m.metalness >= 0.5 || m.userData.keep) return;
    m.envMapIntensity = k;
    if (m.color.getHexString() === '5a0a0e') { m.color.set(deep); m.metalness = 0; m.clearcoatRoughness = 0.12; }
  });
}
