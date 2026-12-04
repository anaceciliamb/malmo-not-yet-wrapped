// Chapter 01 · Pre-drinks @ the Office — 16:00.
// The workday dissolves into a party: one persistent chrome world (bottle, coupe, baubles, disco ball,
// a laptop that closes itself, sticky notes, rising bubbles) with the camera travelling between beats.

const PAL = { bg: '#0b0a06', ink: '#f6f1ea', a: '#c8ff3d', b: '#ffc93d', c: '#3df2ff', d: '#ff7a3d' };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeIO = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- music bed
// ~118bpm soft house: sine kick, offbeat chord stabs, sleigh-bell noise hats, bell sparkles.
const BED = {
  start(ac, out) {
    const bus = ac.createGain(); bus.gain.value = 0; bus.gain.setTargetAtTime(0.5, ac.currentTime, 0.6);
    const duck = ac.createGain(); duck.gain.value = BED.duckLevel ?? 1; bus.connect(duck).connect(out); BED.duckNode = duck;
    const stabF = ac.createBiquadFilter(); stabF.type = 'lowpass'; stabF.frequency.value = 1500; stabF.Q.value = 2; stabF.connect(bus);
    const len = ac.sampleRate, nb = ac.createBuffer(1, len, ac.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const chords = [[53, 57, 60, 64], [50, 53, 57, 60], [55, 58, 62, 65], [48, 52, 55, 58]]; // Fmaj7 Dm7 Gm7 C7
    const roots = [41, 38, 43, 36];
    const step = 60 / 118 / 4;
    let next = ac.currentTime + 0.12, i = 0;
    const tone = (f, t, dur, type, g, dest = bus) => {
      const o = ac.createOscillator(), e = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.006); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(e).connect(dest); o.start(t); o.stop(t + dur + 0.05);
      return o;
    };
    const bell = (t, g, dur, fq) => {
      const s = ac.createBufferSource(); s.buffer = nb; s.playbackRate.value = rnd(0.9, 1.1);
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fq; f.Q.value = 3;
      const e = ac.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.004); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f).connect(e).connect(bus); s.start(t, Math.random() * 0.5, dur + 0.05);
    };
    const sched = (n, t) => {
      const s = n % 16, bar = Math.floor(n / 16) % 4;
      if (s % 4 === 0) { const k = tone(150, t, 0.22, 'sine', 0.55); k.frequency.exponentialRampToValueAtTime(42, t + 0.12); }
      bell(t, s % 2 ? 0.05 : 0.025, 0.035, 8200);
      if (s % 4 === 2) {
        bell(t, 0.06, 0.14, 6400); bell(t + 0.018, 0.04, 0.12, 9800);
        chords[bar].forEach((m) => { tone(mf(m), t, 0.2, 'sawtooth', 0.035, stabF); tone(mf(m) * 1.003, t, 0.2, 'square', 0.015, stabF); });
      }
      if (s === 0 || s === 10) tone(mf(roots[bar]), t, s === 0 ? 0.38 : 0.22, 'triangle', 0.22);
      if (s === 7 || s === 15 || (s === 13 && bar % 2)) { const c = chords[bar]; tone(mf(c[(n * 7) % 4] + 24), t, 0.5, 'sine', 0.035); }
    };
    const timer = setInterval(() => {
      while (next < ac.currentTime + 0.14) { sched(i, next); next += step; i++; }
    }, 25);
    return () => {
      clearInterval(timer);
      bus.gain.cancelScheduledValues(ac.currentTime);
      bus.gain.setTargetAtTime(0, ac.currentTime, 0.15);
      if (BED.duckNode === duck) BED.duckNode = null;
      setTimeout(() => { try { bus.disconnect(); duck.disconnect(); } catch (e) { /* noop */ } }, 900);
    };
  },
};

const duckBed = (ac, level) => { BED.duckLevel = level; if (BED.duckNode && ac) BED.duckNode.gain.setTargetAtTime(level, ac.currentTime, 0.12); };

// ---------------------------------------------------------------- top-5 "track previews" (one tiny synthesized jingle per row)
// events: [timeOffset s, midi, dur s, wave, gain] or [t, 'bell', dur, freq, gain] or [t, 'fizz']
const PREVIEWS = [
  () => { const e = [], st = 60 / 128 / 2, arp = [65, 69, 72, 76, 77, 76, 72, 69]; // bright Fmaj7 arpeggio + sleigh bells
    for (let i = 0; i < 22; i++) { e.push([i * st, arp[i % 8] + 12, 0.2, 'triangle', 0.08]); if (i % 2 === 0) e.push([i * st, 'bell', 0.06, 8400, 0.05]); if (i % 4 === 0) e.push([i * st, arp[0] - 24, 0.3, 'sine', 0.16]); }
    return e; },
  () => { const e = [], st = 0.15; // bubbly: rising blips + C major pluck
    for (let i = 0; i < 20; i++) { e.push([i * st, [72, 76, 79, 84][i % 4] + (i % 8 > 3 ? 2 : 0), 0.12, 'square', 0.035]); e.push([i * st + 0.07, 'fizz', 0.05, rnd(1800, 4200), 0.05]); }
    return e; },
  () => { const e = [], st = 60 / 84; // lazy lo-fi minor 7 chords
    [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]].forEach((c, i) => c.forEach((m, k) => e.push([i * st * 0.8 + k * 0.03, m, st * 0.8, 'sine', 0.06])));
    for (let i = 0; i < 6; i++) e.push([i * st * 0.4, 'bell', 0.05, 5200, 0.03]);
    return e; },
  () => { const e = [], st = 0.22, mel = [79, 76, 72, 76, 79, 84, 83, 79, 77, 74, 71, 74, 76]; // music-box waltz
    mel.forEach((m, i) => { e.push([i * st, m + 12, 0.5, 'sine', 0.07]); e.push([i * st, m + 24, 0.25, 'sine', 0.02]); if (i % 3 === 0) e.push([i * st, m - 12, 0.6, 'triangle', 0.06]); });
    return e; },
  () => { const e = [], st = 0.17, pen = [62, 64, 67, 69, 71, 74, 76, 79]; // pentatonic pluck, dinner is calling
    [0, 2, 4, 5, 7, 5, 4, 2, 3, 5, 6, 7, 6, 4, 2, 0].forEach((k, i) => e.push([i * st, pen[k], 0.25, 'sawtooth', 0.04]));
    for (let i = 0; i < 4; i++) e.push([i * st * 4, 50, 0.5, 'triangle', 0.12]);
    return e; },
];

// ---------------------------------------------------------------- copy (every user-facing string; edit via #edit)
const COPY = {
  'title.kicker': 'Chapter 01 · Wed 9 Dec ·',
  'title.kickerHi': 'Pre-drinks',
  'title.clockFrom': '15:59',
  'title.clockTo': '16:00',
  'title.ghost1': 'Out of office',
  'title.band': 'Pre-drinks',
  'title.ghost2': 'Cheers',
  'title.ghost3': 'Out of office',
  'title.tagline': 'Laptops down · glasses up',
  'title.bugle': 'Official pre-drinks bugle: sounded.',
  'meetings.kicker': 'Your calendar after',
  'meetings.kickerHi': '16:00',
  'meetings.countFrom': '7',
  'meetings.value': '0',
  'meetings.unit': 'meetings',
  'meetings.line': 'Every single one declined itself. Iconic.',
  'meetings.foot': 'Auto-reply: on · Laptop: closing',
  'laptop.bar': 'Automatic reply',
  'laptop.meeting1': '16:00 Sync',
  'laptop.meeting2': '16:30 Q4 recap',
  'laptop.meeting3': '17:00 1:1',
  'laptop.meeting4': '17:30 Standup',
  'laptop.big1': 'Out of',
  'laptop.big2': 'office.',
  'laptop.line1': 'Back when the bubbles',
  'laptop.line2': 'run out. Probably Thursday.',
  'laptop.sent': 'SENT 16:00:00',
  'note.1': 'Q4 deck??', 'note.2': 'reply\nlater', 'note.3': 'bubbles\n> emails', 'note.4': 'sync?\nno.', 'note.5': 'OOO',
  'note.6': 'cheers!', 'note.7': '16:00\n= go', 'note.8': 'ctrl+\nparty', 'note.9': 'inbox\nzero*',
  'note.stamp': '16:00 ✓',
  'pop.kicker': 'Your first official act of the evening',
  'pop.line1': 'Pop the',
  'pop.line2': 'cork.',
  'pop.line2em': 'Go on.',
  'pop.cue': 'Tap or flick the bottle',
  'pop.aria': 'Pop the cork',
  'pop.boom': 'POP!',
  'pop.after1': 'You are now',
  'pop.afterHi': 'officially',
  'pop.after2': 'off the clock.',
  'pop.gloves': 'White gloves: mandatory.',
  'pop.credit': 'House rules, courtesy of the boss.',
  'bottle.label': 'PRE—DRINKS',
  'bottle.small': 'CUVÉE 16:00 · OFFICE RESERVE · 09.12',
  'top5.kicker': 'Your top 5',
  'top5.title': 'Things you’ll say',
  'top5.titleEm': 'at 16:01',
  'top5.1': 'Laptop’s closed.',
  'top5.1b': 'Mentally too.',
  'top5.1sub': 'Projected: said 47 times',
  'top5.hint': 'Tap to change tracks',
  'top5.2': 'Who brought the bubbly?',
  'top5.2sub': 'Asked 12 times before anyone checked the fridge',
  'top5.3': 'I’ll reply tomorrow',
  'top5.3sub': 'Ranked #1 fib of the season',
  'top5.4': 'Is this the Christmas playlist?',
  'top5.4sub': 'It has been since November',
  'top5.5': 'Pace yourself, dinner’s at 18:00',
  'top5.5sub': 'Said once. Ignored by everyone.',
  'top5.service': 'Presented by the white gloves',
  'top5.next': 'Next →',
  'calling.kicker': 'Up next · Dinner @ Såjja',
  'calling.big': '18:00',
  'calling.line': 'is calling.',
  'calling.hi': 'Asian fusion',
  'calling.p1': 'at Såjja.',
  'calling.p2': 'Bring an appetite. Leave the laptop.',
};

