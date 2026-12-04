// Intro — the original invite poster shatters into the world, then a Wrapped-style cold open.
const CSS = `
.chapter--intro .slide{display:flex;flex-direction:column;justify-content:center}
.chapter--intro .reveal>span{display:inline-block;transform:translateY(110%);opacity:0}
.chapter--intro .is-in .reveal>span{animation:introUp 1s var(--ease-out) forwards;animation-delay:calc(var(--i,0)*90ms + var(--d,0ms))}
@keyframes introUp{to{transform:none;opacity:1}}
.chapter--intro .reveal{display:block;overflow:hidden;padding-bottom:.06em}

/* s0 start */
.i-start{align-items:center;text-align:center;justify-content:space-between!important}
.i-start .top{margin-top:2vh}
.i-start .kick{color:var(--mute)}
.i-start h1{font-size:clamp(44px,8.4vw,128px);margin-top:10px}
.i-start h1 em{font-family:var(--font-serif);font-weight:400;font-style:italic;letter-spacing:-.02em;color:var(--a)}
.i-start .bottom{display:flex;flex-direction:column;align-items:center;gap:14px;margin-bottom:2vh}
.i-go{position:relative;padding:18px 34px;border-radius:999px;background:var(--ink);color:#07060d;font-weight:800;font-size:18px;
  letter-spacing:-.01em;font-variation-settings:"wdth" 85;overflow:hidden;transition:transform .5s var(--ease-back)}
.i-go:hover{transform:scale(1.06)}
.i-go::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.9) 50%,transparent 70%);
  transform:translateX(-120%);animation:sheen 2.8s 1.2s infinite}
@keyframes sheen{to{transform:translateX(120%)}}
.i-go .star{display:inline-block;margin-left:6px;animation:spin 4s linear infinite}
.i-start .snd{font-family:var(--font-mono);font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--mute)}
.i-start.boom .top,.i-start.boom .bottom{transition:opacity .5s,transform .8s var(--ease-io);opacity:0;transform:scale(.9)}

/* s1 cold open */
.i-cold h2{font-size:clamp(40px,9vw,150px)}
.i-cold .num{color:var(--a)}
.i-cold p{font-family:var(--font-serif);font-style:italic;font-size:clamp(22px,3vw,40px);color:var(--mute);margin-top:18px;max-width:22ch}
.i-cold .stack{display:flex;flex-direction:column;gap:.1em}
.i-cold .strike{position:relative;color:var(--mute)}
.i-cold .strike::after{content:"";position:absolute;left:-2%;right:-2%;top:54%;height:.09em;background:var(--a);transform:scaleX(0);transform-origin:0 50%}
.i-cold .is-in .strike::after,.i-cold.is-in .strike::after{animation:strike .6s var(--ease-out) forwards;animation-delay:calc(var(--i)*90ms + 700ms)}
@keyframes strike{to{transform:scaleX(1)}}

/* s2 date */
.i-date{align-items:flex-start}
.i-date .big{font-size:clamp(120px,34vw,460px);line-height:.78;letter-spacing:-.05em;font-variation-settings:"wdth" 75;color:var(--a);
  display:flex;flex-wrap:wrap}
.i-date .big .dot{color:var(--ink);margin:0 .02em}
.i-date .day{font-family:var(--font-serif);font-style:italic;font-size:clamp(36px,6vw,96px);line-height:1;margin-top:.15em}
.i-date .cd{display:flex;gap:clamp(14px,3vw,40px);margin-top:clamp(18px,4vh,40px);font-family:var(--font-mono);text-transform:uppercase;font-size:11px;letter-spacing:.12em;color:var(--mute)}
.i-date .cd b{display:block;font-family:var(--font-display);font-size:clamp(28px,4vw,52px);letter-spacing:-.03em;color:var(--ink);font-variant-numeric:tabular-nums;font-weight:800}

/* s3 lineup */
.i-line .kick{color:var(--a);margin-bottom:14px}
.i-line h2{font-size:clamp(34px,6vw,84px);margin-bottom:clamp(16px,3vh,32px)}
.i-line ol{list-style:none;border-top:1px solid rgba(255,255,255,.18)}
.i-line li{display:grid;grid-template-columns:2.2em 1fr auto;align-items:baseline;gap:12px;padding:clamp(10px,2vh,20px) 0;border-bottom:1px solid rgba(255,255,255,.18);
  opacity:0;transform:translateX(-30px)}
.i-line.is-in li{animation:introRow .9s var(--ease-out) forwards;animation-delay:calc(var(--i)*140ms + 300ms)}
@keyframes introRow{to{opacity:1;transform:none}}
.i-line li .n{font-family:var(--font-mono);font-size:13px;color:var(--mute)}
.i-line li .t{font-weight:800;font-size:clamp(30px,6.4vw,92px);letter-spacing:-.04em;line-height:.9;font-variation-settings:"wdth" 80}
.i-line li .t small{display:block;font-family:var(--font-serif);font-style:italic;font-weight:400;font-size:.34em;letter-spacing:0;color:var(--mute);margin-top:.2em}
.i-line li .w{font-family:var(--font-mono);font-size:clamp(12px,1.4vw,16px);color:var(--ink)}
.i-line li:nth-child(1) .t{color:#c8ff3d} .i-line li:nth-child(2) .t{color:#ff5a3d} .i-line li:nth-child(3) .t{color:#ff2fd0}
@media (min-width:900px){.chapter--intro .slide{padding-left:9vw;padding-right:9vw}}
`;

