// Karaoke booth — audio: mic capture, formant voice synth (stand-ins + hum fallback + fake mic),
// the "subtly terrible tuning" chain, local take storage (IndexedDB), and an offline self-test.
// No strings shown to users live here.

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function rng(a) {
  a = a >>> 0 || 1;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export const hashStr = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

// ---------------------------------------------------------------- melodies (public domain), [midi, beats]
export const MELODIES = [
  { bpm: 210, notes: [[64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2], [64, 1], [67, 1], [60, 1.5], [62, .5], [64, 4]] },                       // Jingle Bells (Pierpont, 1857)
  { bpm: 150, notes: [[67, 1.5], [69, .5], [67, 1], [64, 3], [67, 1.5], [69, .5], [67, 1], [64, 3], [74, 2], [74, 1], [71, 3]] },                  // Silent Night (Gruber, 1818)
  { bpm: 230, notes: [[72, 1.5], [70, .5], [69, 1], [67, 1], [65, 1], [67, 1], [69, 1], [65, 1], [67, .5], [69, .5], [70, .5], [67, .5], [69, 1.5], [67, .5], [65, 1], [64, 1], [65, 2]] }, // Deck the Halls (trad.)
];

// ---------------------------------------------------------------- formant voice
const VOWELS = {
  a: [[730, 1, 9], [1090, .5, 10], [2440, .22, 12]],
  o: [[570, 1, 9], [840, .55, 10], [2410, .18, 12]],
  u: [[320, 1, 8], [870, .35, 10], [2240, .12, 12]],
  e: [[530, 1, 9], [1840, .4, 12], [2480, .2, 12]],
};
const noiseCache = new WeakMap();
function noiseBuffer(ac) {
  let b = noiseCache.get(ac); if (b) return b;
  const len = ac.sampleRate * 2 | 0; b = ac.createBuffer(1, len, ac.sampleRate); const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  noiseCache.set(ac, b); return b;
}

/** A crude sung voice: sawtooth glottis through three formant band-passes, natural vibrato, breath. */
export function voice(ac, dest, seed = 1) {
  const r = rng(seed);
  const src = ac.createOscillator(); src.type = 'sawtooth'; src.frequency.value = 220;
  const vib = ac.createOscillator(); vib.frequency.value = 5 + r() * .8;
  const vg = ac.createGain(); vg.gain.value = 12 + r() * 10; vib.connect(vg); vg.connect(src.detune);
  const sum = ac.createGain(); sum.gain.value = 2.4;
  const F = VOWELS.a.map(([f, g, q]) => {
    const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
    const gg = ac.createGain(); gg.gain.value = g; src.connect(b); b.connect(gg); gg.connect(sum); return { b, gg };
  });
  const nz = ac.createBufferSource(); nz.buffer = noiseBuffer(ac); nz.loop = true;
  const nf = ac.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = .8;
  const ng = ac.createGain(); ng.gain.value = .045; nz.connect(nf); nf.connect(ng); ng.connect(sum);
  const amp = ac.createGain(); amp.gain.value = 0;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
  sum.connect(amp); amp.connect(lp); lp.connect(dest);
  const t0 = ac.currentTime; [src, vib, nz].forEach((o) => o.start(t0));
  let stopped = false;
  return {
    note(midi, t, vowel = 'a') {
      src.frequency.setTargetAtTime(mtof(midi), t, .028);
      const V = VOWELS[vowel] || VOWELS.a;
      F.forEach((f, i) => { f.b.frequency.setTargetAtTime(V[i][0], t, .05); f.gg.gain.setTargetAtTime(V[i][1], t, .05); });
    },
    gate(on, t, level = 1) { amp.gain.setTargetAtTime(on ? level * .9 : 0, t, on ? .035 : .06); },
    stop(t = ac.currentTime) { if (stopped) return; stopped = true; [src, vib, nz].forEach((o) => { try { o.stop(t); } catch { /* already */ } }); setTimeout(() => { try { lp.disconnect(); } catch { /* gone */ } }, Math.max(0, (t - ac.currentTime) * 1000) + 200); },
    out: lp,
  };
}

/** Melody -> gate/note events, humanised, looped to fill `total` seconds. */
export function melodyEvents(mel, { transpose = 0, seed = 1, total = 9, start = .2 } = {}) {
  const r = rng(seed), beat = 60 / mel.bpm, vowels = 'aoue', ev = [];
  let t = start;
  while (t < total - .6) {
    for (const [m, b] of mel.notes) {
      const d = b * beat; if (t + d > total - .3) { t = total; break; }
      const tj = t + (r() - .5) * .05;
      ev.push({ t: tj, on: true, midi: m + transpose + (r() - .5) * .25, vowel: vowels[(r() * 4) | 0], level: .7 + r() * .3 });
      if (d > .16) ev.push({ t: tj + d - .07, on: false });
      t += d;
    }
    ev.push({ t: t - .02, on: false }); t += beat * 1.5;
  }
  return ev;
}

/** Render events with the voice into mono PCM (Float32Array). */
export async function renderVoice(sr, events, dur, seed = 1) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const oac = new OAC(1, Math.ceil(sr * dur), sr);
  const v = voice(oac, oac.destination, seed);
  for (const e of events) { if (e.midi != null) v.note(e.midi, e.t, e.vowel); v.gate(e.on, e.t, e.level ?? 1); }
  v.stop(dur);
  const buf = await oac.startRendering();
  const pcm = buf.getChannelData(0).slice(0);
  normalize(pcm, .8); return pcm;
}

