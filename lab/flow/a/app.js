// Flow A · "Physical". One page: the pass, three stops, results that land on it, the MIX, the wall.
import makeSound from './sound.js';
import { GAMES } from './games.js';

// ---------------------------------------------------------------- copy (all of it)
const copy = {
  pass: { kicker: 'Malmö · Christmas party', date: '09.12', day: 'Wednesday.' },
  stops: [
    { id: 'drink', time: '16:00', title: 'Pre-drinks', info: 'At the office. Mix the drink you start the night with.', cta: 'Create drink', again: 'Mix again' },
    { id: 'dumplings', time: '18:00', title: 'Dinner', info: 'Såjja, Asian fusion. Make your dumplings.', cta: 'Make dumplings', again: 'Make again' },
    { id: 'karaoke', time: 'Late', title: 'Karaoke', info: 'Camping, until late. Spin for your song.', cta: 'Spin a song', again: 'Spin again' },
  ],
  result: { dumplings: (n) => `${n} dumplings` },
  foot: { line: 'This is your pass.', save: 'Save', namePh: 'Your name', add: 'Add to wall', seeWall: 'See the wall' },
  sheet: { close: 'Close', standIn: 'Stand-in' },
  games: {
    drink: { title: 'Mix your drink.', sub: 'Pick two or three colours, bottom layer first.', colours: 'Colours', colour: 'Colour', method: 'Method', shaken: 'Shaken', layered: 'Layered', nameLabel: 'Name it', namePh: 'Drink name', done: 'Serve' },
    dumplings: { title: 'Make your dumplings.', sub: 'The real game goes here. Tap done to get yours.', done: 'Done' },
    karaoke: { title: 'Spin for a song.', sub: 'You get someone else’s pick.', spin: 'Spin', done: 'Done', no: 'No.', approx: 'approx.' },
  },
  receipt: { head: 'CAMPING', date: 'WED 09.12', queue: 'QUEUE', no: 'No.', eta: 'APPROX.', keep: 'Keep this slip.' },
  wall: { kicker: 'Wednesday 9 December · Malmö', title: 'The wall', yours: 'Yours', back: 'Back to your pass' },
  sound: { on: 'Sound on', off: 'Sound off' },
  dev: { reset: 'Reset' },
};
const DEMOS = [
  { name: 'Maja', drink: { name: 'Polar Night', colors: ['#2ec5ff', '#7b5cff'], shaken: true }, dumplings: { count: 4, coatings: ['titanium', 'oilslick', 'holo', 'rosegold'] }, karaoke: { song: 'Dancing Queen', artist: 'ABBA', queue: 3, eta: '20:42' } },
  { name: 'Johan', drink: { name: 'Office Hours', colors: ['#ffb13d', '#ff5a1f', '#ff3d9a'], shaken: false }, dumplings: { count: 3, coatings: ['goldleaf', 'candy', 'goldleaf'] }, karaoke: { song: 'Africa', artist: 'Toto', queue: 11, eta: '21:14' } },
  { name: 'Linnea', drink: { name: 'Lime Dept.', colors: ['#c8ff3d', '#19e6b0'], shaken: true }, dumplings: { count: 5, coatings: ['candy', 'holo', 'titanium', 'rosegold', 'oilslick'] }, karaoke: { song: 'Dancing On My Own', artist: 'Robyn', queue: 7, eta: '20:58' } },
];
// background per stop
const SCENES = [{ set: 'office', grad: 'ice' }, { set: 'sajja', grad: 'lantern' }, { set: 'camping', grad: 'karaoke' }];
const MIX = { set: 'mix', grad: 'wrapped' };

// ---------------------------------------------------------------- state
const KEY = 'flowA.v1';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } };
const S = Object.assign({ open: 0, results: {}, tf: null, mixed: false, name: '', saved: false }, load() || {});
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode */ } };

const $ = (s) => document.querySelector(s);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const get = (path) => path.split('.').reduce((o, k) => o?.[k], copy);
document.querySelectorAll('[data-copy]').forEach((el) => { el.textContent = get(el.dataset.copy); });
$('#nameIn').placeholder = copy.foot.namePh;

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('reduced');
const sound = makeSound();
const soundBtn = $('#sound');
const syncSound = () => { soundBtn.textContent = sound.on ? copy.sound.on : copy.sound.off; soundBtn.setAttribute('aria-pressed', sound.on); };
soundBtn.onclick = () => { sound.set(!sound.on); syncSound(); };
syncSound();
$('#dev').onclick = () => { try { localStorage.removeItem(KEY); } catch { /* */ } location.reload(); };

