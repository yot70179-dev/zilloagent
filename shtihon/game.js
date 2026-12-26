import * as THREE from 'three';
import { Sim, N, W, TICK, SHAPES, angDiff } from './sim.js';
import { CHARS, LEVELS, WORLDS, FREE, daily } from './data.js';
import { unlock, setAudio, sleep, tune, sfx } from './audio.js';
const $ = id => document.getElementById(id), show = (id, v = true) => { $(id).hidden = !v; }, MAX = 8, RT = 1536, H = .55;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---------- saved progress ----------
const save = { beads: 0, hero: 'avatiach', stars: [], level: 0, best: 0, daily: 0, music: true, fx: true, seen: false };
try { Object.assign(save, JSON.parse(localStorage.getItem('shtihon') || '{}')); } catch {}
if (!CHARS.some(c => c.id === save.hero)) save.hero = 'avatiach'; delete save.own;
const store = () => { try { localStorage.setItem('shtihon', JSON.stringify(save)); } catch {} };

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 1, 1, 400);
const hemi = new THREE.HemisphereLight('#fff6ea', '#b98aa0', 2.1); scene.add(hemi); let night = false;
const sun = new THREE.DirectionalLight('#fff1d8', 2.2); sun.position.set(-6, 14, 7); scene.add(sun);
let dpr = Math.min(2, devicePixelRatio || 1);
const resize = () => { renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 1 ? 48 : 40; cam.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();
$('c').addEventListener('webglcontextlost', e => { e.preventDefault(); $('ltext').textContent = 'רגע, מרעננים…'; show('load'); });
$('c').addEventListener('webglcontextrestored', () => location.reload());

// ---------- the rugs: ownership grid -> smoothed map -> raised slab of cut fruit ----------
const grid = new Uint8Array(N * N * 4), gridTex = new THREE.DataTexture(grid, N, N); gridTex.magFilter = gridTex.minFilter = THREE.NearestFilter; gridTex.needsUpdate = true;
const smooth = new THREE.WebGLRenderTarget(RT, RT, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, depthBuffer: false });
const passCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), passScene = new THREE.Scene();
const passMat = new THREE.ShaderMaterial({ uniforms: { g: { value: gridTex } }, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `uniform sampler2D g;varying vec2 u;void main(){vec2 p=u*${N}.-.5;ivec2 b=ivec2(floor(p+.5));float w[9];vec2 t[9];for(int i=0;i<9;i++){w[i]=0.;t[i]=vec2(0.);}
  float s=0.;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ivec2 q=clamp(b+ivec2(i,j),ivec2(0),ivec2(${N - 1}));vec4 c=texelFetch(g,q,0);vec2 d=vec2(q)-p;float k=exp(-dot(d,d)*.55);int o=int(c.r*255.+.5);w[o]+=k;t[o]=c.gb;s+=k;}
  int m=0;for(int i=1;i<9;i++)if(w[i]>w[m])m=i;float n=0.;for(int i=0;i<9;i++)if(i!=m)n=max(n,w[i]);gl_FragColor=vec4(float(m)/255.,(w[m]-n)/s,t[m]);}` });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), passMat); quad.frustumCulled = false; passScene.add(quad);
