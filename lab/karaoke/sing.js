// site/lab/karaoke/sing.js — "Just sing": 3 steps.
// 1 Record ~10 s of anything (optional one-line title)  2 Play refuses, send  3 Hear it once, badly tuned. Done.
import { badTuning, capture, voice, renderVoice, takes, peaksOf, hashStr } from './voice.js';
import { PAL, EASE, BACK, clamp, lerp, esc, ICON_PLAY, makeT, addCss, lifecycle, audioKit, drawStrip, reveal, sceneOrNull } from './kit.js';

export const copy = {
  'kicker': 'Karaoke. Camping. Late.',
  'title': 'Sing.',
  'sub': 'Anything. Ten seconds.',
  'field': 'What are you singing? (optional)',
  'rec': 'Record',
  'stop': 'Stop',
  'go': 'Go',
  'live': 'Rec',
  'asking': 'Allow the mic.',
  'nomic.title': 'No mic.',
  'nomic.sub': 'Hold and hum. Higher up, higher note.',
  'nomic.hum': 'Hold',
  'nomic.done': 'Done',
  'nomic.skip': 'Skip',
  'done.title': 'Recorded.',
  'done.play': 'Play it back',
  'done.refuse': 'No take-backs.',
  'done.sealed': 'Sealed.',
  'done.send': 'Send',
  'back.title': 'This is how it’ll sound.',
  'skip.title': 'Sing on the night, then.',
  'end.done': 'Done',
  'end.note': 'Your take stays on this device for now.',
};

const MAX = 10, MIN = 3, BARS = 56;

