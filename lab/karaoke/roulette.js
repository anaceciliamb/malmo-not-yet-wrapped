// site/lab/karaoke/roulette.js — Song roulette sign-up. No mic.
// 1 Add one song for someone else (iTunes search)  2 Spin the drum of other people's picks (radio-dial snippets while it spins)
// 3 It lands, plays ~10 s of the preview and drops the vocal out ("Your turn."), prints a queue ticket; hold to sign.
// LOCAL STUB: the shared pool lives in localStorage behind `pool` (add/list/remove) until a real database exists.
import { EASE, BACK, clamp, esc, makeT, addCss, lifecycle, audioKit } from './kit.js';

export const copy = {
  'kicker': 'Karaoke. Camping. Late.',
  'add.title': 'Add one for someone else.',
  'add.sub': 'Someone else will sing it.',
  'add.search': 'Search a song or artist',
  'add.none': 'Nothing found.',
  'add.error': 'Search is down. Try again.',
  'add.added': 'Added.',
  'add.credit': 'Search and previews: iTunes',
  'title': 'Spin for a song.',
  'sub': 'You get someone else’s pick.',
  'mine': 'You added “{song}”.',
  'spin': 'Spin',
  'nospin': 'No re-spins.',
  'landed': 'It’s yours.',
  'turn': 'Your turn.',
  'again': 'Play again',
  'tk.k': 'Queue ticket',
  'tk.line': '#{n} · approx {t}',
  'tk.where': 'Camping. Wed 9 Dec.',
  'tk.sign': 'Sign here',
  'tk.stub': 'No. {n}',
  'hold': 'Hold to sign',
  'signed': 'Signed.',
  'done': 'Done',
  'note': 'Kept on this device for now.',
  // used only if iTunes can't be reached: Title — Artist
  'fallback': 'Dancing Queen — ABBA|I Will Survive — Gloria Gaynor|Africa — Toto|Total Eclipse of the Heart — Bonnie Tyler|Livin’ on a Prayer — Bon Jovi|Don’t Stop Me Now — Queen|Mr. Brightside — The Killers|Toxic — Britney Spears|Take On Me — a-ha|Dancing On My Own — Robyn',
};

// seed searches (titles/artists come back from the API)
const SEEDS = ['Dancing Queen ABBA', 'I Will Survive Gloria Gaynor', 'Africa Toto', 'Total Eclipse of the Heart Bonnie Tyler', 'Livin on a Prayer Bon Jovi',
  'Dont Stop Me Now Queen', 'Mr. Brightside The Killers', 'Toxic Britney Spears', 'Take On Me a-ha', 'I Wanna Dance with Somebody Whitney Houston', 'Wannabe Spice Girls', 'Dancing On My Own Robyn'];
const KEY = 'kb-roulette', POOL = 'kb-pool', DEV = 'kb-device', LIP = .58, MIN_SLOTS = 10;

// ---------------------------------------------------------------- the shared pool (local stub)
// Swap the bodies for fetch() calls to a real API (e.g. a Vercel function + small DB); the shape stays.
const ls = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
export function deviceId() { let d = ls.get(DEV, null); if (!d) { d = Math.random().toString(36).slice(2, 12); ls.set(DEV, d); } return d; }
export const pool = {
  async list() { return ls.get(POOL, []); },
  async add(track, by = deviceId()) {
    const all = ls.get(POOL, []); const row = { ...track, by, at: Date.now() };
    ls.set(POOL, [...all.filter((t) => !(t.id === row.id && t.by === by)), row]); return row;
  },
  async remove(id, by = deviceId()) { ls.set(POOL, ls.get(POOL, []).filter((t) => !(t.id === id && t.by === by))); },
};
/** Demo helper: forget this device's spin and pick. */
export function resetLocal() { try { localStorage.removeItem(KEY); } catch { /* private mode */ } ls.set(POOL, ls.get(POOL, []).filter((t) => t.by !== deviceId())); }

