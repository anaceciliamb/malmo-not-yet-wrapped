// POST /api/posters { data: <base64 jpeg>, w, h }   hang a picture
// DELETE /api/posters?id=<id>   or   ?all=1          take one / all down
import { write, all, remove, send, body, ready } from './_blob.js';

export default async function handler(req, res) {
  if (!ready()) return send(res, 503, { error: 'no store' });
  try {
    if (req.method === 'POST') {
      const { data, w, h } = body(req);
      const buf = Buffer.from(String(data || ''), 'base64');
      if (!buf.length || buf.length > 3_500_000) return send(res, 413, { error: 'bad image' });
      if (!(buf[0] === 0xff && buf[1] === 0xd8)) return send(res, 415, { error: 'jpeg only' });
      const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      await write(`posters/${id}_${Math.round(w) || 1}x${Math.round(h) || 1}~.jpg`, buf, 'image/jpeg');
      return send(res, 200, { ok: true, id });
    }
    if (req.method === 'DELETE') {
      const q = req.query || {};
      if ('all' in q) { const b = await all('posters/'); await remove(b.map((x) => x.pathname)); return send(res, 200, { ok: true, removed: b.length }); }
      const id = String(q.id || '');
      if (!/^[a-z0-9]{1,40}$/i.test(id)) return send(res, 400, { error: 'bad id' });
      const b = await all(`posters/${id}_`); await remove(b.map((x) => x.pathname));
      return send(res, 200, { ok: true, removed: b.length });
    }
    send(res, 405, { error: 'method' });
  } catch (e) { send(res, 500, { error: String(e?.message || e) }); }
}
