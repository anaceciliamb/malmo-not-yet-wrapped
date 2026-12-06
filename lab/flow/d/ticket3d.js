// The karaoke ticket as a floating paper object in the scene (pass and wall): printed front, plain back,
// two punched notches, a perforation, a gentle curl. Tall side ~1 like the other results.
//   buildTicket({ song, artist, line }, { head, date, line }) -> THREE.Group (+ userData.dispose / tick / poke)
import * as THREE from 'three';

const PAPER = '#f5f1ea', INK = '#0b0a10';
const W = 1, H = .6, CW = 1536, CH = Math.round(CW * H / W);

function curl(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    p.setZ(i, -.06 * (x / (W / 2)) ** 2 + .025 * Math.sin((y / H + .5) * Math.PI));
  }
  g.computeVertexNormals();
  return g;
}

function draw(ctx, r, o) {
  const s = CW / 1000;
  ctx.clearRect(0, 0, CW, CH);
  // paper with two punched notches on the long sides, at the perforation
  const px = CW * .72, nr = 26 * s;
  ctx.fillStyle = PAPER;
  ctx.beginPath(); ctx.roundRect(0, 0, CW, CH, 18 * s); ctx.fill();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath(); ctx.arc(px, 0, nr, 0, Math.PI * 2); ctx.arc(px, CH, nr, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  // a faint fibre tone
  const g = ctx.createLinearGradient(0, 0, CW, CH); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(180,165,140,.12)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH);
  // perforation
  ctx.fillStyle = 'rgba(11,10,16,.35)';
  for (let y = nr + 14 * s; y < CH - nr - 10 * s; y += 18 * s) ctx.fillRect(px - 1.5 * s, y, 3 * s, 8 * s);
  const L = 56 * s, R = px - 44 * s;
  ctx.fillStyle = INK; ctx.textBaseline = 'alphabetic';
  // kicker row + rule
  ctx.font = `700 ${32 * s}px "Space Mono", ui-monospace, monospace`;
  const sp = (t, x, y, ls = .14) => { let cx = x; for (const ch of String(t).toUpperCase()) { ctx.fillText(ch, cx, y); cx += ctx.measureText(ch).width + ls * 30 * s; } return cx - x; };
  const dw = (() => { ctx.save(); ctx.globalAlpha = 0; const w = sp(o.date, 0, -99); ctx.restore(); return w; })();
  sp(o.date, R - dw, 78 * s);
  // the head shrinks to fit beside the date (long venue names ran into it)
  const room = R - L - dw - 28 * s;
  const hw = (() => { ctx.save(); ctx.globalAlpha = 0; const w = sp(o.head, 0, -99); ctx.restore(); return w; })();
  if (hw > room) { ctx.save(); ctx.font = `700 ${32 * s * room / hw}px "Space Mono", ui-monospace, monospace`; sp(o.head, L, 78 * s); ctx.restore(); }
  else sp(o.head, L, 78 * s);
  ctx.fillRect(L, 100 * s, R - L, 4 * s);
  // the song, big, in the accent serif (two lines max, shrinks to fit)
  const song = String(r.song || ''), maxW = R - L;
  let fs = 120 * s, lines;
  const wrap = () => {
    ctx.font = `italic 400 ${fs}px "Instrument Serif", Georgia, serif`;
    const words = song.split(/\s+/); lines = ['']; for (const w of words) { const t = lines.at(-1) ? `${lines.at(-1)} ${w}` : w; if (ctx.measureText(t).width <= maxW || !lines.at(-1)) lines[lines.length - 1] = t; else lines.push(w); }
    return lines.length <= 2 && lines.every((l) => ctx.measureText(l).width <= maxW);
  };
  while (!wrap() && fs > 54 * s) fs -= 6 * s;
  let y = 120 * s + fs * .9;
  lines.slice(0, 2).forEach((l) => { ctx.fillText(l, L, y); y += fs * .95; });
  // artist
  ctx.fillStyle = 'rgba(11,10,16,.55)'; ctx.font = `700 ${30 * s}px "Space Mono", ui-monospace, monospace`;
  sp(r.artist || '', L, y - fs * .95 + 50 * s, .1);
  // foot: rule + the line
  ctx.fillStyle = 'rgba(11,10,16,.22)'; ctx.fillRect(L, CH - 112 * s, R - L, 2 * s);
  ctx.fillStyle = INK; ctx.font = `500 ${40 * s}px "Instrument Sans", system-ui, sans-serif`;
  ctx.fillText(String(r.line || o.line || ''), L, CH - 58 * s, R - L);
  // stub: the date, turned
  ctx.save(); ctx.translate((px + CW) / 2, CH / 2); ctx.rotate(-Math.PI / 2);
  ctx.font = `700 ${30 * s}px "Space Mono", ui-monospace, monospace`; ctx.fillStyle = INK; ctx.textAlign = 'left';
  const t = String(o.stub || 'Admit one').toUpperCase(); const tw = ctx.measureText(t).width + t.length * 4 * s;
  let cx = -tw / 2; for (const ch of t) { ctx.fillText(ch, cx, 10 * s); cx += ctx.measureText(ch).width + 4 * s; }
  ctx.restore();
}

export function buildTicket(r = {}, o = {}) {
  o = { head: 'Camping · Karaoke', date: '09.12', line: 'You’ll definitely sing this.', stub: 'Admit one', ...o };
  const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
  const ctx = cv.getContext('2d');
  draw(ctx, r, o);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // fonts may land after the first draw: print again
  document.fonts?.ready.then(() => { draw(ctx, r, o); tex.needsUpdate = true; }).catch(() => {});
  const geo = curl(new THREE.PlaneGeometry(W, H, 32, 12));
  const front = new THREE.MeshStandardMaterial({ map: tex, alphaTest: .5, alphaToCoverage: true, roughness: .82, metalness: 0, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .68, side: THREE.FrontSide });
  const back = new THREE.MeshStandardMaterial({ color: '#e9e3d8', alphaMap: tex, alphaTest: .5, alphaToCoverage: true, roughness: .9, emissive: '#ffffff', emissiveIntensity: .18, side: THREE.BackSide });
  const g = new THREE.Group(), card = new THREE.Group();
  card.add(new THREE.Mesh(geo, front), new THREE.Mesh(geo, back));
  g.add(card);
  let kick = 0;
  g.userData = {
    kind: 'karaoke',
    dispose() { geo.dispose(); front.dispose(); back.dispose(); tex.dispose(); },
    tick(t, dt) { kick *= Math.exp(-dt * 3); card.rotation.x = Math.sin(t * .9) * .05 + kick * .25 * Math.sin(t * 14); card.rotation.y = Math.sin(t * .6 + 1) * .08; },
    poke(k = 1) { kick = Math.min(1.5, kick + k); },
  };
  return g;
}
