// The lower image box of a pass, drawn from the drink's colours.
// shaken -> one smooth, slow gradient field. not shaken -> abstract layered shape (poured bands with soft wavy edges).
export const rng = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
export const hash = (str) => { let h = 2166136261; for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

export const hex2rgb = (h) => {
  let s = String(h || '#888').replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  const n = parseInt(s.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const lum = (h) => { const [r, g, b] = hex2rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const mix = (a, b, t) => { const A = hex2rgb(a), B = hex2rgb(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; };
const rgba = (h, a) => { const [r, g, b] = hex2rgb(h); return `rgba(${r},${g},${b},${a})`; };

export function palette(entry) {
  const c = entry?.drink?.colors?.length ? entry.drink.colors : Array.isArray(entry?.gradient) ? entry.gradient : ['#d9d4cc', '#a8b4c4'];
  return c.length === 1 ? [c[0], mix(c[0], '#ffffff', 0.6)] : c;
}

function grain(ctx, w, h, r, amt = 10) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * amt;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

export function drawArt(canvas, entry, seed) {
  const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d', { willReadFrequently: true });
  const r = rng(seed), cols = palette(entry);
  // sort light -> dark so layers read as a pour (light on top)
  const byLum = [...cols].sort((a, b) => lum(b) - lum(a));
  ctx.clearRect(0, 0, w, h);

  if (entry?.drink?.shaken !== false) {
    // base: diagonal gradient through all colours
    const a = r() * Math.PI * 2, cx = w / 2, cy = h / 2, R = Math.hypot(w, h) / 2;
    const g = ctx.createLinearGradient(cx - Math.cos(a) * R, cy - Math.sin(a) * R, cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    cols.forEach((c, i) => g.addColorStop(i / (cols.length - 1), c));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // soft blooms of each colour, large radii = smooth
    for (let i = 0; i < cols.length + 2; i++) {
      const c = cols[i % cols.length];
      const x = r() * w, y = r() * h, rad = (0.45 + r() * 0.5) * w;
      const rg = ctx.createRadialGradient(x, y, 0, x, y, rad);
      rg.addColorStop(0, rgba(c, 0.75)); rg.addColorStop(0.5, rgba(c, 0.25)); rg.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
    }
    // a little light from above
    const hl = ctx.createLinearGradient(0, 0, 0, h);
    hl.addColorStop(0, 'rgba(255,255,255,.16)'); hl.addColorStop(0.6, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl; ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, r, 9);
    return;
  }

  // layered: a calm field (lightest colour) with poured bands from the bottom, each a soft wave
  ctx.fillStyle = mix(byLum[0], '#ffffff', 0.35); ctx.fillRect(0, 0, w, h);
  const n = byLum.length;
  const tilt = (r() - 0.5) * 0.18 * h;
  for (let i = 0; i < n; i++) {
    const c = byLum[i];
    const top = h * (0.16 + (i / n) * 0.72) + (r() - 0.5) * h * 0.05;
    const amp = h * (0.025 + r() * 0.05), fr = 0.6 + r() * 1.2, ph = r() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += w / 48) {
      const u = x / w;
      const y = top + tilt * (u - 0.5) + Math.sin(u * Math.PI * 2 * fr + ph) * amp + Math.sin(u * 9 + ph * 2) * amp * 0.25;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h); ctx.closePath();
    const g = ctx.createLinearGradient(0, top - amp, 0, h);
    g.addColorStop(0, c); g.addColorStop(1, mix(c, '#000000', 0.12));
    ctx.fillStyle = g; ctx.fill();
    // thin light edge on each layer, like a meniscus
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = Math.max(1, h * 0.006);
    ctx.stroke(); ctx.restore();
  }
  // one round shape sitting in the layers (the olive / the moon), very quiet
  const ox = w * (0.62 + r() * 0.22), oy = h * (0.3 + r() * 0.25), orad = h * (0.12 + r() * 0.06);
  const og = ctx.createRadialGradient(ox - orad * 0.35, oy - orad * 0.35, orad * 0.1, ox, oy, orad);
  og.addColorStop(0, 'rgba(255,255,255,.55)'); og.addColorStop(1, rgba(byLum[Math.min(1, n - 1)], 0.0));
  ctx.fillStyle = og; ctx.beginPath(); ctx.arc(ox, oy, orad, 0, Math.PI * 2); ctx.fill();
  grain(ctx, w, h, r, 8);
}
