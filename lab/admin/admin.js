// Admin for the client: wall posters, the karaoke wheel's songs, the generated line pools and the event details.
// Text changes are copy overrides in localStorage 'malmo.copy.v1' ({ ns: { path: string } }), the same store
// site/lab/_edit/copyedit.js reads, so every page picks them up on its next load. Posters go into the wall's own
// IndexedDB store (wall3/a/posters.js). Nothing here is linked from the public pages.
import { copy as flowD } from '../flow/d/copy.js';
import { copy as wall } from '../wall3/a/copy.js';
import { copy as karaoke, parseSeeds, searchSongs } from '../karaoke/roulette.js';
import * as posters from '../wall3/a/posters.js';
import { online, overrides, saveAll, resetAll, publishSoon } from '../_edit/copyedit.js';
import { state, removePass, PASSES_SHARED, songs as sharedSongs, removeSong } from '../_shared/api.js';

const LS = 'malmo.copy.v1';
const NS = { flowD, wall, karaoke };   // + drink, dumpling (loaded with the All text section)
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const load = () => overrides();
const store = (o) => { saveAll(o).then(countChanges); return true; };
const getP = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const setP = (o, p, v) => { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach((k) => { a = (a[k] && typeof a[k] === 'object') ? a[k] : (a[k] = {}); }); a[ks.at(-1)] = v; };
const cur = (ns, p) => { const v = getP(NS[ns], p); return typeof v === 'string' ? v : ''; };
const rowsOf = (t) => String(t || '').replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);

/** write [ns, path, value] triples as overrides (and into the live copy objects, so derived fields read fresh) */
function write(list) {
  const all = load();
  for (const [ns, p, v] of list) { all[ns] ??= {}; setP(all[ns], p, v); setP(NS[ns], p, v); }
  const ok = store(all); countChanges(); return ok;
}

// ------------------------------------------------------------------ fields
// spec: { label, where, value(), save(v) -> [[ns, path, value]...], multi, ph: [placeholders], rows }
let uid = 0;
const covered = new Set();   // ns:path already on the page in a section above
function field(spec) {
  const id = `f${++uid}`, multi = !!spec.multi;
  const el = document.createElement('label'); el.className = 'f'; el.htmlFor = id;
  el.innerHTML = `<span class="top-l"><span><span class="lbl">${esc(spec.label)}</span>${spec.where ? `<span class="where">${esc(spec.where)}</span>` : ''}</span><span class="tick" aria-live="polite"></span></span>
    ${multi ? `<textarea id="${id}" rows="3" spellcheck="false"></textarea>` : `<input id="${id}" type="${spec.url ? 'url' : 'text'}" autocomplete="off" spellcheck="false"${spec.url ? ' inputmode="url"' : ''}>`}
    ${spec.ph?.length ? `<p class="ph">Can use ${spec.ph.map((x) => `<code>{${x}}</code>`).join(' ')}</p>` : ''}<p class="warn" hidden></p>`;
  const inp = $(`#${id}`, el), tick = $('.tick', el), warn = $('.warn', el);
  try { for (const [ns, p] of spec.save(spec.value())) covered.add(`${ns}:${p}`); } catch {}
  inp.value = spec.value();
  let last = inp.value, tickT = 0;
  const check = () => {
    if (!spec.ph) return;
    const bad = new Set(); for (const m of inp.value.matchAll(/\{(\w+)\}/g)) if (!spec.ph.includes(m[1])) bad.add(m[1]);
    warn.hidden = !bad.size; warn.textContent = bad.size ? `Unknown: ${[...bad].map((b) => `{${b}}`).join(' ')}. Rows with it never show.` : '';
  };
  const commit = () => {
    let v = multi ? rowsOf(inp.value).join('\n') : inp.value.trim();
    if (multi && v !== inp.value) inp.value = v;
    if (v === last) return;
    last = v;
    const ok = write(spec.save(v));
    tick.textContent = ok ? 'Saved ✓' : 'Not saved'; tick.style.color = ok ? '' : 'var(--bad)';
    tick.classList.add('on'); clearTimeout(tickT); tickT = setTimeout(() => tick.classList.remove('on'), 1800);
    spec.after?.(v);
  };
  inp.addEventListener('blur', commit);
  inp.addEventListener('change', commit);
  // textareas grow with their rows (no inner scrolling on a phone)
  const fit = () => { if (multi) { inp.style.height = 'auto'; inp.style.height = `${inp.scrollHeight + 2}px`; } };
  inp.addEventListener('input', () => { check(); fit(); });
  requestAnimationFrame(fit);
  if (!multi) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
  check();
  el.refresh = () => { inp.value = last = spec.value(); check(); fit(); };
  return el;
}
// one value -> the same path in several namespaces
const same = (...targets) => (v) => targets.map(([ns, p]) => [ns, p, v]);
const plain = (ns, p, more = {}) => ({ value: () => cur(ns, p), save: same([ns, p]), ...more });

