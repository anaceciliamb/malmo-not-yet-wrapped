// Shared storage on Vercel Blob (needs BLOB_READ_WRITE_TOKEN, added when the store is connected to the project).
// Layout:  wall/<id>~<rand>.json   one file per pass (a new file per save, older ones deleted)
//          copy~<rand>.json        all text overrides { ns: { path: string } }
//          posters/<id>_<w>x<h>~<rand>.jpg
// Works with a public or a private store: everything is read back through the API, never by blob URL.
import { put, list, del, get } from '@vercel/blob';

let mode = null; // 'public' | 'private', found on first use
const modes = () => (mode ? [mode] : ['public', 'private']);

export async function write(pathname, body, contentType) {
  let err;
  for (const access of modes()) {
    try {
      const b = await put(pathname, body, { access, addRandomSuffix: true, contentType, cacheControlMaxAge: 31536000 });
      mode = access; return b;
    } catch (e) { err = e; }
  }
  throw err;
}

export async function read(pathname) {
  let err;
  for (const access of modes()) {
    try {
      const r = await get(pathname, { access });
      if (r) { mode = access; return r; }
      return null;
    } catch (e) { err = e; }
  }
  throw err;
}

export async function readText(pathname) {
  const r = await read(pathname); if (!r) return null;
  return await new Response(r.stream).text();
}

export async function all(prefix) {
  const out = []; let cursor;
  do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
  return out;
}

export const remove = (pathnames) => (pathnames.length ? del(pathnames) : Promise.resolve());

export const ready = () => !!process.env.BLOB_READ_WRITE_TOKEN;

// newest blob per key (key = part of the pathname before '~')
export function latest(blobs, keyOf) {
  const m = new Map();
  for (const b of blobs) { const k = keyOf(b.pathname); const o = m.get(k); if (!o || new Date(b.uploadedAt) > new Date(o.uploadedAt)) m.set(k, b); }
  return m;
}
export const stem = (p) => p.slice(0, p.lastIndexOf('~') > 0 ? p.lastIndexOf('~') : p.length);

export function send(res, code, data, cache = 'no-store') {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.end(JSON.stringify(data));
}
export const body = (req) => (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {});
