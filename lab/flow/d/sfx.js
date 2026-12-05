// Synth-only sound for the toy. Nothing plays until the first pointer gesture; preference persists.
const KEY = 'flowC.sound';
let ac = null, out = null, on = true;
try { on = localStorage.getItem(KEY) !== '0'; } catch (e) { /* private mode */ }
const R = (a, b) => a + Math.random() * (b - a);

const ensure = () => {
  if (ac) return ac;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  ac = new AC();
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4;
  out = ac.createGain(); out.gain.value = on ? .8 : 0;
  out.connect(comp).connect(ac.destination);
  return ac;
};
const ok = () => on && ac && ac.state === 'running';
const noise = (dur) => {
  const len = Math.max(1, Math.floor(ac.sampleRate * dur)), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = ac.createBufferSource(); s.buffer = buf; return s;
};
const tone = (f, { dur = .12, type = 'sine', gain = .15, when = 0, to = null, attack = .006 } = {}) => {
  const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + .05);
};
const burstNoise = (dur, { type = 'bandpass', f = 1600, q = 1, gain = .4, when = 0 } = {}) => {
  const t = ac.currentTime + when, n = noise(dur), fl = ac.createBiquadFilter(), g = ac.createGain();
  fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  n.connect(fl).connect(g).connect(out); n.start(t);
};
// the boss's bugle: a real recording, decoded once, played through the same output (so the sound toggle mutes it)
const BUGLE_URL = new URL('../../../assets/sfx/bugle.m4a', import.meta.url).href;
let bugleBuf = null, bugleP = null, analyser = null, abuf = null;
const loadBugle = () => {
  if (bugleP || !ac) return bugleP;
  bugleP = fetch(BUGLE_URL).then((r) => r.arrayBuffer()).then((b) => new Promise((res, rej) => ac.decodeAudioData(b, res, rej)))
    .then((buf) => { bugleBuf = buf; return buf; }).catch(() => { bugleP = null; return null; });
  return bugleP;
};
const bell = (f, when = 0, gain = .05) => { [1, 2.76, 5.4].forEach((m, i) => tone(f * m, { dur: .9 / (i + 1), gain: gain / (i + 1), when, type: 'sine', attack: .002 })); };