// ---------------------------------------------------------------- DOM
const escA = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// slot-machine reels: each digit rolls forward from clockFrom to clockTo (last digit always does a full lap)
function clockHTML(from, to) {
  from = String(from); to = String(to);
  const n = to.length; let out = '';
  for (let i = 0; i < n; i++) {
    const a = from[i], b = to[i];
    if (!/\d/.test(b)) { out += `<div class="oc-colon">${escA(b)}</div>`; continue; }
    let seq = [b];
    if (a !== undefined && /\d/.test(a)) {
      let steps = (+b - +a + 10) % 10;
      if (i === n - 1 && steps < 5) steps += 10;
      seq = []; for (let k = 0; k <= steps; k++) seq.push((+a + k) % 10);
    }
    const d = (0.6 + (n - 1 - i) * 0.22).toFixed(2);
    out += `<div class="oc-reel"><div class="oc-strip" style="--n:${seq.length - 1};--d:${d}s">${seq.map((x) => `<i>${x}</i>`).join('')}</div></div>`;
  }
  return out;
}
const buildHTML = (h, t) => ({
  title: `
    <div>
      <div class="oc-k rv" style="--d:.1s">${h('office.title.kicker')} <b>${h('office.title.kickerHi')}</b></div>
      <div class="oc-clock" role="img" aria-label="${escA(t('office.title.clockTo'))}">${clockHTML(t('office.title.clockFrom'), t('office.title.clockTo'))}</div>
      <div class="oc-k oc-bugle rv" style="--d:2.5s">${h('office.title.bugle')}</div>
    </div>
    <div class="oc-band" aria-hidden="true"><div class="oc-track">
      <span class="ghost">${h('office.title.ghost1')}</span><span class="hero">${h('office.title.band')}</span><span class="ghost">${h('office.title.ghost2')}</span><span class="ghost">${h('office.title.ghost3')}</span>
    </div></div>
    <div class="oc-venue"><span class="ln"><span style="--d:2.3s">${h('office.chapter.venue')}</span></span><small class="rv" style="--d:2.6s">${h('office.title.tagline')}</small></div>`,
  meetings: `
    <div class="wrap">
      <div class="oc-k rv" style="--d:.1s">${h('office.meetings.kicker')} <b>${h('office.meetings.kickerHi')}</b></div>
      <div class="oc-zero" aria-label="${escA(t('office.meetings.value'))}">${escA(t('office.meetings.countFrom'))}</div>
      <h3><span class="ln"><span style="--d:.35s">${h('office.meetings.unit')}</span></span></h3>
      <p class="rv" style="--d:1.5s">${h('office.meetings.line')}</p>
      <div class="oc-k rv" style="--d:1.9s">${h('office.meetings.foot')}</div>
    </div>`,
  pop: `
    <div>
      <div class="oc-k rv" style="--d:.1s">${h('office.pop.kicker')}</div>
      <h2><span class="ln"><span style="--d:.2s">${h('office.pop.line1')}</span></span><span class="ln"><span style="--d:.32s">${h('office.pop.line2')} <em>${h('office.pop.line2em')}</em></span></span></h2>
    </div>
    <div class="oc-hit" data-interactive role="button" tabindex="0" aria-label="${escA(t('office.pop.aria'))}"></div>
    <div class="oc-cue" aria-hidden="true"><i></i><i></i><span>${h('office.pop.cue')}</span></div>
    <div class="oc-boom" aria-hidden="true">${h('office.pop.boom')}</div>
    <div class="oc-bottom">
      <div class="oc-after">${h('office.pop.after1')} <b>${h('office.pop.afterHi')}</b> ${h('office.pop.after2')}</div>
      <div class="oc-k oc-gloves rv" style="--d:.9s">${h('office.pop.gloves')}<br>${h('office.pop.credit')}</div>
    </div>`,
  top5: `
    <div class="wrap">
      <div class="oc-k rv" style="--d:.05s">${h('office.top5.kicker')}</div>
      <h2 class="rv" style="--d:.12s">${h('office.top5.title')} <em>${h('office.top5.titleEm')}</em></h2>
      <ol class="oc-list" data-interactive>
        ${[1, 2, 3, 4, 5].map((n, i) => `<li data-row="${i}" class="${i === 0 ? 'open' : ''}" style="--d:${(0.25 + i * 0.1).toFixed(2)}s" tabindex="0">
          <span class="n">${n}</span>
          <span class="tx"><span class="ttl">${h('office.top5.' + n)}${n === 1 ? ` <br>${h('office.top5.1b')}` : ''}</span><span class="sub"><span><small>${h('office.top5.' + n + 'sub')}</small>${n === 1 ? `<em class="hint">${h('office.top5.hint')}</em>` : ''}</span></span></span>
          <span class="ic"><span class="bars"><i></i><i></i><i></i></span><span class="ar"></span></span></li>`).join('')}
      </ol>
      <div class="oc-foot5"><div class="oc-k rv" style="--d:.9s">${h('office.top5.service')}</div><button class="oc-next" data-interactive type="button">${h('office.top5.next')}</button></div>
    </div>`,
  calling: `
    <div class="oc-k rv" style="--d:.2s">${h('office.calling.kicker')}</div>
    <div class="big"><span class="ln"><span style="--d:.35s">${h('office.calling.big')}</span></span></div>
    <div class="row">
      <div class="serif"><span class="ln"><span style="--d:.9s">${h('office.calling.line')}</span></span></div>
      <p class="rv" style="--d:1.3s"><b>${h('office.calling.hi')}</b> ${h('office.calling.p1')}<br>${h('office.calling.p2')}</p>
    </div>`,
});

// ---------------------------------------------------------------- canvas textures (text from ctx.t)
function noteCanvas(text, stamp, bg, ink = '#14120a') {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 256);
  const gr = g.createLinearGradient(0, 0, 0, 60); gr.addColorStop(0, 'rgba(0,0,0,.14)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 60);
  g.fillStyle = ink; g.textAlign = 'left'; g.textBaseline = 'top';
  const lines = String(text).split('\n').slice(0, 3);
  const longest = Math.max(1, ...lines.map((l) => l.length));
  g.font = `italic ${Math.min(52, Math.floor(400 / longest))}px "Instrument Serif", Georgia, serif`;
  lines.forEach((l, i) => g.fillText(l, 22, 50 + i * 54));
  g.font = '700 14px "Space Mono", monospace'; g.globalAlpha = 0.55; g.fillText(stamp, 22, 220);
  return c;
}
const fitFont = (g, text, max, px, font) => { g.font = font(px); const w = g.measureText(text).width; if (w > max) g.font = font(Math.floor(px * max / w)); };
function labelCanvas(t) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = PAL.a; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = '#0b0a06'; g.textAlign = 'center'; g.textBaseline = 'middle';
  fitFont(g, t('office.bottle.label'), 480, 92, (p) => `800 ${p}px "Bricolage Grotesque", sans-serif`);
  g.fillText(t('office.bottle.label'), 512, 112);
  fitFont(g, t('office.bottle.small'), 560, 22, (p) => `700 ${p}px "Space Mono", monospace`);
  g.fillText(t('office.bottle.small'), 512, 186);
  g.fillRect(260, 40, 504, 3); g.fillRect(260, 220, 504, 3);
  return c;
}
function screenCanvas(t) {
  const W = 1024, H = 640, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#101014'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#1c1c22'; g.fillRect(0, 0, W, 54);
  ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.arc(30 + i * 26, 27, 8, 0, 7); g.fill(); });
  g.fillStyle = 'rgba(255,255,255,.5)'; g.font = '700 18px "Space Mono", monospace'; g.fillText(t('office.laptop.bar'), 120, 33);
  [1, 2, 3, 4].forEach((n, i) => {
    const s = t('office.laptop.meeting' + n), y = 96 + i * 120;
    g.fillStyle = 'rgba(61,242,255,.16)'; g.fillRect(40, y, 300, 96);
    g.fillStyle = PAL.c; g.fillRect(40, y, 6, 96);
    g.fillStyle = 'rgba(255,255,255,.75)'; fitFont(g, s, 260, 22, (p) => `700 ${p}px "Space Mono", monospace`); g.fillText(s, 62, y + 54);
    g.strokeStyle = PAL.d; g.lineWidth = 5; g.beginPath(); g.moveTo(52, y + 48); g.lineTo(330, y + 48); g.stroke();
  });
  g.fillStyle = PAL.a;
  const big = (p) => `800 ${p}px "Bricolage Grotesque", sans-serif`;
  fitFont(g, t('office.laptop.big1'), 600, 104, big); g.fillText(t('office.laptop.big1'), 390, 210);
  fitFont(g, t('office.laptop.big2'), 600, 104, big); g.fillText(t('office.laptop.big2'), 390, 310);
  g.fillStyle = 'rgba(255,255,255,.85)';
  const ser = (p) => `italic ${p}px "Instrument Serif", serif`;
  fitFont(g, t('office.laptop.line1'), 600, 42, ser); g.fillText(t('office.laptop.line1'), 392, 400);
  fitFont(g, t('office.laptop.line2'), 600, 42, ser); g.fillText(t('office.laptop.line2'), 392, 448);
  g.fillStyle = PAL.b; g.font = '700 20px "Space Mono", monospace'; g.fillText(t('office.laptop.sent'), 392, 540);
  return c;
}