export function normalize(pcm, target = .8) {
  let p = 0; for (let i = 0; i < pcm.length; i++) p = Math.max(p, Math.abs(pcm[i]));
  if (p > 1e-5) { const k = target / p; for (let i = 0; i < pcm.length; i++) pcm[i] *= k; }
  return pcm;
}

/** A stand-in voice so the endings work before anyone else has sung. */
export function standIn(sr, k) {
  const cfg = [{ mel: 0, transpose: -12, seed: 31 }, { mel: 1, transpose: 0, seed: 52 }, { mel: 2, transpose: -7, seed: 77 }][k % 3];
  return renderVoice(sr, melodyEvents(MELODIES[cfg.mel], { transpose: cfg.transpose, seed: cfg.seed, total: 9.5 }), 10, cfg.seed);
}

/** A fake microphone (synth voice singing into a MediaStream) for testing the real capture path. */
export function fakeMicStream(ac) {
  const dest = ac.createMediaStreamDestination();
  const v = voice(ac, dest, 11), t0 = ac.currentTime + .05;
  for (const e of melodyEvents(MELODIES[0], { transpose: -5, seed: 9, total: 40 })) { if (e.midi != null) v.note(e.midi, t0 + e.t, e.vowel); v.gate(e.on, t0 + e.t, e.level); }
  v.stop(t0 + 40);
  const s = dest.stream; s.getTracks().forEach((tr) => { const o = tr.stop.bind(tr); tr.stop = () => { v.stop(); o(); }; });
  return s;
}

// ---------------------------------------------------------------- the bad tuning chain
const irCache = new WeakMap();
function badIR(ac) {
  let b = irCache.get(ac); if (b) return b;
  const sr = ac.sampleRate, len = Math.floor(sr * 1.4); b = ac.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c), r = rng(7 + c);
    for (let i = 0; i < len; i++) { const t = i / sr; d[i] = (r() * 2 - 1) * Math.exp(-t * 3.4) * (1 + .75 * Math.sin(2 * Math.PI * 1180 * t + c)) * .45; } // tiled-room ring
    [[.019, .55], [.034, .4], [.052, .3]].forEach(([tt, a]) => { d[Math.floor(tt * sr) + c * 9] += a; });                          // early slaps
  }
  irCache.set(ac, b); return b;
}

function rmsEnvelope(pcm, sr, hz = 20) {
  const step = Math.max(1, Math.floor(sr / hz)), n = Math.ceil(pcm.length / step), env = new Float32Array(n); let mx = 1e-6;
  for (let k = 0; k < n; k++) { let s = 0; const a = k * step, b = Math.min(pcm.length, a + step); for (let i = a; i < b; i++) s += pcm[i] * pcm[i]; env[k] = Math.sqrt(s / Math.max(1, b - a)); mx = Math.max(mx, env[k]); }
  for (let k = 0; k < n; k++) env[k] /= mx; return env;
}

