// The pass background's style and Liquid's settings. Stored as text overrides in the 'bg' namespace (the same shared
// store as ?edit), so a save reaches everyone. bg.js reads BG every frame, so changes show live.
//   ?bg=liquid / ?bg=rings   try a style in this tab only (kept across the games' reloads)
//   ?tune                    a panel on the page: style, sliders, "Save for everyone"
import { saveAll, overrides, online } from '../../_edit/copyedit.js';

const DEF = { style: 'liquid', scale: '2.33', warp: '3', speed: '1.04', hole: '1', grain: '0.06', bright: '0.81' };
// read straight from the overrides (not editable(): plain [data-copy] paths resolve against the first namespace registered)
const saved = { ...DEF, ...(overrides().bg || {}) };
const SL = [
  { k: 'scale', label: 'Scale', min: .5, max: 2.5, step: .01 },
  { k: 'warp', label: 'Warp', min: 0, max: 6, step: .05 },
  { k: 'speed', label: 'Speed', min: 0, max: 2, step: .01 },
  { k: 'hole', label: 'Dark centre', min: 0, max: 1, step: .01 },
  { k: 'grain', label: 'Grain', min: 0, max: .15, step: .005 },
  { k: 'bright', label: 'Brightness', min: .3, max: 1.6, step: .01 },
];
const fromSaved = () => {
  const o = { style: saved.style === 'liquid' ? 'liquid' : 'rings' };
  SL.forEach(({ k }) => { const v = parseFloat(saved[k]); o[k] = Number.isFinite(v) ? v : parseFloat(DEF[k]); });
  return o;
};
export const BG = fromSaved();

const q = new URLSearchParams(location.search);
try {
  const s = q.get('bg');
  if (s === 'liquid' || s === 'rings') sessionStorage.setItem('malmo.bg', s);
  const t = sessionStorage.getItem('malmo.bg');
  if (t === 'liquid' || t === 'rings') BG.style = t;
} catch { /* private mode */ }

if (q.has('tune')) mountTune();

function mountTune() {
  const st = document.createElement('style');
  st.textContent = `
  .tune{position:fixed;z-index:60;left:calc(16px + env(safe-area-inset-left,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px));width:280px;max-height:calc(100dvh - 32px);overflow:auto;
    padding:16px;border-radius:18px;background:rgba(16,14,24,.72);border:1px solid rgba(246,241,234,.16);color:#f6f1ea;font:14px/1.4 "Instrument Sans",system-ui,sans-serif;
    backdrop-filter:blur(20px) saturate(1.2);-webkit-backdrop-filter:blur(20px) saturate(1.2)}
  .tune[hidden],.tune-show[hidden]{display:none}
  .tune .tn-tk{font:700 10px/1.4 "Space Mono",monospace;letter-spacing:.14em;text-transform:uppercase;color:rgba(246,241,234,.62);display:flex;justify-content:space-between;align-items:center}
  .tune .tn-seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:12px 0 10px;padding:3px;border-radius:12px;background:rgba(255,255,255,.06)}
  .tune .tn-seg button{all:unset;cursor:pointer;text-align:center;padding:8px;border-radius:9px;font-weight:600}
  .tune .tn-seg button[aria-pressed=true]{background:#f6f1ea;color:#0b0a10}
  .tune .tn-sl{display:grid;grid-template-columns:1fr auto;gap:2px 8px;margin:8px 0}
  .tune .tn-sl output{font:12px/1.4 "Space Mono",monospace;color:rgba(246,241,234,.62)}
  .tune .tn-sl input{grid-column:1/-1;width:100%;accent-color:#f6f1ea}
  .tune .tn-sls[aria-disabled=true]{opacity:.35;pointer-events:none}
  .tune .tn-acts{display:flex;gap:8px;margin-top:12px}
  .tune .tn-acts button,.tune-show{all:unset;cursor:pointer;font:700 11px/1 "Space Mono",monospace;letter-spacing:.1em;text-transform:uppercase;padding:11px 14px;border-radius:30px;border:1px solid rgba(246,241,234,.3)}
  .tune .tn-acts .tn-go{background:#f6f1ea;color:#0b0a10;border-color:#f6f1ea}
  .tune .tn-acts button:disabled{opacity:.4;cursor:default}
  .tune .tn-msg{font-size:12.5px;color:rgba(246,241,234,.7);margin-top:10px;min-height:1.4em}
  .tune .tn-x{all:unset;cursor:pointer;padding:2px 4px}
  .tune button:focus-visible,.tune-show:focus-visible{outline:2px solid #f6f1ea;outline-offset:2px}
  .tune-show{position:fixed;z-index:60;left:calc(16px + env(safe-area-inset-left,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px));color:#f6f1ea;background:rgba(16,14,24,.72)}`;
  document.head.appendChild(st);
  const el = document.createElement('aside'); el.className = 'tune'; el.dataset.ui = ''; el.setAttribute('aria-label', 'Background settings');
  const show = document.createElement('button'); show.type = 'button'; show.className = 'tune-show'; show.textContent = 'Background'; show.hidden = true; show.dataset.ui = '';
  const paint = () => {
    el.innerHTML = `<p class="tn-tk">Background <button class="tn-x" type="button" data-a="hide" aria-label="Hide">Hide</button></p>
      <div class="tn-seg" role="group" aria-label="Style">${['rings', 'liquid'].map((s) => `<button type="button" data-s="${s}" aria-pressed="${BG.style === s}">${s === 'rings' ? 'Rings' : 'Liquid'}</button>`).join('')}</div>
      <div class="tn-sls" aria-disabled="${BG.style !== 'liquid'}">${SL.map((s) => `<div class="tn-sl"><label for="tn-${s.k}">${s.label}</label><output id="tno-${s.k}">${BG[s.k].toFixed(2)}</output>
        <input id="tn-${s.k}" type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${BG[s.k]}" data-k="${s.k}"></div>`).join('')}</div>
      <div class="tn-acts"><button type="button" class="tn-go" data-a="save">Save for everyone</button><button type="button" data-a="undo">Undo</button></div>
      <p class="tn-msg" aria-live="polite"></p>`;
  };
  const msg = (t) => { const m = el.querySelector('.tn-msg'); if (m) m.textContent = t; };
  paint();
  el.addEventListener('input', (e) => { const k = e.target.dataset.k; if (!k) return; BG[k] = +e.target.value; el.querySelector(`#tno-${k}`).textContent = BG[k].toFixed(2); msg('Not saved yet.'); });
  el.addEventListener('click', async (e) => {
    const s = e.target.closest('[data-s]')?.dataset.s;
    if (s) { BG.style = s; try { sessionStorage.removeItem('malmo.bg'); } catch {} paint(); msg('Not saved yet.'); return; }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'hide') { el.hidden = true; show.hidden = false; show.focus(); }
    if (a === 'undo') { Object.assign(BG, fromSaved()); paint(); msg('Back to the saved settings.'); }
    if (a === 'save') {
      const b = e.target.closest('button'); b.disabled = true; msg('Saving…');
      const vals = { style: BG.style }; SL.forEach(({ k }) => { vals[k] = String(+BG[k].toFixed(3)); });
      const all = overrides(); all.bg = { ...(all.bg || {}), ...vals };
      const ok = await saveAll(all);
      Object.assign(saved, vals);
      b.disabled = false;
      msg(ok && online ? 'Saved. Everyone gets this on their next visit.' : 'Saved on this device only. The shared store didn’t answer.');
    }
  });
  show.addEventListener('click', () => { el.hidden = false; show.hidden = true; });
  document.body.append(el, show);
}
