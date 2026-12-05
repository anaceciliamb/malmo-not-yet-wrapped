// Every word on the wall. Short, plain, sentence case. Editable in place with ?edit (see ../_edit/copyedit.js).
// Templates use {name}-style slots; they stay editable as plain strings.
import { editable } from '../_edit/copyedit.js';

export const copy = editable('wall', {
  meta: { title: 'We’re coming · Malmö christmas party' },
  page: {
    kicker: 'Malmö · Christmas party · 09.12',
    title: 'We’re coming',
    hintTouch: 'Tap a pass to hear their song. Hold for more.',
    hintHover: 'Hover a pass to hear their song. Stay for more.',
    count: '{n} so far',
  },
  card: {
    kicker: 'Malmö · Christmas party',
    you: 'You',
    singing: 'Singing',
    play: 'Play {name}’s song, {song} by {artist}',
  },
  // printed on the karaoke ticket next to each pass (a rendered element; reload to see edits)
  ticket: { head: 'Camping · Karaoke', date: '09.12', line: 'You’ll definitely sing this.' },
  audio: {
    enable: 'Click for sound',
    loading: 'Loading',
    none: 'No preview',
  },
  dev: { reset: 'Reset', resetTitle: 'Clears your saved pass and the song cache' },
});

export const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
