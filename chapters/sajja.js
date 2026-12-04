// ===== 02 · Dinner @ Såjja =====
// One persistent Three.js world: swinging paper lanterns, chrome xiaolongbao, a bamboo steamer,
// chopsticks, a noodle bowl and a steam field that finally spells "karaoke?".
// DOM: gooey SVG blob-mask title, counting stat, chopstick toy, Wrapped-style top 5, "Later…".

const PAL = { bg: '#120406', ink: '#f6f1ea', a: '#ff3b2f', b: '#ffb13d', c: '#19d29a', d: '#ff8ab3' };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

const AUR = [
  { palette: ['#ff3b2f', '#ffb13d', '#ff8ab3', '#ff3b2f'], intensity: .95, speed: .8, scale: 1.1, spread: .25, focus: [0, 0], mode: 0 },
  { palette: ['#ffb13d', '#ff3b2f', '#ffe08a', '#ff8ab3'], intensity: 1.15, speed: 1.1, scale: 1.25, spread: .3, focus: [0, .05], mode: 0 },
  { palette: ['#ff3b2f', '#19d29a', '#ffb13d', '#ff8ab3'], intensity: .55, speed: .6, scale: 1.2, spread: .2, focus: [0, 0], mode: 1 },
  { palette: ['#19d29a', '#ffb13d', '#ff3b2f', '#ff8ab3'], intensity: .9, speed: .8, scale: 1, spread: .25, focus: [.2, 0], mode: 0 },
  { palette: ['#ff2fa8', '#3df2ff', '#7b2cff', '#ff3b2f'], intensity: 1.25, speed: 1.2, scale: 1.3, spread: .3, focus: [0, 0], mode: 0 },
];

// ---------- music bed: warm lo-fi, D minor pentatonic pluck + soft kick ----------
const BED = {
  start(ac, out) {
    const master = ac.createGain(); master.gain.value = 0;
    master.gain.setTargetAtTime(0.5, ac.currentTime, 0.6);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    const duck = ac.createGain(); duck.gain.value = 1; BED.duck = duck;
    master.connect(duck).connect(lp).connect(out);
    const delay = ac.createDelay(1); const fb = ac.createGain(); const dlp = ac.createBiquadFilter(); const wet = ac.createGain();
    const bpm = 82, s16 = 60 / bpm / 4;
    delay.delayTime.value = s16 * 3; fb.gain.value = 0.33; dlp.type = 'lowpass'; dlp.frequency.value = 1600; wet.gain.value = 0.32;
    delay.connect(dlp).connect(fb).connect(delay); delay.connect(wet).connect(master);
    const NOTES = [293.66, 349.23, 392, 440, 523.25, 587.33, 698.46];
    const MEL = [0, -1, 2, -1, 4, -1, 3, -1, -1, 2, -1, 1, 0, -1, -1, -1, 2, -1, 4, -1, 5, -1, 4, 2, -1, 3, -1, -1, 1, -1, 0, -1];
    const MEL2 = [4, -1, 5, -1, 6, -1, 4, -1, -1, 3, -1, 2, 3, -1, -1, -1, 2, -1, 1, -1, 0, -1, 2, -1, -1, 4, -1, 3, -1, -1, 2, -1];
    const nbuf = ac.createBuffer(1, ac.sampleRate * 0.3, ac.sampleRate); const nd = nbuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const pluck = (t, f, g = 0.12) => {
      const o = ac.createOscillator(), o2 = ac.createOscillator(), gn = ac.createGain(), fl = ac.createBiquadFilter();
      o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2.003;
      fl.type = 'lowpass'; fl.frequency.setValueAtTime(3800, t); fl.frequency.exponentialRampToValueAtTime(500, t + 0.35);
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(g, t + 0.006); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      const g2 = ac.createGain(); g2.gain.value = 0.25; o2.connect(g2).connect(fl);
      o.connect(fl).connect(gn); gn.connect(master); gn.connect(delay);
      o.start(t); o2.start(t); o.stop(t + 1); o2.stop(t + 1);
    };
    const kick = (t) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.42, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      o.connect(g).connect(master); o.start(t); o.stop(t + 0.5);
    };
    const tick = (t, f = 7000, g = 0.035, d = 0.05) => {
      const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), gn = ac.createGain();
      s.buffer = nbuf; fl.type = f > 3000 ? 'highpass' : 'bandpass'; fl.frequency.value = f;
      gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
      s.connect(fl).connect(gn).connect(master); s.start(t); s.stop(t + d + 0.02);
    };
    const pad = (t, roots) => {
      roots.forEach((f) => {
        const o = ac.createOscillator(), g = ac.createGain(), fl = ac.createBiquadFilter();
        o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = rand(-8, 8);
        fl.type = 'lowpass'; fl.frequency.value = 520;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.022, t + 0.6); g.gain.setTargetAtTime(0, t + s16 * 14, 0.5);
        o.connect(fl).connect(g).connect(master); o.start(t); o.stop(t + s16 * 16 + 2);
      });
    };
    let step = 0, next = ac.currentTime + 0.12;
    const sched = (st, t) => {
      const s = st % 32, cyc = Math.floor(st / 32);
      if (s % 16 === 0) pad(t, (s === 0 ? [146.83, 220, 174.61] : [116.54, 174.61, 233.08]));
      if ([0, 10, 16, 26].includes(s)) kick(t);
      if (s % 4 === 2) tick(t, 7500, 0.03);
      if (s === 8 || s === 24) tick(t, 1800, 0.08, 0.12);
      const mel = cyc % 2 ? MEL2 : MEL; const n = mel[s];
      if (n >= 0) pluck(t, NOTES[n], 0.1);
    };
    const id = setInterval(() => {
      while (next < ac.currentTime + 0.3) {
        sched(step, next);
        next += s16 * (step % 2 ? 0.86 : 1.14); step++;
      }
    }, 60);
    return () => {
      clearInterval(id);
      master.gain.cancelScheduledValues(ac.currentTime);
      master.gain.setTargetAtTime(0, ac.currentTime, 0.25);
      if (BED.duck === duck) BED.duck = null;
      setTimeout(() => { try { master.disconnect(); duck.disconnect(); delay.disconnect(); fb.disconnect(); } catch (e) { /* */ } }, 1600);
    };
  },
};

