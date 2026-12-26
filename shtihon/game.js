import * as THREE from 'three';
import { GLTFLoader } from './lib/loaders/GLTFLoader.js';
import { Sim, N, W, TICK, SHAPES, angDiff } from './sim.js';
import { CHARS, LEVELS, FREE, BOT_NAMES } from './data.js';
import { unlock, setAudio, sleep, tune, sfx } from './audio.js';
const $ = id => document.getElementById(id), show = (id, v = true) => { $(id).hidden = !v; }, MAX = 8, RT = 1536, H = .55;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---------- saved progress ----------
const save = { beads: 0, own: ['puntchi', 'dokran'], hero: 'puntchi', stars: [], level: 0, best: 0, music: true, fx: true, seen: false };
try { Object.assign(save, JSON.parse(localStorage.getItem('shtihon') || '{}')); } catch {}
const store = () => { try { localStorage.setItem('shtihon', JSON.stringify(save)); } catch {} };

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 1, 1, 400);
scene.add(new THREE.HemisphereLight('#fff6ea', '#b98aa0', 2.1));
const sun = new THREE.DirectionalLight('#fff1d8', 2.2); sun.position.set(-6, 14, 7); scene.add(sun);
let dpr = Math.min(2, devicePixelRatio || 1);
const resize = () => { renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 48 : 40; cam.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();
$('c').addEventListener('webglcontextlost', e => { e.preventDefault(); $('ltext').textContent = 'מרעננים את הבד…'; show('load'); });
$('c').addEventListener('webglcontextrestored', () => location.reload());

// ---------- the rugs: ownership grid -> smoothed map -> raised, knitted surface ----------
const grid = new Uint8Array(N * N * 4), gridTex = new THREE.DataTexture(grid, N, N); gridTex.magFilter = gridTex.minFilter = THREE.NearestFilter; gridTex.needsUpdate = true;
const smooth = new THREE.WebGLRenderTarget(RT, RT, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, depthBuffer: false });
const passCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), passScene = new THREE.Scene();
const passMat = new THREE.ShaderMaterial({ uniforms: { g: { value: gridTex } }, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D g;varying vec2 u;void main(){vec2 p=u*${N}.-.5;ivec2 b=ivec2(floor(p+.5));float w[9];vec2 t[9];for(int i=0;i<9;i++){w[i]=0.;t[i]=vec2(0.);}
  float s=0.;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ivec2 q=clamp(b+ivec2(i,j),ivec2(0),ivec2(${N - 1}));vec4 c=texelFetch(g,q,0);vec2 d=vec2(q)-p;float k=exp(-dot(d,d)*.55);int o=int(c.r*255.+.5);w[o]+=k;t[o]=c.gb;s+=k;}
  int m=0;for(int i=1;i<9;i++)if(w[i]>w[m])m=i;float n=0.;for(int i=0;i<9;i++)if(i!=m)n=max(n,w[i]);gl_FragColor=vec4(float(m)/255.,(w[m]-n)/s,t[m]);}` });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), passMat); quad.frustumCulled = false; passScene.add(quad);
const U = { map: { value: smooth.texture }, A: { value: Array.from({ length: 9 }, () => new THREE.Color()) }, B: { value: Array.from({ length: 9 }, () => new THREE.Color()) }, pat: { value: new Float32Array(9) }, cloth: { value: new THREE.Color() }, now: { value: 0 }, lim: { value: new Float32Array(128) } };
const rugMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader: `uniform sampler2D map;uniform vec3 A[9],B[9],cloth;uniform float pat[9],now,lim[128];varying vec3 w;
  vec4 at(vec2 q){vec2 p=clamp((q/${W}.+.5)*${RT}.-.5,vec2(0.),vec2(${RT - 2}.));ivec2 i=ivec2(p);vec2 f=fract(p);
    vec4 a=texelFetch(map,i,0),b=texelFetch(map,i+ivec2(1,0),0),c=texelFetch(map,i+ivec2(0,1),0),d=texelFetch(map,i+ivec2(1,1),0);
    vec4 k=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y),o=vec4(a.r,b.r,c.r,d.r),g=vec4(a.g,b.g,c.g,d.g)*k;
    if(o==vec4(a.r)){a.g=dot(g,vec4(1.));return a;}                    // between texels: owners vote, so borders stay smooth close up
    vec4 s=vec4(dot(g,sign(.5-step(.001,abs(o-o.x)))),dot(g,sign(.5-step(.001,abs(o-o.y)))),dot(g,sign(.5-step(.001,abs(o-o.z)))),dot(g,sign(.5-step(.001,abs(o-o.w)))));
    float m=max(max(s.x,s.y),max(s.z,s.w));vec4 z=m==s.x?a:m==s.y?b:m==s.z?c:d;z.g=m;return z;}
  float age(vec4 c){float b=floor(c.b*255.+.5)+floor(c.a*255.+.5)*256.;return (mod(now-b+32768.,65536.)-32768.)*${TICK};}
  float edge(vec2 q){float a=atan(q.y,q.x)/6.2831853*128.;a=mod(a+128.,128.);int i=int(a);return mix(lim[i],lim[(i+1)%128],fract(a))-length(q);}
  float motif(float k,vec2 q){vec2 c=q/2.6;vec2 f=fract(c)-.5;
    if(k<.5)return step(.5,fract(q.y/2.6+q.x*0.));if(k<1.5)return step(.5,fract(q.y/2.6+abs(fract(q.x/3.2)-.5)*1.2));if(k<2.5)return step(abs(f.x)+abs(f.y),.3);
    if(k<3.5)return step(length(fract(c+vec2(.5*mod(floor(c.y),2.),0.))-.5),.25);if(k<4.5)return mod(floor(q.x/1.7)+floor(q.y/1.7),2.);
    if(k<5.5)return step(.5,fract(q.y/2.6+sin(q.x*1.6)*.17));vec2 g=abs(f);return step(min(g.x,g.y),.09)*step(max(g.x,g.y),.3);}
  void main(){vec3 v=normalize(cameraPosition-w);vec2 off=v.xz/v.y;vec3 col;bool hit=false;
   for(int s=0;s<6;s++){float h=${H}*(1.-float(s)/6.);vec2 q=w.xz+off*h;vec4 c=at(q);int o=int(c.r*255.+.5);if(o==0||edge(q)<0.)continue;float t=age(c);if(t<0.)continue;
     float top=${H}*min(1.,t*4.);if(h>top)continue;hit=true;
     if(s==0||h+${(H / 6).toFixed(4)}>top){vec2 k=q*2.1;vec2 fw=fwidth(w.xz*2.1);float fade=1.-smoothstep(.12,.42,max(fw.x,fw.y));
       float st=fract(k.y+abs(fract(k.x)-.5)*.95),kn=mix(1.,.84+.24*sin(st*3.14159)-.12*step(.92,abs(fract(k.x)*2.-1.)),fade);
       float m=motif(pat[o],q);col=mix(A[o],mix(A[o],B[o],.62),m);float e=c.g;col=mix(B[o],col,smoothstep(.62,.7,e));col*=kn*(.9+.1*smoothstep(0.,.3,e));col+=vec3(.5,.45,.35)*exp(-t*6.)*.8;}
     else{float f=.62+.3*step(.5,fract((q.x+q.y)*1.5));col=mix(A[o],B[o],.25)*f*(.45+.55*h/${H});}
     break;}
   if(!hit){vec2 q=w.xz,g=fract(q*1.6),fw=fwidth(q*1.6);float fade=1.-smoothstep(.12,.45,max(fw.x,fw.y));col=cloth*(1.+fade*(.1*step(.5,fract(floor(q.x*1.6)*.5+floor(q.y*1.6)*.5))-.05));
     vec2 c=abs(fract(q/7.)-.5)*7.;float x=step(abs(c.x-c.y),.13)*step(max(c.x,c.y),.5);col=mix(col,col*1.45+.02,x*.6);
     vec4 sh=at(q+vec2(-.42,.55));if(sh.r>0.&&age(sh)>0.)col*=.66;}
   float e=edge(w.xz);if(e<-1.2)discard;col*=mix(.55,1.,smoothstep(0.,1.6,e));gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
  }` });
const rug = new THREE.Mesh(new THREE.PlaneGeometry(W + 6, W + 6).rotateX(-Math.PI / 2), rugMat); scene.add(rug);
function syncGrid() {
  const d = sim.dirty; if (!d) return; sim.dirty = null;
  const i0 = Math.max(0, d[0]), j0 = Math.max(0, d[1]), i1 = Math.min(N - 1, d[2]), j1 = Math.min(N - 1, d[3]);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * N + i, k = c * 4, b = sim.birth[c]; grid[k] = sim.own[c]; grid[k + 1] = b & 255; grid[k + 2] = b >> 8; }
  gridTex.needsUpdate = true;
  const s = RT / N, x = Math.max(0, Math.floor((i0 - 3) * s)), y = Math.max(0, Math.floor((j0 - 3) * s));
  smooth.scissorTest = true; smooth.scissor.set(x, y, Math.min(RT, Math.ceil((i1 + 4) * s)) - x, Math.min(RT, Math.ceil((j1 + 4) * s)) - y);
  const ac = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(smooth); renderer.render(passScene, passCam); renderer.setRenderTarget(null); renderer.autoClear = ac;
}

// ---------- models made in Blender ----------
const geo = {}, felt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7 });
const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 6, 32, 32, 31); g.addColorStop(0, '#000'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: .42, depthWrite: false }), blobGeo = new THREE.PlaneGeometry(3.4, 3).rotateX(-Math.PI / 2);
const blob = () => { const m = new THREE.Mesh(blobGeo, blobMat); m.renderOrder = 2; return m; };

// ---------- table, hoop and props around the arena ----------
const world = new THREE.Group(); scene.add(world);
const tableTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 4; i++) { x.fillStyle = `rgba(90,40,30,${[.02, .07, .035, .09][i]})`; x.fillRect(i * 128, 0, 128, 512); x.fillStyle = 'rgba(80,30,20,.22)'; x.fillRect(i * 128, 0, 3, 512); x.strokeStyle = 'rgba(90,40,30,.09)'; x.lineWidth = 2; for (let k = 0; k < 6; k++) { x.beginPath(); const u = i * 128 + 16 + k * 19; x.moveTo(u, 0); x.bezierCurveTo(u + 11, 170, u - 11, 340, u, 512); x.stroke(); } } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; })();
const tableMat = new THREE.MeshBasicMaterial({ map: tableTex }), table = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), tableMat); table.position.y = -1.4; scene.add(table);
const wood = [new THREE.MeshStandardMaterial({ color: '#e0a468', roughness: .55 }), new THREE.MeshStandardMaterial({ color: '#bd7a42', roughness: .55 })], brass = new THREE.MeshStandardMaterial({ color: '#ffc845', roughness: .35, metalness: .35 });
function hoop(shape, o0, o1, y0, y1, mat) {
  const n = 160, pos = [], idx = [], prof = [[o0, y0], [o0, y1 - .25], [o0 + .25, y1], [o1 - .25, y1], [o1, y1 - .25], [o1, y0]];
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, r = shape(a), d = (shape(a + .01) - shape(a - .01)) / .02, l = Math.hypot(r, d), nx = (r * Math.cos(a) + d * Math.sin(a)) / l, nz = (r * Math.sin(a) - d * Math.cos(a)) / l; for (const [o, y] of prof) pos.push(r * Math.cos(a) + nx * o, y, r * Math.sin(a) + nz * o); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const a = i * 6 + k, b = a + 6; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return new THREE.Mesh(g, mat);
}
const put = (n, x, y, z, s, r = 0) => { const m = new THREE.Mesh(geo[n], felt); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = r; world.add(m); return m; };
function buildWorld(L) {
  for (const m of world.children) if (m.userData.own) m.geometry.dispose(); world.clear();
  const f = SHAPES[L.shape]; U.cloth.value.set(L.cloth); tableMat.color.set(L.table); scene.background = new THREE.Color(L.table);
  for (let i = 0; i < 128; i++) U.lim.value[i] = f(i / 128 * Math.PI * 2);
  for (const m of [hoop(f, -.15, 1.1, -1.4, 1, wood[0]), hoop(f, 1.2, 2.7, -1.4, .75, wood[1])]) { m.userData.own = true; world.add(m); }
  const a = -Math.PI / 2, r = f(a) + 3.4; for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1, 2.6, 2.6), brass); b.position.set(s * .9, .3, -r); b.userData.own = true; world.add(b); }
  const sc = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, 6, 14).rotateZ(Math.PI / 2), brass); sc.position.set(1, .5, -r - .4); sc.userData.own = true; world.add(sc);
  const at = (a, d) => { const R = f(a) + d; return [Math.cos(a) * R, Math.sin(a) * R]; }; let p;
  p = at(-1.0, 13); put('spool', p[0], -1.4, p[1], 2.6, .4); p = at(-2.2, 14); put('scissors', p[0], -1.4, p[1], 2.1, .7); p = at(.2, 9); put('button', p[0], -1.4, p[1], 2.2); p = at(2.6, 10); put('spool', p[0], -1.4, p[1], 1.7, 1); p = at(1.3, 10); put('button', p[0], -1.4, p[1], 1.7, 1); p = at(3.3, 8); put('button', p[0], -1.4, p[1], 1.4, 2); p = at(.8, 16); put('scissors', p[0], -1.4, p[1], 1.8, 2.4);
  for (const o of L.obs || []) { const b = put('button', o.x, 0, o.z, o.r / 2, o.x); b.scale.y *= 1.5; }
}

// ---------- threads ----------
class Thread {
  constructor() {
    this.cap = 1100; const n = this.cap * 4; this.pos = new Float32Array(n * 3); this.uv = new Float32Array(n * 2); const ix = [];
    for (let i = 0; i < this.cap - 1; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 4; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix);
    for (let i = 0; i < this.cap; i++) for (let k = 0; k < 4; k++) { this.uv[(i * 4 + k) * 2] = k / 3; this.uv[(i * 4 + k) * 2 + 1] = i; }
    this.mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, glow: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform vec3 a,b;uniform float glow;varying vec2 u;void main(){float s=fract(u.y*.42+u.x*.9);vec3 c=mix(a,mix(a,b,.55),step(.5,s))*(.72+.4*sin(u.x*3.14159));c=mix(c,vec3(1.,.85,.35),glow);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' });
    this.m = new THREE.Mesh(g, this.mat); this.m.frustumCulled = false; this.n = 0; scene.add(this.m);
  }
  update(p) {
    const P = p.pts, tot = P.length / 2; if (!p.alive || !p.out || tot < 1) { this.m.visible = false; this.n = 0; return; }
    const skip = Math.max(0, tot + 1 - this.cap), cnt = tot - skip + 1; if (skip || cnt < this.n) this.n = 0;
    const from = Math.max(0, this.n - 2);
    for (let i = from; i < cnt; i++) {
      const g = k => { k = Math.max(0, k) + skip; return k < tot ? [P[k * 2], P[k * 2 + 1]] : [p.x, p.z]; }, [x, z] = g(i), a = g(i - 1), b = g(i + 1);
      let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const c = sim.idx(x, z), y = c >= 0 && sim.own[c] ? H : .02;
      for (let k = 0; k < 4; k++) { const o = [-.52, -.24, .24, .52][k], q = (i * 4 + k) * 3; this.pos[q] = x - dz * o; this.pos[q + 1] = y + [0, .34, .34, 0][k]; this.pos[q + 2] = z + dx * o; }
    }
    const at = this.g.attributes.position; at.clearUpdateRanges(); at.addUpdateRange(from * 12, (cnt - from) * 12); at.needsUpdate = true;
    this.n = cnt; this.g.setDrawRange(0, (cnt - 1) * 18); this.m.visible = true; this.mat.uniforms.glow.value = p.shield > 0 ? .45 + .25 * Math.sin(performance.now() / 90) : 0;
  }
}

// ---------- fluff particles, beads ----------
const PN = 260, puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.3, 1), new THREE.MeshStandardMaterial({ roughness: .9 }), PN), pf = Array.from({ length: PN }, () => ({ l: 0 })); let pi = 0; puffs.frustumCulled = false; scene.add(puffs);
const tmp = new THREE.Object3D(), col = new THREE.Color(); for (let i = 0; i < PN; i++) puffs.setColorAt(i, col);
function burst(x, z, colors, n, pow = 7) { if (calm) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = Math.random() * pow; Object.assign(pf[pi], { x, y: 1, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 4 + Math.random() * pow, l: .6 + Math.random() * .5, s: .5 + Math.random() }); puffs.setColorAt(pi, col.set(colors[i % colors.length])); pi = (pi + 1) % PN; } puffs.instanceColor.needsUpdate = true; }
const beadM = new THREE.InstancedMesh(new THREE.TorusGeometry(.42, .24, 7, 14), new THREE.MeshStandardMaterial({ color: '#ffc02e', roughness: .3, emissive: '#7a4a00' }), 24); beadM.frustumCulled = false; scene.add(beadM);
const powM = [], powGroup = new THREE.Group(); scene.add(powGroup);

// ---------- a running match ----------
let sim, level = LEVELS[0], mode = 'home', acts = [], me, goalHit = false, revived = false, freeBest = false, combo = 0, lastKill = -9, over = 0, chars = [];
const threads = Array.from({ length: MAX }, () => new Thread()), bow = new THREE.Mesh(undefined, felt), camAt = new THREE.Vector3(), look = new THREE.Vector3(); scene.add(bow);
function begin(L, playing) {
  level = L; mode = playing ? 'play' : 'home'; goalHit = revived = false; over = 0; combo = 0;
  sim = new Sim({ shape: L.shape, obstacles: playing ? L.obs || [] : [...(L.obs || []), { x: 0, z: L.obs?.some(o => Math.hypot(o.x, o.z) < 8) ? 9 : 0, r: 6.5 }], count: L.bots + 1, diff: L.diff }); me = sim.players[0];
  if (!playing) { me.idle = true; sim.wipe(me); sim.players.forEach(p => p.id > 1 && Math.hypot(p.x, p.z) < 14 && (sim.wipe(p), p.alive = false, p.respawn = .5)); sim.spawn(me, [0, L.obs?.some(o => Math.hypot(o.x, o.z) < 8) ? 9 : 0]); }
  buildWorld(L);
  for (const a of acts) { scene.remove(a.g, a.s); a.mat.dispose(); a.el.remove(); }
  const pool = CHARS.filter(c => c.id !== save.hero).sort(() => Math.random() - .5), names = [...BOT_NAMES].sort(() => Math.random() - .5);
  chars = [CHARS.find(c => c.id === save.hero), ...pool].slice(0, sim.players.length);
  acts = sim.players.map((p, i) => {
    const c = chars[i], mat = felt.clone(), g = new THREE.Mesh(geo[c.id], mat), s = blob(), el = document.createElement('b'); el.textContent = i ? names[i] : 'אני'; $('names').append(el); scene.add(g, s);
    U.A.value[p.id].set(c.a); U.B.value[p.id].set(c.b); U.pat.value[p.id] = c.pat; threads[i].mat.uniforms.a.value.set(c.a); threads[i].mat.uniforms.b.value.set(c.b);
    return { g, s, mat, el, name: i ? names[i] : 'אני', c, y: 0, k: 0, turn: 0, gen: -1, pa: p.a };
  });
  threads.forEach(t => { t.m.visible = false; t.n = 0; });
  document.documentElement.style.setProperty('--me', chars[0].a);
  for (let i = 0; i < (playing ? 0 : 500); i++) sim.step(1 / 40); sim.events.length = 0; sim.touch(0, 0, N - 1, N - 1);
  show('home', !playing); show('hud', playing); show('names', playing); show('modal', false); $('eff').textContent = '';
  tune(L.free ? 10 : LEVELS.indexOf(L)); camSnap = true; if (playing) { tip(save.seen ? '' : 'גררו אצבע לאן שרוצים ללכת'); tipStage = save.seen ? 9 : 0; } hudT = 0;
}
let camSnap = true, tipStage = 9, hudT = 0;
const tip = t => { $('tip').textContent = t; show('tip', !!t); };
function pop(t) { const e = $('pop'); e.textContent = t; e.classList.remove('go2'); void e.offsetWidth; e.classList.add('go2'); }
const buzz = ms => { try { if (save.fx) navigator.vibrate?.(ms); } catch {} };
function handle(e) {
  const mine = e.p === me, a = acts[e.p.id - 1];
  if (e.e === 'capture') { if (mode === 'play' && mine) { sfx('capture', e.gain); buzz(12); if (e.gain > 60) pop(`+${(100 * e.gain / sim.total).toFixed(1)}%`); if (tipStage < 3) { tipStage = 9; tip(''); save.seen = true; store(); } } burst(e.p.x, e.p.z, [a.c.a, a.c.b], mine ? 16 : 6, 5); }
  if (e.e === 'leave' && mine && tipStage < 2) { tipStage = 2; tip('עכשיו סגרו לולאה וחזרו לשטיח שלכם'); }
  if (e.e === 'bead' && mine && mode === 'play') { sfx('bead', me.beads); burst(e.x, e.z, ['#ffc83d'], 4, 4); $('got').textContent = me.beads; }
  if (e.e === 'power' && mine) { sfx('power'); pop({ shield: 'אצבעון! אי אפשר לגזור', speed: 'מגהץ! מהירות', freeze: 'כולם קפואים!' }[e.type]); }
  if (e.e === 'kill') {
    burst(e.x, e.z, [a.c.a, a.c.b, '#fff4e2'], 34, 9);
    if (mode !== 'play') return;
    if (mine) { sfx('die'); buzz([40, 40, 90]); over = 1.1; me.why = e.by === me ? 'דרכתם על החוט של עצמכם' : e.why === 'covered' ? `${acts[e.by.id - 1].name} כיסה את כל השטיח` : `החוט נגזר על ידי ${acts[e.by.id - 1].name}`; }
    else if (e.by === me) { combo = sim.t - lastKill < 6 ? combo + 1 : 1; lastKill = sim.t; sfx('cut'); buzz(25); pop(['גזור!', 'גזירה כפולה!', 'גזירה משולשת!', 'מספריים אגדיים!'][Math.min(3, combo - 1)]); }
  }
}
const starsFor = () => 1 + (me.kills >= level.kills) + !revived;
const starRow = n => [0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
const nums = () => `<div class="nums"><span><b>${sim.pct(me).toFixed(1)}%</b>שטח</span><span><b>${me.kills}</b>גזירות</span><span><b>${me.beads}</b>חרוזים</span></div>`;
function modal(html, on) { $('card').innerHTML = html; show('modal'); for (const k in on) $(k).onclick = () => { sfx('tap'); on[k](); }; }
function bank(extra = 0) { save.beads += me.beads + extra; me.beads = 0; if (level.free) save.best = Math.max(save.best, +sim.pct(me).toFixed(1)); store(); }
const goHome = () => { begin(LEVELS[save.level], false); menu(); };
function lose() {
  mode = 'end'; tip(''); const can = !revived, rec = level.free && sim.pct(me) > save.best && !can;
  modal(`<h2>${rec ? 'שיא חדש!' : 'נפרמתם'}</h2><p>${me.why}</p>${nums()}${can ? '<button class="felt go" id="mrev">תופרים וממשיכים</button>' : ''}<button class="felt ${can ? 'alt' : 'go'}" id="mre">שוב מההתחלה</button><button class="felt gold" id="mho">לתפריט</button>`, {
    ...(can && { mrev() { revived = true; sim.revive(me); over = 0; mode = 'play'; show('modal', false); pop('ממשיכים!'); } }), mre() { bank(); begin(level, true); }, mho() { bank(); goHome(); } });
}
function win() {
  mode = 'end'; sfx('win'); buzz([30, 40, 30, 40, 80]); const i = LEVELS.indexOf(level), n = level.free ? 3 : starsFor(), prize = 20 + n * 10, last = i === LEVELS.length - 1;
  for (let k = 0; k < 5; k++) burst(me.x + Math.random() * 14 - 7, me.z + Math.random() * 14 - 7, CHARS.map(c => c.a), 26, 11);
  const v = nums(); if (i >= 0) { save.stars[i] = Math.max(save.stars[i] || 0, n); if (!last) save.level = i + 1; } bank(prize);
  modal(`<div class="stars">${starRow(n)}</div><h2>השטיח גמור!</h2><p>${level.name} · בונוס ${prize} חרוזים</p>${v}${last || level.free ? '' : '<button class="felt go" id="mnx">לזירה הבאה</button>'}<button class="felt alt" id="mre">לשחק שוב</button><button class="felt gold" id="mho">לתפריט</button>`, { ...(!last && !level.free && { mnx: () => begin(LEVELS[i + 1], true) }), mre: () => begin(level, true), mho: goHome });
}
function pause() { if (mode !== 'play' || over) return; mode = 'pause'; modal(`<h2>הפסקת תה</h2>${nums()}<button class="felt go" id="mgo">ממשיכים</button><button class="felt alt" id="mre">מההתחלה</button><button class="felt gold" id="mho">לתפריט</button>`, { mgo() { mode = 'play'; show('modal', false); }, mre() { bank(); begin(level, true); }, mho() { bank(); goHome(); } }); }

// ---------- menus ----------
const opened = i => i === 0 || save.stars[i - 1] > 0;
function menu() {
  const i = save.level, L = LEVELS[i]; $('wallet').textContent = $('wallet2').textContent = save.beads; $('lname').textContent = L.name; $('lgoal').textContent = `זירה ${i + 1} · יעד ${L.goal}% · ${L.kills === 1 ? 'גזירה אחת' : L.kills + ' גזירות'}`; $('lstars').innerHTML = starRow(save.stars[i] || 0);
  $('prev').disabled = i === 0; $('next').disabled = i === LEVELS.length - 1 || !opened(i + 1); $('bfree').textContent = save.best ? `חופשי · ${save.best}%` : 'חופשי'; $('bmusic').classList.toggle('off', !save.music); $('bfx').classList.toggle('off', !save.fx);
}
function shop() { $('grid').innerHTML = CHARS.map(c => { const own = save.own.includes(c.id), sel = save.hero === c.id; return `<button class="felt ${sel ? 'sel' : own ? '' : 'lock'}" data-c="${c.id}"><img src="${c.pic}" alt=""><span>${c.name}</span>${own ? `<small>${sel ? 'נבחר' : 'לבחור'}</small>` : `<span class="cost">${c.cost}</span>`}</button>`; }).join(''); $('wallet2').textContent = save.beads; }
$('grid').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; const c = CHARS.find(c => c.id === b.dataset.c); if (!save.own.includes(c.id)) { if (save.beads < c.cost) { sfx('tap'); b.querySelector('.cost').textContent = `חסרים ${c.cost - save.beads}`; return; } save.beads -= c.cost; save.own.push(c.id); sfx('win'); } else sfx('bead', 2); save.hero = c.id; store(); shop(); };
const click = (id, f) => { $(id).onclick = () => { unlock(); sfx('tap'); f(); }; };
click('play', () => begin(LEVELS[save.level], true)); click('bfree', () => begin(FREE, true)); click('bpause', pause);
click('bshop', () => { shop(); show('shop'); }); click('bback', () => { show('shop', false); goHome(); });
click('prev', () => { save.level--; store(); goHome(); }); click('next', () => { save.level++; store(); goHome(); });
click('bmusic', () => { save.music = !save.music; setAudio(save); store(); menu(); }); click('bfx', () => { save.fx = !save.fx; setAudio(save); store(); menu(); });

// ---------- steering: drag anywhere, or arrow keys / WASD ----------
let drag = null; const keys = {};
$('c').addEventListener('pointerdown', e => { unlock(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; try { $('c').setPointerCapture(e.pointerId); } catch {} });
$('c').addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y, l = Math.hypot(dx, dy); if (l < 9) return; if (mode === 'play') me.want = Math.atan2(dy, dx); if (l > 46) { drag.x += dx * (1 - 46 / l); drag.y += dy * (1 - 46 / l); } });
for (const t of ['pointerup', 'pointercancel']) $('c').addEventListener(t, e => { if (drag?.id === e.pointerId) drag = null; });
const key = (e, v) => { keys[e.code] = v; if (v && (e.code === 'Escape' || e.code === 'KeyP')) pause(); const x = !!(keys.ArrowRight || keys.KeyD) - !!(keys.ArrowLeft || keys.KeyA), y = !!(keys.ArrowDown || keys.KeyS) - !!(keys.ArrowUp || keys.KeyW); if (mode === 'play' && (x || y)) { me.want = Math.atan2(y, x); if (e.code.startsWith('Arrow')) e.preventDefault(); } };
addEventListener('keydown', e => { unlock(); key(e, true); }); addEventListener('keyup', e => key(e, false));
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); sleep(true); } else sleep(false); });

// ---------- frame ----------
const v3 = new THREE.Vector3(); let last = 0, acc = 0, slow = 0, frames = 0;
function view(dt, t) {
  const top = sim.players.filter(p => p.alive).sort((a, b) => b.count - a.count)[0]; bow.visible = false;
  sim.players.forEach((p, i) => {
    const a = acts[i]; a.g.visible = a.s.visible = p.alive; threads[i].update(p); if (!p.alive) { a.el.style.opacity = 0; return; }
    if (a.gen !== p.gen) { a.gen = p.gen; a.k = 0; } a.k = Math.min(1, a.k + dt * 3);
    const c = sim.idx(p.x, p.z), ty = c >= 0 && sim.own[c] ? H : 0; a.y += (ty - a.y) * Math.min(1, dt * 16);
    const ice = sim.freezeT > 0 && sim.freezeBy !== p.id, run = !p.idle && !ice && mode !== 'pause', w = t * 11 + i * 2, hop = run ? Math.abs(Math.sin(w)) : .15 + .15 * Math.sin(t * 2.4 + i), sq = run ? Math.sin(w * 2 - .6) * .07 : Math.sin(t * 2.4 + i) * .03;
    a.turn += (angDiff(a.pa, p.a) / Math.max(dt, .001) * .05 - a.turn) * Math.min(1, dt * 9); a.pa = p.a;
    const k = 1.22 * (1 + 1.7 * (1 - a.k) * a.k) * a.k * (p === me && mode !== 'home' ? 1.08 : 1);
    a.g.position.set(p.x, a.y + hop * .34, p.z); a.g.scale.set(k * (1 - sq), k * (1 + sq), k * (1 - sq)); a.g.rotation.set(0, p.idle ? Math.sin(t * .8) * .35 : Math.PI / 2 - p.a, 0, 'YXZ'); a.g.rotation.z = Math.max(-.35, Math.min(.35, a.turn));
    a.mat.emissive.set(ice ? '#2b7fb8' : p.shield > 0 ? '#8a5a00' : p.safe > 0 && mode === 'play' && Math.sin(t * 16) > 0 ? '#3a3a3a' : '#000'); a.s.position.set(p.x, a.y + .06, p.z);
    if (p === top && mode !== 'home') { bow.visible = true; bow.position.set(p.x, a.y + hop * .34 + 2.95 * k, p.z); bow.rotation.set(0, a.g.rotation.y, 0); bow.scale.setScalar(1.25); }
    if (mode !== 'home') { v3.set(p.x, a.y + 4.1 + (p === top ? .5 : 0), p.z).project(cam); a.el.style.opacity = v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.1 ? 1 : 0; a.el.style.transform = `translate(${((v3.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v3.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-50%)`; }
  });
  for (let i = 0; i < PN; i++) { const q = pf[i]; if (q.l > 0) { q.l -= dt; q.vy -= 24 * dt; q.x += q.vx * dt; q.y = Math.max(.2, q.y + q.vy * dt); q.z += q.vz * dt; } tmp.position.set(q.x || 0, q.y || 0, q.z || 0); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(q.l > 0 ? q.s * Math.min(1, q.l * 3) : 0); tmp.updateMatrix(); puffs.setMatrixAt(i, tmp.matrix); } puffs.instanceMatrix.needsUpdate = true;
  beadM.count = Math.min(24, sim.beads.length); sim.beads.slice(0, 24).forEach((b, i) => { tmp.position.set(b.x, 1.1 + .2 * Math.sin(t * 3 + b.k * 9), b.z); tmp.rotation.set(0, t * 2 + b.k * 6, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); beadM.setMatrixAt(i, tmp.matrix); }); beadM.instanceMatrix.needsUpdate = true;
  while (powM.length < sim.powers.length) { const m = new THREE.Mesh(geo.p_shield, felt); powM.push(m); powGroup.add(m); } powM.forEach((m, i) => { const w = sim.powers[i]; m.visible = !!w; if (w) { m.geometry = geo['p_' + w.type]; m.position.set(w.x, .8 + .25 * Math.sin(t * 2.5 + i), w.z); m.rotation.y = Math.sin(t * 1.6) * .7; m.scale.setScalar(1.55); } });
  // camera
  const home = mode === 'home', tall = innerHeight > innerWidth, d = home ? (tall ? 15 : 17) : (tall ? 31 : 27) + Math.min(13, Math.sqrt(sim.pct(me)) * 1.7), pitch = home ? .5 : .98, f = camSnap ? 1 : Math.min(1, dt * 6);
  look.set(me.x - (home && !tall ? -4.5 : 0), home ? (tall ? 1.5 : 1.2) : .5, me.z); camAt.lerp(look, f); const D = cam.userData.d = camSnap ? d : cam.userData.d + (d - cam.userData.d) * Math.min(1, dt * 2); camSnap = false;
  cam.position.set(camAt.x, camAt.y + Math.sin(pitch) * D, camAt.z + Math.cos(pitch) * D); cam.lookAt(camAt); cam.updateMatrixWorld(); 
  U.now.value = Math.round(sim.t / TICK) & 65535;
}
function hud() {
  const p = sim.pct(me); $('pct').textContent = level.free ? `${p.toFixed(1)}%` : `${p.toFixed(1)}% מתוך ${level.goal}%`; $('fill').style.width = Math.min(100, 100 * p / level.goal) + '%'; $('got').textContent = me.beads;
  const o = sim.players.filter(q => q.alive || q === me).sort((a, b) => b.count - a.count), top = o.slice(0, 3); if (!top.includes(me)) top[2] = me;
  $('rank').innerHTML = top.map(q => `<div class="${q === me ? 'me' : ''}"><i style="background:${chars[q.id - 1].a}"></i><span>${acts[q.id - 1].name}</span>${sim.pct(q).toFixed(0)}%</div>`).join('');
  $('eff').innerHTML = [[me.shield, 'אצבעון'], [me.boost, 'מגהץ'], [sim.freezeBy === 1 ? sim.freezeT : 0, 'קיפאון']].filter(e => e[0] > 0).map(e => `<span>${e[1]} ${Math.ceil(e[0])}</span>`).join('');
}
function frame(ms) {
  requestAnimationFrame(frame); const t = ms / 1000, dt = Math.min(.05, t - last || 0); const raw = t - last; last = t; if (!$('shop').hidden) return;
  if (raw > .024 && raw < .2) slow++; if (++frames >= 120) { if (slow > 80 && dpr > 1.1) { dpr = Math.max(1, dpr - .3); resize(); } slow = frames = 0; }   // slower phones draw fewer pixels
  if (mode === 'play' || mode === 'home' || mode === 'end') { acc += dt; while (acc >= 1 / 90) { acc -= 1 / 90; sim.step(1 / 90); } for (const e of sim.events) handle(e); sim.events.length = 0; }
  if (mode === 'play') { if (over > 0 && (over -= dt) <= 0) lose(); else if (me.alive && sim.pct(me) >= (level.free ? 99 : level.goal)) win(); if ((hudT -= dt) < 0) { hudT = .15; hud(); } }
  syncGrid(); view(dt, t); renderer.render(scene, cam);
}

// ---------- load ----------
function portraits() {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(30, 1, .1, 50); c.position.set(0, 2.6, 6.4); c.lookAt(0, 1.08, 0); s.add(new THREE.HemisphereLight('#fff', '#b98aa0', 2.2)); const l = new THREE.DirectionalLight('#fff1d8', 2.3); l.position.set(-3, 6, 5); s.add(l);
  renderer.setPixelRatio(1); renderer.setSize(220, 220, false); const m = new THREE.Mesh(undefined, felt); m.rotation.y = -.3; s.add(m); for (const k of CHARS) { s.background = new THREE.Color(k.a).lerp(new THREE.Color('#fff4e2'), .6); m.geometry = geo[k.id]; renderer.render(s, c); k.pic = renderer.domElement.toDataURL('image/png'); } resize();
}
const failed = () => { $('ltext').textContent = 'הטעינה נכשלה. בדקו את החיבור ורעננו.'; };
$('lbar').style.width = '35%';
import('./models/shtihon.js').then(m => { $('lbar').style.width = '85%'; const s = atob(m.default), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); new GLTFLoader().parse(b.buffer, '', start, failed); }).catch(failed);
function start(g) {
  g.scene.traverse(o => { if (o.isMesh) geo[o.name] = o.geometry; }); bow.geometry = geo.bow; setAudio(save); portraits(); if (!LEVELS[save.level]) save.level = 0; begin(LEVELS[save.level], false); menu(); requestAnimationFrame(frame); show('load', false);
}
if (location.hostname === 'localhost') self.dbg = { get sim() { return sim; }, get me() { return me; }, get mode() { return mode; }, begin, LEVELS, renderer, save };
if ('serviceWorker' in navigator && !/claude/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
