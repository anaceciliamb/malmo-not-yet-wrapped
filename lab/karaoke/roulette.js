// site/lab/karaoke/roulette.js — Song roulette sign-up. No mic.
// Spin a 3D songbook drum (flick it or press Spin). One spin only. It prints a queue ticket; hold to sign = the pledge.
// LOCAL STUB: the result is kept in localStorage; a real version would write { song, queue no. } to a shared table.
import { EASE, BACK, clamp, esc, makeT, addCss, lifecycle, audioKit } from './kit.js';

export const copy = {
  'kicker': 'Karaoke. Camping. Late.',
  'title': 'Spin for a song.',
  'sub': 'You sing what it lands on.',
  'songs': 'Dancing Queen|I Will Survive|Africa|Total Eclipse of the Heart|Last Christmas|Livin’ on a Prayer|Wonderwall|Mr. Brightside|Sweet Caroline|Bohemian Rhapsody|Toxic|Waterloo|Don’t Stop Me Now|Like a Prayer|Take On Me|All I Want for Christmas Is You',
  'spin': 'Spin',
  'nospin': 'No re-spins.',
  'landed': 'It’s yours.',
  'tk.k': 'Queue ticket',
  'tk.line': '#{n} · approx {t}',
  'tk.where': 'Camping. Wed 9 Dec.',
  'tk.sign': 'Sign here',
  'tk.stub': 'No. {n}',
  'hold': 'Hold to sign',
  'signed': 'Signed.',
  'done': 'Done',
  'note': 'Kept on this device for now.',
};

const KEY = 'kb-roulette', LIP = .58;