/** Pitch-drift curve in cents, sampled at `hz`. Exported for the self-test. */
export function driftCurve(pcm, sr, seed, hz = 20) {
  const r = rng(seed), env = rmsEnvelope(pcm, sr, hz), n = Math.max(8, env.length), cents = new Float32Array(n);
  let walk = (r() < .5 ? -1 : 1) * (14 + r() * 16), sag = 0;
  const ph = r() * 6.283, per = 2.6 + r() * 2.4;
  for (let i = 0; i < n; i++) {
    const t = i / hz;
    walk = clamp(walk + (r() - .5) * 5, -42, 36);
    const fall = (env[i - 1] ?? 0) - (env[i] ?? 0);                     // note tails go flat, like real people
    sag += ((fall > .05 ? -30 : 0) - sag) * .3;
    cents[i] = clamp(walk + 13 * Math.sin(ph + t * 6.283 / per) + sag, -62, 52);
  }
  return cents;
}

/**
 * Build the chain on any (Offline)AudioContext. Real-time, nothing pre-baked:
 * src (slow random pitch drift, flat note tails) -> modulated delay (nervous vibrato that comes and goes)
 * -> cheap-mic EQ -> soft clip -> karaoke slapback + bad tiled-room reverb -> pan.
 */
export function badTuning(ac, pcm, { sr = ac.sampleRate, seed = 1, pan = 0, dest = ac.destination, fx = true, level = 1 } = {}) {
  const r = rng(seed * 7 + 3);
  const buf = ac.createBuffer(1, Math.max(1, pcm.length), sr); buf.copyToChannel(pcm, 0);
  const dur = buf.duration;
  const nodes = [], oscs = [];
  const N = (n) => (nodes.push(n), n);
  const src = ac.createBufferSource(); src.buffer = buf;
  const cents = driftCurve(pcm, sr, seed);
  const rate = Float32Array.from(cents, (c) => Math.pow(2, c / 1200));

  // vibrato: delay line modulated by an LFO whose depth and speed wander
  const dl = N(ac.createDelay(.1)); dl.delayTime.value = .012;
  const lfo = ac.createOscillator(); lfo.frequency.value = 4.8 + r() * 1.4;
  const depth = N(ac.createGain()); depth.gain.value = .00034;
  const wob = ac.createOscillator(); wob.frequency.value = .16 + r() * .14;
  const wobG = N(ac.createGain()); wobG.gain.value = .0003;
  const wander = ac.createOscillator(); wander.frequency.value = .29 + r() * .1;
  const wanderG = N(ac.createGain()); wanderG.gain.value = .9;
  wob.connect(wobG); wobG.connect(depth.gain);
  wander.connect(wanderG); wanderG.connect(lfo.frequency);
  lfo.connect(depth); depth.connect(dl.delayTime);
  oscs.push(lfo, wob, wander);
  src.connect(dl);

  let peak = 0; for (let i = 0; i < pcm.length; i++) peak = Math.max(peak, Math.abs(pcm[i]));
  const out = N(ac.createGain()); out.gain.value = level * Math.min(8, .5 / Math.max(peak, 1e-3));
  const panner = ac.createStereoPanner ? N(ac.createStereoPanner()) : null;
  if (panner) { panner.pan.value = pan; out.connect(panner); panner.connect(dest); } else out.connect(dest);

  if (!fx) { dl.connect(out); }
  else {
    const hp = N(ac.createBiquadFilter()); hp.type = 'highpass'; hp.frequency.value = 150;
    const honk = N(ac.createBiquadFilter()); honk.type = 'peaking'; honk.frequency.value = 1700; honk.Q.value = 1.1; honk.gain.value = 4.5;
    const lp = N(ac.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = 6800;
    const sh = N(ac.createWaveShaper()); const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(1.5 * x) / Math.tanh(1.5); }
    sh.curve = curve;
    dl.connect(hp); hp.connect(honk); honk.connect(lp); lp.connect(sh);
    const dry = N(ac.createGain()); dry.gain.value = .86; sh.connect(dry); dry.connect(out);
    // karaoke-machine slapback
    const ed = N(ac.createDelay(1)); ed.delayTime.value = .165 + r() * .03;
    const fb = N(ac.createGain()); fb.gain.value = .3;
    const elp = N(ac.createBiquadFilter()); elp.type = 'lowpass'; elp.frequency.value = 2600;
    const ew = N(ac.createGain()); ew.gain.value = .2;
    sh.connect(ed); ed.connect(elp); elp.connect(fb); fb.connect(ed); elp.connect(ew); ew.connect(out);
    // bad reverb
    const cv = N(ac.createConvolver()); cv.buffer = badIR(ac);
    const rw = N(ac.createGain()); rw.gain.value = .17;
    sh.connect(cv); cv.connect(rw); rw.connect(out);
  }

  let started = false;
  return {
    src, out, duration: dur, cents,
    start(when = ac.currentTime) {
      if (started) return; started = true;
      src.playbackRate.setValueCurveAtTime(rate, when, Math.max(.05, dur));
      oscs.forEach((o) => o.start(when)); src.start(when);
      this.when = when;
    },
    stop() {
      try { src.stop(); } catch { /* not started */ }
      oscs.forEach((o) => { try { o.stop(); } catch { /* not started */ } });
      setTimeout(() => nodes.forEach((n) => { try { n.disconnect(); } catch { /* gone */ } }), 60);
    },
  };
}

