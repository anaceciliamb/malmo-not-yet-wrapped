// One function per stop. Same contract as the real games: mount(el, { onDone, sfx, reduced }) -> cleanup().
// Payloads:  office  { name, colors[], shaken, art }    sajja  { count, coatings[] }    camping  { song, artist, queue, eta }
//
// Swapping in the real games is one function each, e.g.
//   office: async (el, o) => { const m = await import('../../games/drink/game.js');
//                              const g = await m.default(el, { onDone: (p) => o.onDone(adapt.drink(p)), reduced: o.reduced });
//                              return () => g?.destroy?.(); },
//   sajja:   '../../games/stack/game.js'        -> adapt.stack
//   camping: '../../karaoke/roulette.js'        -> adapt.roulette
import { copy } from './copy.js';
import { COATING_IDS } from './charms.js';

const C = copy.stub;
const R = (a, b) => a + Math.random() * (b - a);
const pickN = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const etaFor = (q) => { const m = 21 * 60 + 20 + q * 6; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

export const SWATCHES = ['#c8ff3d', '#ffb13d', '#ff3d9a', '#2ec5ff', '#8a3dff', '#eafcff', '#ff4f3d', '#19e6b0'];
export const SONGS = [
  ['Don’t Stop Me Now', 'Queen'], ['Dancing Queen', 'ABBA'], ['Dancing On My Own', 'Robyn'], ['Mr. Brightside', 'The Killers'],
  ['Take On Me', 'a-ha'], ['I Wanna Dance with Somebody', 'Whitney Houston'], ['Total Eclipse of the Heart', 'Bonnie Tyler'],
  ['Since U Been Gone', 'Kelly Clarkson'], ['Waterloo', 'ABBA'], ['Livin’ on a Prayer', 'Bon Jovi'],
];

// payload adapters for the real games (shapes from their onDone comments)
export const adapt = {
  drink: (p) => ({ name: p.name, colors: p.colors, shaken: !!p.shaken, art: p.art || null }),
  stack: (p) => { const n = Math.max(1, Math.min(6, p.stacked || p.dropped || 3)); return { count: n, coatings: pickN(COATING_IDS, n) }; },
  roulette: (p) => ({ song: p.song, artist: p.artist, queue: p.queue, eta: p.eta }),
};

// ------------------------------------------------------------------ drink stand-in
function drink(el, { onDone, sfx }) {
  const sel = []; let shaken = true;
  el.innerHTML = `
    <h2 class="g-title">${C.drink.title}</h2>
    <div class="g-glass" aria-hidden="true"><i></i></div>
    <p class="g-label">${C.drink.colors}</p>
    <div class="g-swatches" role="group" aria-label="${C.drink.colors}">
      ${SWATCHES.map((c) => `<button type="button" class="g-sw" style="--c:${c}" data-c="${c}" aria-pressed="false" aria-label="${c}"><b></b></button>`).join('')}
    </div>
    <div class="g-seg" role="radiogroup">
      <button type="button" role="radio" aria-checked="true" data-s="1">${C.drink.shaken}</button>
      <button type="button" role="radio" aria-checked="false" data-s="0">${C.drink.layered}</button>
    </div>
    <label class="g-field"><span>${C.drink.name}</span><input type="text" maxlength="22" placeholder="${C.drink.namePh}" autocomplete="off" spellcheck="false"></label>
    <button type="button" class="g-go" disabled>${C.drink.go}</button>`;
  const glass = el.querySelector('.g-glass i'), go = el.querySelector('.g-go'), input = el.querySelector('input');
  const paint = () => {
    const cs = sel.length ? sel : ['rgba(255,255,255,.08)'];
    glass.style.background = shaken || cs.length < 2
      ? `linear-gradient(0deg, ${cs.join(',')})`
      : `linear-gradient(0deg, ${cs.map((c, i) => `${c} ${(i / cs.length) * 100}%, ${c} ${((i + 1) / cs.length) * 100}%`).join(',')})`;
    el.querySelectorAll('.g-sw').forEach((b) => { const i = sel.indexOf(b.dataset.c); b.setAttribute('aria-pressed', i >= 0); b.querySelector('b').textContent = i >= 0 ? i + 1 : ''; });
    go.disabled = sel.length < 2;
  };
  el.querySelectorAll('.g-sw').forEach((b) => b.addEventListener('click', () => {
    const c = b.dataset.c, i = sel.indexOf(c);
    if (i >= 0) sel.splice(i, 1); else { if (sel.length >= 3) sel.shift(); sel.push(c); }
    sfx?.tick(); paint();
  }));
  el.querySelectorAll('.g-seg button').forEach((b) => b.addEventListener('click', () => {
    shaken = b.dataset.s === '1'; el.querySelectorAll('.g-seg button').forEach((x) => x.setAttribute('aria-checked', x === b)); sfx?.tick(); paint();
  }));
  go.addEventListener('click', () => onDone({ name: input.value.trim() || C.drink.noname, colors: sel.slice(), shaken, art: null }));
  paint();
  return () => {};
}

// ------------------------------------------------------------------ dumplings stand-in
function dumplings(el, { onDone }) {
  el.innerHTML = `<h2 class="g-title">${C.dumplings.title}</h2><p class="g-sub">${C.dumplings.sub}</p><button type="button" class="g-go">${C.dumplings.go}</button>`;
  el.querySelector('.g-go').addEventListener('click', () => { const n = Math.round(R(3, 6.49)); onDone({ count: n, coatings: pickN(COATING_IDS, n) }); });
  return () => {};
}

// ------------------------------------------------------------------ karaoke stand-in
function karaoke(el, { onDone, sfx, reduced }) {
  el.innerHTML = `<h2 class="g-title">${C.karaoke.title}</h2><p class="g-sub">${C.karaoke.sub}</p>
    <div class="g-drum" aria-live="polite"><div class="g-song">—</div><div class="g-artist">&nbsp;</div></div>
    <div class="g-row"><button type="button" class="g-go g-spin">${C.karaoke.spin}</button><button type="button" class="g-go g-take" hidden>${C.karaoke.take}</button></div>`;
  const song = el.querySelector('.g-song'), artist = el.querySelector('.g-artist'), spin = el.querySelector('.g-spin'), take = el.querySelector('.g-take');
  let res = null, timer = 0, alive = true;
  spin.addEventListener('click', () => {
    spin.disabled = true; take.hidden = true; let i = Math.floor(Math.random() * SONGS.length), n = reduced ? 1 : 16, d = 40;
    const tickf = () => {
      if (!alive) return;
      i = (i + 1 + Math.floor(Math.random() * 3)) % SONGS.length;
      song.textContent = SONGS[i][0]; artist.textContent = SONGS[i][1]; sfx?.tick();
      if (--n > 0) { d *= 1.16; timer = setTimeout(tickf, d); return; }
      const q = Math.round(R(3, 24)); res = { song: SONGS[i][0], artist: SONGS[i][1], queue: q, eta: etaFor(q) };
      el.querySelector('.g-drum').classList.add('landed');
      spin.disabled = false; spin.textContent = C.karaoke.again; take.hidden = false; take.focus();
    };
    el.querySelector('.g-drum').classList.remove('landed'); tickf();
  });
  take.addEventListener('click', () => res && onDone(res));
  return () => { alive = false; clearTimeout(timer); };
}

export const GAMES = { office: drink, sajja: dumplings, camping: karaoke };
export const DEMOS = [
  { name: 'Maja', results: { office: { name: 'Pink static', colors: ['#ff3d9a', '#ffb13d'], shaken: true }, sajja: { count: 5, coatings: ['goldleaf', 'enamel', 'titanium', 'rosegold', 'holo'] }, camping: { song: 'Dancing Queen', artist: 'ABBA', queue: 4, eta: etaFor(4) } } },
  { name: 'Elias', results: { office: { name: 'Office hours', colors: ['#8a3dff', '#2ec5ff', '#eafcff'], shaken: false }, sajja: { count: 4, coatings: ['oilslick', 'rosegold', 'holo', 'titanium'] }, camping: { song: 'Mr. Brightside', artist: 'The Killers', queue: 11, eta: etaFor(11) } } },
  { name: 'Noor', results: { office: { name: 'Lime light', colors: ['#c8ff3d', '#19e6b0'], shaken: true }, sajja: { count: 6, coatings: ['holo', 'goldleaf', 'oilslick', 'enamel', 'titanium', 'rosegold'] }, camping: { song: 'Dancing On My Own', artist: 'Robyn', queue: 7, eta: etaFor(7) } } },
  { name: 'Viktor', results: { office: { name: 'Last train', colors: ['#ff4f3d', '#ffb13d', '#ff3d9a'], shaken: false }, sajja: { count: 3, coatings: ['enamel', 'goldleaf', 'titanium'] }, camping: { song: 'Total Eclipse of the Heart', artist: 'Bonnie Tyler', queue: 16, eta: etaFor(16) } } },
];
export { esc };
