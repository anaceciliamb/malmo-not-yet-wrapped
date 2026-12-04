import { Story } from './core.js';
import { Copy } from './copy.js';
import intro from '../chapters/intro.js';
import office from '../chapters/office.js';
import sajja from '../chapters/sajja.js';
import camping from '../chapters/camping.js';
import outro from '../chapters/outro.js';

const copy = new Copy();
copy.register('site', { brand: 'Malmö Wrapped', year: '’26', hint: 'or tap · hold to pause' });
await copy.load(new URL('../copy.json', import.meta.url));
// HUD text lives outside the chapters
document.querySelectorAll('#hud [data-copy], #hint [data-copy]').forEach((el) => (el.textContent = copy.t(el.dataset.copy)));
const story = new Story([intro, office, sajja, camping, outro], copy);
window.__story = story; // debug
const start = new URLSearchParams(location.search).get('ch');
if (start) story.goTo(start, +(new URLSearchParams(location.search).get('s') || 0));
else story.show(0);
