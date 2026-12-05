// Every word on the rail. Short, plain, sentence case. Editable in place with ?edit (see ../../_edit/copyedit.js).
import { editable } from '../../_edit/copyedit.js';

export const copy = editable('wall', {
  meta: { title: 'We’re coming · Malmö christmas party' },
  page: {
    kicker: 'Malmö · Christmas party · 09.12',
    title: 'We’re coming',
    hintTouch: 'Swipe along. Tap a pass for their drink and their song.',
    hintHover: 'Scroll or drag along. Click a pass for their drink and their song.',
    count: '{n} so far',
  },
  card: {
    date: '09.12',
    you: 'You',
    fresh: 'New',
    open: '{name}. Open for their drink and {song} by {artist}',
  },
  audio: {
    enable: 'Tap for sound',
    loading: 'Loading',
    none: 'No preview',
  },
  dev: { reset: 'Reset', resetTitle: 'Clears your saved pass and the song cache' },
});

export const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