// ---------------------------------------------------------------- mount (the pass DOM paints first; 3D joins when ready)
const acc = $('#acc'), foot = $('#foot'), form = $('#nameForm'), nameIn = $('#nameIn');
renderAcc(); renderFoot();
const first = S.mixed ? MIX : SCENES[S.open];
const [{ default: mountBg }, { default: mountProps, REGION }] = await Promise.all([import('./bg.js'), import('./props.js')]);
const bg = await mountBg($('#bg'), { gradient: first.grad, objects: first.set, density: .6, focus: $('#zone'), threeParent: $('#three'), sound, reduced });
const props = await mountProps(bg, { passEl: $('#pass'), glassEl: $('#glass'), fxCanvas: $('#fx'), sound, copy });
window.flowA = { bg, props, S, copy };

// ---------------------------------------------------------------- accordion
function summary(id) {
  const r = S.results[id]; if (!r) return '';
  return id === 'drink' ? r.name : id === 'dumplings' ? copy.result.dumplings(r.count) : r.song;
}
function renderAcc() {
  acc.classList.toggle('locked', S.mixed);
  acc.innerHTML = copy.stops.map((st, i) => {
    const open = !S.mixed && S.open === i, done = !!S.results[st.id];
    return `<div class="row${open ? ' open' : ''}${done ? ' done' : ''}" data-i="${i}">
      <button class="row-h" id="rh${i}" aria-expanded="${open}" aria-controls="rp${i}"${S.mixed ? ' tabindex="-1" aria-disabled="true"' : ''}><b>${esc(st.time)}</b><span class="t">${esc(st.title)}</span><span class="r">${esc(open ? '' : summary(st.id))}</span><i class="pm" aria-hidden="true"></i></button>
      <div class="row-p" id="rp${i}" role="region" aria-labelledby="rh${i}"><div><div class="in">
        <p class="info">${esc(done ? `${st.info}` : st.info)}</p>
        <button class="btn${done ? ' ghost' : ''}" data-go="${i}"${open ? '' : ' tabindex="-1"'}>${esc(done ? st.again : st.cta)}</button>
      </div></div></div></div>`;
  }).join('');
}
const setOpen = (i) => {
  if (S.mixed || i === S.open) return;
  const dir = i > S.open ? 1 : -1;
  S.open = i; save();
  acc.querySelectorAll('.row').forEach((row, k) => {
    const on = k === i; row.classList.toggle('open', on);
    row.querySelector('.row-h').setAttribute('aria-expanded', on);
    row.querySelector('.r').textContent = on ? '' : summary(copy.stops[k].id);
    row.querySelector('[data-go]').tabIndex = on ? 0 : -1;
  });
  bg.setGradient(SCENES[i].grad, reduced ? 600 : 1700);
  bg.setObjects(SCENES[i].set, { mode: 'pan', dir });
};
acc.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]'); if (go) { runGame(+go.dataset.go); return; }
  const h = e.target.closest('.row-h'); if (h) setOpen(+h.parentElement.dataset.i);
});

// ---------------------------------------------------------------- games (sheet)
const sheet = $('#sheet'), host = $('#game');
let cleanup = null, lastFocus = null, busy = false;
const closeSheet = () => { sheet.classList.remove('on'); cleanup?.(); cleanup = null; lastFocus?.focus?.({ preventScroll: true }); };
$('#sheetX').onclick = closeSheet;
sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
const runGame = (i) => {
  if (busy) return;
  const st = copy.stops[i];
  lastFocus = document.activeElement;
  $('#sheetTitle').textContent = `${copy.sheet.standIn} · ${st.time} ${st.title}`;
  sheet.classList.add('on');
  cleanup = GAMES[st.id](host, {
    copy: copy.games[st.id], sound, reduced,
    onDone: async (payload) => { closeSheet(); await land(st.id, payload, true); },
  });
  setTimeout(() => host.querySelector('button,input')?.focus({ preventScroll: true }), 60);
};

// ---------------------------------------------------------------- results
const place = (id, p, animate) => {
  if (id === 'drink') return props.setDrink(p, animate);
  if (id === 'dumplings') return props.setDumplings(p, { animate, transforms: animate ? null : S.tf });
  return props.setReceipt(p, animate);
};
const land = async (id, payload, animate) => {
  busy = true;
  S.results[id] = payload; if (id === 'dumplings') S.tf = null; save();
  renderAcc();
  await wait(animate && !reduced ? 380 : 0);
  await place(id, payload, animate);
  if (id === 'dumplings') { S.tf = props.dumplingTransforms(); save(); }
  busy = false;
  if (!S.mixed && copy.stops.every((s) => S.results[s.id])) { await wait(reduced ? 200 : 650); mix(); }
};

