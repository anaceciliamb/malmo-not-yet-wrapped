// Stand-in games for flow A. Same contract as the real ones: mount(el, { onDone, sound, reduced }) -> cleanup.
// Payloads match what the flow needs:
//   drink     { name, colors[], shaken, art }
//   dumplings { count, coatings[] }      coatings: ids from props.js COATINGS
//   karaoke   { song, artist, queue, eta }
//
// To plug in the real games, swap one line per stop in GAMES at the bottom, e.g.
//   drink: real('../../games/drink/game.js', (p) => ({ name: p.name, colors: p.colors, shaken: p.shaken, art: p.art })),
//   dumplings: real('../../games/stack/game.js', (p) => ({ count: clamp(p.stacked, 1, 6), coatings: coatingsFor(p) })),
//   karaoke: real('../../karaoke/roulette.js', (p) => ({ song: p.song, artist: p.artist, queue: p.queue, eta: p.eta })),

const pickN = (arr, n) => Array.from({ length: n }, () => arr[Math.floor(Math.random() * arr.length)]);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const COAT_IDS = ['titanium', 'oilslick', 'rosegold', 'goldleaf', 'holo', 'candy'];
// real stack game -> coatings: a tidy tower earns the precious ones, a topple earns the wild ones
export function coatingsFor(p) {
  const n = Math.max(1, Math.min(6, p.stacked ?? p.count ?? 3));
  const pool = p.toppled ? ['oilslick', 'holo', 'candy', 'titanium'] : ['goldleaf', 'rosegold', 'titanium', 'holo'];
  return Array.from({ length: n }, (_, i) => pool[(i + (p.height ? Math.round(p.height * 10) : 0)) % pool.length]);
}

const SWATCHES = ['#c8ff3d', '#ffb13d', '#ff3d9a', '#2ec5ff', '#7b5cff', '#ff5a1f', '#19e6b0', '#f6f1ea'];
const NAMES = ['Blue Hour', 'Out of Office', 'Late Reply', 'Second Round', 'Night Shift', 'Polar Night', 'Small Talk'];
export const SONGS = [
  ['Don’t Stop Me Now', 'Queen'], ['Dancing Queen', 'ABBA'], ['Euphoria', 'Loreen'], ['Africa', 'Toto'],
  ['Total Eclipse of the Heart', 'Bonnie Tyler'], ['Dancing On My Own', 'Robyn'], ['Mr. Brightside', 'The Killers'], ['Take On Me', 'a-ha'],
];

export function drinkStub(el, { onDone, copy: c }) {
  let picked = [], shaken = true;
  el.innerHTML = `
    <h2 class="g-h">${esc(c.title)}</h2><p class="g-sub">${esc(c.sub)}</p>
    <div class="g-sw" role="group" aria-label="${esc(c.colours)}">${SWATCHES.map((s, i) => `<button class="sw" data-i="${i}" style="--c:${s}" aria-pressed="false" aria-label="${esc(c.colour)} ${i + 1}"><span></span></button>`).join('')}</div>
    <div class="g-seg" role="radiogroup" aria-label="${esc(c.method)}">
      <button role="radio" aria-checked="true" data-v="1">${esc(c.shaken)}</button><button role="radio" aria-checked="false" data-v="0">${esc(c.layered)}</button></div>
    <label class="g-lab"><span>${esc(c.nameLabel)}</span><input class="g-in" maxlength="22" autocomplete="off" spellcheck="false" placeholder="${esc(c.namePh)}"></label>
    <button class="g-go" disabled>${esc(c.done)}</button>`;
  const sws = [...el.querySelectorAll('.sw')], input = el.querySelector('.g-in'), go = el.querySelector('.g-go');
  input.value = NAMES[Math.floor(Math.random() * NAMES.length)];
  const sync = () => {
    sws.forEach((b, i) => { const k = picked.indexOf(i); b.setAttribute('aria-pressed', k >= 0); b.querySelector('span').textContent = k >= 0 ? k + 1 : ''; });
    go.disabled = picked.length < 2 || !input.value.trim();
  };
  sws.forEach((b, i) => b.addEventListener('click', () => { const k = picked.indexOf(i); if (k >= 0) picked.splice(k, 1); else if (picked.length < 3) picked.push(i); sync(); }));
  el.querySelectorAll('.g-seg button').forEach((b) => b.addEventListener('click', () => { shaken = b.dataset.v === '1'; el.querySelectorAll('.g-seg button').forEach((x) => x.setAttribute('aria-checked', x === b)); }));
  input.addEventListener('input', sync);
  go.addEventListener('click', () => onDone({ name: input.value.trim(), colors: picked.map((i) => SWATCHES[i]), shaken, art: null }));
  sync();
  return () => { el.innerHTML = ''; };
}

export function dumplingsStub(el, { onDone, copy: c }) {
  el.innerHTML = `<h2 class="g-h">${esc(c.title)}</h2><p class="g-sub">${esc(c.sub)}</p><button class="g-go">${esc(c.done)}</button>`;
  el.querySelector('.g-go').addEventListener('click', () => { const count = 3 + Math.floor(Math.random() * 3); onDone({ count, coatings: pickN(COAT_IDS, count) }); });
  return () => { el.innerHTML = ''; };
}

export function karaokeStub(el, { onDone, copy: c, sound, reduced }) {
  el.innerHTML = `<h2 class="g-h">${esc(c.title)}</h2><p class="g-sub">${esc(c.sub)}</p>
    <div class="g-reel" aria-live="polite"><div class="g-song">—</div><div class="g-art"></div></div>
    <button class="g-go">${esc(c.spin)}</button>`;
  const song = el.querySelector('.g-song'), art = el.querySelector('.g-art'), go = el.querySelector('.g-go');
  let timer = 0, result = null;
  go.addEventListener('click', () => {
    if (result) { onDone(result); return; }
    go.disabled = true;
    const pick = SONGS[Math.floor(Math.random() * SONGS.length)];
    const queue = 2 + Math.floor(Math.random() * 18), min = 20 * 60 + 30 + queue * 4, eta = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
    let n = reduced ? 0 : 16, i = 0;
    const step = () => {
      if (n-- > 0) { const s = SONGS[i++ % SONGS.length]; song.textContent = s[0]; art.textContent = s[1]; sound?.play('tick'); timer = setTimeout(step, 40 + (16 - n) * 9); return; }
      song.textContent = pick[0]; art.textContent = `${pick[1]} · ${c.no} ${String(queue).padStart(2, '0')} · ${c.approx} ${eta}`;
      sound?.play('done');
      result = { song: pick[0], artist: pick[1], queue, eta };
      go.disabled = false; go.textContent = c.done; go.focus();
    };
    step();
  });
  return () => { clearTimeout(timer); el.innerHTML = ''; };
}

// One function per stop. Each returns a cleanup.
export const GAMES = { drink: drinkStub, dumplings: dumplingsStub, karaoke: karaokeStub };

// helper for the real ones (kept here so swapping is one line per stop)
export const real = (path, adapt) => (el, o) => {
  let off = () => {};
  import(path).then((m) => { const r = m.default(el, { ...o, onDone: (p) => o.onDone(adapt(p)) }); off = typeof r === 'function' ? r : (r?.destroy?.bind(r) || off); });
  return () => off();
};
