// Wall store. Everyone's passes from the shared store (/api/state), plus the ones made on this device
// ('malmo.wall.v1', written by flow D) that haven't reached it yet (they're sent again from here).
// Demo passes only when the shared store isn't reachable (local preview), or with ?demo.
// Entry: { id, name, line:[l1,l2], drink:{name,colors[],shaken,art}, dumplings:{count,coatings[]},
//          karaoke:{song,artist,preview}, gradient, you? }

import * as api from '../../_shared/api.js';

export const KEY = 'malmo.wall.v1';

const DEMO_DATA = [
  { drink: { name: 'Pink ferry', colors: ['#ff7aa8', '#ffc2a1', '#ffe9d6'], shaken: true }, dumplings: { count: 4, coatings: ['rosegold', 'enamel', 'holo'] }, karaoke: { song: 'Dancing On My Own', artist: 'Robyn' } },
  { drink: { name: 'Öresund', colors: ['#14325c', '#2f7fd1', '#9fd8f0'], shaken: false }, dumplings: { count: 5, coatings: ['titanium', 'oilslick'] }, karaoke: { song: 'Africa', artist: 'TOTO' } },
  { drink: { name: 'Late tram', colors: ['#3a1c71', '#d76d77', '#ffaf7b'], shaken: true }, dumplings: { count: 3, coatings: ['goldleaf', 'oilslick', 'titanium'] }, karaoke: { song: 'Mr. Brightside', artist: 'The Killers' } },
  { drink: { name: 'Lime & salt', colors: ['#d7f25c', '#8fd16a', '#f4f7e8'], shaken: false }, dumplings: { count: 6, coatings: ['holo', 'titanium', 'rosegold'] }, karaoke: { song: 'Dancing Queen', artist: 'ABBA' } },
  { drink: { name: 'Glögg sour', colors: ['#5c0f1e', '#b0263a', '#f2a65a'], shaken: true }, dumplings: { count: 4, coatings: ['enamel', 'goldleaf'] }, karaoke: { song: 'Last Christmas', artist: 'Wham!' } },
  { drink: { name: 'Fog', colors: ['#c9ccd6', '#8e95a8', '#f3efe8'], shaken: false }, dumplings: { count: 5, coatings: ['oilslick', 'holo', 'titanium'] }, karaoke: { song: 'Total Eclipse of the Heart', artist: 'Bonnie Tyler' } },
  { drink: { name: 'Saffron', colors: ['#ffb000', '#ff6a00', '#ffe7a3'], shaken: true }, dumplings: { count: 3, coatings: ['goldleaf', 'rosegold'] }, karaoke: { song: 'I Wanna Dance with Somebody (Who Loves Me)', artist: 'Whitney Houston' } },
  { drink: { name: 'Blue hour', colors: ['#0b1d3a', '#5a4fcf', '#b8a9ff', '#ffd1e8'], shaken: false }, dumplings: { count: 5, coatings: ['titanium', 'enamel', 'holo'] }, karaoke: { song: 'Valerie', artist: 'Mark Ronson' } },
];

// Demo passes: data, not copy. Plain first names, made-up lines, real songs.
const DEMO_PEOPLE = [
  { name: 'Linnea', line: ['Here for the dumplings.', 'Staying for the rest.'] },
  { name: 'Johan', line: ['Bringing the drink.', 'Not the mic.'] },
  { name: 'Maximilian', line: ['Has a song picked.', 'Won’t say which.'] },
  { name: 'Saga', line: ['100% coming.', 'Definitely singing.'] },
  { name: 'Omar', line: ['Straight from work.', 'Dressed for it anyway.'] },
  { name: 'Ebba', line: ['Will sing.', 'If asked twice.'] },
  { name: 'Theo', line: ['Coming at four.', 'Leaving late.'] },
  { name: 'Ines', line: ['Shaken, not layered.', 'Front row at Camping.'] },
];


export const DEMO = DEMO_PEOPLE.map((d, i) => ({
  id: `demo-${i + 1}`,
  name: d.name,
  line: d.line,
  ...DEMO_DATA[i % DEMO_DATA.length],
  karaoke: { ...DEMO_DATA[i % DEMO_DATA.length].karaoke, preview: null },
  demo: true,
}));

function readLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw) return [];
    const arr = Array.isArray(raw) ? raw : Array.isArray(raw.entries) ? raw.entries : [raw];
    return arr.filter((e) => e && e.name);
  } catch (e) { return []; }
}

// Entries saved on this device are "you". Newest first.
export async function list() {
  const mine = readLocal().map((e, i) => ({ id: e.id || `local-${i}`, ...e, you: true }));
  const demo = new URLSearchParams(location.search).has('demo') ? DEMO : [];
  const st = api.PASSES_SHARED ? await api.state() : null;
  // no shared wall: the demo passes only in a local preview (or ?demo); the live site never shows them
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (!st) return [...mine.reverse(), ...(demo.length || local ? DEMO : [])];
  const ids = new Set(mine.map((e) => e.id));
  // "you" is this device's own say, never the server's (older entries were stored with it by mistake)
  const everyone = st.wall.map((e) => ({ ...e, you: ids.has(e.id) }));
  const have = new Set(everyone.map((e) => e.id));
  // made here in the last few minutes and not on the shared wall yet (the send didn't land): show it, send it again.
  // Older ones missing from the wall were taken down in the admin, so they stay down.
  // Also this device's newest pass if it never reached the wall (made while passes were paused).
  const pending = mine.filter((e) => !have.has(e.id) && Date.now() - Date.parse(e.at || 0) < 10 * 60e3);
  const unsent = mine.filter((e) => !have.has(e.id) && !e.sent && !pending.includes(e)).sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))[0];
  if (unsent) pending.push(unsent);
  pending.forEach((e) => api.addPass(e).then((ok) => ok && markSent(e.id)));
  return [...[...everyone, ...pending].sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))), ...demo];
}

// remember that a pass reached the shared wall (so one taken down in the admin is never sent again)
export function markSent(id) {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    const arr = Array.isArray(raw) ? raw : raw?.entries; if (!arr) return;
    arr.forEach((e) => { if (e && e.id === id) e.sent = true; });
    localStorage.setItem(KEY, JSON.stringify(raw));
  } catch (e) { /* ignore */ }
}

export async function add(entry) {
  const arr = readLocal();
  const e = { id: entry.id || `p-${Date.now().toString(36)}`, ...entry };
  arr.push(e);
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    const out = raw && !Array.isArray(raw) && Array.isArray(raw.entries) ? { ...raw, entries: arr } : arr;
    localStorage.setItem(KEY, JSON.stringify(out));
  } catch (err) { /* ignore */ }
  return e;
}

export function reset() {
  try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
}
