// Tiny WebAudio layer. All sound is synthesized: no audio files.
// Chapters: ctx.sound.setBed(bed) where bed = { start(ac, out) { ...; return stopFn } }  — a looping music bed for the chapter.
//           ctx.sound.blip(freq?, opts?) / whoosh() / ctx.sound.ctx() + .out for custom synthesis (only when .on).
export class Sound {
  constructor() { this.on = false; this.ac = null; this.out = null; this.fns = new Set(); this.bed = null; this.stopBed = null; }
  ctx() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      this.ac = new AC();
      const comp = this.ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
      this.out = this.ac.createGain(); this.out.gain.value = 0;
      this.out.connect(comp).connect(this.ac.destination);
    }
    return this.ac;
  }
  onChange(fn) { this.fns.add(fn); fn(this.on); return () => this.fns.delete(fn); }
  set(on) {
    if (on === this.on) return;
    const ac = this.ctx(); if (!ac) return;
    this.on = on; ac.resume();
    this.out.gain.cancelScheduledValues(ac.currentTime);
    this.out.gain.setTargetAtTime(on ? 0.8 : 0, ac.currentTime, 0.15);
    if (on && this.bed && !this.stopBed) this.stopBed = this.safeStart(this.bed);
    if (!on && this.stopBed) { const s = this.stopBed; this.stopBed = null; setTimeout(() => s(), 500); }
    this.fns.forEach((f) => f(on));
  }
  toggle() { this.set(!this.on); }
  suspend() { this.ac?.suspend(); } resume() { if (this.on) this.ac?.resume(); }
  safeStart(bed) { try { return bed.start(this.ac, this.out) || (() => {}); } catch (e) { console.error(e); return () => {}; } }
  setBed(bed) {
    if (bed === this.bed) return;
    if (this.stopBed) { const s = this.stopBed; this.stopBed = null; s(); }
    this.bed = bed;
    if (bed && this.on) this.stopBed = this.safeStart(bed);
  }
  blip(freq = 880, { dur = 0.12, type = 'sine', gain = 0.18, when = 0 } = {}) {
    if (!this.on) return; const ac = this.ac, t = ac.currentTime + when;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur = 0.4) {
    const ac = this.ac, len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(); s.buffer = buf; return s;
  }
  whoosh() {
    if (!this.on) return; const ac = this.ac, t = ac.currentTime;
    const s = this.noise(0.9), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(3500, t + 0.5);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.25); g.gain.exponentialRampToValueAtTime(0.001, t + 0.85);
    s.connect(f).connect(g).connect(this.out); s.start(t);
  }
}
