// Stand-in toys for the three chapter games. The real games are being built elsewhere;
// these only mark the slot, its size, and the "done" moment each direction reacts to.
export const copy = {
  'tag': 'Game slot · stand-in',
  'office.name': 'Bugle call',
  'office.idle': 'Hold to blow',
  'office.again': 'Again',
  'office.done': 'Four o’clock.',
  'sajja.name': 'Dumplings',
  'sajja.idle': 'Tap to eat',
  'sajja.done': 'Empty.',
  'camping.name': 'Karaoke',
  'camping.song': 'Pick a song.',
  'camping.songPh': 'Song title',
  'camping.rec': 'Record',
  'camping.recording': 'Recording',
  'camping.play': 'Play back',
  'camping.noUndo': 'No take-backs.',
  'camping.submit': 'Submit',
  'camping.done': 'Recorded.',
  'camping.stub': 'Mic is stubbed in this sketch',
};

let ac;
const audio = () => {
  if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ac = new AC(); }
  ac.resume(); return ac;
};
const blip = (f, dur = 0.12, type = 'triangle', gain = 0.12) => {
  const a = audio(); if (!a) return; const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.05);
};

const shell = (id, accent, body) => {
  const el = document.createElement('div');
  el.className = 'game'; el.dataset.game = id; el.style.setProperty('--accent', accent);
  el.innerHTML = `<div class="game-head"><span class="game-name">${copy[id + '.name']}</span><span class="game-tag">${copy.tag}</span></div><div class="game-body">${body}</div>`;
  return el;
};

export function mountGame(host, id, { accent = '#c8ff3d', onDone = () => {} } = {}) {
  const make = { office: bugle, sajja: dumplings, camping: karaoke }[id];
  const g = make(accent, (data) => { g.el.classList.add('done'); onDone(data); });
  host.appendChild(g.el); return g;
}

function bugle(accent, done) {
  const el = shell('office', accent, `<button class="g-hold" aria-label="${copy['office.idle']}"><span>♪</span></button><div class="g-dots"><i></i><i></i><i></i></div><div class="game-note">${copy['office.idle']}</div>`);
  const btn = el.querySelector('.g-hold'), note = el.querySelector('.game-note'), dots = el.querySelectorAll('.g-dots i');
  const notes = [392, 523.25, 659.25, 783.99];
  let calls = 0, t0 = 0, raf = 0, voice = null, finished = false;
  const start = () => {
    if (finished) return; btn.classList.add('down'); t0 = performance.now();
    const a = audio(); if (a) {
      const o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
      o.type = 'sawtooth'; o.frequency.value = notes[calls % 4]; f.type = 'lowpass'; f.frequency.value = 1400; f.Q.value = 3;
      lfo.frequency.value = 5.5; lg.gain.value = 4; lfo.connect(lg).connect(o.frequency);
      g.gain.setValueAtTime(0, a.currentTime); g.gain.linearRampToValueAtTime(0.09, a.currentTime + 0.06);
      o.connect(f).connect(g).connect(a.destination); o.start(); lfo.start(); voice = { o, g, lfo, a };
    }
    const step = () => { const p = Math.min(1, (performance.now() - t0) / 900); btn.style.setProperty('--p', p); if (p < 1) raf = requestAnimationFrame(step); };
    step();
  };
  const stop = () => {
    if (!btn.classList.contains('down')) return; btn.classList.remove('down'); cancelAnimationFrame(raf);
    if (voice) { const { o, g, lfo, a } = voice; g.gain.setTargetAtTime(0, a.currentTime, 0.04); o.stop(a.currentTime + 0.3); lfo.stop(a.currentTime + 0.3); voice = null; }
    const held = performance.now() - t0; btn.style.setProperty('--p', 0);
    if (held > 350) { dots[calls]?.classList.add('on'); calls++; note.textContent = calls >= 3 ? copy['office.done'] : copy['office.again']; }
    if (calls >= 3 && !finished) { finished = true; done(); }
  };
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); btn.setPointerCapture?.(e.pointerId); start(); });
  btn.addEventListener('pointerup', stop); btn.addEventListener('pointercancel', stop); btn.addEventListener('lostpointercapture', stop);
  btn.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } });
  btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stop(); });
  return { el };
}

