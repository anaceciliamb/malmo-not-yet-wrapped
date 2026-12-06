// Lines dealt like cards: everyone gets a random one, and nobody gets one someone already has until all are used.
// GET /api/deal?pool=name|ticket -> { used: [line...] }      POST { pool, line, reset } -> mark it used (reset: a new round)
import { write, all, remove, latest, stem, readText, send, body, ready } from './_blob.js';

const POOLS = ['name', 'ticket'];
async function load(pool) {
  const b = [...latest(await all(`deal/${pool}~`), stem).values()][0];
  if (!b) return { used: [], old: [] };
  let used = []; try { used = JSON.parse(await readText(b.pathname)).used || []; } catch {}
  return { used, old: (await all(`deal/${pool}~`)).map((x) => x.pathname) };
}

export default async function handler(req, res) {
  if (!ready()) return send(res, 503, { error: 'no store' });
  try {
    const pool = String((req.method === 'GET' ? req.query?.pool : body(req).pool) || '');
    if (!POOLS.includes(pool)) return send(res, 400, { error: 'bad pool' });
    if (req.method === 'GET') return send(res, 200, { used: (await load(pool)).used });
    if (req.method === 'POST') {
      const { line, reset } = body(req), l = String(line || '').slice(0, 200);
      if (!l) return send(res, 400, { error: 'no line' });
      const { used, old } = await load(pool);
      const next = reset ? [l] : used.includes(l) ? used : [...used, l];
      await write(`deal/${pool}~.json`, JSON.stringify({ used: next.slice(-2000) }), 'application/json');
      await remove(old);
      return send(res, 200, { ok: true, n: next.length });
    }
    send(res, 405, { error: 'method' });
  } catch (e) { send(res, 500, { error: String(e?.message || e) }); }
}