// ------------------------------------------------------------------ 1 posters
const pList = $('#p-list'), pFile = $('#p-file'), pAdd = $('#p-add'), pClear = $('#p-clear'), pN = $('#p-n');
async function paintPosters() {
  const list = await posters.listLocal();
  pN.textContent = list.length ? `${list.length} on the wall${posters.shared() ? '' : ' (this device only)'}` : '';
  pClear.setAttribute('aria-disabled', !list.length);
  pList.innerHTML = list.length ? list.map((p) => `<li><img src="${esc(p.src)}" alt="" loading="lazy"><button type="button" class="x" data-id="${esc(p.id)}" aria-label="Remove this image">×</button></li>`).join('')
    : '<li class="empty">No images yet.</li>';
}
pFile.addEventListener('change', async () => {
  const files = [...pFile.files]; pFile.value = ''; if (!files.length) return;
  pAdd.textContent = `Adding ${files.length}…`; pAdd.parentElement.setAttribute('aria-disabled', 'true');
  try { await posters.addFiles(files); } finally { pAdd.textContent = 'Add images'; pAdd.parentElement.removeAttribute('aria-disabled'); }
  paintPosters();
});
pList.addEventListener('click', async (e) => { const b = e.target.closest('.x'); if (!b) return; b.closest('li').style.opacity = .3; await posters.remove(b.dataset.id); paintPosters(); });
pClear.addEventListener('click', async () => { if (!confirm('Take all images off the wall?')) return; await posters.clear(); paintPosters(); });

// ------------------------------------------------------------------ 2 karaoke wheel
const norm = (s) => String(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const SEEDCACHE = 'kb-seedcache';
const cacheGet = () => { try { return JSON.parse(localStorage.getItem(SEEDCACHE) || '{}') || {}; } catch { return {}; } };
const songsList = document.createElement('ul'); songsList.className = 'songs';
const results = new Map(); // key -> { st: 'ok'|'bad'|'warn'|'wait', msg }
let runId = 0;
// same matching as the wheel (roulette.js lookupSeeds): an artist match among the hits, else the first hit
async function checkSongs() {
  const id = ++runId, list = parseSeeds(karaoke.seeds), cache = cacheGet();
  const paint = () => {
    songsList.innerHTML = list.map((x) => {
      const r = results.get(norm(x.song + ' ' + x.artist)) || { st: 'wait', msg: '' };
      const mark = { ok: '✓', bad: '✕', warn: '!', wait: '…' }[r.st];
      return `<li><span class="st ${r.st}" aria-label="${r.st === 'ok' ? 'preview found' : r.st === 'bad' ? 'no preview found' : r.st === 'warn' ? 'check' : 'checking'}">${mark}</span><span class="t">${esc(x.song)}${x.artist ? ` — ${esc(x.artist)}` : ''}${r.msg ? `<span class="m">${esc(r.msg)}</span>` : ''}</span></li>`;
    }).join('');
  };
  paint();
  const todo = list.filter((x) => !results.has(norm(x.song + ' ' + x.artist)));
  const one = async (x) => {
    const k = norm(x.song + ' ' + x.artist);
    if (!x.artist) { /* the wheel still looks it up, but a bare title is a lottery */ }
    let hit = null, err = false;
    if (cache[k]?.previewUrl) hit = { cached: true };
    else {
      try { const r = await searchSongs(`${x.song} ${x.artist}`, { limit: 5 }); hit = r.find((h) => !x.artist || norm(h.artist).includes(norm(x.artist))) || r[0] || null;
        if (hit) { const c = cacheGet(); c[k] = { id: hit.id, artwork: hit.artwork, thumb: hit.thumb, previewUrl: hit.previewUrl }; try { localStorage.setItem(SEEDCACHE, JSON.stringify(c)); } catch {} }
      } catch { err = true; }
    }
    let res;
    if (err) res = { st: 'wait', msg: 'Couldn’t check (offline?). The wheel will try again.' };
    else if (!hit) res = { st: 'bad', msg: 'No preview found. Check the spelling, or add the artist.' };
    else if (!x.artist) res = { st: 'warn', msg: `Add the artist. Closest: ${hit.song || '?'} — ${hit.artist || '?'}` };
    else if (!hit.cached && !norm(hit.artist).includes(norm(x.artist))) res = { st: 'warn', msg: `Closest is by ${hit.artist}. Check the artist.` };
    else res = { st: 'ok', msg: '' };
    if (id !== runId) return;
    results.set(k, res);
    paint();
  };
  for (let i = 0; i < todo.length; i += 4) { if (id !== runId) return; await Promise.all(todo.slice(i, i + 4).map(one)); }
}
const songsBody = $('#songs-body');
songsBody.append(
  field({ label: 'Songs on the wheel', where: 'One per row: Title — Artist. The wheel fetches a 30 s preview for each.', multi: true, rows: 12, ...plain('karaoke', 'seeds'), after: () => checkSongs() }),
  songsList,
);
const h3 = (t) => { const h = document.createElement('h3'); h.textContent = t; return h; };
// songs guests added (one per phone). Newest push the oldest starting songs off the wheel; 16 slices at most.
const added = document.createElement('div');
added.innerHTML = `<h3>Added by guests</h3><p class="note">On everyone’s wheel. Each new one pushes the top starting song off, then the oldest guest song.</p><p class="count" id="g-n"></p><ul class="passes" id="g-list"></ul>`;
songsBody.append(added);
async function paintAdded() {
  const list = await sharedSongs({ fresh: true }), n = $('#g-n', added), ul = $('#g-list', added);
  if (!list) { n.textContent = 'The shared list isn’t reachable from here.'; ul.innerHTML = ''; return; }
  n.textContent = `${list.length} so far`;
  ul.innerHTML = list.length ? [...list].reverse().map((t) => `<li><span><b>${esc(t.song)}</b><i>${esc(t.artist)}</i></span><button type="button" class="btn ghost" data-by="${esc(t.by)}">Remove</button></li>`).join('')
    : '<li class="empty">None yet.</li>';
}
added.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-by]'); if (!b) return;
  b.disabled = true; b.textContent = 'Removing…';
  await removeSong(b.dataset.by); setTimeout(paintAdded, 600);
});
paintAdded();
songsBody.append(
  field({ label: 'Ticket lines', where: 'Printed on the queue ticket after a spin, one picked at random. Also the line on the pass ticket.', multi: true, rows: 10, ...plain('karaoke', 'lines') }),
);

