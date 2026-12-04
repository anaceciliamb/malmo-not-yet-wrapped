// The back of a pass: a one-off poster made from what they made — drink, plate, signature, song — in their colour.
// Two inks (their colour + near-black, cream only for violet), screenprint overprints, big type. Layout is seeded by the entry id.
import { BG, onColor, softColor, hashStr, rng, tf, fitText, tone, loadImg, strokePath, fontsReady } from './wall.js';

const imgCache = new Map();
const img = (src, cors) => { if (!src) return Promise.resolve(null); let p = imgCache.get(src); if (!p) { p = loadImg(src, cors); imgCache.set(src, p); } return p; };

// break a title into lines that fill a width at the largest size that fits
function setTitle(x, title, maxW, maxH, maxFs = 150) {
  const words = String(title || '').replace(/\s*[([].*$/, '').toUpperCase().split(/\s+/).filter(Boolean);
  let best = null;
  for (let rows = 1; rows <= Math.min(5, words.length); rows++) {
    const per = Math.ceil(words.length / rows), lines = [];
    for (let i = 0; i < words.length; i += per) lines.push(words.slice(i, i + per).join(' '));
    tf(x, 100); const w = Math.max(...lines.map((l) => x.measureText(l).width));
    const fs = Math.min(maxFs, (100 * maxW) / w, maxH / (lines.length * 0.86));
    if (!best || fs > best.fs) best = { lines, fs };
  }
  return best || { lines: [''], fs: 40 };
}
function title(x, t, px, py, maxW, maxH, col, maxFs) {
  const { lines, fs } = setTitle(x, t, maxW, maxH, maxFs); tf(x, fs); x.fillStyle = col; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  lines.forEach((l, i) => x.fillText(l, px - fs * 0.03, py + fs * 0.78 + i * fs * 0.86));
  return lines.length * fs * 0.86;
}
const circle = (x, cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r, 0, 7); };

export async function drawPoster(e, W = 400) {
  await fontsReady();
  const H = W * 1.25, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'); x.scale(W / 400, H / 500);
  const R = rng(hashStr(e.id || e.song || 'x')), c = e.color, on = onColor(c), soft = softColor(c), layout = Math.floor(R() * 3);
  const [dI, pI, aI] = await Promise.all([img(e.drinkArt), img(e.plateArt), img(e.artwork, true)]);
  const S = 300, q = String(e.queue || '').padStart(2, '0'), artist = (e.artist || '').toUpperCase();
  const meta = (col, y, align = 'left', px = 18) => { x.fillStyle = col; tf(x, 8, 'm'); x.textAlign = align; fitText(x, `${artist}${artist ? '  ·  ' : ''}NO. ${q}`, px, y, 300); };

  if (layout === 0) {
    // colour field; drink as a huge sun off the top right, plate as a tilted square, title stacked low, signature across it all
    x.fillStyle = c; x.fillRect(0, 0, 400, 500);
    if (dI) { const t = tone(dI, S, on, c, 3); x.save(); circle(x, 300 + R() * 40, 90 + R() * 40, 150); x.clip(); x.drawImage(t, 140, -60, 320, 320); x.restore(); }
    if (pI) { const t = tone(pI, S, on, c, 2); x.save(); x.translate(110, 230); x.rotate(-0.12 + R() * 0.24); x.globalCompositeOperation = 'multiply'; x.drawImage(t, -95, -95, 190, 190); x.restore(); }
    if (aI) { const t = tone(aI, 160, on, c, 3); x.save(); x.translate(330, 300); x.rotate(0.08); x.drawImage(t, -46, -46, 92, 92); x.restore(); }
    title(x, e.song, 18, 330, 364, 140, on, 120);
    meta(on, 482);
    x.save(); x.translate(30 + R() * 30, 270 + R() * 50); x.rotate(-0.14 + R() * 0.1); strokePath(x, e.signature, 1.5, on, 5.5); x.restore();
  } else if (layout === 1) {
    // near-black; drink as a tall column, plate as a ring cut-out, title runs up the right edge in colour
    x.fillStyle = BG; x.fillRect(0, 0, 400, 500);
    if (dI) x.drawImage(tone(dI, S, BG, c, 4), 0, 0, 300, 300, 0, 0, 170, 500);
    if (pI) { const t = tone(pI, S, BG, c, 2); x.save(); circle(x, 200, 220 + R() * 80, 118); x.clip(); x.globalCompositeOperation = 'screen'; x.drawImage(t, 82, 102 + (R() * 80 | 0), 236, 236); x.restore(); }
    x.strokeStyle = c; x.lineWidth = 3; circle(x, 200, 260, 132); x.stroke();
    x.save(); x.translate(392, 482); x.rotate(-Math.PI / 2); const { lines, fs } = setTitle(x, e.song, 460, 120, 110); tf(x, fs); x.fillStyle = c;
    lines.slice().reverse().forEach((l, i) => x.fillText(l, 0, -i * fs * 0.86)); x.restore();
    if (aI) { x.save(); x.translate(56, 410); x.rotate(-0.1); x.drawImage(tone(aI, 160, BG, c, 3), -42, -42, 84, 84); x.restore(); }
    x.fillStyle = c; tf(x, 8, 'm'); x.textAlign = 'left'; fitText(x, artist, 18, 30, 200);
    tf(x, 58); x.fillText(`#${q}`, 16, 96);
    x.save(); x.translate(40, 320 + R() * 50); x.rotate(-0.2); strokePath(x, e.signature, 1.45, soft, 5); x.restore();
  } else {
    // split: artwork + drink on colour above, plate on black below, title straddling the seam
    const seam = 230 + R() * 50;
    x.fillStyle = c; x.fillRect(0, 0, 400, seam); x.fillStyle = BG; x.fillRect(0, seam, 400, 500 - seam);
    if (aI) x.drawImage(tone(aI, S, on, c, 2), 0, 0, 300, 300, 18, 18, 190, 190);
    if (dI) { x.save(); circle(x, 296, 120, 92); x.clip(); x.drawImage(tone(dI, S, on, c, 3), 204, 28, 184, 184); x.restore(); }
    if (pI) { x.save(); x.beginPath(); x.rect(0, seam, 400, 500 - seam); x.clip(); x.globalCompositeOperation = 'screen'; x.drawImage(tone(pI, S, BG, c, 3), 400 - 250 + R() * 40, seam - 10, 250, 250); x.restore(); }
    // the title in two inks: colour where it falls on black, black where it falls on colour
    const draw = (col) => title(x, e.song, 18, seam - 52, 364, 130, col, 110);
    x.save(); x.beginPath(); x.rect(0, 0, 400, seam); x.clip(); draw(on); x.restore();
    x.save(); x.beginPath(); x.rect(0, seam, 400, 500 - seam); x.clip(); draw(c); x.restore();
    meta(c, 482);
    x.save(); x.translate(14, 370 + R() * 16); x.rotate(-0.06); strokePath(x, e.signature, 1.2, soft, 4.5); x.restore();
  }
  // their name, small, like a credit
  if (e.name) { x.fillStyle = layout === 0 ? on : soft; tf(x, 22, 's'); if (layout === 1) { x.textAlign = 'left'; x.fillText(e.name, 18, 484); } else { x.textAlign = 'right'; x.fillText(e.name, 382, 484); } }
  return cv;
}