const lines = (arr, cls = '', d = 0) => arr.map((t, i) => `<span class="reveal ${cls}" style="--i:${i};--d:${d}ms"><span>${t}</span></span>`).join('');

export default {
  id: 'intro', title: 'Malmö Wrapped ’26',
  palette: { bg: '#07060d', ink: '#f6f1ea', a: '#c8ff3d', b: '#3df2ff', c: '#7b2cff', d: '#ff4fd8' },
  aurora: { intensity: 0.15, speed: 0.6 },
  copy: {
    'start.kicker': 'Malmö office · All-company Christmas party',
    'start.line1': 'Your night,', 'start.line2': 'pre-wrapped.',
    'start.button': 'Unwrap it', 'start.sound': 'Best with sound on',
    'cold.line1': '2026 was', 'cold.line2': 'a lot of standups.', 'cold.line3': 'a lot of Slack.', 'cold.line4': 'a lot.',
    'cold.sub': 'But one night is still unwrapped.',
    'date.kicker': 'Save the date', 'date.day': '09', 'date.month': '12', 'date.sub': 'Wednesday. Because we can.',
    'date.days': 'days', 'date.hours': 'hours', 'date.min': 'min', 'date.sec': 'sec', 'date.aria': 'Countdown to 16:00 on 9 December',
    'lineup.kicker': 'The plan · 3 tracks', 'lineup.line1': 'Your top 3', 'lineup.line2': 'of the night',
    'lineup.1.title': 'Pre-drinks', 'lineup.1.where': '@ the Office', 'lineup.1.when': '16:00',
    'lineup.2.title': 'Dinner', 'lineup.2.where': '@ Såjja · Asian fusion', 'lineup.2.when': '18:00',
    'lineup.3.title': 'Karaoke', 'lineup.3.where': '@ Camping', 'lineup.3.when': 'Later',
  },
  slides: [{ id: 'start', duration: null }, { id: 'cold', duration: 6500 }, { id: 'date', duration: 6000 }, { id: 'lineup', duration: 6500 }],

  async mount({ root, layer, slides, ctx }) {
    const style = document.createElement('style'); style.textContent = CSS; root.appendChild(style);
    const [s0, s1, s2, s3] = slides;
    s0.classList.add('i-start'); s1.classList.add('i-cold'); s2.classList.add('i-date'); s3.classList.add('i-line');

    const H = (k) => ctx.h('intro.' + k);
    s0.innerHTML = `
      <div class="top">
        <div class="t-kicker kick">${H('start.kicker')}</div>
        <h1 class="t-display">${lines([H('start.line1'), '<em>' + H('start.line2') + '</em>'])}</h1>
      </div>
      <div class="bottom">
        <button class="i-go" data-interactive>${H('start.button')} <span class="star">✦</span></button>
        <div class="snd">${H('start.sound')}</div>
      </div>`;
    s1.innerHTML = `<div class="stack">
        <h2 class="t-display">${lines([H('cold.line1'), '<span class="strike">' + H('cold.line2') + '</span>', '<span class="strike">' + H('cold.line3') + '</span>', H('cold.line4')])}</h2>
        <p>${H('cold.sub')}</p></div>`;
    s2.innerHTML = `
      <div class="t-kicker" style="color:var(--mute);margin-bottom:8px">${H('date.kicker')}</div>
      <div class="big t-display">${lines([H('date.day'), '<span class="dot">.</span>' + H('date.month')])}</div>
      <div class="day">${lines([H('date.sub')])}</div>
      <div class="cd" aria-label="${ctx.t('intro.date.aria').replace(/"/g, '&quot;')}"><div><b data-k="d">0</b>${H('date.days')}</div><div><b data-k="h">00</b>${H('date.hours')}</div><div><b data-k="m">00</b>${H('date.min')}</div><div><b data-k="s">00</b>${H('date.sec')}</div></div>`;
    s3.innerHTML = `
      <div class="t-kicker kick">${H('lineup.kicker')}</div>
      <h2 class="t-display">${lines([H('lineup.line1'), H('lineup.line2')])}</h2>
      <ol>${[1, 2, 3].map((n, i) => `
        <li style="--i:${i}"><span class="n">0${n}</span><span class="t">${H(`lineup.${n}.title`)}<small>${H(`lineup.${n}.where`)}</small></span><span class="w">${H(`lineup.${n}.when`)}</span></li>`).join('')}
      </ol>`;

    // ---- countdown ----
    const target = new Date('2026-12-09T16:00:00+01:00').getTime();
    const cdEls = Object.fromEntries([...s2.querySelectorAll('[data-k]')].map((e) => [e.dataset.k, e]));
    const tick = () => {
      let ms = Math.max(0, target - Date.now());
      const d = Math.floor(ms / 864e5); ms -= d * 864e5; const h = Math.floor(ms / 36e5); ms -= h * 36e5;
      const m = Math.floor(ms / 6e4); ms -= m * 6e4; const s = Math.floor(ms / 1e3);
      cdEls.d.textContent = d; cdEls.h.textContent = String(h).padStart(2, '0'); cdEls.m.textContent = String(m).padStart(2, '0'); cdEls.s.textContent = String(s).padStart(2, '0');
    };
    tick(); const cdInt = setInterval(tick, 1000);

    let THREE, renderer, scene, cam, tex, geo, mat, mesh, pm, baubles, sph, fit, offR = () => {}, glReady = false;
    const AR = 1024 / 572;
    const initGL = async () => {
    // ---- shattering invite (three.js) ----
    THREE = await import('three');
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(ctx.dpr); renderer.setSize(innerWidth, innerHeight); renderer.setClearColor(0, 0);
    layer.appendChild(renderer.domElement);
    Object.assign(renderer.domElement.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', opacity: 0, transition: 'opacity 1.2s' });
    scene = new THREE.Scene();
    cam = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 100); cam.position.z = 10;

    tex = await new THREE.TextureLoader().loadAsync(ctx.asset('invite.webp'));
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const GX = 32, GY = 18;
    const pos = [], uv = [], cen = [], rnd = [];
    for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) {
      // jittered tiles split into two triangles each — they fly apart individually
      const x0 = x / GX, x1 = (x + 1) / GX, y0 = y / GY, y1 = (y + 1) / GY;
      const tris = Math.random() < 0.5 ? [[[x0, y0], [x1, y0], [x1, y1]], [[x0, y0], [x1, y1], [x0, y1]]] : [[[x0, y0], [x1, y0], [x0, y1]], [[x1, y0], [x1, y1], [x0, y1]]];
      for (const tri of tris) {
        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        const r = [Math.random(), Math.random(), Math.random(), Math.random()];
        for (const [u, v] of tri) {
          pos.push((u - 0.5) * AR, v - 0.5, 0); uv.push(u, v);
          cen.push((cx - 0.5) * AR, cy - 0.5, 0); rnd.push(...r);
        }
      }
    }
    geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('aCenter', new THREE.Float32BufferAttribute(cen, 3));
    geo.setAttribute('aRand', new THREE.Float32BufferAttribute(rnd, 4));
    mat = new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
      uniforms: { uMap: { value: tex }, uP: { value: 0 }, uT: { value: 0 }, uTilt: { value: new THREE.Vector2() }, uHit: { value: new THREE.Vector2() } },
      vertexShader: `
        attribute vec3 aCenter; attribute vec4 aRand; uniform float uP,uT; uniform vec2 uTilt,uHit;
        varying vec2 vUv; varying float vA; varying float vGlow;
        mat3 rot(vec3 a,float t){a=normalize(a);float s=sin(t),c=cos(t),o=1.-c;
          return mat3(o*a.x*a.x+c,o*a.x*a.y-a.z*s,o*a.z*a.x+a.y*s, o*a.x*a.y+a.z*s,o*a.y*a.y+c,o*a.y*a.z-a.x*s, o*a.z*a.x-a.y*s,o*a.y*a.z+a.x*s,o*a.z*a.z+c);}
        void main(){
          vUv=uv;
          float dist=length(aCenter.xy-uHit);
          float p=clamp((uP*1.6 - dist*.35 - aRand.w*.15),0.,1.);   // shockwave from the hit point
          float e=1.-pow(1.-p,3.);
          vec3 local=position-aCenter;
          local=rot(aRand.xyz-.5, e*(4.+aRand.x*8.))*local;
          vec3 dir=normalize(vec3(aCenter.xy-uHit+ (aRand.xy-.5)*.4, .9+aRand.z*1.6));
          vec3 c=aCenter + dir*e*(2.5+aRand.y*9.) + vec3(0.,-e*e*1.2,0.);
          // idle: breathing + pointer tilt
          c.z+= sin(uT*1.2+aCenter.x*2.+aCenter.y*3.)*.008*(1.-e);
          vec3 wp=local+c;
          wp=rot(vec3(1,0,0),-uTilt.y*.18*(1.-e))*rot(vec3(0,1,0),uTilt.x*.25*(1.-e))*wp;
          vA=1.-smoothstep(.55,1.,e); vGlow=e;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(wp,1.);
        }`,
      fragmentShader: `
        uniform sampler2D uMap; varying vec2 vUv; varying float vA; varying float vGlow;
        void main(){ vec4 c=texture2D(uMap,vUv);
          c.rgb+=vec3(.9,1.,.4)*vGlow*.35*(1.-vGlow)*4.;   // hot flash on the shards as they leave
          gl_FragColor=vec4(c.rgb, c.a*vA); }`,
    });
    mesh = new THREE.Mesh(geo, mat); scene.add(mesh);

    // a few chrome baubles that burst out of the poster with the shards
    pm = new THREE.PMREMGenerator(renderer);
    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    baubles = new THREE.Group(); scene.add(baubles);
    const bcols = ['#c8ff3d', '#ff2fd0', '#3df2ff', '#ffc93d', '#ff3b2f', '#7b2cff'];
    sph = new THREE.SphereGeometry(1, 48, 32);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.MeshPhysicalMaterial({ color: bcols[i % bcols.length], metalness: 1, roughness: 0.08, iridescence: 1, iridescenceIOR: 1.6, clearcoat: 1 });
      const b = new THREE.Mesh(sph, m);
      b.userData = { v: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.2) * 7, 2 + Math.random() * 4), spin: Math.random() * 3, s: 0.06 + Math.random() * 0.12 };
      b.scale.setScalar(0.0001); baubles.add(b);
    }

    fit = () => {
      cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
      const vh = 2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.z, vw = vh * cam.aspect;
      // fit the poster in the gap between the headline and the button
      const top = s0.querySelector('.top').getBoundingClientRect().bottom, bot = s0.querySelector('.bottom').getBoundingClientRect().top;
      const gapPx = Math.max(120, bot - top - 36), u = vh / innerHeight;
      const s = Math.min((vw * (innerWidth < 760 ? 0.94 : 0.7)) / AR, gapPx * u);
      mesh.scale.setScalar(s); mesh.position.y = (innerHeight / 2 - (top + bot) / 2) * u;
    };
    fit(); requestAnimationFrame(fit); document.fonts?.ready.then(fit); offR = ctx.onResize(fit);
    glReady = true;
    requestAnimationFrame(() => { if (s0.classList.contains('is-active')) renderer.domElement.style.opacity = 1; });

    };
    initGL().catch((e) => console.error('[intro gl]', e));

    // ---- state ----
    let boom = 0, boomAt = -1, exploded = false;
    const go = s0.querySelector('.i-go');
    const explode = (ev) => {
      if (ctx.editing) return;
      if (!glReady) { ctx.sound.set?.(true); return ctx.next(); }
      if (exploded) return; exploded = true;
      ctx.sound.set?.(true);
      if (ev && ev.clientX != null) {
        // map click to poster space so the shockwave starts where you clicked
        const r = new THREE.Raycaster(); r.setFromCamera(new THREE.Vector2((ev.clientX / innerWidth) * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1), cam);
        const hit = r.intersectObject(mesh)[0]; if (hit) { const lp = mesh.worldToLocal(hit.point.clone()); mat.uniforms.uHit.value.set(lp.x, lp.y); }
      }
      s0.classList.add('boom'); boomAt = performance.now();
      ctx.aurora.set({ intensity: 1.15, speed: 1.4 });
      if (ctx.sound.on) {
        const ac = ctx.sound.ctx(), t = ac.currentTime, n = ctx.sound.noise(1.4), f = ac.createBiquadFilter(), g = ac.createGain();
        f.type = 'lowpass'; f.frequency.setValueAtTime(6000, t); f.frequency.exponentialRampToValueAtTime(200, t + 1.2);
        g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.3); n.connect(f).connect(g).connect(ctx.sound.out); n.start(t);
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((fr, i) => ctx.sound.blip(fr, { dur: 1.2, type: 'triangle', gain: 0.08, when: 0.05 + i * 0.06 }));
      }
      setTimeout(() => ctx.next(), ctx.reduced ? 600 : 1900);
    };
    go.addEventListener('click', explode);
    // the whole first slide is the trigger: tap anywhere (ideally on the poster) to shatter it
    s0.setAttribute('data-interactive', '');
    const onPosterClick = (e) => { if (!exploded && !e.target.closest('.i-go')) explode(e); };
    s0.addEventListener('pointerup', onPosterClick, true);

    // ---- intro music bed: soft arpeggio pad ----
    const bed = {
      start(ac, out) {
        const g = ac.createGain(); g.gain.value = 0.0; g.connect(out); g.gain.setTargetAtTime(0.5, ac.currentTime, 1);
        const notes = [261.63, 329.63, 392, 493.88, 523.25, 493.88, 392, 329.63];
        let step = 0, t0 = ac.currentTime + 0.1, stop = false;
        const sched = () => {
          if (stop) return;
          while (t0 < ac.currentTime + 0.4) {
            const o = ac.createOscillator(), e = ac.createGain(), fr = notes[step % notes.length] * (step % 16 < 8 ? 1 : 1.122);
            o.type = 'triangle'; o.frequency.value = fr; e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(0.06, t0 + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.6);
            o.connect(e).connect(g); o.start(t0); o.stop(t0 + 0.7); t0 += 0.19; step++;
          }
          setTimeout(sched, 120);
        };
        sched();
        return () => { stop = true; g.gain.setTargetAtTime(0, ac.currentTime, 0.3); setTimeout(() => g.disconnect(), 1500); };
      },
    };

    return {
      enter(i, { fromChapter }) {
        if (fromChapter) ctx.sound.setBed(bed);
        slides.forEach((s, k) => s.classList.toggle('is-in', k === i));
        if (i === 0) {
          if (exploded && glReady) { exploded = false; boomAt = -1; mat.uniforms.uP.value = 0; s0.classList.remove('boom'); baubles.children.forEach((b) => b.scale.setScalar(0.0001)); }
          ctx.aurora.set({ intensity: 0.18, speed: 0.6, mode: 0, scale: 1 });
        }
        if (i === 1) ctx.aurora.set({ intensity: 1.1, speed: 1, mode: 0, scale: 1.1, focus: [0.2, 0] });
        if (i === 2) ctx.aurora.set({ intensity: 1.3, speed: 1.2, mode: 1, scale: 1.3 });
        if (i === 3) ctx.aurora.set({ intensity: 0.9, speed: 0.8, mode: 0, scale: 0.9, focus: [0, 0.1] });
        if (renderer) renderer.domElement.style.opacity = i === 0 ? 1 : 0;
      },
      leave(i) { slides[i].classList.remove('is-in'); },
      frame(now, dt, i) {
        if (!glReady || (i !== 0 && boomAt < 0)) return;
        mat.uniforms.uT.value = now / 1000;
        mat.uniforms.uTilt.value.set(ctx.pointer.sx, ctx.pointer.sy);
        if (boomAt > 0) {
          const k = Math.min(1, (now - boomAt) / (ctx.reduced ? 500 : 2200));
          mat.uniforms.uP.value = k;
          baubles.children.forEach((b) => {
            const d = b.userData, e = 1 - Math.pow(1 - k, 3);
            b.position.copy(d.v).multiplyScalar(e); b.position.y -= e * e * 2;
            b.scale.setScalar(d.s * Math.min(1, k * 6) * (1 - Math.max(0, k - 0.8) * 5));
            b.rotation.y += d.spin * dt / 1000;
          });
        }
        cam.position.x = ctx.pointer.sx * 0.15; cam.position.y = ctx.pointer.sy * 0.1; cam.lookAt(0, 0, 0);
        renderer.render(scene, cam);
      },
      destroy() {
        clearInterval(cdInt); offR(); s0.removeEventListener('pointerup', onPosterClick, true);
        if (!glReady) return;
        geo.dispose(); mat.dispose(); tex.dispose(); sph.dispose(); baubles.children.forEach((b) => b.material.dispose());
        scene.environment?.dispose(); pm.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
      },
    };
  },
};
