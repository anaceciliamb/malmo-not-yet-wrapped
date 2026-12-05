// Stand-in games. Same contract as the real ones: mount(el, { onDone }) -> { destroy }.
// To plug a real game in, change ONE line in GAMES below, e.g.
//   drink: (el, o) => import('../../games/drink/game.js').then((m) => m.default(el, o)),
//   dumplings: (el, o) => import('../../games/stack/game.js').then((m) => m.default(el, { ...o, onDone: (r) => o.onDone(fromStack(r)) })),
//   karaoke: (el, o) => import('../../karaoke/roulette.js').then((m) => m.default(el, o)),
// Payloads: drink { name, colors[], shaken, art } · dumplings { count, coatings[] } · karaoke { song, artist, queue, eta }
import { COATINGS } from './bg.js';

export const SWATCHES = ['#c8ff3d', '#ffb13d', '#ff3d9a', '#2ec5ff', '#8a3dff', '#eafcff', '#ff3d2a', '#19e6b0'];
export const DRINK_NAMES = ['Late fee', 'Out of office', 'Reply all', 'Soft launch', 'Blue hour', 'Last call', 'Final draft', 'Night shift'];
export const SONGS = [
  ['Don’t Stop Me Now', 'Queen'], ['Dancing on My Own', 'Robyn'], ['Dancing Queen', 'ABBA'], ['Total Eclipse of the Heart', 'Bonnie Tyler'],
  ['Since U Been Gone', 'Kelly Clarkson'], ['I Wanna Dance with Somebody', 'Whitney Houston'], ['The Final Countdown', 'Europe'],
  ['Mr. Brightside', 'The Killers'], ['Toxic', 'Britney Spears'], ['Africa', 'Toto'], ['Last Christmas', 'Wham!'], ['Call Me Maybe', 'Carly Rae Jepsen'],
];

// dinner result -> coatings. count decides how many; a stable shuffle keyed by count decides which.
export function coatingsFor(count, seed = count) {
  const ids = COATINGS.map((c) => c.id); let s = seed * 2654435761 >>> 0;
  for (let i = ids.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) >>> 0; const j = s % (i + 1); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return Array.from({ length: count }, (_, i) => ids[i % ids.length]);
}
export const etaFor = (queue) => { const m = 20 * 60 + 30 + queue * 4; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function drink(el, { onDone, copy }) {
  const c = copy.drink;
  const picked = []; let shaken = true;
  const root = h(`<div class="g g-drink">
    <p class="g-k">${esc(c.step1)}</p>
    <div class="sw-grid">${SWATCHES.map((s, i) => `<button type="button" class="sw" data-i="${i}" style="--c:${s}" aria-pressed="false" aria-label="${esc(c.colour)} ${i + 1}"><i></i></button>`).join('')}</div>
    <p class="g-k">${esc(c.step2)}</p>
    <div class="seg" role="group"><button type="button" aria-pressed="true" data-v="1">${esc(c.shaken)}</button><button type="button" aria-pressed="false" data-v="0">${esc(c.stirred)}</button></div>
    <label class="g-k" for="g-name">${esc(c.step3)}</label>
    <input id="g-name" class="g-in" maxlength="18" autocomplete="off" spellcheck="false" placeholder="${esc(DRINK_NAMES[Math.floor(Math.random() * DRINK_NAMES.length)])}">
    <button type="button" class="btn g-done" disabled>${esc(c.done)}</button>
  </div>`);
  const done = root.querySelector('.g-done'), name = root.querySelector('.g-in');
  const sync = () => {
    root.querySelectorAll('.sw').forEach((b) => { const k = picked.indexOf(+b.dataset.i); b.setAttribute('aria-pressed', k >= 0); b.querySelector('i').textContent = k >= 0 ? k + 1 : ''; });
    done.disabled = picked.length < 2;
  };
  root.querySelector('.sw-grid').addEventListener('click', (e) => {
    const b = e.target.closest('.sw'); if (!b) return; const i = +b.dataset.i, k = picked.indexOf(i);
    if (k >= 0) picked.splice(k, 1); else { if (picked.length === 3) picked.shift(); picked.push(i); }
    sync();
  });
  root.querySelector('.seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; shaken = b.dataset.v === '1'; root.querySelectorAll('.seg button').forEach((x) => x.setAttribute('aria-pressed', x === b)); });
  done.addEventListener('click', () => onDone({ name: (name.value.trim() || name.placeholder), colors: picked.map((i) => SWATCHES[i]), shaken, art: null }));
  el.appendChild(root);
  return { destroy: () => root.remove() };
}

function dumplings(el, { onDone, copy }) {
  const c = copy.dumplings; let n = 3 + Math.floor(Math.random() * 3);
  const root = h(`<div class="g g-dump">
    <p class="g-k">${esc(c.step1)}</p>
    <div class="stepper"><button type="button" class="st" data-d="-1" aria-label="${esc(c.less)}">−</button><output class="st-n">${n}</output><button type="button" class="st" data-d="1" aria-label="${esc(c.more)}">+</button></div>
    <p class="g-note"></p>
    <button type="button" class="btn g-done">${esc(c.done)}</button>
  </div>`);
  const out = root.querySelector('.st-n'), note = root.querySelector('.g-note');
  const sync = () => { out.textContent = n; note.textContent = coatingsFor(n).map((id) => COATINGS.find((x) => x.id === id).name).join(', ') + '.'; };
  root.querySelector('.stepper').addEventListener('click', (e) => { const b = e.target.closest('.st'); if (!b) return; n = Math.max(2, Math.min(6, n + +b.dataset.d)); sync(); });
  root.querySelector('.g-done').addEventListener('click', () => onDone({ count: n, coatings: coatingsFor(n) }));
  sync(); el.appendChild(root);
  return { destroy: () => root.remove() };
}

function karaoke(el, { onDone, copy, reduced }) {
  const c = copy.karaoke; let cur = null, timer = 0;
  const root = h(`<div class="g g-kar">
    <p class="g-k">${esc(c.step1)}</p>
    <div class="reel" aria-live="polite"><b class="reel-s">—</b><span class="reel-a">&nbsp;</span></div>
    <div class="g-row"><button type="button" class="btn alt g-spin">${esc(c.spin)}</button><button type="button" class="btn g-done" disabled>${esc(c.done)}</button></div>
  </div>`);
  const s = root.querySelector('.reel-s'), a = root.querySelector('.reel-a'), done = root.querySelector('.g-done'), spin = root.querySelector('.g-spin');
  const show = (i) => { s.textContent = SONGS[i][0]; a.textContent = SONGS[i][1]; };
  spin.addEventListener('click', () => {
    clearTimeout(timer); done.disabled = true; spin.disabled = true;
    const end = Math.floor(Math.random() * SONGS.length); let i = Math.floor(Math.random() * SONGS.length), k = 0; const N = reduced ? 0 : 16;
    const step = () => { if (k >= N) { show(end); cur = end; done.disabled = false; spin.disabled = false; spin.textContent = c.again; return; } i = (i + 1) % SONGS.length; show(i); k++; timer = setTimeout(step, 40 + k * k * 1.4); };
    step();
  });
  done.addEventListener('click', () => { const q = 7 + Math.floor(Math.random() * 24); onDone({ song: SONGS[cur][0], artist: SONGS[cur][1], queue: q, eta: etaFor(q) }); });
  el.appendChild(root);
  return { destroy: () => { clearTimeout(timer); root.remove(); } };
}

// one function per stop: swap any of these for the real game (see top of file)
export const GAMES = { drink, dumplings, karaoke };
