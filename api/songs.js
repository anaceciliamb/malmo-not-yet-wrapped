// The karaoke wheel's shared songs: everyone's pick, one per device.
// GET /api/songs -> { songs: [{ id, song, artist, artwork, thumb, previewUrl, by, at }] } oldest first
// POST /api/songs { track, by }  add or replace this device's song      DELETE /api/songs?by=<device>  take it off
import { write, all, remove, latest, stem, readText, send, body, ready } from './_blob.js';

const S = (v, n) => String(v ?? '').slice(0, n);
const okUrl = (u) => (/^https:\/\/[a-z0-9.-]+\.(mzstatic|apple)\.com\//i.test(String(u || '')) ? S(u, 400) : '');

export default async function handler(req, res) {
  if (!ready()) return send(res, 503, { error: 'no store' });
  try {
    if (req.method === 'GET') {
      const blobs = [...latest(await all('songs/'), stem).values()];
      const txt = await Promise.all(blobs.map((b) => readText(b.pathname).catch(() => null)));
      const songs = txt.map((t) => { try { return JSON.parse(t); } catch { return null; } }).filter((x) => x && x.song)
        .sort((a, b) => (a.at || 0) - (b.at || 0));
      return send(res, 200, { songs }, req.query?.fresh ? 'no-store' : 'public, max-age=0, s-maxage=5, stale-while-revalidate=60');
    }
    if (req.method === 'POST') {
      const { track = {}, by } = body(req);
      if (!/^[a-z0-9]{4,40}$/i.test(String(by || '')) || !track.song) return send(res, 400, { error: 'bad song' });
      const row = { id: S(track.id, 40), song: S(track.song, 120), artist: S(track.artist, 120), artwork: okUrl(track.artwork), thumb: okUrl(track.thumb),
        previewUrl: okUrl(track.previewUrl), by: String(by), at: Date.now() };
      const old = await all(`songs/${by}~`);
      await write(`songs/${by}~.json`, JSON.stringify(row), 'application/json');
      await remove(old.map((b) => b.pathname));
      return send(res, 200, { ok: true, row });
    }
    if (req.method === 'DELETE') {
      const by = String(req.query?.by || '');
      if (!/^[a-z0-9]{1,40}$/i.test(by)) return send(res, 400, { error: 'bad id' });
      const old = await all(`songs/${by}~`);
      await remove(old.map((b) => b.pathname));
      return send(res, 200, { ok: true, removed: old.length });
    }
    send(res, 405, { error: 'method' });
  } catch (e) { send(res, 500, { error: String(e?.message || e) }); }
}
