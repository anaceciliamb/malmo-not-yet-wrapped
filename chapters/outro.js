// Outro — the Wrapped "summary card": the whole night on one shareable ticket.
const CSS = `
.chapter--outro .slide{display:grid;align-items:center;gap:clamp(20px,4vw,72px);grid-template-columns:1fr}
@media (min-width:960px){.chapter--outro .slide{grid-template-columns:1.05fr .95fr;padding-left:7vw;padding-right:7vw}}
.o-head .t-kicker{color:var(--mute);margin-bottom:12px}
.o-head h2{font-size:clamp(52px,9.5vw,168px)}
.o-head h2 em{font-family:var(--font-serif);font-weight:400;letter-spacing:-.02em;color:var(--a)}
.o-head .r{display:block;overflow:hidden;padding-bottom:.05em}
.o-head .r>span{display:inline-block;transform:translateY(105%)}
.is-in .o-head .r>span{animation:oUp 1.1s var(--ease-out) forwards;animation-delay:calc(var(--i)*110ms)}
@keyframes oUp{to{transform:none}}
.o-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:clamp(18px,3vh,32px);opacity:0}
.is-in .o-actions{animation:oFade .8s .7s forwards} @keyframes oFade{to{opacity:1}}
.o-btn{text-decoration:none;display:inline-flex;align-items:center;padding:14px 22px;border-radius:999px;font-weight:700;font-size:15px;font-variation-settings:"wdth" 88;transition:transform .4s var(--ease-back),background .3s}
.o-btn:hover{transform:translateY(-2px) scale(1.03)}
.o-btn.pri{background:var(--a);color:#07060d}
.o-btn.sec{background:rgba(255,255,255,.1);backdrop-filter:blur(8px)}

/* the card */
.o-card-wrap{perspective:1200px;justify-self:center;width:min(100%,440px)}
.o-card{position:relative;border-radius:26px;padding:3px;transform-style:preserve-3d;
  background:conic-gradient(from var(--ang,0deg),#c8ff3d,#3df2ff,#7b2cff,#ff2fd0,#ff3b2f,#ffc93d,#c8ff3d);
  transform:rotateX(calc(var(--ty,0)*-8deg)) rotateY(calc(var(--tx,0)*10deg)) translateY(40px) scale(.94);opacity:0;
  transition:transform .3s ease-out}
.is-in .o-card{animation:oCard 1.2s .25s var(--ease-out) forwards}
@keyframes oCard{to{opacity:1;transform:rotateX(calc(var(--ty,0)*-8deg)) rotateY(calc(var(--tx,0)*10deg))}}
.o-card-in{position:relative;border-radius:23px;background:#0c0a14;padding:clamp(18px,3vh,26px) clamp(18px,2.4vw,26px);overflow:hidden}
.o-card-in::before{content:"";position:absolute;inset:0;pointer-events:none;mix-blend-mode:screen;opacity:.5;
  background:radial-gradient(120% 60% at calc(50% + var(--tx,0)*40%) -10%,rgba(200,255,61,.35),transparent 60%),
             radial-gradient(90% 50% at calc(50% - var(--tx,0)*40%) 110%,rgba(255,47,208,.35),transparent 60%)}
.o-card .row1{display:flex;justify-content:space-between;align-items:center;font-family:var(--font-mono);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--mute)}
.o-card .date{font-weight:800;font-size:clamp(54px,8vh,84px);letter-spacing:-.05em;line-height:.85;font-variation-settings:"wdth" 78;margin:14px 0 2px}
.o-card .date small{display:block;font-family:var(--font-serif);font-style:italic;font-weight:400;font-size:.32em;letter-spacing:0;color:var(--mute);margin-top:.25em}
.o-card h3{font-family:var(--font-mono);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--mute);margin:18px 0 6px;font-weight:400}
.o-card ol{list-style:none}
.o-card li{display:grid;grid-template-columns:22px 1fr auto;gap:10px;align-items:baseline;padding:9px 0;border-top:1px solid rgba(255,255,255,.1)}
.o-card li .n{font-family:var(--font-mono);font-size:11px;color:var(--mute)}
.o-card li b{font-size:21px;letter-spacing:-.03em;font-variation-settings:"wdth" 85}
.o-card li i{font-family:var(--font-serif);font-size:15px;color:var(--mute);margin-left:6px}
.o-card li .w{font-family:var(--font-mono);font-size:12px}
.o-card li:nth-child(1) b{color:#c8ff3d}.o-card li:nth-child(2) b{color:#ff5a3d}.o-card li:nth-child(3) b{color:#ff2fd0}
.o-card .stats{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}
.o-card .stat{background:rgba(255,255,255,.05);border-radius:14px;padding:10px 12px}
.o-card .stat span{display:block;font-family:var(--font-mono);font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:var(--mute)}
.o-card .stat b{font-size:22px;letter-spacing:-.03em;font-variant-numeric:tabular-nums}
.o-card .fine{margin-top:14px;font-size:12px;line-height:1.45;color:var(--mute)}
.o-card .fine b{color:var(--ink);font-weight:600}
@media (max-width:959px){
  .chapter--outro .slide{align-content:start;overflow-y:auto;padding-top:calc(var(--safe-t) + 76px)}
  .o-head h2{font-size:clamp(44px,13vw,80px)}
}
`;



