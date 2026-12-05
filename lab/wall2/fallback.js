// TEMPORARY stand-in for renderStill() from ../flow/d/elements.js (same signature), used only when that module
// is missing or throws. Flat 2D canvas drawings: martini, one dumpling, mic. Transparent background.
import { hex2rgb, mix } from './art.js';

const COAT = {
  titanium: ['#eef0ff', '#9aa6d8', '#5b4f9c', '#d6f0ff'],
  oilslick: ['#5a5f78', '#1d1f2b', '#3b6f6a', '#8e5aa8'],
  rosegold: ['#fff0e8', '#f2b8a0', '#b9725f', '#ffe1d3'],
  goldleaf: ['#fff6d0', '#e4b84a', '#9a6a1a', '#ffe9a0'],
  holo: ['#ffffff', '#b7f0ff', '#e3b8ff', '#ffe0b0'],
  enamel: ['#ff8aa4', '#e0103e', '#7a0820', '#ffd0da'],
};

const mk = (size) => { const c = document.createElement('canvas'); c.width = c.height = size; return [c, c.getContext('2d')]; };

function martini(p, s) {
  const [c, x] = mk(s);
  const cols = p?.colors?.length ? p.colors : ['#e8d7c0', '#c49a6c'];
  const L = s * 0.06, R = s * 0.94, T = s * 0.1, V = s * 0.52, cx = s / 2;
  // liquid
  const fy = T + (V - T) * 0.22;
  const lx = (y) => cx - ((cx - L) * (V - y)) / (V - T);
  x.save(); x.beginPath(); x.moveTo(lx(fy), fy); x.lineTo(s - lx(fy), fy); x.lineTo(cx, V - s * 0.01); x.closePath(); x.clip();
  if (p?.shaken !== false) {
    const g = x.createLinearGradient(0, fy, 0, V); cols.forEach((col, i) => g.addColorStop(i / Math.max(1, cols.length - 1), col));
    x.fillStyle = g; x.fillRect(0, 0, s, s);
  } else {
    cols.forEach((col, i) => { x.fillStyle = col; x.fillRect(0, fy + ((V - fy) * i) / cols.length, s, s); });
  }
  const sh = x.createLinearGradient(L, 0, R, 0); sh.addColorStop(0, 'rgba(255,255,255,.35)'); sh.addColorStop(.4, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.12)');
  x.fillStyle = sh; x.fillRect(0, 0, s, s);
  x.restore();
  // glass
  x.lineJoin = 'round'; x.lineCap = 'round';
  x.strokeStyle = 'rgba(40,44,56,.55)'; x.lineWidth = s * 0.008;
  x.beginPath(); x.moveTo(L, T); x.lineTo(cx, V); x.lineTo(R, T); x.stroke();
  x.beginPath(); x.ellipse(cx, T, (R - L) / 2, s * 0.025, 0, 0, Math.PI * 2); x.strokeStyle = 'rgba(40,44,56,.4)'; x.stroke();
  x.fillStyle = 'rgba(255,255,255,.18)'; x.fill();
  // stem + foot
  const sg = x.createLinearGradient(cx - s * 0.02, 0, cx + s * 0.02, 0); sg.addColorStop(0, 'rgba(60,66,80,.55)'); sg.addColorStop(.5, 'rgba(255,255,255,.9)'); sg.addColorStop(1, 'rgba(60,66,80,.45)');
  x.fillStyle = sg; x.fillRect(cx - s * 0.012, V, s * 0.024, s * 0.36);
  x.beginPath(); x.ellipse(cx, s * 0.9, s * 0.2, s * 0.035, 0, 0, Math.PI * 2);
  x.fillStyle = 'rgba(220,226,236,.75)'; x.fill(); x.strokeStyle = 'rgba(40,44,56,.45)'; x.stroke();
  // rim highlight
  x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = s * 0.006;
  x.beginPath(); x.moveTo(L + s * 0.06, T + s * 0.03); x.lineTo(cx - s * 0.05, V - s * 0.08); x.stroke();
  // olive on a pick + paper flag
  x.strokeStyle = '#8a6a3a'; x.lineWidth = s * 0.008; x.beginPath(); x.moveTo(s * 0.66, s * 0.02); x.lineTo(s * 0.46, s * 0.42); x.stroke();
  x.fillStyle = '#6f8f2a'; x.beginPath(); x.ellipse(s * 0.52, s * 0.31, s * 0.045, s * 0.038, -0.5, 0, Math.PI * 2); x.fill();
  x.fillStyle = '#d8342c'; x.beginPath(); x.arc(s * 0.535, s * 0.3, s * 0.014, 0, Math.PI * 2); x.fill();
  if (p?.name) {
    x.save(); x.translate(s * 0.655, s * 0.04); x.rotate(-0.08);
    x.fillStyle = '#fbf8f1'; x.shadowColor = 'rgba(0,0,0,.18)'; x.shadowBlur = s * 0.01; x.shadowOffsetY = s * 0.004;
    x.fillRect(0, 0, s * 0.3, s * 0.085); x.shadowColor = 'transparent';
    x.fillStyle = '#1b1b1b'; x.font = `700 ${s * 0.04}px "Bricolage Grotesque", system-ui, sans-serif`; x.textBaseline = 'middle';
    x.fillText(String(p.name).slice(0, 14), s * 0.016, s * 0.044, s * 0.27);
    x.restore();
  }
  return c;
}

