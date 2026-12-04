// ===== Story engine =====
// See CONTRACT.md for the chapter API.
import { Aurora } from './aurora.js';
import { Sound } from './audio.js';
import { Copy } from './copy.js';

const $ = (s, r = document) => r.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Story {
  constructor(chapters, copy = new Copy()) {
    this.chapters = chapters;
    this.copy = copy;
    chapters.forEach((ch) => {
      const meta = {}; for (const k of ['title', 'time', 'venue']) if (ch[k]) meta['chapter.' + k] = ch[k];
      copy.register(ch.id, meta); copy.register(ch.id, ch.copy);
    });
    this.app = $('#app');
    this.stage = $('#stage');
    this.flat = [];                 // [{ci, si}]
    this.ci = -1; this.si = -1; this.idx = -1;
    this.elapsed = 0; this.paused = false; this.holdPaused = false;
    this.live = new Map();          // ci -> { root, slides[], inst, ready }
    this.pointer = { x: 0, y: 0, sx: 0, sy: 0 };   // -1..1, sx/sy smoothed
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.isMobile = matchMedia('(hover: none)').matches || innerWidth < 760;
    this.aurora = new Aurora($('#aurora'), { reduced: this.reduced });
    this.sound = new Sound();
    this.listeners = new Set();
    chapters.forEach((ch, ci) => ch.slides.forEach((s, si) => this.flat.push({ ci, si })));
    this.ctx = this.makeCtx();
    this.buildProgress();
    this.bindInput();
    this.last = performance.now();
    requestAnimationFrame(this.loop);
  }

  makeCtx() {
    const story = this;
    return {
      next: () => story.next(), prev: () => story.prev(),
      goTo: (chapterId, slide = 0) => story.goTo(chapterId, slide),
      pause: () => story.setPaused(true), resume: () => story.setPaused(false),
      get paused() { return story.paused || story.holdPaused; },
      /** reset auto-advance timer, optionally with new duration for the active slide (ms or null = wait) */
      setDuration: (ms) => { const { ci, si } = story.flat[story.idx]; story.chapters[ci].slides[si].duration = ms; story.elapsed = 0; },
      pointer: story.pointer,
      aurora: story.aurora,             // .set({ palette, intensity, speed, scale, focus })
      sound: story.sound,               // .on, .ctx(), .out, .blip(), .onChange(fn)
      get reduced() { return story.reduced; },
      get isMobile() { return story.isMobile; },
      get width() { return innerWidth; }, get height() { return innerHeight; },
      dpr: Math.min(devicePixelRatio || 1, 2),
      onResize: (fn) => { story.listeners.add(fn); return () => story.listeners.delete(fn); },
      asset: (p) => new URL('../assets/' + p, import.meta.url).href,
      t: (key, fb) => story.copy.t(key, fb),        // plain string (canvas, 3D, aria, attributes)
      h: (key, fb) => story.copy.h(key, fb),        // escaped <span data-copy> for templates (inline-editable)
      get editing() { return story.copy.editing; },
    };
  }

  buildProgress() {
    const bar = $('#progress');
    bar.innerHTML = '';
    this.segs = this.flat.map(({ ci, si }) => {
      const s = document.createElement('div');
      s.className = 'seg' + (si === 0 && ci > 0 ? ' gap' : '');
      s.innerHTML = '<i></i>';
      bar.appendChild(s);
      return s;
    });
  }

  // ---- chapter lifecycle ----
  async ensure(ci) {
    if (ci < 0 || ci >= this.chapters.length) return null;
    if (this.live.has(ci)) return this.live.get(ci);
    const ch = this.chapters[ci];
    const root = document.createElement('section');
    root.className = 'chapter chapter--' + ch.id;
    root.dataset.chapter = ch.id;
    const layer = document.createElement('div');
    layer.className = 'chapter-layer';
    root.appendChild(layer);
    const slides = ch.slides.map((s) => {
      const el = document.createElement('div');
      el.className = 'slide';
      el.dataset.slide = s.id;
      root.appendChild(el);
      return el;
    });
    this.stage.appendChild(root);
    const entry = { root, layer, slides, inst: null, ready: null };
    this.live.set(ci, entry);
    entry.ready = Promise.resolve()
      .then(() => ch.mount({ root, layer, slides, ctx: this.ctx }))
      .then((inst) => (entry.inst = inst || {}))
      .catch((e) => { console.error('[chapter mount]', ch.id, e); entry.inst = {}; });
    return entry;
  }

  release(keep) {
    for (const [ci, e] of this.live) {
      if (Math.abs(ci - keep) > 1) {
        try { e.inst?.destroy?.(); } catch (err) { console.error(err); }
        e.root.remove();
        this.live.delete(ci);
      }
    }
  }

  async show(idx, dir = 1) {
    idx = clamp(idx, 0, this.flat.length - 1);
    if (idx === this.idx || this.busy) return;
    this.busy = true;
    const prev = this.idx >= 0 ? this.flat[this.idx] : null;
    const { ci, si } = this.flat[idx];
    const ch = this.chapters[ci];
    const changing = !prev || prev.ci !== ci;

    const entry = await this.ensure(ci);
    await entry.ready;
    this.ensure(ci + dir); // preload neighbour (fire & forget)

    // leave old
    if (prev) {
      const pe = this.live.get(prev.ci);
      try { pe?.inst?.leave?.(prev.si, { toChapter: !changing, dir }); } catch (e) { console.error(e); }
      pe?.slides[prev.si]?.classList.remove('is-active');
    }

    if (changing) {
      this.applyPalette(ch);
      if (prev) await this.wipe(ch, dir);
      if (prev) { const pe = this.live.get(prev.ci); pe?.root.classList.remove('is-current'); }
      entry.root.classList.add('is-current');
    }

    this.idx = idx; this.ci = ci; this.si = si; this.elapsed = 0;
    entry.slides[si].classList.add('is-active');
    this.setHudChapter(ch, si);
    try { entry.inst?.enter?.(si, { fromChapter: changing, dir }); } catch (e) { console.error(e); }
    this.segs.forEach((s, i) => s.style.setProperty('--p', i < idx ? 1 : 0));
    this.release(ci);
    this.busy = false;
    if (idx > 0) this.app.classList.add('hint-off');
  }

  applyPalette(ch) {
    const p = ch.palette;
    const r = document.documentElement.style;
    r.setProperty('--bg', p.bg); r.setProperty('--ink', p.ink || '#f6f1ea');
    ['a', 'b', 'c', 'd'].forEach((k) => r.setProperty('--' + k, p[k]));
    this.aurora.set({ palette: [p.a, p.b, p.c, p.d], bg: p.bg, ...(ch.aurora || {}) });
  }

  setHudChapter(ch, si) {
    const t = (k) => this.copy.t(`${ch.id}.chapter.${k}`, ch[k]);
    const label = ch.num ? `${ch.num} · ${ch.time ? t('time') + ' · ' : ''}${t('title')}` : t('title');
    $('#hud-chapter').textContent = label;
  }

  wipe(ch, dir) {
    if (this.reduced || !ch.num) return Promise.resolve();
    const w = $('#wipe');
    w.style.setProperty('--wipe', ch.palette.a);
    w.querySelector('.wipe-num').textContent = ch.num;
    w.querySelector('.wipe-title').textContent = this.copy.t(`${ch.id}.chapter.title`, ch.title);
    const from = dir > 0 ? 'inset(100% 0 0 0)' : 'inset(0 0 100% 0)';
    const mid = 'inset(0 0 0 0)';
    const to = dir > 0 ? 'inset(0 0 100% 0)' : 'inset(100% 0 0 0)';
    const num = w.querySelector('.wipe-num');
    num.animate([{ transform: 'translateY(30%) scale(.9)' }, { transform: 'translateY(0) scale(1)' }], { duration: 900, easing: 'cubic-bezier(.16,1,.3,1)' });
    this.sound.whoosh?.();
    return new Promise((res) => {
      const a = w.animate([{ clipPath: from }, { clipPath: mid }], { duration: 520, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' });
      a.onfinish = () => {
        res(); // swap chapter under the cover
        setTimeout(() => {
          w.animate([{ clipPath: mid }, { clipPath: to }], { duration: 620, easing: 'cubic-bezier(.76,0,.24,1)', fill: 'forwards' });
        }, 380);
      };
    });
  }

  /** rebuild every live chapter (used by the copy editor so canvas/3D text picks up edits) */
  async remount() {
    const idx = this.idx;
    for (const [, e] of this.live) { try { e.inst?.destroy?.(); } catch (err) { console.error(err); } e.root.remove(); }
    this.live.clear(); this.idx = -1; this.ci = -1;
    await this.show(idx, 1);
  }

  next() { if (this.idx < this.flat.length - 1) this.show(this.idx + 1, 1); }
  prev() { if (this.idx > 0) this.show(this.idx - 1, -1); else this.show(0); }
  goTo(chapterId, slide = 0) {
    const ci = this.chapters.findIndex((c) => c.id === chapterId);
    if (ci < 0) return;
    const idx = this.flat.findIndex((f) => f.ci === ci && f.si === slide);
    this.show(idx, idx > this.idx ? 1 : -1);
  }
  setPaused(v) { this.paused = v; this.app.classList.toggle('paused', v); }

  // ---- loop ----
  loop = (now) => {
    const dt = Math.min(64, now - this.last); this.last = now;
    const p = this.pointer; p.sx += (p.x - p.sx) * 0.06; p.sy += (p.y - p.sy) * 0.06;
    this.aurora.frame(now, dt, p);
    if (this.idx >= 0 && !this.busy) {
      const slide = this.chapters[this.ci].slides[this.si];
      if (!this.paused && !this.holdPaused && slide.duration) {
        this.elapsed += dt;
        const k = clamp(this.elapsed / slide.duration, 0, 1);
        this.segs[this.idx].style.setProperty('--p', k);
        if (k >= 1) this.next();
      } else if (!slide.duration) {
        this.segs[this.idx].style.setProperty('--p', 1);
      }
    }
    for (const [ci, e] of this.live) {
      if (ci === this.ci || e.root.classList.contains('is-current')) {
        try { e.inst?.frame?.(now, dt, this.si); } catch (err) { console.error(err); e.inst.frame = null; }
      }
    }
    requestAnimationFrame(this.loop);
  };

  // ---- input ----
  bindInput() {
    addEventListener('keydown', (e) => {
      if (e.target.closest?.('input,textarea,[contenteditable]')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); this.next(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); this.prev(); }
      else if (e.key === ' ') { e.preventDefault(); this.setPaused(!this.paused); }
      else if (e.key === 'm') this.sound.toggle();
    });
    let wheelLock = 0, wheelAcc = 0;
    addEventListener('wheel', (e) => {
      if (e.target.closest?.('[data-scroll],#copy-panel')) return;
      const now = performance.now();
      wheelAcc += e.deltaY + e.deltaX;
      if (now < wheelLock) return;
      if (Math.abs(wheelAcc) > 60) { wheelAcc > 0 ? this.next() : this.prev(); wheelLock = now + 900; wheelAcc = 0; }
    }, { passive: true });

    let down = null, holdT = 0;
    this.stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-interactive],a,button,input,textarea,[contenteditable],#copy-panel')) return;
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
      holdT = setTimeout(() => { this.holdPaused = true; this.app.classList.add('paused'); }, 260);
    });
    const up = (e) => {
      clearTimeout(holdT);
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y, dt = performance.now() - down.t;
      const wasHold = this.holdPaused;
      this.holdPaused = false; if (!this.paused) this.app.classList.remove('paused');
      down = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return dx < 0 ? this.next() : this.prev();
      if (Math.abs(dy) > 70) return dy < 0 ? this.next() : this.prev();
      if (wasHold || dt > 260) return;
      e.clientX < innerWidth * 0.3 ? this.prev() : this.next();
    };
    this.stage.addEventListener('pointerup', up);
    this.stage.addEventListener('pointercancel', () => { clearTimeout(holdT); down = null; this.holdPaused = false; });
    addEventListener('pointermove', (e) => {
      this.pointer.x = (e.clientX / innerWidth) * 2 - 1;
      this.pointer.y = -((e.clientY / innerHeight) * 2 - 1);
    });
    addEventListener('deviceorientation', (e) => {
      if (e.gamma == null) return;
      this.pointer.x = clamp(e.gamma / 30, -1, 1); this.pointer.y = clamp((45 - e.beta) / 30, -1, 1);
    });
    // focus/scrollIntoView can scroll overflow:hidden containers; the stage must never move
    document.addEventListener('scroll', (e) => {
      const t = e.target; if (t === this.app || t === this.stage || t.classList?.contains('chapter')) { t.scrollTop = 0; t.scrollLeft = 0; }
    }, true);
    const syncEdit = () => (location.hash === '#edit' ? this.copy.enable(this) : this.copy.disable());
    addEventListener('hashchange', syncEdit); setTimeout(syncEdit, 0);
    addEventListener('keydown', (e) => { if (e.shiftKey && e.key === 'E' && !e.target.closest?.('input,textarea,[contenteditable]')) this.copy.editing ? this.copy.disable() : this.copy.enable(this); });
    $('#btn-pause').addEventListener('click', () => this.setPaused(!this.paused));
    $('#btn-sound').addEventListener('click', () => this.sound.toggle());
    this.sound.onChange((on) => this.app.classList.toggle('sound', on));
    addEventListener('resize', () => {
      this.isMobile = matchMedia('(hover: none)').matches || innerWidth < 760;
      this.aurora.resize();
      this.listeners.forEach((fn) => fn(innerWidth, innerHeight));
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.sound.suspend(); else this.sound.resume(); });
  }
}
