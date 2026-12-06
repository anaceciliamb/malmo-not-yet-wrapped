// Every word on the wall. Short, plain, sentence case. Editable in place with ?edit (see ../../_edit/copyedit.js).
import { editable } from '../../_edit/copyedit.js';

export const copy = editable('wall', {
  meta: { title: 'We’re coming · Malmö christmas party' },
  page: {
    kicker: 'Malmö · Christmas party',
    title: 'We’re coming',
    day: 'Wednesday 09.12',
    t1: '16:00', e1: 'Pre-drinks',
    t2: '18:00', e2: 'Dinner',
    t3: 'Late', e3: 'Karaoke',
    count: '{n} so far',
  },
  // the three places. url: a Google Maps link (plain string, change freely); empty = the name shows without a link
  places: {
    office: { name: 'Office', url: '' },
    sajja: { name: 'Såjja', url: 'https://www.google.com/maps/search/?api=1&query=S%C3%A5jja%20Malm%C3%B6' },
    camping: { name: 'Camping', url: 'https://www.google.com/maps/search/?api=1&query=Camping%20Malm%C3%B6' },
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
