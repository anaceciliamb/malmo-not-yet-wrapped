// site/lab/karaoke/booth.js — chapter 03 karaoke booth.
// Pick a song -> record ~12 s -> "play it back" refuses -> submit -> your voice returns, subtly out of tune -> ending.
// Endings: 'duet' | 'pledge' | 'rate'. Takes are stored locally (IndexedDB) — LOCAL STUB until a backend exists.
import { badTuning, capture, voice, renderVoice, standIn, takes, peaksOf, hashStr } from './voice.js';

export const copy = {
  'kicker': 'Karaoke. Camping. Late.',
  'pick.title': 'Pick a song.',
  'pick.label': 'Song',
  'pick.placeholder': 'Type a title',
  'pick.songs': 'Dancing Queen|I Will Survive|Africa|Total Eclipse of the Heart|Last Christmas|Livin’ on a Prayer',
  'pick.go': 'Take the mic',
  'mic.asking': 'Allow the mic.',
  'ready.title': 'Sing.',
  'ready.sub': 'Any part. Up to 15 seconds.',
  'ready.rec': 'Record',
  'count.go': 'Go',
  'rec.live': 'Rec',
  'rec.stop': 'Stop',
  'nomic.title': 'No mic.',
  'nomic.sub': 'Hold and hum. Higher up, higher note.',
  'nomic.hum': 'Hold',
  'nomic.done': 'Done',
  'nomic.skip': 'Skip to the end',
  'done.title': 'Recorded.',
  'done.play': 'Play it back',
  'done.refuse': 'No take-backs.',
  'done.sealed': 'Sealed.',
  'done.submit': 'Submit',
  'back.title': 'Your take.',
  'back.play': 'Play',
  'back.stop': 'Stop',
  'back.next': 'Next',
  'duet.title': 'Your duet.',
  'duet.no': 'Duet no.',
  'duet.find': 'Find the other {n} at Camping. You sing together.',
  'duet.you': 'You',
  'duet.them': 'Them',
  'duet.none': 'No take',
  'duet.play': 'Play together',
  'pledge.title': 'Your pledge.',
  'pledge.i': 'I sing',
  'pledge.where': 'Camping. Wed 9 Dec. Late.',
  'pledge.bail': 'Bail and you bring a treat for the office.',
  'pledge.no': 'No.',
  'pledge.hold': 'Hold to seal',
  'pledge.sealed': 'Sealed',
  'rate.title': 'Hot or not.',
  'rate.hot': 'Hot',
  'rate.not': 'Not',
  'rate.again': 'Play again',
  'rate.done': 'Rated.',
  'end.done': 'Done',
  'end.delete': 'Delete my take',
  'end.deleted': 'Deleted.',
  'stub.local': 'Takes stay on this device for now.',
  'stub.standin': 'Stand-in voices until more people sing.',
  'standin.1': 'Jingle Bells',
  'standin.2': 'Silent Night',
  'standin.3': 'Deck the Halls',
  'song.none': 'Untitled',
};

const PAL = { bg: '#07061a', ink: '#f6f1ea', a: '#ff2fd0', b: '#3d5bff', c: '#9b5cff', d: '#3df2ff' };
const EASE = 'cubic-bezier(.16,1,.3,1)', BACK = 'cubic-bezier(.34,1.56,.64,1)';
const MAX = 15, MIN = 4, HUM_MAX = 12, BARS = 64;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  play: '<svg class="kb-i" viewBox="0 0 24 24" aria-hidden="true"><path class="kb-i-play" d="M8 5.5v13l10.5-6.5z"/><path class="kb-i-stop" d="M7 7h10v10H7z"/><path class="kb-i-lock" d="M7 11h10v8H7zM9.2 11V8.6a2.8 2.8 0 0 1 5.6 0V11" /></svg>',
  again: '<svg class="kb-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.1-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M4 3.5v5h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