// ---------------------------------------------------------------- iTunes
const toTrack = (r) => ({ id: String(r.trackId), song: r.trackName, artist: r.artistName, artwork: (r.artworkUrl100 || '').replace('100x100bb', '300x300bb'), thumb: r.artworkUrl60 || r.artworkUrl100 || '', previewUrl: r.previewUrl || '' });
export async function searchSongs(term, { limit = 8, signal } = {}) {
  const u = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=${limit}`;
  const r = await fetch(u, { signal }); if (!r.ok) throw new Error('itunes ' + r.status);
  const j = await r.json();
  return (j.results || []).filter((x) => x.kind === 'song' && x.previewUrl).map(toTrack);
}
let seeding = null;
function ensureSeed() {
  return (seeding ||= (async () => {
    const have = await pool.list();
    if (have.some((t) => t.by === 'seed')) return;
    const got = await Promise.all(SEEDS.map((s) => searchSongs(s, { limit: 1 }).then((r) => r[0]).catch(() => null)));
    for (const t of got.filter(Boolean)) await pool.add(t, 'seed');
  })().catch(() => {}));
}

export default async function mount(el, opts = {}) {
  const { onDone = () => {}, sound = null } = opts;
  const reduced = opts.reduced ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T = makeT(copy, opts), H = (k, v) => esc(T(k, v));
  const rmCss = await addCss('./booth.css', './roulette.css');
  const L = lifecycle(), A = audioKit(sound);
  let dead = false;
  const me = deviceId();
  const seeded = ensureSeed();

  const root = document.createElement('div');
  root.className = 'kb kb--roulette'; root.setAttribute('data-interactive', '');
  root.innerHTML = `
    <div class="kb-top"><span class="t-kicker">${H('kicker')}</span></div>
    <section class="kb-step is-on rl-step">
      <div class="rl-left">
        <div class="rl-add" data-el="add">
          <h1 class="kb-h kb-h--m" data-r>${H('add.title')}</h1>
          <p class="kb-sub" data-r>${H('add.sub')}</p>
          <label class="kb-field" data-r><span class="kb-vh">${H('add.search')}</span>
            <input class="kb-input rl-search" type="search" maxlength="80" autocomplete="off" enterkeyhint="search" placeholder="${H('add.search')}" data-el="q"></label>
          <ul class="rl-results" data-el="results" aria-live="polite"></ul>
          <p class="kb-foot" data-r>${H('add.credit')}</p>
        </div>
        <div class="rl-spinbox" data-el="spinbox" hidden>
          <h1 class="kb-h kb-h--m" data-el="h">${H('title')}</h1>
          <p class="kb-sub" data-el="sub">${H('sub')}</p>
          <div class="rl-drum" data-el="drum" role="img" aria-live="polite">
            <div class="rl-cyl" data-el="cyl"></div>
            <i class="rl-line rl-line--t"></i><i class="rl-line rl-line--b"></i>
            <i class="rl-flap" data-el="flap"></i>
          </div>
          <div class="kb-row"><button class="kb-btn kb-pri rl-spin" type="button" data-act="spin" data-el="spin">${H('spin')}</button></div>
          <p class="kb-foot" data-el="mine"></p>
        </div>
      </div>
      <div class="rl-right">
        <div class="rl-slot" data-el="slot" hidden>
          <div class="kb-ticket rl-ticket" data-el="ticket">
            <div class="kb-tk-main">
              <span class="kb-tk-k">${H('tk.k')}</span>
              <div class="rl-tk-head"><img class="rl-art" data-el="art" alt="" width="72" height="72" hidden><span class="rl-tk-titles"><span class="kb-tk-song" data-el="tkSong"></span><span class="rl-tk-artist" data-el="tkArtist"></span></span></div>
              <span class="rl-tk-line" data-el="tkLine"></span>
              <span class="kb-tk-where">${H('tk.where')}</span>
              <span class="rl-sign"><svg viewBox="0 0 220 60" aria-hidden="true"><path data-el="sig" pathLength="1" d="M8 42c12-20 22-30 26-24s-10 26-4 26 18-34 26-30-8 26 0 26 12-18 20-18-2 14 6 14 14-22 22-22-4 22 6 22c10 0 16-16 26-16s0 14 8 14 18-12 30-12 20 6 26 4"/></svg><span>${H('tk.sign')}</span></span>
            </div>
            <div class="kb-tk-stub"><span data-el="tkStub"></span></div>
          </div>
        </div>
        <div class="kb-row rl-actions" data-el="actions" hidden>
          <button class="kb-btn kb-pri kb-hold" type="button" data-el="hold"><i></i><span class="kb-lbl">${H('hold')}</span></button>
          <button class="kb-link" type="button" data-act="again" data-el="againBtn" hidden>${H('again')}</button>
        </div>
        <p class="kb-foot" data-el="note" hidden>${H('note')}</p>
      </div>
    </section>`;
  el.appendChild(root);
  const E = {}; root.querySelectorAll('[data-el]').forEach((n) => (E[n.dataset.el] = n));

  const S = { th: Math.random() * 360, phase: 'add', spin: null, flap: 0, lastTick: null, result: null, signed: false, drag: null, running: false, started: false,
    slots: [], target: 0, added: null, grains: [], tGrain: null, tFull: null, hiss: null, playing: null };
  let N = 1, STEP = 360, items = [], R = 200;

  // ---------------- 1: add a song for someone else
  let searchAbort = null, searchTimer = 0;
  function rowHtml(t, i) {
    return `<li><button class="rl-res" type="button" data-act="pick" data-i="${i}">
      ${t.thumb ? `<img src="${esc(t.thumb)}" alt="" width="48" height="48" loading="lazy">` : '<span class="rl-noart"></span>'}
      <span class="rl-res-t"><b>${esc(t.song)}</b><i>${esc(t.artist)}</i></span></button></li>`;
  }
  let found = [];
  async function doSearch(q) {
    searchAbort?.abort(); searchAbort = new AbortController();
    if (q.trim().length < 2) { E.results.innerHTML = ''; found = []; return; }
    E.results.classList.add('is-busy');
    try {
      const seen = new Set();
      found = (await searchSongs(q.trim(), { limit: 15, signal: searchAbort.signal })).filter((t) => { const k = (t.song + '|' + t.artist).toLowerCase(); return seen.has(k) ? false : seen.add(k); }).slice(0, 6);
      E.results.innerHTML = found.length ? found.map(rowHtml).join('') : `<li class="rl-msg">${H('add.none')}</li>`;
      [...E.results.children].forEach((li, i) => li.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: i * 30, easing: EASE, fill: 'backwards' }));
    } catch (e) {
      if (e.name !== 'AbortError') E.results.innerHTML = `<li class="rl-msg">${H('add.error')}</li>`;
    } finally { E.results.classList.remove('is-busy'); }
  }
  L.on(E.q, 'input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => doSearch(E.q.value), 280); });
  L.on(E.q, 'keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { clearTimeout(searchTimer); doSearch(E.q.value); } });
  async function pick(i, btn) {
    const t = found[i]; if (!t) return;
    A.AC(); // create (suspended) audio context early for decoding
    S.added = await pool.add(t);
    btn.classList.add('is-picked'); btn.querySelector('.rl-res-t i').textContent = T('add.added');
    A.blip(880, { dur: .08, gain: .08 }); A.blip(1320, { dur: .16, gain: .07, when: .07 });
    L.later(reduced ? 150 : 650, () => toSpin(true));
  }

  // ---------------- 2: the drum
  async function toSpin(animate) {
    await seeded;
    const mine = (await pool.list()).filter((t) => t.by === me);
    S.added = S.added || mine[mine.length - 1] || null;
    let others = (await pool.list()).filter((t) => t.by !== me && !mine.some((m) => m.id === t.id));
    const seen = new Set(); others = others.filter((t) => (seen.has(t.id) ? false : seen.add(t.id))).reverse().slice(0, 16); // newest first, max 16
    if (!others.length) others = T('fallback').split('|').map((s, k) => { const [song, artist] = s.split(' — '); return { id: 'fb' + k, song, artist: artist || '', artwork: '', thumb: '', previewUrl: '' }; });
    const slots = []; while (slots.length < MIN_SLOTS || slots.length < others.length) slots.push(...others); S.slots = slots.slice(0, Math.max(MIN_SLOTS, others.length));
    N = S.slots.length; STEP = 360 / N;
    E.cyl.innerHTML = S.slots.map((t) => `<div class="rl-item"><span class="rl-t">${esc(t.song)}</span><span class="rl-a">${esc(t.artist)}</span></div>`).join('');
    items = [...E.cyl.children];
    E.mine.textContent = S.added ? T('mine', { song: S.added.song }) : '';
    S.phase = S.result ? 'landed' : 'idle';
    root.classList.add('is-spinbox'); E.add.hidden = true; E.spinbox.hidden = false;
    layout(); render();
    if (animate) [...E.spinbox.children].forEach((n, i) => n.animate(reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(30px)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: i * 70, easing: EASE, fill: 'backwards' }));
    if (!S.result) preload();
  }
  function layout() {
    const h = E.drum.clientHeight || 300; R = h * .6;
    const ih = 2 * R * Math.tan(Math.PI / N);
    E.drum.style.setProperty('--ih', ih.toFixed(1) + 'px');
    items.forEach((it, i) => (it.style.transform = `rotateX(${-i * STEP}deg) translateZ(${R.toFixed(1)}px)`));
  }
  const idxAt = (th) => ((Math.round(th / STEP) % N) + N) % N;
  function render() {
    if (!items.length) return;
    E.cyl.style.transform = `translateZ(${-R.toFixed(1)}px) rotateX(${S.th.toFixed(2)}deg)`;
    const front = idxAt(S.th);
    items.forEach((it, i) => {
      const a = ((S.th - i * STEP) % 360 + 540) % 360 - 180, v = Math.cos(a * Math.PI / 180);
      it.style.opacity = v <= 0 ? 0 : (.12 + .88 * Math.pow(v, 3)).toFixed(3);
      it.classList.toggle('on', i === front && S.phase !== 'spinning');
    });
    E.flap.style.transform = `translateY(-50%) rotate(${(-32 * S.flap).toFixed(2)}deg)`;
  }

  // ---------------- audio: previews
  const abCache = new Map();
  const loadAB = (t) => {
    if (!t?.previewUrl) return Promise.resolve(null);
    if (!abCache.has(t.previewUrl)) abCache.set(t.previewUrl, fetch(t.previewUrl).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
    return abCache.get(t.previewUrl);
  };
  const decode = async (t) => { const ab = await loadAB(t); if (!ab || dead) return null; try { return await A.AC().decodeAudioData(ab.slice(0)); } catch { return null; } };
  /** 3 s mono slice from the middle of a preview: the "radio" source while spinning. */
  async function grainOf(t) { const full = await decode(t); return full ? sliceGrain(full) : null; }
  // The landing is decided before the spin so its preview can load while you look at the drum.
  function preload() {
    const playable = S.slots.map((t, i) => [t, i]).filter(([t]) => t.previewUrl);
    S.target = playable.length ? playable[(Math.random() * playable.length) | 0][1] : (Math.random() * N) | 0;
    const tgt = S.slots[S.target];
    S.tFull = decode(tgt); S.tFull.then((b) => { if (b) S.tGrain = sliceGrain(b); });
    const others = [...new Set(playable.map(([t]) => t).filter((t) => t.id !== tgt.id))].sort(() => Math.random() - .5).slice(0, 3);
    others.forEach((t) => grainOf(t).then((g) => g && S.grains.push(g)));
  }
  function sliceGrain(full) {
    const sr = full.sampleRate, st = Math.floor(full.length * .4), len = Math.min(full.length - st, sr * 3);
    const g = A.AC().createBuffer(1, len, sr), d = g.getChannelData(0), l = full.getChannelData(0), r = full.numberOfChannels > 1 ? full.getChannelData(1) : l;
    for (let i = 0; i < len; i++) d[i] = (l[st + i] + r[st + i]) * .5;
    return g;
  }
  // radio-dial snippet on each tick: short, band-limited, louder as it slows; near the end it's the song you'll get
  function grain(speed, late) {
    if (!sound?.on) return;
    const src = late && S.tGrain ? [S.tGrain] : S.grains.length ? S.grains : S.tGrain ? [S.tGrain] : [];
    if (!src.length) return;
    const ac = A.AC(), b = src[(Math.random() * src.length) | 0], t = ac.currentTime, dur = late ? .26 : .06 + .1 * (1 - speed);
    const s = ac.createBufferSource(); s.buffer = b;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700 + speed * 1600; bp.Q.value = late ? .5 : 1.1;
    const g = ac.createGain(), pk = late ? .55 : .22 + .25 * (1 - speed);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(pk, t + .01); g.gain.setValueAtTime(pk, t + dur - .025); g.gain.linearRampToValueAtTime(0, t + dur);
    s.connect(bp); bp.connect(g); g.connect(A.OUT()); s.start(t, Math.random() * Math.max(0, b.duration - dur), dur + .02);
  }
  // static between stations while it spins
  function hissStart() {
    if (!sound?.on || S.hiss) return; const ac = A.AC();
    const len = ac.sampleRate, b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(); s.buffer = b; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = .6;
    const g = ac.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(A.OUT()); s.start();
    S.hiss = { s, g };
  }
  function hissLevel(v) { if (S.hiss) S.hiss.g.gain.setTargetAtTime(v, A.AC().currentTime, .05); }
  function hissStop() { if (!S.hiss) return; const h = S.hiss; S.hiss = null; h.g.gain.setTargetAtTime(0, A.AC().currentTime, .08); setTimeout(() => { try { h.s.stop(); h.g.disconnect(); } catch { /* gone */ } }, 500); }

  /** ~10 s from the middle of the preview: full mix first, then the vocal drops out (mid/side cancellation) — a backing track. */
  async function backingTrack() {
    stopPlay(); const buf = await S.tFull; if (!buf || dead || !sound?.on) return false;
    const ac = A.AC(), t = ac.currentTime + .05, off = clamp(buf.duration * .3, 0, Math.max(0, buf.duration - 10.5));
    const src = ac.createBufferSource(); src.buffer = buf;
    const out = ac.createGain(); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(.85, t + .35); out.gain.setValueAtTime(.85, t + 8.8); out.gain.linearRampToValueAtTime(0, t + 10); out.connect(A.OUT());
    const full = ac.createGain(); full.gain.setValueAtTime(1, t + 2.4); full.gain.linearRampToValueAtTime(0, t + 3.4);
    const kar = ac.createGain(); kar.gain.setValueAtTime(0, t); kar.gain.setValueAtTime(0, t + 2.4); kar.gain.linearRampToValueAtTime(1.25, t + 3.4);
    src.connect(full); full.connect(out);
    const sp = ac.createChannelSplitter(2), inv = ac.createGain(), side = ac.createGain(), mid = ac.createGain(), lp = ac.createBiquadFilter();
    inv.gain.value = -1; mid.gain.value = .5; lp.type = 'lowpass'; lp.frequency.value = 170;
    src.connect(sp); sp.connect(side, 0); sp.connect(inv, 1); inv.connect(side);  // L − R: centre-panned vocal cancels
    sp.connect(mid, 0); sp.connect(mid, 1); mid.connect(lp);                          // keep the low end (bass, kick) from the mid
    side.connect(kar); lp.connect(kar); kar.connect(out);
    src.start(t, off, 10.2);
    S.playing = { src, out, nodes: [out, full, kar, sp, inv, side, mid, lp] };
    L.later(2900, () => { if (S.playing?.src === src) { E.sub.textContent = T('turn'); E.sub.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 }); } });
    src.onended = () => { if (S.playing?.src === src) { S.playing = null; E.againBtn.hidden = false; } };
    E.againBtn.hidden = true;
    return true;
  }
  function stopPlay() { const p = S.playing; S.playing = null; if (!p) return; try { p.src.stop(); } catch { /* not started */ } setTimeout(() => p.nodes.forEach((n) => { try { n.disconnect(); } catch { /* gone */ } }), 50); }

  // ---------------- mechanical sounds
  function click(speed) {
    if (!sound?.on) return; const ac = A.AC(), t = ac.currentTime, out = A.OUT();
    const len = Math.floor(ac.sampleRate * .03), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 6);
    const s = ac.createBufferSource(); s.buffer = b;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400 + speed * 1600; f.Q.value = 2.5;
    const g = ac.createGain(); g.gain.value = .45 - speed * .25;
    s.connect(f); f.connect(g); g.connect(out); s.start(t);
  }
  const chime = () => { [72, 76, 79, 84].forEach((m, k) => A.blip(440 * Math.pow(2, (m - 69) / 12), { dur: .7, gain: .05, when: k * .06 })); };
  const nope = () => { A.blip(155, { type: 'square', dur: .11, gain: .07 }); A.blip(116, { type: 'square', dur: .24, gain: .07, when: .13 }); };
  function printer(steps, gap) {
    if (!sound?.on) return; const ac = A.AC(), out = A.OUT(), t0 = ac.currentTime;
    for (let k = 0; k < steps; k++) {
      const o = ac.createOscillator(), g = ac.createGain(), t = t0 + k * gap;
      o.type = 'square'; o.frequency.value = 70 + (k % 2) * 9;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.035, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + gap * .8);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + gap);
    }
  }

  // ---------------- physics
  /** Launch at v0 (deg/s). The landing (S.target) was picked in preload(); the motion is a cubic ease-out from v0 to the lip
   *  of the next title, a hang, then a drop back into the slot. */
  function launch(v0) {
    if (S.phase !== 'idle') return refuse();
    A.want(); hissStart();
    v0 = clamp(v0, 700, 2600);
    const nat = v0 * 5.2 / 3, base = S.target * STEP + LIP * STEP;
    let D = ((base - S.th) % 360 + 360) % 360;
    while (D < nat * .85) D += 360;
    S.phase = 'spinning'; S.spin = { t: 0, from: S.th, D, dur: reduced ? 1.2 : 3 * D / v0, settle: 0 };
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
  function tickCheck(speed, late) {
    const k = Math.round(S.th / STEP);
    if (k !== S.lastTick) { S.lastTick = k; S.flap = 1; click(speed); grain(speed, late); }
  }
  function step(dt) {
    const sec = dt / 1000;
    if (S.phase === 'spinning') {
      const sp = S.spin; sp.t += sec;
      const u = clamp(sp.t / sp.dur), e = 1 - Math.pow(1 - u, 3), speed = clamp((1 - u) * (1 - u));
      S.th = sp.from + sp.D * e;
      tickCheck(speed, u > .82); hissLevel(.03 + .05 * speed);
      if (u >= 1) { S.phase = 'settle'; sp.settle = 0; sp.lip = S.th; sp.home = S.th - LIP * STEP; hissLevel(.012); }
    } else if (S.phase === 'settle') {
      const sp = S.spin; sp.settle += sec;
      if (sp.settle >= (reduced ? 0 : .35)) {
        const u = clamp((sp.settle - (reduced ? 0 : .35)) / (reduced ? .2 : .6)), c = 1.6;
        S.th = sp.lip + (sp.home - sp.lip) * (1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2)); tickCheck(.1, true);
        if (u >= 1) { S.th = sp.home; land(); }
      }
    }
    S.flap *= Math.exp(-sec * 16);
    render();
  }

  // drag / flick (before the spin only)
  L.on(E.drum, 'pointerdown', (e) => {
    if (S.phase !== 'idle') { if (S.phase === 'landed') refuse(); return; }
    E.drum.setPointerCapture?.(e.pointerId);
    S.drag = { y: e.clientY, t: performance.now(), v: 0 };
  });
  L.on(E.drum, 'pointermove', (e) => {
    if (!S.drag) return; const now = performance.now(), dth = (e.clientY - S.drag.y) * (180 / (Math.PI * R));
    S.th += dth; S.drag.v = S.drag.v * .6 + (dth / Math.max(1, now - S.drag.t)) * 1000 * .4;
    S.drag.y = e.clientY; S.drag.t = now; tickCheck(.4); render();
  });
  const dragEnd = () => { if (!S.drag) return; const v = S.drag.v; S.drag = null; if (Math.abs(v) > 250) launch(Math.abs(v) * 1.3); };
  L.on(E.drum, 'pointerup', dragEnd); L.on(E.drum, 'pointercancel', dragEnd);

  // ---------------- 3: landing + ticket
  function land() {
    S.phase = 'landed'; root.classList.remove('is-spinning'); root.classList.add('is-landed'); hissStop();
    const t = S.slots[S.target], n = 3 + Math.floor(Math.random() * 58), mins = 21 * 60 + 40 + n * 3 + Math.floor(Math.random() * 3);
    S.result = { ...t, n, tm: `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`, signed: false, added: S.added ? { id: S.added.id, song: S.added.song, artist: S.added.artist } : null };
    ls.set(KEY, S.result);
    chime(); render();
    E.spin.textContent = T('nospin'); E.spin.disabled = false; E.spin.classList.add('is-locked');
    E.sub.textContent = T('landed');
    if (!reduced) items[S.target].animate([{ filter: 'brightness(2.2)' }, { filter: 'none' }], { duration: 900, easing: EASE });
    L.later(250, () => backingTrack());
    L.later(reduced ? 100 : 650, () => printTicket(true));
  }
  function fillTicket() {
    const r = S.result;
    E.tkSong.textContent = r.song; E.tkArtist.textContent = r.artist;
    E.tkLine.textContent = T('tk.line', { n: r.n, t: r.tm });
    E.tkStub.textContent = T('tk.stub', { n: String(r.n).padStart(3, '0') });
    if (r.artwork) { E.art.src = r.artwork; E.art.hidden = false; E.art.onerror = () => (E.art.hidden = true); }
  }
  function printTicket(animate) {
    fillTicket(); root.classList.add('has-ticket');
    E.slot.hidden = false; E.actions.hidden = false; E.note.hidden = false;
    if (animate && !reduced) {
      const steps = 9, gap = .085; printer(steps, gap);
      const kf = []; for (let k = 0; k <= steps; k++) kf.push({ transform: `translateY(${(-100 + (100 * k) / steps).toFixed(1)}%)`, easing: 'steps(1,end)', offset: k / steps });
      E.ticket.animate(kf, { duration: steps * gap * 1000, fill: 'backwards' });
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
  function endHold() { if (S.signed || !holdA) return; holdA.onfinish = null; holdA.reverse(); E.hold.querySelector('i').getAnimations().forEach((a) => a.reverse()); }
  const signedRow = () => `<span class="rl-signed t-kicker">${H('signed')}</span><button class="kb-btn kb-pri" type="button" data-act="done">${H('done')}</button>`;
  function sign() {
    if (S.signed) return; S.signed = true; S.result.signed = true; ls.set(KEY, S.result);
    A.blip(1046, { dur: .18, gain: .08 }); A.blip(1568, { dur: .4, gain: .07, when: .09 });
    E.ticket.classList.add('is-signed');
    if (!reduced) E.ticket.animate([{ transform: 'none' }, { transform: 'translateY(4px) rotate(.4deg)' }, { transform: 'none' }], { duration: 320, easing: BACK });
    const again = E.againBtn; E.actions.innerHTML = signedRow(); E.actions.appendChild(again);
    E.actions.querySelector('[data-act="done"]').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: EASE });
  }
  L.on(E.hold, 'pointerdown', startHold);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => L.on(E.hold, ev, endHold));
  L.on(E.hold, 'keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) startHold(e); });
  L.on(E.hold, 'keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') endHold(); });

  L.on(root, 'click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || !root.contains(b)) return;
    const a = b.dataset.act;
    if (a === 'pick') pick(+b.dataset.i, b);
    else if (a === 'spin') { if (S.phase === 'idle') launch(1500 + Math.random() * 500); else if (S.phase === 'landed') refuse(); }
    else if (a === 'again') { A.want(); if (!S.tFull && S.result) S.tFull = decode(S.result); backingTrack(); }
    else if (a === 'done') {
      stopPlay(); const r = S.result;
      onDone({ song: r.song, artist: r.artist, artwork: r.artwork, previewUrl: r.previewUrl, queue: r.n, eta: r.tm, signed: S.signed, addedSong: r.added || (S.added && { id: S.added.id, song: S.added.song, artist: S.added.artist }) || null });
    }
  });
  L.on(root, 'keydown', (e) => e.stopPropagation());

  // ---------------- restore: a spin already happened on this device (no re-spins, even after a reload)
  const saved = ls.get(KEY, null);
  const hasMine = (await pool.list()).some((t) => t.by === me);
  if (saved?.song) {
    S.result = saved; S.signed = !!saved.signed;
    await toSpin(false);
    let i = S.slots.findIndex((t) => t.id === saved.id); if (i < 0) { S.slots[0] = saved; items[0].querySelector('.rl-t').textContent = saved.song; items[0].querySelector('.rl-a').textContent = saved.artist; i = 0; }
    S.target = i; S.th = i * STEP; S.phase = 'landed'; root.classList.add('is-landed');
    E.spin.textContent = T('nospin'); E.spin.classList.add('is-locked'); E.sub.textContent = T('landed');
    printTicket(false); E.againBtn.hidden = false;
    if (S.signed) { E.sig.style.strokeDashoffset = 0; E.ticket.classList.add('is-signed'); const again = E.againBtn; E.actions.innerHTML = signedRow(); E.actions.appendChild(again); }
  } else if (hasMine) await toSpin(false);

  const ro = new ResizeObserver(() => { layout(); render(); }); ro.observe(E.drum);
  render();

  let raf = 0, last = 0;
  function loop(now) { raf = requestAnimationFrame(loop); const dt = last ? Math.min(50, now - last) : 16; last = now; if (S.phase === 'spinning' || S.phase === 'settle' || S.flap > .001) step(dt); }

  return {
    start() {
      if (dead || S.running) return; S.running = true; last = 0; raf = requestAnimationFrame(loop);
      if (!S.started) { S.started = true; root.querySelectorAll('.rl-add [data-r]').forEach((n, i) => n.animate(reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(34px)' }, { opacity: 1, transform: 'none' }], { duration: reduced ? 400 : 1000, delay: 80 + i * 75, easing: EASE, fill: 'backwards' })); }
    },
    stop() { S.running = false; cancelAnimationFrame(raf); stopPlay(); hissStop(); },
    destroy() { this.stop(); dead = true; searchAbort?.abort(); clearTimeout(searchTimer); L.abort(); ro.disconnect(); root.remove(); rmCss(); A.close(); },
    reset: resetLocal,
    get state() { return { phase: S.phase, result: S.result, signed: S.signed, index: items.length ? idxAt(S.th) : -1, target: S.target, slots: S.slots.length, grains: S.grains.length, tGrain: !!S.tGrain }; },
    _advance(ms) { const ticks = []; for (let t = 0; t < ms; t += 16) { const k = S.lastTick; step(16); if (S.lastTick !== k) ticks.push(Math.round(t)); } return ticks; }, // test hook
  };
}
