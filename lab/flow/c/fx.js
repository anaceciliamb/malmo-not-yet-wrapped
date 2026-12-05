// 2D overlays that live ABOVE the glass pass:
//   foam   champagne foam: a low-res metaball field (goo), shaded and upscaled. Lands on the pass, drips down it, falls off the edge.
//   sparks additive light: disco flecks sweeping across the pass, bubble-pop rings and mist, mic waves.
// Driven by bg.js's loop (tick(dt) returns true while anything is alive).
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const R = (a, b) => a + Math.random() * (b - a);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const CELL = 2;          // css px per foam cell
const G = 1500;          // px/s^2

export function createFx(host, { getPass = () => null, onSplat = () => {} } = {}) {
  const mk = (cls) => { const c = document.createElement('canvas'); c.className = cls; Object.assign(c.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none' }); host.appendChild(c); return c; };
  const foamC = mk('fx-foam'), sparkC = mk('fx-spark');
  foamC.style.imageRendering = 'auto';
  const fctx = foamC.getContext('2d', { willReadFrequently: true });
  const acc = document.createElement('canvas'), actx = acc.getContext('2d', { willReadFrequently: true });
  const sctx = sparkC.getContext('2d');
  let W = 1, H = 1, FW = 1, FH = 1, DPR = 1, grain = null;
  let cols = ['#ffffff', '#ffffff', '#ffffff', '#ffffff'];

  // field sprite: smooth bump, peak alpha .62
  const sprite = document.createElement('canvas'); sprite.width = sprite.height = 64;
  { const g = sprite.getContext('2d'), im = g.createImageData(64, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const d = Math.hypot(x - 31.5, y - 31.5) / 32; const v = d >= 1 ? 0 : Math.pow(1 - d * d, 2) * .62; im.data[(y * 64 + x) * 4 + 3] = v * 255; im.data[(y * 64 + x) * 4] = im.data[(y * 64 + x) * 4 + 1] = im.data[(y * 64 + x) * 4 + 2] = 255; }
    g.putImageData(im, 0, 0); }
  const VIS = .54; // visible radius / sprite radius at the threshold
  // glow sprite for sparks
  const glow = document.createElement('canvas'); glow.width = glow.height = 64;
  { const g = glow.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.18, 'rgba(255,255,255,.85)'); gr.addColorStop(.42, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const tinted = new Map();
  const glowOf = (hex) => {
    if (tinted.has(hex)) return tinted.get(hex);
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.drawImage(glow, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = hex; g.fillRect(0, 0, 64, 64);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = .55; g.drawImage(glow, 16, 16, 32, 32);
    tinted.set(hex, c); return c;
  };

  const resize = (w, h) => {
    W = w; H = h; FW = Math.ceil(W / CELL) + 2; FH = Math.ceil(H / CELL) + 2;
    foamC.width = acc.width = FW; foamC.height = acc.height = FH;
    foamC.style.width = FW * CELL + 'px'; foamC.style.height = FH * CELL + 'px'; foamC.style.right = foamC.style.bottom = 'auto';
    DPR = Math.min(devicePixelRatio || 1, 2); sparkC.width = Math.round(W * DPR); sparkC.height = Math.round(H * DPR);
    grain = new Float32Array(FW * FH); for (let i = 0; i < grain.length; i++) grain[i] = Math.random();
    out = fctx.createImageData(FW, FH);
  };
  let out = null;

  // ------------------------------------------------------------ foam
  const blobs = [];
  let foamOn = false;
  const passRect = () => { const p = getPass(); return p && p.w > 0 ? p : null; };
  const inPass = (x, y, p, m = 0) => p && x > p.x + m && x < p.x + p.w - m && y > p.y + m && y < p.y + p.h - m;

  // x,y: neck in viewport px. dx,dy: neck direction (unit, screen). Some drops are lobbed onto the pass, the rest spray free.
  const spray = (x, y, dx, dy, power = 1) => {
    const p = passRect();
    const n = Math.round(46 * power);
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(dy, dx) + R(-.5, .5) * (i % 3 ? .6 : 1.2), sp = R(500, 1250) * power;
      blobs.push({ k: 'fly', x: x + R(-4, 4), y: y + R(-4, 4), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: R(2.5, 7.5), t: 0, life: R(.6, 1.4) });
    }
    if (p) { // lobbed onto the glass: ballistic solve to a target, lands exactly at T
      const m = 18, k = Math.round(20 * power);
      for (let i = 0; i < k; i++) {
        const tx = R(p.x + m, p.x + p.w - m), ty = p.y + m + Math.pow(Math.random(), 1.6) * (p.h * .62);
        const T = R(.32, .62) + i * .012;
        blobs.push({ k: 'fly', x, y, vx: (tx - x) / T, vy: (ty - y - .5 * G * T * T) / T, r: R(5, 10), t: 0, T, tx, ty, life: T + .1 });
      }
    }
    foamOn = true;
  };
  let splatSfx = 0;
  const stepFoam = (dt) => {
    const p = passRect();
    for (let i = blobs.length - 1; i >= 0; i--) {
      const b = blobs[i]; b.t += dt;
      if (b.k === 'fly') {
        b.vy += G * dt; b.vx *= Math.exp(-dt * .5); b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.T != null && b.t >= b.T) { // landed on the glass
          b.k = 'stuck'; b.x = b.tx; b.y = b.ty; b.t = 0; b.r0 = b.r * R(1.5, 2.3); b.life = R(4.2, 6.5); b.drip = b.r0 > 10 && Math.random() < .45 ? R(.2, 1.1) : -1;
          if (splatSfx <= 0) { onSplat(); splatSfx = .06; }
          // a couple of satellites
          for (let s = 0; s < 2; s++) blobs.push({ k: 'stuck', x: b.x + R(-14, 14), y: b.y + R(-10, 10), r0: b.r * R(.5, .9), t: 0, life: R(3, 5), drip: -1 });
          continue;
        }
        if (b.t > b.life || b.y > H + 40 || b.x < -40 || b.x > W + 40) { blobs.splice(i, 1); continue; }
        b.rr = b.r * (1 - ss(b.life * .6, b.life, b.t));
      } else if (b.k === 'stuck') {
        const grow = ss(0, .12, b.t), fade = 1 - ss(b.life * .5, b.life, b.t);
        b.rr = b.r0 * (.55 + .45 * grow) * fade;
        if (b.drip > 0 && b.t > b.drip) { b.drip = -1; blobs.push({ k: 'drip', x: b.x + R(-3, 3), y: b.y + b.r0 * .4, m: b.r0 * R(.42, .55), v: 0, t: 0, lastY: b.y + b.r0 * .4, wob: R(0, 6) }); }
        if (b.t > b.life) blobs.splice(i, 1);
      } else if (b.k === 'drip') {
        b.v = Math.min(90, b.v + dt * 200 * (b.m / 6)); b.y += b.v * dt * Math.min(1, b.m / 5); b.x += Math.sin(b.t * 3 + b.wob) * dt * 2;
        b.rr = b.m * .8;
        if (b.y - b.lastY > 1.6) { blobs.push({ k: 'stuck', x: b.x, y: b.y - 1, r0: b.m * .62, t: .12, life: R(1.8, 3), drip: -1 }); b.lastY = b.y; b.m -= .09; }
        if (p && b.y > p.y + p.h - 4) { b.k = 'hang'; b.t = 0; b.y = p.y + p.h - 2; }
        else if (b.m < 2.6) { b.k = 'stuck'; b.r0 = b.m * 1.1; b.t = .12; b.life = R(1.2, 2); b.drip = -1; }
      } else if (b.k === 'hang') { // swells on the bottom edge, then lets go
        b.rr = b.m * (.62 + .35 * ss(0, .5, b.t)); b.y += dt * 6;
        if (b.t > R(.35, .7)) { b.k = 'fall'; b.vy = 40; b.r = b.rr; b.t = 0; }
      } else if (b.k === 'fall') {
        b.vy += G * .7 * dt; b.y += b.vy * dt; b.rr = b.r * (1 - ss(.6, 1.1, b.t)); b.r *= 1 - dt * .2;
        if (b.y > H + 30 || b.t > 1.1) blobs.splice(i, 1);
      }
    }
    if (splatSfx > 0) splatSfx -= dt;
    if (!blobs.length) { if (foamOn) { fctx.clearRect(0, 0, FW, FH); foamOn = false; } return false; }
    // accumulate field
    actx.globalCompositeOperation = 'source-over'; actx.clearRect(0, 0, FW, FH); actx.globalCompositeOperation = 'lighter';
    for (const b of blobs) {
      const rr = (b.rr || 0) / VIS / CELL; if (rr < .3) continue;
      actx.drawImage(sprite, b.x / CELL - rr, b.y / CELL - rr, rr * 2, rr * 2);
    }
    const A = actx.getImageData(0, 0, FW, FH).data, O = out.data;
    for (let y = 1; y < FH - 1; y++) {
      for (let x = 1; x < FW - 1; x++) {
        const i = y * FW + x, a = A[i * 4 + 3] / 255, o = i * 4;
        if (a < .2) { O[o + 3] = 0; continue; }
        const e = ss(.24, .32, a);
        const gx = (A[(i - 1) * 4 + 3] - A[(i + 1) * 4 + 3]) / 255, gy = (A[(i - FW) * 4 + 3] - A[(i + FW) * 4 + 3]) / 255;
        const rim = 1 - ss(.3, .62, a);                                   // thin, slightly darker meniscus at the edge
        const spec = Math.pow(clamp(gx * .7 + gy * 1.3 - .05, 0, 1), 1.5) * 1.2; // highlight on upper-left slopes
        const bub = grain[i] > .992 ? .9 : 1;                             // a few tiny bubbles
        const sh = (1 - rim * .1) * bub;
        O[o] = clamp(250 * sh + 40 * spec, 0, 255); O[o + 1] = clamp(246 * sh + 40 * spec, 0, 255); O[o + 2] = clamp(236 * sh + 36 * spec, 0, 255);
        O[o + 3] = e * clamp(.62 + a * .38 + spec * .3, 0, .96) * 255;
      }
    }
    fctx.putImageData(out, 0, 0);
    return true;
  };

  // ------------------------------------------------------------ sparks
  const sparks = [];
  const flecks = (x, y, spin = 1) => {
    const n = Math.round(clamp((W * H) / 4500, 80, 190));
    const reach = Math.hypot(W, H);
    for (let i = 0; i < n; i++) {
      const a = R(0, Math.PI * 2);
      sparks.push({ k: 'fleck', cx: x, cy: y, a, rad: R(.1, .9) * reach, w: R(.5, .85) * spin, t: -R(0, .2), life: R(2.2, 3.4), s: R(3, 7), c: cols[i % 4], white: Math.random() < .45 });
    }
  };
  const ring = (x, y, o = {}) => sparks.push({ k: 'ring', x, y, r0: o.r0 ?? 10, r1: o.r1 ?? 80, t: -(o.delay || 0), life: o.dur ?? .6, c: o.color || '#ffffff', w: o.width ?? 2 });
  const mist = (x, y, r, n = 26) => {
    for (let i = 0; i < n; i++) { const a = R(0, Math.PI * 2), sp = R(120, 420); sparks.push({ k: 'mist', x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, t: 0, life: R(.35, .8), s: R(1.2, 3), c: cols[i % 4] }); }
  };
  let sparkOn = false;
  const stepSparks = (dt) => {
    if (!sparks.length) { if (sparkOn) { sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, sparkC.width, sparkC.height); sparkOn = false; } return false; }
    sparkOn = true;
    sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, sparkC.width, sparkC.height);
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0); sctx.globalCompositeOperation = 'lighter';
    const p = passRect();
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.t += dt;
      if (s.t > s.life) { sparks.splice(i, 1); continue; }
      if (s.t < 0) continue;
      const u = s.t / s.life;
      if (s.k === 'fleck') {
        s.a += s.w * dt; s.w *= Math.exp(-dt * .25);
        const x = s.cx + Math.cos(s.a) * s.rad, y = s.cy + Math.sin(s.a) * s.rad * .62;
        const on = inPass(x, y, p) ? 1.5 : 1;                        // brighter when it crosses the glass
        const al = ss(0, .1, u) * (1 - ss(.65, 1, u)) * on, sz = s.s * (on > 1 ? 1.25 : 1) * 3;
        sctx.globalAlpha = clamp(al, 0, 1);
        sctx.save(); sctx.translate(x, y); sctx.rotate(s.a + Math.PI / 2); sctx.scale(1.7, .75);
        sctx.drawImage(s.white ? glow : glowOf(s.c), -sz, -sz, sz * 2, sz * 2); sctx.restore();
      } else if (s.k === 'ring') {
        const e = 1 - Math.pow(1 - u, 3);
        sctx.globalAlpha = (1 - u) * .8; sctx.strokeStyle = s.c; sctx.lineWidth = s.w * (1 - u * .6);
        sctx.beginPath(); sctx.arc(s.x, s.y, s.r0 + (s.r1 - s.r0) * e, 0, Math.PI * 2); sctx.stroke();
      } else if (s.k === 'mist') {
        s.vy += 500 * dt; s.vx *= Math.exp(-dt * 3); s.vy *= Math.exp(-dt * 2); s.x += s.vx * dt; s.y += s.vy * dt;
        sctx.globalAlpha = (1 - u) * .9; const sz = s.s * 3;
        sctx.drawImage(glowOf(s.c), s.x - sz, s.y - sz, sz * 2, sz * 2);
      }
    }
    sctx.globalAlpha = 1; sctx.globalCompositeOperation = 'source-over';
    return true;
  };

  return {
    spray, flecks, ring, mist, resize,
    setColors(c) { cols = c.slice(0, 4); tinted.clear(); },
    tick(dt) { const a = stepFoam(dt), b = stepSparks(dt); return a || b; },
    get _blobs() { return blobs; },
    get busy() { return blobs.length > 0 || sparks.length > 0; },
    clear() { blobs.length = 0; sparks.length = 0; },
    destroy() { foamC.remove(); sparkC.remove(); },
  };
}
