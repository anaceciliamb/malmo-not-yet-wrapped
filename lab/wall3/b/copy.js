// Every word on the wall. Short, plain, sentence case. Editable in place with ?edit (see ../../_edit/copyedit.js).
// Templates use {name}-style slots; they stay editable as plain strings.
import { editable } from '../../_edit/copyedit.js';

export const copy = editable('wall', {
  meta: { title: 'We’re coming · Malmö christmas party' },
  page: {
    kicker: 'Malmö · Christmas party · 09.12',
    title: 'We’re coming',
    hint: 'Open a pass to see what they made and hear their song.',
    count: '{n} coming',
  },
  view: { grid: 'Grid', index: 'Index' },
  index: { no: 'No.', name: 'Name', line: 'Line', song: 'Song', artist: 'Artist', drink: 'Drink' },
  card: {
    kicker: 'Malmö · Christmas party',
    you: 'You',
    fresh: 'New',
    open: 'Open {name}’s pass. {song} by {artist}.',
    make: 'Make yours',
  },
  focus: {
    close: 'Close',
    prev: 'Previous',
    next: 'Next',
    pos: '{i} / {n}',
    drink: 'Drink',
    shaken: 'Shaken',
    layered: 'Layered',
    dumplings: 'Dumplings',
    song: 'Song',
    play: 'Play',
    again: 'Play again',
    stop: 'Stop',
  },
  coatings: { titanium: 'Titanium', oilslick: 'Oil slick', rosegold: 'Rose gold', goldleaf: 'Gold leaf', holo: 'Holo foil', enamel: 'Enamel' },
  audio: {
    loading: 'Loading',
    none: 'No preview',
  },
  dev: { reset: 'Reset', resetTitle: 'Clears your saved pass and the song cache' },
});

export const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