function dumpling(p, s) {
  const [c, x] = mk(s);
  const coat = COAT[p?.coatings?.[0]] || COAT.titanium;
  const cx = s / 2, by = s * 0.78, w = s * 0.44, ht = s * 0.5;
  const path = () => {
    x.beginPath(); x.moveTo(cx - w, by);
    x.bezierCurveTo(cx - w * 1.05, by - ht * 0.55, cx - w * 0.45, by - ht, cx, by - ht * 1.02);
    x.bezierCurveTo(cx + w * 0.45, by - ht, cx + w * 1.05, by - ht * 0.55, cx + w, by);
    x.bezierCurveTo(cx + w * 0.6, by + s * 0.06, cx - w * 0.6, by + s * 0.06, cx - w, by); x.closePath();
  };
  x.save(); x.shadowColor = 'rgba(0,0,0,.18)'; x.shadowBlur = s * 0.04; x.shadowOffsetY = s * 0.02; path(); x.fillStyle = coat[2]; x.fill(); x.restore();
  path(); x.save(); x.clip();
  const g = x.createRadialGradient(cx - w * 0.35, by - ht * 0.7, s * 0.02, cx, by - ht * 0.4, w * 1.4);
  g.addColorStop(0, coat[0]); g.addColorStop(0.35, coat[1]); g.addColorStop(0.75, coat[2]); g.addColorStop(1, coat[3]);
  x.fillStyle = g; x.fillRect(0, 0, s, s);
  // pleats
  x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = s * 0.008;
  for (let i = -3; i <= 3; i++) { x.beginPath(); x.moveTo(cx + i * w * 0.08, by - ht * 0.98); x.quadraticCurveTo(cx + i * w * 0.28, by - ht * 0.55, cx + i * w * 0.36, by - ht * 0.15); x.stroke(); }
  x.restore();
  return c;
}

function mic(p, s) {
  const [c, x] = mk(s);
  const cx = s / 2;
  const bg = x.createLinearGradient(cx - s * 0.06, 0, cx + s * 0.06, 0);
  ['#3a3d48', '#f4f6fb', '#9aa0b2', '#2b2e38'].forEach((col, i) => bg.addColorStop(i / 3, col));
  x.fillStyle = bg; x.beginPath(); x.moveTo(cx - s * 0.075, s * 0.36); x.lineTo(cx + s * 0.075, s * 0.36); x.lineTo(cx + s * 0.045, s * 0.95); x.lineTo(cx - s * 0.045, s * 0.95); x.closePath(); x.fill();
  const hg = x.createRadialGradient(cx - s * 0.06, s * 0.15, s * 0.01, cx, s * 0.22, s * 0.16);
  hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.5, '#a9afbf'); hg.addColorStop(1, '#3d404c');
  x.fillStyle = hg; x.beginPath(); x.arc(cx, s * 0.22, s * 0.15, 0, Math.PI * 2); x.fill();
  x.strokeStyle = 'rgba(30,32,40,.35)'; x.lineWidth = s * 0.004;
  for (let i = -4; i <= 4; i++) { x.beginPath(); x.moveTo(cx + i * s * 0.032, s * 0.08); x.lineTo(cx + i * s * 0.032, s * 0.36); x.stroke(); }
  x.fillStyle = mix('#2b2e38', '#ffffff', 0.15); x.fillRect(cx - s * 0.08, s * 0.355, s * 0.16, s * 0.03);
  return c;
}

export async function renderStill(kind, payload, { size = 512 } = {}) {
  void hex2rgb;
  if (kind === 'drink') return martini(payload, size);
  if (kind === 'dumplings') return dumpling(payload, size);
  return mic(payload, size);
}