export default async function mount(el, opts = {}) {
  const { onDone = () => {}, sound = null } = opts;
  const reduced = opts.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T = makeT(copy, opts), H = (k, v) => esc(T(k, v));
  const rmCss = await addCss('./booth.css', './roulette.css');
  const L = lifecycle(), A = audioKit(sound);
  let dead = false;

  const songs = T('songs').split('|').map((s) => s.trim()).filter(Boolean);
  const N = songs.length, STEP = 360 / N;
  let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* private mode */ }
  if (saved && !songs.includes(saved.song)) saved = null;

  const root = document.createElement('div');
  root.className = 'kb kb--roulette'; root.setAttribute('data-interactive', '');
  root.innerHTML = `
    <div class="kb-top"><span class="t-kicker">${H('kicker')}</span></div>
    <section class="kb-step is-on rl-step">
      <div class="rl-left">
        <h1 class="kb-h kb-h--m" data-r data-el="h">${H('title')}</h1>
        <p class="kb-sub" data-r data-el="sub">${H('sub')}</p>
        <div class="rl-drum" data-r data-el="drum" role="img" aria-live="polite">
          <div class="rl-cyl" data-el="cyl">${songs.map((s) => `<div class="rl-item"><span>${esc(s)}</span></div>`).join('')}</div>
          <i class="rl-line rl-line--t"></i><i class="rl-line rl-line--b"></i>
          <i class="rl-flap" data-el="flap"></i>
        </div>
        <div class="kb-row" data-r><button class="kb-btn kb-pri rl-spin" type="button" data-act="spin" data-el="spin">${H('spin')}</button></div>
      </div>
      <div class="rl-right">
        <div class="rl-slot" data-el="slot">
          <div class="kb-ticket rl-ticket" data-el="ticket">
            <div class="kb-tk-main">
              <span class="kb-tk-k">${H('tk.k')}</span>
              <span class="kb-tk-song" data-el="tkSong"></span>
              <span class="rl-tk-line" data-el="tkLine"></span>
              <span class="kb-tk-where">${H('tk.where')}</span>
              <span class="rl-sign"><svg viewBox="0 0 220 60" aria-hidden="true"><path data-el="sig" pathLength="1" d="M8 42c12-20 22-30 26-24s-10 26-4 26 18-34 26-30-8 26 0 26 12-18 20-18-2 14 6 14 14-22 22-22-4 22 6 22c10 0 16-16 26-16s0 14 8 14 18-12 30-12 20 6 26 4"/></svg><span>${H('tk.sign')}</span></span>
            </div>
            <div class="kb-tk-stub"><span data-el="tkStub"></span></div>
          </div>
        </div>
        <div class="kb-row rl-actions" data-el="actions" hidden>
          <button class="kb-btn kb-pri kb-hold" type="button" data-el="hold"><i></i><span class="kb-lbl" data-el="holdLbl">${H('hold')}</span></button>
        </div>
        <p class="kb-foot" data-el="note" hidden>${H('note')}</p>
      </div>
    </section>`;
  el.appendChild(root);
  const E = {}; root.querySelectorAll('[data-el]').forEach((n) => (E[n.dataset.el] = n));
  const items = [...root.querySelectorAll('.rl-item')];

  // ---------------- drum geometry
  let R = 200;
  function layout() {
    const h = E.drum.clientHeight || 300;
    R = h * .6;
    const ih = 2 * R * Math.tan(Math.PI / N);
    E.drum.style.setProperty('--ih', ih.toFixed(1) + 'px');
    items.forEach((it, i) => (it.style.transform = `rotateX(${-i * STEP}deg) translateZ(${R.toFixed(1)}px)`));
  }

  // ---------------- state + physics
  const S = { th: Math.random() * 360, phase: 'idle', spin: null, flap: 0, lastTick: null, result: null, signed: false, drag: null, running: false, started: false };
  const idxAt = (th) => ((Math.round(th / STEP) % N) + N) % N;
  function render() {
    E.cyl.style.transform = `translateZ(${-R.toFixed(1)}px) rotateX(${S.th.toFixed(2)}deg)`;
    const front = idxAt(S.th);
    items.forEach((it, i) => {
      let a = ((S.th - i * STEP) % 360 + 540) % 360 - 180;            // -180..180, 0 = facing us
      const v = Math.cos(a * Math.PI / 180);
      it.style.opacity = v <= 0 ? 0 : (.12 + .88 * Math.pow(v, 3)).toFixed(3);
      it.classList.toggle('on', i === front && S.phase !== 'spinning' && S.phase !== 'idle-spin');
    });
    E.flap.style.transform = `translateY(-50%) rotate(${(-32 * S.flap).toFixed(2)}deg)`;
  }

  // sound: a mechanical click (filtered noise + tiny pitched knock), a landing chime, a printer
  function click(speed) {
    if (!sound?.on) return; const ac = A.AC(), t = ac.currentTime, out = A.OUT();
    const len = Math.floor(ac.sampleRate * .03), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 6);
    const s = ac.createBufferSource(); s.buffer = b;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400 + speed * 1600; f.Q.value = 2.5;
    const g = ac.createGain(); g.gain.value = .5 - speed * .25;
    s.connect(f); f.connect(g); g.connect(out); s.start(t);
    A.blip(520 + speed * 500, { dur: .03, type: 'triangle', gain: .05 });
  }
  const chime = () => { [72, 76, 79, 84].forEach((m, k) => A.blip(440 * Math.pow(2, (m - 69) / 12), { dur: .9, gain: .07, when: k * .07 })); };
  const nope = () => { A.blip(155, { type: 'square', dur: .11, gain: .07 }); A.blip(116, { type: 'square', dur: .24, gain: .07, when: .13 }); };
  function printer(steps, gap) {
    if (!sound?.on) return; const ac = A.AC(), out = A.OUT(), t0 = ac.currentTime;
    for (let k = 0; k < steps; k++) {
      const o = ac.createOscillator(), g = ac.createGain(), t = t0 + k * gap;
      o.type = 'square'; o.frequency.value = 70 + (k % 2) * 9;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.045, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + gap * .8);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + gap);
    }
  }

  /** Launch with initial speed v0 (deg/s). The landing is decided now; the motion is a cubic ease-out from v0,
   *  overshooting to the lip of the next title, then falling back into the slot. */
  function launch(v0) {
    if (S.phase !== 'idle') return refuse();
    A.want();
    v0 = clamp(v0, 700, 2600);
    const target = Math.floor(Math.random() * N);
    const nat = v0 * 5.2 / 3;                                            // distance a 5.2 s cubic ease would cover
    const base = target * STEP + LIP * STEP;                             // the lip: tips over to the next title...
    let D = ((base - S.th) % 360 + 360) % 360;
    while (D < nat * .85) D += 360;
    const dur = reduced ? 1.2 : 3 * D / v0;
    S.phase = 'spinning'; S.spin = { t: 0, from: S.th, D, dur, target, settle: 0 };
    S.lastTick = Math.round(S.th / STEP);
    E.spin.disabled = true; root.classList.add('is-spinning');
  }
  function refuse() {
    nope();
    E.spin.textContent = T('nospin'); E.spin.disabled = false; E.spin.classList.add('is-locked');
    if (!reduced) {
      E.spin.animate([0, -14, 11, -8, 5, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 500, easing: 'cubic-bezier(.36,.07,.19,.97)' });
      E.drum.animate([{ transform: 'none' }, { transform: 'rotate(-.6deg)' }, { transform: 'rotate(.4deg)' }, { transform: 'none' }], { duration: 360 });
    }
  }
  function tickCheck(speed) {
    const k = Math.round(S.th / STEP);
    if (k !== S.lastTick) { S.lastTick = k; S.flap = 1; click(speed); }
  }
  function step(dt) {
    const sec = dt / 1000;
    if (S.phase === 'spinning') {
      const sp = S.spin; sp.t += sec;
      const u = clamp(sp.t / sp.dur), e = 1 - Math.pow(1 - u, 3);
      S.th = sp.from + sp.D * e;
      tickCheck(clamp((1 - u) * (1 - u)));
      if (u >= 1) { S.phase = 'settle'; sp.settle = 0; sp.lip = S.th; sp.home = S.th - LIP * STEP; }
    } else if (S.phase === 'settle') {
      const sp = S.spin; sp.settle += sec;
      if (sp.settle < (reduced ? 0 : .35)) { render(); S.flap *= Math.exp(-sec * 16); return; } // hangs on the lip...
      const u = clamp((sp.settle - (reduced ? 0 : .35)) / (reduced ? .2 : .6)), c = 1.6;
      const back = 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2);           // ...then drops back, with a small overshoot
      S.th = sp.lip + (sp.home - sp.lip) * back; tickCheck(.1);
      if (u >= 1) { S.th = sp.home; land(sp.target); }
    }
    S.flap *= Math.exp(-sec * 16);
    render();
  }

  // ---------------- drag / flick (only before the spin)
  L.on(E.drum, 'pointerdown', (e) => {
    if (S.phase !== 'idle') { if (S.phase === 'landed') refuse(); return; }
    E.drum.setPointerCapture?.(e.pointerId);
    S.drag = { y: e.clientY, t: performance.now(), v: 0, th0: S.th };
  });
  L.on(E.drum, 'pointermove', (e) => {
    if (!S.drag) return; const now = performance.now(), dy = e.clientY - S.drag.y, dth = dy * (180 / (Math.PI * R));
    S.th += dth; S.drag.v = S.drag.v * .6 + (dth / Math.max(1, now - S.drag.t)) * 1000 * .4;
    S.drag.y = e.clientY; S.drag.t = now; tickCheck(.4); render();
  });
  const dragEnd = () => {
    if (!S.drag) return; const v = S.drag.v; S.drag = null;
    if (Math.abs(v) > 250) launch(Math.abs(v) * 1.3);
  };
  L.on(E.drum, 'pointerup', dragEnd); L.on(E.drum, 'pointercancel', dragEnd);

  // ---------------- landing + ticket
  function ticketFor(song) {
    const n = 3 + Math.floor(Math.random() * 58);
    const mins = 21 * 60 + 40 + n * 3 + Math.floor(Math.random() * 3);
    const tm = `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    return { song, n, tm, at: Date.now(), signed: false };
  }
  function land(target) {
    S.phase = 'landed'; root.classList.remove('is-spinning'); root.classList.add('is-landed');
    const song = songs[target];
    S.result = ticketFor(song);
    try { localStorage.setItem(KEY, JSON.stringify(S.result)); } catch { /* private mode */ }
    chime(); render();
    E.spin.textContent = T('nospin'); E.spin.disabled = false; E.spin.classList.add('is-locked');
    E.sub.textContent = T('landed');
    if (!reduced) items[target].animate([{ filter: 'brightness(2.2)' }, { filter: 'none' }], { duration: 900, easing: EASE });
    L.later(reduced ? 100 : 650, () => printTicket(true));
  }
  function fillTicket() {
    const r = S.result;
    E.tkSong.textContent = r.song;
    E.tkLine.textContent = T('tk.line', { n: r.n, t: r.tm });
    E.tkStub.textContent = T('tk.stub', { n: String(r.n).padStart(3, '0') });
  }
  function printTicket(animate) {
    fillTicket(); root.classList.add('has-ticket');
    E.actions.hidden = false; E.note.hidden = false;
    if (animate && !reduced) {
      const steps = 9, gap = .085;
      printer(steps, gap);
      const kf = []; for (let k = 0; k <= steps; k++) kf.push({ transform: `translateY(${(-100 + (100 * k) / steps).toFixed(1)}%)`, easing: 'steps(1,end)' });
      E.ticket.animate(kf.map((f, k) => ({ ...f, offset: k / steps })), { duration: steps * gap * 1000, fill: 'backwards' });
      [E.actions, E.note].forEach((n, i) => n.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: steps * gap * 1000 + 100 + i * 80, easing: EASE, fill: 'backwards' }));
    }
    if (matchMedia('(max-width: 899px)').matches) L.later(animate && !reduced ? 350 : 0, () => { const st = root.querySelector('.rl-step'); st.scrollTo({ top: st.scrollHeight, behavior: reduced || !animate ? 'auto' : 'smooth' }); });
  }

  // hold to sign
  let holdA = null;
    function startHold(e) {
    if (S.signed || !S.result) return; e?.preventDefault?.();
    holdA?.cancel();
    holdA = E.sig.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: reduced ? 500 : 1100, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'forwards' });
    E.hold.querySelector('i').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: reduced ? 500 : 1100, easing: 'linear', fill: 'forwards' });
    holdA.onfinish = sign;
  }
  function endHold() {
    if (S.signed || !holdA) return; holdA.onfinish = null; holdA.reverse();
    E.hold.querySelector('i').getAnimations().forEach((a) => a.reverse());
  }
  function sign() {
    if (S.signed) return; S.signed = true; S.result.signed = true;
    try { localStorage.setItem(KEY, JSON.stringify(S.result)); } catch { /* private mode */ }
    A.blip(1046, { dur: .18, gain: .08 }); A.blip(1568, { dur: .4, gain: .07, when: .09 });
    E.ticket.classList.add('is-signed');
    if (!reduced) E.ticket.animate([{ transform: 'none' }, { transform: 'translateY(4px) rotate(.4deg)' }, { transform: 'none' }], { duration: 320, easing: BACK });
    E.actions.innerHTML = `<span class="rl-signed t-kicker">${H('signed')}</span><button class="kb-btn kb-pri" type="button" data-act="done">${H('done')}</button>`;
    E.actions.lastChild.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: EASE });
  }
  L.on(E.hold, 'pointerdown', startHold);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => L.on(E.hold, ev, endHold));
  L.on(E.hold, 'keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) startHold(e); });
  L.on(E.hold, 'keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') endHold(); });

  L.on(root, 'click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !root.contains(b)) return;
    if (b.dataset.act === 'spin') { if (S.phase === 'idle') launch(1500 + Math.random() * 500); else if (S.phase === 'landed') refuse(); }
    else if (b.dataset.act === 'done') onDone({ variant: 'roulette', song: S.result.song, queue: S.result.n, eta: S.result.tm, signed: S.signed });
  });
  L.on(root, 'keydown', (e) => e.stopPropagation());

  // restore a previous spin: no re-spins, even after a reload
  function restore() {
    S.result = saved; const i = songs.indexOf(saved.song);
    S.th = i * STEP; S.phase = 'landed'; root.classList.add('is-landed');
    E.spin.textContent = T('nospin'); E.spin.classList.add('is-locked'); E.sub.textContent = T('landed');
    printTicket(false);
    if (saved.signed) { S.signed = true; E.sig.style.strokeDashoffset = 0; E.ticket.classList.add('is-signed');
      E.actions.innerHTML = `<span class="rl-signed t-kicker">${H('signed')}</span><button class="kb-btn kb-pri" type="button" data-act="done">${H('done')}</button>`; }
  }

  const ro = new ResizeObserver(() => { layout(); render(); }); ro.observe(E.drum);
  layout(); if (saved) restore(); render();

  let raf = 0, last = 0;
  function loop(now) { raf = requestAnimationFrame(loop); const dt = last ? Math.min(50, now - last) : 16; last = now; if (S.phase !== 'idle' || S.flap > .001) step(dt); }

  return {
    start() {
      if (dead || S.running) return; S.running = true; last = 0; raf = requestAnimationFrame(loop);
      if (!S.started) { S.started = true; root.querySelectorAll('[data-r]').forEach((n, i) => n.animate(reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(34px)' }, { opacity: 1, transform: 'none' }], { duration: reduced ? 400 : 1000, delay: 80 + i * 75, easing: EASE, fill: 'backwards' })); }
    },
    stop() { S.running = false; cancelAnimationFrame(raf); },
    destroy() { this.stop(); dead = true; L.abort(); ro.disconnect(); root.remove(); rmCss(); A.close(); },
    reset() { try { localStorage.removeItem(KEY); } catch { /* private mode */ } },
    get state() { return { phase: S.phase, result: S.result, signed: S.signed, index: idxAt(S.th) }; },
    _advance(ms) { const ticks = []; for (let t = 0; t < ms; t += 16) { const k = S.lastTick; step(16); if (S.lastTick !== k) ticks.push(Math.round(t)); } return ticks; }, // test hook: run the physics without frames
  };
}
