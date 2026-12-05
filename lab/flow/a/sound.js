// Synthesized sound for flow A. No files. Unlocks on the first user gesture; muted state persists.
const R = (a, b) => a + Math.random() * (b - a);

export default function makeSound(key = 'flowA.sound') {
  let ac = null, out = null, on = true;
  try { on = localStorage.getItem(key) !== '0'; } catch { /* private mode */ }
  const ctx = () => {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ac = new AC();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4;
    out = ac.createGain(); out.gain.value = .85; out.connect(comp).connect(ac.destination);
    return ac;
  };
  const unlock = () => { if (!on) return; const a = ctx(); if (a && a.state !== 'running') a.resume(); };
  addEventListener('pointerdown', unlock, { capture: true }); addEventListener('keydown', unlock, { capture: true });

  const ready = () => on && ctx() && ac.state === 'running';
  const noise = (dur) => { const len = Math.max(1, Math.floor(ac.sampleRate * dur)), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(); s.buffer = b; return s; };
  const tone = (f, { dur = .12, type = 'sine', gain = .15, when = 0, to = null, attack = .004, dest = out } = {}) => {
    const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + .05);
  };
  const hiss = ({ dur = .3, f = 2000, q = 1, gain = .2, when = 0, type = 'bandpass', to = null } = {}) => {
    const t = ac.currentTime + when, n = noise(dur), fl = ac.createBiquadFilter(), g = ac.createGain();
    fl.type = type; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur); fl.Q.value = q;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    n.connect(fl).connect(g).connect(out); n.start(t);
  };
  // glass: inharmonic partials, long ring
  const glass = (base, gain = .1, when = 0) => [[1, 1], [2.32, .55], [4.25, .32], [6.63, .16]].forEach(([m, a]) => tone(base * m, { dur: 1.4 / Math.sqrt(m), gain: gain * a, when, attack: .002 }));

  const FX = {
    pop({ power = 1 } = {}) {
      const t = ac.currentTime;
      tone(640, { to: 70, dur: .12, gain: .7 * power, attack: .003 });
      hiss({ dur: .08, f: 1700, q: .9, gain: .6 });
      // fizz: high-passed noise with a fast tremolo
      const z = noise(2.8), hp = ac.createBiquadFilter(), zg = ac.createGain(), trem = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
      hp.type = 'highpass'; hp.frequency.value = 5200;
      zg.gain.setValueAtTime(.0001, t + .04); zg.gain.exponentialRampToValueAtTime(.22, t + .28); zg.gain.exponentialRampToValueAtTime(.0001, t + 2.7);
      lfo.type = 'square'; lfo.frequency.value = 23; lg.gain.value = .4; trem.gain.value = .6; lfo.connect(lg).connect(trem.gain);
      z.connect(hp).connect(trem).connect(zg).connect(out); z.start(t); lfo.start(t); lfo.stop(t + 2.8);
      for (let i = 0; i < 16; i++) tone(R(1500, 4200), { dur: .04, gain: .03, type: 'sine', when: R(.15, 2) });
    },
    clunk() { tone(160, { to: 90, dur: .14, gain: .2 }); hiss({ dur: .05, f: 900, gain: .12 }); },
    clink({ gain = .12 } = {}) { glass(R(2300, 2600), gain); },
    shimmer() { for (let i = 0; i < 14; i++) tone(R(2400, 6200), { dur: R(.25, .6), gain: .035, type: 'triangle', when: i * .045 + R(0, .03) }); hiss({ dur: .7, f: 7000, q: .5, gain: .05 }); },
    knock() { tone(220, { to: 140, dur: .18, gain: .14, type: 'triangle' }); [523.25, 659.25, 783.99].forEach((f, i) => tone(f, { dur: 1.2, gain: .04, when: .05 + i * .07 })); },
    plip() { tone(900, { to: 2400, dur: .07, gain: .14 }); hiss({ dur: .05, f: 3800, q: 2, gain: .1 }); },
    boop() { tone(190, { to: 120, dur: .22, gain: .22 }); tone(380, { to: 240, dur: .1, gain: .05 }); },
    squeal() {
      const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(), v = ac.createOscillator(), vg = ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(1900, t); o.frequency.exponentialRampToValueAtTime(3100, t + .55);
      v.frequency.value = 7; vg.gain.value = 40; v.connect(vg).connect(o.frequency);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.06, t + .2); g.gain.exponentialRampToValueAtTime(.0001, t + .8);
      o.connect(g).connect(out); o.start(t); v.start(t); o.stop(t + .85); v.stop(t + .85);
      tone(120, { to: 80, dur: .15, gain: .18, when: .02 });
    },
    jingle() { for (let i = 0; i < 9; i++) { const f = R(2600, 5200); tone(f, { dur: .35, gain: .045, type: 'triangle', when: i * .05 + R(0, .04) }); tone(f * 1.5, { dur: .2, gain: .015, when: i * .05 }); } },
    toot() { [[392, 0], [523.25, .14]].forEach(([f, w]) => { tone(f, { dur: .22, gain: .08, type: 'sawtooth', when: w }); tone(f * 2, { dur: .2, gain: .02, type: 'square', when: w }); }); },
    whoosh() { hiss({ dur: 1.3, f: 250, to: 2600, q: 1.1, gain: .14 }); },
    thud({ v = 1 } = {}) { const k = Math.min(1, v / 3); tone(R(120, 160), { to: 60, dur: .12, gain: .25 * k }); tone(R(1800, 2600), { dur: .06, gain: .05 * k }); },
    print() {
      const t = ac.currentTime;
      for (let i = 0; i < 9; i++) { const w = i * .19 + R(0, .03); hiss({ dur: .12, f: 3200, q: 3, gain: .07, when: w }); tone(R(95, 110), { dur: .12, gain: .05, type: 'square', when: w }); }
      hiss({ dur: .05, f: 1200, q: 1, gain: .12, when: 1.8 });
      void t;
    },
    slide() { hiss({ dur: .7, f: 600, to: 1500, q: .8, gain: .07 }); },
    boom() { tone(110, { to: 32, dur: .9, gain: .55, attack: .002 }); hiss({ dur: 1.1, f: 900, to: 120, q: .6, gain: .35, type: 'lowpass' }); hiss({ dur: .4, f: 5000, q: .4, gain: .12 }); FX.shimmer(); },
    tick() { tone(1400, { dur: .03, gain: .04, type: 'square' }); },
    done() { [659.25, 987.77].forEach((f, i) => tone(f, { dur: .5, gain: .05, type: 'triangle', when: i * .08 })); },
  };
  return {
    get on() { return on; },
    set(v) { on = !!v; try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* */ } if (on) unlock(); if (out) out.gain.setTargetAtTime(on ? .85 : 0, ac.currentTime, .05); },
    play(name, arg) { if (!ready() || !FX[name]) return; try { FX[name](arg); } catch (e) { /* audio is decoration */ } },
  };
}
