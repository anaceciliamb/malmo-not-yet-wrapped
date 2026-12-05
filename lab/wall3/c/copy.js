// Every word on this wall. Short, plain, sentence case. Editable in place with ?edit (see ../../_edit/copyedit.js).
// Templates use {name}-style slots; they stay editable as plain strings.
import { editable } from '../../_edit/copyedit.js';

export const copy = editable('wall', {
  meta: { title: 'We’re coming · Malmö christmas party' },
  page: {
    kicker: 'Malmö · Christmas party · 09.12',
    title: 'We’re coming',
    count: '{n} so far',
    hintTouch: 'Pull a pass down to flip. Tap one to open it.',
    hintHover: 'Scroll to flip. Click a pass to open it.',
  },
  card: {
    kicker: 'Malmö · 09.12',
    you: 'You',
    open: 'Open {name}’s pass. {song} by {artist}',
    close: 'Close',
  },
  serve: {
    dumplings: '{n} dumplings',
    dumpling: '1 dumpling',
  },
  index: { label: 'All passes', jump: 'Go to {name}' },
  audio: {
    enable: 'Tap for sound',
    loading: 'Loading',
    none: 'No preview',
    play: 'Play their song',
    stop: 'Stop',
  },
  dev: { reset: 'Reset', resetTitle: 'Clears your saved pass and the song cache' },
});

export const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
