// PUT /api/copy  { copy: { ns: { path: string } } }   replaces every text override, for everyone
import { write, all, remove, send, body, ready } from './_blob.js';

const onlyStrings = (o, d = 0) => {
  if (d > 6 || !o || typeof o !== 'object' || Array.isArray(o)) return {};
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === 'string') out[k] = v.slice(0, 20000);
    else if (v && typeof v === 'object') out[k] = onlyStrings(v, d + 1);
  }
  return out;
};

export default async function handler(req, res) {
  if (!ready()) return send(res, 503, { error: 'no store' });
  if (req.method !== 'PUT' && req.method !== 'POST') return send(res, 405, { error: 'method' });
  try {
    const copy = onlyStrings(body(req).copy);
    const txt = JSON.stringify(copy);
    if (txt.length > 400000) return send(res, 413, { error: 'too big' });
    const old = await all('copy~');
    await write('copy~.json', txt, 'application/json');
    await remove(old.map((b) => b.pathname));
    send(res, 200, { ok: true });
  } catch (e) { send(res, 500, { error: String(e?.message || e) }); }
}