export default {
  id: 'outro', title: 'See you there',
  palette: { bg: '#07060d', ink: '#f6f1ea', a: '#c8ff3d', b: '#3df2ff', c: '#ff2fd0', d: '#7b2cff' },
  aurora: { intensity: 1.2, speed: 0.9, mode: 1, scale: 1.4 },
  copy: {
    kicker: "That's a wrap. Almost.", line1: 'See you', line2: 'Wednesday.',
    'btn.calendar': 'Add to calendar', 'btn.copy': 'Copy details', 'btn.replay': 'Replay ↺', 'btn.copied': 'Copied ✦', 'btn.copyBlocked': 'Copy blocked',
    'card.brand': 'Malmö Wrapped ’26', 'card.tagline': 'Because we can', 'card.date': 'Wed 9 Dec', 'card.event': 'All-company Christmas party',
    'card.listTitle': 'Top tracks of the night',
    'card.1.title': 'Pre-drinks', 'card.1.where': 'the Office', 'card.1.when': '16:00',
    'card.2.title': 'Dinner', 'card.2.where': 'Såjja', 'card.2.when': '18:00',
    'card.3.title': 'Karaoke', 'card.3.where': 'Camping', 'card.3.when': 'Later',
    'card.startsIn': 'Starts in', 'card.now': 'Now!', 'card.after': 'Wrapped',
    'card.stat2.label': 'Genre', 'card.stat2.value': 'Festive chaos',
    'card.fine1': 'RSVPs closed 27 Nov. Reacted on Slack with chopsticks (food) + mic (karaoke)?', 'card.fine2': "You're in.",
    'card.fine3': 'Allergies or changes? Message the office manager.',
    'calendar.title': 'Malmö office Christmas party ✦', 'calendar.location': 'Malmö',
    'calendar.details': 'Malmö office Christmas party — Wednesday 9 December\n16:00 Pre-drinks @ the Office\n18:00 Dinner @ Såjja (Asian fusion)\nLater: Karaoke @ Camping\nBecause we can!',
  },
  slides: [{ id: 'card', duration: null }],

  mount({ root, slides, ctx }) {
    const style = document.createElement('style'); style.textContent = CSS; root.appendChild(style);
    const s = slides[0];
    const r = (t, i) => `<span class="r" style="--i:${i}"><span>${t}</span></span>`;
    const H = (k) => ctx.h('outro.' + k), T = (k) => ctx.t('outro.' + k);
    const DETAILS = T('calendar.details');
    const GCAL = 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: T('calendar.title'), dates: '20261209T160000/20261209T235900', ctz: 'Europe/Stockholm', details: DETAILS, location: T('calendar.location') }).toString();
    s.innerHTML = `
      <div class="o-head">
        <div class="t-kicker">${H('kicker')}</div>
        <h2 class="t-display">${r(H('line1'), 0)}${r('<em>' + H('line2') + '</em>', 1)}</h2>
        <div class="o-actions" data-interactive>
          <a class="o-btn pri" data-act="gcal" target="_blank" rel="noopener" href="${GCAL.replace(/&/g, '&amp;')}">${H('btn.calendar')}</a>
          <button class="o-btn sec" data-act="copy">${H('btn.copy')}</button>
          <button class="o-btn sec" data-act="replay">${H('btn.replay')}</button>
        </div>
      </div>
      <div class="o-card-wrap" data-interactive>
        <div class="o-card"><div class="o-card-in">
          <div class="row1"><span>✦ ${H('card.brand')}</span><span>${H('card.tagline')}</span></div>
          <div class="date">${H('card.date')}<small>${H('card.event')}</small></div>
          <h3>${H('card.listTitle')}</h3>
          <ol>${[1, 2, 3].map((n) => `
            <li><span class="n">${n}</span><span><b>${H(`card.${n}.title`)}</b><i>${H(`card.${n}.where`)}</i></span><span class="w">${H(`card.${n}.when`)}</span></li>`).join('')}
          </ol>
          <div class="stats">
            <div class="stat"><span>${H('card.startsIn')}</span><b data-cd>—</b></div>
            <div class="stat"><span>${H('card.stat2.label')}</span><b>${H('card.stat2.value')}</b></div>
          </div>
          <p class="fine">${H('card.fine1')} <b>${H('card.fine2')}</b> ${H('card.fine3')}</p>
        </div></div>
      </div>`;

    const card = s.querySelector('.o-card');
    const cd = s.querySelector('[data-cd]');
    const target = new Date('2026-12-09T16:00:00+01:00').getTime();
    const tick = () => {
      const ms = target - Date.now();
      if (ms <= 0) { cd.textContent = Date.now() - target < 12 * 36e5 ? T('card.now') : T('card.after'); return; }
      const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4);
      cd.textContent = d > 0 ? `${d}d ${h}h ${m}m` : `${h}h ${m}m`;
    };
    tick(); const iv = setInterval(tick, 15000);

    s.querySelector('.o-actions').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (ctx.editing) { e.preventDefault(); return; }
      ctx.sound.blip(1046.5, { dur: 0.25, type: 'triangle' });
      if (b.dataset.act === 'replay') return ctx.goTo('intro', 0);
      if (b.dataset.act === 'copy') {
        navigator.clipboard?.writeText(DETAILS).then(() => (b.textContent = T('btn.copied')), () => (b.textContent = T('btn.copyBlocked')));
      }
    });

    const bed = {
      start(ac, out) {
        const g = ac.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.4, ac.currentTime, 1.5); g.connect(out);
        const chords = [[261.6, 329.6, 392, 493.9], [220, 277.2, 329.6, 415.3], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 392]];
        let i = 0, stop = false, t = ac.currentTime + 0.1;
        const play = () => {
          if (stop) return;
          while (t < ac.currentTime + 1) {
            chords[i % 4].forEach((f) => {
              const o = ac.createOscillator(), e = ac.createGain(); o.type = 'sine'; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 10;
              e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(0.05, t + 0.6); e.gain.linearRampToValueAtTime(0, t + 2.4);
              o.connect(e).connect(g); o.start(t); o.stop(t + 2.5);
            });
            t += 2.2; i++;
          }
          setTimeout(play, 400);
        };
        play();
        return () => { stop = true; g.gain.setTargetAtTime(0, ac.currentTime, 0.4); setTimeout(() => g.disconnect(), 2000); };
      },
    };

    let ang = 0;
    return {
      enter(i, { fromChapter }) {
        if (fromChapter) ctx.sound.setBed(bed);
        s.classList.add('is-in');
        ctx.aurora.set({ intensity: 1.2, speed: 0.9, mode: 1, scale: 1.4 });
      },
      leave() { s.classList.remove('is-in'); },
      frame(now, dt) {
        ang = (ang + dt * 0.03) % 360;
        card.style.setProperty('--ang', ang + 'deg');
        card.style.setProperty('--tx', ctx.pointer.sx.toFixed(3)); card.style.setProperty('--ty', ctx.pointer.sy.toFixed(3));
      },
      destroy() { clearInterval(iv); },
    };
  },
};
