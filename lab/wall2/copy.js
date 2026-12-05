// Every word on the wall. Short, plain, sentence case. Editable in place with ?edit (see ../_edit/copyedit.js).
import { editable } from '../_edit/copyedit.js';

export const copy = editable('wall', {
  meta: { title: 'We’re coming · Malmö christmas party' },
  page: {
    kicker: 'Malmö christmas party',
    title: 'We’re coming',
    hintTouch: 'Tap a pass to hear their song. Hold for more.',
    hintHover: 'Hover a pass to hear their song. Stay for more.',
    count: (n) => `${n} so far`,
  },
  card: {
    kicker: 'Malmö christmas party',
    you: 'You',
    play: (name, song, artist) => `Play ${name}’s song, ${song} by ${artist}`,
  },
  audio: {
    enable: 'Click for sound',
    loading: 'Loading',
    none: 'No preview',
  },
  dev: { reset: 'Reset', resetTitle: 'Clears your saved pass and the song cache' },
});