// ------------------------------------------------------------------ 3 generated lines
const LINE_PH = ['drink', 'n', 'more', 'song', 'artist'];
const linesBody = $('#lines-body');
linesBody.append(
  h3('Under the name'),
  field({ label: 'The line', where: 'Pass and wall: the one line under a guest’s name, one picked at random (max 30 characters once filled).', multi: true, ph: LINE_PH, ...plain('flowD', 'lines.first') }),
  Object.assign(document.createElement('p'), { className: 'ph', innerHTML: '<code>{drink}</code> drink name · <code>{n}</code> dumplings made · <code>{more}</code> that + 2 · <code>{song}</code> <code>{artist}</code> their karaoke song' }),
  h3('Save button nudges'),
  Object.assign(document.createElement('p'), { className: 'note', textContent: 'Shown when someone taps the locked “Save my pass”, by how many stops they’ve done.' }),
  field({ label: 'None done', ...plain('flowD', 'pass.locked0') }),
  field({ label: 'One done', ...plain('flowD', 'pass.locked1') }),
  field({ label: 'Two done', ...plain('flowD', 'pass.locked2') }),
  h3('Results on the pass'),
  Object.assign(document.createElement('p'), { className: 'note', textContent: 'The short result under each finished stop.' }),
  field({ label: 'Drink', ph: ['name', 'how'], ...plain('flowD', 'summary.drink') }),
  (() => { const d = document.createElement('div'); d.className = 'grid2'; d.append(field({ label: '{how}: shaken', ...plain('flowD', 'summary.shaken') }), field({ label: '{how}: layered', ...plain('flowD', 'summary.layered') })); return d; })(),
  field({ label: 'Dumplings', ph: ['count'], ...plain('flowD', 'summary.dumplings') }),
  field({ label: 'Karaoke', ph: ['song', 'artist'], ...plain('flowD', 'summary.karaoke') }),
  h3('Wall'),
  field({ label: 'Guest count', where: 'Under the wall’s heading.', ph: ['n'], ...plain('wall', 'page.count') }),
  field({ label: 'Pass label (screen readers)', where: 'Read out for each pass on the wall.', ph: ['name', 'song', 'artist'], ...plain('wall', 'card.open') }),
  field({ label: 'Ticket fallback line', where: 'On a ticket that has no line of its own (older passes).', value: () => cur('flowD', 'ticket.line'), save: same(['flowD', 'ticket.line'], ['wall', 'ticket.line']) }),
);