export const sfx = {
  get on() { return on; },
  unlock() { const a = ensure(); if (a && a.state !== 'running') a.resume(); loadBugle(); },
  // plays the recording at a slightly random rate. Returns { dur (s), level() 0..1 live loudness } for the animation.
  // Sound off (or not decoded yet): still returns a duration and a synthetic level so the wheeze plays silently.
  bugle() {
    const rate = .92 + Math.random() * .14, dur = (bugleBuf ? bugleBuf.duration : 3.85) / rate, t0 = performance.now();
    const fake = () => { const t = (performance.now() - t0) / 1000; return t > dur ? 0 : Math.max(0, .55 + .3 * Math.sin(t * 7.3) * Math.sin(t * 2.1 + 1) + .15 * Math.sin(t * 23)); };
    if (!ensure()) return { dur, level: fake };
    const play = (buf) => {
      if (!buf || !ok()) return null;
      const src = ac.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
      if (!analyser) { analyser = ac.createAnalyser(); analyser.fftSize = 512; abuf = new Float32Array(analyser.fftSize); }
      const g = ac.createGain(); g.gain.value = .9;
      src.connect(g); g.connect(out); g.connect(analyser); src.start();
      src.onended = () => { g.disconnect(); };
      return true;
    };
    let live = false;
    if (bugleBuf) live = !!play(bugleBuf); else loadBugle()?.then((b) => { live = !!play(b); });
    return {
      dur,
      level: () => {
        if (!live || !analyser) return fake();
        analyser.getFloatTimeDomainData(abuf); let s = 0; for (let i = 0; i < abuf.length; i++) s += abuf[i] * abuf[i];
        return Math.min(1, Math.sqrt(s / abuf.length) * 4.5);
      },
    };
  },
  set(v) {
    on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
    const a = ensure(); if (!a) return; a.resume();
    out.gain.cancelScheduledValues(a.currentTime); out.gain.setTargetAtTime(on ? .8 : 0, a.currentTime, .08);
  },
  // champagne: the v1 pop (thump + cork crack + fizz hiss + a little major arpeggio)
  pop(power = 1) {
    if (!ok()) return; const t = ac.currentTime;
    tone(620, { to: 65, dur: .2, gain: .8, attack: .003 });
    burstNoise(.1, { f: 1600, q: .9, gain: .7 });
    const z = noise(3.2), hp = ac.createBiquadFilter(), zg = ac.createGain(), trem = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    hp.type = 'highpass'; hp.frequency.value = 4800;
    zg.gain.setValueAtTime(.0001, t + .04); zg.gain.exponentialRampToValueAtTime(.24 * power, t + .3); zg.gain.exponentialRampToValueAtTime(.0001, t + 3);
    lfo.type = 'square'; lfo.frequency.value = 23; lg.gain.value = .4; trem.gain.value = .6; lfo.connect(lg).connect(trem.gain);
    z.connect(hp).connect(trem).connect(zg).connect(out); z.start(t); lfo.start(t); lfo.stop(t + 3.1);
    for (let i = 0; i < 16; i++) tone(R(1400, 4200), { dur: .045, gain: .03, when: R(.15, 2.2), type: 'sine' });
    [72, 76, 79, 84].forEach((m, i) => tone(440 * Math.pow(2, (m - 69) / 12), { dur: .5, gain: .06, type: 'triangle', when: .12 + i * .07 }));
  },
  // foam landing on glass
  splat() { if (!ok()) return; burstNoise(.07, { type: 'lowpass', f: 900, gain: .12 }); },
  // dumpling: soft rubbery bloop
  squish(p = 1) {
    if (!ok()) return;
    const f = R(150, 210) * p;
    tone(f * 1.6, { to: f * .55, dur: .22, gain: .32, type: 'sine', attack: .004 });
    tone(f * 3.1, { to: f * 1.2, dur: .09, gain: .06, type: 'triangle' });
    burstNoise(.05, { type: 'lowpass', f: 700, gain: .1 });
  },
  // mic: short feedback squeal + thump
  squeal() {
    if (!ok()) return; const t = ac.currentTime;
    const o = ac.createOscillator(), v = ac.createOscillator(), vg = ac.createGain(), g = ac.createGain(), sh = ac.createWaveShaper();
    const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 3); } sh.curve = c;
    o.type = 'sine'; o.frequency.setValueAtTime(2300, t); o.frequency.exponentialRampToValueAtTime(3600, t + .5);
    v.frequency.value = 7; vg.gain.value = 40; v.connect(vg).connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.06, t + .18); g.gain.exponentialRampToValueAtTime(.0001, t + .62);
    o.connect(sh).connect(g).connect(out); o.start(t); v.start(t); o.stop(t + .7); v.stop(t + .7);
    tone(90, { to: 45, dur: .25, gain: .5, when: .02 });
  },
  // paper lanterns touching
  knock(p = 1) {
    if (!ok()) return;
    tone(R(240, 300), { to: 120, dur: .12, gain: .22 * p, type: 'triangle', attack: .002 });
    burstNoise(.06, { f: 2400, q: 2, gain: .12 * p });
    bell(R(1500, 1900), .01, .02 * p);
  },
  // lantern swing: papery whoosh
  swish() { if (!ok()) return; burstNoise(.35, { f: 900, q: .7, gain: .08 }); },
  jingle() { if (!ok()) return; [0, .07, .15, .26].forEach((w, i) => bell([1568, 2093, 1760, 2349][i] * R(.99, 1.01), w, .045)); },
  clink() { if (!ok()) return; bell(R(2500, 2700), 0, .07); bell(R(3300, 3500), .09, .04); },
  toot() { if (!ok()) return; [0, .16].forEach((w, i) => tone([392, 523][i], { dur: .22, gain: .1, type: 'sawtooth', when: w })); },
  bubble() { if (!ok()) return; tone(R(900, 1300), { to: 2400, dur: .07, gain: .18, attack: .002 }); burstNoise(.04, { f: 5000, q: 1, gain: .1 }); },
  wobble() { if (!ok()) return; tone(R(500, 600), { to: 380, dur: .18, gain: .05, type: 'sine' }); },
  disco() {
    if (!ok()) return;
    for (let i = 0; i < 10; i++) tone(R(2000, 5200), { dur: .06, gain: .03, when: i * .045 + R(0, .02) });
    tone(110, { dur: .4, gain: .12, type: 'triangle', to: 220 });
  },
  // charms
  land(p = 1) { if (!ok()) return; tone(R(120, 160), { to: 60, dur: .16, gain: .3 * p }); burstNoise(.04, { type: 'lowpass', f: 1200, gain: .1 * p }); },
  paper() { if (!ok()) return; burstNoise(.18, { f: 3200, q: .8, gain: .07 }); burstNoise(.12, { f: 6000, q: 1.5, gain: .04, when: .05 }); },
  print() { if (!ok()) return; for (let i = 0; i < 14; i++) burstNoise(.025, { f: 2600, q: 3, gain: .06, when: i * .045 }); },
  boom() {
    if (!ok()) return;
    tone(80, { to: 30, dur: .9, gain: .7 }); burstNoise(.6, { type: 'lowpass', f: 1800, gain: .5 });
    [60, 64, 67, 72, 76, 79].forEach((m, i) => tone(440 * Math.pow(2, (m - 69) / 12), { dur: .9, gain: .05, type: 'triangle', when: .08 + i * .06 }));
    for (let i = 0; i < 22; i++) bell(R(1200, 3600), R(.1, 1.6), .015);
  },
  tick() { if (!ok()) return; tone(1800, { dur: .03, gain: .04, type: 'square' }); },
};
// the shape the real games expect (site/js/audio.js Sound): same context + output, so the toggle mutes them too
export const sound = {
  get on() { return on; },
  get ac() { return ensure(); },
  get out() { ensure(); return out; },
  ctx() { return ensure(); },
  set(v) { sfx.set(v); },
};
export default sfx;
