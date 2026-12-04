// Shared full-screen "Wrapped" aurora: blurred iridescent neon rings bleeding in from the edges.
// Chapters drive it via ctx.aurora.set({ palette:[a,b,c,d], bg, intensity, speed, scale, focus:[x,y], spread, mode })
const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uT; uniform vec3 uC[4]; uniform vec3 uBg;
uniform float uInt; uniform float uScale; uniform vec2 uFocus; uniform float uSpread; uniform vec2 uPtr; uniform float uMode;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n(p);p*=2.03;a*=.5;}return v;}
vec3 pal(float t){t=fract(t)*4.;
  vec3 c=mix(uC[0],uC[1],smoothstep(0.,1.,t));
  c=mix(c,uC[2],smoothstep(1.,2.,t)); c=mix(c,uC[3],smoothstep(2.,3.,t)); c=mix(c,uC[0],smoothstep(3.,4.,t)); return c;}
vec3 rings(vec2 uv,vec2 c,float t,float off){
  vec2 q=(uv-c)*vec2(1.,1.25)/uScale;
  float w=fbm(q*1.3+vec2(t*.07,-t*.05));
  float d=length(q)+.28*w+off;
  float band=.5+.5*sin(d*9.-t*.9);
  band=pow(band,2.2);
  float fall=exp(-max(d-uSpread,0.)*2.6)*smoothstep(.0,.35,d);
  return pal(d*.55-t*.05+w*.4)*band*fall;
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y;
  float t=uT;
  vec2 fa=vec2(uFocus.x,.5+uFocus.y)+uPtr*.04, fb=vec2(-uFocus.x,-.5-uFocus.y)-uPtr*.04;
  if(uMode>.5){fa=vec2(.0,.0)+uPtr*.05; fb=vec2(9.);}            // mode 1: single centred bloom
  vec3 col=vec3(0.);
  for(int k=0;k<3;k++){ float o=float(k-1)*.018;               // chromatic split
    vec3 r=rings(uv,fa,t,o)+rings(uv,fb,t+3.,o);
    col[k]+= (k==0?r.r:(k==1?r.g:r.b)); }
  col*=uInt;
  float vig=smoothstep(1.25,.2,length(uv*vec2(.8,1.)));
  col=uBg+col*(.55+.45*vig);
  col+= (h(gl_FragCoord.xy+t)-.5)*.025;
  gl_FragColor=vec4(col,1.);
}`;

const hex = (s) => { const v = parseInt(s.replace('#', ''), 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };
const lerp = (a, b, k) => a + (b - a) * k;

export class Aurora {
  constructor(canvas, { reduced } = {}) {
    this.c = canvas; this.reduced = reduced;
    const gl = this.gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; ['uRes', 'uT', 'uC', 'uBg', 'uInt', 'uScale', 'uFocus', 'uSpread', 'uPtr', 'uMode'].forEach((k) => (this.u[k] = gl.getUniformLocation(pr, k)));
    // current + target state
    const start = { palette: ['#c8ff3d', '#3df2ff', '#7b2cff', '#ff4fd8'], bg: '#07060d', intensity: 1, speed: 1, scale: 1, focus: [0, 0], spread: .25, mode: 0 };
    this.cur = this.flatten(start); this.tgt = this.flatten(start);
    this.time = Math.random() * 100;
    this.resize();
  }
  flatten(o) {
    return { col: o.palette.flatMap(hex), bg: hex(o.bg), intensity: o.intensity, speed: o.speed, scale: o.scale, focus: [...o.focus], spread: o.spread, mode: o.mode };
  }
  set(o) {
    if (!this.gl) return;
    const t = this.tgt;
    if (o.palette) t.col = o.palette.flatMap(hex);
    if (o.bg) t.bg = hex(o.bg);
    for (const k of ['intensity', 'speed', 'scale', 'spread', 'mode']) if (o[k] != null) t[k] = o[k];
    if (o.focus) t.focus = [...o.focus];
  }
  resize() {
    if (!this.gl) return;
    const s = Math.min(devicePixelRatio || 1, 1.5) * 0.5; // render at half res: it's a blur anyway
    this.c.width = Math.round(innerWidth * s); this.c.height = Math.round(innerHeight * s);
    this.gl.viewport(0, 0, this.c.width, this.c.height);
  }
  frame(now, dt, ptr) {
    const gl = this.gl; if (!gl) return;
    const c = this.cur, t = this.tgt, k = 1 - Math.pow(0.0025, dt / 1000); // ~1.2s ease
    c.col = c.col.map((v, i) => lerp(v, t.col[i], k)); c.bg = c.bg.map((v, i) => lerp(v, t.bg[i], k));
    for (const key of ['intensity', 'speed', 'scale', 'spread', 'mode']) c[key] = lerp(c[key], t[key], k);
    c.focus = c.focus.map((v, i) => lerp(v, t.focus[i], k));
    this.time += (dt / 1000) * c.speed * (this.reduced ? 0.15 : 1);
    gl.uniform2f(this.u.uRes, this.c.width, this.c.height);
    gl.uniform1f(this.u.uT, this.time);
    gl.uniform3fv(this.u.uC, c.col); gl.uniform3fv(this.u.uBg, c.bg);
    gl.uniform1f(this.u.uInt, c.intensity); gl.uniform1f(this.u.uScale, c.scale);
    gl.uniform2f(this.u.uFocus, c.focus[0], c.focus[1]); gl.uniform1f(this.u.uSpread, c.spread);
    gl.uniform2f(this.u.uPtr, ptr.sx, ptr.sy); gl.uniform1f(this.u.uMode, c.mode);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
