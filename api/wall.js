// POST /api/wall  { entry }   add or replace a pass      DELETE /api/wall?id=<id>   take a pass off the wall
import { write, all, remove, stem, send, body, ready } from './_blob.js';

const clean = (e) => {
  const { you, sent, demo, ...rest } = e || {}; e = rest;   // device-side flags never get stored
  const s = (v, n) => String(v ?? '').slice(0, n);
  const drop = (o) => { if (!o || typeof o !== 'object') return o; const { art, ...rest } = o; return rest; };   // images: not used on the wall
  return { ...e, id: s(e.id, 40), name: s(e.name, 24).trim(), drink: drop(e.drink), dumplings: drop(e.dumplings), at: e.at || new Date().toISOString() };
};

export default async function handler(req, res) {
  if (!ready()) return send(res, 503, { error: 'no store' });
  try {
    if (req.method === 'POST') {
      const e = clean(body(req).entry || {});
      if (!/^[a-z0-9]{4,40}$/i.test(e.id) || !e.name) return send(res, 400, { error: 'bad entry' });
      const txt = JSON.stringify(e);
      if (txt.length > 300000) return send(res, 413, { error: 'too big' });
      const old = await all(`wall/${e.id}~`);
      await write(`wall/${e.id}~.json`, txt, 'application/json');
      await remove(old.map((b) => b.pathname));
      return send(res, 200, { ok: true, id: e.id });
    }
    if (req.method === 'DELETE') {
      const id = String(req.query?.id || '');
      if (!/^[a-z0-9]{1,40}$/i.test(id)) return send(res, 400, { error: 'bad id' });
      const old = await all(`wall/${id}~`);
      await remove(old.map((b) => b.pathname));
      return send(res, 200, { ok: true, removed: old.length });
    }
    send(res, 405, { error: 'method' });
  } catch (e) { send(res, 500, { error: String(e?.message || e) }); }
}
