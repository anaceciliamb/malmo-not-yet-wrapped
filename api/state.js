// GET /api/state  ->  { copy, wall: [entry...], posters: [{ id, src, w, h, at }] }
// One list() for everything. Cached at the edge for a few seconds, served stale while it refreshes (a cold read lists every blob) (?fresh=1 skips that, for the admin).
import { all, latest, stem, readText, send, ready } from './_blob.js';

export default async function handler(req, res) {
  if (!ready()) return send(res, 503, { error: 'no store' });
  try {
    const blobs = await all();
    const copyB = blobs.filter((b) => b.pathname.startsWith('copy~')).sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))[0];
    const wallB = [...latest(blobs.filter((b) => b.pathname.startsWith('wall/')), stem).values()];
    const posterB = blobs.filter((b) => b.pathname.startsWith('posters/'));
    const [copyTxt, ...wallTxt] = await Promise.all([copyB ? readText(copyB.pathname) : null, ...wallB.map((b) => readText(b.pathname).catch(() => null))]);
    const wall = wallTxt.map((t) => { try { return JSON.parse(t); } catch { return null; } }).filter((e) => e && e.id && e.name)
      .sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
    const posters = posterB.map((b) => {
      const m = /^posters\/([a-z0-9]+)_(\d+)x(\d+)/.exec(b.pathname); if (!m) return null;
      return { id: m[1], src: `/api/img?p=${encodeURIComponent(b.pathname)}`, w: +m[2], h: +m[3], at: new Date(b.uploadedAt).getTime() };
    }).filter(Boolean).sort((a, b) => a.at - b.at);
    let copy = {}; try { copy = copyTxt ? JSON.parse(copyTxt) : {}; } catch {}
    const fresh = 'fresh' in (req.query || {});
    send(res, 200, { copy, wall, posters }, fresh ? 'no-store' : 'public, max-age=0, s-maxage=8, stale-while-revalidate=86400');
  } catch (e) { send(res, 500, { error: String(e?.message || e) }); }
}