const U = { map: { value: smooth.texture }, A: { value: Array.from({ length: 9 }, () => new THREE.Color()) }, B: { value: Array.from({ length: 9 }, () => new THREE.Color()) }, C: { value: Array.from({ length: 9 }, () => new THREE.Color()) }, P: { value: Array.from({ length: 9 }, () => new THREE.Color()) }, pat: { value: new Float32Array(9) }, cloth: { value: new THREE.Color() }, now: { value: 0 }, lim: { value: new Float32Array(128) }, ice: { value: Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, -1)) }, cur: { value: Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, 0, 0)) }, cua: { value: new Float32Array(3) }, cuv: { value: new Float32Array(3) }, sec: { value: 0 }, sea: { value: 0 }, night: { value: 0 }, eye: { value: new THREE.Vector2() } };
const rugMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
  fragmentShader: `uniform sampler2D map;uniform vec3 A[9],B[9],C[9],P[9],cloth;uniform float pat[9],now,lim[128],night;uniform vec4 cur[3];uniform float cua[3],cuv[3],sec,sea;uniform vec3 ice[4];uniform vec2 eye;varying vec3 w;
  vec4 at(vec2 q){vec2 p=clamp((q/${W}.+.5)*${RT}.-.5,vec2(0.),vec2(${RT - 2}.));ivec2 i=ivec2(p);vec2 f=fract(p);
    vec4 a=texelFetch(map,i,0),b=texelFetch(map,i+ivec2(1,0),0),c=texelFetch(map,i+ivec2(0,1),0),d=texelFetch(map,i+ivec2(1,1),0);
    vec4 k=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y),o=vec4(a.r,b.r,c.r,d.r),g=vec4(a.g,b.g,c.g,d.g)*k;
    if(o==vec4(a.r)){a.g=dot(g,vec4(1.));return a;}                    // between texels: owners vote, so borders stay smooth close up
    vec4 s=vec4(dot(g,sign(.5-step(.001,abs(o-o.x)))),dot(g,sign(.5-step(.001,abs(o-o.y)))),dot(g,sign(.5-step(.001,abs(o-o.z)))),dot(g,sign(.5-step(.001,abs(o-o.w)))));
    float m=max(max(s.x,s.y),max(s.z,s.w));vec4 z=m==s.x?a:m==s.y?b:m==s.z?c:d;z.g=m;return z;}
  float age(vec4 c){float b=floor(c.b*255.+.5)+floor(c.a*255.+.5)*256.;return (mod(now-b+32768.,65536.)-32768.)*${TICK};}
  float edge(vec2 q){float a=atan(q.y,q.x)/6.2831853*128.;a=mod(a+128.,128.);int i=int(a);return mix(lim[i],lim[(i+1)%128],fract(a))-length(q);}
  float h1(vec2 p){p=fract(p*vec2(.1031,.1137)+3.17);p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
  float dot1(float d,float r,float aa){return 1.-smoothstep(r-aa,r+aa,d);}
  vec3 fruit(float k,vec2 q,vec3 a,vec3 b,vec3 p,float fw){                      // the cut face of every fruit
    if(k<.5||(k>2.5&&k<3.5)){float z=k<.5?4.3:1.55;vec2 c=q/z;c.x+=.5*mod(floor(c.y),2.);vec2 i=floor(c),f=fract(c)-.5;float r=h1(i)*6.283;f+=(vec2(h1(i+7.),h1(i+19.))-.5)*.34;f=mat2(cos(r),-sin(r),sin(r),cos(r))*f;
      float d=length(vec2(f.x*(1.75+f.y*3.4),f.y)),R=k<.5?.155:.115;vec3 o=mix(a,p,.10+.10*sin(q.x*.7+sin(q.y*.6)*2.));o=mix(o,a*.86,dot1(d,R*1.35,fw/z)*.6);o=mix(o,b,dot1(d,R,fw/z));return mix(o,vec3(1.),dot1(length(f-vec2(-.035,.03)),R*.2,fw/z)*.7);}
    if(k<2.5||(k>6.5&&k<7.5)){float z=k<1.5?5.6:k<2.5?5.:3.4;vec2 c=q/z*vec2(1.,1.1547);c.x+=.5*mod(floor(c.y),2.);vec2 f=(fract(c)-.5)*vec2(1.,.866);float l=length(f),t=atan(f.y,f.x)/6.2831853,aa=fw/z;vec3 o=a;
      if(k<1.5){float s=abs(fract(t*9.)-.5);o=mix(a,vec3(1.),.10+.10*sin(l*40.+s*9.));o=mix(o,p,max(smoothstep(.43,.47,s+aa),dot1(l,.05,aa)));o=mix(o,p,smoothstep(.36-aa,.36+aa,l));o=mix(o,b,smoothstep(.41-aa,.41+aa,l));}
      else if(k<2.5){o=mix(a,p,.16+.16*sin(t*6.2831853*18.));o=mix(o,p,1.-smoothstep(.10,.16,l));vec2 g=vec2((fract(t*15.)-.5)*l*.42,l-.215);o=mix(o,b,dot1(length(g*vec2(1.7,1.)),.036,aa));o=mix(o,a*.82,smoothstep(.40-aa,.44+aa,l));}
      else{o=mix(p,a,smoothstep(.05,.3,l));vec2 g=vec2((fract(t*3.)-.5)*l*2.1,l-.09);o=mix(o,b,dot1(length(g*vec2(1.6,1.)),.035,aa));o=mix(o,a*.84,smoothstep(.38-aa,.43+aa,l));}return o;}
    if(k<4.5){float z=7.2;vec2 c=q/z;c.x+=.5*mod(floor(c.y),2.);vec2 i=floor(c),f=fract(c)-.5+(vec2(h1(i),h1(i+5.))-.5)*.3;float l=length(f*vec2(1.,.84)),aa=fw/z;vec3 o=mix(a,p,.25*(1.-smoothstep(.1,.4,l)));o=mix(o,a*.8,dot1(l,.185,aa+.01));o=mix(o,b*(1.15-1.6*l),dot1(l,.16,aa));return mix(o,vec3(1.),dot1(length(f-vec2(-.05,-.06)),.03,aa)*.55);}
    if(k<5.5){float z=1.75;vec2 c=q/z*vec2(1.,1.1547);c.x+=.5*mod(floor(c.y),2.);vec2 f=(fract(c)-.5)*vec2(1.,.866);float l=length(f),r=h1(floor(c)),aa=fw/z;vec3 o=a*(.90+.16*r)*(1.12-1.5*l*l);o=mix(a*.55,o,dot1(l,.47,.02+aa));return mix(o,b,dot1(length((f-vec2(-.13,-.15))*vec2(1.,1.3)),.085,aa+.015)*.85);}
    if(k<6.5){vec2 c=vec2(q.x+q.y*.8,q.x-q.y*.8)/2.6,f=abs(fract(c)-.5);float m=max(f.x,f.y),aa=fw/2.6;vec3 o=mix(p,a,smoothstep(0.,.36,m));o=mix(o,b,smoothstep(.43-aa,.45+aa,m));return mix(o,b,dot1(length(f),.07,aa));}
    vec2 c=q*vec2(1.1,.34);c.x+=.35*sin(q.y*.5);vec2 i=floor(c),f=fract(c)-.5;float r=h1(i);return mix(a,b,step(.45,r)*(1.-smoothstep(.1,.16+fw,abs(f.x+(r-.5)*.5)))*(1.-smoothstep(.3,.45,abs(f.y)))*.75);}
  void main(){vec3 v=normalize(cameraPosition-w);vec2 off=v.xz/v.y;vec3 col;bool hit=false;
   for(int s=0;s<6;s++){float h=${H}*(1.-float(s)/6.);vec2 q=w.xz+off*h;vec4 c=at(q);int o=int(c.r*255.+.5);if(o==0||edge(q)<0.)continue;float t=age(c);if(t<0.)continue;
     float top=${H}*min(1.,t*4.);if(h>top)continue;hit=true;
     if(s==0||h+${(H / 6).toFixed(4)}>top){vec2 fw=fwidth(w.xz);float e=c.g;col=fruit(pat[o],q,A[o],B[o],P[o],max(fw.x,fw.y));
       col=mix(P[o],col,smoothstep(.70,.93,e));col=mix(C[o],col,smoothstep(.40,.50,e));col+=.07*smoothstep(.75,1.,sin((q.x+q.y*.45-cameraPosition.x*.6)*.3));col+=vec3(.4)*exp(-t*6.);}
     else col=C[o]*(.55+.45*h/${H});
     break;}
   if(!hit){vec2 q=w.xz,g=fract(q/3.5)-.5;vec2 fw=fwidth(q/3.5);col=cloth*(1.+.035*(mod(floor(q.x/3.5)+floor(q.y/3.5),2.)*2.-1.)*(1.-smoothstep(.2,.6,max(fw.x,fw.y))));
     for(int i=0;i<4;i++){float d=ice[i].z-length(q-ice[i].xy)+.35*sin(atan(q.y-ice[i].y,q.x-ice[i].x)*7.);if(ice[i].z>0.&&d>0.){float gl=step(.93,fract((q.x+q.y*.6)*.16))+.5*step(.95,fract((q.x+q.y*.6)*.16+.12));col=mix(vec3(.62,.86,.97),vec3(1.),max(gl*.7,1.-smoothstep(.25,.45,d)));}}
     vec4 sh=at(q+vec2(-.42,.55));if(sh.r>0.&&age(sh)>0.)col*=.80;}
   if(sea>.5){vec2 q=w.xz*.42;float k=0.;for(int i=0;i<3;i++){q+=vec2(sin(q.y*1.3+sec*.7+float(i)),cos(q.x*1.2-sec*.6));k+=1./max(.35,abs(sin(q.x+q.y)*3.2));}col*=.97+.022*min(k,5.)*(hit?.4:1.);
     for(int i=0;i<3;i++){if(cuv[i]<=0.)continue;float c=cos(cua[i]),s=sin(cua[i]);vec2 d=w.xz-cur[i].xy;float u=d.x*c+d.y*s,v=d.y*c-d.x*s;float in1=smoothstep(cur[i].z,cur[i].z-3.,abs(u))*smoothstep(cur[i].w,cur[i].w-.7,abs(v));
       float ar=smoothstep(.62,.72,fract(u*.2-sec*.9+abs(v)*.16))*smoothstep(1.,.9,fract(u*.2-sec*.9+abs(v)*.16));float ln=step(.9,fract(v*.33+.15*sin(u*.5-sec*3.)));col=mix(col,vec3(.62,.95,1.),in1*(.13+.3*ar+.14*ln)*(hit?.6:1.));}}
   float e=edge(w.xz);if(e<-1.2)discard;col*=mix(.80,1.,smoothstep(0.,1.2,e));col*=mix(vec3(1.),mix(vec3(.2,.2,.42),vec3(1.05,1.,.9),1.-smoothstep(9.,21.,length(w.xz-eye))),night);gl_FragColor=vec4(col,1.);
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
const geo = {}, felt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34 });
// fruit skin: a wet shine from the sky, and light glowing through the rim
const skin = sh => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'vec3 vd=normalize(vViewPosition);float rim=pow(1.-saturate(dot(normal,vd)),3.);vec3 rf=reflect(-vd,normal);outgoingLight+=diffuseColor.rgb*rim*.45+vec3(1.,.98,.94)*(.10*smoothstep(.35,.95,rf.y)+.22*smoothstep(.93,.97,rf.y*.8+rf.z*.45-rf.x*.35));\n#include <opaque_fragment>');
}; felt.onBeforeCompile = skin;
const feltClone = () => { const m = felt.clone(); m.onBeforeCompile = skin; return m; };
const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 6, 32, 32, 31); g.addColorStop(0, '#000'); g.addColorStop(1, '#0000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: .42, depthWrite: false }), blobGeo = new THREE.PlaneGeometry(3.4, 3).rotateX(-Math.PI / 2);
const blob = () => { const m = new THREE.Mesh(blobGeo, blobMat); m.renderOrder = 2; return m; };

// ---------- table, hoop and props around the arena ----------
const world = new THREE.Group(); scene.add(world);
const air = (() => { const g = new THREE.BufferGeometry(), a = new Float32Array(140 * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Color() }, o: { value: new THREE.Vector3() }, px: { value: 1 }, up: { value: 0 } }, vertexShader: 'uniform float t,px,up;uniform vec3 o;varying float v;void main(){vec3 q=position;q.y=fract(q.y+t*(.03+.03*q.x));q.y=mix(1.-q.y,q.y,up);q.x=fract(q.x+t*.012+sin(t*.6+q.z*30.)*.01-o.x/60.);q.z=fract(q.z-o.z/60.);v=q.y;vec4 p=viewMatrix*vec4(o.x+(q.x-.5)*60.,q.y*17.,o.z+(q.z-.5)*60.,1.);gl_Position=projectionMatrix*p;gl_PointSize=px*(190.+130.*position.x)/-p.z;}', fragmentShader: 'uniform vec3 c;varying float v;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(c,.75*smoothstep(.5,.3,d)*smoothstep(0.,.15,v)*smoothstep(1.,.85,v));\n#include <colorspace_fragment>\n}' });
  m.color = m.uniforms.c.value; const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 5; scene.add(p); return p; })();
function floorTex(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), rnd = (() => { let q = 5; return () => (q = q * 16807 % 2147483647) / 2147483647; })(); x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 512);
  const dots = (n, f) => { for (let i = 0; i < n; i++) f(rnd() * 512, rnd() * 512, rnd()); };
  if (kind === 0) for (let i = 0; i < 4; i++) { x.fillStyle = `rgba(90,40,30,${[.02, .07, .035, .09][i]})`; x.fillRect(i * 128, 0, 128, 512); x.fillStyle = 'rgba(80,30,20,.22)'; x.fillRect(i * 128, 0, 3, 512); x.strokeStyle = 'rgba(90,40,30,.09)'; x.lineWidth = 2; for (let k = 0; k < 6; k++) { x.beginPath(); const u = i * 128 + 16 + k * 19; x.moveTo(u, 0); x.bezierCurveTo(u + 11, 170, u - 11, 340, u, 512); x.stroke(); } }
  if (kind === 1) { dots(420, (u, v, r) => { x.strokeStyle = r < .5 ? 'rgba(20,80,20,.2)' : 'rgba(255,255,190,.35)'; x.lineWidth = 4; x.lineCap = 'round'; x.beginPath(); x.moveTo(u, v); x.lineTo(u + r * 12 - 6, v - 12 - r * 10); x.stroke(); }); dots(16, (u, v, r) => { x.fillStyle = '#fff'; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(u + Math.cos(k * 1.257) * 7, v + Math.sin(k * 1.257) * 7, 5, 0, 7); x.fill(); } x.fillStyle = r < .5 ? '#ffd23f' : '#ff8dbd'; x.beginPath(); x.arc(u, v, 5, 0, 7); x.fill(); }); }
  if (kind === 2) for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const g = x.createRadialGradient(a * 128 + 58, b * 128 + 54, 8, a * 128 + 64, b * 128 + 64, 88); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(110,150,200,.55)'); x.fillStyle = g; x.fillRect(a * 128, b * 128, 128, 128); }
  if (kind === 3) { x.fillStyle = 'rgba(226,72,72,.42)'; for (let a = 0; a < 4; a++) { x.fillRect(a * 128, 0, 64, 512); x.fillRect(0, a * 128, 512, 64); } }
  if (kind === 5) { for (let i = 0; i < 16; i++) { x.strokeStyle = i % 2 ? 'rgba(150,100,50,.2)' : 'rgba(255,255,255,.5)'; x.lineWidth = 6; x.beginPath(); for (let u = 0; u <= 512; u += 16) x.lineTo(u, i * 32 + 10 + 9 * Math.sin(u / 512 * 6.2832 * 2 + i * 1.3)); x.stroke(); } dots(26, (u, v, q) => { x.fillStyle = ['#ff9fae', '#fff', '#8fd8d0'][Math.floor(q * 3)]; x.beginPath(); x.arc(u, v, 5 + q * 4, Math.PI, 0); x.fill(); }); }
  if (kind === 4) dots(60, (u, v, r) => { x.fillStyle = r < .4 ? '#fff' : 'rgba(255,240,190,1)'; const g = x.createRadialGradient(u, v, 0, u, v, 5 + r * 7); g.addColorStop(0, 'rgba(255,245,200,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = 'rgba(30,20,70,.05)'; x.fillRect(u - 40, v - 40, 80, 80); x.fillStyle = g; x.fillRect(u - 14, v - 14, 28, 28); });
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 9); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const floors = [];
const tableMat = new THREE.MeshBasicMaterial({ map: floors[0] = floorTex(0) }), table = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), tableMat); table.position.y = -1.4; scene.add(table);
const wood = [new THREE.MeshStandardMaterial({ color: '#e6f7c4', roughness: .4 }), new THREE.MeshStandardMaterial({ color: '#2f9a48', roughness: .35 })];   // the arena is a giant melon slice: pith, then rind
function hoop(shape, o0, o1, y0, y1, mat) {
  const n = 160, pos = [], idx = [], prof = [[o0, y0], [o0, y1 - .25], [o0 + .25, y1], [o1 - .25, y1], [o1, y1 - .25], [o1, y0]];
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, r = shape(a), d = (shape(a + .01) - shape(a - .01)) / .02, l = Math.hypot(r, d), nx = (r * Math.cos(a) + d * Math.sin(a)) / l, nz = (r * Math.sin(a) - d * Math.cos(a)) / l; for (const [o, y] of prof) pos.push(r * Math.cos(a) + nx * o, y, r * Math.sin(a) + nz * o); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 5; k++) { const a = i * 6 + k, b = a + 6; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return new THREE.Mesh(g, mat);
}
const put = (n, x, y, z, s, r = 0) => { const m = new THREE.Mesh(geo[n], felt); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = r; world.add(m); return m; };
function buildWorld(L) {
  for (const m of world.children) if (m.userData.own) m.geometry.dispose(); world.clear();
  const f = SHAPES[L.shape]; { const h = {}; U.cloth.value.set(L.cloth).getHSL(h); U.cloth.value.setHSL(WORLDS[L.world].sea ? .5 : h.h, .62, WORLDS[L.world].sea ? .8 : .9); } tableMat.color.set(L.table); scene.background = new THREE.Color(L.table);
  const Wd = WORLDS[L.world]; tableMat.map = floors[Wd.floor] ||= floorTex(Wd.floor); night = !!Wd.night; U.night.value = night ? 1 : 0; U.sea.value = Wd.sea ? 1 : 0; air.material.uniforms.up.value = Wd.sea ? 1 : 0; for (let i = 0; i < 3; i++) { const q = L.currents?.[i]; U.cuv.value[i] = q ? q.v : 0; if (q) { U.cur.value[i].set(q.x, q.z, q.l, q.w); U.cua.value[i] = q.a; } } hemi.intensity = night ? 1.7 : 2.1; sun.intensity = night ? 1.7 : 2.2; hemi.color.set(night ? '#e6e2ff' : '#fff6ea'); sun.color.set(night ? '#fff3e6' : '#fff1d8');
  for (let i = 0; i < 4; i++) { const o = L.ice?.[i]; U.ice.value[i].set(o?.x || 0, o?.z || 0, o ? o.r : -1); }
  for (let i = 0; i < 128; i++) U.lim.value[i] = f(i / 128 * Math.PI * 2);
  for (const m of [hoop(f, -.15, 1.1, -1.4, 1, wood[0]), hoop(f, 1.2, 2.7, -1.4, .75, wood[1])]) { m.userData.own = true; world.add(m); }
  const at = (a, d) => { const R = f(a) + d; return [Math.cos(a) * R, Math.sin(a) * R]; }; [[-1.0, 13, 2.6, .4], [-2.2, 14, 2.2, .7], [.2, 9, 2.1, 0], [2.6, 10, 1.8, 1], [1.3, 10, 1.8, 1], [3.3, 9, 1.7, 2], [.8, 16, 2, 2.4]].forEach(([a, d, k, r], i) => { const p = at(a, d); put(Wd.props[i], p[0], -1.4, p[1], k, r); });
  for (const o of L.obs || []) { const b = put(Wd.ob, o.x, 0, o.z, o.r / 2, o.x); b.scale.y *= 1.25; }
  air.visible = !!Wd.air && !calm; if (Wd.air) air.material.color.set(Wd.air);
}

// ---------- trails: a stripe of juice with slices of the player's own fruit laid along it ----------
class Thread {
  constructor() {
    this.cap = 1100; const n = this.cap * 4; this.pos = new Float32Array(n * 3); this.uv = new Float32Array(n * 2); const ix = [];
    for (let i = 0; i < this.cap - 1; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = a + 4; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix);
    for (let i = 0; i < this.cap; i++) for (let k = 0; k < 4; k++) { this.uv[(i * 4 + k) * 2] = k / 3; this.uv[(i * 4 + k) * 2 + 1] = i; }
    this.mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, glow: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'uniform vec3 a,b;uniform float glow;varying vec2 u;void main(){vec3 c=mix(b,mix(a,vec3(1.),.18),smoothstep(.12,.2,u.x)*smoothstep(.88,.8,u.x));c=mix(c,vec3(1.,.85,.35),glow);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' });
    this.m = new THREE.Mesh(g, this.mat); this.m.frustumCulled = false; this.n = 0; scene.add(this.m);
    this.max = 420; this.s = new THREE.InstancedMesh(undefined, felt, this.max); this.s.frustumCulled = false; this.s.count = 0; this.k = 0; scene.add(this.s);
  }
  slices(p) {
    const P = p.pts, tot = Math.floor(P.length / 6), n = p.alive && p.out ? Math.min(this.max, tot) : 0; if (n < this.k) this.k = 0; this.s.count = n; this.s.visible = n > 0; if (!n) return;
    const from = Math.max(0, this.k - 6), now = P.length / 6;
    for (let i = from; i < n; i++) { const x = P[i * 6], z = P[i * 6 + 1], c = sim.idx(x, z), g = Math.min(1, (now - i) / 3), k = calm ? 1 : g * (1 + 1.4 * (1 - g)); tmp.position.set(x, (c >= 0 && sim.own[c] ? H : 0) + .1, z); tmp.rotation.set(0, i * 2.4, 0); tmp.scale.setScalar(.92 * Math.max(.01, k)); tmp.updateMatrix(); this.s.setMatrixAt(i, tmp.matrix); }
    const m = this.s.instanceMatrix; m.clearUpdateRanges(); m.addUpdateRange(from * 16, (n - from) * 16); m.needsUpdate = true; this.k = n;
  }
  update(p) {
    const P = p.pts, tot = P.length / 2; if (!p.alive || !p.out || tot < 1) { this.m.visible = false; this.n = 0; return; }
    const skip = Math.max(0, tot + 1 - this.cap), cnt = tot - skip + 1; if (skip || cnt < this.n) this.n = 0;
    const from = Math.max(0, this.n - 2);
    for (let i = from; i < cnt; i++) {
      const g = k => { k = Math.max(0, k) + skip; return k < tot ? [P[k * 2], P[k * 2 + 1]] : [p.x, p.z]; }, [x, z] = g(i), a = g(i - 1), b = g(i + 1);
      let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const c = sim.idx(x, z), y = c >= 0 && sim.own[c] ? H : .02;
      for (let k = 0; k < 4; k++) { const o = [-.5, -.3, .3, .5][k], q = (i * 4 + k) * 3; this.pos[q] = x - dz * o; this.pos[q + 1] = y + [.03, .1, .1, .03][k]; this.pos[q + 2] = z + dx * o; }
    }
    const at = this.g.attributes.position; at.clearUpdateRanges(); at.addUpdateRange(from * 12, (cnt - from) * 12); at.needsUpdate = true;
    this.n = cnt; this.g.setDrawRange(0, (cnt - 1) * 18); this.m.visible = true; this.mat.uniforms.glow.value = p.shield > 0 ? .45 + .25 * Math.sin(performance.now() / 90) : 0;
  }
}

// ---------- fluff particles, beads ----------
const PN = 260, puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.3, 1), new THREE.MeshStandardMaterial({ roughness: .9 }), PN), pf = Array.from({ length: PN }, () => ({ l: 0 })); let pi = 0; puffs.frustumCulled = false; scene.add(puffs);
const tmp = new THREE.Object3D(), col = new THREE.Color(); for (let i = 0; i < PN; i++) puffs.setColorAt(i, col);
function burst(x, z, colors, n, pow = 7) { if (calm) n = Math.ceil(n / 3); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = Math.random() * pow; Object.assign(pf[pi], { x, y: 1, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: 4 + Math.random() * pow, l: .6 + Math.random() * .5, s: .5 + Math.random() }); puffs.setColorAt(pi, col.set(colors[i % colors.length])); pi = (pi + 1) % PN; } puffs.instanceColor.needsUpdate = true; }
const beadM = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .15, emissive: '#7a4a00' }), 24); beadM.frustumCulled = false; scene.add(beadM);
const powM = [], powGroup = new THREE.Group(); scene.add(powGroup);

const rollM = [], mothG = new THREE.Group(), wings = []; let mothS; scene.add(mothG); mothG.visible = false;
const octoG = new THREE.Group(), arms = []; let octoM, octoS; scene.add(octoG); octoG.visible = false;
const soap = Array.from({ length: MAX }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 16), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 } }, vertexShader: 'uniform float t;varying vec3 n,v;void main(){vec3 p=position*(1.+.03*sin(position.y*3.+t*5.));vec4 q=modelViewMatrix*vec4(p,1.);n=normalize(normalMatrix*normal);v=normalize(-q.xyz);gl_Position=projectionMatrix*q;}', fragmentShader: 'uniform float t;varying vec3 n,v;void main(){float f=pow(1.-max(0.,dot(n,v)),2.);vec3 c=.65+.35*cos(vec3(0.,2.1,4.2)+f*7.+n.y*3.+t);float h=smoothstep(.93,.97,dot(n,normalize(vec3(-.45,.65,.6))));gl_FragColor=vec4(mix(c,vec3(1.),h),.1+.75*f+.8*h);\n#include <colorspace_fragment>\n}' })); m.visible = false; m.renderOrder = 6; scene.add(m); return m; });
// a fan on the cloth for what each rival sees: pale while it works, red when it is after you, gold when it runs
const coneGeo = new THREE.BufferGeometry(); { const a = [0, 0, 0], ix = []; for (let i = 0; i <= 24; i++) a.push(i / 24 - .5, 1, 0); for (let i = 1; i <= 24; i++) ix.push(0, i, i + 1); coneGeo.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); coneGeo.setIndex(ix); }
const cones = Array.from({ length: MAX }, () => { const m = new THREE.Mesh(coneGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color('#fff') }, k: { value: 0 }, f: { value: 2 }, r: { value: 12 } }, vertexShader: `uniform float f,r;varying float d;void main(){float a=position.x*f;d=position.y;vec4 p=modelMatrix*vec4(cos(a)*r*position.y,0.,sin(a)*r*position.y,1.);gl_Position=projectionMatrix*viewMatrix*p;}`, fragmentShader: 'uniform vec3 c;uniform float k;varying float d;void main(){gl_FragColor=vec4(c,k*(1.-d)*(1.-d*.3));\n#include <colorspace_fragment>\n}' })); m.frustumCulled = false; m.renderOrder = 1; m.visible = false; scene.add(m); return m; });
// ---------- a running match ----------
const tint = c => ['banana', 'pitaya', 'kokus', 'agas', 'limon'].includes(c.id) ? c.c : c.a;   // pale fruits show their rind colour in the menus
let sim, level = LEVELS[0], mode = 'home', acts = [], me, lives = 2, freeBest = false, combo = 0, lastKill = -9, over = 0, chars = [];
const threads = Array.from({ length: MAX }, () => new Thread()), bow = new THREE.Mesh(undefined, felt), camAt = new THREE.Vector3(), look = new THREE.Vector3(); scene.add(bow);
function begin(L, playing) {
  level = L; mode = playing ? 'play' : 'home'; lives = 2; over = 0; combo = 0;
  sim = new Sim({ shape: L.shape, obstacles: playing ? L.obs || [] : [...(L.obs || []), { x: 0, z: L.obs?.some(o => Math.hypot(o.x, o.z) < 8) ? 9 : 0, r: 6.5 }], count: L.bots + 1, diff: L.diff, goal: L.goal, ice: L.ice || [], rollers: playing ? L.rollers || [] : [], moth: playing ? (L.goal.type === 'moth' ? L.goal.n : L.moth || 0) : 0, night: !!WORLDS[L.world].night, currents: L.currents || [], bubbles: !!WORLDS[L.world].sea, octo: playing ? L.octo || 0 : 0 }); me = sim.players[0];
  if (!playing) { me.idle = true; sim.wipe(me); sim.players.forEach(p => p.id > 1 && Math.hypot(p.x, p.z) < 14 && (sim.wipe(p), p.alive = false, p.respawn = .5)); sim.spawn(me, [0, L.obs?.some(o => Math.hypot(o.x, o.z) < 8) ? 9 : 0]); }
  buildWorld(L); rollM.splice(0).forEach(m => scene.remove(m)); for (const o of sim.rollers) { const m = new THREE.Mesh(geo.roller, felt), b = blob(); m.scale.setScalar(o.r); m.rotation.order = 'YXZ'; b.scale.setScalar(1.3); scene.add(m, b); rollM.push(m, b); }
  octoG.visible = !!sim.octo; octoS.visible = !!sim.octo;
  mothG.visible = !!sim.moth; mothS.visible = !!sim.moth;
  for (const a of acts) { scene.remove(a.g, a.s); a.mat.dispose(); a.el.remove(); }
  chars = [CHARS.find(c => c.id === save.hero)]; const pool = CHARS.filter(c => c.id !== save.hero).sort(() => Math.random() - .5), rgb = c => [1, 3, 5].map(i => parseInt(c.a.slice(i, i + 2), 16));
  for (const far of [110, 60, 0]) for (const c of pool) if (chars.length < sim.players.length && !chars.includes(c) && chars.every(o => Math.hypot(...rgb(o).map((v, i) => v - rgb(c)[i])) > far)) chars.push(c);   // colours that are easy to tell apart
  acts = sim.players.map((p, i) => {
    const c = chars[i], mat = feltClone(), g = new THREE.Mesh(geo[c.id], mat), s = blob(), el = document.createElement('b'), mood = document.createElement('u'); el.append(mood, i ? c.name : 'אני'); $('names').append(el); scene.add(g, s);
    U.A.value[p.id].set(c.a); U.B.value[p.id].set(c.b); U.C.value[p.id].set(c.c); U.P.value[p.id].set(c.p); U.pat.value[p.id] = c.pat; threads[i].mat.uniforms.a.value.set(c.a); threads[i].mat.uniforms.b.value.set(c.c); threads[i].s.geometry = geo['s_' + c.id]; threads[i].k = 0;
    return { g, s, mat, el, mood, moodT: 0, name: i ? c.name : 'אני', c, y: 0, k: 0, turn: 0, gen: -1, pa: p.a };
  });
  threads.forEach(t => { t.m.visible = false; t.n = 0; t.s.count = 0; });
  document.documentElement.style.setProperty('--me', tint(chars[0]));
  for (let i = 0; i < (playing ? 0 : 500); i++) sim.step(1 / 40); sim.events.length = 0; sim.touch(0, 0, N - 1, N - 1);
  show('home', !playing); show('hud', playing); show('names', playing); show('modal', false); $('eff').textContent = '';
  tune(L.num ?? 10); camSnap = true; if (playing) { tip(save.seen ? '' : 'גררו אצבע לאן שרוצים ללכת'); tipStage = save.seen ? 9 : 0; if (save.seen) { tip(`${goalText(L.goal)}. ${L.hint || WORLDS[L.world].hint}`); tipT = 4; } } hudT = 0;
}
let camSnap = true, tipT = 0, tipStage = 9, hudT = 0;
const clock = s => `${Math.floor(s / 60)}:${String(Math.ceil(s % 60) % 60).padStart(2, '0')}`;
const goalText = g => ({ area: `לכבוש ${g.n}% מהמגש`, hunt: `לפסול ${g.n} יריבים`, loop: `לולאה אחת של ${g.n}%`, beads: `לאסוף ${g.n} טיפות מיץ`, survive: `לשרוד ${g.n} שניות`, moth: `לגרש את הזבוב ${g.n} פעמים`, octo: `להקיף את מלך הקוקוס ${g.n} פעמים` }[g.type] + (g.time ? ` תוך ${clock(g.time)} דקות` : ''));
const tip = t => { $('tip').textContent = t; show('tip', !!t); };
function pop(t) { const e = $('pop'); e.textContent = t; e.classList.remove('go2'); void e.offsetWidth; e.classList.add('go2'); }
const buzz = ms => { try { if (save.fx) navigator.vibrate?.(ms); } catch {} };
function handle(e) {
  if (e.e === 'moth') { sfx('power'); buzz(25); burst(e.x, e.z, ['#c8e05a', '#4a5a3a', '#dff6ff'], 26, 8); pop(sim.goal.type === 'moth' ? `הזבוב ברח! ${sim.moth.hits}/${sim.goal.n}` : 'הזבוב ברח!'); return; }
  if (e.e === 'octo') { burst(e.x, e.z, ['#7a4a28', '#fffdf5', '#5cc86a'], 34, 12); if (e.p === me) { sfx('power'); buzz([30, 30, 60]); pop(`הקפתם אותו! ${sim.octo.hits}/${sim.octo.n}`); } return; }
  if (e.e === 'munch') { burst(e.x, e.z, ['#fff4e2', '#d8c3e6'], 8, 4); return; }
  const mine = e.p === me, a = acts[e.p.id - 1];
  if (e.e === 'capture') { if (mode === 'play' && mine) { sfx('capture', e.gain); buzz(12); if (e.gain > 60) pop(`\u2066+${(100 * e.gain / sim.total).toFixed(1)}%\u2069`); if (tipStage < 3) { tipStage = 9; tip(''); save.seen = true; store(); } } burst(e.p.x, e.p.z, [a.c.a, a.c.b], mine ? 16 : 6, 5); }
  if (e.e === 'leave' && mine && tipStage < 2) { tipStage = 2; tip('עכשיו עשו סיבוב וחזרו לשטח שלכם'); }
  if (e.e === 'mood' && mode === 'play' && e.k !== 'farm') { const s = { hunt: ['⚡\uFE0E', '#ef4f4f'], flee: ['!', '#f2a516'], lost: ['?', '#7b8fd8'] }[e.k]; a.mood.textContent = s[0]; a.mood.style.background = s[1]; a.moodT = e.k === 'lost' ? 1.4 : 9; if (e.k === 'hunt' && e.at === 1 && me.out) sfx('spot'); }
  if (e.e === 'mood' && e.k === 'farm') a.moodT = 0;
  if (e.e === 'bead' && mine && mode === 'play') { sfx('bead', me.beads); burst(e.x, e.z, ['#ffc83d'], 4, 4); $('got').textContent = me.beads; }
  if (e.e === 'power' && mine) { sfx('power'); pop({ shield: 'קליפת קוקוס! אי אפשר לפגוע בכם', speed: 'צ׳ילי! מהירות', freeze: 'ארטיק! כולם קפואים', bubble: 'בועה! אף אחד לא רואה אתכם' }[e.type]); }
  if (e.e === 'kill') {
    burst(e.x, e.z, [a.c.a, a.c.b, '#fff4e2'], 34, 9);
    if (mode !== 'play') return;
    if (mine) { sfx('die'); buzz([40, 40, 90]); over = 1.1; me.why = !e.by && e.why === 'octo' ? 'הענף של מלך הקוקוס פגע לכם בשביל' : !e.by ? 'תפוז מתגלגל מעך לכם את השביל' : e.by === me ? 'דרכתם על השביל של עצמכם' : e.why === 'covered' ? `${acts[e.by.id - 1].name} כיסה את כל השטח שלכם` : e.why === 'touch' ? `${acts[e.by.id - 1].name} נגע בכם כשהייתם בחוץ` : `${acts[e.by.id - 1].name} נגע לכם בשביל`; }
    else if (e.by === me) { combo = sim.t - lastKill < 6 ? combo + 1 : 1; lastKill = sim.t; sfx('cut'); buzz(25); pop(['תפסתם אותו!', 'פעמיים ברצף!', 'שלוש ברצף!', 'סלט פירות!'][Math.min(3, combo - 1)] + (e.gain ? ` \u2066+${(100 * e.gain / sim.total).toFixed(1)}%\u2069` : '')); burst(me.x, me.z, [a.c.a, chars[0].a], 20, 8); }
  }
}
const starsFor = () => 1 + (me.kills >= level.kills) + (lives === 2);
const starRow = n => [0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
const nums = () => `<div class="nums"><span><b>${sim.pct(me).toFixed(1)}%</b>שטח</span><span><b>${me.kills}</b>פסילות</span><span><b>${me.beads}</b>טיפות</span></div>`;
function modal(html, on) { $('card').innerHTML = html; show('modal'); for (const k in on) $(k).onclick = () => { sfx('tap'); on[k](); }; }
function bank(extra = 0) { save.beads += me.beads + extra; me.beads = 0; if (level.free) save.best = Math.max(save.best, +sim.pct(me).toFixed(1)); store(); }
const goHome = () => { begin(LEVELS[save.level], false); menu(); };
function lose(late) {
  mode = 'end'; tip(''); const can = lives > 0 && !late, rec = level.free && sim.pct(me) > save.best && !can;
  modal(`<h2>${rec ? 'שיא חדש!' : late ? 'נגמר הזמן' : 'נמעכתם'}</h2><p>${me.why}</p>${nums()}${can ? `<button class="felt go" id="mrev">ממשיכים מאותו מקום (${lives})</button>` : ''}<button class="felt ${can ? 'alt' : 'go'}" id="mre">שוב מההתחלה</button><button class="felt gold" id="mho">לתפריט</button>`, {
    ...(can && { mrev() { lives--; sim.revive(me); over = 0; mode = 'play'; show('modal', false); pop('ממשיכים!'); } }), mre() { bank(); begin(level, true); }, mho() { bank(); goHome(); } });
}
function win() {
  mode = 'end'; sfx('win'); buzz([30, 40, 30, 40, 80]); const i = level.num != null && !level.daily ? level.num : -1, n = level.free ? 3 : starsFor(), first = level.daily && save.daily !== level.daily, prize = first ? 100 : level.daily ? 15 : 20 + n * 10 + level.world * 5, single = i < 0, last = i === LEVELS.length - 1;
  for (let k = 0; k < 5; k++) burst(me.x + Math.random() * 14 - 7, me.z + Math.random() * 14 - 7, CHARS.map(c => c.a), 26, 11);
  const v = nums(); if (i >= 0) { save.stars[i] = Math.max(save.stars[i] || 0, n); if (!last) save.level = i + 1; } if (first) save.daily = level.daily; bank(prize);
  modal(`<div class="stars">${starRow(n)}</div><h2>${level.goal.type === 'area' ? 'המגש שלכם!' : 'המשימה הושלמה!'}</h2><p>${level.name} · בונוס ${prize} טיפות</p>${v}${last || single ? '' : '<button class="felt go" id="mnx">לזירה הבאה</button>'}<button class="felt alt" id="mre">לשחק שוב</button><button class="felt gold" id="mho">לתפריט</button>`, { ...(!last && !single && { mnx: () => begin(LEVELS[i + 1], true) }), mre: () => begin(level, true), mho: goHome });
}
function pause() { if (mode !== 'play' || over) return; mode = 'pause'; modal(`<h2>הפסקה</h2>${nums()}<button class="felt go" id="mgo">ממשיכים</button><button class="felt alt" id="mre">מההתחלה</button><button class="felt gold" id="mho">לתפריט</button>`, { mgo() { mode = 'play'; show('modal', false); }, mre() { bank(); begin(level, true); }, mho() { bank(); goHome(); } }); }

// ---------- menus ----------
function menu() {
  const i = save.level, L = LEVELS[i]; $('wallet').textContent = $('wallet2').textContent = save.beads; $('lworld').textContent = WORLDS[L.world].name; $('lname').textContent = `${i + 1}. ${L.name}`; $('lgoal').textContent = goalText(L.goal); $('bday').textContent = save.daily === daily().daily ? 'יומי: הושלם' : 'אתגר יומי'; $('lstars').innerHTML = starRow(save.stars[i] || 0);
  $('prev').disabled = i === 0; $('next').disabled = i === LEVELS.length - 1; $('bfree').textContent = save.best ? `חופשי ${save.best}%` : 'חופשי'; $('bmusic').classList.toggle('off', !save.music); $('bfx').classList.toggle('off', !save.fx);
}
function shop() { $('grid').innerHTML = CHARS.map(c => { const sel = save.hero === c.id; return `<button class="felt ${sel ? 'sel' : ''}" data-c="${c.id}" aria-pressed="${sel}"><img src="portraits/${c.id}.jpg" alt="" loading="lazy"><span>${c.name}</span></button>`; }).join(''); $('wallet2').textContent = save.beads; }
$('grid').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; sfx('bead', 2); save.hero = b.dataset.c; store(); const y = $('grid').scrollTop; shop(); $('grid').scrollTop = y; };
const click = (id, f) => { $(id).onclick = () => { unlock(); sfx('tap'); f(); }; };
click('play', () => begin(LEVELS[save.level], true)); click('bfree', () => begin(FREE, true)); click('bpause', pause);
function map() {
  $('worlds').innerHTML = WORLDS.map((w, k) => { const ls = LEVELS.filter(l => l.world === k), got = ls.reduce((n, l) => n + (save.stars[l.num] || 0), 0);
    return `<section style="--w:${ls[0].cloth};--v:${ls[0].table}"><h3>${w.name}<span>${got}/15</span></h3><p>${w.hint}</p><div>${ls.map(l => `<button class="felt ${l.num === save.level ? 'sel' : ''}" data-l="${l.num}" aria-label="${l.name}"><b>${l.num + 1}</b><span class="stars">${starRow(save.stars[l.num] || 0)}</span></button>`).join('')}</div></section>`; }).join('');
}
$('worlds').onclick = e => { const b = e.target.closest('[data-l]'); if (!b || b.disabled) return; sfx('tap'); save.level = +b.dataset.l; store(); show('map', false); goHome(); };
click('bmap', () => { map(); show('map'); $('worlds').querySelector('.sel')?.scrollIntoView({ block: 'center' }); }); click('mback', () => show('map', false)); click('bday', () => begin(daily(), true));
click('bshop', () => { shop(); show('shop'); }); click('bback', () => { show('shop', false); goHome(); });
click('prev', () => { save.level--; store(); goHome(); }); click('next', () => { save.level++; store(); goHome(); });
click('bmusic', () => { save.music = !save.music; setAudio(save); store(); menu(); }); click('bfx', () => { save.fx = !save.fx; setAudio(save); store(); menu(); });

// ---------- installing on the phone, and the Android back button ----------
const inApp = /ShtihonApp/.test(navigator.userAgent), standalone = inApp || navigator.standalone || matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches, hosted = /claude/.test(location.hostname);
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); let offer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; if (!standalone) show('binst'); });
if (!standalone && !hosted && ios) show('binst');
click('binst', async () => {
  if (offer) { offer.prompt(); const r = await offer.userChoice; if (r.outcome === 'accepted') show('binst', false); offer = null; return; }
  modal(`<h2>שטיחון במסך הבית</h2><ol class="steps"><li>פותחים את העמוד הזה ב־Safari</li><li>לוחצים על שיתוף <svg viewBox="0 0 24 24"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg></li><li>בוחרים <strong>הוספה למסך הבית</strong></li></ol><p>המשחק ייפתח במסך מלא, גם בלי אינטרנט.</p><button class="felt go" id="mok">הבנתי</button>`, { mok: () => show('modal', false) });
});
self.shtihonBack = () => {                                // true = handled inside the game
  if (!$('shop').hidden) { $('bback').click(); return true; } if (!$('map').hidden) { show('map', false); return true; }
  if (mode === 'play') { pause(); return true; } if (mode === 'pause' || mode === 'end') { if (mode === 'pause' || over <= 0) { $('mho')?.click(); } return true; } return false;
};
if (navigator.storage?.persist && standalone) navigator.storage.persist().catch(() => {});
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
    const a = acts[i]; a.g.visible = a.s.visible = p.alive; threads[i].update(p); threads[i].slices(p); if (!p.alive) { a.el.style.opacity = 0; soap[i].visible = false; return; }
    if (a.gen !== p.gen) { a.gen = p.gen; a.k = 0; } a.k = Math.min(1, a.k + dt * 3);
    const c = sim.idx(p.x, p.z), ty = c >= 0 && sim.own[c] ? H : 0; a.y += (ty - a.y) * Math.min(1, dt * 16);
    const ice = sim.freezeT > 0 && sim.freezeBy !== p.id, run = !p.idle && !ice && mode !== 'pause', w = t * 11 + i * 2, hop = run ? Math.abs(Math.sin(w)) : .15 + .15 * Math.sin(t * 2.4 + i), sq = run ? Math.sin(w * 2 - .6) * .07 : Math.sin(t * 2.4 + i) * .03;
    a.turn += (angDiff(a.pa, p.a) / Math.max(dt, .001) * .05 - a.turn) * Math.min(1, dt * 9); a.pa = p.a;
    const k = 1.22 * (1 + 1.7 * (1 - a.k) * a.k) * a.k * (p === me && mode !== 'home' ? 1.08 : 1);
    a.g.position.set(p.x, a.y + hop * .34, p.z); a.g.scale.set(k * (1 - sq), k * (1 + sq), k * (1 - sq)); a.g.rotation.set(0, p.idle ? Math.sin(t * .8) * .35 : Math.PI / 2 - p.a, 0, 'YXZ'); a.g.rotation.z = Math.max(-.35, Math.min(.35, a.turn));
    a.mat.emissive.set(ice ? '#2b7fb8' : p.shield > 0 ? '#8a5a00' : p.safe > 0 && mode === 'play' && Math.sin(t * 16) > 0 ? '#3a3a3a' : '#000'); a.s.position.set(p.x, a.y + .06, p.z);
    soap[i].visible = p.hidden > 0 && (p.hidden > 1.2 || Math.sin(t * 24) > 0); if (soap[i].visible) { soap[i].position.set(p.x, a.y + 1.7 + hop * .34, p.z); soap[i].material.uniforms.t.value = t; }
    if (a.c.id === 'uchmanit') { const fear = p.mood === 'flee' || (p === me && sim.players.some(q => q.mood === 'hunt' && q.target === 1 && q.alive)); a.puff = (a.puff || 0) + ((fear ? 1 : 0) - (a.puff || 0)) * Math.min(1, dt * 9); a.g.scale.multiplyScalar(1 + .32 * a.puff); }   // the blueberry puffs up when it is scared
    if (p === top && mode !== 'home') { bow.visible = true; bow.position.set(p.x, a.y + hop * .34 + 2.95 * k, p.z); bow.rotation.set(0, a.g.rotation.y, 0); bow.scale.setScalar(1.25); }
    if (mode !== 'home') { v3.set(p.x, a.y + 4.1 + (p === top ? .5 : 0), p.z).project(cam); a.el.style.opacity = v3.z < 1 && Math.abs(v3.x) < 1.2 && Math.abs(v3.y) < 1.1 ? 1 : 0; a.el.style.transform = `translate(${((v3.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v3.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-50%)`; }
  });
  sim.players.forEach((p, i) => {
    const a = acts[i], k = cones[i]; a.moodT -= dt; a.mood.style.opacity = a.moodT > 0 && p.alive ? 1 : 0; k.visible = mode !== 'home' && p.bot && p.alive && sim.freezeT <= 0; if (!k.visible) return;
    a.look = (a.look || 0) + ((p.look || 0) - (a.look || 0)) * Math.min(1, dt * 7); a.g.rotation.y -= a.look * .7;
    const u = k.material.uniforms, on = p.mood === 'hunt' && p.target === 1; k.position.set(p.x, a.y + .08, p.z); k.rotation.y = -(p.a + a.look); u.f.value = sim.fov(p); u.r.value = sim.range(p); u.c.value.set(on ? '#ff4a4a' : p.mood === 'flee' ? '#ffc83d' : '#ffffff'); u.k.value += ((on ? .55 : p.mood === 'flee' ? .3 : .2) - u.k.value) * Math.min(1, dt * 6);
  }); for (let i = sim.players.length; i < MAX; i++) cones[i].visible = false; if (mode === 'home') cones.forEach(k => { k.visible = false; });
  sim.rollers.forEach((o, i) => { const m = rollM[i * 2], b = rollM[i * 2 + 1], v = Math.atan2(o.x1 - o.x0, o.z1 - o.z0), y = (sim.own[sim.idx(o.x, o.z)] ? H : 0); m.position.set(o.x, o.r + y, o.z); m.rotation.y = v; m.rotation.x = Math.hypot(o.x - o.x0, o.z - o.z0) / o.r; b.position.set(o.x, y + .05, o.z); });
  for (let i = sim.players.length; i < MAX; i++) soap[i].visible = false;
  if (sim.octo) {
    const o = sim.octo, calmed = o.hits >= o.n, b = 1 + .03 * Math.sin(t * 2), jolt = o.rest > 3.6 ? Math.sin(t * 40) * .12 : 0; octoG.position.set(o.x, 0, o.z); const nap = octoG.userData.n = (octoG.userData.n || 0) + ((o.rest > 0 ? 1 : 0) - (octoG.userData.n || 0)) * Math.min(1, dt * 4); octoM.scale.set(1.5 * (2 - b) * (1 + .08 * nap), 1.5 * b * (1 - .2 * nap), 1.5 * (2 - b) * (1 + .08 * nap)); octoM.rotation.y = Math.atan2(camAt.x - o.x, camAt.z - o.z) * .5 + jolt;
    arms.forEach((m, k) => { m.rotation.y = -(o.a + k * Math.PI * 2 / o.arms); m.scale.set((calmed ? 3.4 : o.len) / 10, 1, 1 + .25 * Math.sin(t * 2.4 + k)); });
  }
  if (sim.moth) { const m = sim.moth, gone = sim.goal.type === 'moth' && m.hits >= m.hp, fl = Math.sin(t * (m.stun > 0 ? 38 : 17)); mothG.visible = mothS.visible = !gone; mothG.position.set(m.x, (m.eat > 0 ? 1 : 2.2) + .3 * Math.sin(t * 3), m.z); mothG.rotation.y = Math.PI / 2 - m.a; wings[0].rotation.z = -.15 - fl * .6; wings[1].rotation.z = .15 + fl * .6; mothS.position.set(m.x, .6, m.z); }
  U.sec.value = mode === 'pause' ? U.sec.value : (U.sec.value + dt) % 3600; U.eye.value.set(camAt.x, camAt.z); air.material.uniforms.t.value = t; air.material.uniforms.o.value.set(camAt.x, 0, camAt.z); air.material.uniforms.px.value = dpr * innerHeight / 844 * .8;
  for (let i = 0; i < PN; i++) { const q = pf[i]; if (q.l > 0) { q.l -= dt; q.vy -= 24 * dt; q.x += q.vx * dt; q.y = Math.max(.2, q.y + q.vy * dt); q.z += q.vz * dt; } tmp.position.set(q.x || 0, q.y || 0, q.z || 0); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(q.l > 0 ? q.s * Math.min(1, q.l * 3) : 0); tmp.updateMatrix(); puffs.setMatrixAt(i, tmp.matrix); } puffs.instanceMatrix.needsUpdate = true;
  beadM.count = Math.min(24, sim.beads.length); sim.beads.slice(0, 24).forEach((b, i) => { tmp.position.set(b.x, 1.1 + .2 * Math.sin(t * 3 + b.k * 9), b.z); tmp.rotation.set(0, t * 2 + b.k * 6, 0); tmp.scale.setScalar(1.25); tmp.updateMatrix(); beadM.setMatrixAt(i, tmp.matrix); }); beadM.instanceMatrix.needsUpdate = true;
  while (powM.length < sim.powers.length) { const m = new THREE.Mesh(geo.p_shield, felt); powM.push(m); powGroup.add(m); } powM.forEach((m, i) => { const w = sim.powers[i]; m.visible = !!w; if (w) { m.geometry = geo['p_' + w.type]; m.position.set(w.x, .8 + .25 * Math.sin(t * 2.5 + i), w.z); m.rotation.y = Math.sin(t * 1.6) * .7; m.scale.setScalar(1.55); } });
  // camera
  const home = mode === 'home', tall = innerHeight > innerWidth, d = home ? (tall ? 15 : 17) : (tall ? 31 : 27) + Math.min(13, Math.sqrt(sim.pct(me)) * 1.7), pitch = home ? .5 : .98, f = camSnap ? 1 : Math.min(1, dt * 6);
  look.set(me.x - (home && !tall ? -4.5 : 0), home ? (tall ? .5 : 1.2) : .5, me.z); camAt.lerp(look, f); const D = cam.userData.d = camSnap ? d : cam.userData.d + (d - cam.userData.d) * Math.min(1, dt * 2); camSnap = false;
  cam.position.set(camAt.x, camAt.y + Math.sin(pitch) * D, camAt.z + Math.cos(pitch) * D); cam.lookAt(camAt); cam.updateMatrixWorld(); 
  U.now.value = Math.round(sim.t / TICK) & 65535;
}
function hud() {
  const p = sim.pct(me); const g = sim.progress(), show1 = { area: `${p.toFixed(1)}%${level.free ? '' : ` מתוך ${g.need}%`}`, hunt: `נפסלו ${g.now} מתוך ${g.need}`, loop: `לולאה ${g.now.toFixed(1)}% מתוך ${g.need}%`, beads: `טיפות ${g.now} מתוך ${g.need}`, survive: `עוד ${Math.ceil(g.need - g.now)} שניות`, moth: `הזבוב ${g.now} מתוך ${g.need}`, octo: `הקפות ${g.now} מתוך ${g.need}` }[sim.goal.type];
  $('pct').textContent = show1; $('fill').style.width = Math.min(100, 100 * g.now / g.need) + '%'; $('clock').hidden = g.left == null; if (g.left != null) { $('clock').textContent = clock(g.left); $('clock').classList.toggle('hot', g.left < 15); } $('got').textContent = me.beads;
  const o = sim.players.filter(q => q.alive || q === me).sort((a, b) => b.count - a.count), top = o.slice(0, 3); if (!top.includes(me)) top[2] = me;
  $('rank').innerHTML = top.map(q => `<div class="${q === me ? 'me' : ''}"><i style="background:${tint(chars[q.id - 1])}"></i><span>${acts[q.id - 1].name}</span>${sim.pct(q).toFixed(0)}%</div>`).join('');
  $('eff').innerHTML = [[me.shield, 'קליפה'], [me.boost, 'צ׳ילי'], [me.hidden, 'בועה'], [sim.freezeBy === 1 ? sim.freezeT : 0, 'קיפאון']].filter(e => e[0] > 0).map(e => `<span>${e[1]} ${Math.ceil(e[0])}</span>`).join('');
}
function frame(ms) {
  requestAnimationFrame(frame); const t = ms / 1000, dt = Math.min(.05, t - last || 0); const raw = t - last; last = t; if (!$('shop').hidden || !$('map').hidden) return;
  if (raw > .024 && raw < .2) slow++; if (++frames >= 120) { if (slow > 80 && dpr > 1.1) { dpr = Math.max(1, dpr - .3); resize(); } slow = frames = 0; }   // slower phones draw fewer pixels
  if (mode === 'play' || mode === 'home' || mode === 'end') { acc += dt; while (acc >= 1 / 90) { acc -= 1 / 90; sim.step(1 / 90); } for (const e of sim.events) handle(e); sim.events.length = 0; }
  if (tipT > 0 && (tipT -= dt) <= 0) tip('');
  if (mode === 'play') { if (over > 0 && (over -= dt) <= 0) lose(); else { const g = sim.progress(); if (g.won) win(); else if (g.lost && !over) { me.why = 'הזמן נגמר'; sfx('die'); lose(true); } } if ((hudT -= dt) < 0) { hudT = .15; hud(); } }
  syncGrid(); view(dt, t); renderer.render(scene, cam);
}

// ---------- load ----------
const failed = () => { $('ltext').textContent = 'הטעינה נכשלה. בדקו את החיבור ורעננו.'; };
$('lbar').style.width = '35%';
import('./models/shtihon.js').then(m => {
  $('lbar').style.width = '85%'; const s = atob(m.data), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i);
  for (const name in m.index) {
    const [n, k, sc, op, on, oc, oi] = m.index[name], g = geo[name] = new THREE.BufferGeometry(), P = new Int16Array(b.buffer, op, n * 3), C = new Uint8Array(b.buffer, oc, n * 3), p = new Float32Array(n * 3), c = new Uint16Array(n * 3);
    for (let i = 0; i < n * 3; i++) { p[i] = P[i] * sc; c[i] = C[i] * C[i] * 65535 / 65025; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(new Int8Array(b.buffer, on, n * 3), v => v / 127), 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.buffer, oi, k), 1));
  }
  bow.geometry = geo.bow; beadM.geometry = geo.drop; mothG.add(new THREE.Mesh(geo.moth, felt)); for (const sx of [-1, 1]) { const w = new THREE.Mesh(geo.mothwing, felt), h = new THREE.Group(); w.scale.x = sx; h.position.set(sx * .3, 1.15, 0); h.add(w); mothG.add(h); wings.push(h); } mothG.scale.setScalar(1.35); mothS = blob(); mothS.scale.setScalar(1.3); scene.add(mothS);
  octoM = new THREE.Mesh(geo.octo, felt); octoG.add(octoM); for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(geo.arm, felt); arms.push(m); octoG.add(m); } octoS = blob(); octoS.scale.setScalar(3); octoS.position.y = .05; octoG.add(octoS);
  setAudio(save); if (!LEVELS[save.level]) save.level = 0; begin(LEVELS[save.level], false); menu(); requestAnimationFrame(frame); show('load', false);
}).catch(e => { console.error(e); failed(); });
if (location.hostname === 'localhost') self.dbg = { threads, get sim() { return sim; }, get me() { return me; }, get mode() { return mode; }, begin, LEVELS, daily, renderer, save };
if ('serviceWorker' in navigator && !hosted && !inApp) navigator.serviceWorker.register('sw.js').catch(() => {});