// ------------------------------------------------------------------ 4 event details (one field -> pass D + wall)
const eventBody = $('#event-body');
const dayNow = () => cur('flowD', 'pass.day').replace(/\.\s*$/, '');
const fields = [];
const F = (spec) => { const f = field(spec); fields.push(f); return f; };
const refreshAll = () => fields.forEach((f) => f.refresh());
const dateF = F({ label: 'Date', where: 'Pass, tickets and the wall cards, e.g. 09.12', value: () => cur('flowD', 'pass.date'),
  save: (v) => [['flowD', 'pass.date', v], ['flowD', 'ticket.date', v], ['wall', 'card.kicker', v], ['wall', 'ticket.date', v], ['wall', 'page.day', `${dayNow()} ${v}`.trim()]] });
const dayF = F({ label: 'Day', where: 'Pass: “Wednesday.” · Wall: “Wednesday 09.12”', value: dayNow,
  save: (v) => { v = v.replace(/\.\s*$/, ''); return [['flowD', 'pass.day', v ? `${v}.` : ''], ['wall', 'page.day', `${v} ${cur('flowD', 'pass.date')}`.trim()]]; } });
const two = document.createElement('div'); two.className = 'grid2'; two.append(dateF, dayF);
eventBody.append(two);

// stops: pass D key, wall time/title index, wall place id
const STOPS = [['drink', 1, 'office', 'Pre-drinks'], ['dumplings', 2, 'sajja', 'Dinner'], ['karaoke', 3, 'camping', 'Karaoke']];
const toMap = (v) => { v = v.trim(); if (!v) return ''; if (/^https?:\/\//i.test(v)) return v; return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v)}`; };
for (const [k, i, place, name] of STOPS) {
  const box = document.createElement('div'); box.className = 'stop';
  const g = document.createElement('div'); g.className = 'grid2';
  g.append(
    F({ label: 'Time', value: () => cur('flowD', `stops.${k}.time`), save: same(['flowD', `stops.${k}.time`], ['wall', `page.t${i}`]) }),
    F({ label: 'Title', value: () => cur('flowD', `stops.${k}.title`), save: same(['flowD', `stops.${k}.title`], ['wall', `page.e${i}`]) }),
  );
  box.append(h3(cur('flowD', `stops.${k}.title`) || name), g,
    F({ label: 'Place', value: () => cur('flowD', `stops.${k}.venue`), save: same(['flowD', `stops.${k}.venue`], ['wall', `places.${place}.name`]) }),
    F({ label: 'Map link or address', where: 'Paste a Google Maps link, or type an address and it becomes a map search. Empty = no pin.', url: false,
      value: () => cur('flowD', `stops.${k}.url`) || cur('wall', `places.${place}.url`),
      save: (v) => { const u = toMap(v); return [['flowD', `stops.${k}.url`, u], ['wall', `places.${place}.url`, u]]; }, after: refreshAll }),
    F({ label: 'Line in the open stop', where: 'Pass only: the sentence above the button.', ...plain('flowD', `stops.${k}.info`) }),
  );
  if (k === 'karaoke') box.append(
    F({ label: 'Ticket header', where: 'Top of the karaoke ticket on the pass and the wall.', value: () => cur('flowD', 'ticket.head'), save: same(['flowD', 'ticket.head'], ['wall', 'ticket.head']) }),
    F({ label: 'Wheel ticket: where and when', where: 'On the queue ticket the wheel prints.', ...plain('karaoke', 'tk.where') }),
  );
  eventBody.append(box);
}
// date/day feed each other's wall string; keep both inputs in step after either saves
[dateF, dayF].forEach((f) => ['blur', 'change'].forEach((ev) => f.querySelector('input').addEventListener(ev, () => setTimeout(refreshAll, 0))));

// ------------------------------------------------------------------ reset (every field saves itself as you leave it)
function countChanges() {
  let n = 0; const w = (o) => Object.values(o || {}).forEach((v) => (typeof v === 'string' ? n++ : v && typeof v === 'object' && w(v)));
  w(load());
  $('#n-changes').textContent = !online ? `${n} text change${n === 1 ? '' : 's'}, on this device only: the shared store isn’t reachable.`
    : n ? `${n} text change${n === 1 ? '' : 's'}, live for everyone.` : 'No text changes yet.';
}
$('#reset').addEventListener('click', () => {
  if (!confirm(online ? 'Undo every text change, for everyone? Posters and passes stay.' : 'Undo every text change on this device? Posters stay.')) return;
  resetAll().then(() => location.reload());
});

// textareas size to their rows once the fonts are in
const fitAll = () => document.querySelectorAll('textarea:not([readonly])').forEach((t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; });
document.fonts?.ready.then(fitAll); addEventListener('load', fitAll); addEventListener('resize', fitAll);
// ------------------------------------------------------------------ passes on the wall (take test ones down)
const wList = $('#w-list'), wN = $('#w-n');
async function paintPasses() {
  const st = await state({ fresh: true });
  if (!PASSES_SHARED) { wN.textContent = 'Paused: new passes stay on the phone that made them.'; wList.innerHTML = ''; return; }
  if (!st) { wN.textContent = 'The shared wall isn’t reachable from here.'; wList.innerHTML = ''; return; }
  const list = [...st.wall].reverse();
  wN.textContent = `${list.length} so far`;
  // when it was saved (each save of the same pass moves it), newest first; the id tail tells two same-named passes apart
  const when = (iso) => { const d = new Date(iso); if (isNaN(d)) return '';
    return d.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Stockholm' }).replace(',', ' ·'); };
  wList.innerHTML = list.length ? list.map((e) => `<li><span><b>${esc(e.name)}</b><i>${esc(e.karaoke?.song || '')}</i><small><time datetime="${esc(e.at || '')}">${esc(when(e.at))}</time> · ${esc(String(e.id).slice(-5))}</small></span><button type="button" class="btn ghost" data-id="${esc(e.id)}">Remove</button></li>`).join('')
    : '<li class="empty">No passes yet.</li>';
}
wList.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-id]'); if (!b) return;
  const name = b.closest('li').querySelector('b').textContent;
  if (!confirm(`Take ${name}’s pass off the wall? This can’t be undone.`)) return;
  b.disabled = true; b.textContent = 'Removing…';
  await removePass(b.dataset.id); paintPasses();
});

