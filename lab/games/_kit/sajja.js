// Såjja props shared by the chapter 2 games (from v1 chapters/sajja.js): chrome xiaolongbao, lacquer chopsticks, bamboo.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { ss } from './kit.js';

export const TINTS = ['#ffffff', '#ffc2d6', '#ffd28a', '#b8ffe6', '#ffa999', '#ffe9c9'];

// xiaolongbao: flattened sphere, pleats twisting up into a pinched knot. base on y=0, ~2.2 wide, ~1.6 tall (unit scale)
export function dumplingGeo() {
  let g = new THREE.SphereGeometry(1, 72, 48);
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const y = v.y, t = (y + 1) / 2, phi = Math.atan2(v.z, v.x);
    let rr = Math.hypot(v.x, v.z);
    let ny = y < 0 ? y * 0.5 : y * 0.92;
    rr *= 1 + 0.1 * Math.exp(-((t - 0.42) ** 2) / 0.03);
    const pinch = ss(0.5, 1.0, t);
    rr *= 1 - 0.5 * pinch * pinch;
    const amp = 0.085 * ss(0.32, 0.9, t) * (1 - ss(0.94, 1, t));
    const pleat = Math.sin(phi * 13 + t * 7.0);
    rr *= 1 + amp * pleat; ny += amp * 0.5 * pleat;
    ny += 0.2 * ss(0.86, 1.0, t);
    p.setXYZ(i, Math.cos(phi) * rr, ny, Math.sin(phi) * rr);
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-4); g.computeVertexNormals(); g.translate(0, 0.5, 0); // base on y=0, top ~1.6
  return g;
}
export const dumplingMat = (tint = '#ffffff') => new THREE.MeshPhysicalMaterial({
  color: tint, metalness: 1, roughness: 0.17, iridescence: 1, iridescenceIOR: 1.7,
  iridescenceThicknessRange: [140, 720], clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 1.5,
});

// a pair of chopsticks whose origin is the tip point; sticks rise along +y. open(k) spreads the tips (0 closed .. 1 open)
export function makeChopsticks({ color = '#c3121a', len = 2.2, band = '#ffc93d' } = {}) {
  const lacquer = new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1 });
  const tipMat = new THREE.MeshPhysicalMaterial({ color: '#e9c995', roughness: 0.55, envMapIntensity: 0.7 });
  const bandMat = new THREE.MeshPhysicalMaterial({ color: band, metalness: 1, roughness: 0.15, envMapIntensity: 1.6 });
  const g = new THREE.Group();
  const top = new THREE.Group(); top.position.y = len; g.add(top);
  const tipLen = len * 0.28, bodyLen = len - tipLen;
  const sticks = [-1, 1].map((sgn) => {
    const piv = new THREE.Group(); top.add(piv);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.036, bodyLen, 14), lacquer); body.position.y = -bodyLen / 2; piv.add(body);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.016, tipLen, 10), tipMat); tip.position.y = -bodyLen - tipLen / 2; piv.add(tip);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.053, 0.053, 0.08, 14), bandMat); b.position.y = -bodyLen * 0.22; piv.add(b);
    piv.position.z = sgn * 0.03;
    return { piv, sgn };
  });
  return {
    g, len,
    open(k) { sticks.forEach(({ piv, sgn }) => { piv.rotation.z = sgn * (0.012 + k * 0.075); }); },
  };
}

// bamboo canvas texture (v1 steamer)
export function bambooTex(repeat = 3) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#c99a5b'; x.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 512; i += 10) { x.fillStyle = `rgba(${90 + Math.random() * 30},${55 + Math.random() * 20},20,${0.35 + Math.random() * 0.3})`; x.fillRect(i, 0, 2, 128); }
  for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(255,230,180,.12)'; x.fillRect(Math.random() * 512, 0, 1, 128); }
  x.fillStyle = 'rgba(60,30,10,.55)'; x.fillRect(0, 8, 512, 6); x.fillRect(0, 114, 512, 6);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.x = repeat; t.colorSpace = THREE.SRGBColorSpace; return t;
}

// lazy susan: lacquer top + chrome rim + static base. Returns { group, disc } where disc spins.
export function makeSusan({ chrome, radius = 2.05, top = 0.07 }) {
  const group = new THREE.Group(), disc = new THREE.Group(); group.add(disc);
  const lacquer = new THREE.MeshPhysicalMaterial({ color: '#5a0a0e', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.2, metalness: 0.2 });
  disc.add(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius - 0.05, 0.12, 96), lacquer));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.035, 12, 120), chrome('#ffd9a0', { roughness: 0.12 })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.05; disc.add(rim);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.46, 0.012, 8, 96), chrome('#ffd9a0', { roughness: 0.2 })); inner.rotation.x = Math.PI / 2; inner.position.y = top; disc.add(inner);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 0.18, 48), chrome('#ffb13d', { roughness: 0.3 })); base.position.y = -0.15; group.add(base);
  return { group, disc };
}
