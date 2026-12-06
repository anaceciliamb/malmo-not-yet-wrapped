// GET /api/img?p=posters/...   a poster image (pathnames are unique, so it caches for good)
import { read, send, ready } from './_blob.js';

export default async function handler(req, res) {
  if (!ready()) return send(res, 503, { error: 'no store' });
  const p = String(req.query?.p || '');
  if (!/^posters\/[a-z0-9_x~-]+\.jpg$/i.test(p)) return send(res, 400, { error: 'bad path' });
  try {
    const r = await read(p);
    if (!r) return send(res, 404, { error: 'not found' });
    res.statusCode = 200;
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.end(Buffer.from(await new Response(r.stream).arrayBuffer()));
  } catch (e) { send(res, 500, { error: String(e?.message || e) }); }
}
