// One function per stop. Same contract as the real games: mount(el, { onDone, sfx, reduced }) -> cleanup().
// Payloads (BRIEF-v4):  drink { name, colors[], shaken, art }   dumplings { count, coatings[] }   karaoke { song, artist, preview, line }
//
// Swapping in the real games is one function each, e.g.
//   drink: async (el, o) => { const m = await import('../../games/drink/game.js');
//                             const g = await m.default(el, { onDone: (p) => o.onDone(adapt.drink(p)), reduced: o.reduced });
//                             return () => g?.destroy?.(); },
//   dumplings: '../../games/stack/game.js'   -> adapt.stack
//   karaoke:   '../../karaoke/roulette.js'   -> adapt.roulette (then findSong() for the preview)
import { copy, T, bindCopy } from './copy.js';
import { COATING_IDS } from './elements.js';

const C = copy.stub;
const R = (a, b) => a + Math.random() * (b - a);
const pickN = (arr, n) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const SWATCHES = ['#c8ff3d', '#ffb13d', '#ff3d9a', '#2ec5ff', '#8a3dff', '#eafcff', '#ff4f3d', '#19e6b0'];
export const SONGS = [
  ['Don’t Stop Me Now', 'Queen'], ['Dancing Queen', 'ABBA'], ['Dancing On My Own', 'Robyn'], ['Mr. Brightside', 'The Killers'],
  ['Take On Me', 'a-ha'], ['I Wanna Dance with Somebody', 'Whitney Houston'], ['Total Eclipse of the Heart', 'Bonnie Tyler'],
  ['Since U Been Gone', 'Kelly Clarkson'], ['Waterloo', 'ABBA'], ['Livin’ on a Prayer', 'Bon Jovi'], ['Call Me Maybe', 'Carly Rae Jepsen'],
  ['Wannabe', 'Spice Girls'], ['Africa', 'Toto'], ['Toxic', 'Britney Spears'],
];

// iTunes Search API (CORS ok): the real track name, artist and a 30 s preview url
const norm = (s) => String(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export async function findSong(song, artist, { timeout = 4000 } = {}) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(`${song} ${artist}`)}&entity=song&limit=8`;
    const res = await fetch(url, { signal: ctl.signal });
    const j = await res.json();
    const list = (j.results || []).filter((x) => x.previewUrl);
    const best = list.find((x) => norm(x.artistName).includes(norm(artist)) && norm(x.trackName).startsWith(norm(song).slice(0, 8)))
      || list.find((x) => norm(x.artistName).includes(norm(artist))) || null;
    return best ? { song: best.trackName.replace(/\s*\((Remastered|Remaster|\d{4} Remaster)[^)]*\)/i, '').replace(/\s*-\s*\d{4} Remaster.*$/i, ''), artist: best.artistName, preview: best.previewUrl } : { song, artist, preview: null };
  } catch (e) { return { song, artist, preview: null }; } finally { clearTimeout(t); }
}

// payload adapters for the real games (shapes from their onDone comments)
export const adapt = {
  drink: (p) => ({ name: p.name, colors: p.colors, shaken: !!p.shaken, art: p.art || null }),
  stack: (p) => { const n = Math.max(1, Math.min(6, p.stacked || p.dropped || 3)); return { count: n, coatings: pickN(COATING_IDS, n) }; },
  roulette: (p) => ({ song: p.song, artist: p.artist, preview: p.preview ?? null }),
};

// ------------------------------------------------------------------ drink stand-in
function drink(el, { onDone, sfx }) {
  const sel = []; let shaken = true;
  el.innerHTML = `
    ${T('stub.drink.title', 'h2', 'g-title')}
    <div class="g-glass" aria-hidden="true"><i></i></div>
    ${T('stub.drink.colors', 'p', 'g-label')}
    <div class="g-swatches" role="group" aria-label="${C.drink.colors}">
      ${SWATCHES.map((c) => `<button type="button" class="g-sw" style="--c:${c}" data-c="${c}" aria-pressed="false" aria-label="${c}"><b></b></button>`).join('')}
    </div>
    <div class="g-seg" role="radiogroup">
      <button type="button" role="radio" aria-checked="true" data-s="1">${T('stub.drink.shaken')}</button>
      <button type="button" role="radio" aria-checked="false" data-s="0">${T('stub.drink.layered')}</button>
    </div>
    <label class="g-field">${T('stub.drink.name')}<input type="text" maxlength="22" placeholder="${C.drink.namePh}" autocomplete="off" spellcheck="false"></label>
    <button type="button" class="g-go" disabled>${T('stub.drink.go')}</button>`;
  bindCopy(el);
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
  el.innerHTML = `${T('stub.dumplings.title', 'h2', 'g-title')}${T('stub.dumplings.sub', 'p', 'g-sub')}<button type="button" class="g-go">${T('stub.dumplings.go')}</button>`;
  bindCopy(el);
  el.querySelector('.g-go').addEventListener('click', () => { const n = Math.round(R(3, 6.49)); onDone({ count: n, coatings: pickN(COATING_IDS, n) }); });
  return () => {};
}

// ------------------------------------------------------------------ karaoke stand-in: the drum lands on a song; iTunes gives its preview
function karaoke(el, { onDone, sfx, reduced }) {
  el.innerHTML = `${T('stub.karaoke.title', 'h2', 'g-title')}${T('stub.karaoke.sub', 'p', 'g-sub')}
    <div class="g-drum" aria-live="polite"><div class="g-song">—</div><div class="g-artist">&nbsp;</div></div>
    <div class="g-row"><button type="button" class="g-go g-spin">${T('stub.karaoke.spin')}</button><button type="button" class="g-go g-take" hidden>${T('stub.karaoke.take')}</button></div>`;
  bindCopy(el);
  const song = el.querySelector('.g-song'), artist = el.querySelector('.g-artist'), spin = el.querySelector('.g-spin'), take = el.querySelector('.g-take'), drum = el.querySelector('.g-drum');
  let res = null, timer = 0, alive = true, audio = null;
  const stopAudio = () => { if (audio) { audio.pause(); audio.src = ''; audio = null; } };
  spin.addEventListener('click', () => {
    stopAudio();
    spin.disabled = true; take.hidden = true; res = null;
    const target = SONGS[Math.floor(Math.random() * SONGS.length)];
    const found = findSong(target[0], target[1]);
    let i = Math.floor(Math.random() * SONGS.length), n = reduced ? 1 : 16, d = 40, got = null;
    found.then((r) => { got = r; });
    const tickf = () => {
      if (!alive) return;
      if (--n > 0 || !got) {
        i = (i + 1 + Math.floor(Math.random() * 3)) % SONGS.length;
        song.textContent = SONGS[i][0]; artist.textContent = SONGS[i][1]; sfx?.tick();
        d = Math.min(d * 1.16, 260); timer = setTimeout(tickf, d); return;
      }
      res = got;
      song.textContent = res.song; artist.textContent = res.artist;
      drum.classList.add('landed');
      spin.disabled = false; spin.innerHTML = T('stub.karaoke.again'); bindCopy(spin); take.hidden = false; take.focus();
      if (res.preview && sfx?.on) { audio = new Audio(res.preview); audio.volume = .5; audio.play().catch(() => {}); timer = setTimeout(stopAudio, 6000); }
    };
    drum.classList.remove('landed'); tickf();
  });
  take.addEventListener('click', () => { if (!res) return; stopAudio(); onDone({ song: res.song, artist: res.artist, preview: res.preview, line: copy.ticket.line }); });
  return () => { alive = false; clearTimeout(timer); stopAudio(); };
}

export const GAMES = { drink, dumplings, karaoke };
