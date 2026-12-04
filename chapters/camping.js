// ===== Chapter 03 — Karaoke @ Camping =====
// The climax: neon, chrome, disco, a playable karaoke toy, flash-photo polaroids and a closing-time stat.
// One persistent Three.js scene (chrome mic w/ Santa hat, mirror disco ball + light flecks, a floating swarm of mini mics & disco balls).

const PAL = { bg: '#07061a', ink: '#f6f1ea', a: '#ff2fd0', b: '#3d5bff', c: '#9b5cff', d: '#3df2ff' };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const EASE = 'cubic-bezier(.16,1,.3,1)', BACK = 'cubic-bezier(.34,1.56,.64,1)', IO = 'cubic-bezier(.76,0,.24,1)';

// ---------- song: "Jingle Bells" chorus (James Lord Pierpont, 1857 — public domain) ----------
// per line: [beats, midi] per syllable. The words live in copy ('sing.line1'… with | between syllables).
const E = 64, F = 65, G = 67, C = 60, D = 62;
const L1 = [[1, E], [1, E], [2, E], [1, E], [1, E], [2, E]];
const L2 = [[1, E], [1, G], [1.5, C], [.5, D], [4, E]];
const L3 = [[1, F], [1, F], [1.5, F], [.5, F], [1, F], [1, E], [1, E]];
const L4 = [[.5, E], [.5, E], [1, E], [1, D], [1, D], [1, E], [2, D], [2, G]];
const L8 = [[.5, E], [.5, E], [1, G], [1, G], [1, F], [1, D], [4, C]];
const SONG = [L1, L2, L3, L4, L1, L2, L3, L8];
const CHORDS = [48, 48, 48, 48, 53, 48, 50, 55, 48, 48, 48, 48, 53, 48, 55, 48]; // bar roots (C C C C F C D G …)
const BPM = 172, BEAT = 60 / BPM, COUNT = 4;
// opening phrases for the ranked-list previews (all public domain): [midi, beats]
const PREVIEWS = [
  { bpm: 220, notes: [[64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2], [64, 1], [67, 1], [60, 1.5], [62, .5], [64, 2]] },                          // Jingle Bells (Pierpont, 1857)
  { bpm: 200, notes: [[62, 1], [67, 1], [67, .5], [69, .5], [67, .5], [66, .5], [64, 1], [64, 1], [64, 1], [69, 1], [69, .5], [71, .5], [69, .5], [67, .5], [66, 1], [62, 1]] }, // We Wish You a Merry Christmas (trad.)
  { bpm: 240, notes: [[72, 1.5], [70, .5], [69, 1], [67, 1], [65, 1], [67, 1], [69, 1], [65, 1], [67, .5], [69, .5], [70, .5], [67, .5], [69, 1.5], [67, .5], [65, 1], [64, 1], [65, 2]] }, // Deck the Halls (trad. Welsh)
  { bpm: 180, notes: [[67, 1.5], [69, .5], [67, 1], [64, 3], [67, 1.5], [69, .5], [67, 1], [64, 3]] },                                                // Silent Night (Gruber, 1818)
  { bpm: 180, notes: [[55, 1], [60, .75], [60, .25], [60, 1.5], [62, .5], [64, .75], [64, .25], [64, 1.5], [64, .5], [62, .5], [64, .5], [65, 1], [59, 1], [62, 1], [60, 1.5]] }, // O Tannenbaum (trad.)
];

const PHOTO_KINDS = ['singer', 'crowd', 'selfie', 'drinks', 'night', 'disco'];

// ---------- every user-facing string (editable via the copy system) ----------
const COPY = {
  'title.kicker': 'Chapter 03 · the loud part',
  'title.neon': 'KARAOKE',
  'title.foot': 'Mics open · voices optional · Santa hats encouraged',
  'top.kicker': 'Your top songs of the night',
  'top.rank': '#',
  'top.3.title': 'Deck the Halls',
  'top.3.sub': 'Fa-la-la’d 19 times. Mostly on key.',
  'top.2.title': 'We Wish You a Merry Christmas',
  'top.2.sub': 'Demanded figgy pudding. Received none.',
  'top.cue1': 'But one song',
  'top.cue2': 'rose above the rest…',
  'top.1.title': 'Jingle Bells',
  'top.1.sub': 'Sung 14 times. Twice by people not holding a mic.',
  'top.4.title': 'Silent Night',
  'top.4.sub': 'Was not.',
  'top.5.title': 'O Christmas Tree',
  'top.5.sub': 'Hummed. Nobody knew the words.',
  'top.hint': 'Tap to change tracks',
  'top.next': 'Next →',
  'top.play': '▶',
  'sing.now': 'Now singing ·',
  'sing.song': 'Jingle Bells',
  'sing.credit': '(trad., 1857)',
  'sing.crowd': 'Crowd',
  'sing.ready': 'Ready?',
  'sing.go': 'Sing!',
  'sing.line1': 'Jin|gle bells, jin|gle bells,',
  'sing.line2': 'jin|gle all the way!',
  'sing.line3': 'Oh what fun it is to ride',
  'sing.line4': 'in a one-|horse o|pen sleigh, hey!',
  'sing.line5': 'Jin|gle bells, jin|gle bells,',
  'sing.line6': 'jin|gle all the way!',
  'sing.line7': 'Oh what fun it is to ride',
  'sing.line8': 'in a one-|horse o|pen sleigh!',
  'sing.hey': 'Hey!',
  'sing.hold': 'Hold anywhere to sing',
  'sing.skip': 'Skip song →',
  'sing.rating': 'Crowd rating',
  'sing.score': '11',
  'sing.scoreOf': '/10',
  'sing.resultHigh': 'Notes held: {pct}%. The neighbours have filed a compliment.',
  'sing.resultMid': 'Notes held: {pct}%. Confidence held: 100%.',
  'sing.resultLow': 'You let the crowd carry it. Generous. Still 11/10.',
  'sing.encore': 'Encore ↺',
  'sing.bow': 'Take a bow →',
  'photos.kicker': 'Camera roll · 09.12.26 · flash: always on',
  'photos.cap1': 'the high note (attempted)',
  'photos.cap2': 'the crowd, legally a choir',
  'photos.cap3': 'nobody blinked (lie)',
  'photos.cap4': 'two rounds of “water”',
  'photos.cap5': 'the walk home, scenic route',
  'photos.cap6': 'proof of disco',
  'photos.stamp': '’26 12 09',
  'photos.line1': 'Photos you’ll',
  'photos.line2': 'pretend',
  'photos.line2em': 'not',
  'photos.line3': 'to be in.',
  'queue.kicker': 'By closing time',
  'queue.value': '47',
  'queue.line1': 'songs in the queue.',
  'queue.line2': 'We got to 12',
  'queue.line2em': '(ambitious)',
  'queue.s1.k': 'Voices lost', 'queue.s1.v': 'most of them',
  'queue.s2.k': 'Duets nobody asked for', 'queue.s2.v': '6',
  'queue.s3.k': 'Encores requested', 'queue.s3.v': 'all of them',
};

