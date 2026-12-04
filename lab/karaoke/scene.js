// Karaoke booth — the one WebGL context: chrome mic (from v1 camping), its duet twin, a mirror disco ball.
// Poses per booth step; the mic core glows with the live level and shakes its head on "no take-backs".
const lerp = (a, b, k) => a + (b - a) * k;

export async function makeScene(host, { reduced, pal }) {
  const THREE = await import('three');
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, .1, 100); camera.position.set(0, 0, 8);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment(), bits = [];
  [[pal.a, [-4.5, 2, -2], [.4, 4, 4]], [pal.d, [4.5, 1, 1], [.4, 4, 3]], [pal.b, [0, -3, -5], [6, .4, 2]], [pal.c, [2, 5, -3], [3, .4, 3]]].forEach(([c, p, s]) => {
    const g = new THREE.BoxGeometry(...s), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(9) });
    const b = new THREE.Mesh(g, m); b.position.set(...p); envScene.add(b); bits.push(g, m);
  });
  const envTex = pmrem.fromScene(envScene, .035).texture; scene.environment = envTex;
  bits.forEach((b) => b.dispose());
  envScene.traverse((o) => { o.geometry?.dispose?.(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });

  const texs = [], geos = [], mats = [];
  const G = (g) => (geos.push(g), g), M = (m) => (mats.push(m), m);
  const canvasTex = (w, h, draw, srgb = true) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; texs.push(t); return t;
  };
  const chrome = M(new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 1, roughness: .14, iridescence: 1, iridescenceIOR: 1.7,
    iridescenceThicknessRange: [180, 820], clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: 1.35 }));

  // --- mic ---
  const prof = [[0, -2.2], [.17, -2.2], [.2, -2.14], [.22, -1.6], [.26, -.6], [.31, .05], [.36, .2], [.41, .32], [.43, .38], [.36, .41], [0, .41]].map(([x, y]) => new THREE.Vector2(x, y));
  const grilleTex = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath();
    g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h);
    g.moveTo(-w / 2, h / 2); g.lineTo(w / 2, h * 1.5); g.moveTo(w / 2, -h / 2); g.lineTo(w * 1.5, h / 2);
    g.moveTo(w / 2, -h / 2); g.lineTo(-w / 2, h / 2); g.moveTo(w * 1.5, h / 2); g.lineTo(w / 2, h * 1.5); g.stroke();
  }, false);
  grilleTex.wrapS = grilleTex.wrapT = THREE.RepeatWrapping; grilleTex.repeat.set(26, 13);
  const grilleMat = M(chrome.clone()); grilleMat.alphaMap = grilleTex; grilleMat.alphaTest = .5; grilleMat.side = THREE.DoubleSide; grilleMat.roughness = .25;
  const velvet = M(new THREE.MeshPhysicalMaterial({ color: 0xd0123a, roughness: .75, sheen: 1, sheenColor: new THREE.Color('#ff7aa0'), sheenRoughness: .4 }));
  const fluff = M(new THREE.MeshPhysicalMaterial({ color: 0xf6f1ea, roughness: 1, sheen: 1, sheenColor: new THREE.Color('#ffffff') }));
  const gBody = G(new THREE.LatheGeometry(prof, 72)), gGrille = G(new THREE.SphereGeometry(.62, 64, 40)), gCore = G(new THREE.SphereGeometry(.57, 40, 28));
  const gBand = G(new THREE.TorusGeometry(.625, .04, 16, 80)), gCollar = G(new THREE.TorusGeometry(.42, .045, 16, 64)), gBtn = G(new THREE.BoxGeometry(.09, .28, .05));
  const gCone = G(new THREE.ConeGeometry(.5, 1.05, 48, 1, true)), gBrim = G(new THREE.TorusGeometry(.5, .14, 20, 64)), gPom = G(new THREE.SphereGeometry(.16, 24, 16));

  function buildMic(glow, hat) {
    const mic = new THREE.Group(), inner = new THREE.Group(); mic.add(inner);
    inner.add(new THREE.Mesh(gBody, chrome));
    const grille = new THREE.Mesh(gGrille, grilleMat); grille.position.y = .95; inner.add(grille);
    const coreMat = M(new THREE.MeshStandardMaterial({ color: 0x0c0718, roughness: .5, metalness: .4, emissive: new THREE.Color(glow), emissiveIntensity: 0 }));
    const core = new THREE.Mesh(gCore, coreMat); core.position.y = .95; inner.add(core);
    const band = new THREE.Mesh(gBand, chrome); band.position.y = .95; band.rotation.x = Math.PI / 2; inner.add(band);
    const collar = new THREE.Mesh(gCollar, chrome); collar.position.y = .39; collar.rotation.x = Math.PI / 2; inner.add(collar);
    const btnMat = M(new THREE.MeshStandardMaterial({ color: 0x111111, roughness: .4, emissive: new THREE.Color(glow), emissiveIntensity: .6 }));
    const btn = new THREE.Mesh(gBtn, btnMat); btn.position.set(0, -.55, .29); inner.add(btn);
    if (hat) {
      const h = new THREE.Group(); h.position.set(.04, 1.42, 0); h.rotation.set(.1, 0, -.32); inner.add(h);
      const cone = new THREE.Mesh(gCone, velvet); cone.position.y = .5; h.add(cone);
      const brim = new THREE.Mesh(gBrim, fluff); brim.rotation.x = Math.PI / 2; h.add(brim);
      const pom = new THREE.Mesh(gPom, fluff); pom.position.y = 1.06; h.add(pom);
    }
    inner.scale.setScalar(.52); inner.position.y = -.1;
    scene.add(mic);
    return { obj: mic, coreMat, p: new THREE.Vector3(0, -8, 0), s: .001, rz: 0 };
  }
  const mics = [buildMic(pal.a, true), buildMic(pal.d, false)];

  // --- disco ball ---
  const tileTex = canvasTex(1024, 512, (g, w, h) => {
    const cx = 48, cy = 28;
    for (let y = 0; y < cy; y++) for (let x = 0; x < cx; x++) { const v = 170 + Math.random() * 85; g.fillStyle = `rgb(${v},${v},${v + 6})`; g.fillRect(x * w / cx, y * h / cy, w / cx, h / cy); }
    g.strokeStyle = '#151018'; g.lineWidth = 4; g.beginPath();
    for (let x = 0; x <= cx; x++) { g.moveTo(x * w / cx, 0); g.lineTo(x * w / cx, h); }
    for (let y = 0; y <= cy; y++) { g.moveTo(0, y * h / cy); g.lineTo(w, y * h / cy); }
    g.stroke();
  });
  const discoMat = M(new THREE.MeshStandardMaterial({ map: tileTex, metalness: 1, roughness: .06, flatShading: true, envMapIntensity: 1.6 }));
  const disco = new THREE.Group(), spin = new THREE.Group(); disco.add(spin);
  spin.add(new THREE.Mesh(G(new THREE.SphereGeometry(1, 48, 28)), discoMat));
  const rod = new THREE.Mesh(G(new THREE.CylinderGeometry(.018, .018, 9, 8)), chrome); rod.position.y = 5.5; disco.add(rod);
  scene.add(disco);
  const ball = { obj: disco, p: new THREE.Vector3(0, 9, -1), s: .5 };

  // --- poses ---
  let W = 1, H = 1, pose = 'pick', level = 0, shake = 0, clock = 0, lean = 0;
  const OFF = (x, y = -9) => ({ p: [x, y, 0], s: .001, rz: 0 });
  function targets() {
    const HH = Math.tan(17.5 * Math.PI / 180) * 8, hw = HH * W / H, mob = W < 720;
    const up = HH * .5;  // phones: objects live in the top band, text below
    const P = {
      pick: { m0: mob ? { p: [hw * .5, HH * .52, 0], s: .5, rz: -.42 } : { p: [hw * .55, -HH * .08, 0], s: 1.1, rz: -.32 } },
      sing: { m0: mob ? { p: [0, up * .78, 0], s: .56, rz: 0 } : { p: [hw * .52, 0, 0], s: 1.28, rz: -.06 } },
      done: { m0: mob ? { p: [hw * .4, up * .78, 0], s: .54, rz: .34 } : { p: [hw * .55, -HH * .1, 0], s: 1.05, rz: .28 } },
      back: { m0: mob ? { p: [hw * .4, up * 1.05, 0], s: .46, rz: -.2 } : { p: [hw * .55, -HH * .15, 0], s: 1.1, rz: -.18 },
        ball: mob ? { p: [-hw * .45, HH * 1.35, -1], s: .42 } : { p: [hw * .26, HH * .68, -1.2], s: .62 } },
      duet: { m0: mob ? { p: [hw * .6, HH * .36, 0], s: .27, rz: -.3 } : { p: [hw * .43, -HH * .12, 0], s: .98, rz: -.3 },
        m1: mob ? { p: [hw * .86, HH * .36, 0], s: .27, rz: .3 } : { p: [hw * .73, -HH * .12, 0], s: .98, rz: .3 },
        ball: mob ? { p: [0, HH * 2.6, -2], s: .3 } : { p: [hw * .58, HH * .72, -2], s: .5 } },
      pledge: { m0: mob ? { p: [hw * .55, HH * .62, 0], s: .4, rz: .55 } : { p: [hw * .7, HH * .1, 0], s: .9, rz: .45 },
        ball: mob ? { p: [0, HH * 2.6, -2], s: .3 } : { p: [hw * .42, HH * .82, -2], s: .45 } },
      rate: { m0: mob ? { p: [hw * .55, HH * .55, 0], s: .42, rz: -.2 } : { p: [hw * .6, -HH * .05, 0], s: 1.1, rz: -.15 },
        ball: mob ? { p: [0, HH * 2.6, -2], s: .32 } : { p: [hw * .3, HH * .75, -2], s: .5 } },
    }[pose] || {};
    return { m0: P.m0 || OFF(0), m1: P.m1 || OFF(hw * 1.8, 0), ball: P.ball || { p: [0, HH * 2.6, -1], s: .5 } };
  }
  function resize() {
    const r = host.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height);
    renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  resize();
  // start everything at its target (no fly-in from nowhere on first frame)
  { const t = targets(); mics[0].p.set(...t.m0.p); mics[0].p.y -= 3; }

  return {
    resize,
    set(p) { pose = p; },
    level(v) { level = v; },
    shake() { shake = 1; },
    lean(v) { lean = v; },
    frame(dt, ptr = { x: 0, y: 0 }) {
      const sec = Math.min(dt, 50) / 1000; clock += sec;
      const k = 1 - Math.exp(-sec * (reduced ? 9 : 4));
      const t = targets();
      [[mics[0], t.m0], [mics[1], t.m1]].forEach(([m, tg], i) => {
        m.p.x = lerp(m.p.x, tg.p[0], k); m.p.y = lerp(m.p.y, tg.p[1], k); m.p.z = lerp(m.p.z, tg.p[2], k);
        m.s = lerp(m.s, tg.s, k); m.rz = lerp(m.rz, tg.rz + (i ? -1 : 1) * lean * .12, k);
        const bob = reduced ? 0 : Math.sin(clock * 1.4 + i * 2) * .05;
        m.obj.position.set(m.p.x + ptr.x * .08, m.p.y + bob + level * .05, m.p.z);
        m.obj.scale.setScalar(m.s * (1 + level * .05));
        const head = reduced ? 0 : Math.sin(clock * 34) * .55 * shake;
        m.obj.rotation.set(-ptr.y * .12, Math.sin(clock * .45 + i) * .55 + ptr.x * .35 + head, m.rz + (reduced ? 0 : Math.sin(clock * 1.1 + i) * .04));
        m.coreMat.emissiveIntensity = lerp(m.coreMat.emissiveIntensity, .15 + level * 2.6, .35);
      });
      shake = Math.max(0, shake - sec * 1.6);
      ball.p.x = lerp(ball.p.x, t.ball.p[0], k * .7); ball.p.y = lerp(ball.p.y, t.ball.p[1], k * .7); ball.p.z = lerp(ball.p.z, t.ball.p[2], k * .7);
      ball.s = lerp(ball.s, t.ball.s, k);
      disco.position.copy(ball.p); disco.scale.setScalar(ball.s);
      spin.rotation.y += sec * (reduced ? .12 : .45 + level * 2);
      renderer.render(scene, camera);
    },
    destroy() {
      scene.traverse(() => {});
      geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); texs.forEach((t) => t.dispose());
      envTex.dispose(); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    },
  };
}
