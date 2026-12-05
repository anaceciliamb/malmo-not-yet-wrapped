// Small WebAudio kit. Everything synthesised; nothing loads. The champagne pop is v1's (chapters/office.js).
const rnd = (a, b) => a + Math.random() * (b - a);
const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function createSfx() {
  let ac = null, out = null, on = true;
  const ctx = () => {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ac = new AC(); out = ac.createGain(); out.gain.value = .7;
      const comp = ac.createDynamicsCompressor(); out.connect(comp).connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  };
  const noise = (dur) => {
    const a = ctx(), n = Math.max(1, Math.floor(a.sampleRate * dur)), b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(); s.buffer = b; return s;
  };
  const blip = (f, { dur = .08, gain = .06, type = 'sine', when = 0, slide = 0 } = {}) => {
    const a = ctx(), t = a.currentTime + when, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(out); o.start(t); o.stop(t + dur + .05);
  };
  const play = (fn) => { if (!on) return; try { if (!ctx()) return; fn(ac, ac.currentTime); } catch (e) { /* audio is optional */ } };

  const S = {
    get on() { return on; },
    set on(v) { on = !!v; },
    unlock() { if (on) ctx(); },
    pop: () => play((a, t) => {
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(620, t); o.frequency.exponentialRampToValueAtTime(65, t + .11);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.8, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + .2);
      o.connect(g).connect(out); o.start(t); o.stop(t + .25);
      const n = noise(.1), bp = a.createBiquadFilter(), ng = a.createGain();
      bp.type = 'bandpass'; bp.frequency.value = 1600; bp.Q.value = .9;
      ng.gain.setValueAtTime(.7, t); ng.gain.exponentialRampToValueAtTime(.001, t + .08);
      n.connect(bp).connect(ng).connect(out); n.start(t);
      const z = noise(3.2), hp = a.createBiquadFilter(), zg = a.createGain(), trem = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
      hp.type = 'highpass'; hp.frequency.value = 4800;
      zg.gain.setValueAtTime(.0001, t + .04); zg.gain.exponentialRampToValueAtTime(.28, t + .3); zg.gain.exponentialRampToValueAtTime(.0001, t + 3);
      lfo.type = 'square'; lfo.frequency.value = 23; lg.gain.value = .4; trem.gain.value = .6;
      lfo.connect(lg).connect(trem.gain);
      z.connect(hp).connect(trem).connect(zg).connect(out); z.start(t); lfo.start(t); lfo.stop(t + 3.1);
      for (let i = 0; i < 18; i++) blip(rnd(1400, 4200), { dur: .045, gain: .035, when: rnd(.15, 2.2) });
      [72, 76, 79, 84].forEach((m, i) => blip(mf(m), { dur: .5, gain: .07, type: 'triangle', when: .12 + i * .07 }));
    }),
    clink: () => play(() => { blip(2637, { dur: .5, gain: .07 }); blip(3951, { dur: .35, gain: .04, when: .004 }); blip(5274, { dur: .2, gain: .02 }); }),
    jingle: () => play(() => { [0, .07, .15, .2].forEach((w, i) => { blip(rnd(2900, 4300), { dur: .3, gain: .05, when: w }); blip(rnd(5200, 6400), { dur: .18, gain: .02, when: w + .01 * i }); }); }),
    disco: () => play(() => { [79, 83, 86, 91, 95].forEach((m, i) => blip(mf(m), { dur: .35, gain: .045, type: 'triangle', when: i * .05 })); }),
    swing: () => play((a, t) => { const n = noise(.5), bp = a.createBiquadFilter(), g = a.createGain(); bp.type = 'bandpass'; bp.Q.value = 2; bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(1400, t + .25); bp.frequency.exponentialRampToValueAtTime(500, t + .5); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .2); g.gain.exponentialRampToValueAtTime(.0001, t + .5); n.connect(bp).connect(g).connect(out); n.start(t); }),
    wobble: () => play(() => blip(520, { dur: .22, gain: .06, slide: 1.6 })),
    bubblePop: () => play((a, t) => { blip(900, { dur: .06, gain: .12, slide: .3 }); const n = noise(.04), g = a.createGain(); g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .04); n.connect(g).connect(out); n.start(t); }),
    squish: () => play(() => { blip(180, { dur: .18, gain: .14, slide: .55 }); blip(340, { dur: .1, gain: .05, slide: .5, when: .03 }); }),
    squeal: () => play((a, t) => {
      const o = a.createOscillator(), g = a.createGain(), l = a.createOscillator(), lg = a.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(2300, t); o.frequency.exponentialRampToValueAtTime(3400, t + .5);
      l.frequency.value = 9; lg.gain.value = 40; l.connect(lg).connect(o.frequency);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.05, t + .12); g.gain.exponentialRampToValueAtTime(.0001, t + .62);
      o.connect(g).connect(out); o.start(t); l.start(t); o.stop(t + .7); l.stop(t + .7);
      blip(110, { dur: .14, gain: .12, type: 'triangle', when: .0 });
    }),
    toot: () => play((a, t) => { [[67, 0], [72, .12], [76, .24]].forEach(([m, w]) => { const o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(); o.type = 'sawtooth'; o.frequency.value = mf(m); f.type = 'lowpass'; f.frequency.value = 1800; g.gain.setValueAtTime(.0001, t + w); g.gain.exponentialRampToValueAtTime(.06, t + w + .02); g.gain.exponentialRampToValueAtTime(.0001, t + w + .16); o.connect(f).connect(g).connect(out); o.start(t + w); o.stop(t + w + .2); }); }),
    tick: (i = 0) => play(() => blip(1800 + i * 120, { dur: .02, gain: .025, type: 'square' })),
    open: () => play(() => { blip(660, { dur: .07, gain: .04, type: 'triangle' }); blip(990, { dur: .09, gain: .03, type: 'triangle', when: .06 }); }),
    sweep: () => play((a, t) => { const n = noise(1), bp = a.createBiquadFilter(), g = a.createGain(); bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(5000, t + .9); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.06, t + .4); g.gain.exponentialRampToValueAtTime(.0001, t + .95); n.connect(bp).connect(g).connect(out); n.start(t); }),
    print: (n = 12) => play(() => { for (let i = 0; i < n; i++) { blip(rnd(1100, 1500), { dur: .018, gain: .03, type: 'square', when: i * .07 }); blip(240, { dur: .03, gain: .02, type: 'square', when: i * .07 + .01 }); } }),
    land: () => play(() => { blip(2900, { dur: .35, gain: .05 }); blip(140, { dur: .12, gain: .1, type: 'triangle' }); }),
    drop: (i = 0) => play(() => blip(240 - i * 18, { dur: .14, gain: .1, slide: .5 })),
    boom: () => play((a, t) => {
      const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(38, t + .6);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.7, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .9); o.connect(g).connect(out); o.start(t); o.stop(t + 1);
      const n = noise(1.2), lp = a.createBiquadFilter(), ng = a.createGain(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(6000, t); lp.frequency.exponentialRampToValueAtTime(300, t + 1);
      ng.gain.setValueAtTime(.35, t); ng.gain.exponentialRampToValueAtTime(.001, t + 1.1); n.connect(lp).connect(ng).connect(out); n.start(t);
      [60, 67, 72, 76, 79, 84].forEach((m, i) => blip(mf(m), { dur: 1.2, gain: .05, type: 'triangle', when: .18 + i * .045 }));
    }),
    stamp: () => play(() => { blip(90, { dur: .12, gain: .2, type: 'triangle' }); blip(1200, { dur: .03, gain: .05, type: 'square' }); }),
  };
  return S;
}
