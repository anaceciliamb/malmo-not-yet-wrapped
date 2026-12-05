// Every word on the wall. Short, plain, sentence case. Editable in place with ?edit (see ../../_edit/copyedit.js).
import { editable } from '../../_edit/copyedit.js';

export const copy = editable('wall', {
  meta: { title: 'We’re coming · Malmö christmas party' },
  page: {
    kicker: 'Malmö · Christmas party',
    title: 'We’re coming',
    day: 'Wednesday 09.12',
    t1: '16:00', s1: 'Pre-drinks, Office',
    t2: '18:00', s2: 'Dinner, Såjja',
    t3: 'Late', s3: 'Karaoke, Camping',
    hintTouch: 'Swipe along. Tap a pass for their drink and their song.',
    hintHover: 'Scroll or drag along. Click a pass for their drink and their song.',
    count: '{n} so far',
  },
  card: {
    kicker: '09.12',
    you: 'You',
    fresh: 'New',
    open: '{name}. Open for their drink and {song} by {artist}',
  },
  // the karaoke ticket printed into each pass (as on the previous wall)
  ticket: { head: 'Camping · Karaoke', date: '09.12', line: 'You’ll definitely sing this.' },
  poster: {
    label: 'On the line',
    view: 'Poster. Open larger',
    close: 'Close',
    remove: 'Remove this image',
    add: 'Add images',
    adding: 'Adding…',
    clear: 'Remove all',
    count: '{n} on this device',
    confirm: 'Remove all images added on this device?',
  },
  audio: {
    enable: 'Tap for sound',
    loading: 'Loading',
    none: 'No preview',
  },
  dev: { reset: 'Reset', resetTitle: 'Clears your saved pass and the song cache' },
});

export const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