export default {
  id: 'camping', num: '03', title: 'Karaoke', time: 'Later', venue: '@ Camping',
  palette: PAL,
  copy: COPY,
  aurora: { intensity: 1.1, speed: 1.2, scale: 1, spread: .25, focus: [0, 0], mode: 1 },
  slides: [
    { id: 'title', duration: 7000 },
    { id: 'top', duration: 11000 },
    { id: 'sing', duration: null },
    { id: 'photos', duration: 8500 },
    { id: 'queue', duration: 7500 },
  ],

  async mount({ root, layer, slides, ctx }) {
    // ---------- css ----------
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = new URL('./camping.css', import.meta.url).href;
    const cssReady = new Promise((r) => { link.onload = r; link.onerror = r; setTimeout(r, 2000); });
    document.head.appendChild(link);
    const [THREE, { RoomEnvironment }] = await Promise.all([
      import('three'), import('three/addons/environments/RoomEnvironment.js'),
    ]);
    await cssReady;

    const reduced = ctx.reduced;
    const sound = ctx.sound;
    const sfx = makeSfx(sound);
    const T = (k) => ctx.t('camping.' + k), H = (k) => ctx.h('camping.' + k);
    const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    // lyrics: one copy line per sung line, '|' splits syllables, spaces split words. Tokens are mapped onto the fixed melody.
    const lyricTokens = (li) => {
      const words = T('sing.line' + (li + 1)).trim().split(/\s+/).filter(Boolean).map((w) => w.split('|').filter(Boolean));
      const toks = []; words.forEach((w) => w.forEach((syl, k) => toks.push({ syl, end: k === w.length - 1 })));
      const n = SONG[li].length;
      while (toks.length < n) toks.push({ syl: '', end: true });      // fewer syllables than notes: silent notes
      while (toks.length > n) { const x = toks.pop(); const last = toks[toks.length - 1]; last.syl += (last.end ? ' ' : '') + x.syl; last.end = x.end; } // extra words ride the last note
      return toks;
    };

    // ---------- per-slide timers + animations ----------
    const timers = slides.map(() => []);
    const anims = slides.map(() => []);
    const later = (i, ms, fn) => timers[i].push(setTimeout(fn, ms));
    const anim = (i, el, kf, o) => { if (!el) return null; const a = el.animate(kf, { fill: 'both', easing: EASE, ...o }); anims[i].push(a); return a; };
    const clearSlide = (i) => { timers[i].forEach(clearTimeout); timers[i] = []; anims[i].forEach((a) => a.cancel()); anims[i] = []; };
    const $ = (s, r = root) => r.querySelector(s);
    const $$ = (s, r = root) => [...r.querySelectorAll(s)];
    const rise = (i, el, delay = 0, dur = 900) => anim(i, el, reduced
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ transform: 'translateY(110%) rotate(4deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: dur, delay });
    const fade = (i, el, delay = 0, dur = 700) => anim(i, el, [{ opacity: 0 }, { opacity: 1 }], { duration: dur, delay });

    // ======================================================================
    // DOM
    // ======================================================================
    // --- 0: neon title ---
    slides[0].innerHTML = `
      <div class="cp-title">
        <p class="t-kicker cp-t-k"><span class="split-line"><span>${H('title.kicker')}</span></span></p>
        <h1 class="cp-neon" data-copy="camping.title.neon" aria-label="${esc(T('title.neon'))}">${[...T('title.neon')].map((l) => `<span aria-hidden="true">${l === ' ' ? '&nbsp;' : esc(l)}</span>`).join('')}</h1>
        <p class="cp-t-sub"><span class="t-serif cp-later">${H('chapter.time')}</span><span class="cp-dash"></span><span class="t-serif cp-at">${H('chapter.venue')}</span></p>
        <p class="t-kicker cp-t-foot"><span class="split-line"><span>${H('title.foot')}</span></span></p>
      </div>`;
    const neonLetters = $$('.cp-neon span', slides[0]);

    // --- 1: top songs countdown ---
    slides[1].innerHTML = `
      <div class="cp-top">
        <p class="t-kicker cp-top-k"><span class="split-line"><span>${H('top.kicker')}</span></span></p>
        <div class="cp-cd">
          ${[3, 2].map((n) => `<div class="cp-cd-card" data-n="${n}">
            <span class="cp-cd-n">${H('top.rank')}${n}</span>
            <span class="cp-cd-t">${H(`top.${n}.title`)}</span>
            <span class="t-serif cp-cd-s">${H(`top.${n}.sub`)}</span></div>`).join('')}
          <div class="cp-cue"><span class="t-serif">${H('top.cue1')}</span><span class="t-serif">${H('top.cue2')}</span></div>
        </div>
        <ol class="cp-list">
          ${[1, 2, 3, 4, 5].map((n) => `<li class="${n === 1 ? 'is-one' : ''}" data-n="${n}"><span class="cp-li-n">${n}</span>
            <span class="cp-li-b"><span class="cp-li-t">${H(`top.${n}.title`)}</span>
              <span class="cp-li-x"><span class="cp-li-xi"><span class="cp-li-s">${H(`top.${n}.sub`)}</span><span class="cp-li-h">${H('top.hint')}</span></span></span></span>
            <span class="cp-li-i"><span class="cp-li-eq"><i></i><i></i><i></i></span><span class="cp-li-p">${H('top.play')}</span></span></li>`).join('')}
        </ol>
        <button type="button" class="cp-top-next t-kicker" data-interactive>${H('top.next')}</button>
      </div>`;

    // --- 2: karaoke toy ---
    const eqN = 28;
    slides[2].innerHTML = `
      <div class="cp-k" data-interactive>
        <div class="cp-k-head">
          <p class="t-kicker"><span class="cp-dot"></span>${H('sing.now')} <b>${H('sing.song')}</b> <span class="cp-trad">${H('sing.credit')}</span></p>
          <div class="cp-meter" aria-hidden="true"><span class="t-kicker">${H('sing.crowd')}</span><b><i></i></b><em>0</em></div>
        </div>
        <div class="cp-lyr-wrap"><div class="cp-lyr">
          <div class="cp-ball"></div>
          ${SONG.map((line, li) => {
            let html = '', word = '';
            lyricTokens(li).forEach(({ syl, end }, si) => {
              word += `<span class="cp-syl" data-l="${li}" data-s="${si}">${esc(syl)}</span>`;
              if (end || si === line.length - 1) { html += `<span class="cp-word">${word}</span> `; word = ''; }
            });
            return `<p class="cp-line" data-copy="camping.sing.line${li + 1}">${html}</p>`;
          }).join('')}
        </div></div>
        <div class="cp-count" aria-hidden="true"></div>
        <div class="cp-hey" aria-hidden="true">${esc(T('sing.hey'))}</div>
        <div class="cp-k-foot">
          <div class="cp-eq" aria-hidden="true">${'<i></i>'.repeat(eqN)}</div>
          <div class="cp-hold"><span class="cp-hold-ring"></span><span class="cp-hold-btn">${MIC_SVG}</span>
            <span class="t-kicker cp-hold-l">${H('sing.hold')}</span></div>
          <button class="cp-skip t-kicker" type="button">${H('sing.skip')}</button>
        </div>
        <div class="cp-result" aria-live="polite">
          <p class="t-kicker cp-r-k">${H('sing.rating')}</p>
          <p class="cp-r-n">${H('sing.score')}<span>${H('sing.scoreOf')}</span></p>
          <p class="t-serif cp-r-s"></p>
          <div class="cp-r-btns"><button type="button" class="cp-again t-kicker">${H('sing.encore')}</button><button type="button" class="cp-on t-kicker">${H('sing.bow')}</button></div>
        </div>
      </div>`;

    // --- 3: polaroids ---
    slides[3].innerHTML = `
      <div class="cp-ph">
        <div class="cp-pile">${PHOTO_KINDS.map((_, k) => `<figure class="cp-pol"><div class="cp-pol-in"><div class="cp-pol-img"></div><figcaption class="t-serif">${H('photos.cap' + (k + 1))}</figcaption></div></figure>`).join('')}</div>
        <h2 class="cp-ph-h">
          <span class="split-line"><span>${H('photos.line1')}</span></span>
          <span class="split-line"><span>${H('photos.line2')} <em class="t-serif">${H('photos.line2em')}</em></span></span>
          <span class="split-line"><span>${H('photos.line3')}</span></span>
        </h2>
        <p class="t-kicker cp-ph-k"><span class="split-line"><span>${H('photos.kicker')}</span></span></p>
        <div class="cp-flash"></div>
      </div>`;
    const pols = $$('.cp-pol', slides[3]);
    PHOTO_KINDS.forEach((kind, i) => $('.cp-pol-img', pols[i]).appendChild(drawPhoto(kind, 1234 + i * 977, T('photos.stamp'))));

    // --- 4: closing-time stat ---
    slides[4].innerHTML = `
      <div class="cp-st">
        <p class="t-kicker cp-st-k"><span class="split-line"><span>${H('queue.kicker')}</span></span></p>
        <div class="cp-st-big"><span class="cp-st-n">0</span></div>
        <p class="cp-st-l"><span class="split-line"><span>${H('queue.line1')}</span></span><span class="split-line"><span>${H('queue.line2')} <em class="t-serif">${H('queue.line2em')}</em></span></span></p>
        <ul class="cp-st-list">
          ${[1, 2, 3].map((n) => `<li><span>${H(`queue.s${n}.k`)}</span><b>${H(`queue.s${n}.v`)}</b></li>`).join('')}
        </ul>
      </div>`;

    // sweeping disco light spots (over the text)
    const spotsEl = document.createElement('div');
    spotsEl.className = 'cp-spots'; spotsEl.setAttribute('aria-hidden', 'true');
    const SPOT_COLS = [PAL.a, PAL.d, '#ffffff', PAL.c, PAL.b, PAL.a, PAL.d];
    spotsEl.innerHTML = SPOT_COLS.map((c) => `<i style="--c:${c}"></i>`).join('');
    root.appendChild(spotsEl);
    const spots = [...spotsEl.children];

    // ======================================================================
    // THREE scene
    // ======================================================================
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(ctx.dpr, 2));
    renderer.setSize(innerWidth, innerHeight);
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'cp-gl';
    layer.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, .1, 100);
    camera.position.set(0, 0, 8);

    // neon-tinted environment for the chrome (Wrapped-style iridescent reflections)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    const envBits = [];
    [[PAL.a, [-4.5, 2, -2], [.4, 4, 4]], [PAL.d, [4.5, 1, 1], [.4, 4, 3]], [PAL.b, [0, -3, -5], [6, .4, 2]], [PAL.c, [2, 5, -3], [3, .4, 3]]].forEach(([c, p, s]) => {
      const g = new THREE.BoxGeometry(...s), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(9) });
      const b = new THREE.Mesh(g, m); b.position.set(...p); envScene.add(b); envBits.push(g, m);
    });
    const envTex = pmrem.fromScene(envScene, .035).texture;
    scene.environment = envTex;
    envBits.forEach((b) => b.dispose());
    envScene.traverse((o) => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
    envScene.dispose?.();

    const texs = [];
    const canvasTex = (w, h, draw, srgb = true) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; texs.push(t); return t;
    };

    const chrome = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, metalness: 1, roughness: .14, iridescence: 1, iridescenceIOR: 1.7,
      iridescenceThicknessRange: [180, 820], clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: 1.35,
    });

    // --- microphone ---
    const mic = new THREE.Group(); const micIn = new THREE.Group(); mic.add(micIn);
    const prof = [[0, -2.2], [.17, -2.2], [.2, -2.14], [.22, -1.6], [.26, -.6], [.31, .05], [.36, .2], [.41, .32], [.43, .38], [.36, .41], [0, .41]].map(([x, y]) => new THREE.Vector2(x, y));
    micIn.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 72), chrome));
    const grilleTex = canvasTex(64, 64, (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 9;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h);
      g.moveTo(-w / 2, h / 2); g.lineTo(w / 2, h * 1.5); g.moveTo(w / 2, -h / 2); g.lineTo(w * 1.5, h / 2);
      g.moveTo(w / 2, -h / 2); g.lineTo(-w / 2, h / 2); g.moveTo(w * 1.5, h / 2); g.lineTo(w / 2, h * 1.5); g.stroke();
    }, false);
    grilleTex.wrapS = grilleTex.wrapT = THREE.RepeatWrapping; grilleTex.repeat.set(26, 13);
    const grilleMat = chrome.clone(); grilleMat.alphaMap = grilleTex; grilleMat.alphaTest = .5; grilleMat.side = THREE.DoubleSide; grilleMat.roughness = .25;
    const grille = new THREE.Mesh(new THREE.SphereGeometry(.62, 64, 40), grilleMat); grille.position.y = .95; micIn.add(grille);
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x0c0718, roughness: .5, metalness: .4, emissive: new THREE.Color(PAL.a), emissiveIntensity: 0 });
    const core = new THREE.Mesh(new THREE.SphereGeometry(.57, 40, 28), coreMat); core.position.y = .95; micIn.add(core);
    const band = new THREE.Mesh(new THREE.TorusGeometry(.625, .04, 16, 80), chrome); band.position.y = .95; band.rotation.x = Math.PI / 2; micIn.add(band);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(.42, .045, 16, 64), chrome); collar.position.y = .39; collar.rotation.x = Math.PI / 2; micIn.add(collar);
    const btnMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .4, emissive: new THREE.Color(PAL.d), emissiveIntensity: .6 });
    const btn = new THREE.Mesh(new THREE.BoxGeometry(.09, .28, .05), btnMat); btn.position.set(0, -.55, .29); btn.rotation.x = -.05; micIn.add(btn);
    // santa hat (from the invite)
    const hat = new THREE.Group(); hat.position.set(.04, 1.42, 0); hat.rotation.set(.1, 0, -.32); micIn.add(hat);
    const velvet = new THREE.MeshPhysicalMaterial({ color: 0xd0123a, roughness: .75, sheen: 1, sheenColor: new THREE.Color('#ff7aa0'), sheenRoughness: .4 });
    const fluff = new THREE.MeshPhysicalMaterial({ color: 0xf6f1ea, roughness: 1, sheen: 1, sheenColor: new THREE.Color('#ffffff') });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(.5, 1.05, 48, 1, true), velvet); cone.position.y = .5; hat.add(cone);
    const brim = new THREE.Mesh(new THREE.TorusGeometry(.5, .14, 20, 64), fluff); brim.rotation.x = Math.PI / 2; hat.add(brim);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(.16, 24, 16), fluff); pom.position.y = 1.06; hat.add(pom);
    micIn.scale.setScalar(.52); micIn.position.y = -.1;
    scene.add(mic);

    // --- disco ball ---
    const disco = new THREE.Group(); const discoSpin = new THREE.Group(); disco.add(discoSpin);
    const tileTex = canvasTex(1024, 512, (g, w, h) => {
      const cx = 48, cy = 28;
      for (let y = 0; y < cy; y++) for (let x = 0; x < cx; x++) {
        const v = 170 + Math.random() * 85; g.fillStyle = `rgb(${v},${v},${v + 6})`; g.fillRect(x * w / cx, y * h / cy, w / cx, h / cy);
      }
      g.strokeStyle = '#151018'; g.lineWidth = 4; g.beginPath();
      for (let x = 0; x <= cx; x++) { g.moveTo(x * w / cx, 0); g.lineTo(x * w / cx, h); }
      for (let y = 0; y <= cy; y++) { g.moveTo(0, y * h / cy); g.lineTo(w, y * h / cy); }
      g.stroke();
    });
    const discoMat = new THREE.MeshStandardMaterial({ map: tileTex, metalness: 1, roughness: .06, flatShading: true, envMapIntensity: 1.6 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 28), discoMat); discoSpin.add(ball);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 9, 8), chrome); rod.position.y = 5.5; disco.add(rod);
    const capM = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, .18, 24), chrome); capM.position.y = 1.02; disco.add(capM);
    // reflected light flecks
    const flecks = new THREE.Group(); disco.add(flecks);
    const fleckTex = canvasTex(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    });
    const FN = ctx.isMobile ? 110 : 180, fp = new Float32Array(FN * 3), fc = new Float32Array(FN * 3);
    const fcols = [PAL.a, PAL.d, '#ffffff', PAL.c, '#ffffff', PAL.b].map((c) => new THREE.Color(c));
    for (let k = 0; k < FN; k++) {
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = 2.4 + Math.random() * 3.2, s = Math.sqrt(1 - u * u);
      fp.set([Math.cos(th) * s * r, u * r * .8 - .8, Math.sin(th) * s * r], k * 3);
      fc.set(fcols[k % fcols.length].toArray(), k * 3);
    }
    const fgeo = new THREE.BufferGeometry();
    fgeo.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fgeo.setAttribute('color', new THREE.BufferAttribute(fc, 3));
    const fmat = new THREE.PointsMaterial({ size: .16, map: fleckTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .9 });
    flecks.add(new THREE.Points(fgeo, fmat));
    scene.add(disco);

    // --- floating swarm: mini mics + mini disco balls (cat-in-space absurdity) ---
    const swarm = new THREE.Group();
    const floaters = [[-1.5, 1.2, -1.2, .42, 'm'], [1.4, 1.5, -.6, .3, 'b'], [-.6, -.9, .9, .34, 'm'], [1.6, -.4, .7, .26, 'b'], [-2.1, .1, -2.2, .4, 'b'], [.2, 1.9, -1.6, .28, 'm'], [.4, .1, .2, .5, 'b']].map(([x, y, z, sc, kind], k) => {
      const m = kind === 'm' ? micIn.clone() : new THREE.Mesh(ball.geometry, discoMat);
      const holder = new THREE.Group(); holder.add(m); holder.position.set(x, y, z); holder.scale.setScalar(kind === 'm' ? sc * 2.1 : sc); holder.rotation.set(k, k * 2, k * .7);
      holder.userData = { y, k, kind }; swarm.add(holder); return holder;
    });
    scene.add(swarm);

    // lights
    scene.add(new THREE.HemisphereLight(0x9b8cff, 0x200818, .6));
    const lA = new THREE.PointLight(new THREE.Color(PAL.a), 26, 0, 2), lB = new THREE.PointLight(new THREE.Color(PAL.d), 22, 0, 2);
    scene.add(lA, lB);
    const key = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(2, 4, 5); scene.add(key);

    // ---------- poses per slide ----------
    const HH = 8 * Math.tan(THREE.MathUtils.degToRad(17.5)); // half height at z=0
    const OFF = (x = 0, y = -7) => ({ p: [x, y, 0], s: .001, rz: 0 });
    const poses = (i) => {
      const a = camera.aspect, hw = HH * a, mob = a < .8;
      const d = (z) => (8 - z) / 8; // view scale at depth z
      switch (i) {
        case 0: return {
          ball: { p: [0, mob ? 1.55 : 1.42, -.6], s: mob ? .6 : .85 },
          mic: mob ? { p: [hw * .62, -HH * .78, .4], s: .5, rz: -.5 } : { p: [hw * .74, -HH * .5, .4], s: .72, rz: -.55 },
          swarm: OFF(), cam: [0, 0, 8],
        };
        case 1: return {
          ball: mob ? { p: [-hw * d(-3) * .45, -HH * d(-3) * .6, -3], s: .42 } : { p: [hw * d(-3) * .5, HH * d(-3) * .7, -3], s: .6 },
          mic: mob ? { p: [hw * .56, -HH * .7, .6], s: .55, rz: -.35 } : { p: [hw * .5, -.1, .2], s: 1.05, rz: -.18 },
          swarm: OFF(), cam: [0, .1, 7.6],
        };
        case 2: return {
          ball: mob ? { p: [hw * d(-2) * .5, HH * d(-2) * .4, -2], s: .42 } : { p: [0, HH * d(-2) * .78, -2], s: .75 },
          mic: mob ? { p: [hw * .72, -HH * .52, .6], s: .5, rz: .5 } : { p: [hw * .76, -HH * .32, .5], s: .85, rz: .42 },
          swarm: OFF(), cam: [0, 0, 8.3],
        };
        case 3: return {
          ball: { p: [hw * d(-4) * (mob ? .62 : .8), HH * d(-4) * (mob ? .56 : .66), -4], s: mob ? .32 : .42 },
          mic: OFF(hw * .9), swarm: OFF(), cam: [0, -.1, 8],
        };
        default: return {
          ball: { p: [-hw * 1.8, HH * 1.6, -4], s: .3 }, mic: OFF(-hw), cam: [0, .25, 8],
          swarm: mob ? { p: [hw * .3, -HH * .12, -.5], s: .55 } : { p: [hw * .52, -.15, .2], s: 1 },
        };
      }
    };
    const st = {
      ball: { obj: disco, p: new THREE.Vector3(0, 6, -.6), s: .8, rz: 0 },
      mic: { obj: mic, p: new THREE.Vector3(3, -6, 0), s: .001, rz: 0 },
      swarm: { obj: swarm, p: new THREE.Vector3(0, -7, 0), s: .001, rz: 0 },
      cam: new THREE.Vector3(0, 0, 8),
    };
    const tmpV = new THREE.Vector3();

    // ======================================================================
    // runtime state
    // ======================================================================
    let cur = -1, clock = 0, energy = 0, spin = 0, micKick = 0, flick = 0;
    const neonState = { on: false, nextGlitch: 0 };

    const resize = () => {
      renderer.setSize(innerWidth, innerHeight);
      camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
      if (cur === 2) K.measure(true);
      if (cur === 3) layoutPhotos();
    };
    const unResize = ctx.onResize(resize);

    // ---------- bed ----------
    const bedState = { level: .5, gain: null };
    const bed = { start: (ac, out) => startBed(ac, out, bedState, sfx) };
    const setBedLevel = (v) => { bedState.level = v; const g = bedState.gain; if (g) g.gain.setTargetAtTime(v, g.context.currentTime, .4); };

    // ======================================================================
    // slide 0 — neon
    // ======================================================================
    function enterTitle() {
      const i = 0;
      neonState.on = false;
      neonLetters.forEach((el) => el.classList.remove('on', 'dim'));
      const at = $('.cp-at', slides[0]), later_ = $('.cp-later', slides[0]);
      at.classList.remove('on'); later_.classList.remove('on');
      rise(i, $('.cp-t-k .split-line>span', slides[0]), 100);
      if (reduced) {
        neonLetters.forEach((el, k) => later(i, 200 + k * 80, () => el.classList.add('on')));
      } else {
        neonLetters.forEach((el, k) => {
          let t = 420 + k * 110 + Math.random() * 380, on = false;
          [70, 110, 60, 240].forEach((dd) => { t += dd; const v = (on = !on); later(i, t, () => { el.classList.toggle('on', v); if (v) sfx.zap(.6 + Math.random() * .4); }); });
          later(i, t + 90, () => { el.classList.add('on'); sfx.zap(1); });
        });
      }
      later(i, reduced ? 900 : 2050, () => { later_.classList.add('on'); sfx.zap(.5); neonState.on = true; neonState.nextGlitch = clock + 1.8; });
      later(i, reduced ? 1100 : 2350, () => { at.classList.add('on'); sfx.hum(); });
      anim(i, $('.cp-dash', slides[0]), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 900, delay: reduced ? 900 : 2100 });
      rise(i, $('.cp-t-foot .split-line>span', slides[0]), reduced ? 1200 : 2700);
    }
    function glitchNeon() {
      if (reduced || !neonState.on || clock < neonState.nextGlitch) return;
      neonState.nextGlitch = clock + 2.2 + Math.random() * 2.5;
      const el = neonLetters[3 + (Math.random() < .5 ? 0 : 2)];
      el.classList.add('dim'); sfx.zap(.35);
      later(0, 90, () => el.classList.remove('dim'));
      later(0, 170, () => el.classList.add('dim'));
      later(0, 260, () => el.classList.remove('dim'));
    }

    // ======================================================================
    // slide 1 — countdown
    // ======================================================================
    function enterTop() {
      const i = 1, s = slides[1];
      const cards = $$('.cp-cd-card', s), cue = $('.cp-cue', s), rows = $$('.cp-list li', s);
      ctx.setDuration(11000); resetRows();
      rise(i, $('.cp-top-k .split-line>span', s), 80);
      const inK = reduced ? [{ opacity: 0 }, { opacity: 1 }] : [
        { transform: 'translateX(70vw) skewX(-22deg)', filter: 'blur(14px)', opacity: 0 },
        { transform: 'translateX(-2vw) skewX(4deg)', filter: 'blur(0)', opacity: 1, offset: .7 },
        { transform: 'none', filter: 'blur(0)', opacity: 1 }];
      const outK = reduced ? [{ opacity: 1 }, { opacity: 0 }] : [
        { transform: 'none', filter: 'blur(0)', opacity: 1 },
        { transform: 'translateX(-80vw) skewX(24deg)', filter: 'blur(16px)', opacity: 0 }];
      cards.forEach((c, k) => {
        const t0 = 250 + k * 1650;
        anim(i, c, [{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' });
        later(i, t0, () => {
          anim(i, c, inK, { duration: 750 });
          anim(i, $('.cp-cd-n', c), reduced ? [{ opacity: 1 }, { opacity: 1 }] : [{ transform: 'scale(.6) rotate(-8deg)' }, { transform: 'none' }], { duration: 900, easing: BACK });
          sfx.stab(k === 0 ? 55 : 57, .5); sfx.whoosh();
          micKick = .6;
        });
        later(i, t0 + 1450, () => anim(i, c, outK, { duration: 520, easing: IO }));
      });
      // cue + drumroll
      const cueLines = $$('span', cue);
      anim(i, cue, [{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' });
      later(i, 3600, () => {
        anim(i, cue, [{ opacity: 1 }, { opacity: 1 }], { duration: 1 });
        cueLines.forEach((l, k) => rise(i, l, k * 120, 700));
        sfx.drumroll(1.25);
      });
      later(i, 4900, () => anim(i, cue, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: reduced ? 'none' : 'scale(1.15)', filter: reduced ? 'none' : 'blur(10px)' }], { duration: 400 }));
      // reveal ranked list, #1 expanded
      rows.forEach((r) => anim(i, r, [{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' }));
      later(i, 5100, () => {
        sfx.reveal(); spin = reduced ? 0 : 7; micKick = 1;
        rows.forEach((r, k) => anim(i, r, reduced ? [{ opacity: 0 }, { opacity: 1 }] : [
          { opacity: 0, transform: k === 0 ? 'scale(.7) translateY(30px)' : 'translateY(40px)', clipPath: 'inset(0 0 100% 0)' },
          { opacity: 1, transform: 'none', clipPath: 'inset(0 0 0% 0)' }], { duration: k === 0 ? 1000 : 700, delay: k === 0 ? 0 : 250 + k * 90, easing: k === 0 ? BACK : EASE }));
      });
      later(i, 6200, () => { rowsList.setAttribute('data-interactive', ''); rowsList.classList.add('ready'); });
    }

    // ---- interactive ranked list (Wrapped "top genres" accordion) ----
    const rowsList = $('.cp-list', slides[1]), nextBtn = $('.cp-top-next', slides[1]);
    let preview = null, duckT = 0;
    function stopPreview() {
      preview?.stop(); preview = null; clearTimeout(duckT);
      if (cur === 1) setBedLevel(.5);
    }
    function resetRows() {
      stopPreview();
      rowsList.removeAttribute('data-interactive'); rowsList.classList.remove('ready', 'touched');
      nextBtn.classList.remove('on');
      $$('li', rowsList).forEach((li, k) => li.classList.toggle('is-one', k === 0));
    }
    function openRow(li) {
      const rows = $$('li', rowsList);
      // FLIP the rows below/above so the size change reads as one smooth motion
      const before = rows.map((r) => r.getBoundingClientRect().top);
      rows.forEach((r) => r.classList.toggle('is-one', r === li));
      if (!reduced) rows.forEach((r, k) => {
        const dy = before[k] - r.getBoundingClientRect().top;
        if (Math.abs(dy) > 1) r.animate([{ translate: `0 ${dy}px` }, { translate: '0 0' }], { duration: 600, easing: EASE, composite: 'add' });
      });
      // preview: that carol's opening phrase, bed ducks underneath
      preview?.stop(); clearTimeout(duckT);
      const mel = PREVIEWS[(+li.dataset.n || 1) - 1];
      preview = sfx.phrase(mel.notes, mel.bpm);
      if (preview) { setBedLevel(.12); duckT = setTimeout(() => { preview = null; if (cur === 1) setBedLevel(.5); }, preview.dur * 1000 + 300); }
    }
    rowsList.addEventListener('click', (e) => {
      if (!rowsList.classList.contains('ready') || cur !== 1) return;
      if (e.target.closest('[contenteditable]')) return;           // editing text never toggles
      const li = e.target.closest('li'); if (!li) return;
      if (!rowsList.classList.contains('touched')) {
        rowsList.classList.add('touched'); nextBtn.classList.add('on');
        if (!ctx.editing) ctx.setDuration(null);
      }
      openRow(li);
    });
    nextBtn.addEventListener('click', (e) => { if (e.target.closest('[contenteditable]') || ctx.editing) return; ctx.next(); });

    // ======================================================================
    // slide 2 — karaoke toy
    // ======================================================================
    const K = (() => {
      const s = slides[2];
      const wrap = $('.cp-lyr-wrap', s), lyr = $('.cp-lyr', s), ballEl = $('.cp-ball', s), lines = $$('.cp-line', s);
      const countEl = $('.cp-count', s), heyEl = $('.cp-hey', s), resEl = $('.cp-result', s), meterI = $('.cp-meter i', s), meterN = $('.cp-meter em', s);
      const eqBars = $$('.cp-eq i', s), holdEl = $('.cp-hold', s), kEl = $('.cp-k', s);
      const sylEls = $$('.cp-syl', s);
      // flatten notes
      const notes = []; let b = 0;
      SONG.forEach((line, li) => line.forEach(([beats, midi], si) => {
        notes.push({ li, si, start: b * BEAT, dur: beats * BEAT, beats, midi, el: sylEls.find((e) => +e.dataset.l === li && +e.dataset.s === si), cx: 0, top: 0, hey: li === 3 && si === line.length - 1 });
        b += beats;
      }));
      const END = b * BEAT; // 64 beats
      // audio events
      const events = [];
      for (let k = -COUNT; k < 64; k++) { events.push({ t: k * BEAT, type: 'beat', k }); if (k >= 0) events.push({ t: (k + .5) * BEAT, type: 'off', k }); }
      notes.forEach((n) => events.push({ t: n.start, type: 'note', n }));
      events.push({ t: END, type: 'end' });
      events.sort((x, y) => x.t - y.t);

      const S = { phase: 'idle', t: -COUNT * BEAT, ev: 0, ni: -1, line: -1, held: 0, total: 0, crowd: 0, singing: false, voice: null, scrollY: 0, lastCount: null, filled: -1 };
      let lineMeta = [];

      function measure(force) {
        notes.forEach((n) => { if (!n.el?.isConnected) { n.cx = 0; n.top = 0; n.h = 0; return; } n.cx = n.el.offsetLeft + n.el.offsetWidth / 2; n.top = n.el.offsetTop; n.h = n.el.offsetHeight; });
        lineMeta = lines.map((l) => ({ top: l.offsetTop, h: l.offsetHeight }));
        if (force) scrollTo(Math.max(0, S.line), true);
      }
      function scrollTo(li, instant) {
        const m = lineMeta[li]; if (!m) return;
        const target = wrap.clientHeight * .42 - (m.top + m.h / 2);
        lyr.style.transition = instant || reduced ? 'none' : 'transform .7s cubic-bezier(.16,1,.3,1)';
        lyr.style.transform = `translate3d(0,${target}px,0)`;
        lines.forEach((l, k) => { l.classList.toggle('is-cur', k === li); l.classList.toggle('is-past', k < li); l.classList.toggle('is-next', k === li + 1); });
      }
      function reset() {
        stopVoice(); S.singing = false; kEl.classList.remove('is-singing', 'is-done');
        S.phase = 'idle'; S.t = -COUNT * BEAT; S.ev = 0; S.ni = -1; S.line = 0; S.held = 0; S.total = 0; S.crowd = 0; S.lastCount = null; S.filled = -1;
        sylEls.forEach((e) => { e.style.setProperty('--f', '0%'); e.classList.remove('sung'); });
        countEl.textContent = ''; resEl.classList.remove('on'); heyEl.classList.remove('on');
        measure(); scrollTo(0, true);
      }
      function start() { reset(); S.phase = 'count'; }
      function finish() {
        if (S.phase === 'done') return;
        S.phase = 'done'; stopVoice(); S.singing = false; kEl.classList.remove('is-singing'); kEl.classList.add('is-done');
        const pct = S.total > 0 ? Math.round(100 * S.held / S.total) : 0;
        $('.cp-r-s', s).textContent = T(pct > 55 ? 'sing.resultHigh' : pct > 12 ? 'sing.resultMid' : 'sing.resultLow').replace(/\{pct\}/g, pct);
        resEl.classList.add('on');
        anim(2, $('.cp-r-n', s), reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'scale(.4) rotate(-10deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: BACK });
        sfx.applause(2.6, 1); sfx.reveal();
        energy = 1; spin = reduced ? 0 : 6;
        later(2, 6500, () => { if (cur === 2 && S.phase === 'done' && !ctx.editing) ctx.next(); });
      }
      function startVoice() { if (S.voice || !sound.on) return; S.voice = sfx.voice(); const n = notes[Math.max(0, S.ni)]; S.voice?.freq(mtof(n.midi)); }
      function stopVoice() { S.voice?.stop(); S.voice = null; }
      const down = (e) => {
        if (e.target.closest('button,[contenteditable]') || ctx.editing || S.phase === 'done' || cur !== 2) return;
        S.singing = true; kEl.classList.add('is-singing'); startVoice(); micKick = .5;
        try { kEl.setPointerCapture(e.pointerId); } catch (_) {}
      };
      const up = () => { S.singing = false; kEl.classList.remove('is-singing'); stopVoice(); };
      kEl.addEventListener('pointerdown', down); kEl.addEventListener('pointerup', up); kEl.addEventListener('pointercancel', up);
      kEl.addEventListener('contextmenu', (e) => e.preventDefault());
      $('.cp-skip', s).addEventListener('click', () => { if (S.phase !== 'done') finish(); });
      $('.cp-again', s).addEventListener('click', () => { clearSlide(2); start(); });
      $('.cp-on', s).addEventListener('click', () => ctx.next());

      function playEvent(ev, when) {
        if (ev.type === 'beat') {
          if (ev.k < 0) { sfx.block(ev.k === -COUNT ? 1600 : 1200, when); return; }
          const bar = Math.floor(ev.k / 4), root = CHORDS[bar % 16], kb = ev.k % 4;
          sfx.kick(when, .42); sfx.bass(root - 12 + (kb % 2 ? 7 : 0), when, BEAT * .8);
          if (kb === 1 || kb === 3) sfx.snare(when, .12);
        } else if (ev.type === 'off') {
          const bar = Math.floor(ev.k / 4), root = CHORDS[bar % 16];
          sfx.sleigh(when, .1); sfx.chordStab(root + 12, when, .055);
        } else if (ev.type === 'note') {
          sfx.bell(ev.n.midi + 12, when, ev.n.dur, S.singing ? .025 : .07);
        } else if (ev.type === 'end') {
          sfx.chordStab(48 + 12, when, .12, 1.4); sfx.kick(when, .6);
        }
      }

      function frame(dt) {
        const sec = dt / 1000;
        if (S.phase === 'count' || S.phase === 'sing') {
          if (!ctx.paused) S.t += sec;
          // audio scheduling (lookahead)
          const ac = sound.on ? sound.ctx() : null;
          while (S.ev < events.length && events[S.ev].t <= S.t + .12) {
            const ev = events[S.ev++];
            if (ac && ev.t >= S.t - .06) playEvent(ev, ac.currentTime + Math.max(0, ev.t - S.t));
          }
          if (S.t < 0) {
            const c = Math.ceil(-S.t / BEAT); const label = c > 3 ? T('sing.ready') : String(c);
            if (label !== S.lastCount) { S.lastCount = label; countEl.textContent = label; countEl.classList.remove('pop'); void countEl.offsetWidth; countEl.classList.add('pop'); }
          } else if (S.phase === 'count') { S.phase = 'sing'; countEl.textContent = T('sing.go'); countEl.classList.remove('pop'); void countEl.offsetWidth; countEl.classList.add('pop'); later(2, 700, () => { countEl.textContent = ''; }); }
          // current note
          let ni = S.ni;
          while (ni + 1 < notes.length && notes[ni + 1].start <= S.t) ni++;
          if (ni !== S.ni) {
            for (let k = Math.max(0, S.filled); k < ni; k++) notes[k].el.style.setProperty('--f', '100%');
            S.filled = ni; S.ni = ni;
            const n = notes[ni];
            if (n.li !== S.line) { S.line = n.li; scrollTo(n.li); }
            if (S.voice) S.voice.freq(mtof(n.midi));
            if (n.hey) { heyEl.classList.remove('on'); void heyEl.offsetWidth; heyEl.classList.add('on'); micKick = 1; }
          }
          if (ni >= 0) {
            const n = notes[ni], p = clamp((S.t - n.start) / (n.dur * .92));
            n.el.style.setProperty('--f', (p * 100).toFixed(1) + '%');
            const active = S.t < n.start + n.dur * .95;
            if (active) { S.total += sec; if (S.singing) { S.held += sec; n.el.classList.add('sung'); } }
          }
          if (S.t >= END + BEAT * 1.5) finish();
        }
        // crowd
        S.crowd = clamp(S.crowd + (S.singing ? .32 : -.07) * sec);
        meterI.style.setProperty('--lv', S.crowd.toFixed(3));
        meterN.textContent = Math.round(S.crowd * 11);
        if (S.singing && S.crowd > .35 && sound.on && Math.random() < S.crowd * sec * 10) sfx.applause(.25, .25 + S.crowd * .4);
        // bouncing ball
        let bx = 0, by = 0;
        if (notes[0].h) {
          const lift = Math.min(70, notes[0].h * .55), bs = ballEl.offsetWidth;
          if (S.ni < 0) {
            const n = notes[0], ph = Math.abs(Math.sin(Math.PI * S.t / BEAT));
            bx = n.cx; by = n.top - bs - 4 - lift * ph;
          } else {
            const a = notes[S.ni], nb = notes[S.ni + 1];
            if (!nb || S.phase === 'done') { bx = a.cx; by = a.top - bs - 4; }
            else {
              const e = clamp((S.t - a.start) / (nb.start - a.start));
              bx = lerp(a.cx, nb.cx, e); by = lerp(a.top, nb.top, e) - bs - 4 - Math.sin(Math.PI * e) * lift * (nb.li !== a.li ? 1.4 : 1);
            }
          }
          ballEl.style.transform = `translate3d(${bx - bs / 2}px,${by}px,0)`;
        }
        // equalizer
        const tt = clock, n = notes[Math.max(0, S.ni)], peak = n ? (n.midi - 58) / 12 : .4;
        const beatPh = S.t > 0 ? (S.t / BEAT) % 1 : 1, kickEnv = Math.exp(-beatPh * 5);
        for (let k = 0; k < eqBars.length; k++) {
          const x = k / (eqBars.length - 1);
          let v = .06 + .12 * kickEnv * (1 - x) + .04 * Math.sin(tt * 3 + k);
          if (S.singing) v += (.55 * Math.exp(-Math.pow((x - peak) * 3.2, 2)) + .3 * Math.abs(Math.sin(tt * 9 + k * 1.7)) * (1 - x * .5)) * (.6 + S.crowd * .4);
          eqBars[k].style.transform = `scaleY(${clamp(v, .03, 1).toFixed(3)})`;
        }
        holdEl.style.setProperty('--lvl', S.singing ? 1 : 0);
      }
      return { notes, measure, start, reset, frame, stopVoice, S, up };
    })();

    // ======================================================================
    // slide 3 — polaroids
    // ======================================================================
    const POS_D = [[.16, .32, -9], [.42, .22, 5], [.7, .3, -4], [.24, .7, 7], [.56, .66, -6], [.84, .62, 3]];
    const POS_M = [[.27, .2, -8], [.73, .18, 6], [.3, .5, 5], [.72, .52, -6], [.32, .82, -3], [.7, .84, 7]];
    function layoutPhotos() {
      const mob = innerWidth / innerHeight < .8;
      const P = mob ? POS_M : POS_D;
      pols.forEach((p, k) => { p.style.left = (P[k][0] * 100) + '%'; p.style.top = (P[k][1] * 100) + '%'; p.style.setProperty('--r', P[k][2] + 'deg'); p.dataset.z = .4 + (k % 3) * .3; });
    }
    function enterPhotos() {
      const i = 3, s = slides[3];
      layoutPhotos();
      $$('.cp-ph-h .split-line>span', s).forEach((el, k) => rise(i, el, 200 + k * 110, 1000));
      rise(i, $('.cp-ph-k .split-line>span', s), 600);
      const flash = $('.cp-flash', s);
      pols.forEach((p) => anim(i, $('.cp-pol-in', p), [{ opacity: 0 }, { opacity: 0 }], { duration: 1, fill: 'forwards' }));
      pols.forEach((p, k) => {
        later(i, 650 + k * 700, () => { // ≤ 1.5 flashes / second
          const inner = $('.cp-pol-in', p), img = $('canvas', p);
          anim(i, inner, reduced ? [{ opacity: 0 }, { opacity: 1 }] : [
            { opacity: 0, transform: `scale(1.35) rotate(${k % 2 ? 14 : -14}deg) translateY(-30px)` },
            { opacity: 1, transform: 'scale(.97) rotate(0deg)', offset: .6 },
            { opacity: 1, transform: 'none' }], { duration: 650, easing: BACK });
          anim(i, img, [{ filter: 'brightness(2.6) saturate(0) contrast(.5) blur(2px)' }, { filter: 'brightness(1.4) saturate(.4) contrast(.8) blur(0)', offset: .35 }, { filter: 'none' }], { duration: reduced ? 900 : 2600, easing: 'ease-out' });
          if (!reduced) anim(i, flash, [{ opacity: .82 }, { opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'none' });
          sfx.shutter();
        });
      });
    }

    // ======================================================================
    // slide 4 — closing-time stat
    // ======================================================================
    function enterStat() {
      const i = 4, s = slides[4];
      rise(i, $('.cp-st-k .split-line>span', s), 100);
      const nEl = $('.cp-st-n', s);
      anim(i, nEl, reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateY(40%) scale(.7) skewX(-12deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 1100, delay: 200, easing: BACK });
      const target = parseInt(T('queue.value'), 10), raw = T('queue.value');
      nEl.textContent = isNaN(target) ? raw : '0'; let last = 0;
      if (isNaN(target)) return finishStat(i, s);
      const t0 = performance.now() + 250;
      const tick = () => {
        if (cur !== 4) return;
        const k = clamp((performance.now() - t0) / 1500), v = Math.round(target * (1 - Math.pow(1 - k, 3)));
        if (v !== last) { last = v; nEl.textContent = v; sfx.blip(420 + v * 16, .04); }
        if (k < 1) later(4, 16, tick); else nEl.textContent = raw;
      };
      later(i, 260, tick);
      finishStat(i, s);
    }
    function finishStat(i, s) {
      $$('.cp-st-l .split-line>span', s).forEach((el, k) => rise(i, el, 600 + k * 120));
      $$('.cp-st-list li', s).forEach((el, k) => anim(i, el, reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateX(-24px)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: 1100 + k * 140 }));
    }

    // ======================================================================
    // aurora moods
    // ======================================================================
    const MOODS = [
      { palette: [PAL.a, PAL.c, PAL.b, PAL.d], intensity: 1.15, speed: 1.2, scale: 1.05, spread: .28, mode: 1, focus: [0, 0] },
      { palette: [PAL.a, PAL.b, PAL.c, PAL.d], intensity: .9, speed: .9, scale: 1, spread: .25, mode: 0, focus: [.2, 0] },
      { palette: [PAL.a, PAL.d, PAL.c, PAL.b], intensity: .8, speed: 1.4, scale: 1.1, spread: .3, mode: 1, focus: [0, 0] },
      { palette: ['#ff8a3d', PAL.a, '#ffcf6b', PAL.c], intensity: .55, speed: .6, scale: 1.2, spread: .22, mode: 0, focus: [-.2, 0], bg: '#0d0712' },
      { palette: [PAL.d, PAL.a, PAL.b, PAL.c], intensity: .85, speed: 1, scale: .95, spread: .26, mode: 0, focus: [0, .05], bg: PAL.bg },
    ];

    // ======================================================================
    // lifecycle
    // ======================================================================
    return {
      enter(i, { fromChapter }) {
        cur = i;
        if (fromChapter) { sound.setBed(bed); st.ball.p.set(0, 6, -.6); }
        setBedLevel(i === 2 ? 0 : .5);
        ctx.aurora.set({ bg: PAL.bg, ...MOODS[i] });
        root.dataset.slide = i;
        if (i === 0) enterTitle();
        if (i === 1) enterTop();
        if (i === 2) { K.measure(); document.fonts?.ready.then(() => cur === 2 && K.measure(true)); K.start(); }
        if (i === 3) enterPhotos();
        if (i === 4) { enterStat(); swarmKick = 1; }
      },
      leave(i) {
        clearSlide(i);
        if (i === 1) { preview?.stop(); preview = null; clearTimeout(duckT); }
        if (i === 2) { K.up(); K.reset(); }
        if (i === 0) neonState.on = false;
      },
      frame(now, dt, i) {
        const sec = Math.min(dt, 64) / 1000; clock += sec;
        const ptr = ctx.pointer;
        if (i === 2) K.frame(dt);
        if (i === 0) glitchNeon();
        // energy
        const target = i === 2 ? (K.S.singing ? .65 + K.S.crowd * .35 : .15 + K.S.crowd * .3) : i === 0 ? .45 : .2;
        energy = lerp(energy, target, 1 - Math.exp(-sec * 3));
        if (i === 2) ctx.aurora.set({ intensity: .7 + energy * .7, speed: 1 + energy * 1.6 });
        // poses
        const P = poses(i), k = 1 - Math.exp(-sec * (reduced ? 6 : 2.6));
        for (const name of ['ball', 'mic', 'swarm']) {
          const o = st[name], t = P[name];
          o.p.lerp(tmpV.set(...t.p), k); o.s = lerp(o.s, t.s, k); o.rz = lerp(o.rz, t.rz || 0, k);
          o.obj.position.copy(o.p); o.obj.scale.setScalar(Math.max(o.s, .001)); o.obj.visible = o.s > .01;
        }
        st.cam.lerp(tmpV.set(...P.cam), k);
        camera.position.set(st.cam.x + ptr.sx * .45, st.cam.y + ptr.sy * .3, st.cam.z);
        camera.lookAt(0, st.cam.y * .5, 0);
        // disco ball
        spin = lerp(spin, 0, 1 - Math.exp(-sec * 1.2));
        discoSpin.rotation.y += sec * (reduced ? .15 : .35 + energy * 2.2 + spin * .3);
        flecks.rotation.y = discoSpin.rotation.y * 1.0; flecks.rotation.x = Math.sin(clock * .2) * .15;
        fmat.opacity = .35 + energy * .65;
        fmat.size = .12 + energy * .08;
        disco.position.y += reduced ? 0 : Math.sin(clock * 1.3) * .04;
        // mic
        micKick = lerp(micKick, 0, 1 - Math.exp(-sec * 3));
        const singing = i === 2 && K.S.singing;
        mic.rotation.set(-ptr.sy * .15 + (singing ? -.25 : 0), Math.sin(clock * .5) * .6 + ptr.sx * .4 + (reduced ? 0 : spinAcc(sec)), st.mic.rz + Math.sin(clock * 1.1) * .05);
        mic.position.y += reduced ? 0 : Math.sin(clock * 1.6) * .05 + micKick * .15 * Math.sin(clock * 18) + (singing ? Math.sin(clock * 22) * .02 : 0);
        coreMat.emissiveIntensity = lerp(coreMat.emissiveIntensity, singing ? 1.6 : (i === 2 ? .25 : 0), 1 - Math.exp(-sec * 8));
        // lights orbit
        const la = clock * (.6 + energy * 1.5);
        lA.position.set(Math.cos(la) * 3.2, 1.5 + Math.sin(la * .7), 2 + Math.sin(la) * 1.5);
        lB.position.set(Math.cos(la + Math.PI) * 3.2, -1 + Math.cos(la * .9), 2.5);
        lA.intensity = 18 + energy * 30; lB.intensity = 16 + energy * 26;
        // swarm
        swarmKick = lerp(swarmKick, 0, 1 - Math.exp(-sec * 1.5));
        floaters.forEach((m) => { const { y, k: q, kind } = m.userData; m.position.y = y + (reduced ? 0 : Math.sin(clock * .7 + q * 1.7) * .22);
          const sp = reduced ? .1 : 1 + swarmKick * 4; m.rotation.x += sec * (.25 + q * .07) * sp; m.rotation.y += sec * (kind === 'b' ? .9 : .35) * sp; m.rotation.z += sec * .15 * sp; });
        swarm.rotation.y = Math.sin(clock * .3) * .25 + ptr.sx * .3; swarm.rotation.x = -ptr.sy * .15;
        // DOM spots
        updateSpots(i);
        // polaroid parallax
        if (i === 3) pols.forEach((p) => { const z = +p.dataset.z || .5; p.style.transform = `translate(-50%,-50%) translate(${ptr.sx * 22 * z}px,${-ptr.sy * 16 * z}px) rotate(var(--r))`; });
        if (i === 4) { const n = $('.cp-st-big', slides[4]); n.style.transform = `translate(${ptr.sx * -14}px,${ptr.sy * 10}px)`; }
        if (i === 0) { const n = $('.cp-neon', slides[0]); n.style.transform = `translate(${ptr.sx * 10}px,${-ptr.sy * 6}px) rotate(${ptr.sx * -1.2}deg)`; }
        renderer.render(scene, camera);
      },
      destroy() {
        slides.forEach((_, i) => clearSlide(i));
        preview?.stop(); clearTimeout(duckT);
        K.stopVoice(); unResize();
        if (sound.bed === bed) sound.setBed(null);
        scene.traverse((o) => {
          o.geometry?.dispose?.();
          if (o.material) [].concat(o.material).forEach((m) => { m.dispose(); });
        });
        [chrome, grilleMat, velvet, fluff, discoMat].forEach((m) => m.dispose());
        texs.forEach((t) => t.dispose()); envTex.dispose(); pmrem.dispose();
        renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
        spotsEl.remove(); link.remove();
      },
    };

    // ---------- helpers bound to scene ----------
    function spinAcc(sec) { spinAcc.v = (spinAcc.v || 0) + sec * spin; return spinAcc.v; }

    var swarmKick = 0;

    function updateSpots(i) {
      const show = (i === 0 || i === 2) && !reduced;
      spotsEl.style.opacity = show ? (.35 + energy * .65).toFixed(3) : 0;
      if (!show) return;
      tmpV.copy(st.ball.p).project(camera);
      const cx = (tmpV.x * .5 + .5) * innerWidth, cy = (-tmpV.y * .5 + .5) * innerHeight;
      const r = discoSpin.rotation.y, W = innerWidth, H = innerHeight;
      spots.forEach((el, k) => {
        const a = r * (k % 2 ? 1.3 : -1) + k * 2.1;
        const x = cx + Math.cos(a) * W * (.25 + (k % 3) * .14), y = cy + H * .35 + Math.sin(a * .8 + k) * H * (.25 + (k % 2) * .15);
        el.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%) scale(${(.7 + (k % 3) * .25).toFixed(2)},${(.45 + (k % 2) * .2).toFixed(2)}) rotate(${a}rad)`;
      });
    }
  },
};

// ======================================================================
// SVG
// ======================================================================
const MIC_SVG = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5" fill="currentColor"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

// ======================================================================
// AUDIO (all synthesized)
// ======================================================================
function makeSfx(sound) {
  let nb = null;
  const A = () => (sound.on ? sound.ctx() : null);
  const noiseBuf = (ac) => {
    if (!nb) { const len = ac.sampleRate * 2 | 0; nb = ac.createBuffer(1, len, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }
    return nb;
  };
  const env = (ac, node, t, peak, att, dec) => {
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + att + dec); node.connect(g); return g;
  };
  const osc = (ac, type, f, t, dur, peak, dest, att = .004, detune = 0) => {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    env(ac, o, t, peak, att, dur).connect(dest); o.start(t); o.stop(t + att + dur + .05); return o;
  };
  const noise = (ac, t, dur, peak, ftype, freq, q, dest) => {
    const s = ac.createBufferSource(); s.buffer = noiseBuf(ac); const f = ac.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q;
    s.connect(f); env(ac, f, t, peak, .002, dur).connect(dest); s.start(t, Math.random() * 1.2); s.stop(t + dur + .05);
  };
  let lastZap = 0;
  const api = {
    noiseBuf, env, osc, noise,
    zap(v = 1) {
      const ac = A(); if (!ac) return; const t = ac.currentTime; if (t - lastZap < .035) return; lastZap = t;
      osc(ac, 'sawtooth', 100 + Math.random() * 20, t, .07, .05 * v, sound.out);
      osc(ac, 'square', 50, t, .06, .03 * v, sound.out);
      noise(ac, t, .05, .09 * v, 'bandpass', 3200, 2, sound.out);
    },
    hum() {
      const ac = A(); if (!ac) return; const t = ac.currentTime;
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 100;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
      const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.035, t + .1); g.gain.exponentialRampToValueAtTime(.0001, t + 1.8);
      o.connect(f).connect(g).connect(sound.out); o.start(t); o.stop(t + 1.9);
    },
    whoosh() { sound.whoosh?.(); },
    blip(f, dur = .06) { const ac = A(); if (!ac) return; osc(ac, 'triangle', f, ac.currentTime, dur, .07, sound.out); },
    stab(root = 57, v = .5) {
      const ac = A(); if (!ac) return; const t = ac.currentTime;
      [0, 4, 7, 12].forEach((iv) => { osc(ac, 'sawtooth', mtof(root + iv), t, .45, .03 * v * 2, sound.out, .005, -8); osc(ac, 'sawtooth', mtof(root + iv), t, .45, .03 * v * 2, sound.out, .005, 8); });
      api.kick(t, .4);
    },
    reveal() {
      const ac = A(); if (!ac) return; const t = ac.currentTime;
      [60, 64, 67, 72, 76].forEach((m, k) => osc(ac, 'triangle', mtof(m + 12), t + k * .045, 1.2, .05, sound.out));
      [48, 55, 60, 64].forEach((m) => { osc(ac, 'sawtooth', mtof(m), t, 1.4, .035, sound.out, .01, -10); osc(ac, 'sawtooth', mtof(m), t, 1.4, .035, sound.out, .01, 10); });
      noise(ac, t, 1.4, .12, 'highpass', 6000, .7, sound.out); api.kick(t, .6);
    },
    drumroll(dur = 1.2) {
      const ac = A(); if (!ac) return; const t0 = ac.currentTime; let t = 0, gap = .11;
      while (t < dur) { noise(ac, t0 + t, .08, .06 + .12 * (t / dur), 'bandpass', 1800, 1, sound.out); t += gap; gap = Math.max(.03, gap * .9); }
    },
    kick(t, peak = .5, dest = sound.out) {
      const ac = A(); if (!ac) return; const o = ac.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .16);
      env(ac, o, t, peak, .002, .3).connect(dest); o.start(t); o.stop(t + .4);
    },
    snare(t, peak = .14, dest = sound.out) { const ac = A(); if (!ac) return; noise(ac, t, .14, peak, 'bandpass', 1700, .8, dest); osc(ac, 'triangle', 190, t, .08, peak * .4, dest); },
    hat(t, peak = .05, dest = sound.out) { const ac = A(); if (!ac) return; noise(ac, t, .045, peak, 'highpass', 8000, .7, dest); },
    sleigh(t, peak = .08) {
      const ac = A(); if (!ac) return; noise(ac, t, .09, peak, 'bandpass', 7500, 3, sound.out);
      osc(ac, 'sine', 5200 + Math.random() * 600, t, .08, peak * .15, sound.out);
    },
    block(f, t) { const ac = A(); if (!ac) return; osc(ac, 'sine', f, t, .07, .2, sound.out); osc(ac, 'square', f * 1.5, t, .03, .03, sound.out); },
    bass(m, t, dur, dest = sound.out, peak = .16) {
      const ac = A(); if (!ac) return; const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(mtof(m), t);
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + dur); f.Q.value = 6;
      o.connect(f); env(ac, f, t, peak, .005, dur).connect(dest); o.start(t); o.stop(t + dur + .05);
    },
    chordStab(root, t, peak = .05, dur = .16, dest = sound.out) {
      const ac = A(); if (!ac) return;
      [0, 4, 7].forEach((iv) => osc(ac, 'square', mtof(root + iv), t, dur, peak * .5, dest, .003));
    },
    bell(m, t, dur, peak = .07) {
      const ac = A(); if (!ac) return;
      osc(ac, 'triangle', mtof(m), t, Math.min(1, dur * 1.2), peak, sound.out);
      osc(ac, 'sine', mtof(m) * 2.01, t, .25, peak * .4, sound.out);
    },
    shutter() {
      const ac = A(); if (!ac) return; const t = ac.currentTime;
      noise(ac, t, .025, .3, 'highpass', 3000, .7, sound.out); noise(ac, t + .07, .04, .22, 'bandpass', 2200, 1, sound.out);
      const o = ac.createOscillator(); o.frequency.setValueAtTime(2400, t + .1); o.frequency.exponentialRampToValueAtTime(5200, t + .5);
      env(ac, o, t + .1, .02, .05, .4).connect(sound.out); o.start(t + .1); o.stop(t + .6);
    },
    applause(dur = 2, dens = 1) {
      const ac = A(); if (!ac) return; const t0 = ac.currentTime, n = Math.round(80 * dur * dens);
      for (let k = 0; k < n; k++) {
        const t = t0 + Math.pow(Math.random(), 1.4) * dur;
        noise(ac, t, .025 + Math.random() * .03, (.04 + Math.random() * .07) * (1 - (t - t0) / dur * .6), 'bandpass', 900 + Math.random() * 1800, 1.4, sound.out);
      }
      noise(ac, t0, dur * .8, .03 * dens, 'lowpass', 900, .5, sound.out); // crowd roar
    },
    phrase(notes, bpm) { // sung preview: same formant voice, articulated per note, with a soft bell doubling
      const ac = A(); if (!ac) return null; const t0 = ac.currentTime + .04, spb = 60 / bpm;
      const o1 = ac.createOscillator(), o2 = ac.createOscillator(); o1.type = 'sawtooth'; o2.type = 'sawtooth'; o2.detune.value = 9;
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 5.4; lg.gain.value = 4; lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
      const mix = ac.createGain(); mix.gain.value = .5; o1.connect(mix); o2.connect(mix);
      const art = ac.createGain(); art.gain.setValueAtTime(0, t0);
      const out = ac.createGain(); out.gain.setValueAtTime(0, ac.currentTime); out.gain.linearRampToValueAtTime(1, t0 + .08);
      [[750, 7, 1], [1150, 9, .6], [2600, 10, .25]].forEach(([f, q, g]) => { const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const gg = ac.createGain(); gg.gain.value = g * 2.2; mix.connect(b).connect(gg).connect(art); });
      art.connect(out); out.connect(sound.out);
      let t = t0;
      notes.forEach(([m, beats]) => {
        const d = beats * spb, f = mtof(m);
        o1.frequency.setTargetAtTime(f, t, .015); o2.frequency.setTargetAtTime(f, t, .015);
        art.gain.setTargetAtTime(.2, t, .015); art.gain.setTargetAtTime(.13, t + d * .5, .08); art.gain.setTargetAtTime(.02, t + d * .88, .02);
        osc(ac, 'triangle', mtof(m + 12), t, Math.min(.8, d * 1.4), .03, out);
        t += d;
      });
      art.gain.setTargetAtTime(0, t, .06);
      const end = t + .4; [o1, o2, lfo].forEach((o) => { o.start(t0); o.stop(end); });
      let done = false;
      setTimeout(() => { if (!done) out.disconnect(); }, (end - ac.currentTime) * 1000 + 300);
      return {
        dur: t - t0,
        stop() { if (done) return; done = true; const n = ac.currentTime; out.gain.cancelScheduledValues(n); out.gain.setValueAtTime(out.gain.value, n); out.gain.linearRampToValueAtTime(0, n + .22);
          [o1, o2, lfo].forEach((o) => { try { o.stop(n + .3); } catch (_) {} }); setTimeout(() => out.disconnect(), 600); },
      };
    },
    voice() {
      const ac = A(); if (!ac) return null; const t = ac.currentTime;
      const o1 = ac.createOscillator(), o2 = ac.createOscillator(); o1.type = 'sawtooth'; o2.type = 'sawtooth'; o2.detune.value = 9;
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 5.6; lg.gain.value = 5; lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
      const mix = ac.createGain(); mix.gain.value = .5; o1.connect(mix); o2.connect(mix);
      const out = ac.createGain(); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(.22, t + .06);
      [[750, 7, 1], [1150, 9, .6], [2600, 10, .25]].forEach(([f, q, g]) => { const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const gg = ac.createGain(); gg.gain.value = g * 2.2; mix.connect(b).connect(gg).connect(out); });
      out.connect(sound.out); [o1, o2, lfo].forEach((o) => o.start(t));
      return {
        freq(f) { const n = ac.currentTime; o1.frequency.setTargetAtTime(f, n, .025); o2.frequency.setTargetAtTime(f, n, .025); },
        stop() { const n = ac.currentTime; out.gain.cancelScheduledValues(n); out.gain.setTargetAtTime(0, n, .05); [o1, o2, lfo].forEach((o) => o.stop(n + .4)); setTimeout(() => out.disconnect(), 600); },
      };
    },
  };
  return api;
}

// synthwave / disco bed: four-on-the-floor, octave bass, side-chained pad, arp. Am – F – C – G
function startBed(ac, out, state, sfx) {
  const bus = ac.createGain(); bus.gain.value = 0; bus.gain.setTargetAtTime(state.level, ac.currentTime, .6); bus.connect(out);
  state.gain = bus;
  const spb = 60 / 116, s16 = spb / 4;
  const prog = [[45, [57, 60, 64]], [41, [57, 60, 65]], [48, [55, 60, 64]], [43, [55, 59, 62]]];
  let step = 0, next = ac.currentTime + .1;
  const env = sfx.env, osc = sfx.osc;
  const kick = (t) => { const o = ac.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + .15); env(ac, o, t, .38, .002, .28).connect(bus); o.start(t); o.stop(t + .35); };
  const sched = (st, t) => {
    const bar = Math.floor(st / 16) % 4, s = st % 16, [root, chord] = prog[bar];
    if (s % 4 === 0) kick(t);
    if (s % 4 === 2) sfx.noise(ac, t, .04, .035, 'highpass', 8500, .7, bus);
    if (s === 4 || s === 12) sfx.noise(ac, t, .16, .07, 'bandpass', 1500, .8, bus);
    if (s % 2 === 0) { // octave disco bass
      const m = root + (s % 4 === 2 ? 12 : 0), o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m);
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.Q.value = 4; o.connect(f);
      env(ac, f, t, .11, .004, s16 * 1.6).connect(bus); o.start(t); o.stop(t + s16 * 2);
    }
    if (s % 2 === 1 || s % 3 === 0) { // sparkly arp
      const m = chord[(st >> 1) % 3] + 12 + (s > 8 ? 12 : 0); osc(ac, 'triangle', mtof(m), t, s16 * 1.4, .018, bus);
    }
    if (s === 0) { // side-chained pad
      const pg = ac.createGain(); pg.gain.value = 0; const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300; lp.connect(pg); pg.connect(bus);
      const len = spb * 4;
      chord.forEach((m) => [-9, 9].forEach((dt) => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = dt; o.connect(lp); o.start(t); o.stop(t + len + .1); }));
      for (let b = 0; b < 4; b++) { const bt = t + b * spb; pg.gain.setValueAtTime(.004, bt); pg.gain.linearRampToValueAtTime(.022, bt + spb * .6); }
      pg.gain.setValueAtTime(.022, t + len - .02); pg.gain.linearRampToValueAtTime(0, t + len + .05);
    }
  };
  const id = setInterval(() => { while (next < ac.currentTime + .2) { sched(step, next); next += s16; step++; } }, 30);
  return () => { clearInterval(id); bus.gain.setTargetAtTime(0, ac.currentTime, .15); if (state.gain === bus) state.gain = null; setTimeout(() => bus.disconnect(), 900); };
}

// ======================================================================
// PROCEDURAL POLAROIDS (canvas)
// ======================================================================
function drawPhoto(kind, seed, stamp) {
  const c = document.createElement('canvas'); const W = 360, H = 360; c.width = W; c.height = H;
  const g = c.getContext('2d'); let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  SCENES[kind](g, W, H, r, c);
  finishPhoto(g, W, H, r, stamp);
  return c;
}
const circle = (g, x, y, rad, fill) => { g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); };
const SCENES = {
  singer(g, W, H, r) {
    let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#4a0d22'); gr.addColorStop(1, '#14040b'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 60; k++) { // palm-leaf wallpaper
      g.save(); g.translate(r() * W, r() * H); g.rotate(r() * 6.3); g.fillStyle = `rgba(${150 + r() * 60},${20 + r() * 30},${55 + r() * 30},${.25 + r() * .3})`;
      g.beginPath(); g.ellipse(0, 0, 30 + r() * 16, 8, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.moveTo(-30, 0); g.lineTo(30, 0); g.stroke(); g.restore();
    }
    g.globalCompositeOperation = 'screen';
    gr = g.createRadialGradient(W * .5, H * .3, 10, W * .5, H * .4, W * .6); gr.addColorStop(0, 'rgba(255,210,170,.55)'); gr.addColorStop(1, 'rgba(255,120,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = '#2a2a33'; g.lineWidth = 6; g.beginPath(); g.moveTo(W * .86, H * .18); g.lineTo(W * .97, H); g.stroke(); // stand
    // body
    gr = g.createLinearGradient(W * .3, H * .6, W * .7, H); gr.addColorStop(0, '#f7ecd8'); gr.addColorStop(1, '#bfa98a'); g.fillStyle = gr;
    g.beginPath(); g.moveTo(W * .2, H); g.quadraticCurveTo(W * .24, H * .64, W * .5, H * .62); g.quadraticCurveTo(W * .78, H * .64, W * .82, H); g.fill();
    // hair back
    circle(g, W * .51, H * .45, W * .15, '#e6bd6e');
    g.fillStyle = '#d9a95a'; g.fillRect(W * .37, H * .45, W * .28, H * .2);
    // head
    circle(g, W * .5, H * .46, W * .11, '#f4c9a8');
    g.fillStyle = '#e6bd6e'; g.beginPath(); g.ellipse(W * .5, H * .37, W * .125, W * .07, -.1, Math.PI, 0); g.fill();
    // closed eyes, open mouth (belting)
    g.strokeStyle = '#3a1f18'; g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath(); g.arc(W * .465, H * .45, 7, .2, Math.PI - .2); g.stroke(); g.beginPath(); g.arc(W * .545, H * .45, 7, .2, Math.PI - .2); g.stroke();
    g.fillStyle = '#5a1420'; g.beginPath(); g.ellipse(W * .505, H * .51, 9, 12, 0, 0, 7); g.fill();
    // arm + mic
    g.strokeStyle = '#efe1c9'; g.lineWidth = 30; g.beginPath(); g.moveTo(W * .33, H * .7); g.quadraticCurveTo(W * .26, H * .6, W * .38, H * .53); g.stroke();
    circle(g, W * .39, H * .53, 12, '#f4c9a8');
    g.strokeStyle = '#1b1b22'; g.lineWidth = 9; g.beginPath(); g.moveTo(W * .37, H * .58); g.lineTo(W * .44, H * .52); g.stroke();
    circle(g, W * .455, H * .505, 11, '#2b2b35'); circle(g, W * .45, H * .5, 4, 'rgba(255,255,255,.6)');
    // santa pom on hat
    g.fillStyle = '#c81236'; g.beginPath(); g.moveTo(W * .38, H * .36); g.quadraticCurveTo(W * .55, H * .12, W * .7, H * .28); g.lineTo(W * .62, H * .36); g.fill();
    g.fillStyle = '#f5f0e8'; g.fillRect(W * .37, H * .34, W * .27, 12); circle(g, W * .71, H * .29, 10, '#f5f0e8');
  },
  crowd(g, W, H, r) {
    let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2a0b3a'); gr.addColorStop(1, '#0c0410'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'screen'; // stage lights
    [['rgba(255,47,208,.45)', .2], ['rgba(61,242,255,.35)', .55], ['rgba(255,200,120,.45)', .85]].forEach(([c, x]) => {
      g.fillStyle = c; g.beginPath(); g.moveTo(W * x - 8, 0); g.lineTo(W * x + 8, 0); g.lineTo(W * x + 90, H * .8); g.lineTo(W * x - 90, H * .8); g.fill();
      gr = g.createRadialGradient(W * x, 4, 0, W * x, 4, 40); gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(W * x - 40, 0, 80, 44);
    });
    g.globalCompositeOperation = 'source-over';
    for (let k = 0; k < 40; k++) circle(g, r() * W, r() * H * .5, 1 + r() * 2, 'rgba(255,255,255,.6)');
    for (let row = 0; row < 2; row++) for (let k = 0; k < 8; k++) { // crowd silhouettes, hands up
      const x = (k + (row ? .5 : 0)) * W / 7 - 10 + r() * 10, y = H * (row ? .86 : .74) + r() * 10, rad = row ? 30 : 24;
      const col = row ? '#07030a' : '#1a0c1f';
      if (r() < .6) { g.strokeStyle = col; g.lineWidth = row ? 11 : 9; g.lineCap = 'round'; const side = r() < .5 ? -1 : 1;
        g.beginPath(); g.moveTo(x + side * rad * .6, y + rad * .6); g.lineTo(x + side * rad * (1 + r() * .6), y - rad * (1.6 + r())); g.stroke(); }
      circle(g, x, y, rad * .7, col); g.fillStyle = col; g.beginPath(); g.ellipse(x, y + rad * 2, rad * 1.3, rad * 1.5, 0, 0, 7); g.fill();
    }
    [[.3, .6], [.68, .56]].forEach(([x, y]) => { g.fillStyle = '#cfe8ff'; g.shadowColor = '#9fd0ff'; g.shadowBlur = 14; g.fillRect(W * x, H * y, 14, 24); g.shadowBlur = 0; }); // phones up
  },
  selfie(g, W, H, r) {
    g.fillStyle = '#1b0f16'; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 34; k++) circle(g, r() * W, r() * H * .6, 8 + r() * 34, `rgba(${200 + r() * 55},${90 + r() * 120},${80 + r() * 100},${.1 + r() * .2})`);
    const ppl = [[.24, .6, .14, '#f1c9a5', '#3a2418', '#2a4dd6', 1], [.52, .5, .155, '#8d5a3b', '#120c0a', '#ff2fd0', 0], [.8, .62, .135, '#e0ae86', '#b5462a', '#2fb39a', 2]];
    ppl.forEach(([x, y, rad, skin, hair, shirt, eyes], k) => {
      const X = W * x, Y = H * y, R = W * rad;
      g.fillStyle = shirt; g.beginPath(); g.ellipse(X, Y + R * 2.1, R * 1.5, R * 1.2, 0, 0, 7); g.fill();
      circle(g, X, Y - R * .15, R * 1.08, hair);
      circle(g, X, Y, R, skin);
      const gr = g.createRadialGradient(X - R * .3, Y - R * .3, 2, X, Y, R); gr.addColorStop(0, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(X - R, Y - R, R * 2, R * 2);
      g.strokeStyle = '#2a1a14'; g.lineWidth = 3; g.lineCap = 'round';
      if (eyes === 2) { g.beginPath(); g.moveTo(X - R * .45, Y - R * .1); g.lineTo(X - R * .15, Y - R * .1); g.moveTo(X + R * .15, Y - R * .1); g.lineTo(X + R * .45, Y - R * .1); g.stroke(); } // the blinker
      else { [-.3, .3].forEach((dx) => { circle(g, X + R * dx, Y - R * .1, R * .09, '#1a100c'); circle(g, X + R * dx + 2, Y - R * .14, R * .03, '#fff'); }); }
      g.beginPath(); g.arc(X, Y + R * .2, R * .4, .25, Math.PI - .25); g.stroke();
      if (k === 1) { // santa hat
        g.fillStyle = '#d0123a'; g.beginPath(); g.moveTo(X - R * .95, Y - R * .55); g.quadraticCurveTo(X, Y - R * 2.4, X + R * 1.3, Y - R * 1.5); g.lineTo(X + R * .95, Y - R * .55); g.fill();
        g.fillStyle = '#f4efe6'; g.fillRect(X - R * 1.05, Y - R * .75, R * 2.1, R * .32); circle(g, X + R * 1.35, Y - R * 1.5, R * .22, '#f4efe6');
      }
    });
    g.strokeStyle = '#e8b48e'; g.lineWidth = 26; g.lineCap = 'round'; g.beginPath(); g.moveTo(-10, H * 1.05); g.lineTo(W * .1, H * .78); g.stroke();
  },
  drinks(g, W, H, r) {
    let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0a2226'); gr.addColorStop(1, '#071014'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 22; k++) circle(g, r() * W, r() * H * .5, 6 + r() * 20, `rgba(255,${150 + r() * 80},${90 + r() * 60},${.08 + r() * .15})`);
    g.save(); g.shadowColor = '#ff2fd0'; g.shadowBlur = 24; g.strokeStyle = '#ffd1f3'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(W * .12, H * .22); g.bezierCurveTo(W * .2, H * .05, W * .3, H * .35, W * .38, H * .18); g.bezierCurveTo(W * .44, H * .06, W * .52, H * .3, W * .6, H * .16); g.stroke();
    g.shadowColor = '#3df2ff'; g.strokeStyle = '#d8fdff'; g.beginPath(); g.arc(W * .82, H * .2, 26, 0, 7); g.stroke(); g.restore();
    gr = g.createLinearGradient(0, H * .66, 0, H); gr.addColorStop(0, '#8a5630'); gr.addColorStop(.08, '#d39a60'); gr.addColorStop(.1, '#6b3f22'); gr.addColorStop(1, '#2c170b'); g.fillStyle = gr; g.fillRect(0, H * .66, W, H * .34);
    // coupe
    const cx = W * .33; g.fillStyle = 'rgba(255,70,150,.85)'; g.beginPath(); g.moveTo(cx - 58, H * .4); g.quadraticCurveTo(cx, H * .58, cx + 58, H * .4); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(cx - 62, H * .37); g.quadraticCurveTo(cx, H * .62, cx + 62, H * .37); g.stroke();
    g.beginPath(); g.moveTo(cx, H * .52); g.lineTo(cx, H * .7); g.stroke(); g.beginPath(); g.ellipse(cx, H * .7, 26, 5, 0, 0, 7); g.stroke();
    circle(g, cx + 40, H * .38, 12, '#ffe44d'); circle(g, cx + 40, H * .38, 8, '#fff6a6');
    // highball
    const hx = W * .66; gr = g.createLinearGradient(0, H * .35, 0, H * .72); gr.addColorStop(0, 'rgba(61,242,255,.75)'); gr.addColorStop(1, 'rgba(61,91,255,.95)'); g.fillStyle = gr; g.fillRect(hx - 34, H * .38, 68, H * .33);
    for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(255,255,255,.35)'; g.save(); g.translate(hx - 14 + (k % 2) * 24, H * .44 + k * 22); g.rotate(r()); g.fillRect(-11, -11, 22, 22); g.restore(); }
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2.5; g.strokeRect(hx - 36, H * .3, 72, H * .42);
    g.strokeStyle = '#ff2fd0'; g.lineWidth = 6; g.beginPath(); g.moveTo(hx + 12, H * .7); g.lineTo(hx + 30, H * .16); g.stroke();
  },
  night(g, W, H, r, c) {
    let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#050a1f'); gr.addColorStop(1, '#22122e'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    let x = -10; while (x < W) { const bw = 40 + r() * 60, bh = H * (.3 + r() * .4); g.fillStyle = '#0b0b18'; g.fillRect(x, H * .7 - bh, bw, bh);
      for (let wy = H * .7 - bh + 8; wy < H * .66; wy += 14) for (let wx = x + 6; wx < x + bw - 8; wx += 12) if (r() < .35) { g.fillStyle = `rgba(255,${190 + r() * 50},${100 + r() * 60},.85)`; g.fillRect(wx, wy, 6, 8); }
      x += bw + 4; }
    g.fillStyle = '#14101e'; g.fillRect(0, H * .7, W, H * .3);
    for (let k = 0; k < 9; k++) { const lx = r() * W, ly = H * (.35 + r() * .3); gr = g.createRadialGradient(lx, ly, 0, lx, ly, 30); gr.addColorStop(0, 'rgba(255,180,90,.9)'); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(lx - 30, ly - 30, 60, 60);
      g.fillStyle = 'rgba(255,160,70,.25)'; g.fillRect(lx - 3, H * .72, 6, H * .28); }
    g.globalAlpha = .22; for (let k = 1; k < 5; k++) g.drawImage(c, k * 5, k * 1.5); g.globalAlpha = 1; // handheld smear
  },
  disco(g, W, H, r) {
    g.fillStyle = '#0b0618'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'screen';
    ['rgba(255,47,208,.35)', 'rgba(61,242,255,.3)', 'rgba(155,92,255,.35)', 'rgba(255,255,255,.18)'].forEach((c, k) => {
      g.fillStyle = c; g.beginPath(); g.moveTo(W * .5, H * .45); const a = -2.6 + k * 1.4 + r() * .4; g.lineTo(W * .5 + Math.cos(a) * W, H * .45 + Math.sin(a) * W); g.lineTo(W * .5 + Math.cos(a + .25) * W, H * .45 + Math.sin(a + .25) * W); g.fill();
    });
    g.globalCompositeOperation = 'source-over';
    const R = W * .27, X = W * .5, Y = H * .45;
    g.strokeStyle = '#777'; g.lineWidth = 2; g.beginPath(); g.moveTo(X, 0); g.lineTo(X, Y - R); g.stroke();
    g.save(); g.beginPath(); g.arc(X, Y, R, 0, 7); g.clip();
    for (let ty = Y - R; ty < Y + R; ty += 12) for (let tx = X - R; tx < X + R; tx += 12) {
      const v = r(); g.fillStyle = v > .93 ? '#ff7be6' : v > .87 ? '#9ff9ff' : `rgb(${120 + v * 135 | 0},${120 + v * 135 | 0},${140 + v * 115 | 0})`; g.fillRect(tx, ty, 11, 11);
    }
    const gr = g.createRadialGradient(X - R * .3, Y - R * .3, R * .1, X, Y, R); gr.addColorStop(0, 'rgba(255,255,255,.2)'); gr.addColorStop(.7, 'rgba(0,0,0,.1)'); gr.addColorStop(1, 'rgba(0,0,0,.75)'); g.fillStyle = gr; g.fillRect(X - R, Y - R, R * 2, R * 2);
    g.restore();
    const star = (sx, sy, sz) => { g.save(); g.translate(sx, sy); g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 12; g.beginPath(); for (let k = 0; k < 8; k++) { const rr = k % 2 ? sz * .18 : sz; const a = k * Math.PI / 4; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.fill(); g.restore(); };
    star(X - R * .45, Y - R * .4, 22); star(X + R * .5, Y + R * .1, 14); star(W * .15, H * .8, 10); star(W * .85, H * .75, 12);
  },
};
function finishPhoto(g, W, H, r, stamp) {
  g.globalCompositeOperation = 'screen';
  let gr = g.createRadialGradient(W * .5, H * .42, 0, W * .5, H * .42, W * .7); gr.addColorStop(0, 'rgba(255,246,230,.28)'); gr.addColorStop(1, 'rgba(255,246,230,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'multiply';
  gr = g.createRadialGradient(W * .5, H * .5, W * .3, W * .5, H * .5, W * .78); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(40,14,20,1)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(255,150,70,.35)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  const id = g.getImageData(0, 0, W, H), d = id.data;
  for (let k = 0; k < d.length; k += 4) { const n = (Math.random() - .5) * 26; d[k] += n; d[k + 1] += n; d[k + 2] += n; }
  g.putImageData(id, 0, 0);
  g.font = '700 15px "Space Mono", monospace'; g.fillStyle = '#ff9a3a'; g.shadowColor = '#ff5a00'; g.shadowBlur = 6; g.textAlign = 'right';
  g.fillText(stamp, W - 14, H - 14); g.shadowBlur = 0;
}