function dumplings(accent, done) {
  const spots = [[16, 46], [62, 50], [108, 46], [38, 8], [86, 8]];
  const el = shell('sajja', accent, `<div class="g-steamer">${spots.map(([x, y], i) => `<button class="g-dump" style="left:${x}px;top:${y}px" aria-label="${copy['sajja.idle']} ${i + 1}"></button>`).join('')}</div><div class="game-note">${copy['sajja.idle']}</div>`);
  let left = spots.length;
  el.querySelectorAll('.g-dump').forEach((d, i) => d.addEventListener('click', () => {
    if (d.classList.contains('gone')) return; d.classList.add('gone'); blip(660 + i * 90, 0.15); left--;
    if (!left) { el.querySelector('.game-note').textContent = copy['sajja.done']; done(); }
  }));
  return { el };
}

function karaoke(accent, done) {
  const el = shell('camping', accent, `
    <div class="g-step" data-s="song" style="display:grid;gap:10px;width:100%">
      <label class="game-note" for="k-song">${copy['camping.song']}</label>
      <input id="k-song" class="g-input" maxlength="60" autocomplete="off" placeholder="${copy['camping.songPh']}">
      <div class="g-row"><button class="btn g-small" data-a="rec" disabled>${copy['camping.rec']}</button></div>
    </div>
    <div class="g-step" data-s="rec" hidden style="display:grid;gap:10px;place-items:center">
      <div class="g-bars">${'<i></i>'.repeat(24)}</div><div class="game-note">${copy['camping.recording']}</div>
    </div>
    <div class="g-step" data-s="after" hidden style="display:grid;gap:10px;place-items:center">
      <div class="g-row"><button class="btn ghost g-small" data-a="play">${copy['camping.play']}</button><button class="btn g-small" data-a="submit">${copy['camping.submit']}</button></div>
      <div class="game-note" data-n>${copy['camping.stub']}</div>
    </div>
    <div class="g-step" data-s="done" hidden style="display:grid;gap:6px;place-items:center">
      <div class="game-note">${copy['camping.done']}</div><div class="t-serif" style="font-size:26px" data-song></div>
    </div>`);
  const $ = (s) => el.querySelector(s), steps = el.querySelectorAll('.g-step');
  const show = (s) => steps.forEach((x) => { x.hidden = x.dataset.s !== s; x.style.display = x.hidden ? 'none' : 'grid'; });
  show('song');
  const input = $('#k-song'), rec = $('[data-a=rec]');
  input.addEventListener('input', () => (rec.disabled = !input.value.trim()));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && input.value.trim()) rec.click(); });
  rec.addEventListener('click', () => {
    show('rec'); const bars = el.querySelectorAll('.g-bars i'); const t0 = performance.now();
    const step = () => { const t = performance.now() - t0; bars.forEach((b, i) => (b.style.height = 4 + Math.abs(Math.sin(t / 90 + i * 0.7) * Math.sin(t / 300 + i)) * 34 + 'px')); if (t < 2600) requestAnimationFrame(step); else show('after'); };
    step();
  });
  $('[data-a=play]').addEventListener('click', (e) => { e.currentTarget.classList.add('g-strike'); e.currentTarget.disabled = true; el.querySelector('[data-n]').textContent = copy['camping.noUndo']; blip(220, 0.25, 'square', 0.05); });
  $('[data-a=submit]').addEventListener('click', () => { show('done'); const song = input.value.trim(); $('[data-song]').textContent = song; done({ song }); });
  return { el };
}
