// Wall store. Today: localStorage ('malmo.wall.v1', written by flow D) + demo passes.
// Later: swap list()/add() for a Vercel Blob (or any) backend; the page only uses these two.
// Entry: { id, name, line:[l1,l2], drink:{name,colors[],shaken,art}, dumplings:{count,coatings[]},
//          karaoke:{song,artist,preview}, gradient, you? }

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

// Entries saved on this device are "you". Newest first, then the demo passes.
export async function list() {
  const mine = readLocal().map((e, i) => ({ id: e.id || `local-${i}`, ...e, you: true }));
  mine.reverse();
  return [...mine, ...DEMO];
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
