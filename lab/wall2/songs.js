// iTunes Search API lookup for 30 s preview URLs. Cached in localStorage; a few requests at a time.
const CACHE = 'malmo.wall.previews.v1';
let cache = {};
try { cache = JSON.parse(localStorage.getItem(CACHE) || '{}') || {}; } catch (e) { cache = {}; }
const saveCache = () => { try { localStorage.setItem(CACHE, JSON.stringify(cache)); } catch (e) { /* ignore */ } };
export const clearSongCache = () => { cache = {}; try { localStorage.removeItem(CACHE); } catch (e) { /* ignore */ } };

const keyOf = (k) => `${k.song}|${k.artist}`.toLowerCase();
const norm = (s) => String(s || '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, '').replace(/[^a-z0-9åäöé ]/g, ' ').replace(/\s+/g, ' ').trim();

let active = 0;
const queue = [];
const pump = () => {
  while (active < 3 && queue.length) {
    const job = queue.shift(); active++;
    job().finally(() => { active--; pump(); });
  }
};
const limited = (fn) => new Promise((res) => { queue.push(() => fn().then(res, () => res(null))); pump(); });

async function search(k) {
  const term = encodeURIComponent(`${k.song} ${k.artist}`);
  const r = await fetch(`https://itunes.apple.com/search?term=${term}&media=music&entity=song&limit=8`);
  if (!r.ok) return null;
  const { results = [] } = await r.json();
  const s = norm(k.song), a = norm(k.artist);
  const withPreview = results.filter((x) => x.previewUrl);
  const best = withPreview.find((x) => norm(x.trackName).startsWith(s) && norm(x.artistName).includes(a))
    || withPreview.find((x) => norm(x.trackName).startsWith(s))
    || withPreview[0];
  return best ? best.previewUrl : null;
}

// -> previewUrl | null
export function previewFor(k) {
  if (!k || !k.song) return Promise.resolve(null);
  if (k.preview) return Promise.resolve(k.preview);
  const key = keyOf(k);
  if (key in cache) return Promise.resolve(cache[key]);
  return limited(() => search(k)).then((url) => {
    if (url) { cache[key] = url; saveCache(); }
    return url;
  });
}