export default async function mount(el, opts = {}) {
  const { onDone = () => {}, sound = null } = opts;
  const reduced = opts.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T = makeT(copy, opts), H = (k) => esc(T(k));
  const rmCss = await addCss('./booth.css');
  const L = lifecycle(), A = audioKit(sound);
  let dead = false;

  const root = document.createElement('div');
  root.className = 'kb kb--sing'; root.setAttribute('data-interactive', '');
  root.innerHTML = `
    <div class="kb-gl" aria-hidden="true"></div>
    <div class="kb-top"><span class="t-kicker">${H('kicker')}</span><span class="kb-onair t-kicker" aria-hidden="true"><i></i>${H('live')}</span></div>
    <section class="kb-step" data-step="sing">
      <h1 class="kb-h" data-r data-el="h"></h1>
      <p class="kb-sub" data-r data-el="sub"></p>
      <label class="kb-field kb-field--s" data-r><span class="kb-vh">${H('field')}</span>
        <input class="kb-input kb-input--s" type="text" maxlength="60" autocomplete="off" placeholder="${H('field')}"></label>
      <div class="kb-strip" data-r><canvas data-el="recStrip"></canvas><span class="kb-time t-kicker" data-el="time"></span></div>
      <div class="kb-row kb-row--rec" data-r>
        <div class="kb-recwrap">
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="kb-ring-bg" cx="50" cy="50" r="47"/><circle class="kb-ring" cx="50" cy="50" r="47" pathLength="1" data-el="ring"/></svg>
          <button class="kb-recbtn" type="button" data-el="recBtn"><span data-el="recLbl"></span></button>
        </div>
        <div class="kb-recside">
          <button class="kb-link" type="button" data-act="humdone" data-el="humDone" hidden>${H('nomic.done')}</button>
          <button class="kb-link" type="button" data-act="skip" data-el="skip" hidden>${H('nomic.skip')}</button>
        </div>
      </div>
    </section>
    <section class="kb-step" data-step="done">
      <p class="kb-song" data-r></p>
      <h1 class="kb-h" data-r>${H('done.title')}</h1>
      <div class="kb-strip kb-strip--seal" data-r data-el="sealStrip"><canvas data-el="doneStrip"></canvas><b class="kb-seal" aria-hidden="true"><span>${H('done.sealed')}</span><span>${H('done.sealed')}</span><span>${H('done.sealed')}</span></b></div>
      <div class="kb-row" data-r>
        <button class="kb-btn kb-playback" type="button" data-act="playback" data-el="pbBtn">${ICON_PLAY}<span class="kb-lbl" data-el="pbLbl">${H('done.play')}</span></button>
        <button class="kb-btn kb-pri" type="button" data-act="send">${H('done.send')}</button>
      </div>
    </section>
    <section class="kb-step" data-step="back">
      <p class="kb-song" data-r></p>
      <h1 class="kb-h kb-h--m" data-r data-el="backH"></h1>
      <div class="kb-strip" data-r data-el="backWrap"><canvas data-el="backStrip"></canvas></div>
      <div class="kb-row" data-r><button class="kb-btn kb-pri" type="button" data-act="finish">${H('end.done')}</button></div>
      <p class="kb-foot" data-r data-el="note">${H('end.note')}</p>
    </section>
    <div class="kb-count" aria-live="assertive" data-el="count"></div>`;
  el.appendChild(root);
  const E = {}; root.querySelectorAll('[data-el]').forEach((n) => (E[n.dataset.el] = n));
  const input = root.querySelector('.kb-input');
  L.on(input, 'keydown', (e) => e.stopPropagation());

  const S = { step: null, mode: 'mic', phase: 'idle', pcm: null, sr: 48000, cap: null, t0: 0, el: 0, peaks: new Float32Array(BARS), lastIdx: -1, lastT: 0,
    voice: null, events: [], humOn: false, refused: 0, players: [], playing: null, meter: null, take: null, started: false, running: false, asked: false };
  let scene = null;

  const sfx = {
    tick: () => A.blip(880, { dur: .08, gain: .12 }), go: () => A.blip(1320, { dur: .3, gain: .14 }),
    nope: () => { A.blip(155, { type: 'square', dur: .11, gain: .07 }); A.blip(116, { type: 'square', dur: .24, gain: .07, when: .13 }); },
  };
  const rms = (an) => { const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return Math.sqrt(s / d.length); };
  const fmt = (s) => '0:' + String(Math.max(0, Math.ceil(s))).padStart(2, '0');
  const song = () => input.value.trim().slice(0, 60);

  function go(step) {
    const prev = root.querySelector('.kb-step.is-on'), next = root.querySelector(`[data-step="${step}"]`);
    S.step = step; scene?.set(step);
    if (prev && prev !== next) prev.classList.remove('is-on');
    next.classList.add('is-on'); next.scrollTop = 0; reveal(next, reduced);
    const s = song(); root.querySelectorAll('.kb-song').forEach((p) => { p.textContent = s ? '“' + s + '”' : ''; p.hidden = !s; });
  }

  // ---------------- step 1: sing
  function setPhase(p) {
    S.phase = p; const hum = S.mode === 'hum';
    E.h.textContent = p === 'asking' ? T('asking') : hum ? T('nomic.title') : T('title');
    E.sub.textContent = p === 'asking' ? '' : hum ? T('nomic.sub') : T('sub');
    E.recLbl.textContent = hum ? T('nomic.hum') : p === 'rec' ? T('stop') : T('rec');
    E.recBtn.setAttribute('aria-label', E.recLbl.textContent);
    E.recBtn.disabled = p === 'asking' || p === 'count' || p === 'render';
    E.skip.hidden = !hum || p === 'rec' || p === 'render';
    E.humDone.hidden = !(hum && p === 'rec');
    root.classList.toggle('is-rec', p === 'rec'); root.classList.toggle('is-hum', hum);
    if (p !== 'rec') { E.ring.style.strokeDashoffset = 1; E.time.textContent = p === 'ready' ? fmt(MAX) : ''; }
  }
  // The mic is requested on the first tap of Record (one tap: permission, count-in, record).
  async function ensureMic() {
    if (S.cap || S.mode === 'hum') return !!S.cap;
    setPhase('asking');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no mic api');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
      if (dead) { stream.getTracks().forEach((t) => t.stop()); return false; }
      S.cap = await capture(A.AC(), stream); S.mode = 'mic';
    } catch { S.mode = 'hum'; }
    setPhase('ready'); return !!S.cap;
  }
  function showCount(txt) {
    E.count.textContent = txt;
    E.count.animate(reduced ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0, transform: 'scale(1.35)' }, { opacity: 1, transform: 'scale(1)', offset: .25 }, { opacity: 0, transform: 'scale(.92)' }], { duration: 690, easing: EASE, fill: 'forwards' });
  }
  async function record() {
    A.AC().resume?.();
    if (!(await ensureMic())) return; // fell back to hum: the same button now hums
    setPhase('count');
    [3, 2, 1].forEach((v, i) => L.later(i * 650, () => { showCount(String(v)); sfx.tick(); }));
    L.later(1950, () => { showCount(T('go')); sfx.go(); S.peaks.fill(0); S.lastIdx = -1; S.t0 = performance.now(); S.el = 0; S.cap.begin(); setPhase('rec'); });
  }
  function finishRec() {
    if (S.phase !== 'rec' || S.mode !== 'mic') return;
    S.pcm = S.cap.end(); S.sr = A.AC().sampleRate; S.cap.close(); S.cap = null; toDone();
  }
  const midiAt = (y) => { const r = root.getBoundingClientRect(), v = 1 - clamp((y - r.top) / r.height), idx = Math.round(v * 10); return 55 + 12 * Math.floor(idx / 5) + [0, 2, 4, 7, 9][idx % 5]; };
  function humDown(e) {
    if (S.mode !== 'hum' || dead) return;
    if (S.phase === 'ready') { A.want(); S.voice = voice(A.AC(), A.OUT(), 3); S.events = []; S.t0 = performance.now(); S.el = 0; S.peaks.fill(0); S.lastIdx = -1; setPhase('rec'); }
    if (S.phase !== 'rec') return;
    try { E.recBtn.setPointerCapture(e.pointerId); } catch { /* fine */ }
    const t = (performance.now() - S.t0) / 1000, m = midiAt(e.clientY), vw = 'aoua'[S.events.length % 4];
    S.events.push({ t, on: true, midi: m, vowel: vw, level: 1 });
    const ac = A.AC(); S.voice.note(m, ac.currentTime, vw); S.voice.gate(true, ac.currentTime); S.humOn = true;
  }
  function humMove(e) {
    if (!S.humOn) return; const m = midiAt(e.clientY), last = [...S.events].reverse().find((x) => x.midi != null);
    if (last && last.midi === m) return;
    S.events.push({ t: (performance.now() - S.t0) / 1000, on: true, midi: m, vowel: last?.vowel, level: 1 });
    S.voice.note(m, A.AC().currentTime, last?.vowel);
  }
  function humUp() { if (!S.humOn) return; S.humOn = false; S.events.push({ t: (performance.now() - S.t0) / 1000, on: false }); S.voice?.gate(false, A.AC().currentTime); }
  async function finishHum() {
    if (S.phase !== 'rec' || S.mode !== 'hum') return;
    humUp(); const dur = Math.max(1, S.el) + .5; S.voice?.stop(A.AC().currentTime + .3); S.voice = null;
    setPhase('render');
    S.pcm = await renderVoice(A.AC().sampleRate, S.events, dur, 3); S.sr = A.AC().sampleRate;
    if (!dead) toDone();
  }
  L.on(E.recBtn, 'pointerdown', (e) => { if (S.mode === 'hum') { e.preventDefault(); humDown(e); } });
  L.on(E.recBtn, 'pointermove', humMove);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => L.on(E.recBtn, ev, humUp));
  L.on(E.recBtn, 'keydown', (e) => { if (S.mode === 'hum' && (e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); humDown({ clientY: E.recBtn.getBoundingClientRect().top, pointerId: 0 }); } });
  L.on(E.recBtn, 'keyup', (e) => { if (S.mode === 'hum' && (e.key === ' ' || e.key === 'Enter')) humUp(); });
  L.on(E.recBtn, 'click', () => {
    if (S.mode === 'hum') return;
    if (S.phase === 'ready' || S.phase === 'idle') record();
    else if (S.phase === 'rec' && S.el >= MIN) finishRec();
    else if (S.phase === 'rec' && !reduced) E.recBtn.animate([{ transform: 'scale(1)' }, { transform: 'scale(.94)' }, { transform: 'scale(1)' }], { duration: 260, easing: BACK });
  });

  // ---------------- step 2: sealed
  function toDone() {
    S.phase = 'sealed'; root.classList.remove('is-rec'); E.ring.style.strokeDashoffset = 1;
    S.refused = 0; E.sealStrip.classList.remove('is-sealed'); E.pbBtn.classList.remove('is-locked', 'is-refusing'); E.pbLbl.textContent = T('done.play');
    go('done'); L.later(30, () => drawStrip(E.doneStrip, peaksOf(S.pcm, BARS)));
  }
  function refuse() {
    S.refused++; sfx.nope(); scene?.shake();
    const b = E.pbBtn;
    if (!reduced) b.animate([0, -16, 13, -10, 7, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 560, easing: 'cubic-bezier(.36,.07,.19,.97)' });
    b.classList.add('is-refusing'); E.pbLbl.textContent = T('done.refuse');
    if (S.refused === 1) {
      L.later(reduced ? 0 : 260, () => E.sealStrip.classList.add('is-sealed'));
      L.later(1500, () => { b.classList.remove('is-refusing'); b.classList.add('is-locked'); b.setAttribute('aria-disabled', 'true'); E.pbLbl.textContent = T('done.sealed'); });
    } else L.later(900, () => { E.pbLbl.textContent = T('done.sealed'); });
  }

  // ---------------- step 3: hear it once
  function send() {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    S.take = { id, song: song(), created: Date.now(), sr: S.sr, pcm: S.pcm, hum: S.mode === 'hum' };
    takes.put(S.take);
    E.backH.textContent = T('back.title'); E.backWrap.hidden = false; E.note.hidden = false;
    go('back');
    const pk = peaksOf(S.pcm, BARS);
    L.later(30, () => drawStrip(E.backStrip, pk, { progress: 0 }));
    // once: no replay control on purpose
    stopPlay(); A.want();
    const ac = A.AC(), when = ac.currentTime + .35, meter = ac.createAnalyser(); meter.fftSize = 512;
    const p = badTuning(ac, S.pcm, { sr: S.sr, seed: hashStr(id), dest: A.OUT() }); p.out.connect(meter); p.start(when);
    S.players = [p]; S.meter = meter;
    S.playing = { when, dur: p.duration + .3, draw: (q, t) => drawStrip(E.backStrip, pk, { progress: q, t, wobble: reduced ? 0 : .5, head: q }), end: () => drawStrip(E.backStrip, pk) };
  }
  function stopPlay(silent = true) {
    S.players.forEach((p) => p.stop()); S.players = [];
    try { S.meter?.disconnect(); } catch { /* gone */ }
    S.meter = null; const p = S.playing; S.playing = null; if (p && !silent) p.end?.();
  }
  function skip() {
    S.cap?.close(); S.cap = null; S.take = null;
    E.backH.textContent = T('skip.title'); E.backWrap.hidden = true; E.note.hidden = true; go('back');
  }

  L.on(root, 'click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !root.contains(b)) return;
    const a = b.dataset.act;
    if (a === 'humdone') finishHum();
    else if (a === 'skip') skip();
    else if (a === 'playback') refuse();
    else if (a === 'send') send();
    else if (a === 'finish') { stopPlay(); onDone({ variant: 'sing', song: song(), takeId: S.take?.id || null, hum: S.mode === 'hum', skipped: !S.take }); }
  });
  L.on(root, 'keydown', (e) => e.stopPropagation());

  scene = await sceneOrNull(root.querySelector('.kb-gl'), reduced);
  if (dead) scene?.destroy();
  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  L.on(root, 'pointermove', (e) => { const r = root.getBoundingClientRect(); ptr.tx = ((e.clientX - r.left) / r.width) * 2 - 1; ptr.ty = ((e.clientY - r.top) / r.height) * 2 - 1; });
  const ro = new ResizeObserver(() => { scene?.resize(); if (S.step === 'done') drawStrip(E.doneStrip, peaksOf(S.pcm, BARS)); else if (S.step === 'sing') drawStrip(E.recStrip, S.peaks, { progress: S.phase === 'rec' ? S.el / MAX : 0 }); });
  ro.observe(root);

  let raf = 0, last = 0, lvl = 0;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = last ? Math.min(100, now - last) : 16; last = now;
    let target = 0;
    if (S.step === 'sing' && S.phase === 'rec') {
      const max = S.mode === 'hum' ? MAX + 2 : MAX;
      S.el = (now - S.t0) / 1000;
      target = S.mode === 'mic' && S.cap ? Math.pow(clamp(rms(S.cap.an) * 5), .6) : (S.humOn ? .65 + Math.random() * .25 : 0);
      const idx = Math.min(BARS - 1, Math.floor((S.el / max) * BARS));
      for (let j = Math.min(idx, S.lastIdx + 1); j <= idx; j++) S.peaks[j] = Math.max(S.peaks[j], j === idx ? target : S.lastT);
      S.lastIdx = idx; S.lastT = target;
      drawStrip(E.recStrip, S.peaks, { progress: S.el / max, live: idx });
      E.ring.style.strokeDashoffset = String(1 - clamp(S.el / max));
      E.time.textContent = fmt(max - S.el);
      if (S.mode === 'mic') E.recBtn.classList.toggle('is-wait', S.el < MIN);
      if (S.el >= max) (S.mode === 'mic' ? finishRec : finishHum)();
    } else if (S.meter) target = clamp(rms(S.meter) * 4);
    if (S.playing) {
      const p = (A.AC().currentTime - S.playing.when) / S.playing.dur;
      if (p >= 1) stopPlay(false); else if (p >= 0) S.playing.draw(clamp(p), now / 1000);
    }
    lvl = lerp(lvl, target, .3);
    ptr.x = lerp(ptr.x, ptr.tx, .06); ptr.y = lerp(ptr.y, ptr.ty, .06);
    root.style.setProperty('--lvl', lvl.toFixed(3));
    if (scene) { scene.level(lvl); scene.frame(dt, reduced ? { x: 0, y: 0 } : ptr); }
  }

  return {
    start() {
      if (dead || S.running) return; S.running = true; last = 0; raf = requestAnimationFrame(loop);
      if (!S.started) { S.started = true; go('sing'); setPhase('ready'); drawStrip(E.recStrip, S.peaks, { progress: 0 }); }
    },
    stop() {
      S.running = false; cancelAnimationFrame(raf); stopPlay(); L.clear();
      if (S.cap) { S.cap.close(); S.cap = null; }
      if (S.voice) { S.voice.stop(); S.voice = null; }
      if (S.step === 'sing' && S.phase !== 'render') setPhase('ready');
    },
    destroy() { this.stop(); dead = true; L.abort(); ro.disconnect(); scene?.destroy(); scene = null; root.remove(); rmCss(); A.close(); },
    get state() { return { step: S.step, phase: S.phase, mode: S.mode, samples: S.pcm?.length || 0, take: S.take?.id || null }; },
  };
}
