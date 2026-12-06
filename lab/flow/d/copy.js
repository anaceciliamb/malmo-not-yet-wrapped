// Every word on the page. Short, plain, sentence case. Editable in place with ?edit (site/lab/_edit/copyedit.js).
// Plain strings only; {placeholders} are filled with fill(). Strings rendered as-is carry data-copy="path" in the DOM.
import { editable, bindCopy } from '../../_edit/copyedit.js';

export const copy = editable('flowD', {
  meta: { title: 'Malmö, not yet wrapped' },
  pass: {
    kicker: 'Malmö · Christmas party',
    date: '09.12',
    day: 'Wednesday.',
    hint: 'Everything here can be tapped.',
    // shown only when the locked save button is tapped, by how many stops are done
    locked0: 'Make one thing at each stop.',
    locked1: 'One down, two to go.',
    locked2: 'Last and most importantly.',
    todo: 'To do',
    save: 'Save my pass',
    nameLabel: 'Your name',
    namePh: 'Your name',
    add: 'Add to the wall',
    seeWall: 'See the wall',
    edit: 'Edit',
    redo: 'Make it again',
    map: 'Map',
  },
  // url: a map link for the place (empty = no link)
  stops: {
    drink: { time: '16:00', title: 'Pre-drinks', venue: 'Office', url: '', info: 'Bubbles at the office. Mix the first drink.', btn: 'Create drink' },
    dumplings: { time: '18:00', title: 'Dinner', venue: 'Såjja', url: 'https://www.google.com/maps/search/?api=1&query=S%C3%A5jja%20Malm%C3%B6', info: 'Asian fusion at Såjja. Fold your dumplings.', btn: 'Fold dumplings' },
    karaoke: { time: 'Late', title: 'Karaoke', venue: 'Camping', url: 'https://www.google.com/maps/search/?api=1&query=Camping%20Malm%C3%B6', info: 'Karaoke at Camping. The drum picks your song.', btn: 'Spin a song' },
  },
  // the result, in a few words, on the closed row
  summary: {
    drink: '{name} · {how}',
    shaken: 'shaken',
    layered: 'layered',
    dumplings: '{count} dumplings',
    dumpling: '{count} dumpling',
    karaoke: '{song} · {artist}',
  },
  // the personal two-liner under the name. Dry, plain, no puns.
  // A line is only offered when its {placeholders} exist for this person and it stays short.
  // {drink} drink name · {n} dumplings · {more} n + 2 · {song} · {artist}
  lines: {
    // one line per row (multiline strings; site/lab/admin edits them as blocks)
    first: `100% coming.
Coming straight from work.
There at four.
Bringing a coat this time.
Drinking {drink}.
First round: {drink}.
Mixing my own.
{n} dumplings, minimum.
Here for the dumplings.`,
    second: `Definitely singing.
Staying late.
Not leaving first.
Last one out.
Singing {song}.
Doing a {artist} song.
Taking the mic.
Singing, whatever comes up.
Ordering {more} dumplings.`,
  },
  // the karaoke ticket panel in the finished pass
  ticket: { head: 'Camping · Karaoke', date: '09.12', line: 'You’ll definitely sing this.' },
  stub: {
    kicker: 'Stand-in',
    close: 'Close',
    drink: { title: 'Mix a drink.', colors: 'Pick two or three colours.', name: 'Name it', namePh: 'Drink name', shaken: 'Shaken', layered: 'Layered', go: 'Serve', noname: 'House special' },
    dumplings: { title: 'Fold dumplings.', sub: 'The real game drops here. For now, tap done.', go: 'Done' },
    karaoke: { title: 'Spin a song.', sub: 'The drum lands on one. You sing it.', spin: 'Spin', again: 'Spin again', take: 'Take it' },
  },
  dev: { reset: 'Reset', soundOn: 'Sound on', soundOff: 'Sound off', drink: 'Drink: {style}' },
});

// '{a} and {b}' + { a, b } -> string; missing value -> null
export const fill = (s, vars = {}) => {
  let ok = true;
  const out = String(s).replace(/\{(\w+)\}/g, (_, k) => { const v = vars[k]; if (v == null || v === '') { ok = false; return ''; } return String(v); });
  return ok ? out : null;
};
// HTML for a bound, editable plain string
const escH = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const get = (path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), copy);
export const T = (path, tag = 'span', cls = '') => `<${tag}${cls ? ` class="${cls}"` : ''} data-copy="${path}">${escH(get(path))}</${tag}>`;
export { bindCopy };
export default copy;