// ---------------------------------------------------------------- mic capture (AudioWorklet, ScriptProcessor fallback)
const CAP_SRC = `class C extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0;this.on=true;this.port.onmessage=(e)=>{if(e.data==='stop')this.on=false;};}
process(i){const c=i[0]&&i[0][0];if(c){for(let k=0;k<c.length;k++){this.b[this.n++]=c[k];if(this.n===2048){this.port.postMessage(this.b.slice(0));this.n=0;}}}return this.on;}}
registerProcessor('kb-cap',C);`;
const capLoaded = new WeakSet();

export async function capture(ac, stream) {
  const srcN = ac.createMediaStreamSource(stream);
  const an = ac.createAnalyser(); an.fftSize = 1024; srcN.connect(an);
  const sink = ac.createGain(); sink.gain.value = 0; sink.connect(ac.destination);
  const chunks = []; let recording = false, node, sp;
  if (ac.audioWorklet) {
    if (!capLoaded.has(ac)) {
      const url = URL.createObjectURL(new Blob([CAP_SRC], { type: 'text/javascript' }));
      try { await ac.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
      capLoaded.add(ac);
    }
    node = new AudioWorkletNode(ac, 'kb-cap');
    node.port.onmessage = (e) => { if (recording) chunks.push(e.data); };
    srcN.connect(node); node.connect(sink);
  } else {
    sp = ac.createScriptProcessor(2048, 1, 1);
    sp.onaudioprocess = (e) => { if (recording) chunks.push(e.inputBuffer.getChannelData(0).slice(0)); };
    srcN.connect(sp); sp.connect(sink);
  }
  return {
    an,
    begin() { chunks.length = 0; recording = true; },
    end() {
      recording = false;
      const len = chunks.reduce((a, c) => a + c.length, 0), pcm = new Float32Array(len); let o = 0;
      for (const c of chunks) { pcm.set(c, o); o += c.length; }
      return trimLead(pcm, ac.sampleRate);
    },
    close() {
      try { node?.port.postMessage('stop'); } catch { /* closed */ }
      [srcN, an, node, sp, sink].forEach((n) => { try { n?.disconnect(); } catch { /* gone */ } });
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}
function trimLead(pcm, sr) {
  let i = 0; const lim = Math.min(pcm.length, sr * 3);
  while (i < lim && Math.abs(pcm[i]) < .02) i++;
  return pcm.slice(Math.max(0, i - Math.floor(sr * .08)));
}

export function peaksOf(pcm, n) {
  const out = new Float32Array(n), step = Math.max(1, Math.floor(pcm.length / n)); let mx = 1e-6;
  for (let k = 0; k < n; k++) { let s = 0; const a = k * step; for (let i = a; i < Math.min(pcm.length, a + step); i++) s += pcm[i] * pcm[i]; out[k] = Math.sqrt(s / step); mx = Math.max(mx, out[k]); }
  for (let k = 0; k < n; k++) out[k] = Math.pow(out[k] / mx, .7);
  return out;
}

// ---------------------------------------------------------------- local storage of takes (IndexedDB, in-memory fallback)
// LOCAL STUB: on the real site these rows + audio live in a shared backend (see report).
const DB = 'kb-booth', STORE = 'takes', KEEP = 16;
const mem = new Map();
function open() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const rq = indexedDB.open(DB, 1);
    rq.onupgradeneeded = () => rq.result.createObjectStore(STORE, { keyPath: 'id' });
    rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
  });
}
async function run(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, mode), rq = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); res(rq?.result); }; tx.onerror = () => { db.close(); rej(tx.error); };
  });
}
export const takes = {
  async all() { try { return (await run('readonly', (s) => s.getAll())) || []; } catch { return [...mem.values()]; } },
  async put(rec) {
    mem.set(rec.id, rec);
    try {
      await run('readwrite', (s) => s.put(rec));
      const all = (await takes.all()).sort((a, b) => b.created - a.created);
      for (const old of all.slice(KEEP)) await takes.del(old.id);
    } catch { /* memory only */ }
  },
  async del(id) { mem.delete(id); try { await run('readwrite', (s) => s.delete(id)); } catch { /* memory only */ } },
  async clear() { mem.clear(); try { await run('readwrite', (s) => s.clear()); } catch { /* memory only */ } },
};