// ------------------------------------------------------------------ 5 all text: every other string, by page
const PAGES = [['flowD', 'The pass'], ['wall', 'The wall'], ['drink', 'Drink game · 16:00'], ['dumpling', 'Dumpling game · 18:00'], ['karaoke', 'Karaoke wheel']];
const DEFAULTS = {};   // the original text, before any override
const human = (p) => p.split('.').map((k) => k.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/[_-]/g, ' ')).join(' › ');
async function allText() {
  const body = $('#all-body');
  try {
    const [d, k] = await Promise.all([import('../games/drink/game.js'), import('../games/dumpling/game.js')]);
    NS.drink = d.copy; NS.dumpling = k.copy;
  } catch (e) { console.warn('games copy', e); }
  const over = load();
  body.innerHTML = '';
  for (const [ns, title] of PAGES) {
    const obj = NS[ns]; if (!obj) continue;
    const list = [];
    const walk = (o, path) => { for (const [key, v] of Object.entries(o)) { const p = path ? `${path}.${key}` : key; if (typeof v === 'string') list.push(p); else if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, p); } };
    walk(obj, '');
    const rest = list.filter((p) => !covered.has(`${ns}:${p}`));
    if (!rest.length) continue;
    const det = document.createElement('details'); det.className = 'pg';
    det.innerHTML = `<summary><span>${esc(title)}</span><span class="n">${rest.length}</span></summary>`;
    let group = null;
    for (const p of rest) {
      const top = p.split('.')[0];
      if (top !== group) { group = top; det.append(h3(human(top))); }
      const now = cur(ns, p), orig = getP(over[ns] || {}, p) != null ? null : now;
      const f = field({ label: human(p.split('.').slice(1).join('.') || p), where: orig == null ? 'Changed.' : '', multi: now.includes('\n') || now.length > 60, ...plain(ns, p) });
      det.append(f);
    }
    det.addEventListener('toggle', () => { if (det.open) requestAnimationFrame(fitAll); });
    body.append(det);
  }
}
allText();

if (online && Object.keys(JSON.parse(localStorage.getItem(LS) || '{}')).length) publishSoon(0).then(countChanges);
countChanges();
paintPosters();
paintPasses();
checkSongs();

// section links: scroll here (the page's <base> would otherwise send #links to the long address)
document.querySelectorAll('.jump a[href^="#"]').forEach((l) => l.addEventListener('click', (e) => { e.preventDefault(); document.querySelector(l.getAttribute('href'))?.scrollIntoView({ behavior: 'smooth' }); }));
