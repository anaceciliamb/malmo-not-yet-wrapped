// The shared wall (Vercel Blob behind /api). Every page asks once for the state: text overrides, passes, posters.
// If the API isn't there (local preview, store not connected, offline) everything returns null and the pages
// fall back to this device only.
const ttl = (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
const json = async (url, opts = {}, ms = 3500) => {
  try { const r = await fetch(url, { cache: 'no-store', signal: ttl(ms), ...opts }); return r.ok ? await r.json() : null; }
  catch { return null; }
};

// Passes go to everyone's wall. Set to false to keep new passes on the phone that made them (testing).
export const PASSES_SHARED = true;

let cached = null;
/** { copy, wall, posters } or null. fresh: skip the few-second edge cache (after a change). */
export function state({ fresh = false } = {}) {
  if (fresh) return (cached = json('/api/state?fresh=1'));
  // the page head starts this fetch early (window.__state0); use it once, else fetch now
  if (!cached && window.__state0) { cached = window.__state0; window.__state0 = null; }
  return (cached ||= json('/api/state'));
}

const send = (url, method, data, opts = {}) => json(url, {
  method, headers: data ? { 'Content-Type': 'application/json' } : undefined, body: data ? JSON.stringify(data) : undefined, ...opts,
}, 20000);

export const putCopy = (copy) => send('/api/copy', 'PUT', { copy });
export const addPass = (entry) => {
  if (!PASSES_SHARED) return Promise.resolve(null);
  const { drink, dumplings, you, sent, demo, ...rest } = entry || {};   // you/sent/demo: this device's bookkeeping, not part of the pass
  const strip = (o) => { if (!o || typeof o !== 'object') return o; const { art, ...r } = o; return r; };
  const body = { entry: { ...rest, drink: strip(drink), dumplings: strip(dumplings) } };
  // small enough: keepalive, so it still lands when the page moves on to the wall
  const keepalive = JSON.stringify(body).length < 60000;
  return send('/api/wall', 'POST', body, { keepalive });
};
export const removePass = (id) => send(`/api/wall?id=${encodeURIComponent(id)}`, 'DELETE');
export const addPoster = (data, w, h) => send('/api/posters', 'POST', { data, w, h });
export const removePoster = (id) => send(`/api/posters?id=${encodeURIComponent(id)}`, 'DELETE');
export const clearPosters = () => send('/api/posters?all=1', 'DELETE');

// the karaoke wheel: everyone's songs (one per device), shared from the start
export const songs = ({ fresh = false } = {}) => json(`/api/songs${fresh ? '?fresh=1' : ''}`).then((r) => r?.songs ?? null);
export const putSong = (track, by) => {
  const { sent, by: _b, at, ...t } = track || {};   // sent/by/at: this device's bookkeeping
  return send('/api/songs', 'POST', { track: t, by }, { keepalive: true });
};
export const removeSong = (by) => send(`/api/songs?by=${encodeURIComponent(by)}`, 'DELETE');

// lines dealt like cards across everyone: random, and no repeats until every line has been used once.
// deck(pool) loads who-has-what early; deal(pool, options) is then instant. options: [{ key: template row, value: filled }]
const usedNow = {}, decks = {};
const lsUsed = (pool, v) => { const k = `malmo.deal.${pool}`; try { if (v) localStorage.setItem(k, JSON.stringify(v)); return JSON.parse(localStorage.getItem(k) || '[]'); } catch { return []; } };
export const deck = (pool) => (decks[pool] ||= json(`/api/deal?pool=${pool}`).then((r) => { if (r?.used) usedNow[pool] = r.used; return r?.used ?? null; }));
export function deal(pool, options) {
  if (!options.length) return null;
  const used = usedNow[pool] ?? lsUsed(pool);
  const fresh = options.filter((o) => !used.includes(o.key)), round = !fresh.length;
  const from = round ? options : fresh, pick = from[Math.floor(Math.random() * from.length)];
  const next = round ? [pick.key] : [...used, pick.key];
  usedNow[pool] = next; lsUsed(pool, next);
  send('/api/deal', 'POST', { pool, line: pick.key, reset: round }, { keepalive: true });
  return pick;
}