// ---------------------------------------------------------------- self-test (no ears needed)
/** Render a steady tone through the chain offline and track its pitch. Returns cents stats + level checks. */
export async function selfTest({ seed = 5, sec = 8, freq = 220 } = {}) {
  const sr = 44100, OAC = window.OfflineAudioContext;
  const pcm = new Float32Array(sr * sec);
  for (let i = 0; i < pcm.length; i++) { const t = i / sr, ph = (t % 1.6) / 1.6; pcm[i] = .5 * Math.sin(2 * Math.PI * freq * t) * (ph < .85 ? 1 : .25); } // "notes" with tails
  const o1 = new OAC(1, sr * (sec + 2), sr);
  badTuning(o1, pcm, { seed, dest: o1.destination, fx: false }).start(0);
  const dry = (await o1.startRendering()).getChannelData(0);
  const W = 4096, hop = 2048, track = [];
  for (let a = W; a + W < sr * sec; a += hop) {
    let best = 0, bl = 0; const lo = Math.floor(sr / (freq * 1.1)), hi = Math.ceil(sr / (freq * .9));
    for (let L = lo; L <= hi; L++) { let s = 0; for (let i = 0; i < W; i++) s += dry[a + i] * dry[a + i + L]; if (s > best) { best = s; bl = L; } }
    const f = (L) => { let s = 0; for (let i = 0; i < W; i++) s += dry[a + i] * dry[a + i + L]; return s; };
    const y0 = f(bl - 1), y1 = best, y2 = f(bl + 1), d = (y0 - y2) / (2 * (y0 - 2 * y1 + y2) || 1);
    track.push(1200 * Math.log2(sr / (bl + d) / freq));
  }
  const o2 = new OAC(2, sr * (sec + 2), sr);
  badTuning(o2, pcm, { seed, dest: o2.destination, fx: true }).start(0);
  const wet = await o2.startRendering(), L = wet.getChannelData(0);
  let peak = 0, nan = false, tail = 0;
  for (let i = 0; i < L.length; i++) { const v = L[i]; if (Number.isNaN(v)) nan = true; peak = Math.max(peak, Math.abs(v)); }
  for (let i = Math.floor(sr * (sec + .2)); i < Math.floor(sr * (sec + .7)); i++) tail = Math.max(tail, Math.abs(L[i]));
  const mean = track.reduce((a, b) => a + b, 0) / track.length;
  return {
    centsMin: +Math.min(...track).toFixed(1), centsMax: +Math.max(...track).toFixed(1), centsMean: +mean.toFixed(1),
    centsTrack: track.map((c) => Math.round(c)), wetPeak: +peak.toFixed(3), wetTailAfterEnd: +tail.toFixed(4), nan,
  };
}