// ---------------------------------------------------------------- chapter
export default {
  id: 'office', num: '01', title: 'Pre-drinks', time: '16:00', venue: '@ the Office',
  palette: PAL,
  copy: COPY,
  aurora: { intensity: 1, speed: 1, scale: 1, spread: 0.25, focus: [0, 0], mode: 0 },
  slides: [
    { id: 'title', duration: 6500 },
    { id: 'meetings', duration: 5600 },
    { id: 'pop', duration: null },
    { id: 'top5', duration: 8600 },
    { id: 'calling', duration: 4800 },
  ],

  async mount({ root, layer, slides, ctx }) {
    // css
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = new URL('./office.css', import.meta.url).href;
    document.head.appendChild(link);
    const cssReady = new Promise((r) => { link.onload = r; link.onerror = r; setTimeout(r, 1500); });
    if (ctx.reduced) root.classList.add('oc-reduced');

    const ids = ['title', 'meetings', 'pop', 'top5', 'calling'];
    const cls = { title: 'oc-title', meetings: 'oc-meet', pop: 'oc-pop', top5: 'oc-top', calling: 'oc-call' };
    const html = buildHTML(ctx.h, ctx.t);
    slides.forEach((s, i) => { s.classList.add(cls[ids[i]]); s.innerHTML = html[ids[i]]; });

    const [THREE] = await Promise.all([
      import('three'), Promise.resolve({}),
      Promise.race([Promise.all([
        document.fonts.load('italic 52px "Instrument Serif"'), document.fonts.load('800 92px "Bricolage Grotesque"'),
        document.fonts.load('700 20px "Space Mono"')]), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}),
      cssReady,
    ]);

    // ---------- renderer / scene
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(ctx.dpr);
    renderer.setSize(ctx.width, ctx.height, false);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    layer.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, ctx.width / ctx.height, 0.05, 80);

    // coloured studio for the chrome to reflect (Wrapped-style iridescent chrome)
    const pmrem = new THREE.PMREMGenerator(renderer);
    // custom neon studio: dark dome + coloured softboxes, so chrome reads dark with neon streaks (Wrapped look)
    const room = new THREE.Scene();
    const domeGeo = new THREE.SphereGeometry(20, 32, 16), domeMat = new THREE.MeshBasicMaterial({ color: '#2a2140', side: THREE.BackSide });
    room.add(new THREE.Mesh(domeGeo, domeMat));
    const panelGeo = new THREE.BoxGeometry(1, 1, 1);
    const panelMats = [];
    [[PAL.a, [-8, 1, -1], [0.3, 14, 9], 2.2], [PAL.c, [8, 2, 1], [0.3, 12, 8], 2.2], [PAL.d, [0, -8, 2], [16, 0.3, 8], 2],
      [PAL.b, [1, 8, -3], [10, 0.3, 7], 2.2], ['#7b5cff', [-2, 0, 9], [10, 9, 0.3], 1.8], ['#ff3d9a', [4, -1, -9], [9, 10, 0.3], 1.6],
      ['#ffffff', [0, 7, 7], [6, 0.3, 2], 3], ['#ffffff', [-6, 5, 3], [0.3, 2, 4], 3], [PAL.c, [-6, -5, 6], [5, 5, 0.3], 1.6]].forEach(([col, p, s, k]) => {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k) });
      panelMats.push(m);
      const b = new THREE.Mesh(panelGeo, m); b.position.set(...p); b.scale.set(...s); b.lookAt(0, 0, 0); room.add(b);
    });
    const envRT = pmrem.fromScene(room, 0.025);
    scene.environment = envRT.texture;
    domeGeo.dispose(); domeMat.dispose(); panelGeo.dispose(); panelMats.forEach((m) => m.dispose());

    const rim = (col, i, p) => { const l = new THREE.DirectionalLight(col, i); l.position.set(...p); scene.add(l); return l; };
    rim(PAL.a, 2.2, [-6, 3, -4]); rim(PAL.c, 2.0, [7, 2, -3]); rim(PAL.d, 1.6, [0, -6, 3]); rim('#ffffff', 0.8, [2, 5, 8]);

    const chrome = (col = '#ffffff', o = {}) => new THREE.MeshPhysicalMaterial({
      color: col, metalness: 1, roughness: 0.1, iridescence: 1, iridescenceIOR: 1.7, iridescenceThicknessRange: [180, 820],
      clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.5, ...o,
    });
    const V = (x, y) => new THREE.Vector2(x, y);
    const textures = [];
    const tex = (canvas) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; textures.push(t); return t; };

    // ---------- hero: bottle
    const bottle = new THREE.Group(); bottle.position.set(0, -1.75, 0); scene.add(bottle);
    const bottleInner = new THREE.Group(); bottle.add(bottleInner);
    const bPts = [[0, 0], [0.5, 0], [0.56, 0.03], [0.58, 0.12], [0.58, 1.85], [0.56, 2.02], [0.46, 2.3], [0.3, 2.6], [0.21, 2.82], [0.19, 3.22], [0.225, 3.27], [0.225, 3.38], [0.19, 3.42], [0, 3.42]].map(([x, y]) => V(x, y));
    const bottleMesh = new THREE.Mesh(new THREE.LatheGeometry(bPts, 72), chrome('#eafff0', { roughness: 0.06 }));
    bottleInner.add(bottleMesh);
    const fPts = [[0.33, 2.52], [0.25, 2.72], [0.205, 2.86], [0.202, 3.24], [0.235, 3.28], [0.235, 3.4], [0.2, 3.44]].map(([x, y]) => V(x, y));
    const foil = new THREE.Mesh(new THREE.LatheGeometry(fPts, 64), chrome(PAL.b, { roughness: 0.28, iridescence: 0.5 }));
    bottleInner.add(foil);
    const label = new THREE.Mesh(new THREE.CylinderGeometry(0.587, 0.587, 0.78, 72, 1, true),
      new THREE.MeshStandardMaterial({ map: tex(labelCanvas(ctx.t)), roughness: 0.45, metalness: 0.1, envMapIntensity: 0.6 }));
    label.position.y = 1.05; label.rotation.y = Math.PI; bottleInner.add(label);
    // cork (mushroom)
    const cork = new THREE.Group();
    const corkMat = new THREE.MeshStandardMaterial({ color: '#d6a466', roughness: 0.75, metalness: 0 });
    const cStem = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.26, 28), corkMat); cStem.position.y = 0.13;
    const cTop = new THREE.Mesh(new THREE.SphereGeometry(0.235, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), corkMat); cTop.scale.y = 0.75; cTop.position.y = 0.24;
    const cCap = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.05, 28), chrome(PAL.b, { roughness: 0.2 })); cCap.position.y = 0.25;
    cork.add(cStem, cTop, cCap);
    const CORK_HOME = new THREE.Vector3(0, 3.38, 0);
    const corkHome = () => { bottleInner.add(cork); cork.position.copy(CORK_HOME); cork.rotation.set(0, 0, 0); };
    corkHome();

    // ---------- coupe
    const coupe = new THREE.Group(); coupe.position.set(1.85, -1.75, 0.7); scene.add(coupe);
    const cPts = [[0.001, 0], [0.55, 0], [0.56, 0.035], [0.14, 0.08], [0.06, 0.22], [0.045, 0.95], [0.07, 1.06], [0.18, 1.1], [0.45, 1.16], [0.68, 1.28], [0.8, 1.42], [0.84, 1.52], [0.83, 1.54], [0.79, 1.45], [0.66, 1.32], [0.44, 1.2], [0.2, 1.15], [0.001, 1.14]].map(([x, y]) => V(x, y));
    coupe.add(new THREE.Mesh(new THREE.LatheGeometry(cPts, 64), chrome('#e8fbff', { side: THREE.DoubleSide })));
    const liquid = new THREE.Mesh(new THREE.CircleGeometry(0.72, 48), new THREE.MeshPhysicalMaterial({ color: PAL.b, emissive: PAL.b, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.3, iridescence: 0.6, envMapIntensity: 1 }));
    liquid.rotation.x = -Math.PI / 2; liquid.position.y = 1.38; coupe.add(liquid);
    coupe.rotation.z = -0.08;

    // ---------- baubles
    const capGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.12, 16);
    const loopGeo = new THREE.TorusGeometry(0.06, 0.016, 8, 20);
    const capMat = chrome(PAL.b, { roughness: 0.25, iridescence: 0.3 });
    const baubleDefs = [
      [-2.0, 0.9, 0.4, 0.5, PAL.a], [2.35, 1.3, -0.6, 0.42, PAL.c], [-1.35, -1.25, 1.4, 0.36, PAL.d], [3.0, -0.3, 0.6, 0.32, PAL.b],
      [-3.3, -0.4, -0.9, 0.58, PAL.c], [1.05, 2.45, -1.3, 0.3, PAL.d], [3.7, 2.3, -2.2, 0.48, PAL.a], [-0.6, 2.9, -2.6, 0.4, '#ffffff'],
    ];
    const baubleGeo = new THREE.SphereGeometry(1, 48, 32);
    const baubles = baubleDefs.map(([x, y, z, r, col], i) => {
      const g = new THREE.Group();
      const s = new THREE.Mesh(baubleGeo, chrome(col, { roughness: 0.07, iridescence: 0.45 })); s.scale.setScalar(r); g.add(s);
      const cap = new THREE.Mesh(capGeo, capMat); cap.position.y = r + 0.03; g.add(cap);
      const lp = new THREE.Mesh(loopGeo, capMat); lp.position.y = r + 0.13; g.add(lp);
      g.position.set(x, y, z); g.rotation.set(rnd(-0.4, 0.4), rnd(0, 6), rnd(-0.4, 0.4));
      scene.add(g);
      return { g, r, home: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), spin: new THREE.Vector3(rnd(-0.2, 0.2), rnd(-0.3, 0.3), rnd(-0.2, 0.2)), ph: i * 1.7 };
    });

    // ---------- disco ball
    const disco = new THREE.Mesh(new THREE.SphereGeometry(0.95, 30, 20), chrome('#f2f2ff', { flatShading: true, roughness: 0.14, iridescence: 0.7 }));
    disco.position.set(-2.5, 2.5, -1.8); scene.add(disco);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 6, 4), new THREE.MeshBasicMaterial({ color: '#555' }));
    wire.position.set(-2.5, 6.4, -1.8); scene.add(wire);

    // ---------- laptop (closes itself)
    const laptop = new THREE.Group(); laptop.position.set(-8.4, -1.3, -1.6); laptop.rotation.y = 0.55; scene.add(laptop);
    const alu = chrome('#d9dde6', { roughness: 0.3, iridescence: 0.35, clearcoat: 0.3 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.09, 1.8), alu); laptop.add(base);
    const kb = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.85), new THREE.MeshStandardMaterial({ color: '#16161b', roughness: 0.6 }));
    kb.rotation.x = -Math.PI / 2; kb.position.set(0, 0.047, -0.25); laptop.add(kb);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.45), new THREE.MeshStandardMaterial({ color: '#b9bdc8', roughness: 0.35, metalness: 0.6 }));
    pad.rotation.x = -Math.PI / 2; pad.position.set(0, 0.047, 0.5); laptop.add(pad);
    const hinge = new THREE.Group(); hinge.position.set(0, 0.045, -0.9); laptop.add(hinge);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.8, 0.06), alu); lid.position.set(0, 0.9, -0.03); hinge.add(lid);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.56), new THREE.MeshBasicMaterial({ map: tex(screenCanvas(ctx.t)), toneMapped: false }));
    scr.position.set(0, 0.9, 0.002); hinge.add(scr);
    const LID_OPEN = -0.32, LID_SHUT = Math.PI / 2 - 0.03;
    hinge.rotation.x = LID_OPEN;
    let lidT = -1; // ms since slide-1 enter, -1 idle

    // ---------- the boss's brass bugle + white gloves (hero props, an affectionate in-joke)
    const brass = new THREE.MeshPhysicalMaterial({
      color: '#e9b450', metalness: 1, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.1,
      iridescence: 0.35, iridescenceIOR: 1.5, iridescenceThicknessRange: [200, 520], envMapIntensity: 1.7,
    });
    const bugle = new THREE.Group(); scene.add(bugle);
    const bugleIn = new THREE.Group(); bugleIn.position.set(-0.05, -0.4, 0); bugle.add(bugleIn);
    const bPath = new THREE.CatmullRomCurve3([
      [-1.22, 0, 0], [0.7, 0, 0.02], [1.04, 0.05, 0.05], [1.16, 0.2, 0.06], [1.02, 0.36, 0.05], [0.62, 0.4, 0.04], [-0.8, 0.4, 0.04],
      [-1.13, 0.45, 0.03], [-1.24, 0.6, 0.02], [-1.1, 0.76, 0.01], [-0.76, 0.8, 0], [0.32, 0.8, 0],
    ].map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
    bugleIn.add(new THREE.Mesh(new THREE.TubeGeometry(bPath, 220, 0.046, 16, false), brass));
    const bellPts = []; for (let i = 0; i <= 28; i++) { const y = (i / 28) * 0.9; bellPts.push(V(0.046 + 0.38 * Math.pow(y / 0.9, 3.4), y)); }
    const brass2 = brass.clone(); brass2.side = THREE.DoubleSide;
    const bell = new THREE.Mesh(new THREE.LatheGeometry(bellPts, 56), brass2);
    bell.rotation.z = -Math.PI / 2; bell.position.set(0.3, 0.8, 0); bugleIn.add(bell);
    const bellRim = new THREE.Mesh(new THREE.TorusGeometry(0.426, 0.02, 10, 56), brass); bellRim.rotation.y = Math.PI / 2; bellRim.position.set(1.2, 0.8, 0); bugleIn.add(bellRim);
    const mpPts = [[0.046, 0], [0.05, 0.14], [0.062, 0.2], [0.09, 0.25], [0.095, 0.27], [0.07, 0.275], [0.04, 0.26]].map(([x, y]) => V(x, y));
    const mouth = new THREE.Mesh(new THREE.LatheGeometry(mpPts, 32), brass2);
    mouth.rotation.z = Math.PI / 2; mouth.position.set(-1.22, 0, 0); bugleIn.add(mouth);
    const ferruleGeo = new THREE.TorusGeometry(0.058, 0.016, 8, 24);
    [0.12, 0.42, 0.62, 0.88].forEach((u) => {
      const f = new THREE.Mesh(ferruleGeo, brass); f.position.copy(bPath.getPointAt(u));
      f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), bPath.getTangentAt(u)); bugleIn.add(f);
    });
    const bellMouth = new THREE.Object3D(); bellMouth.position.set(1.25, 0.8, 0); bugleIn.add(bellMouth);
    // cord + tassel in tangerine
    const cordMat = new THREE.MeshStandardMaterial({ color: PAL.d, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.8 });
    const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.7, -0.02, 0.05], [-0.45, -0.32, 0.1], [-0.1, -0.42, 0.12], [0.3, -0.3, 0.1], [0.55, -0.02, 0.05]].map((p) => new THREE.Vector3(...p))), 60, 0.018, 8, false), cordMat);
    bugleIn.add(cord);
    const tassel = new THREE.Group(); tassel.position.set(-0.1, -0.42, 0.12); bugleIn.add(tassel);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), cordMat);
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 18, 1, true), new THREE.MeshStandardMaterial({ color: PAL.d, roughness: 0.8, side: THREE.DoubleSide }));
    skirt.position.y = -0.16; tassel.add(knot, skirt);
    bugle.scale.setScalar(0.8);

    // gloves: palm + two-segment capsule fingers + thumb + flared cuff, three stitched lines on the back
    const cloth = new THREE.MeshPhysicalMaterial({ color: '#f5f2ea', roughness: 0.86, metalness: 0, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.4, envMapIntensity: 1.1, emissive: '#ffffff', emissiveIntensity: 0.1, side: THREE.DoubleSide });
    const stitchMat = new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.9 });
    const gGeo = {
      palm: new THREE.SphereGeometry(1, 28, 18), wrist: new THREE.CylinderGeometry(0.16, 0.19, 0.22, 24),
      cuff: new THREE.CylinderGeometry(0.2, 0.28, 0.34, 28, 1, true), roll: new THREE.TorusGeometry(0.28, 0.028, 10, 32),
      stitch: new THREE.CapsuleGeometry(0.009, 0.2, 3, 6),
    };
    const segGeo = new Map();
    const capsule = (r, l) => { const k = r + ':' + l; if (!segGeo.has(k)) segGeo.set(k, new THREE.CapsuleGeometry(r, l, 6, 12)); return segGeo.get(k); };
    const makeGlove = (side) => {
      const g = new THREE.Group(), hand = new THREE.Group(); g.add(hand);
      const palm = new THREE.Mesh(gGeo.palm, cloth); palm.scale.set(0.26, 0.3, 0.1); hand.add(palm);
      const fingers = [[0.165, 0.2], [0.055, 0.23], [-0.055, 0.21], [-0.16, 0.16]].map(([x, len]) => {
        const p1 = new THREE.Group(); p1.position.set(x * side, 0.25, 0); p1.rotation.z = -x * side * 0.35; hand.add(p1);
        const a = new THREE.Mesh(capsule(0.054, len * 0.5), cloth); a.position.y = len * 0.25 + 0.03; p1.add(a);
        const p2 = new THREE.Group(); p2.position.y = len * 0.5 + 0.06; p1.add(p2);
        const b = new THREE.Mesh(capsule(0.051, len * 0.4), cloth); b.position.y = len * 0.2 + 0.03; p2.add(b);
        return { p1, p2 };
      });
      const t1 = new THREE.Group(); t1.position.set(0.21 * side, -0.06, 0.03); hand.add(t1);
      const ta = new THREE.Mesh(capsule(0.06, 0.1), cloth); ta.position.y = 0.08; t1.add(ta);
      const t2 = new THREE.Group(); t2.position.y = 0.17; t1.add(t2);
      const tb = new THREE.Mesh(capsule(0.056, 0.08), cloth); tb.position.y = 0.06; t2.add(tb);
      const wrist = new THREE.Mesh(gGeo.wrist, cloth); wrist.position.y = -0.3; wrist.scale.z = 0.55; hand.add(wrist);
      const cuff = new THREE.Mesh(gGeo.cuff, cloth); cuff.position.y = -0.55; cuff.scale.z = 0.62; g.add(cuff);
      const roll = new THREE.Mesh(gGeo.roll, cloth); roll.rotation.x = Math.PI / 2; roll.scale.y = 0.62; roll.position.y = -0.72; g.add(roll);
      [-0.08, 0, 0.08].forEach((x) => { const st = new THREE.Mesh(gGeo.stitch, stitchMat); st.position.set(x, 0.03, -0.097); st.rotation.z = x * 1.2; hand.add(st); });
      g.scale.setScalar(0.85);
      scene.add(g);
      return { g, side, fingers, t1, t2, curl: [0, 0, 0, 0], tuck: 0, pos: new THREE.Vector3(), q: new THREE.Quaternion(), init: false };
    };
    const POSES = {
      open: [[0.08, 0.04, 0.08, 0.14], 0.1], point: [[0, 1, 1, 1], 0.9], grip: [[0.9, 0.95, 0.95, 0.9], 0.65],
      thumbs: [[1.05, 1.05, 1.05, 1.05], -0.15], present: [[0.04, 0.06, 0.1, 0.16], 0.35],
    };
    const gloveL = makeGlove(-1), gloveR = makeGlove(1);
    const applyPose = (gl, name, k) => {
      const [c, tk] = POSES[name];
      gl.fingers.forEach((f, i) => { gl.curl[i] = lerp(gl.curl[i], c[i], k); f.p1.rotation.x = gl.curl[i] * 1.35; f.p2.rotation.x = gl.curl[i] * 1.55; });
      gl.tuck = lerp(gl.tuck, tk, k);
      gl.t1.rotation.set(gl.tuck * 0.7, 0, -gl.side * (0.95 - gl.tuck * 0.9)); gl.t2.rotation.x = Math.max(0, gl.tuck) * 0.9;
    };

    // sound-wave rings out of the bell
    const ringGeo = new THREE.TorusGeometry(0.42, 0.012, 6, 48);
    const rings = Array.from({ length: 6 }, () => {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: PAL.b, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      m.visible = false; scene.add(m); return { m, life: 0, dir: new THREE.Vector3() };
    });
    let bugleKick = 0;
    const emitRing = () => {
      bugleKick = 1;
      if (ctx.reduced) return;
      const r = rings.find((x) => x.life <= 0) || rings[0];
      bellMouth.getWorldPosition(r.m.position);
      r.dir.set(1, 0, 0).applyQuaternion(bugle.quaternion);
      r.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), r.dir);
      r.life = 1; r.m.visible = true;
    };
    const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const brassNote = (ac, t, f, dur, g = 0.12) => {
      const o1 = ac.createOscillator(), o2 = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain();
      o1.type = o2.type = 'sawtooth'; o1.frequency.value = f; o2.frequency.value = f * 1.004;
      lfo.frequency.value = 5.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.007, t + Math.max(0.05, dur * 0.7));
      lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2.5;
      lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(f * 6, t + 0.04); lp.frequency.setTargetAtTime(f * 3.2, t + 0.06, 0.12);
      const e = ac.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + 0.025);
      e.gain.setValueAtTime(g * 0.85, t + dur * 0.75); e.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.09);
      o1.connect(lp); o2.connect(lp); lp.connect(e).connect(S.out);
      [o1, o2, lfo].forEach((o) => { o.start(t); o.stop(t + dur + 0.15); });
    };
    const propTimers = new Set();
    const later = (fn, ms) => { const id = setTimeout(() => { propTimers.delete(id); fn(); }, ms); propTimers.add(id); return id; };
    // natural-harmonic bugle call (G4 C5 E5 G5): a little "first call" for pre-drinks
    const CALL = [[67, 0.13], [72, 0.13], [76, 0.13], [79, 0.42], [76, 0.15], [79, 0.62]];
    const TOOT = [[72, 0.12], [79, 0.5]];
    const sound = (notes) => {
      let t = 0;
      const ac = S.on ? S.ctx() : null, t0 = ac ? ac.currentTime + 0.03 : 0;
      if (ac) duckBed(ac, 0.35);
      notes.forEach(([m, d]) => { if (ac) brassNote(ac, t0 + t, mf(m), d); later(emitRing, t * 1000); t += d + 0.05; });
      later(() => duckBed(S.ac, 1), t * 1000 + 250);
    };
    let bugleOn = false;

    // ---------- sticky notes
    const noteGeo = new THREE.PlaneGeometry(0.8, 0.8, 8, 8);
    { const p = noteGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i); p.setZ(i, 0.12 * Math.pow(Math.max(0, -y + 0.1), 2) + 0.03 * x * x); } noteGeo.computeVertexNormals(); }
    const notes = [
      [1, PAL.b, [-6.6, 0.9, -0.2]], [2, PAL.a, [-9.6, 0.3, 0.3]], [3, PAL.c, [-7.2, -2.2, 1.1]],
      [4, PAL.d, [-10.2, -1.9, -0.8]], [5, PAL.a, [-5.5, -1.0, 1.6]], [6, PAL.b, [4.4, 0.6, -1.4]],
      [7, PAL.c, [-4.4, 1.6, 0.5]], [8, PAL.d, [4.8, -1.6, 0.2]], [9, '#f6f1ea', [-8.4, 2.0, -2.2]],
    ].map(([t, col, p], i) => {
      const m = new THREE.Mesh(noteGeo, new THREE.MeshStandardMaterial({ map: tex(noteCanvas(ctx.t('office.note.' + t), ctx.t('office.note.stamp'), col)), roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.7 }));
      m.position.set(...p); m.rotation.set(rnd(-0.5, 0.5), rnd(-0.6, 0.6), rnd(-0.6, 0.6));
      scene.add(m);
      return { m, home: new THREE.Vector3(...p), rot: m.rotation.clone(), ph: i * 1.3 };
    });

    // ---------- dive bubble (soap film)
    const DIVE = new THREE.Vector3(1.4, 4.4, -2.4);
    const bubbleMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uT: { value: 0 }, uA: { value: 0 } },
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
    const bigBubble = new THREE.Mesh(new THREE.SphereGeometry(1.2, 64, 48), bubbleMat);
    bigBubble.position.copy(DIVE); scene.add(bigBubble);

    // ---------- rising bubbles (instanced)
    const NB = ctx.isMobile ? 110 : 170;
    const bubMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), chrome('#fff3cf', { roughness: 0.04 }), NB);
    scene.add(bubMesh);
    const dummy = new THREE.Object3D();
    const bubs = Array.from({ length: NB }, (_, i) => {
      const inGlass = i < NB * 0.25;
      return { inGlass, x: 0, y: 0, z: 0, s: 0, v: 0, ph: rnd(0, 6) };
    });
    const resetBub = (b, anywhere) => {
      if (b.inGlass) {
        const a = rnd(0, 6.28), r = rnd(0, 0.5);
        b.x = coupe.position.x + Math.cos(a) * r; b.z = coupe.position.z + Math.sin(a) * r; b.y = coupe.position.y + 1.38 + (anywhere ? rnd(0, 2.5) : 0);
        b.s = rnd(0.015, 0.045); b.v = rnd(0.35, 0.8);
      } else {
        b.x = rnd(-11, 6.5); b.z = rnd(-5, 3); b.y = anywhere ? rnd(-5, 9) : rnd(-6, -5);
        b.s = rnd(0.03, 0.13); b.v = rnd(0.25, 0.7);
      }
    };
    bubs.forEach((b) => resetBub(b, true));

    // ---------- confetti + champagne spray (instanced pools)
    const NC = ctx.isMobile ? 180 : 280, ND = ctx.isMobile ? 120 : 180;
    const confMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.08, 0.15), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, metalness: 0.7, roughness: 0.3, envMapIntensity: 1.3 }), NC);
    const dropMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), chrome(PAL.b, { roughness: 0.05, iridescence: 0.6 }), ND);
    const confCols = [PAL.a, PAL.b, PAL.c, PAL.d, '#ffffff'].map((c) => new THREE.Color(c));
    const conf = Array.from({ length: NC }, (_, i) => { confMesh.setColorAt(i, confCols[i % 5]); return { p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), rv: new THREE.Vector3(), life: 0, ph: rnd(0, 6) }; });
    const drops = Array.from({ length: ND }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 0 }));
    const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < NC; i++) confMesh.setMatrixAt(i, zeroM);
    for (let i = 0; i < ND; i++) dropMesh.setMatrixAt(i, zeroM);
    scene.add(confMesh, dropMesh);
    let particlesAlive = false;

    // ---------- camera shots
    // each shot: desktop + portrait variants. look = point at screen centre.
    const shots = (i, portrait) => {
      const S = [
        portrait ? { p: [0.4, 1.2, 15.5], l: [0.3, 2.0, 0], f: 38 } : { p: [0.6, 0.5, 10.5], l: [-1.3, 0.3, 0], f: 36 },
        portrait ? { p: [-6.6, 2.0, 7.8], l: [-8.9, 2.5, -1.6], f: 40 } : { p: [-6.6, 0.9, 3.3], l: [-9.7, -0.7, -1.6], f: 38 },
        portrait ? { p: [0.3, 0.6, 13.2], l: [0.5, 0.9, 0], f: 38 } : { p: [0.3, 0.4, 8.6], l: [0.1, 0.75, 0], f: 36 },
        portrait ? { p: [2.6, 1.0, 11.5], l: [1.4, 3.4, 0.3], f: 38 } : { p: [3.8, 0.4, 6.8], l: [-1.4, -0.3, 0.3], f: 38 },
        portrait ? { p: [0.8, 2.0, 13.5], l: [DIVE.x, DIVE.y, DIVE.z], f: 40 } : { p: [0.4, 1.2, 10.5], l: [DIVE.x, DIVE.y - 0.4, DIVE.z], f: 36 },
      ];
      return S[i];
    };
    const cam = { p: new THREE.Vector3(0.6, 0.5, 14), l: new THREE.Vector3(-1.3, 0.3, 0), f: 36 };
    const goal = { p: new THREE.Vector3(), l: new THREE.Vector3(), f: 36 };
    let cur = 0, tIn = 0, snap = true, shake = 0;
    const setGoal = (i) => {
      const s = shots(i, ctx.width / ctx.height < 0.85);
      goal.p.set(...s.p); goal.l.set(...s.l); goal.f = s.f;
    };

    const resize = (w, h) => { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); setGoal(cur); };
    const unResize = ctx.onResize(resize);

    // ---------- moods
    const moods = [
      { palette: [PAL.a, PAL.b, PAL.c, PAL.d], intensity: 1.0, speed: 1, scale: 1, spread: 0.25, focus: [0, 0], mode: 0 },
      { palette: [PAL.c, PAL.a, '#7b5cff', PAL.c], intensity: 0.85, speed: 0.7, scale: 1.15, spread: 0.2, focus: [0.25, 0.05], mode: 0 },
      { palette: [PAL.b, PAL.d, PAL.a, PAL.b], intensity: 0.9, speed: 1.2, scale: 0.9, spread: 0.2, focus: [0, 0], mode: 0 },
      { palette: ['#7b5cff', PAL.c, PAL.d, '#7b5cff'], intensity: 0.95, speed: 0.9, scale: 1.1, spread: 0.3, focus: [-0.2, 0], mode: 0 },
      { palette: [PAL.c, '#7b5cff', PAL.d, PAL.c], intensity: 1.2, speed: 1.6, scale: 1.4, spread: 0.35, focus: [0, 0], mode: 1 },
    ];

    // ---------- sound fx
    const S = ctx.sound;
    const popSound = () => {
      if (!S.on) return;
      const ac = S.ctx(), out = S.out, t = ac.currentTime;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(620, t); o.frequency.exponentialRampToValueAtTime(65, t + 0.11);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.8, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o.connect(g).connect(out); o.start(t); o.stop(t + 0.25);
      const n = S.noise(0.1), bp = ac.createBiquadFilter(), ng = ac.createGain();
      bp.type = 'bandpass'; bp.frequency.value = 1600; bp.Q.value = 0.9;
      ng.gain.setValueAtTime(0.7, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
      n.connect(bp).connect(ng).connect(out); n.start(t);
      const z = S.noise(3.2), hp = ac.createBiquadFilter(), zg = ac.createGain(), trem = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
      hp.type = 'highpass'; hp.frequency.value = 4800;
      zg.gain.setValueAtTime(0.0001, t + 0.04); zg.gain.exponentialRampToValueAtTime(0.28, t + 0.3); zg.gain.exponentialRampToValueAtTime(0.0001, t + 3);
      lfo.type = 'square'; lfo.frequency.value = 23; lg.gain.value = 0.4; trem.gain.value = 0.6;
      lfo.connect(lg).connect(trem.gain);
      z.connect(hp).connect(trem).connect(zg).connect(out); z.start(t); lfo.start(t); lfo.stop(t + 3.1);
      for (let i = 0; i < 18; i++) S.blip(rnd(1400, 4200), { dur: 0.045, gain: 0.035, when: rnd(0.15, 2.2) });
      [72, 76, 79, 84].forEach((m, i) => S.blip(440 * Math.pow(2, (m - 69) / 12), { dur: 0.5, gain: 0.07, type: 'triangle', when: 0.12 + i * 0.07 }));
    };
    const tick = (f, when = 0) => S.on && S.blip(f, { dur: 0.04, gain: 0.05, type: 'square', when });

    // ---------- pop interaction
    const popSlide = slides[2];
    const hit = popSlide.querySelector('.oc-hit');
    const cue = popSlide.querySelector('.oc-cue');
    const pop = { done: false, drag: null, tilt: 0, tiltGoal: 0, wiggle: 0, recoil: 0, timer: 0, corkV: new THREE.Vector3(), corkSpin: new THREE.Vector3(), corkFree: false };
    const neckWorld = new THREE.Vector3();
    const doPop = (power = 0.5) => {
      if (pop.done) return;
      pop.done = true; popSlide.classList.add('is-popped');
      cork.getWorldPosition(neckWorld);
      scene.attach(cork); pop.corkFree = true;
      const lean = bottleInner.rotation.z;
      pop.corkV.set(-Math.sin(lean) * 6 + rnd(-1, 1), 8 + power * 6, 4 + power * 3);
      pop.corkSpin.set(rnd(8, 16), rnd(-6, 6), rnd(-10, 10));
      const up = new THREE.Vector3(-Math.sin(lean), Math.cos(lean), 0);
      conf.forEach((c) => {
        c.p.copy(neckWorld).add(new THREE.Vector3(rnd(-0.1, 0.1), rnd(0, 0.2), rnd(-0.1, 0.1)));
        const d = new THREE.Vector3(rnd(-1, 1), rnd(-0.2, 1), rnd(-0.5, 1)).normalize().multiplyScalar(rnd(3, 9 + power * 5));
        c.v.copy(d).addScaledVector(up, rnd(2, 6)); c.rv.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14)); c.life = rnd(2.2, 4);
      });
      drops.forEach((d) => {
        d.p.copy(neckWorld);
        const spread = 0.45;
        d.v.copy(up).multiplyScalar(rnd(5, 12 + power * 4)).add(new THREE.Vector3(rnd(-spread, spread) * 6, 0, rnd(-0.2, 1) * 4));
        d.life = rnd(1.0, 2.2); d.s = rnd(0.03, 0.09);
      });
      particlesAlive = true;
      baubles.forEach((b) => {
        const dir = b.g.position.clone().sub(neckWorld); const dist = Math.max(0.8, dir.length());
        b.vel.addScaledVector(dir.normalize(), (9 + power * 6) / dist); b.spin.multiplyScalar(8);
      });
      pop.recoil = 1;
      if (!ctx.reduced) shake = 1;
      ctx.aurora.set({ intensity: 2, scale: 1.5, mode: 1, speed: 2.4, palette: [PAL.b, PAL.a, PAL.d, PAL.c] });
      setTimeout(() => { if (cur === 2) ctx.aurora.set({ ...moods[2], intensity: 1.2 }); }, 700);
      popSound(); S.whoosh?.();
      later(() => { if (cur === 2) sound(TOOT); }, 350);
      clearTimeout(pop.timer);
      pop.timer = setTimeout(() => { if (cur === 2 && !ctx.editing) ctx.next(); }, 2700);
    };
    const resetPop = () => {
      clearTimeout(pop.timer);
      pop.done = false; pop.corkFree = false; pop.wiggle = 0; pop.tiltGoal = 0;
      popSlide.classList.remove('is-popped');
      corkHome();
    };
    hit.addEventListener('pointerdown', (e) => {
      if (pop.done) return;
      pop.drag = { x: e.clientX, y: e.clientY, t: performance.now(), lx: e.clientX, ly: e.clientY };
      try { hit.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      S.on && S.blip(220, { dur: 0.06, gain: 0.05, type: 'triangle' });
    });
    hit.addEventListener('pointermove', (e) => {
      const d = pop.drag; if (!d) return;
      pop.tiltGoal = clamp(-(e.clientX - d.x) / 260, -0.55, 0.55);
      pop.wiggle = Math.min(1, pop.wiggle + Math.hypot(e.clientX - d.lx, e.clientY - d.ly) / 500);
      d.lx = e.clientX; d.ly = e.clientY;
      if (d.y - e.clientY > 110) { pop.drag = null; doPop(1); }
    });
    const release = (e) => {
      const d = pop.drag; if (!d) return; pop.drag = null;
      const dy = d.y - e.clientY, dt = Math.max(16, performance.now() - d.t);
      doPop(clamp(0.4 + dy / dt * 0.4 + pop.wiggle * 0.5, 0, 1));
    };
    hit.addEventListener('pointerup', release);
    hit.addEventListener('pointercancel', () => { pop.drag = null; pop.tiltGoal = 0; });
    hit.addEventListener('keydown', (e) => { if (e.key === 'Enter') doPop(0.7); });

    // ---------- slide-specific DOM bits
    const track = slides[0].querySelector('.oc-track');
    const heroWord = track.querySelector('.hero');
    let bandAnim = null;
    const runBand = () => {
      bandAnim?.cancel();
      const x0 = -(heroWord.offsetLeft + heroWord.offsetWidth / 2) + ctx.width / 2;
      if (ctx.reduced) { track.style.transform = `translateX(${x0}px)`; return; }
      track.style.transform = '';
      bandAnim = track.animate([
        { transform: `translateX(${x0 + ctx.width * 1.1}px) skewX(-28deg)`, filter: 'blur(6px)', offset: 0 },
        { transform: `translateX(${x0 + ctx.width * 0.02}px) skewX(4deg)`, filter: 'blur(0px)', offset: 0.28 },
        { transform: `translateX(${x0}px) skewX(0deg)`, filter: 'blur(0px)', offset: 0.36 },
        { transform: `translateX(${x0 - ctx.width * 0.06}px) skewX(-2deg)`, filter: 'blur(0px)', offset: 0.92 },
        { transform: `translateX(${x0 - ctx.width * 0.9}px) skewX(-24deg)`, filter: 'blur(5px)', offset: 1 },
      ], { duration: 4900, delay: 1500, easing: 'cubic-bezier(.3,.6,.3,1)', fill: 'both' });
    };
    const zeroEl = slides[1].querySelector('.oc-zero');
    const cToStr = ctx.t('office.meetings.value'), cTo = parseInt(cToStr, 10) || 0;
    const cFrom = Number.isFinite(parseInt(ctx.t('office.meetings.countFrom'), 10)) ? parseInt(ctx.t('office.meetings.countFrom'), 10) : cTo;
    let lastCount = NaN;

    // ---------- props choreography (bugle + gloves), mostly in camera space so they frame on any aspect
    const pV = new THREE.Vector3(), pV2 = new THREE.Vector3(), pQ = new THREE.Quaternion(), pQ2 = new THREE.Quaternion(), pE = new THREE.Euler();
    const camPt = (fx, fy, d, out) => {
      const hh = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * d, hw = hh * camera.aspect;
      return out.set(fx * hw, fy * hh, -d).applyMatrix4(camera.matrixWorld);
    };
    const camQ = (x, y, z, out) => out.copy(camera.quaternion).multiply(pQ2.setFromEuler(pE.set(x, y, z)));
    const bug = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), init: false };
    const HOLD = new THREE.Vector3(-0.35, -0.9, 0.2);
    const PI = Math.PI;
    const follow = (gl, target, tq, k, dt) => {
      if (!gl.init || ctx.reduced) { gl.pos.copy(target); gl.q.copy(tq); gl.init = true; }
      const a = 1 - Math.exp(-dt * k);
      gl.pos.lerp(target, a); gl.q.slerp(tq, a);
      gl.g.position.copy(gl.pos); gl.g.quaternion.copy(gl.q);
    };
    const updateProps = (dt, tSlide) => {
      const P = ctx.width / ctx.height < 0.85;
      const wob = ctx.reduced ? 0 : 1;
      // bugle
      bugleOn = (cur === 0 && (tSlide > 900 || ctx.reduced)) || cur === 2;
      if (cur === 0 && bugleOn) { camPt(...(P ? [0.3, 0.08, 10] : [0.58, 0.42, 6.6]), pV); camQ(0.25, PI + 0.5, -0.18 + Math.sin(time * 1.1) * 0.05 * wob, pQ); }
      else if (cur === 2) { camPt(...(P ? [0.42, -0.42, 10] : [-0.6, -0.12, 7]), pV); if (P) camQ(0.2, PI + 0.5, -0.15 + Math.sin(time * 1.1) * 0.05 * wob, pQ); else camQ(0.25, -0.45, 0.22 + Math.sin(time * 1.1) * 0.05 * wob, pQ); }
      else { camPt(1.6, 1.5, 8, pV); camQ(0, 0, 1, pQ); }
      pV.y += Math.sin(time * 1.4) * 0.06 * wob;
      if (!bug.init || ctx.reduced) { bug.pos.copy(pV); bug.q.copy(pQ); bug.init = true; }
      pV2.copy(pV).sub(bug.pos); bug.vel.addScaledVector(pV2, dt * 38); bug.vel.multiplyScalar(Math.exp(-dt * 6.5));
      bug.pos.addScaledVector(bug.vel, dt); bug.q.slerp(pQ, 1 - Math.exp(-dt * 5));
      bugle.position.copy(bug.pos); bugle.quaternion.copy(bug.q);
      bugleKick = Math.max(0, bugleKick - dt * 5);
      bugle.rotateZ(bugleKick * 0.08 * wob); bell.scale.set(1 + bugleKick * 0.06, 1, 1 + bugleKick * 0.06);
      tassel.rotation.z = Math.sin(time * 2.3) * 0.25 * wob - bug.vel.x * 0.05; tassel.rotation.x = Math.cos(time * 1.9) * 0.15 * wob;
      bugle.updateMatrixWorld();
      // left glove: holds the bugle, or presents the list
      if (cur === 0 || cur === 2) {
        pV.copy(HOLD); bugle.localToWorld(pV); pQ.copy(bugle.quaternion).multiply(pQ2.setFromEuler(pE.set(-0.25, PI, 0)));
        follow(gloveL, pV, pQ, 16, dt); applyPose(gloveL, 'grip', 1 - Math.exp(-dt * 8));
      } else if (cur === 3) {
        camPt(...(P ? [-0.42, -0.8, 8] : [-0.06, -0.6, 6]), pV); pV.y += Math.sin(time * 1.3) * 0.04 * wob;
        camQ(-1.1, 0, 0.35, pQ); follow(gloveL, pV, pQ, 3.5, dt); applyPose(gloveL, 'present', 1 - Math.exp(-dt * 5));
      } else { camPt(-1.6, -1.5, 8, pV); camQ(0, 0, -1, pQ); follow(gloveL, pV, pQ, 2.5, dt); applyPose(gloveL, 'open', 1 - Math.exp(-dt * 5)); }
      // right glove: closes the laptop, points at the cork (thumbs-up after), presents, waves goodbye
      let pose = 'open', k = 3.5;
      if (cur === 1) {
        hinge.updateMatrixWorld(); pV.set(0.55, 1.5, -0.32); hinge.localToWorld(pV);
        hinge.getWorldQuaternion(pQ).multiply(pQ2.setFromEuler(pE.set(0, 0, PI))); k = lidT > 2400 ? 14 : 3;
      } else if (cur === 2) {
        pV.set(bottle.position.x + 0.95, bottle.position.y + (pop.done ? 3.0 : 3.5), 0.3);
        pQ.setFromEuler(pE.set(0, -0.35, PI / 2 + (pop.done ? 0 : Math.sin(time * 5) * 0.06 * wob)));
        pose = pop.done ? 'thumbs' : 'point';
      } else if (cur === 3) {
        camPt(...(P ? [0.42, -0.8, 8] : [0.14, -0.6, 6]), pV); pV.y += Math.sin(time * 1.3 + 1) * 0.04 * wob;
        camQ(-1.1, 0, -0.35, pQ); pose = 'present';
      } else if (cur === 4) {
        camPt(...(P ? [0.5, -0.62, 9] : [0.7, -0.5, 7]), pV);
        camQ(0, 0, -0.15 + Math.sin(time * 6) * 0.35 * wob, pQ);
      } else { camPt(1.6, -1.5, 8, pV); camQ(0, 0, 1, pQ); }
      if (cur !== 1) { pV.x += ctx.pointer.sx * 0.12 * wob; pV.y += ctx.pointer.sy * 0.08 * wob; }
      follow(gloveR, pV, pQ, k, dt); applyPose(gloveR, pose, 1 - Math.exp(-dt * 7));
      // sound-wave rings
      rings.forEach((r) => {
        if (r.life <= 0) return;
        r.life -= dt * 1.2;
        r.m.position.addScaledVector(r.dir, dt * 2.2);
        r.m.scale.setScalar(bugle.scale.x * (1 + (1 - r.life) * 2.6));
        r.m.material.opacity = Math.max(0, r.life) * 0.85; r.m.visible = r.life > 0;
      });
    };

    // ---------- top-5 accordion (Wrapped "top genres" behaviour) + track previews
    const topSlide = slides[3], list = topSlide.querySelector('.oc-list'), rows = [...list.querySelectorAll('li')], nextBtn = topSlide.querySelector('.oc-next');
    let openRow = 0, touched = false, cycleAt = 0, preview = null;
    const setOpen = (i) => { openRow = i; rows.forEach((r, k) => { r.classList.toggle('open', k === i); r.setAttribute('aria-expanded', k === i); }); };
    const stopPreview = (fade = 0.25) => {
      if (!preview) return;
      const { g, ac, timer } = preview; preview = null; clearTimeout(timer);
      g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, fade / 3);
      setTimeout(() => { try { g.disconnect(); } catch (e) { /* noop */ } }, fade * 1000 + 500);
      duckBed(ac, 1);
    };
    const playPreview = (i) => {
      stopPreview();
      if (!S.on) return;
      const ac = S.ctx(), t0 = ac.currentTime + 0.03, LEN = 3.2;
      const g = ac.createGain(), lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 3200; g.connect(lp).connect(S.out);
      g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(1, t0 + 0.2);
      g.gain.setValueAtTime(1, t0 + LEN - 0.6); g.gain.linearRampToValueAtTime(0, t0 + LEN);
      const nb = S.noise(0.3).buffer;
      PREVIEWS[i % PREVIEWS.length]().forEach((ev) => {
        if (ev[0] > LEN - 0.2) return;
        const t = t0 + ev[0], e = ac.createGain();
        e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(ev[4], t + 0.006); e.gain.exponentialRampToValueAtTime(0.0001, t + ev[2]);
        if (ev[1] === 'bell' || ev[1] === 'fizz') {
          const src = ac.createBufferSource(), f = ac.createBiquadFilter(); src.buffer = nb;
          f.type = ev[1] === 'bell' ? 'bandpass' : 'highpass'; f.frequency.value = ev[3]; f.Q.value = 3;
          src.connect(f).connect(e).connect(g); src.start(t); src.stop(t + ev[2] + 0.05);
        } else {
          const o = ac.createOscillator(); o.type = ev[3]; o.frequency.value = mf(ev[1]);
          o.connect(e).connect(g); o.start(t); o.stop(t + ev[2] + 0.05);
        }
      });
      duckBed(ac, 0.2);
      const me = { g, ac, timer: 0 };
      me.timer = setTimeout(() => { if (preview === me) { preview = null; duckBed(ac, 1); setTimeout(() => { try { g.disconnect(); } catch (e) { /* noop */ } }, 300); } }, LEN * 1000 + 100);
      preview = me;
    };
    const choose = (i) => {
      if (!touched) { touched = true; list.classList.add('touched'); topSlide.classList.add('touched'); ctx.setDuration(null); }
      setOpen(i); playPreview(i);
    };
    rows.forEach((r, i) => {
      r.addEventListener('click', (e) => { if (ctx.editing || e.target.closest('[contenteditable]')) return; choose(i); });
      r.addEventListener('keydown', (e) => {
        if (ctx.editing || e.target.closest('[contenteditable]')) return;
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); choose(i); }
      });
    });
    nextBtn.addEventListener('click', (e) => { if (ctx.editing || e.target.closest('[contenteditable]')) return; stopPreview(); ctx.next(); });
    const resetTop = () => { touched = false; list.classList.remove('touched'); topSlide.classList.remove('touched'); setOpen(0); cycleAt = performance.now() + 2400; };

    const reveal = (el) => { el.classList.remove('is-in'); void el.offsetWidth; el.classList.add('is-in'); };

    // ---------- loop
    const tmpV = new THREE.Vector3();
    let time = 0;
    const frame = (now, dtMs, si) => {
      const dt = Math.min(0.05, dtMs / 1000); time += dt;
      const tSlide = now - tIn;
      const px = ctx.pointer.sx, py = ctx.pointer.sy;

      // slide-1 countdown + lid
      if (cur === 1) {
        const n = ctx.reduced ? cTo : (cFrom > cTo ? Math.max(cTo, cFrom - Math.floor((tSlide - 350) / 115)) : Math.min(cTo, cFrom + Math.floor((tSlide - 350) / 115)));
        if (n !== lastCount) { lastCount = n; zeroEl.textContent = n === cTo ? cToStr : n; tick(300 + Math.abs(n) % 12 * 60); if (n === cTo) { zeroEl.classList.remove('land'); void zeroEl.offsetWidth; zeroEl.classList.add('land'); } }
      }
      if (lidT >= 0) {
        lidT += dtMs;
        const k = ctx.reduced ? 1 : easeIO((lidT - 2700) / 900);
        hinge.rotation.x = lerp(LID_OPEN, LID_SHUT, k);
        if (k >= 1 && lidT < 3700 + dtMs && lidT >= 3600) S.on && S.blip(90, { dur: 0.12, gain: 0.25, type: 'sine' });
      }

      // camera
      if (cur === 4 && !ctx.reduced) {
        const k = easeIO((tSlide - 700) / 3800);
        const s = shots(4, ctx.width / ctx.height < 0.85);
        goal.p.set(...s.p).lerp(tmpV.copy(DIVE).add(new THREE.Vector3(0, 0, 1.75)), k);
        goal.l.set(DIVE.x, DIVE.y - 0.4 * (1 - k), DIVE.z);
        goal.f = lerp(s.f, 70, k * k);
      }
      const ck = snap || ctx.reduced ? 1 : 1 - Math.exp(-dt * (cur === 4 ? 6 : 2.2));
      snap = false;
      cam.p.lerp(goal.p, ck); cam.l.lerp(goal.l, ck); cam.f = lerp(cam.f, goal.f, ck);
      const par = ctx.reduced ? 0 : 0.5;
      camera.position.set(cam.p.x + px * par, cam.p.y + py * par * 0.6, cam.p.z);
      if (shake > 0) {
        camera.position.x += Math.sin(time * 73) * shake * 0.12; camera.position.y += Math.cos(time * 61) * shake * 0.1;
        shake = Math.max(0, shake - dt * 1.8);
      }
      if (!ctx.reduced) { camera.position.x += Math.sin(time * 0.7) * 0.05; camera.position.y += Math.sin(time * 0.9) * 0.04; }
      camera.lookAt(cam.l);
      if (Math.abs(camera.fov - cam.f) > 0.01) { camera.fov = cam.f; camera.updateProjectionMatrix(); }
      camera.updateMatrixWorld();

      // bottle: idle sway + drag tilt + recoil
      pop.tilt = lerp(pop.tilt, pop.drag ? pop.tiltGoal : 0, 1 - Math.exp(-dt * 8));
      pop.recoil = Math.max(0, pop.recoil - dt * 1.6);
      bottle.rotation.y = time * 0.35;
      bottleInner.rotation.z = pop.tilt + Math.sin(time * 0.8) * 0.04 - Math.sin(pop.recoil * 12) * pop.recoil * 0.25;
      bottle.position.y = -1.75 + Math.sin(time * 1.1) * 0.06 - pop.recoil * 0.2;
      if (!pop.corkFree) {
        const w = pop.drag ? 0.04 + pop.wiggle * 0.08 : 0;
        cork.position.set(Math.sin(time * 40) * w * 0.3, CORK_HOME.y + Math.abs(Math.sin(time * 31)) * w, 0);
        cork.rotation.z = Math.sin(time * 37) * w * 2;
      } else {
        pop.corkV.y -= 9.8 * dt;
        cork.position.addScaledVector(pop.corkV, dt);
        cork.rotation.x += pop.corkSpin.x * dt; cork.rotation.y += pop.corkSpin.y * dt; cork.rotation.z += pop.corkSpin.z * dt;
      }
      coupe.rotation.y = -time * 0.25;

      // baubles: spring home + float
      baubles.forEach((b) => {
        tmpV.copy(b.home); tmpV.y += Math.sin(time * 0.9 + b.ph) * 0.18 + (cur === 3 && b.home.x < 1.2 ? 7 : 0); tmpV.x += Math.cos(time * 0.6 + b.ph) * 0.08;
        tmpV.sub(b.g.position);
        b.vel.addScaledVector(tmpV, dt * 6); b.vel.multiplyScalar(Math.exp(-dt * 1.6));
        b.g.position.addScaledVector(b.vel, dt);
        b.spin.multiplyScalar(Math.exp(-dt * 0.6)); b.spin.clampLength(0.15, 30);
        b.g.rotation.x += b.spin.x * dt; b.g.rotation.y += (b.spin.y + 0.2) * dt; b.g.rotation.z += b.spin.z * dt;
      });
      disco.rotation.y = time * 0.5;
      laptop.position.y = lerp(laptop.position.y, cur === 3 ? -9 : -1.3, 1 - Math.exp(-dt * 1.8));
      disco.position.y = lerp(disco.position.y, cur >= 3 ? 9 : 2.5, 1 - Math.exp(-dt * 1.5)); wire.position.y = disco.position.y + 3.9;

      notes.forEach((n, i) => {
        n.lift = lerp(n.lift || 0, cur === 3 && n.home.x < 1.2 ? 9 : 0, 1 - Math.exp(-dt * 1.5));
        n.m.position.y = n.home.y + n.lift + Math.sin(time * 0.7 + n.ph) * 0.2;
        n.m.rotation.x = n.rot.x + Math.sin(time * 0.5 + n.ph) * 0.25;
        n.m.rotation.z = n.rot.z + Math.cos(time * 0.4 + n.ph) * 0.2;
      });
      bubbleMat.uniforms.uA.value = lerp(bubbleMat.uniforms.uA.value, cur === 4 ? 1 : 0, 1 - Math.exp(-dt * 3)); bubbleMat.uniforms.uT.value = time; bigBubble.visible = bubbleMat.uniforms.uA.value > 0.01;
      bigBubble.scale.set(1 + Math.sin(time * 2.1) * 0.03, 1 + Math.cos(time * 1.7) * 0.03, 1);

      // rising bubbles
      for (let i = 0; i < NB; i++) {
        const b = bubs[i];
        b.y += b.v * dt * (cur === 4 ? 2.2 : 1);
        const top = b.inGlass ? coupe.position.y + 4 : 9;
        if (b.y > top) resetBub(b, false);
        const sc = b.inGlass ? b.s * clamp((top - b.y) * 1.5, 0, 1) : b.s;
        dummy.position.set(b.x + Math.sin(time * 2 + b.ph) * 0.05, b.y, b.z + Math.cos(time * 1.7 + b.ph) * 0.05);
        dummy.scale.setScalar(sc); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        bubMesh.setMatrixAt(i, dummy.matrix);
      }
      bubMesh.instanceMatrix.needsUpdate = true;

      // confetti + spray
      if (particlesAlive) {
        let alive = 0;
        for (let i = 0; i < NC; i++) {
          const c = conf[i];
          if (c.life <= 0) { confMesh.setMatrixAt(i, zeroM); continue; }
          alive++; c.life -= dt;
          c.v.y -= 5.5 * dt; c.v.multiplyScalar(Math.exp(-dt * 1.4));
          c.v.x += Math.sin(time * 6 + c.ph) * dt * 2;
          c.p.addScaledVector(c.v, dt);
          c.r.x += c.rv.x * dt; c.r.y += c.rv.y * dt; c.r.z += c.rv.z * dt;
          dummy.position.copy(c.p); dummy.rotation.copy(c.r); dummy.scale.setScalar(clamp(c.life * 2, 0, 1)); dummy.updateMatrix();
          confMesh.setMatrixAt(i, dummy.matrix);
        }
        for (let i = 0; i < ND; i++) {
          const d = drops[i];
          if (d.life <= 0) { dropMesh.setMatrixAt(i, zeroM); continue; }
          alive++; d.life -= dt;
          d.v.y -= 9.8 * dt; d.p.addScaledVector(d.v, dt);
          dummy.position.copy(d.p); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(d.s * clamp(d.life * 2, 0, 1)); dummy.updateMatrix();
          dropMesh.setMatrixAt(i, dummy.matrix);
        }
        confMesh.instanceMatrix.needsUpdate = true; dropMesh.instanceMatrix.needsUpdate = true;
        if (!alive) particlesAlive = false;
      }

      // pin the cue + hit area to the bottle on screen
      if (cur === 2) {
        cork.getWorldPosition(tmpV); tmpV.y += 0.2; tmpV.project(camera);
        const sx = (tmpV.x * 0.5 + 0.5) * ctx.width, sy = (-tmpV.y * 0.5 + 0.5) * ctx.height;
        if (!pop.corkFree) cue.style.transform = `translate(${sx}px,${sy}px)`;
        bottle.getWorldPosition(tmpV); tmpV.project(camera);
        hit.style.left = `${(tmpV.x * 0.5 + 0.5) * ctx.width}px`;
      }

      updateProps(dt, tSlide);
      if (cur === 3 && !touched && !ctx.editing && !ctx.paused && now >= cycleAt) { setOpen((openRow + 1) % rows.length); cycleAt = now + 1600; }
      else if (cur === 3 && (ctx.editing || ctx.paused) && now >= cycleAt) cycleAt = now + 1600;

      renderer.render(scene, camera);
    };

    return {
      enter(i, { fromChapter, dir }) {
        cur = i; tIn = performance.now();
        if (fromChapter) snap = true;
        S.setBed(BED);
        ctx.aurora.set(moods[i]);
        setGoal(i);
        reveal(slides[i]);
        if (i <= 2) resetPop();
        if (i === 0) {
          runBand();
          if (S.on) { for (let k = 0; k < 9; k++) tick(1800 - k * 90, 0.6 + k * 0.06); S.blip(1568, { dur: 0.6, gain: 0.08, type: 'triangle', when: 1.6 }); S.blip(2093, { dur: 0.8, gain: 0.06, type: 'sine', when: 1.68 }); }
        }
        if (i === 1) { lastCount = NaN; zeroEl.textContent = String(cFrom); zeroEl.classList.remove('land'); lidT = 0; hinge.rotation.x = LID_OPEN; }
        else { lidT = -1; hinge.rotation.x = i > 1 ? LID_SHUT : LID_OPEN; }
        if (i === 2) { cue.style.opacity = ''; }
        if (i === 0) later(() => { if (cur === 0) sound(CALL); }, ctx.reduced ? 400 : 1950);
        if (i === 3) { resetTop(); ctx.setDuration(8600); }
      },
      leave(i) {
        if (i === 2) clearTimeout(pop.timer);
        if (i === 0) bandAnim?.cancel();
        if (i === 3) stopPreview(0.2);
        slides[i].classList.remove('is-in');
      },
      frame,
      destroy() {
        clearTimeout(pop.timer); bandAnim?.cancel(); unResize(); stopPreview(0.05); duckBed(S.ac, 1);
        propTimers.forEach(clearTimeout); propTimers.clear();
        Object.values(gGeo).forEach((g) => g.dispose()); segGeo.forEach((g) => g.dispose()); ringGeo.dispose(); ferruleGeo.dispose();
        scene.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
        });
        [baubleGeo, capGeo, loopGeo, noteGeo].forEach((g) => g.dispose());
        textures.forEach((t) => t.dispose());
        envRT.dispose(); pmrem.dispose();
        renderer.dispose(); renderer.forceContextLoss();
        renderer.domElement.remove(); link.remove();
      },
    };
  },
};