export default async function mount(el, opts = {}) {
  const { onDone = () => {}, sound = null } = opts;
  const reduced = opts.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ending = opts.ending || 'duet';
  const T = (k, vars) => {
    let s = (opts.t && opts.t(k)) ?? copy[k] ?? '';
    if (vars) for (const [a, b] of Object.entries(vars)) s = s.split('{' + a + '}').join(String(b));
    return s;
  };
  const H = (k, vars) => esc(T(k, vars));

  const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = new URL('./booth.css', import.meta.url).href;
  document.head.appendChild(link);
  await new Promise((r) => { link.onload = r; link.onerror = r; setTimeout(r, 1500); });

  const sig = new AbortController();
  const on = (t, ev, fn, o = {}) => t.addEventListener(ev, fn, { signal: sig.signal, ...o });
  const timers = new Set();
  const later = (ms, fn) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  let dead = false;

  // ------------------------------------------------------------------ DOM
  const songs = T('pick.songs').split('|').map((s) => s.trim()).filter(Boolean);
  const root = document.createElement('div');
  root.className = 'kb'; root.setAttribute('data-interactive', '');
  root.innerHTML = `
    <div class="kb-gl" aria-hidden="true"></div>
    <div class="kb-top"><span class="t-kicker">${H('kicker')}</span><span class="kb-onair t-kicker" aria-hidden="true"><i></i>${H('rec.live')}</span></div>

    <section class="kb-step" data-step="pick">
      <h1 class="kb-h kb-neon" data-r aria-label="${H('pick.title')}">${[...T('pick.title')].map((c) => (c === ' ' ? ' ' : `<span aria-hidden="true">${esc(c)}</span>`)).join('')}</h1>
      <label class="kb-field" data-r><span class="kb-vh">${H('pick.label')}</span>
        <input class="kb-input" type="text" maxlength="60" autocomplete="off" enterkeyhint="go" placeholder="${H('pick.placeholder')}"></label>
      <div class="kb-chips" data-r>${songs.map((s) => `<button class="kb-chip" type="button" data-act="chip">${esc(s)}</button>`).join('')}</div>
      <div class="kb-row" data-r><button class="kb-btn kb-pri" type="button" data-act="take" disabled>${H('pick.go')}</button></div>
    </section>

    <section class="kb-step" data-step="sing">
      <p class="kb-song" data-r></p>
      <h1 class="kb-h" data-r data-el="singH"></h1>
      <p class="kb-sub" data-r data-el="singSub"></p>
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
        <button class="kb-btn kb-playback" type="button" data-act="playback" data-el="pbBtn">${ICON.play}<span class="kb-lbl" data-el="pbLbl">${H('done.play')}</span></button>
        <button class="kb-btn kb-pri" type="button" data-act="submit">${H('done.submit')}</button>
      </div>
    </section>

    <section class="kb-step" data-step="back">
      <p class="kb-song" data-r></p>
      <h1 class="kb-h" data-r>${H('back.title')}</h1>
      <div class="kb-strip" data-r><canvas data-el="backStrip"></canvas></div>
      <div class="kb-row" data-r>
        <button class="kb-btn" type="button" data-act="replay" data-el="replayBtn">${ICON.play}<span class="kb-lbl" data-el="replayLbl">${H('back.play')}</span></button>
        <button class="kb-btn kb-pri" type="button" data-act="next">${H('back.next')}</button>
      </div>
    </section>

    <section class="kb-step kb-end" data-step="end"></section>
    <div class="kb-count" aria-live="assertive" data-el="count"></div>`;
  el.appendChild(root);
  const E = {}; root.querySelectorAll('[data-el]').forEach((n) => (E[n.dataset.el] = n));
  const input = root.querySelector('.kb-input'), takeBtn = root.querySelector('[data-act="take"]');

  // ------------------------------------------------------------------ audio
  let ownAc = null;
  const AC = () => sound?.ctx?.() || (ownAc ||= new (window.AudioContext || window.webkitAudioContext)());
  const OUT = () => { AC(); return sound?.out || ownAc.destination; };
  const wantSound = () => { const ac = AC(); ac.resume?.(); if (sound && !sound.on) sound.set(true); };
  const blip = (f, o) => sound?.on && sound.blip?.(f, o);
  const sfx = {
    tick: () => blip(880, { dur: .08, gain: .12 }),
    go: () => blip(1320, { dur: .3, gain: .14 }),
    nope: () => { blip(155, { type: 'square', dur: .11, gain: .07 }); blip(116, { type: 'square', dur: .24, gain: .07, when: .13 }); },
    up: () => { blip(660, { dur: .09, gain: .1 }); blip(990, { dur: .14, gain: .1, when: .08 }); },
    down: () => { blip(440, { dur: .09, gain: .1 }); blip(294, { dur: .16, gain: .1, when: .08 }); },
    stamp: () => {
      if (!sound?.on) return; const ac = AC(), t = ac.currentTime;
      const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(38, t + .2);
      g.gain.setValueAtTime(.55, t); g.gain.exponentialRampToValueAtTime(.001, t + .32); o.connect(g); g.connect(sound.out); o.start(t); o.stop(t + .36);
    },
  };

  const S = {
    step: null, song: '', mode: 'mic', phase: 'idle', pcm: null, sr: 48000, take: null, cap: null, t0: 0, el: 0,
    peaks: new Float32Array(BARS), refused: 0, players: [], playing: null, meter: null, others: [], voice: null, events: [], humOn: false, started: false, running: false,
  };
  const stand = [];
  const getStandIn = (k) => (stand[k] ||= standIn(AC().sampleRate, k).then((pcm) => ({ id: 'standin-' + k, song: T('standin.' + (k % 3 + 1)), sr: AC().sampleRate, pcm, standin: true })));

  function stopPlay(silent) {
    S.players.forEach((p) => p.stop()); S.players = [];
    try { S.meter?.disconnect(); } catch { /* gone */ }
    S.meter = null; const p = S.playing; S.playing = null; scene?.lean(0);
    if (p && !silent) p.end?.();
  }
  function play(list, hooks = {}) {
    stopPlay(); wantSound();
    const ac = AC(), when = ac.currentTime + .06, meter = ac.createAnalyser(); meter.fftSize = 512;
    S.players = list.map((o) => { const p = badTuning(ac, o.pcm, { sr: o.sr, seed: o.seed, pan: o.pan || 0, dest: OUT() }); p.out.connect(meter); p.start(when); return p; });
    S.meter = meter;
    S.playing = { when, dur: Math.max(...S.players.map((p) => p.duration)) + .35, ...hooks };
    return S.playing;
  }
  const rms = (an) => { const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return Math.sqrt(s / d.length); };

  // ------------------------------------------------------------------ drawing
  function drawStrip(cv, peaks, { progress = 1, color = PAL.a, t = 0, wobble = 0, head = null, live = -1 } = {}) {
    if (!cv) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const n = peaks ? peaks.length : BARS, bw = w / n;
    for (let i = 0; i < n; i++) {
      const v = peaks ? peaks[i] : 0, done = (i + .5) / n <= progress;
      const off = wobble ? Math.sin(t * 2.2 + i * .42) * wobble * h * .1 : 0;
      const bh = Math.max(2, (done ? v : 0) * h * .92);
      g.fillStyle = done ? color : 'rgba(246,241,234,.16)';
      if (i === live) { g.shadowColor = color; g.shadowBlur = 14; } else g.shadowBlur = 0;
      g.fillRect(i * bw + bw * .22, (h - bh) / 2 + off, Math.max(1, bw * .56), bh);
    }
    g.shadowBlur = 0;
    if (head != null) { g.fillStyle = '#fff'; g.fillRect(clamp(head) * w - 1, 0, 2, h); }
  }

  // ------------------------------------------------------------------ steps
  const POSE = { pick: 'pick', sing: 'sing', done: 'done', back: 'back' };
  function go(step) {
    const prev = root.querySelector('.kb-step.is-on'), next = root.querySelector(`[data-step="${step}"]`);
    S.step = step; root.dataset.at = step;
    scene?.set(POSE[step] || ending);
    if (prev && prev !== next) prev.classList.remove('is-on');
    next.classList.add('is-on'); next.scrollTop = 0;
    reveal(next);
  }
  function reveal(scope) {
    [...scope.querySelectorAll('[data-r]')].forEach((n, i) => n.animate(
      reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(34px)' }, { opacity: 1, transform: 'none' }],
      { duration: reduced ? 400 : 1000, delay: 80 + i * 75, easing: EASE, fill: 'backwards' }));
  }
  function setSong() { root.querySelectorAll('.kb-song').forEach((p) => (p.textContent = '“' + S.song + '”')); }

  // neon title flicker-on
  function neonOn() {
    const ls = [...root.querySelectorAll('.kb-neon span')];
    ls.forEach((l) => l.classList.remove('on'));
    if (reduced) { ls.forEach((l) => l.classList.add('on')); return; }
    ls.forEach((l, k) => {
      let t = 250 + k * 55 + Math.random() * 160, v = false;
      [60, 90, 50, 200].forEach((d) => { t += d; const s = (v = !v); later(t, () => l.classList.toggle('on', s)); });
    });
  }

  // ---- pick
  const syncTake = () => { takeBtn.disabled = !input.value.trim(); };
  on(input, 'input', () => { syncTake(); root.querySelectorAll('.kb-chip').forEach((c) => c.classList.toggle('on', c.textContent === input.value)); });
  on(input, 'keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && input.value.trim()) toSing(); });

  // ---- sing
  function setPhase(p) {
    S.phase = p; root.dataset.phase = p;
    const hum = S.mode === 'hum';
    E.singH.textContent = p === 'asking' ? T('mic.asking') : hum ? T('nomic.title') : T('ready.title');
    E.singSub.textContent = p === 'asking' ? '' : hum ? T('nomic.sub') : T('ready.sub');
    E.recLbl.textContent = hum ? T('nomic.hum') : p === 'rec' ? T('rec.stop') : T('ready.rec');
    E.recBtn.disabled = p === 'asking' || p === 'count' || p === 'render';
    E.recBtn.setAttribute('aria-label', E.recLbl.textContent);
    E.skip.hidden = !hum || p === 'rec' || p === 'render';
    E.humDone.hidden = !(hum && p === 'rec');
    root.classList.toggle('is-rec', p === 'rec');
    root.classList.toggle('is-hum', hum);
    if (p !== 'rec') { E.ring.style.strokeDashoffset = 1; E.time.textContent = p === 'ready' ? fmt(hum ? HUM_MAX : MAX) : ''; }
  }
  const fmt = (s) => '0:' + String(Math.max(0, Math.ceil(s))).padStart(2, '0');

  async function toSing() {
    if (!input.value.trim()) return;
    S.song = input.value.trim().slice(0, 60) || T('song.none'); setSong();
    [0, 1, 2].forEach((k) => getStandIn(k)); // warm the stand-ins while they sing
    S.peaks.fill(0); go('sing'); setPhase('asking'); drawStrip(E.recStrip, S.peaks, { progress: 0 });
    const ac = AC(); ac.resume?.();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('no mic api');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
      if (dead || S.step !== 'sing') { stream.getTracks().forEach((t) => t.stop()); return; }
      S.cap = await capture(ac, stream); S.mode = 'mic';
    } catch (e) { S.mode = 'hum'; }
    if (!dead && S.step === 'sing') setPhase('ready');
  }
  function showCount(txt) {
    E.count.textContent = txt;
    E.count.animate(reduced ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0, transform: 'scale(1.35)' }, { opacity: 1, transform: 'scale(1)', offset: .25 }, { opacity: 0, transform: 'scale(.92)' }], { duration: 690, easing: EASE, fill: 'forwards' });
  }
  function countIn() {
    setPhase('count');
    [3, 2, 1].forEach((v, i) => later(i * 700, () => { showCount(String(v)); sfx.tick(); }));
    later(2100, () => { showCount(T('count.go')); sfx.go(); if (!S.cap) return toHum(); S.peaks.fill(0); S.lastIdx = -1; S.t0 = performance.now(); S.el = 0; S.cap.begin(); setPhase('rec'); });
  }
  function finishRec() {
    if (S.phase !== 'rec' || S.mode !== 'mic') return;
    S.pcm = S.cap.end(); S.sr = AC().sampleRate; S.cap.close(); S.cap = null;
    toDone();
  }
  function toHum() { S.mode = 'hum'; setPhase('ready'); }

  // hum fallback: hold the button, pointer height = pitch (C major pentatonic, two octaves)
  const midiAt = (y) => { const r = root.getBoundingClientRect(), v = 1 - clamp((y - r.top) / r.height), idx = Math.round(v * 10); return 55 + 12 * Math.floor(idx / 5) + [0, 2, 4, 7, 9][idx % 5]; };
  const VOW = 'aoua';
  function humDown(e) {
    if (S.mode !== 'hum' || dead) return;
    if (S.phase === 'ready') {
      wantSound(); const ac = AC();
      S.voice = voice(ac, OUT(), 3); S.events = []; S.t0 = performance.now(); S.el = 0; S.peaks.fill(0); S.lastIdx = -1; setPhase('rec');
    }
    if (S.phase !== 'rec') return;
    try { E.recBtn.setPointerCapture(e.pointerId); } catch { /* fine */ }
    const t = (performance.now() - S.t0) / 1000, m = midiAt(e.clientY), vw = VOW[S.events.length % VOW.length];
    S.events.push({ t, on: true, midi: m, vowel: vw, level: 1 });
    const ac = AC(); S.voice.note(m, ac.currentTime, vw); S.voice.gate(true, ac.currentTime); S.humOn = true;
  }
  function humMove(e) {
    if (!S.humOn) return; const m = midiAt(e.clientY), last = [...S.events].reverse().find((x) => x.midi != null);
    if (last && last.midi === m) return;
    const t = (performance.now() - S.t0) / 1000; S.events.push({ t, on: true, midi: m, vowel: last?.vowel, level: 1 });
    S.voice.note(m, AC().currentTime, last?.vowel);
  }
  function humUp() {
    if (!S.humOn) return; S.humOn = false;
    S.events.push({ t: (performance.now() - S.t0) / 1000, on: false }); S.voice?.gate(false, AC().currentTime);
  }
  async function finishHum() {
    if (S.phase !== 'rec' || S.mode !== 'hum') return;
    humUp(); const dur = Math.max(1, S.el) + .5; S.voice?.stop(AC().currentTime + .3); S.voice = null;
    setPhase('render');
    S.pcm = await renderVoice(AC().sampleRate, S.events, dur, 3); S.sr = AC().sampleRate;
    if (!dead) toDone();
  }
  on(E.recBtn, 'pointerdown', (e) => { if (S.mode === 'hum') { e.preventDefault(); humDown(e); } });
  on(E.recBtn, 'pointermove', humMove);
  on(E.recBtn, 'pointerup', humUp); on(E.recBtn, 'pointercancel', humUp); on(E.recBtn, 'lostpointercapture', humUp);
  on(E.recBtn, 'keydown', (e) => { if (S.mode === 'hum' && (e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); const r = E.recBtn.getBoundingClientRect(); humDown({ clientY: r.top, pointerId: 0 }); } });
  on(E.recBtn, 'keyup', (e) => { if (S.mode === 'hum' && (e.key === ' ' || e.key === 'Enter')) humUp(); });
  on(E.recBtn, 'click', () => {
    if (S.mode === 'hum') return;
    if (S.phase === 'ready') countIn();
    else if (S.phase === 'rec' && S.el >= MIN) finishRec();
    else if (S.phase === 'rec') nudge(E.recBtn);
  });
  const nudge = (n) => !reduced && n.animate([{ transform: 'scale(1)' }, { transform: 'scale(.94)' }, { transform: 'scale(1)' }], { duration: 260, easing: BACK });

  // ---- done (sealed) + refusal
  function toDone() {
    S.phase = 'sealed'; root.dataset.phase = 'sealed'; root.classList.remove('is-rec'); E.ring.style.strokeDashoffset = 1;
    S.refused = 0; E.sealStrip.classList.remove('is-sealed'); E.pbBtn.classList.remove('is-locked', 'is-refusing'); E.pbLbl.textContent = T('done.play');
    E.pbBtn.removeAttribute('aria-disabled');
    go('done'); later(30, () => drawStrip(E.doneStrip, peaksOf(S.pcm, BARS)));
  }
  function refuse() {
    S.refused++; sfx.nope(); scene?.shake();
    const b = E.pbBtn;
    if (!reduced) b.animate([0, -16, 13, -10, 7, -4, 2, 0].map((x, i) => ({ transform: `translateX(${x}px) rotate(${i % 2 ? .8 : -1.2 * (x ? 1 : 0)}deg)` })), { duration: 560, easing: 'cubic-bezier(.36,.07,.19,.97)' });
    b.classList.add('is-refusing'); E.pbLbl.textContent = T('done.refuse');
    if (S.refused === 1) {
      later(reduced ? 0 : 260, () => E.sealStrip.classList.add('is-sealed'));
      later(1500, () => { b.classList.remove('is-refusing'); b.classList.add('is-locked'); b.setAttribute('aria-disabled', 'true'); E.pbLbl.textContent = T('done.sealed'); });
    } else later(900, () => { E.pbLbl.textContent = T('done.sealed'); });
  }
  async function submit() {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    S.take = { id, song: S.song, created: Date.now(), sr: S.sr, pcm: S.pcm, hum: S.mode === 'hum', votes: { hot: 0, not: 0 } };
    const prior = await takes.all();
    S.others = prior.filter((t) => t.id !== id && t.pcm?.length).sort((a, b) => b.created - a.created);
    takes.put(S.take);
    go('back'); later(30, () => drawStrip(E.backStrip, peaksOf(S.pcm, BARS)));
    playMine();
  }
  function playMine() {
    const peaks = peaksOf(S.pcm, BARS);
    E.replayBtn.classList.add('is-playing'); E.replayLbl.textContent = T('back.stop');
    play([{ pcm: S.pcm, sr: S.sr, seed: hashStr(S.take.id) }], {
      draw: (p, t) => drawStrip(E.backStrip, peaks, { progress: p, t, wobble: reduced ? 0 : .5, head: p }),
      end: () => { E.replayBtn.classList.remove('is-playing'); E.replayLbl.textContent = T('back.play'); drawStrip(E.backStrip, peaks); },
    });
  }

  // ------------------------------------------------------------------ endings
  const endBox = root.querySelector('[data-step="end"]');
  const foot = (standin) => `<p class="kb-foot" data-r>${standin ? H('stub.standin') + ' ' : ''}${H('stub.local')}${S.take ? ` <button class="kb-link" type="button" data-act="delete">${H('end.delete')}</button>` : ''}</p>`;
  let endState = {};
  async function toEnd() {
    stopPlay(true); S.cap?.close(); S.cap = null;
    if (!S.take) S.others = (await takes.all()).filter((t) => t.pcm?.length).sort((a, b) => b.created - a.created);
    await renderEnding(); go('end');
  }
  async function renderEnding() {
    stopPlay(true); endState = { ending };
    endBox.dataset.ending = ending; endBox.innerHTML = '';
    if (ending === 'pledge') renderPledge();
    else if (ending === 'rate') await renderRate();
    else await renderDuet();
    scene?.set(ending);
  }

  // (a) duet
  async function renderDuet() {
    const partner = S.others[0] || await getStandIn(0);
    const code = (hashStr((S.take?.id || 'none') + partner.id) % 90) + 10;
    endState.partner = partner.id; endState.code = code;
    const lane = (k, who, song, has) => `<div class="kb-lane" data-lane="${k}"><div class="kb-lane-k"><span class="t-kicker">${esc(who)}</span><span class="kb-lane-song">${esc(has ? '“' + song + '”' : T('duet.none'))}</span></div><div class="kb-strip kb-strip--s"><canvas></canvas></div></div>`;
    endBox.innerHTML = `
      <div class="kb-duet-head" data-r><span class="kb-num-k t-kicker">${H('duet.no')}</span><span class="kb-num">${code}</span></div>
      <h1 class="kb-h kb-h--m" data-r>${H('duet.title')}</h1>
      <p class="kb-sub" data-r>${H('duet.find', { n: code })}</p>
      <div class="kb-lanes" data-r>${lane('you', T('duet.you'), S.take?.song, !!S.take)}${lane('them', T('duet.them'), partner.song, true)}</div>
      <div class="kb-row" data-r><button class="kb-btn kb-pri" type="button" data-act="duetplay">${ICON.play}<span class="kb-lbl">${H('duet.play')}</span></button><button class="kb-btn" type="button" data-act="finish">${H('end.done')}</button></div>
      ${foot(!!partner.standin)}`;
    const cvs = endBox.querySelectorAll('.kb-lane canvas');
    const pk = [S.take ? peaksOf(S.take.pcm, BARS) : null, peaksOf(partner.pcm, BARS)];
    const draw = (p = 1, t = 0, wob = 0) => { drawStrip(cvs[0], pk[0], { progress: p, t, wobble: wob, color: PAL.a, head: p < 1 ? p : null }); drawStrip(cvs[1], pk[1], { progress: p, t: t + 1, wobble: wob, color: PAL.d, head: p < 1 ? p : null }); };
    endState.redraw = () => draw();
    later(30, () => draw());
    endState.play = () => {
      const btn = endBox.querySelector('[data-act="duetplay"]');
      if (S.playing) { stopPlay(); return; }
      const list = [{ pcm: partner.pcm, sr: partner.sr, seed: hashStr(partner.id) + 1, pan: .45 }];
      if (S.take) list.unshift({ pcm: S.take.pcm, sr: S.take.sr, seed: hashStr(S.take.id), pan: -.45 });
      btn.classList.add('is-playing'); scene?.lean(1);
      play(list, { draw: (p, t) => draw(p, t, reduced ? 0 : .5), end: () => { btn.classList.remove('is-playing'); draw(); } });
    };
  }

  // (b) pledge
  function renderPledge() {
    const no = String(hashStr(S.song + (S.take?.id || '')) % 10000).padStart(4, '0');
    endState.no = no;
    endBox.innerHTML = `
      <h1 class="kb-h kb-h--m" data-r>${H('pledge.title')}</h1>
      <div class="kb-ticket" data-r data-el="ticket">
        <div class="kb-tk-main">
          <span class="kb-tk-k">${H('pledge.i')}</span>
          <span class="kb-tk-song">${esc(S.song || T('song.none'))}</span>
          <span class="kb-tk-where">${H('pledge.where')}</span>
          <span class="kb-tk-bail">${H('pledge.bail')}</span>
        </div>
        <div class="kb-tk-stub"><span>${H('pledge.no')} ${no}</span></div>
        <div class="kb-stamp" aria-hidden="true"><span>${H('pledge.sealed')}</span></div>
      </div>
      <div class="kb-row" data-r data-el="pledgeRow"><button class="kb-btn kb-pri kb-hold" type="button" data-act="seal"><i></i><span class="kb-lbl">${H('pledge.hold')}</span></button></div>
      ${foot(false)}`;
    const btn = endBox.querySelector('.kb-hold'), fill = btn.querySelector('i');
    let a = null;
    const startHold = (e) => {
      if (endState.sealed) return; e?.preventDefault?.();
      a?.cancel(); a = fill.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: reduced ? 600 : 1100, easing: 'linear', fill: 'forwards' });
      a.onfinish = seal; btn.classList.add('is-holding');
      if (!reduced) endBox.querySelector('.kb-ticket').animate([{ transform: 'none' }, { transform: 'scale(.985) rotate(-.4deg)' }], { duration: 1100, fill: 'forwards', easing: 'linear' });
    };
    const endHold = () => {
      if (endState.sealed || !a) return; a.onfinish = null; a.reverse(); btn.classList.remove('is-holding');
      endBox.querySelector('.kb-ticket').getAnimations().forEach((x) => x.cancel());
    };
    on(btn, 'pointerdown', startHold); on(btn, 'pointerup', endHold); on(btn, 'pointerleave', endHold); on(btn, 'pointercancel', endHold);
    on(btn, 'keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) startHold(e); });
    on(btn, 'keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') endHold(); });
    function seal() {
      if (endState.sealed) return; endState.sealed = true;
      const tk = endBox.querySelector('.kb-ticket'); tk.getAnimations().forEach((x) => x.cancel());
      tk.classList.add('is-sealed'); sfx.stamp(); scene?.shake();
      const st = tk.querySelector('.kb-stamp');
      st.animate(reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'rotate(-14deg) scale(2.4)' }, { opacity: 1, transform: 'rotate(-14deg) scale(.94)', offset: .7 }, { opacity: 1, transform: 'rotate(-14deg) scale(1)' }], { duration: 420, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
      if (!reduced) later(290, () => tk.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(5px) rotate(.3deg)' }, { transform: 'none' }], { duration: 300, easing: BACK }));
      try { localStorage.setItem('kb-pledge', JSON.stringify({ song: S.song, no, at: Date.now() })); } catch { /* private mode */ }
      if (S.take) { S.take.pledged = true; takes.put(S.take); }
      const row = endBox.querySelector('[data-el="pledgeRow"]');
      later(500, () => {
        row.innerHTML = `<button class="kb-btn kb-pri" type="button" data-act="finish">${H('end.done')}</button>`;
        row.firstChild.animate([{ opacity: 0, transform: reduced ? 'none' : 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 600, easing: EASE });
      });
    }
  }

  // (c) rate
  async function renderRate() {
    const queue = S.others.slice(0, 5); let k = 0;
    while (queue.length < 3) queue.push(await getStandIn(k++));
    endState.queue = queue; endState.i = 0; endState.votes = [];
    endBox.innerHTML = `
      <h1 class="kb-h kb-h--m" data-r data-el="rateH">${H('rate.title')}</h1>
      <div class="kb-card" data-r>
        <div class="kb-card-top"><span class="t-kicker kb-idx"></span><span class="kb-card-song"></span></div>
        <div class="kb-strip"><canvas></canvas></div>
      </div>
      <div class="kb-row kb-rate-btns" data-r>
        <button class="kb-btn kb-pri" type="button" data-act="hot">${H('rate.hot')}</button>
        <button class="kb-btn" type="button" data-act="not">${H('rate.not')}</button>
        <button class="kb-btn kb-btn--ico" type="button" data-act="rateplay" aria-label="${H('rate.again')}">${ICON.again}</button>
      </div>
      ${foot(queue.some((q) => q.standin))}`;
    showCard(true);
  }
  function showCard(first) {
    const q = endState.queue, i = endState.i, it = q[i], card = endBox.querySelector('.kb-card');
    card.querySelector('.kb-idx').textContent = `${String(i + 1).padStart(2, '0')} / ${String(q.length).padStart(2, '0')}`;
    card.querySelector('.kb-card-song').textContent = '“' + it.song + '”';
    const cv = card.querySelector('canvas'), pk = peaksOf(it.pcm, BARS);
    endState.redraw = () => drawStrip(cv, pk, { color: PAL.d });
    if (!first) card.animate(reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateX(60px) rotate(2deg)' }, { opacity: 1, transform: 'none' }], { duration: 600, easing: EASE });
    later(30, () => endState.redraw?.());
    endState.play = () => play([{ pcm: it.pcm, sr: it.sr, seed: hashStr(it.id) }], { draw: (p, t) => drawStrip(cv, pk, { progress: p, t, wobble: reduced ? 0 : .5, color: PAL.d, head: p }), end: () => endState.redraw?.() });
    endState.play(); // every card is reached by a tap, so audio is allowed
  }
  function vote(v) {
    const q = endState.queue; if (endState.i >= q.length) return;
    const it = q[endState.i]; endState.votes.push(v); (v === 'hot' ? sfx.up : sfx.down)();
    if (!it.standin) { it.votes = it.votes || { hot: 0, not: 0 }; it.votes[v]++; takes.put(it); }
    stopPlay(true);
    const card = endBox.querySelector('.kb-card');
    const out = card.animate(reduced ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: v === 'hot' ? 'translate(40px,-80px) rotate(8deg)' : 'translate(-40px,80px) rotate(-6deg)' }], { duration: 380, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
    out.onfinish = () => {
      out.cancel(); endState.i++;
      if (endState.i < q.length) return showCard(false);
      endBox.querySelector('[data-el="rateH"]').textContent = T('rate.done');
      card.remove();
      const row = endBox.querySelector('.kb-rate-btns');
      row.innerHTML = `<button class="kb-btn kb-pri" type="button" data-act="finish">${H('end.done')}</button>`;
      reveal(endBox); endState.redraw = null;
    };
  }

  // ------------------------------------------------------------------ actions
  on(root, 'click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !root.contains(b)) return;
    const act = b.dataset.act;
    if (act === 'chip') { input.value = b.textContent; root.querySelectorAll('.kb-chip').forEach((c) => c.classList.toggle('on', c === b)); syncTake(); }
    else if (act === 'take') toSing();
    else if (act === 'skip') { S.pcm = null; S.take = null; toEnd(); }
    else if (act === 'humdone') finishHum();
    else if (act === 'playback') refuse();
    else if (act === 'submit') submit();
    else if (act === 'replay') { if (S.playing) stopPlay(); else playMine(); }
    else if (act === 'next') toEnd();
    else if (act === 'duetplay') endState.play?.();
    else if (act === 'hot' || act === 'not') vote(act);
    else if (act === 'rateplay') { if (S.playing) stopPlay(); else endState.play?.(); }
    else if (act === 'delete') { if (S.take) { takes.del(S.take.id); b.textContent = T('end.deleted'); b.disabled = true; } }
    else if (act === 'finish') { stopPlay(true); onDone({ ending, song: S.song, takeId: S.take?.id || null, deleted: !!root.querySelector('[data-act="delete"]:disabled'), ...pick(endState, ['code', 'partner', 'no', 'sealed', 'votes']) }); }
  });
  on(root, 'keydown', (e) => e.stopPropagation()); // keep the story's arrow keys out of the booth
  const pick = (o, ks) => Object.fromEntries(ks.filter((k) => o[k] != null).map((k) => [k, o[k]]));

  // ------------------------------------------------------------------ scene + loop
  let scene = null;
  try { scene = await makeSceneSafe(); } catch (e) { scene = null; }
  async function makeSceneSafe() { const { makeScene } = await import('./scene.js'); return makeScene(root.querySelector('.kb-gl'), { reduced, pal: PAL }); }
  if (dead) { scene?.destroy(); }

  const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
  on(root, 'pointermove', (e) => { const r = root.getBoundingClientRect(); ptr.tx = ((e.clientX - r.left) / r.width) * 2 - 1; ptr.ty = ((e.clientY - r.top) / r.height) * 2 - 1; });
  const ro = new ResizeObserver(() => { scene?.resize(); if (S.step === 'done' && S.pcm) drawStrip(E.doneStrip, peaksOf(S.pcm, BARS)); if (S.step === 'back' && S.pcm && !S.playing) drawStrip(E.backStrip, peaksOf(S.pcm, BARS)); if (S.step === 'end') endState.redraw?.(); if (S.step === 'sing') drawStrip(E.recStrip, S.peaks, { progress: S.phase === 'rec' ? S.el / (S.mode === 'hum' ? HUM_MAX : MAX) : 0 }); });
  ro.observe(root);

  let raf = 0, last = 0, lvl = 0;
  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = last ? Math.min(100, now - last) : 16; last = now;
    let target = 0;
    if (S.step === 'sing' && S.phase === 'rec') {
      const max = S.mode === 'hum' ? HUM_MAX : MAX;
      S.el = (now - S.t0) / 1000;
      if (S.mode === 'mic' && S.cap) target = Math.pow(clamp(rms(S.cap.an) * 5), .6);
      else target = S.humOn ? .65 + Math.random() * .25 : 0;
      const idx = Math.min(BARS - 1, Math.floor((S.el / max) * BARS));
      for (let j = Math.min(idx, (S.lastIdx ?? -1) + 1); j <= idx; j++) S.peaks[j] = Math.max(S.peaks[j], j === idx ? target : (S.lastT ?? 0));
      S.lastIdx = idx; S.lastT = target;
      drawStrip(E.recStrip, S.peaks, { progress: S.el / max, live: idx });
      E.ring.style.strokeDashoffset = String(1 - clamp(S.el / max));
      E.time.textContent = fmt(max - S.el);
      if (S.mode === 'mic') E.recBtn.classList.toggle('is-wait', S.el < MIN);
      if (S.el >= max) (S.mode === 'mic' ? finishRec : finishHum)();
    } else if (S.meter) target = clamp(rms(S.meter) * 4);
    if (S.playing) {
      const p = (AC().currentTime - S.playing.when) / S.playing.dur;
      if (p >= 1) stopPlay(); else S.playing.draw?.(clamp(p), now / 1000);
    }
    lvl = lerp(lvl, target, .3);
    ptr.x = lerp(ptr.x, ptr.tx, .06); ptr.y = lerp(ptr.y, ptr.ty, .06);
    root.style.setProperty('--lvl', lvl.toFixed(3));
    if (scene) { scene.level(lvl); scene.frame(dt, reduced ? { x: 0, y: 0 } : ptr); }
  }

  return {
    start() {
      if (dead || S.running) return; S.running = true; last = 0; raf = requestAnimationFrame(loop);
      if (!S.started) { S.started = true; go('pick'); neonOn(); }
      else if (S.step === 'sing' && S.mode === 'mic' && !S.cap) { setPhase('asking'); toSing(); }
    },
    stop() {
      S.running = false; cancelAnimationFrame(raf); stopPlay(true);
      [...timers].forEach(clearTimeout); timers.clear();
      if (S.cap) { S.cap.close(); S.cap = null; }
      if (S.voice) { S.voice.stop(); S.voice = null; }
      if (S.step === 'sing' && (S.phase === 'rec' || S.phase === 'count')) setPhase('asking');
    },
    destroy() {
      this.stop(); dead = true; sig.abort(); ro.disconnect(); scene?.destroy(); scene = null; root.remove(); link.remove();
      ownAc?.close?.();
    },
    setEnding(e) { if (!['duet', 'pledge', 'rate'].includes(e)) return; ending = e; if (S.step === 'end') renderEnding().then(() => reveal(endBox)); },
    get state() { return { step: S.step, phase: S.phase, mode: S.mode, song: S.song, ending, take: S.take?.id || null, samples: S.pcm?.length || 0 }; },
  };
}