export default {
  id: 'sajja', num: '02', title: 'Dinner', time: '18:00', venue: '@ Såjja',
  copy: {
    'title.kicker1': 'Chapter 02',
    'title.kicker2': 'Wed 9 Dec',
    'title.big': 'Dinner',
    'title.venue': '@ Såjja',
    'title.cuisine': '— Asian fusion',
    'title.aria': '18:00 — Dinner at Såjja, Asian fusion',
    'ghost.1': 'Såjja',
    'stat.kicker1': 'Projected dumplings',
    'stat.kicker2': 'per person',
    'stat.value': '47',
    'stat.line1': 'Statistically, one more',
    'stat.line2': 'than you planned.',
    'stat.sub': 'Pacing yourself is for people who ate lunch.',
    'ghost.2': 'Dumplings',
    'play.kicker': 'Chopstick check',
    'play.title1': 'Pinch',
    'play.title2': 'three.',
    'play.cueTouch': 'Tap a falling dumpling',
    'play.cueMouse': 'Aim · click to pinch',
    'play.goal': '3',
    'play.countSep': '/',
    'play.win': 'Itadakimasu-level skills.',
    'play.winSub': 'Top 1% of chopstick wielders · zero tablecloth casualties',
    'play.lose0': 'The fork is on its way.',
    'play.losePartial': '{n} caught. So close to legend.',
    'play.loseSub': 'Don’t worry, the dumplings forgive you',
    'ghost.3': 'Itadakimasu',
    'top5.kicker': 'Your top 5 dinner moves',
    'top5.1': 'Ordering for the whole table',
    'top5.1.sub': 'Confidence 100% · menu read 0%',
    'top5.2': 'Stealing the last dumpling',
    'top5.2.sub': 'Eye contact: none. Regret: also none.',
    'top5.3': 'Chopstick sword fight',
    'top5.3.sub': 'Undefeated since 16:00',
    'top5.4': '“Just one more bowl”',
    'top5.4.sub': 'Said four times. Meant it every time.',
    'top5.5': 'Pretending it’s not that spicy',
    'top5.5.sub': 'Sweating, smiling, thriving',
    'top5.hint': 'Tap to change tracks',
    'top5.next': 'Next',
    'top5.nextArrow': '→',
    'ghost.4': 'Top five',
    'later.kicker': 'Later · the night isn’t over',
    'later.title': 'Later…',
    'later.steam': 'karaoke?',
    'later.line': 'Full, warm, a little bit brave.',
    'later.nextA': 'Next stop',
    'later.arrow': '→',
    'later.nextB': 'Karaoke @ Camping',
    'ghost.5': 'Later',
  },
  palette: PAL,
  aurora: AUR[0],
  slides: [
    { id: 'title', duration: 7000 },
    { id: 'dumplings', duration: 7500 },
    { id: 'chopsticks', duration: null },
    { id: 'top5', duration: 9000 },
    { id: 'later', duration: 6500 },
  ],

  async mount({ root, layer, slides, ctx }) {
    // ---------- css ----------
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = new URL('./sajja.css', import.meta.url).href;
    document.head.appendChild(link);

    const [THREE, { RoomEnvironment }, { mergeVertices }, gsapMod] = await Promise.all([
      import('three'),
      import('three/addons/environments/RoomEnvironment.js'),
      import('three/addons/utils/BufferGeometryUtils.js'),
      import('gsap'),
    ]);
    const gsap = gsapMod.gsap || gsapMod.default;
    try { await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
      await Promise.race([Promise.all([
        document.fonts.load('italic 200px "Instrument Serif"'),
        document.fonts.load('800 200px "Bricolage Grotesque"'),
      ]), new Promise((r) => setTimeout(r, 1500))]);
    } catch (e) { /* fonts optional */ }

    const T = (k) => ctx.t('sajja.' + k);
    const Hc = (k) => ctx.h('sajja.' + k);
    const RAW_N = T('stat.value');
    const RAIN_N = clamp(parseInt(String(RAW_N).replace(/[^0-9]/g, ''), 10) || 47, 1, 150);
    const GOAL = clamp(parseInt(T('play.goal'), 10) || 3, 1, 6);
    const reduced = ctx.reduced;
    const snd = ctx.sound;
    const timers = new Set();
    const after = (ms, fn) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
    const clearTimers = () => { timers.forEach(clearTimeout); timers.clear(); };
    let W = innerWidth, H = innerHeight;
    let portrait = W / H < 0.8;
    let touch = matchMedia('(hover: none)').matches;
    let cur = 0;               // active slide
    let slideT0 = performance.now();

    // ---------- ghost headline + canvas in layer ----------
    const ghost = document.createElement('div');
    ghost.className = 'sj-ghost t-serif'; ghost.setAttribute('aria-hidden', 'true');
    layer.appendChild(ghost);

    // ================= DOM: slides =================
    // 0 · title
    slides[0].innerHTML = `
      <div class="sj-kick t-kicker"><span>${Hc('title.kicker1')}</span><span class="sj-dot"></span><span>${Hc('title.kicker2')}</span></div>
      <svg class="sj-goo" aria-hidden="true"></svg>
      <h2 class="sj-sr">${Hc('title.aria')}</h2>
      <p class="sj-venue t-serif"><span class="sj-ln"><span>${Hc('title.venue')}</span></span> <span class="sj-ln"><em>${Hc('title.cuisine')}</em></span></p>`;
    // 1 · stat
    slides[1].innerHTML = `
      <div class="sj-s1">
        <p class="t-kicker sj-k1">${Hc('stat.kicker1')} ${Hc('stat.kicker2')}</p>
        <div class="sj-num t-display" aria-live="off"><span class="sj-num-v" data-copy="sajja.stat.value">0</span></div>
        <div class="sj-s1-copy">
          <p class="sj-line"><span class="sj-ln"><span>${Hc('stat.line1')}</span></span> <span class="sj-ln"><span>${Hc('stat.line2')}</span></span></p>
          <p class="sj-sub t-serif"><span class="sj-ln"><span>${Hc('stat.sub')}</span></span></p>
        </div>
      </div>`;
    // 2 · chopsticks toy
    slides[2].setAttribute('data-interactive', '');
    slides[2].innerHTML = `
      <div class="sj-s2">
        <div class="sj-head">
          <p class="t-kicker">${Hc('play.kicker')}</p>
          <h2 class="t-display"><span class="sj-ln"><span>${Hc('play.title1')}</span></span><span class="sj-ln"><span>${Hc('play.title2')}</span></span></h2>
          <p class="sj-cue t-kicker"><i></i>${Hc(touch ? 'play.cueTouch' : 'play.cueMouse')}</p>
        </div>
        <div class="sj-count t-display"><span class="v">0</span><span class="of">${Hc('play.countSep')}${Hc('play.goal')}</span></div>
        <div class="sj-result"><p class="sj-res-a t-serif"></p><p class="sj-res-b t-kicker"></p></div>
      </div>`;
    // 3 · top 5
    slides[3].innerHTML = `
      <div class="sj-s3">
        <p class="t-kicker sj-k3">${Hc('top5.kicker')}</p>
        <ol class="sj-list" data-interactive>${[1, 2, 3, 4, 5].map((i) => `
          <li data-row="${i - 1}"><span class="n">${i}</span><span class="nm"><span class="name">${Hc('top5.' + i)}</span>
            <span class="more"><span class="more-in"><span class="sub">${Hc('top5.' + i + '.sub')}</span><span class="hint">${Hc('top5.hint')}</span></span></span></span>
          <span class="eq" aria-hidden="true"><i></i><i></i><i></i></span><span class="arr" aria-hidden="true"></span></li>`).join('')}
        </ol>
        <button type="button" class="sj-nextbtn t-kicker" data-interactive>${Hc('top5.next')} <b>${Hc('top5.nextArrow')}</b></button>
      </div>`;
    // 4 · later
    slides[4].innerHTML = `
      <div class="sj-s4">
        <p class="t-kicker sj-k4">${Hc('later.kicker')}</p>
        <h2 class="sj-later t-serif"><span class="sj-ln"><span>${Hc('later.title')}</span></span></h2>
        <div class="sj-s4-foot">
          <p class="sj-line"><span class="sj-ln"><span>${Hc('later.line')}</span></span></p>
          <p class="t-kicker sj-next">${Hc('later.nextA')} <b>${Hc('later.arrow')}</b> ${Hc('later.nextB')}</p>
        </div>
      </div>`;

    const $ = (s, r = root) => r.querySelector(s);
    const numEl = $('.sj-num-v');
    const countEl = $('.sj-count .v');
    const listItems = [...root.querySelectorAll('.sj-list li')];

    // ================= GOO TITLE (SVG blob mask) =================
    const svg = $('.sj-goo');
    const NS = 'http://www.w3.org/2000/svg';
    const mk = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent && parent.appendChild(e); return e; };
    let title = null;
    const buildTitle = () => {
      svg.innerHTML = '';
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const g = clamp(W * 0.04, 16, 56);
      const defs = mk('defs', {}, svg);
      const blur = Math.max(10, Math.min(W, H) * 0.022);
      const filt = mk('filter', { id: 'sjGoo', x: 0, y: 0, width: W, height: H, filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }, defs);
      mk('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: blur, result: 'b' }, filt);
      mk('feColorMatrix', { in: 'b', mode: 'matrix', values: '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11' }, filt);
      const mask = mk('mask', { id: 'sjMask', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: W, height: H }, defs);
      const mg = mk('g', { filter: 'url(#sjGoo)', fill: '#fff' }, mask);

      // colored drifting blobs (Beyond Beauty)
      const colG = mk('g', { filter: 'url(#sjGoo)', class: 'sj-colblobs' }, svg);
      const ghostG = mk('g', { class: 'sj-tghost' }, svg);
      const fillG = mk('g', { mask: 'url(#sjMask)', class: 'sj-tfill' }, svg);

      const BIG = T('title.big').toUpperCase().trim() || ' ';
      const sp = BIG.indexOf(' ');
      const cut = sp > 0 ? sp : Math.ceil(BIG.length / 2);
      const lines = portrait && BIG.length > 4 ? [BIG.slice(0, cut).trim(), BIG.slice(cut).trim()] : [BIG];
      const targetW = W - 2 * g;
      // measure
      const probe = mk('text', { class: 'sj-tt', 'font-size': 100, x: 0, y: -1000 }, svg);
      const widths = lines.map((l) => { probe.textContent = l; return probe.getComputedTextLength() || 300; });
      const TIME = ctx.t('sajja.chapter.time');
      probe.textContent = TIME; probe.setAttribute('class', 'sj-tt18');
      const w18 = probe.getComputedTextLength() || 220;
      probe.remove();
      const venue = $('.sj-venue');
      const bottomReserve = (parseFloat(getComputedStyle(slides[0]).paddingBottom) || 64) + (venue.offsetHeight || 50) + (portrait ? 14 : 22);
      const fsArr = lines.map((l, i) => 100 * targetW / widths[i]);
      let fs = Math.min(...fsArr, portrait ? H * 0.3 : H * 0.41);
      const lh = fs * 0.83;
      const yLast = H - bottomReserve;
      const baselines = lines.map((_, i) => yLast - (lines.length - 1 - i) * lh);
      const top = baselines[0] - fs * 0.72;
      const fs18 = portrait ? fs * 0.5 : fs * 0.4;
      const b18 = top - fs18 * 0.16;
      const x18 = portrait ? g : W - g - w18 * fs18 / 100;
      const parts = [];
      lines.forEach((l, i) => parts.push({ t: l, x: g, y: baselines[i], fs, cls: 'sj-tt' }));
      parts.push({ t: TIME, x: x18, y: b18, fs: fs18, cls: 'sj-tt18' });
      parts.forEach((p) => {
        // stretch each display line to the full measure for a tight block
        const attrs = { class: p.cls, x: p.x, y: p.y, 'font-size': p.fs };
        if (p.cls === 'sj-tt') { attrs.textLength = targetW; attrs.lengthAdjust = 'spacingAndGlyphs'; }
        const tg = mk('text', { ...attrs, class: p.cls + ' sj-g' }, ghostG); tg.textContent = p.t;
        const tf = mk('text', attrs, fillG); tf.textContent = p.t;
      });
      // mask circles across the text block
      const bx0 = g, bx1 = W - g, by0 = b18 - fs18 * 0.8, by1 = yLast + fs * 0.05;
      const circles = [];
      const N = portrait ? 9 : 12;
      for (let i = 0; i < N; i++) {
        const c = mk('circle', { cx: lerp(bx0, bx1, (i + rand(-.3, .3)) / (N - 1)), cy: rand(by0, by1), r: 0 }, mg);
        c._R = rand(.35, .62) * fs; circles.push(c);
      }
      const big = mk('circle', { cx: W * .5, cy: (by0 + by1) / 2, r: 0 }, mg);
      // coloured blobs
      const cols = [PAL.a, PAL.d, PAL.a, PAL.b, PAL.a];
      const colBlobs = cols.map((col, i) => {
        const c = mk('circle', { r: 0, fill: col, cx: 0, cy: 0 }, colG);
        c._b = { x: rand(.05, .95) * W, y: lerp(by0, H * .98, rand(0, 1)), R: rand(.045, .085) * Math.max(W, H) * (portrait ? 1.5 : 1), ph: rand(0, 6.28), sp: rand(.15, .35) };
        return c;
      });
      title = { circles, big, colBlobs, fillG, ghostG, colG, fs };
    };
    const playTitle = () => {
      if (!title) return;
      gsap.killTweensOf([...title.circles, title.big, ...title.colBlobs]);
      title.circles.forEach((c) => c.setAttribute('r', 0)); title.big.setAttribute('r', 0);
      title.colBlobs.forEach((c) => c.setAttribute('r', 0));
      if (reduced) {
        title.big.setAttribute('r', Math.max(W, H));
        title.colBlobs.forEach((c) => c.setAttribute('r', c._b.R));
        return;
      }
      title.circles.forEach((c, i) => gsap.to(c, { attr: { r: c._R }, duration: 1.4, ease: 'expo.out', delay: .35 + i * .07 }));
      gsap.to(title.big, { attr: { r: Math.max(W, H) * .9 }, duration: 1.6, ease: 'power3.in', delay: 1.4 });
      title.colBlobs.forEach((c, i) => gsap.to(c, { attr: { r: c._b.R }, duration: 2, ease: 'elastic.out(1,.6)', delay: .2 + i * .12 }));
      title.fillG.animate([{ transform: 'skewX(-14deg) translateX(-4%)' }, { transform: 'none' }], { duration: 1800, easing: 'cubic-bezier(.16,1,.3,1)' });
      title.ghostG.animate([{ opacity: 0, transform: 'translateX(6%) skewX(-10deg)' }, { opacity: 1, transform: 'none' }], { duration: 1400, easing: 'cubic-bezier(.16,1,.3,1)' });
    };

    // ================= THREE =================
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(ctx.dpr || 1, 2));
    renderer.setSize(W, H, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    const canvas = renderer.domElement; canvas.className = 'sj-canvas';
    layer.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 120);

    // environment: room + palette panels => coloured chrome reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const panel = (col, k, pos, size) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k) }));
      m.position.set(...pos); room.add(m); return m;
    };
    panel(PAL.a, 7, [-9, 2, 0], [0.5, 8, 10]);
    panel(PAL.b, 6, [0, 10, 0], [10, 0.5, 6]);
    panel(PAL.c, 5, [9, 0, 2], [0.5, 6, 6]);
    panel(PAL.d, 6, [0, 1, -9], [8, 5, 0.5]);
    panel('#7b2cff', 4, [0, -6, 6], [10, 0.5, 4]);
    const envRT = pmrem.fromScene(room, 0.035);
    scene.environment = envRT.texture;
    room.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    room.dispose?.();

    scene.add(new THREE.HemisphereLight('#ffb08a', '#2a0508', 0.5));
    const key = new THREE.DirectionalLight('#ffd9b0', 1.2); key.position.set(3, 6, 6); scene.add(key);

    // ---- view helpers ----
    const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
    const POSES = [
      { pos: v3(0, 0.6, 9.5), look: v3(0, 0.4, 0), par: 1 },
      { pos: v3(0, 1.4, 10), look: v3(0, -0.2, 0), par: 1 },
      { pos: v3(0, 0, 9), look: v3(0, 0, 0), par: 0 },
      { pos: v3(-0.6, 0.9, 8.5), look: v3(0, 0, 0), par: .6 },
      { pos: v3(0, 7.2, 12), look: v3(0, 6, 0), par: .8 },
    ];
    const halfH = (dist) => dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfW = (dist) => halfH(dist) * camera.aspect;
    const camPos = POSES[0].pos.clone(), camLook = POSES[0].look.clone();

    // ---------- shared geometry ----------
    const disposables = [];
    const keep = (x) => { disposables.push(x); return x; };

    // xiaolongbao: flattened sphere, pleats twisting up into a pinched knot
    const dumplingGeo = () => {
      let g = new THREE.SphereGeometry(1, 96, 64);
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
      g = mergeVertices(g, 1e-4); g.computeVertexNormals(); g.translate(0, -0.12, 0);
      return g;
    };
    const dGeo = keep(dumplingGeo());
    const dMat = keep(new THREE.MeshPhysicalMaterial({
      color: '#ffffff', metalness: 1, roughness: 0.17, iridescence: 1, iridescenceIOR: 1.7,
      iridescenceThicknessRange: [140, 720], clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 1.5,
    }));
    const MAXD = Math.max(RAIN_N, 14);
    const dumps = new THREE.InstancedMesh(dGeo, dMat, MAXD);
    dumps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    dumps.frustumCulled = false;
    const TINTS = ['#ffffff', '#ffc2d6', '#ffd28a', '#b8ffe6', '#ffa999', '#ffe9c9'];
    const tc = new THREE.Color();
    for (let i = 0; i < MAXD; i++) dumps.setColorAt(i, tc.set(TINTS[i % TINTS.length]));
    scene.add(dumps);
    const D = {
      P: Array.from({ length: MAXD }, () => v3()), V: Array.from({ length: MAXD }, () => v3()),
      W: Array.from({ length: MAXD }, () => v3()), Q: Array.from({ length: MAXD }, () => new THREE.Quaternion().setFromEuler(new THREE.Euler(rand(-.5, .5), rand(0, 6), rand(-.5, .5)))),
      S: new Float32Array(MAXD), T: new Float32Array(MAXD), st: new Int8Array(MAXD), t0: new Float32Array(MAXD), aux: Array.from({ length: MAXD }, () => ({})),
    };
    let dMode = 'float';
    const dR = () => (portrait ? 0.3 : 0.38);

    // ---------- lanterns ----------
    const lanternGeo = () => {
      const pts = []; const N = 48;
      for (let i = 0; i <= N; i++) {
        const t = i / N, y = -0.6 + 1.2 * t, yn = y / 0.66;
        const r = 0.6 * Math.sqrt(Math.max(0, 1 - yn * yn));
        pts.push(new THREE.Vector2(Math.max(r, 0.2), y));
      }
      let g = new THREE.LatheGeometry(pts, 80);
      const p = g.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const yn = v.y / 0.6;
        const rib = 1 - 0.035 * Math.pow(Math.abs(Math.cos(yn * Math.PI * 4.5)), 6); // horizontal ribs pull in
        p.setXYZ(i, v.x * rib, v.y, v.z * rib);
      }
      g.deleteAttribute('normal'); g.deleteAttribute('uv');
      g = mergeVertices(g, 1e-4); g.computeVertexNormals();
      return g;
    };
    const lGeo = keep(lanternGeo());
    const LVERT = `varying vec3 vPos; varying vec3 vN; varying vec3 vV;
      void main(){ vPos=position; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;
    const LFRAG = `uniform vec3 uBase; uniform vec3 uHot; uniform vec3 uNA; uniform vec3 uNB; uniform float uNeon; uniform float uGlow; uniform float uTime;
      varying vec3 vPos; varying vec3 vN; varying vec3 vV;
      float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
      void main(){
        float facing=clamp(dot(normalize(vN),normalize(vV)),0.,1.);
        float yy=vPos.y/0.6;
        float core=pow(facing,1.3)*(1.-yy*yy*.55);
        vec3 col=mix(uBase*.35,uBase,smoothstep(0.,.5,core));
        col=mix(col,uHot,smoothstep(.45,1.,core));
        col+=uHot*pow(core,5.)*.7;
        float rib=1.-smoothstep(0.,.05,abs(fract(yy*2.25+.5)-.5));
        col*=1.-rib*.45;
        float phi=atan(vPos.z,vPos.x);
        float gore=1.-smoothstep(0.,.08,abs(fract(phi*12./6.2831853)-.5)*2.-.0);
        col*=1.-.08*(1.-smoothstep(.0,.15,abs(sin(phi*12.))));
        col*=.93+.07*h(floor(vPos*60.));
        vec3 neon=mix(uNA,uNB,.5+.5*yy);
        vec3 nc=neon*(rib*2.4+pow(1.-facing,2.2)*1.6+.06)+uHot*pow(core,6.)*.15;
        col=mix(col,nc,uNeon);
        col*=uGlow;
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`;
    const LCOLS = [[PAL.a, '#ffcf7a'], ['#ff6a1f', '#ffe29a'], ['#0fbf8c', '#c9ffe9'], [PAL.a, '#ffd08a'], ['#ff4f7d', '#ffd1e0']];
    const goldMat = keep(new THREE.MeshPhysicalMaterial({ color: '#e8b04a', metalness: 1, roughness: 0.3, envMapIntensity: 1.2 }));
    const tasselMat = keep(new THREE.MeshStandardMaterial({ color: '#ff3b2f', emissive: '#7a0a05', roughness: 0.8 }));
    const strMat = keep(new THREE.MeshBasicMaterial({ color: '#5a2a1a' }));
    const capGeo = keep(new THREE.CylinderGeometry(0.22, 0.25, 0.09, 32));
    const hookGeo = keep(new THREE.TorusGeometry(0.06, 0.015, 8, 20));
    const tassGeo = keep(new THREE.CylinderGeometry(0.025, 0.1, 0.42, 16, 1, true));
    const tassStrGeo = keep(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6));
    const strGeo = keep(new THREE.CylinderGeometry(0.008, 0.008, 1, 5)); strGeo.translate(0, -0.5, 0);
    const haloTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      [[0, 1], [.12, .62], [.3, .26], [.5, .09], [.75, .02], [1, 0]].forEach(([o, al]) => gr.addColorStop(o, `rgba(255,255,255,${al})`));
      x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    keep(haloTex);

    const NL = 5;
    const lanterns = [];
    const LSPEC = [ // x fraction of half width, z, length fraction, scale
      { x: -0.78, z: -1.2, l: 0.42, s: 0.85 }, { x: -0.34, z: 0.8, l: 0.6, s: 1.0 },
      { x: 0.12, z: -3.2, l: 0.3, s: 0.75 }, { x: 0.52, z: 0.4, l: 0.5, s: 0.95 }, { x: 0.9, z: -1.8, l: 0.36, s: 0.8 },
    ];
    for (let i = 0; i < NL; i++) {
      const [base, hot] = LCOLS[i];
      const mat = keep(new THREE.ShaderMaterial({
        vertexShader: LVERT, fragmentShader: LFRAG,
        uniforms: {
          uBase: { value: new THREE.Color(base) }, uHot: { value: new THREE.Color(hot) },
          uNA: { value: new THREE.Color(i % 2 ? '#3df2ff' : '#ff2fa8') }, uNB: { value: new THREE.Color(i % 2 ? '#7b2cff' : '#ff8ab3') },
          uNeon: { value: 0 }, uGlow: { value: 1 }, uTime: { value: 0 },
        },
      }));
      const pivot = new THREE.Group();
      const str = new THREE.Mesh(strGeo, strMat);
      const body = new THREE.Group();
      const shell = new THREE.Mesh(lGeo, mat);
      const capT = new THREE.Mesh(capGeo, goldMat); capT.position.y = 0.63;
      const capB = new THREE.Mesh(capGeo, goldMat); capB.position.y = -0.63; capB.rotation.x = Math.PI;
      const hook = new THREE.Mesh(hookGeo, goldMat); hook.position.y = 0.72;
      const ts = new THREE.Mesh(tassStrGeo, tasselMat); ts.position.y = -0.78;
      const tf = new THREE.Mesh(tassGeo, tasselMat); tf.position.y = -1.08;
      const halo = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map: haloTex, color: new THREE.Color(hot).lerp(new THREE.Color(base), .4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.55 })));
      halo.scale.setScalar(3.4);
      body.add(shell, capT, capB, hook, ts, tf, halo);
      pivot.add(str, body); scene.add(pivot);
      const light = i < 3 ? new THREE.PointLight(new THREE.Color(hot), 4, 9, 1.6) : null;
      if (light) body.add(light);
      lanterns.push({ pivot, str, body, mat, halo, light, spec: LSPEC[i], len: 0, lenV: 0, lenT: 0, base: 1, th: rand(-.2, .2), thV: 0, ph: 0, phV: 0, flick: 0 });
    }
    let anchorY = 4.6;
    const LEN_K = [1, 0.45, 0.32, 0.4, 0.8];

    // ---------- chopsticks ----------
    const lacquer = keep(new THREE.MeshPhysicalMaterial({ color: '#c3121a', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1 }));
    const tipMat = keep(new THREE.MeshPhysicalMaterial({ color: '#e9c995', roughness: 0.55, envMapIntensity: 0.7 }));
    const stickGeo = keep(new THREE.CylinderGeometry(0.06, 0.042, 2.8, 16));
    const tipGeo = keep(new THREE.CylinderGeometry(0.042, 0.02, 1.0, 12));
    const bandGeo = keep(new THREE.CylinderGeometry(0.064, 0.064, 0.1, 16));
    const chop = new THREE.Group(); const chopPivot = new THREE.Group(); chopPivot.position.y = 2.4; chop.add(chopPivot);
    const sticks = [0, 1].map((k) => {
      const s = new THREE.Group();
      const a = new THREE.Mesh(stickGeo, lacquer); a.position.y = 0;      // lacquer -1.4..1.4 around the pivot
      const t = new THREE.Mesh(tipGeo, tipMat); t.position.y = -1.9;     // bare tip -2.4..-1.4 (tip point at -2.4)
      const b = new THREE.Mesh(bandGeo, goldMat); b.position.y = 0.9;
      s.add(a, t, b); s.position.z = k ? -0.04 : 0.04; chopPivot.add(s); return s;
    });
    chop.visible = false; scene.add(chop);
    let chopS = 0, chopST = 0, chopOpen = 1, chopOpenT = 1;
    const chopTip = v3(0, -0.5, 0), chopTipT = v3(0, -0.5, 0);

    // ---------- bamboo steamer ----------
    const bambooTex = (() => {
      const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
      x.fillStyle = '#c99a5b'; x.fillRect(0, 0, 512, 128);
      for (let i = 0; i < 512; i += 10) { x.fillStyle = `rgba(${90 + Math.random() * 30},${55 + Math.random() * 20},20,${.35 + Math.random() * .3})`; x.fillRect(i, 0, 2, 128); }
      for (let i = 0; i < 60; i++) { x.fillStyle = 'rgba(255,230,180,.12)'; x.fillRect(Math.random() * 512, 0, 1, 128); }
      x.fillStyle = 'rgba(60,30,10,.55)'; x.fillRect(0, 8, 512, 6); x.fillRect(0, 114, 512, 6);
      const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.repeat.x = 3; t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    keep(bambooTex);
    const bambooMat = keep(new THREE.MeshStandardMaterial({ map: bambooTex, roughness: 0.75, side: THREE.DoubleSide, emissive: '#2a1004', emissiveIntensity: .3 }));
    const steamer = new THREE.Group();
    const ring = new THREE.Mesh(keep(new THREE.CylinderGeometry(1.15, 1.15, 0.55, 72, 1, true)), bambooMat);
    const floorM = new THREE.Mesh(keep(new THREE.CircleGeometry(1.13, 48)), keep(new THREE.MeshStandardMaterial({ color: '#8a5a2a', roughness: .9 })));
    floorM.rotation.x = -Math.PI / 2; floorM.position.y = -0.2;
    const rimGeo = keep(new THREE.TorusGeometry(1.15, 0.05, 10, 72));
    const rimMat = keep(new THREE.MeshStandardMaterial({ color: '#a9773e', roughness: .6 }));
    const rimT = new THREE.Mesh(rimGeo, rimMat); rimT.rotation.x = Math.PI / 2; rimT.position.y = 0.275;
    const rimB = rimT.clone(); rimB.position.y = -0.275;
    steamer.add(ring, floorM, rimT, rimB); steamer.rotation.x = 0.42; steamer.visible = false; scene.add(steamer);
    let steamerS = 0;
    const SLOTS = [[-0.48, 0, 0.18], [0.48, 0, 0.18], [0, 0, -0.42], [0, 0.32, 0.12], [-0.38, 0.32, -0.2], [0.38, 0.32, -0.2]].map((a) => v3(...a));

    // ---------- noodle bowl ----------
    const bowl = new THREE.Group();
    const bowlPts = [[0, -0.62], [0.42, -0.62], [0.45, -0.55], [0.5, -0.5], [0.85, -0.3], [1.15, 0.05], [1.3, 0.42], [1.33, 0.47], [1.27, 0.49], [1.17, 0.3], [0.95, -0.1], [0.5, -0.36], [0.0, -0.4]].map(([x, y]) => new THREE.Vector2(x, y));
    const bowlMat = keep(new THREE.MeshPhysicalMaterial({ color: '#0e6b50', roughness: 0.22, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.2 }));
    bowl.add(new THREE.Mesh(keep(new THREE.LatheGeometry(bowlPts, 96)), bowlMat));
    const brothMat = keep(new THREE.MeshPhysicalMaterial({ color: '#9a4212', roughness: 0.12, clearcoat: 1, envMapIntensity: 1 }));
    const broth = new THREE.Mesh(keep(new THREE.CircleGeometry(1.14, 64)), brothMat); broth.rotation.x = -Math.PI / 2; broth.position.y = 0.2; bowl.add(broth);
    const noodleMat = keep(new THREE.MeshPhysicalMaterial({ color: '#ffd88f', roughness: 0.32, clearcoat: .7, sheen: 1, sheenColor: new THREE.Color('#fff2c8'), envMapIntensity: .9 }));
    const BOWL_TIP = v3(0.15, 2.55, 0.1);
    for (let i = 0; i < 11; i++) {
      const a = rand(0, Math.PI * 2), r = rand(0.15, 0.75);
      const s0 = v3(Math.cos(a) * r, 0.2, Math.sin(a) * r);
      const j = v3(rand(-.07, .07), 0, rand(-.07, .07));
      const tip = BOWL_TIP.clone().add(j);
      const pts = [s0.clone().add(v3(Math.cos(a) * .1, -0.1, Math.sin(a) * .1)), s0, v3(lerp(s0.x, tip.x, .4) + rand(-.25, .25), 1.0, lerp(s0.z, tip.z, .4) + rand(-.2, .2)),
        v3(tip.x + rand(-.12, .12), 1.9, tip.z + rand(-.1, .1)), tip.clone().add(v3(0, -0.06, 0)), tip.clone().add(v3(0.12, 0.06, 0)),
        tip.clone().add(v3(0.3 + rand(0, .15), -0.35, rand(-.15, .15))), tip.clone().add(v3(0.38 + rand(0, .2), -0.9 - rand(0, .5), rand(-.2, .2)))];
      const curve = new THREE.CatmullRomCurve3(pts);
      bowl.add(new THREE.Mesh(keep(new THREE.TubeGeometry(curve, 90, 0.038, 7, false)), noodleMat));
    }
    // two chrome dumplings sitting in the broth
    const bd1 = new THREE.Mesh(dGeo, dMat); bd1.scale.setScalar(.34); bd1.position.set(-0.55, 0.34, 0.25);
    const bd2 = new THREE.Mesh(dGeo, dMat); bd2.scale.setScalar(.3); bd2.position.set(0.6, 0.32, -0.2); bd2.rotation.z = .3;
    bowl.add(bd1, bd2);
    bowl.visible = false; scene.add(bowl);
    let bowlS = 0;

    // ---------- steam / text particles ----------
    const STEAM_N = touch || portrait ? 170 : 260;
    const PN = touch || portrait ? 1700 : 2400;
    const pGeo = keep(new THREE.BufferGeometry());
    const seeds = new Float32Array(PN * 4), targets = new Float32Array(PN * 3), kinds = new Float32Array(PN), pos0 = new Float32Array(PN * 3);
    for (let i = 0; i < PN; i++) { for (let k = 0; k < 4; k++) seeds[i * 4 + k] = Math.random(); kinds[i] = i < STEAM_N ? 0 : 1; }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pos0, 3));
    pGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    pGeo.setAttribute('aTarget', new THREE.BufferAttribute(targets, 3));
    pGeo.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
    const pMat = keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: {
        uDot: { value: .06 }, uTime: { value: 0 }, uMorph: { value: 0 }, uOpacity: { value: 0 }, uSize: { value: 0.9 }, uPx: { value: 800 }, uHeight: { value: 7 },
        uOrigin: { value: v3(0, -4, 0) }, uSpread: { value: new THREE.Vector2(8, 2) },
        uColor: { value: new THREE.Color('#ffe7d6') }, uColor2: { value: new THREE.Color('#ff5fb8') },
      },
      vertexShader: `attribute vec4 aSeed; attribute vec3 aTarget; attribute float aKind;
        uniform float uTime,uMorph,uOpacity,uSize,uPx,uHeight,uDot; uniform vec3 uOrigin; uniform vec2 uSpread;
        varying float vA; varying float vM; varying float vS;
        void main(){
          vS=aSeed.w+aSeed.y;
          float sp=.06+.06*aSeed.y;
          float life=fract(uTime*sp+aSeed.x);
          vec3 p=uOrigin+vec3((aSeed.z-.5)*uSpread.x,life*uHeight,(aSeed.w-.5)*uSpread.y);
          p.x+=sin(life*5.+aSeed.y*20.+uTime*.4)*.45*life+sin(uTime*.15+aSeed.w)*.35*life;
          p.z+=cos(life*4.+aSeed.z*20.)*.3*life;
          float m=clamp(uMorph*1.7-aSeed.x*.7,0.,1.); m=m*m*(3.-2.*m);
          vec3 tp=aTarget+vec3(sin(uTime*1.3+aSeed.y*30.),cos(uTime*1.1+aSeed.z*30.),0.)*.018;
          vec3 pos=mix(p,tp,m);
          vec4 mv=modelViewMatrix*vec4(pos,1.);
          gl_Position=projectionMatrix*mv;
          float sa=smoothstep(0.,.2,life)*(1.-smoothstep(.5,1.,life));
          float vis=mix(1.-aKind,1.,m);
          float sz=mix(uSize*(.45+life*1.6)*(.6+aSeed.w*.8),uDot*(.7+aSeed.y*.7),m);
          gl_PointSize=vis*sz*uPx/max(-mv.z,.1);
          vA=mix(sa*uOpacity,.9,m); vM=m;
        }`,
      fragmentShader: `uniform vec3 uColor; uniform vec3 uColor2; varying float vA; varying float vM; varying float vS;
        void main(){ vec2 q=gl_PointCoord-.5; float d=length(q);
          float n=.5+.5*sin(q.x*8.+vS*21.)*sin(q.y*6.5-vS*13.+q.x*4.);
          float s=exp(-d*d*16.)*(.45+.55*n)*smoothstep(.5,.3,d);
          float a=mix(s,smoothstep(.5,.15,d),vM)*vA; if(a<.002) discard;
          gl_FragColor=vec4(mix(uColor,uColor2,vM),a);
          #include <colorspace_fragment>
        }`,
    }));
    const steam = new THREE.Points(pGeo, pMat); steam.frustumCulled = false; steam.renderOrder = 5; scene.add(steam);
    const steamState = { origin: v3(0, -4, 0), spread: new THREE.Vector2(8, 2), height: 7, size: .9, op: .1, pending: null, opNow: 0, puff: 0 };
    const setSteam = (o) => { steamState.pending = o; };
    let morphT = 0, morph = 0;
    const textCenter = v3();
    const buildTextTargets = () => {
      const cw = 1400, ch = 360; const c = document.createElement('canvas'); c.width = cw; c.height = ch; const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = 'italic 300px "Instrument Serif", Georgia, serif';
      const STXT = T('later.steam');
      let fsz = 300; x.font = `italic ${fsz}px "Instrument Serif", Georgia, serif`;
      const tw0 = x.measureText(STXT).width || 1; if (tw0 > cw * .94) { fsz = Math.floor(300 * cw * .94 / tw0); x.font = `italic ${fsz}px "Instrument Serif", Georgia, serif`; }
      const tw = Math.max(1, x.measureText(STXT).width);
      x.fillText(STXT, cw / 2, ch / 2 + 10);
      const d = x.getImageData(0, 0, cw, ch).data; const pts = [];
      for (let y = 0; y < ch; y += 2) for (let xx = 0; xx < cw; xx += 2) if (d[(y * cw + xx) * 4 + 3] > 120) pts.push([xx, y]);
      for (let i = pts.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [pts[i], pts[j]] = [pts[j], pts[i]]; }
      // world frame at final slide-4 pose
      const P = POSES[4]; const dist = P.pos.distanceTo(P.look) + 1.2;
      const worldW = Math.min(halfW(dist) * 2 * 0.86, 9.5);
      const k = worldW / tw;
      pMat.uniforms.uDot.value = clamp(worldW / 150, .03, .06);
      textCenter.copy(P.look).add(v3(0, portrait ? 0.2 : 0.1, 0));
      for (let i = 0; i < PN; i++) {
        const p = pts[i % Math.max(1, pts.length)] || [cw / 2, ch / 2];
        targets[i * 3] = textCenter.x + (p[0] - cw / 2) * k + rand(-.01, .01);
        targets[i * 3 + 1] = textCenter.y - (p[1] - ch / 2) * k;
        targets[i * 3 + 2] = textCenter.z + rand(-.06, .06);
      }
      pGeo.attributes.aTarget.needsUpdate = true;
    };

    // ---------- layout / resize ----------
    const layout = () => {
      W = innerWidth; H = innerHeight; portrait = W / H < 0.8;
      touch = matchMedia('(hover: none)').matches;
      renderer.setSize(W, H, false);
      camera.aspect = W / H; camera.fov = portrait ? 52 : 38; camera.updateProjectionMatrix();
      const d0 = POSES[0].pos.distanceTo(POSES[0].look);
      anchorY = POSES[0].look.y + halfH(d0) + 0.9;
      const hw = halfW(d0);
      lanterns.forEach((L, i) => {
        const sp = L.spec;
        let x = sp.x * hw * (portrait ? 1.05 : 0.95), z = sp.z;
        if (portrait && i === 4) { x = 0.55 * hw; z = -4.5; }
        L.pivot.position.set(x, anchorY + (z < 0 ? -z * 0.25 : 0), z);
        L.base = sp.l * halfH(d0) * (portrait ? 0.95 : 1.15) + 0.6;
        L.body.scale.setScalar(sp.s * (portrait ? 0.82 : 1));
      });
      chop.scale.setScalar(portrait ? 0.78 : 1);
      steamer.scale.setScalar(portrait ? 0.7 : 0.85);
      pMat.uniforms.uPx.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      buildTitle();
      buildTextTargets();
      ghostFit();
    };

    // ---------- ghost word ----------
    let ghostWord = '';
    const ghostFit = () => { const n = Math.max(4, ghostWord.length); ghost.style.fontSize = Math.min(W * 1.55 / n, H * 0.46) + 'px'; };
    const setGhost = (w) => {
      if (w === ghostWord) return;
      ghostWord = w;
      ghost.innerHTML = [...w].map((ch, i) => `<span style="--i:${i}">${ch === ' ' ? '&nbsp;' : ch}</span>`).join('');
      ghostFit();
      ghost.classList.remove('in'); void ghost.offsetWidth; ghost.classList.add('in');
    };

    // ================= SOUND FX =================
    const fx = {
      plop() {
        if (!snd.on) return; const ac = snd.ctx(), t = ac.currentTime;
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(620, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.13);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.4, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
        o.connect(g).connect(snd.out); o.start(t); o.stop(t + 0.3);
        snd.blip(1320, { dur: .08, type: 'triangle', gain: .05, when: .03 });
      },
      pick() { snd.blip(1760, { dur: .05, type: 'square', gain: .04 }); snd.blip(2350, { dur: .06, type: 'triangle', gain: .05, when: .025 }); },
      whiff() {
        if (!snd.on) return; const ac = snd.ctx(), t = ac.currentTime;
        const s = snd.noise(0.2), f = ac.createBiquadFilter(), g = ac.createGain();
        f.type = 'bandpass'; f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(900, t + .15); f.Q.value = 2;
        g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + .16);
        s.connect(f).connect(g).connect(snd.out); s.start(t);
      },
      gong(win = true) {
        if (!snd.on) return; const ac = snd.ctx(), t = ac.currentTime;
        const base = win ? 146.8 : 110;
        [[1, .22, 3.5], [2.76, .09, 2.2], [5.4, .05, 1.4], [8.93, .03, .9], [1.5, .06, 2.8]].forEach(([r, gn, d]) => {
          const o = ac.createOscillator(), g = ac.createGain();
          o.frequency.setValueAtTime(base * r * 1.02, t); o.frequency.exponentialRampToValueAtTime(base * r, t + .4);
          g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gn, t + .02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
          o.connect(g).connect(snd.out); o.start(t); o.stop(t + d + .1);
        });
      },
      tick(n) { snd.blip(330 + n * 14, { dur: .05, type: 'triangle', gain: .05 }); },
      chime(i) { snd.blip([587.33, 698.46, 784, 880, 1046.5][i % 5], { dur: .5, type: 'sine', gain: .07 }); },
    };

    // ================= DUMPLING MODES =================
    const tmpE = new THREE.Euler(), tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4(), tmpS = v3(), tmpV = v3();
    let rain = { spawned: 0, start: 0, shown: 0, floorY: -3, wallX: 3, wallZ: 1.3, topY: 4 };
    const resetAll = () => { for (let i = 0; i < MAXD; i++) { D.T[i] = 0; D.st[i] = 0; } };
    const setFloat = (n, region) => {
      dMode = 'float';
      for (let i = 0; i < MAXD; i++) {
        if (i < n) {
          const z = rand(-5, 1.2);
          D.P[i].set(region.x + rand(-1, 1) * region.w, region.y + rand(-1, 1) * region.h, z);
          D.V[i].set(rand(-.25, .25), rand(-.1, .22), 0);
          D.W[i].set(rand(-1, 1), rand(-1.4, 1.4), rand(-1, 1));
          if (D.S[i] < .01 || D.st[i] !== 9) D.S[i] = 0;
          D.T[i] = dR() * (z > 0.5 ? rand(1, 1.3) : rand(.7, 1.15)); D.st[i] = 9;
        } else { D.T[i] = 0; D.st[i] = 0; }
      }
      D.region = region;
    };
    const setRain = () => {
      dMode = 'rain';
      const P = POSES[1]; const dist = P.pos.distanceTo(P.look);
      const hh = halfH(dist), hw = halfW(dist);
      rain = { spawned: 0, start: performance.now(), shown: -1, floorY: P.look.y - hh * 0.92, wallX: Math.min(hw * 0.86, 5), wallZ: portrait ? 1.1 : 1.6, topY: P.look.y + hh + 1.2 };
      for (let i = 0; i < MAXD; i++) {
        D.st[i] = 0; D.T[i] = 0; D.S[i] = 0;
        D.t0[i] = reduced ? 0 : i * (4200 / RAIN_N) + rand(-30, 30);
      }
      if (reduced) {   // static pile, no falling
        for (let i = 0; i < RAIN_N; i++) {
          const r = dR(); const per = Math.max(3, Math.floor(rain.wallX * 2 / (r * 2.1)));
          const row = Math.floor(i / per), col = i % per;
          D.P[i].set(-rain.wallX + r + col * r * 2.1 + (row % 2) * r, rain.floorY + r + row * r * 1.5, rand(-rain.wallZ, rain.wallZ) * .6);
          D.V[i].set(0, 0, 0); D.W[i].set(0, 0, 0); D.st[i] = 3; D.T[i] = r; D.S[i] = r;
        }
        rain.spawned = RAIN_N;
      }
    };
    const spawnRain = (i) => {
      D.st[i] = 1; D.T[i] = dR(); D.S[i] = dR();
      D.P[i].set(rand(-rain.wallX + .4, rain.wallX - .4), rain.topY + rand(0, 1.5), rand(-rain.wallZ, rain.wallZ) * .8);
      D.V[i].set(rand(-.6, .6), rand(-3, -1), rand(-.3, .3));
      D.W[i].set(rand(-6, 6), rand(-6, 6), rand(-6, 6));
    };
    const stepRain = (dt) => {
      const now = performance.now() - rain.start;
      for (let i = 0; i < MAXD; i++) if (D.st[i] === 0 && now >= D.t0[i] && rain.spawned < RAIN_N) { spawnRain(i); rain.spawned++; }
      if (reduced) return;
      const r = dR() * 0.95, G = 14;
      const sub = 2, h = dt / sub;
      for (let s = 0; s < sub; s++) {
        for (let i = 0; i < MAXD; i++) {
          if (!D.st[i]) continue;
          const p = D.P[i], v = D.V[i];
          v.y -= G * h; p.addScaledVector(v, h);
          if (p.y < rain.floorY + r) { p.y = rain.floorY + r; if (v.y < 0) v.y *= -0.28; v.x *= 0.86; v.z *= 0.86; D.W[i].multiplyScalar(0.9); }
          if (p.x < -rain.wallX + r) { p.x = -rain.wallX + r; v.x = Math.abs(v.x) * .4; }
          if (p.x > rain.wallX - r) { p.x = rain.wallX - r; v.x = -Math.abs(v.x) * .4; }
          if (p.z < -rain.wallZ) { p.z = -rain.wallZ; v.z = Math.abs(v.z) * .4; }
          if (p.z > rain.wallZ) { p.z = rain.wallZ; v.z = -Math.abs(v.z) * .4; }
        }
        for (let it = 0; it < 2; it++) {
          for (let i = 0; i < MAXD; i++) {
            if (!D.st[i]) continue;
            for (let j = i + 1; j < MAXD; j++) {
              if (!D.st[j]) continue;
              const a = D.P[i], b = D.P[j];
              const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; const d2 = dx * dx + dy * dy + dz * dz; const min = 2 * r;
              if (d2 < min * min && d2 > 1e-6) {
                const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d, push = (min - d) * 0.5;
                a.x -= nx * push; a.y -= ny * push; a.z -= nz * push; b.x += nx * push; b.y += ny * push; b.z += nz * push;
                const va = D.V[i], vb = D.V[j];
                const rv = (vb.x - va.x) * nx + (vb.y - va.y) * ny + (vb.z - va.z) * nz;
                if (rv < 0) { const imp = -rv * 0.6; va.x -= nx * imp; va.y -= ny * imp; va.z -= nz * imp; vb.x += nx * imp; vb.y += ny * imp; vb.z += nz * imp; }
                D.W[i].multiplyScalar(0.97); D.W[j].multiplyScalar(0.97);
              }
            }
          }
        }
      }
      for (let i = 0; i < MAXD; i++) if (D.st[i]) { D.V[i].multiplyScalar(0.998); if (D.V[i].lengthSq() < 0.02) D.W[i].multiplyScalar(0.9); }
    };

    // ---------- the chopstick game ----------
    const game = { on: false, done: false, count: 0, t: 0, spawnAcc: 0, held: -1, pinchT: 0 };
    const gameBounds = () => { const d = POSES[2].pos.distanceTo(POSES[2].look); return { hw: halfW(d), hh: halfH(d) }; };
    const setCatch = () => {
      dMode = 'catch';
      for (let i = 0; i < MAXD; i++) { D.T[i] = 0; D.st[i] = 0; }
      const { hh } = gameBounds();
      steamer.position.set(0, -hh + (portrait ? 1.15 : 1.0), 0.3);
      Object.assign(game, { on: true, done: false, count: 0, t: 0, spawnAcc: 0.6, held: -1 });
      countEl.textContent = '0';
      chopTipT.set(portrait ? 0 : 1.2, portrait ? -0.4 : -0.2, 0); chopTip.copy(chopTipT);
    };
    const spawnFalling = () => {
      const { hw, hh } = gameBounds();
      let idx = -1; for (let i = 0; i < 14; i++) if (D.st[i] === 0 && D.S[i] < 0.02) { idx = i; break; }
      if (idx < 0) return;
      D.st[idx] = 1; D.S[idx] = 0; D.T[idx] = dR() * (portrait ? 1.35 : 1.25);
      D.P[idx].set(rand(-hw * .78, hw * .78), hh + 0.4, rand(-.2, .2));
      D.V[idx].set(rand(-.15, .15), -(portrait ? rand(.75, 1.05) : rand(.85, 1.25)), 0);
      D.W[idx].set(rand(-2, 2), rand(-2, 2), rand(-2, 2));
      D.aux[idx].ph = rand(0, 6.28);
    };
    const finishGame = (win) => {
      if (game.done) return; game.done = true;
      const res = $('.sj-result');
      const n = game.count;
      $('.sj-res-a').textContent = win ? T('play.win') : n === 0 ? T('play.lose0') : T('play.losePartial').replace('{n}', n);
      $('.sj-res-b').textContent = win ? T('play.winSub') : T('play.loseSub');
      res.classList.add('show');
      root.classList.add('sj-won');
      fx.gong(win);
      setSteam({ puff: 1 });
      after(2600, () => { if (cur === 2 && !ctx.editing) ctx.next(); });
    };
    const tryPinch = () => {
      if (!game.on || game.done) return;
      chopOpenT = 0; game.pinchT = performance.now();
      if (game.held >= 0) return;
      let best = -1, bd = touch ? 1.25 : 0.95;
      for (let i = 0; i < 14; i++) {
        if (D.st[i] !== 1) continue;
        const d = Math.hypot(D.P[i].x - chopTipT.x, D.P[i].y - chopTipT.y);
        if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0) {
        D.st[best] = 2; D.aux[best].t = 0; game.held = best; fx.pick();
        if (touch) chopTip.copy(chopTipT);
      } else fx.whiff();
    };
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(v3(0, 0, 1), 0), ndc = new THREE.Vector2();
    const toWorld = (cx, cy, out) => {
      ndc.set((cx / W) * 2 - 1, -(cy / H) * 2 + 1); ray.setFromCamera(ndc, camera);
      ray.ray.intersectPlane(plane, out);
    };
    const onMove = (e) => { if (cur !== 2) return; toWorld(e.clientX, e.clientY, chopTipT); chopTipT.y += 0.0; };
    const onDown = (e) => {
      if (cur !== 2) return;
      toWorld(e.clientX, e.clientY, chopTipT);
      if (e.pointerType !== 'mouse') chopTip.copy(chopTipT);
      tryPinch();
      $('.sj-cue').classList.add('used');
    };
    slides[2].addEventListener('pointermove', onMove);
    slides[2].addEventListener('pointerdown', onDown);

    const stepCatch = (dt) => {
      const { hw, hh } = gameBounds();
      if (!game.done) {
        game.t += dt;
        let falling = 0; for (let i = 0; i < 14; i++) if (D.st[i] === 1) falling++;
        game.spawnAcc -= dt;
        if (falling < (portrait ? 3 : 4) && game.spawnAcc <= 0) { spawnFalling(); game.spawnAcc = rand(.5, .9); }
        if (game.t > 13 && !ctx.editing) finishGame(game.count >= GOAL);
      }
      for (let i = 0; i < 14; i++) {
        const st = D.st[i], p = D.P[i];
        if (st === 1) {
          p.addScaledVector(D.V[i], dt); p.x += Math.sin(game.t * 1.6 + D.aux[i].ph) * 0.25 * dt;
          if (p.y < -hh - 1) { D.st[i] = 0; D.T[i] = 0; D.S[i] = 0; }
          if (game.done) D.T[i] = 0;
        } else if (st === 2) {
          const a = D.aux[i]; a.t += dt;
          tmpV.copy(chopTip).add(tmpS.set(0.05, 0.22 * chop.scale.x, 0.0));
          p.lerp(tmpV, 1 - Math.exp(-dt * 30));
          D.W[i].multiplyScalar(0.9);
          if (a.t > 0.38) {
            D.st[i] = 3; a.t = 0; a.from = p.clone(); game.held = -1; chopOpenT = 1;
            const slot = SLOTS[game.count % SLOTS.length]; a.to = steamer.localToWorld(slot.clone().add(v3(0, 0.12, 0)));
            D.W[i].set(rand(-8, 8), rand(-8, 8), rand(-8, 8));
            game.count++;   // reserve slot
          }
        } else if (st === 3) {
          const a = D.aux[i]; a.t += dt / 0.6; const k = easeOut(a.t);
          p.lerpVectors(a.from, a.to, Math.min(1, a.t)); p.y += Math.sin(Math.min(1, a.t) * Math.PI) * 1.6;
          D.T[i] = dR() * (portrait ? 1.1 : 1.05) * (1 - k * .1);
          if (a.t >= 1) {
            D.st[i] = 4; p.copy(a.to); D.W[i].set(0, 0, 0); fx.plop();
            countEl.textContent = String(Math.min(GOAL, game.count));
            countEl.parentElement.animate([{ transform: 'scale(1.35) rotate(-6deg)' }, { transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.34,1.56,.64,1)' });
            steamState.puff = 1;
            if (game.count >= GOAL) finishGame(true);
          }
        } else if (st === 4) {
          D.W[i].set(0, 0, 0);
        }
      }
    };

    // ---------- instance compose ----------
    const updateInstances = (dt, t) => {
      for (let i = 0; i < MAXD; i++) {
        D.S[i] = damp(D.S[i], D.T[i], D.T[i] > D.S[i] ? 7 : 10, dt);
        const s = D.S[i];
        if (s > 0.002) {
          const w = D.W[i];
          tmpE.set(w.x * dt, w.y * dt, w.z * dt); tmpQ.setFromEuler(tmpE); D.Q[i].multiply(tmpQ);
          tmpS.setScalar(s);
          tmpM.compose(D.P[i], D.Q[i], tmpS);
        } else { tmpS.setScalar(0); tmpM.compose(D.P[i], D.Q[i], tmpS); }
        dumps.setMatrixAt(i, tmpM);
      }
      dumps.instanceMatrix.needsUpdate = true;
    };
    const stepFloat = (dt, t) => {
      const R = D.region; if (!R) return;
      for (let i = 0; i < MAXD; i++) {
        if (D.st[i] !== 9) continue;
        const p = D.P[i];
        if (!reduced) {
          p.addScaledVector(D.V[i], dt);
          p.y += Math.sin(t * .7 + i) * 0.12 * dt;
          // pointer nudge (cat-and-cheetos zero-g)
          p.x += ctx.pointer.sx * 0.15 * dt * (p.z + 6) * .2;
        } else D.W[i].set(0, 0, 0);
        const ex = R.w * 1.25 + 1, ey = R.h * 1.25 + 1;
        if (p.x > R.x + ex) p.x = R.x - ex; if (p.x < R.x - ex) p.x = R.x + ex;
        if (p.y > R.y + ey) p.y = R.y - ey; if (p.y < R.y - ey) p.y = R.y + ey;
      }
    };

    // ---------- lanterns physics ----------
    let lastPX = 0;
    const stepLanterns = (dt, t, si) => {
      const pvx = (ctx.pointer.x - lastPX) / Math.max(dt, 1e-3); lastPX = ctx.pointer.x;
      const neonT = si === 4 ? 1 : 0;
      lanterns.forEach((L, i) => {
        L.lenT = L.base * LEN_K[si] * (si === 4 && i === 2 ? 1.6 : 1);
        if (reduced) { L.len = damp(L.len, L.lenT, 4, dt); }
        else {
          const k = 60, c = 7;
          L.lenV += (k * (L.lenT - L.len) - c * L.lenV) * dt; L.len += L.lenV * dt;
        }
        const g = 9.8, len = Math.max(L.len, 0.3);
        const sx = (L.pivot.position.x / 6);
        const prox = Math.exp(-Math.pow(sx - ctx.pointer.x, 2) * 2.5);
        const eq = -ctx.pointer.sx * 0.12;
        if (!reduced) {
          L.thV += (-(g / len) * Math.sin(L.th - eq) - 0.7 * L.thV) * dt;
          L.thV += clamp(-pvx * 0.06 * prox, -2, 2) * dt * 8 * 0.1;
          L.thV += Math.sin(t * .6 + i * 1.7) * 0.05 * dt;            // little breeze
          L.thV += -L.lenV * 0.002 * (i % 2 ? 1 : -1);
          L.phV += (-(g / len) * Math.sin(L.ph) - 0.8 * L.phV) * dt + Math.cos(t * .5 + i) * 0.04 * dt;
          L.th += L.thV * dt; L.ph += L.phV * dt;
        } else { L.th = damp(L.th, 0, 2, dt); L.ph = 0; }
        L.pivot.rotation.set(L.ph, 0, L.th);
        L.str.scale.y = Math.max(0.001, L.len);
        L.body.position.y = -L.len - 0.72 * L.body.scale.x;
        L.body.rotation.y = t * 0.15 + i;
        // neon switch with flicker
        const u = L.mat.uniforms;
        u.uNeon.value = damp(u.uNeon.value, neonT, neonT ? 1.6 : 3, dt);
        let glow = 1;
        if (u.uNeon.value > 0.05 && !reduced) {
          if (Math.random() < 0.012) L.flick = rand(.3, .7);
          L.flick = damp(L.flick, 0, 10, dt);
          glow = 1 - L.flick + 0.25 * u.uNeon.value;
        }
        u.uGlow.value = glow;
        L.halo.material.opacity = 0.5 * glow * (1 - 0.3 * u.uNeon.value);
        if (u.uNeon.value > .05) L.halo.material.color.lerp(tc.set(i % 2 ? '#3df2ff' : '#ff2fa8'), 0.05);
        else L.halo.material.color.lerp(tc.set(LCOLS[i][1]).lerp(new THREE.Color(LCOLS[i][0]), .4), 0.05);
        if (L.light) L.light.intensity = 4 * glow;
      });
    };

    // ================= SLIDE ORCHESTRATION =================
    const lines = (el) => [...el.querySelectorAll('.sj-ln > span')];
    const reveal = (els, delay = 0, stag = 90) => els.forEach((e, i) => {
      e.getAnimations().forEach((a) => a.cancel());
      if (reduced) { e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: delay + i * 60, fill: 'backwards' }); return; }
      e.animate([{ transform: 'translateY(110%) skewY(8deg)', opacity: 1 }, { transform: 'none', opacity: 1 }], { duration: 1100, delay: delay + i * stag, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
    });
    const fadeUp = (el, delay = 0) => el && el.animate([{ opacity: 0, transform: reduced ? 'none' : 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 800, delay, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });

    let listIdx = 0, listTimer = 0, listTapped = false;
    const listEl = $('.sj-list'), nextBtn = $('.sj-nextbtn');
    // ---- per-row synthesized "track previews" (~3s), crossfaded, bed ducks underneath ----
    const PREV = [
      { type: 'square', base: 293.66, step: .14, g: .05, seq: [0, 2, 4, 7, 9, 12, 9, 7, 4, 7, 9, 12, 14, 12, 16, 19, 16, 12, 9, 7], kick: [0, 4, 8, 12, 16] },  // ordering for the table: bossy arpeggio
      { type: 'triangle', base: 146.83, step: .22, g: .13, seq: [0, -1, 3, -1, 5, 6, 7, -1, 10, -1, 7, 5, 3], kick: [] },                                        // sneaky last-dumpling walk
      { type: 'sawtooth', base: 587.33, step: .09, g: .035, seq: [0, 12, 7, 12, 3, 12, 7, 12, 0, 12, 7, 15, 3, 15, 7, 15, 0, 12, 7, 12, 10, 12, 7, 12, 0, 12, 7, 19, 12, 7, 0, 12], kick: [0, 8, 16, 24], clash: [6, 14, 22, 30] }, // sword fight
      { type: 'sine', base: 392, step: .3, g: .09, seq: [0, 4, 7, 4, 0, 4, 7, 12, 9, 7], kick: [0, 3, 6, 9], bell: true },                                    // one more bowl (waltz)
      { type: 'sawtooth', base: 220, step: .18, g: .05, seq: [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27, 29, 31, 34, 36], kick: [0, 4, 8, 12], glide: true }, // spicy climb
    ];
    let prevNode = null;
    const stopPreview = (fade = .25) => {
      if (!prevNode) return; const ac = snd.ctx(); const n = prevNode; prevNode = null;
      if (ac) { n.gain.cancelScheduledValues(ac.currentTime); n.gain.setTargetAtTime(0, ac.currentTime, fade / 3); }
      setTimeout(() => { try { n.disconnect(); } catch (e) { /* */ } }, fade * 1000 + 400);
      if (BED.duck && ac) BED.duck.gain.setTargetAtTime(1, ac.currentTime + .1, .4);
    };
    const playPreview = (k) => {
      stopPreview(.3);
      if (!snd.on) return; const ac = snd.ctx(); if (!ac) return;
      const P = PREV[k % PREV.length], t0 = ac.currentTime + .05, dur = Math.min(3.2, P.seq.length * P.step);
      const g = ac.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(1, t0 + .25);
      g.gain.setValueAtTime(1, t0 + dur - .5); g.gain.linearRampToValueAtTime(0, t0 + dur);
      g.connect(snd.out); prevNode = g;
      if (BED.duck) BED.duck.gain.setTargetAtTime(.22, t0, .15);
      const end = t0 + dur;
      P.seq.forEach((semi, j) => {
        const t = t0 + j * P.step; if (t > end - .05 || semi < 0) return;
        const f = P.base * Math.pow(2, semi / 12);
        const o = ac.createOscillator(), e = ac.createGain(), fl = ac.createBiquadFilter();
        o.type = P.type; fl.type = 'lowpass'; fl.frequency.value = P.type === 'sine' ? 6000 : 2600;
        if (P.glide) { o.frequency.setValueAtTime(f * .94, t); o.frequency.exponentialRampToValueAtTime(f, t + .08); }
        else o.frequency.setValueAtTime(f, t);
        const len = P.bell ? .9 : P.step * 1.6;
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(P.g, t + .008); e.gain.exponentialRampToValueAtTime(.0001, t + len);
        o.connect(fl).connect(e).connect(g); o.start(t); o.stop(t + len + .05);
        if (P.bell) { const o2 = ac.createOscillator(), e2 = ac.createGain(); o2.frequency.value = f * 2.76; e2.gain.setValueAtTime(P.g * .3, t); e2.gain.exponentialRampToValueAtTime(.0001, t + .5); o2.connect(e2).connect(g); o2.start(t); o2.stop(t + .6); }
      });
      (P.kick || []).forEach((j) => {
        const t = t0 + j * P.step; if (t > end - .1) return;
        const o = ac.createOscillator(), e = ac.createGain();
        o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + .12);
        e.gain.setValueAtTime(.35, t); e.gain.exponentialRampToValueAtTime(.0001, t + .3); o.connect(e).connect(g); o.start(t); o.stop(t + .35);
      });
      (P.clash || []).forEach((j) => {
        const t = t0 + j * P.step; if (t > end - .1) return;
        const s = snd.noise(.2), f = ac.createBiquadFilter(), e = ac.createGain();
        f.type = 'highpass'; f.frequency.value = 5000; e.gain.setValueAtTime(.12, t); e.gain.exponentialRampToValueAtTime(.0001, t + .15);
        s.connect(f).connect(e).connect(g); s.start(t);
      });
      after(dur * 1000 + 100, () => { if (prevNode === g) stopPreview(.2); });
    };
    // FLIP: animate rows from their old box so height + type change glide with --ease-out
    const flipList = (mutate) => {
      if (reduced) { mutate(); return; }
      const before = listItems.map((li) => li.getBoundingClientRect().top);
      mutate();
      listItems.forEach((li, j) => {
        const dy = before[j] - li.getBoundingClientRect().top;
        if (Math.abs(dy) > .5) li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.16,1,.3,1)' });
      });
    };
    const setListOn = (k, sound = true) => {
      listIdx = k;
      flipList(() => listItems.forEach((li, j) => { li.classList.toggle('on', j === k); li.setAttribute('aria-expanded', j === k ? 'true' : 'false'); }));
      if (cur === 3 && sound) { fx.chime(k); playPreview(k); }
    };
    const stopCycle = () => { clearInterval(listTimer); listTimer = 0; };
    const onListTap = (e) => {
      if (cur !== 3 || ctx.editing) return;                    // editing text must not toggle rows
      const li = e.target.closest('li[data-row]'); if (!li) return;
      const k = +li.dataset.row;
      if (!listTapped) {
        listTapped = true; stopCycle(); ctx.setDuration(null);
        listEl.classList.add('tapped'); nextBtn.classList.add('show');
      }
      if (k === listIdx && li.classList.contains('on')) { fx.chime(k); playPreview(k); return; }
      setListOn(k);
      requestAnimationFrame(() => { const app = root.closest('#app'); if (app && app.scrollTop) app.scrollTop = 0; });
    };
    const onNext = (e) => { e.stopPropagation(); if (cur === 3 && !ctx.editing) ctx.next(); };
    listEl.addEventListener('click', onListTap);
    nextBtn.addEventListener('click', onNext);

    const enterSlide = (i) => {
      cur = i; slideT0 = performance.now();
      root.classList.toggle('sj-front', i !== 3);
      root.dataset.sjSlide = i;
      ctx.aurora.set(AUR[i]);
      setGhost(T('ghost.' + (i + 1)));
      const d0 = POSES[0].pos.distanceTo(POSES[0].look);
      chopST = 0; let steamerT = 0, bowlT = 0;
      if (i === 0) {
        setFloat(portrait ? 5 : 8, { x: 0, y: 0.4, w: halfW(d0) * 1.1, h: halfH(d0) });
        setSteam({ origin: v3(0, -halfH(d0) - 1.5, -0.5), spread: new THREE.Vector2(halfW(d0) * 2.4, 3), height: halfH(d0) * 2.4, size: 1.8, op: .045 });
        reveal([$('.sj-kick')], 100); reveal(lines(slides[0]), 1500, 140);
        playTitle();
      } else if (i === 1) {
        setRain();
        const d1 = POSES[1].pos.distanceTo(POSES[1].look);
        setSteam({ origin: v3(0, POSES[1].look.y - halfH(d1) - 1, -1), spread: new THREE.Vector2(halfW(d1) * 2.2, 3), height: halfH(d1) * 1.6, size: 1.6, op: .05 });
        numEl.textContent = reduced ? RAW_N : '0';
        fadeUp($('.sj-k1'), 0); fadeUp($('.sj-num'), 0);
        reveal(lines(slides[1]), 4600, 120);
      } else if (i === 2) {
        setCatch(); chopST = 1; steamerT = 1;
        $('.sj-result').classList.remove('show'); root.classList.remove('sj-won');
        $('.sj-cue').classList.remove('used');
        reveal(lines(slides[2]), 100, 110); fadeUp($('.sj-count'), 300); fadeUp($('.sj-cue'), 700); fadeUp($('.sj-s2 .t-kicker'), 0);
        setSteam({ origin: steamer.position.clone().add(v3(0, -0.2, -0.3)), spread: new THREE.Vector2(1.8, 1), height: 4, size: 1.5, op: .035 });
      } else if (i === 3) {
        setFloat(portrait ? 2 : 3, portrait ? { x: 0, y: -1, w: halfW(8.5), h: halfH(8.5) * .5 } : { x: halfW(8.5) * .55, y: 0, w: halfW(8.5) * .4, h: halfH(8.5) });
        bowlT = 1; chopST = 1;
        const dist = POSES[3].pos.distanceTo(POSES[3].look);
        if (portrait) { bowl.position.set(0.2, -halfH(dist) * 0.62, 0.5); } else { bowl.position.set(halfW(dist) * 0.52, -1.7, 0.3); }
        const bs = portrait ? 0.72 : 0.85; bowl.userData.s = bs;
        setSteam({ origin: bowl.position.clone().add(v3(0, 0.4 * bs, 0)), spread: new THREE.Vector2(1.6 * bs, 1.2), height: 3.4, size: 1.3, op: .045 });
        fadeUp($('.sj-k3'), 0);
        listItems.forEach((li, j) => {
          li.classList.remove('on'); li.getAnimations().forEach((a) => a.cancel());
          li.animate(reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(40%)', clipPath: 'inset(0 0 100% 0)' }, { opacity: 1, transform: 'none', clipPath: 'inset(0 0 0 0)' }],
            { duration: 900, delay: 150 + j * 110, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
        });
        listIdx = 0; listTapped = false;
        listEl.classList.remove('tapped'); nextBtn.classList.remove('show');
        ctx.setDuration(9000);
        after(900, () => setListOn(0));
        stopCycle();
        listTimer = setInterval(() => { if (cur !== 3 || listTapped || ctx.paused || ctx.editing) return; setListOn((listIdx + 1) % 5); }, 2600);
      } else if (i === 4) {
        setFloat(portrait ? 4 : 7, { x: 0, y: POSES[4].look.y, w: halfW(12), h: halfH(12) });
        setSteam({ origin: v3(0, 0.5, -0.5), spread: new THREE.Vector2(halfW(12) * 1.6, 2), height: 8, size: 1.4, op: .08 });
        morphT = 0;
        after(reduced ? 200 : 1300, () => { if (cur === 4) morphT = 1; });
        fadeUp($('.sj-k4'), 0); reveal(lines(slides[4]), 200, 160);
        fadeUp($('.sj-next'), 2200);
      }
      if (i !== 4) morphT = 0;
      steamer.userData.T = steamerT; bowl.userData.T = bowlT;
      if (i !== 2) { game.on = false; }
    };

    // ================= FRAME =================
    const lookNow = v3();
    let numShown = -1;
    const frame = (now, dtMs, si) => {
      const dt = Math.min(dtMs, 50) / 1000; const t = now / 1000;
      const st = (now - slideT0) / 1000;
      // camera
      const P = POSES[si] || POSES[0];
      const par = reduced ? 0 : P.par;
      const target = tmpV.copy(P.pos);
      if (si === 4 && !reduced) { target.z += Math.min(st / 6, 1) * 2.2; target.y += Math.min(st / 6, 1) * 0.8; }
      target.x += ctx.pointer.sx * 0.6 * par; target.y += ctx.pointer.sy * 0.35 * par;
      const kk = reduced ? 3 : 1.8;
      camPos.x = damp(camPos.x, target.x, kk, dt); camPos.y = damp(camPos.y, target.y, kk, dt); camPos.z = damp(camPos.z, target.z, kk, dt);
      camLook.x = damp(camLook.x, P.look.x, kk, dt); camLook.y = damp(camLook.y, P.look.y, kk, dt); camLook.z = damp(camLook.z, P.look.z, kk, dt);
      camera.position.copy(camPos);
      if (si === 0 && !reduced) camera.position.x += Math.sin(t * .3) * .08;  // gentle handheld drift
      camera.lookAt(camLook);

      stepLanterns(dt, t, si);

      // dumplings
      if (dMode === 'rain') {
        stepRain(dt);
        if (rain.spawned !== rain.shown && !reduced) {
          rain.shown = rain.spawned; numEl.textContent = rain.spawned === RAIN_N ? RAW_N : String(rain.spawned);
          if (rain.spawned > 0) fx.tick(rain.spawned);
          const big = rain.spawned === RAIN_N;
          numEl.parentElement.animate([{ transform: `scale(${big ? 1.22 : 1.06})` }, { transform: 'none' }], { duration: big ? 900 : 260, easing: 'cubic-bezier(.34,1.56,.64,1)' });
          if (big) { fx.gong(true); numEl.parentElement.classList.add('done'); }
        }
      } else if (dMode === 'catch') stepCatch(dt);
      else stepFloat(dt, t);
      if (dMode !== 'rain') numEl.parentElement.classList.remove('done');
      updateInstances(dt, t);

      // chopsticks
      chopS = damp(chopS, chopST, 6, dt);
      chop.visible = chopS > 0.01;
      if (chop.visible) {
        chopOpen = damp(chopOpen, chopOpenT, 22, dt);
        if (si === 2) {
          if (chopOpenT === 0 && game.held < 0 && now - game.pinchT > 220) chopOpenT = 1;
          chopTip.lerp(chopTipT, 1 - Math.exp(-dt * (touch ? 30 : 16)));
          chop.position.copy(chopTip);
          chop.rotation.set(0.25, 0, (portrait ? -0.32 : -0.5) + clamp((chopTipT.x - chopTip.x) * 0.3, -.3, .3));
          if (game.done) chopST = 0;
        } else if (si === 3) {
          chopOpenT = 0.08;
          bowl.updateMatrixWorld();
          const tip = bowl.localToWorld(BOWL_TIP.clone());
          chop.position.copy(tip);
          chop.rotation.set(0.3, 0.2, -0.32 + Math.sin(t * 1.1) * 0.03);
        }
        chop.scale.setScalar(chopS * (portrait ? 0.78 : 1) * (si === 3 ? (bowl.userData.s || 1) : 1));
        sticks[0].rotation.z = chopOpen * 0.11 + 0.012; sticks[1].rotation.z = -chopOpen * 0.11 - 0.012;
      }

      // steamer & bowl
      steamerS = damp(steamerS, steamer.userData.T || 0, 6, dt);
      steamer.visible = steamerS > 0.01; steamer.scale.setScalar(steamerS * (portrait ? 0.7 : 0.85));
      bowlS = damp(bowlS, bowl.userData.T || 0, bowl.userData.T ? 5 : 8, dt);
      bowl.visible = bowlS > 0.01;
      const bsk = (bowl.userData.s || 1) * (reduced ? bowlS : easeOut(bowlS) * (1 + 0.12 * Math.sin(bowlS * Math.PI)));
      bowl.scale.setScalar(Math.max(0.0001, bsk));
      bowl.rotation.set(0.32, -0.5 + Math.sin(t * .35) * .25 + ctx.pointer.sx * .2, 0);

      // steam
      const S = steamState; const u = pMat.uniforms;
      if (S.pending) {
        S.opNow = damp(S.opNow, 0, 10, dt);
        if (S.opNow < 0.01 || S.pending.puff) {
          const o = S.pending; S.pending = null;
          if (o.origin) { S.origin.copy(o.origin); S.spread.copy(o.spread); S.height = o.height; S.size = o.size; S.op = o.op; }
          if (o.puff) S.puff = 1;
        }
      } else S.opNow = damp(S.opNow, S.op, 1.5, dt);
      S.puff = damp(S.puff, 0, 1.5, dt);
      u.uOrigin.value.copy(S.origin); u.uSpread.value.copy(S.spread); u.uHeight.value = S.height; u.uSize.value = S.size;
      u.uOpacity.value = S.opNow * (1 + S.puff * 1.2) * (reduced ? 0.6 : 1);
      u.uTime.value = reduced ? 3 + t * 0.15 : t;
      morph = damp(morph, morphT, morphT ? 0.55 : 3, dt);
      u.uMorph.value = morph;

      // ghost parallax
      ghost.style.transform = `translate3d(${(-ctx.pointer.sx * 2).toFixed(2)}%, ${(ctx.pointer.sy * 1.5).toFixed(2)}%, 0)`;

      // colored goo blobs drift
      if (si === 0 && title && !reduced) {
        title.colBlobs.forEach((c) => { const b = c._b; c.setAttribute('cx', b.x + Math.sin(t * b.sp + b.ph) * W * .05); c.setAttribute('cy', b.y + Math.cos(t * b.sp * 1.3 + b.ph) * H * .04); });
      }

      renderer.render(scene, camera);
    };

    layout();
    // pre-position lanterns above the frame so they "drop in"
    lanterns.forEach((L) => { L.len = 0; L.lenV = 0; });
    const offResize = ctx.onResize(() => { layout(); if (cur === 0) playTitle(); if (cur === 1 || cur === 2 || cur === 3) enterSlide(cur); });
    renderer.compile(scene, camera);

    return {
      enter(i, { fromChapter }) {
        snd.setBed(BED);
        if (fromChapter) { lanterns.forEach((L, k) => { L.len = 0; L.lenV = -1 - k * .3; L.th = rand(-.3, .3); }); camPos.copy(POSES[i].pos).add(v3(0, 1.2, 1.5)); camLook.copy(POSES[i].look); }
        enterSlide(i);
      },
      leave(i) {
        clearTimers();
        if (i === 3) { stopCycle(); stopPreview(.3); }
        if (i === 2) { game.on = false; chopOpenT = 1; }
        if (i === 0 && title) gsap.killTweensOf([...title.circles, title.big, ...title.colBlobs]);
      },
      frame,
      destroy() {
        clearTimers(); stopCycle(); stopPreview(.1); offResize?.();
        listEl.removeEventListener('click', onListTap); nextBtn.removeEventListener('click', onNext);
        slides[2].removeEventListener('pointermove', onMove);
        slides[2].removeEventListener('pointerdown', onDown);
        if (title) gsap.killTweensOf([...title.circles, title.big, ...title.colBlobs]);
        scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); });
        disposables.forEach((d) => d.dispose?.());
        dumps.dispose?.();
        envRT.dispose(); pmrem.dispose();
        renderer.dispose(); renderer.forceContextLoss();
        canvas.remove(); ghost.remove(); link.remove();
        if (snd.bed === BED) snd.setBed(null);
      },
    };
  },
};