// ---------------------------------------------------------------- MIX: the explosion
const flash = () => { if (reduced) return; $('#flash').animate([{ opacity: 0 }, { opacity: .85, offset: .12 }, { opacity: 0 }], { duration: 900, easing: 'cubic-bezier(.2,.6,.2,1)' }); };
const mix = async () => {
  S.mixed = true; save();
  const r = $('#pass').getBoundingClientRect();
  sound.play('boom'); flash(); props.blast();
  bg.setGradient(MIX.grad, reduced ? 600 : 1400);
  bg.explode(r.left + r.width / 2, r.top + r.height / 2);
  renderAcc();
  await wait(reduced ? 300 : 1500);
  renderFoot();
  await wait(2600);
  if (S.results.dumplings) { S.tf = props.dumplingTransforms(); save(); }
};

// ---------------------------------------------------------------- submit + wall
function renderFoot() {
  foot.classList.toggle('on', S.mixed);
  $('#save').hidden = S.saved; form.hidden = true; $('#seeWall').hidden = !S.saved;
  foot.querySelector('.line').textContent = S.saved ? `${S.name} · ${S.results.karaoke?.song || ''}` : copy.foot.line;
  $('#who').textContent = '';
}
$('#save').onclick = () => { $('#save').hidden = true; form.hidden = false; nameIn.value = S.name || ''; nameIn.focus(); };
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = nameIn.value.trim(); if (!name) { nameIn.focus(); return; }
  S.name = name; S.saved = true; S.tf = props.dumplingTransforms() || S.tf; save();
  nameIn.blur(); renderFoot(); sound.play('done');
  openWall();
});
$('#seeWall').onclick = () => openWall();
$('#wallBack').onclick = () => closeWall();

const wall = $('#wall'), wrow = $('#wrow');
const card = (p, you) => {
  const img = props.snapshot({ drink: p.drink, dumplings: p.dumplings, karaoke: p.karaoke, dumplingTf: p.tf });
  const a = 520 / 340, sty = `left:${(REGION.x0 + .5) * 100}%;width:${(REGION.x1 - REGION.x0) * 100}%;top:${-REGION.top / a * 100}%;height:${(a + REGION.top + REGION.bottom) / a * 100}%`;
  return `<article class="card" aria-label="${esc(p.name)}: ${esc(p.karaoke?.song)}">${you ? `<span class="tag">${esc(copy.wall.yours)}</span>` : ''}
    <div class="cg"></div><div class="ci"><div class="k">${esc(copy.pass.kicker)}</div><div class="nm">${esc(p.name)}</div><div class="sg">${esc(p.karaoke?.song)}</div></div>
    <img src="${img}" alt="" style="${sty}"></article>`;
};
const openWall = () => {
  const mine = { name: S.name, drink: S.results.drink, dumplings: S.results.dumplings, karaoke: S.results.karaoke, tf: S.tf };
  wrow.innerHTML = [...DEMOS.map((d) => card(d, false)), card(mine, true)].join('');
  wrow.querySelectorAll('.card').forEach((c, i) => { c.style.transitionDelay = `${.25 + i * .09}s`; });
  document.body.classList.add('walled');
  props.setVisible(false); bg.setDolly(reduced ? 0 : 4);
  wall.classList.add('on');
  requestAnimationFrame(() => { if (wrow.scrollWidth <= wrow.clientWidth) return; const last = wrow.lastElementChild; wrow.scrollTo({ left: last.offsetLeft - (wrow.clientWidth - last.offsetWidth) / 2, behavior: 'instant' }); });
  setTimeout(() => $('#wallBack').focus({ preventScroll: true }), 400);
};
const closeWall = () => {
  wall.classList.remove('on'); document.body.classList.remove('walled');
  props.setVisible(true); bg.setDolly(0);
  setTimeout(() => $('#seeWall').focus({ preventScroll: true }), 300);
};

// ---------------------------------------------------------------- background objects are tactile
const isUi = (t) => t.closest?.('[data-ui], .sheet, #wall');
addEventListener('pointerdown', (e) => {
  if (isUi(e.target) || sheet.classList.contains('on') || wall.classList.contains('on')) return;
  const o = bg.pick(e.clientX, e.clientY); if (o) bg.react(o);
});
let hoverT = 0;
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const now = performance.now(); if (now - hoverT < 60) return; hoverT = now;
  document.body.style.cursor = !isUi(e.target) && !sheet.classList.contains('on') && !wall.classList.contains('on') && bg.pick(e.clientX, e.clientY) ? 'pointer' : '';
}, { passive: true });

// ---------------------------------------------------------------- restore
for (const st of copy.stops) if (S.results[st.id]) await place(st.id, S.results[st.id], false);
bg.requestFrame(500);
