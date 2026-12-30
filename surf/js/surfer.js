import * as THREE from '../lib/three.module.min.js';
import H from './human.js';
// Skinned human with a procedural surf stance. Group frame: +x nose of the board, +y up off the deck, -z the wave (goofy stance, facing it).
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), dec = (s, T) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return new T(a.buffer); };
const mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const NOISE = /* glsl */`float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));} float nn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 bump(vec3 N,vec3 P,float h){ vec3 a=dFdx(P),b=dFdy(P),r1=cross(b,N),r2=cross(N,a); float d=dot(a,r1); vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2); return normalize(abs(d)*N-g); }`;
// 5'10" x 18 7/8" x 2 5/16" performance shortboard: squash tail, single-to-double concave, exposed 2x2 twill carbon under gloss resin
const L = 1.778, HW = .2397, TH = .0294;
const half = t => HW * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t + .03 * (1 - t * t)), t > 0 ? 2.05 : 3.0)), t > 0 ? .78 : .50), rock = t => .132 * Math.pow(Math.max(t, 0), 2.8) + .062 * Math.pow(Math.max(-t, 0), 2.2);
function decals() {
  const W = 4096, H2 = 512, c = document.createElement('canvas'); c.width = W; c.height = H2; const x = c.getContext('2d'), S = 1024 / (L / 2);              // S: pixels per metre along the board
  const word = (t, px, py, size, col, w = 700, f = 'Karantina, Impact, sans-serif', al = 'center') => { x.font = `${w} ${size}px ${f}`; x.fillStyle = col; x.textAlign = al; x.textBaseline = 'middle'; x.fillText(t, px, py); };
  const mark = (px, py, r, col) => { x.save(); x.translate(px, py); x.strokeStyle = x.fillStyle = col; x.lineWidth = r * .16; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); x.beginPath(); x.moveTo(-r * .72, r * .34); x.bezierCurveTo(-r * .5, -r * .75, r * .62, -r * .85, r * .60, -r * .02); x.bezierCurveTo(r * .52, -r * .38, r * .02, -r * .34, r * .02, r * .06); x.bezierCurveTo(r * .04, r * .28, r * .34, r * .36, r * .72, r * .34); x.closePath(); x.fill(); x.restore(); };
  for (const [o, deck] of [[0, 1], [2048, 0]]) { x.save(); if (deck) { x.translate(0, H2); x.scale(1, -1); } const cy = 256;
    x.fillStyle = 'rgba(246,243,234,.96)'; x.fillRect(o, cy - 2.5, 2048, 5);                                                                                      // stringer pinline
    if (deck) {
      word('HAVIT', o + 1290, cy - 78, 150, '#f6f3ea'); mark(o + 1545, cy, 62, '#ff5a36'); word('CARBON SERIES', o + 1290, cy + 62, 44, '#ff5a36', 700, 'Assistant, Arial, sans-serif');
      word("5'10  ×  18 7/8  ×  2 5/16     27.4 L", o + 1010, cy + 32, 25, '#d8d4c8', 500, 'Assistant, Arial, sans-serif'); word('SHAPED FOR HOLLOW REEF  ·  EPS / 2×2 TWILL', o + 1010, cy - 34, 19, '#9a978e', 500, 'Assistant, Arial, sans-serif');
      x.fillStyle = '#15181a'; for (const [a, w, h] of [[70, 120, 300], [198, 92, 290], [298, 84, 270]]) { x.beginPath(); x.roundRect(o + a, cy - h / 2, w, h, 12); x.fill(); }                             // three-piece traction pad
      x.fillStyle = '#23282b'; for (let i = 0; i < 24; i++) for (let j = 0; j < 22; j++) if (![9, 10, 17, 18].includes(i)) x.fillRect(o + 80 + i * 12.4, cy - 128 + j * 11.8, 7, 7); word('HAVIT', o + 130, cy, 40, '#ff5a36');
      x.globalAlpha = .13; for (let i = 0; i < 1500; i++) { const a = 420 + Math.random() * 720, r = 1.5 + Math.random() * 5; x.fillStyle = Math.random() < .5 ? '#fff' : '#dcd6c6'; x.beginPath(); x.ellipse(o + a, cy + (Math.random() - .5) * 330, r * 1.5, r * .8, Math.random() * 3, 0, 7); x.fill(); } x.globalAlpha = 1;   // wax
    } else { word('HAVIT', o + 1180, cy - 8, 330, '#f6f3ea'); word('CARBON', o + 740, cy - 74, 82, '#ff5a36'); word('חבית', o + 740, cy + 74, 96, '#f6f3ea'); mark(o + 1620, cy, 92, '#ff5a36'); }
    x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
export const carbon = (o, tag) => { const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .42, metalness: 0, clearcoat: 1, clearcoatRoughness: .035, side: THREE.DoubleSide, ...o }); m.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR; ${NOISE}
    // 2x2 twill: x = which tow is on top, y = height across that tow
    vec2 twill(vec2 p){ vec2 i=floor(p),f=fract(p)-.5; float k=mod(i.x+i.y,4.); float up=step(k,1.5); return vec2(up,1.-4.*pow(up>.5?f.y:f.x,2.)); }`)
  .replace('#include <map_fragment>', `vec4 dc=vec4(0.);
    #ifdef USE_MAP
      dc=texture2D(map,vMapUv);
    #endif
    vec2 tw=${tag ? 'vR.xy' : 'vR.xz'}/.0052; tw=mat2(.7071,.7071,-.7071,.7071)*tw; vec2 wv=twill(tw); float fade=clamp(1.35-max(fwidth(tw.x),fwidth(tw.y))*1.5,0.,1.);
    float wax=0.; diffuseColor.rgb=mix(vec3(.0135,.0145,.016),dc.rgb,dc.a);`)
  .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.36,.55,dc.a);')
  .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nradiance*=.30; clearcoatRadiance*=.42;')
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    { vec3 vd=normalize(vViewPosition); vec3 t1=normalize(dFdx(vViewPosition)*dFdy(tw.y)-dFdy(vViewPosition)*dFdx(tw.y)), t2=normalize(dFdy(vViewPosition)*dFdx(tw.x)-dFdx(vViewPosition)*dFdy(tw.x)); float a1=dot(vd,t1),a2=dot(vd,t2); vec3 up=normalize((viewMatrix*vec4(.35,.8,.45,0.)).xyz), hv=normalize(up+vd); float s1=pow(sqrt(max(0.,1.-pow(dot(hv,t1),2.))),26.), s2=pow(sqrt(max(0.,1.-pow(dot(hv,t2),2.))),26.);
      float an=mix(mix(s2,s1,.5),mix(s2,s1,wv.x)*(.35+.75*wv.y),fade); diffuseColor.rgb+=(1.-dc.a)*vec3(.105,.112,.12)*an; }`);
}; return m; };
function boardMesh() {
  const NX = 96, NR = 36, P = [], UVs = [], I = [];
  for (let i = 0; i <= NX; i++) { const t = -Math.cos(i / NX * Math.PI), w = half(t) + .0012, th = TH * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 3.4)), .72) + .0016;
    for (let j = 0; j <= NR; j++) { const a = j / NR * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), z = Math.sign(c) * Math.pow(Math.abs(c), .70) * w, k = z / w; let y = s > 0 ? Math.pow(s, .92) * th * 1.12 : -Math.pow(-s, .55) * th * .86;
      if (s < 0) y += .0042 * (1 - k * k) * (1 - t * t) - .0028 * Math.exp(-k * k * 40) * Math.max(0, -t + .1); P.push(t * L / 2, y + rock(t), z); UVs.push((t + 1) / 4 + (s >= 0 ? 0 : .5), z / .5 + .5); } }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NR; j++) { const o = i * (NR + 1) + j, n = o + NR + 1, d = [o, n, o + 1, o + 1, n, n + 1]; I.push(...d); }
  // the seam column carries deck and hull uv at once: split it
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UVs, 2)); g.setIndex(I); g.computeVertexNormals(); const gg = g.toNonIndexed(), uv = gg.attributes.uv;
  for (let i = 0; i < uv.count; i += 3) { let lo = 9, hi = -9; for (let k = 0; k < 3; k++) { lo = Math.min(lo, uv.getX(i + k)); hi = Math.max(hi, uv.getX(i + k)); } if (hi - lo > .3) for (let k = 0; k < 3; k++) if (uv.getX(i + k) < .5) uv.setX(i + k, uv.getX(i + k) + .5); }
  const b = new THREE.Group(); b.add(new THREE.Mesh(gg, carbon({ map: decals() }, 0)));
  // thruster set: raked, foiled, carbon at the base
  const fin = (hgt, base) => { const N = 14, M = 10, p = [], ix = []; for (let i = 0; i <= N; i++) { const v = i / N, le = -base * .02 - hgt * .98 * Math.pow(v, 1.7) * .62, ch = base * Math.pow(1 - Math.pow(v, 2.1), .62) + .001, thk = .0042 * (1 - v * .75); for (let k = 0; k <= M * 2; k++) { const s = k <= M ? 1 : -1, u = k <= M ? k / M : 2 - k / M, yy = Math.sqrt(u) * (1 - u) * 2.6 * thk; p.push(le - u * ch, -v * hgt, s * yy); } } const w = M * 2 + 1; for (let i = 0; i < N; i++) for (let k = 0; k < M * 2; k++) { const o = i * w + k; ix.push(o, o + 1, o + w, o + 1, o + w + 1, o + w); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setIndex(ix); q.computeVertexNormals(); return q; };
  const fm = carbon({ roughness: .3 }, 1), sg = fin(.114, .112), cg = fin(.110, .108); for (const [px, pz, gm, toe, cant] of [[-.555, .128, sg, -.055, .10], [-.555, -.128, sg, .055, -.10], [-.70, 0, cg, 0, 0]]) { const f = new THREE.Mesh(gm, fm); f.position.set(px, rock(px / L * 2) - .016, pz); f.rotation.set(-cant, toe, 0); b.add(f); }
  return b;
}
function chest() { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.textAlign = 'center'; x.fillStyle = '#f6f3ea'; x.font = '700 150px Karantina, Impact, sans-serif'; x.fillText('HAVIT', 256, 128); x.font = '700 74px Karantina, Impact, sans-serif'; x.fillStyle = '#ff5a36'; x.fillText('חבית', 256, 214); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
export class Surfer {
  constructor(atlas) {
    this.g = new THREE.Group(); this.board = boardMesh(); this.g.add(this.board);
    const g = new THREE.BufferGeometry(), q = dec(H.pos, Uint16Array), P = new Float32Array(H.n * 3); for (let i = 0; i < P.length; i++) P[i] = H.lo[i % 3] + q[i] / 65535 * (H.hi[i % 3] - H.lo[i % 3]);
    const nn = dec(H.nor, Int8Array), N = new Float32Array(H.n * 3), T = new Float32Array(H.n); for (let i = 0; i < H.n; i++) { for (let k = 0; k < 3; k++) N[i * 3 + k] = nn[i * 4 + k] / 127; T[i] = nn[i * 4 + 3] / 127 * 255; }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(dec(H.uv, Uint16Array), 2, true)); g.setAttribute('aTag', new THREE.BufferAttribute(T, 1));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(dec(H.si, Uint8Array), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(dec(H.sw, Uint8Array), 4, true)); g.setIndex(new THREE.BufferAttribute(dec(H.idx, Uint16Array), 1));
    atlas.colorSpace = THREE.SRGBColorSpace; atlas.flipY = false; atlas.needsUpdate = true; const wet = this.wet = { value: 1 }, cut = this.cut = { value: 0 }, full = this.full = { value: 0 }, logo = { value: chest() };
    const mat = new THREE.MeshStandardMaterial({ map: atlas, roughness: 1, side: THREE.DoubleSide, alphaToCoverage: true });
    mat.onBeforeCompile = s => { s.uniforms.tLogo = logo; s.uniforms.uCut = this.cut; s.uniforms.uFull = this.full;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTag; uniform float uFull; varying float vTag; varying vec3 vRest,vRN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTag=aTag; vRest=position; vRN=normal; if(aTag>=90.&&aTag<150.) transformed-=normal*(.0075+(aTag-120.)*.00075); if(uFull>1.5&&aTag>=30.&&aTag<90.&&abs(position.x)<.21) transformed+=normal*.0;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tLogo; uniform float uCut,uFull; varying float vTag; varying vec3 vRest,vRN; ${NOISE}`)
        .replace('#include <map_fragment>', `vec4 tx=texture2D(map,vMapUv); vec3 cc=tx.rgb; float rgh=.45,hgt=0.,tag=vTag; vec3 r=vRest; float ax=abs(r.x);
          float col=1.537-.34*(r.z-.046); if(tag>=30.&&tag<90.&&r.y>col&&ax<.15){ discard; }      // low crew neck, clean edge
          bool sleeve=false; float wr=dot(vec3(ax,r.y,r.z)-vec3(.518,1.093,.214),vec3(.504,-.482,.717))+.012; if(uFull>.5&&tag<30.&&(r.y<col-.035||ax>=.15)&&(wr<0.||r.y<.85)){ tag=60.; sleeve=true; }      // cold water: a full suit and boots
          float hl=1.722+.012*nn(vec3(r.x*90.,2.,r.z*20.))-.9*max(ax-.045,0.)-1.1*max(.10-r.z,0.)*step(r.z,.10); hl+=.020*(nn(vec3(r.x*240.,r.y*22.,r.z*150.))-.5)+.010*(nn(r*60.)-.5); hl=max(hl,1.60+.012*nn(r*70.)+.02*nn(vec3(r.x*220.,r.y*20.,r.z*220.)));            // hairline: forehead, temples, nape
          if(tag<30.){ float dr=nn(r*vec3(60.,34.,60.)); cc*=.93+.14*nn(r*9.); float scalp=smoothstep(-.004,.010,r.y-hl); cc=mix(cc,vec3(.022,.014,.009)*(.6+.8*nn(r*vec3(300.,60.,300.))),scalp); rgh=mix(.50,.31,smoothstep(.40,.85,dr)); hgt=(nn(r*420.)*.00022+nn(r*900.)*.00014); float br=smoothstep(1.52,1.60,r.y)*(1.-smoothstep(1.60,1.70,r.y))*smoothstep(.09,.15,r.z); cc*=1.-.18*br*nn(r*600.);
            // reef cuts: thin parallel scrapes on the parts that hit first
            if(uCut>.01){ vec3 cq=vec3(r.x*1.3+r.z,r.y,r.z-r.x)*vec3(26.,7.,26.); float zn=smoothstep(.50,.62,nn(r*vec3(9.,5.,9.)+3.)), ln=smoothstep(.62,.74,nn(cq*vec3(6.,1.,6.))*.7+nn(cq*vec3(13.,1.5,13.))*.3); float k=zn*ln*step(.05,ax)*(1.-smoothstep(1.44,1.52,r.y)*.6)*uCut; cc=mix(cc,vec3(.23,.018,.012),min(k*1.3,.9)); cc=mix(cc,cc*vec3(1.05,.62,.56),zn*uCut*.55); } }
          else if(tag<90.){ // spring suit: black neoprene, charcoal side panels, coral piping, flat-lock seams
            float knit=nn(r*900.)*.5+nn(r*380.)*.5; vec3 blk=vec3(.0125,.0135,.0155), grey=vec3(.040,.046,.052), cor=vec3(.86,.105,.036); if(uFull>2.5&&r.y>.955){ blk=vec3(.60,.075,.022); grey=vec3(.42,.045,.015); cor=vec3(.62,.60,.50); }
            float side=smoothstep(-.02,.02,ax-(.118+.10*pow(abs(r.y-1.13),1.35)*2.2)); float arm=smoothstep(.225,.235,ax); side*=1.-arm; float d1=abs(ax-(.118+.22*pow(abs(r.y-1.13),1.35))); cc=mix(blk,grey,side); float pipe=(1.-smoothstep(.0032,.0045,d1))*(1.-arm); cc=mix(cc,cor,pipe);
            float yoke=abs(r.y-(1.375-.25*ax)); cc=mix(cc,grey,smoothstep(0.,mix(.004,.075,step(0.,vRN.z)),r.y-(1.375-.25*ax))*(1.-arm)); float seam=1.-smoothstep(.0008,.0022,min(yoke+step(0.,vRN.z),abs(d1-.0062))); hgt-=seam*.0009;
            float cuff=(1.-smoothstep(.0,.006,uFull>.5?abs(wr+.008):abs(ax-.335)))*arm; cc=mix(cc,cor,cuff); if(uFull>.5){ float boot=1.-smoothstep(.150,.153,r.y); cc=mix(cc,vec3(.016,.017,.019),boot); cc=mix(cc,cor,(1.-smoothstep(.0,.003,abs(r.y-.153)))*.8); float kn=length(vec2((r.y-.50)/.105,(ax-.15)/.062)); float pad=(1.-smoothstep(.97,1.0,kn))*step(.02,vRN.z); cc=mix(cc,grey*.8,pad); hgt+=pad*.0016*step(.5,fract(r.y*46.)); }
            float hb=smoothstep(.988,.994,r.y)*(1.-smoothstep(1.168,1.174,r.y))*step(ax,.21)*step(1.5,uFull); if(hb>.0){ float ed=min(abs(r.y-1.0),abs(r.y-1.163)); vec3 hc=mix(vec3(.02,.022,.025),vec3(.075,.082,.088),smoothstep(.018,.021,ed)*step(.09,ax)); hc=mix(hc,cor,(1.-smoothstep(.0,.0035,abs(ed-.014)))*.9); float web=step(abs(r.y-1.082),.024)*step(0.,vRN.z); hc=mix(hc,vec3(.012)*(1.+1.6*step(.5,fract(r.x*330.))),web); cc=mix(cc,hc,hb); hgt+=hb*.004; }
            if(vRN.z>.2){ vec2 lu=vec2((r.x+.095)/.19,(r.y-1.245)/.095); if(lu.x>0.&&lu.x<1.&&lu.y>0.&&lu.y<1.){ vec4 lg=texture2D(tLogo,lu); cc=mix(cc,lg.rgb,lg.a*.92); } }
            float fold=nn(r*vec3(13.,46.,13.)+nn(r*7.)*2.2); if(sleeve) fold*=.55+.9*(1.-smoothstep(.0,.09,min(abs(r.y-.52),abs(ax-.40)+step(ax,.2)))); hgt+=fold*.0052*(.35+.65*(1.-smoothstep(.0,.06,abs(r.y-1.06)))+.5*(1.-smoothstep(.0,.10,abs(r.y-.86)))+.6*arm)+knit*.00025; cc*=.8+.4*knit; rgh=mix(.58,.44,smoothstep(.5,.8,nn(r*21.))); }
          else if(tag<150.){ float ly=(tag-120.)/10.; vec2 hu=vMapUv*vec2(1.,1.)+.0035*vec2(nn(r*34.),nn(r*34.+7.)); float st=nn(vec3(hu*vec2(1150.,170.),1.))*.65+nn(vec3(hu*vec2(2600.,300.),4.))*.35, cl=nn(r*vec3(52.,20.,52.)); float ha=st*.72+cl*.36-(ly*.74+.02), hc=r.y-hl+.004-ly*.006; if(tx.a<.30||hc<0.) discard; float aw=max(fwidth(ha),.02); ha=ha/aw+.5; if(ha<.05) discard; diffuseColor.a=clamp(ha,0.,1.); cc*=(.34+.72*st*st)*(.55+.75*ly); cc*=mix(1.,.62,nn(r*40.)); rgh=.42; hgt=st*.0008; }
          else if(tag<210.){ vec2 eq=vec2(ax-.0293,r.y-1.6590); float ed=length(eq), ir=nn(vec3(atan(eq.y,eq.x)*9.,ed*900.,r.x>0.?1.:7.)); cc=mix(vec3(.50,.45,.41),vec3(.40,.22,.17),smoothstep(.008,.016,ed)*.6); cc=mix(vec3(.105,.052,.020)*(.55+.9*ir),cc,smoothstep(.0056,.0064,ed)); cc=mix(cc,vec3(.012,.008,.006),1.-smoothstep(.0023,.0029,ed)); cc*=mix(1.,.45,smoothstep(.0020,.0062,eq.y)); rgh=.05; }
          else { if(tx.a<.25) discard; cc=vec3(.035,.022,.012); rgh=.6; diffuseColor.a=smoothstep(.15,.7,tx.a); }
          diffuseColor.rgb=cc;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(rgh,.04,1.);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(tag<150.) normal=bump(normal,-vViewPosition,hgt);')
        .replace('#include <emissivemap_fragment>', `float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.); if(tag<30.) totalEmissiveRadiance+=cc*vec3(.10,.035,.02)*(.4+rim); else if(tag<90.) totalEmissiveRadiance+=vec3(.012,.014,.016)*rim;`);
    };
    this.bones = H.bones.map(n => { const b = new THREE.Bone(); b.name = n; return b; }); this.rest = H.heads.map(a => v3(...a)); this.R = H.bones.map(() => new THREE.Quaternion()); this.ix = Object.fromEntries(H.bones.map((n, i) => [n, i]));
    H.parents.forEach((p, i) => { const b = this.bones[i]; b.position.copy(this.rest[i]); if (p >= 0) { b.position.sub(this.rest[p]); this.bones[p].add(b); } });
    this.mesh = new THREE.SkinnedMesh(g, mat); this.mesh.add(this.bones[0]); this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(this.bones)); this.mesh.frustumCulled = false; this.g.add(this.mesh);
    this.g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    const lg = this.lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(17 * 6 * 3), 3)); const li = []; for (let i = 0; i < 16; i++) for (let k = 0; k < 6; k++) { const a = i * 6 + k, b = i * 6 + (k + 1) % 6; li.push(a, b, a + 6, b, b + 6, a + 6); } lg.setIndex(li); this.leash = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ color: 0xff5a36, roughness: .25 })); this.leash.frustumCulled = false; this.g.add(this.leash);
    this.s = { crouch: .4, twist: 0, lean: 0, tube: 0, air: 0, arms: 0, fall: 0, t: 0, lead: 0, prone: 0, stroke: 0, paddle: 1, duck: 0, pop: 1, grab: 0, swim: 0, reach: 0, sit: 0, nose: 0, kick: 0, run: 0, step: 0, pace: 1 }; this.pelvis = v3(0, 0, 0); this.R2 = this.R.map(() => new THREE.Quaternion()); this.pose();
  }
  basis(a, pole) { const x = a.clone().normalize(), z = new THREE.Vector3().crossVectors(x, pole).normalize(), y = new THREE.Vector3().crossVectors(z, x); return new THREE.Matrix4().makeBasis(x, y, z); }
  aim(n, child, dir, pole, restPole) {
    const i = this.ix[n], a = this.rest[this.ix[child]].clone().sub(this.rest[i]); const m = this.basis(dir, pole).multiply(this.basis(a, restPole).transpose()); this.R[i].setFromRotationMatrix(m);
  }
  ik(root, up, low, end, target, pole, restPole) {
    const L1 = this.rest[this.ix[up]].distanceTo(this.rest[this.ix[low]]), L2 = this.rest[this.ix[low]].distanceTo(this.rest[this.ix[end]]);
    const d = target.clone().sub(root); let l = Math.min(d.length(), (L1 + L2) * .995); d.normalize(); const c = (L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), s = Math.sqrt(Math.max(0, 1 - c * c));
    const pp = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), j = root.clone().addScaledVector(d, L1 * c).addScaledVector(pp, L1 * s), e = root.clone().addScaledVector(d, l);
    this.aim(up, low, j.clone().sub(root), pole, restPole); this.aim(low, end, e.sub(j), pole, restPole);
  }
  pose() {
    if (this.s.helm) { this.helming(this.s.helm); return this.settle(); }
    if (this.s.kite) { this.kiting(this.s.kite); return this.settle(); }
    const s = this.s, k = s.pop; let w = s.prone, crouch = s.crouch, deck = 0;
    // pop-up, timed off footage: hands push (0-.35), front foot swings under (.35-.6), rise out of a deep crouch (.6-1)
    if (k < 1) { w = Math.max(w, 1 - sm(.34, .60, k)); crouch = mix(1.05, s.crouch, sm(.58, 1, k)); deck = 1 - sm(.55, .74, k); }
    this.stand(crouch, deck);
    if (w > .001) { this.R.forEach((q, i) => this.R2[i].copy(q)); const p = this.pelvis.clone(); this.lie(k < 1 ? sm(.02, .32, k) : s.duck, k < 1 ? 0 : s.paddle * (1 - s.duck)); if (w < .999) { this.R.forEach((q, i) => q.slerp(this.R2[i], 1 - w)); this.pelvis.lerp(p, 1 - w); this.pelvis.y += .85 * w * (1 - w) * (k < 1 ? 1 : .3); } }
    if (s.sit > .001) { this.R.forEach((q, i) => this.R2[i].copy(q)); const p = this.pelvis.clone(), k = s.sit; this.perch(); this.R.forEach((q, i) => q.slerp(this.R2[i], 1 - k)); this.pelvis.lerp(p, 1 - k); this.pelvis.y += .3 * k * (1 - k); }
    if (s.run > .001) { this.R.forEach((q, i) => this.R2[i].copy(q)); const p = this.pelvis.clone(), B = this.board, k = s.run; this.jog(); this.R.forEach((q, i) => q.slerp(this.R2[i], 1 - k)); this.pelvis.lerp(p, 1 - k); this.pelvis.y += .35 * k * (1 - k);
      B.position.set(.05 * k, 1.085 * k + .25 * k * (1 - k) + Math.sin(s.step * 2) * .018 * k * s.pace, .262 * k); B.rotation.set(Math.PI / 2 * sm(0, .8, k), .10 * k, 0); }
    this.settle(); this.tether();
  }
  settle() {
    const R = this.R, inv = new THREE.Quaternion(); H.parents.forEach((p, i) => { const b = this.bones[i]; if (p < 0) b.quaternion.copy(R[i]); else b.quaternion.copy(inv.copy(R[p]).invert()).multiply(R[i]); });
    this.bones[this.ix.pelvis].position.copy(this.pelvis).sub(this.rest[this.ix.Root]); this.bones[0].position.copy(this.rest[0]);
  }
  tether() { const s = this.s;
    // leash: tail plug to the back ankle
    this.g.updateMatrixWorld(true); const an = new THREE.Vector3().setFromMatrixPosition(this.bones[this.ix.foot_l].matrixWorld); an.applyMatrix4(new THREE.Matrix4().copy(this.g.matrixWorld).invert()); an.y += .06; const A = v3(-.80, .055, 0).applyMatrix4(this.board.matrix), P = this.lg.attributes.position.array; let o = 0;
    for (let i = 0; i <= 16; i++) { const t = i / 16, c = A.clone().lerp(an, t), h = Math.sin(t * Math.PI); c.x -= h * .24; c.z += h * (.12 + .04 * Math.sin(s.t * 3)); c.y += h * .03; for (let j = 0; j < 6; j++) { const a = j / 6 * 6.283, r = t > .93 ? .016 : .0042; P[o++] = c.x + Math.cos(a) * r; P[o++] = c.y + Math.sin(a) * r * .7; P[o++] = c.z + Math.sin(a) * r; } }
    this.lg.attributes.position.needsUpdate = true; this.lg.computeVertexNormals();
  }
  hands(curl) {
    const R = this.R, ix = this.ix; H.bones.forEach((n, i) => { if (/(index|middle|ring|pinky|thumb|hand)/.test(n)) R[i] = R[ix['lowerarm_' + n.slice(-1)]].clone(); });
    for (const k of 'lr') { const cu = new THREE.Quaternion().setFromAxisAngle(v3(0, 0, 1), (k === 'l' ? -1 : 1) * curl); for (const f of ['index', 'middle', 'ring', 'pinky']) for (const n of [1, 2, 3]) { const i = ix[`${f}_0${n}_${k}`]; for (let m = 0; m < n; m++) R[i].multiply(cu); } }
  }
  // close a hand round a bar: ax the bar's axis pointing at the thumb, over: where the fingers reach across it. Returns nothing, sets the hand and finger bones
  grip(n, ax, over, w = 1) {
    const ix = this.ix, r = this.rest, R = this.R, hd = r[ix['hand_' + n]], L = r[ix['index_01_' + n]].clone().sub(r[ix['pinky_01_' + n]]), F = r[ix['middle_01_' + n]].clone().sub(hd).normalize(); L.addScaledVector(F, -L.dot(F)).normalize(); const P = new THREE.Vector3().crossVectors(L, F), sgn = P.x * (n === 'l' ? -1 : 1) - P.y * .5 > 0 ? 1 : -1; P.multiplyScalar(sgn);
    const l = ax.clone().normalize(), f = over.clone().addScaledVector(l, -over.dot(l)).normalize(), p = new THREE.Vector3().crossVectors(l, f).multiplyScalar(sgn), Q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(l, f, p).multiply(new THREE.Matrix4().makeBasis(L, F, P).transpose())); if (p.clone().cross(l).dot(f) * P.clone().cross(L).dot(F) < 0) return;
    H.bones.forEach((b, i) => { if (!b.endsWith('_' + n) || !/(index|middle|ring|pinky|thumb|hand)/.test(b)) return; const m = /_0(\d)/.exec(b), k = m ? +m[1] : 0, th = /thumb/.test(b), a = (th ? .28 * k : [0, .95, 2.15, 2.95][k]) * sgn, q = Q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(L, a)); R[i].slerp(q, w); });
  }
  // waiting in the line-up: astride the board, shins hanging in the water, hands on the thighs
  perch() {
    const s = this.s, R = this.R, ix = this.ix, r = Math.PI / 180, w = Math.sin(s.t * .9), E = (yaw, pitch, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * r, yaw * r, roll * r, 'YXZ')); R.forEach(q => q.identity());
    const pel = this.pelvis.set(-.30, .165, 0), Rp = E(90, -4, 0), R1 = E(90, 6, w), R2 = E(90, 13, w * 2), R3 = E(90, 17, w * 2.5); R[ix.pelvis] = Rp; R[ix.spine_01] = R1; R[ix.spine_02] = R2; R[ix.spine_03] = R3; R[ix.neck_01] = E(90, 12, 0); R[ix.head] = E(90 + 14 * Math.sin(s.t * .37), 2, 0);
    const at = (n, b, q) => this.rest[ix[n]].clone().sub(this.rest[ix[b]]).applyQuaternion(q), p3 = pel.clone().add(at('spine_01', 'pelvis', Rp)).add(at('spine_02', 'spine_01', R1)).add(at('spine_03', 'spine_02', R2));
    for (const n of 'lr') { const z = n === 'l' ? -1 : 1, hip = pel.clone().add(at('thigh_' + n, 'pelvis', Rp)), sw = Math.sin(s.t * 1.3 + z); this.ik(hip, 'thigh_' + n, 'calf_' + n, 'foot_' + n, v3(.02 + sw * .07, -.42, z * (.36 + .03 * sw)), v3(1, .55, z * .55), v3(0, 0, 1)); R[ix['foot_' + n]] = E(90 - z * 14, 32, 0); R[ix['ball_' + n]] = E(90 - z * 14, 36, 0);
      R[ix['clavicle_' + n]] = R3.clone(); const sh = p3.clone().add(at('clavicle_' + n, 'spine_03', R3)).add(at('upperarm_' + n, 'clavicle_' + n, R3)); this.ik(sh, 'upperarm_' + n, 'lowerarm_' + n, 'hand_' + n, v3(.06, .235, z * .20), v3(-.7, -.3, z * .9), v3(0, -.3, -1)); }
    this.hands(.35);
  }
  // hooked into a kite: feet strapped across a twin-tip, facing downwind (-z), hanging back off the harness against the pull
  // o: { c crouch, back lean away from the kite, s travel -1..1, K unit vector to the kite, sheet, steer, air, grab, gk kind, look, wob }
  kiting(o) {
    const s = this.s, R = this.R, ix = this.ix, r = Math.PI / 180, E = (yaw, pitch, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * r, yaw * r, roll * r, 'YXZ')); R.forEach(q => q.identity());
    const c = o.c, w = Math.sin(s.t * 2.1) * .5 + Math.sin(s.t * 3.4) * .5, tr = o.s, h = mix(.905, .43, c), off = o.gk === 3 ? o.grab : 0, side = o.grab * (1 - off);
    const pel = this.pelvis.set(-tr * (.13 - .05 * c) + side * o.gx * .10, .03 + Math.cos(o.back) * h * (1 - .16 * side) + w * .006, Math.sin(o.back) * h + c * .05), lean = -o.back / r, tk = Math.atan2(-o.K.x, Math.max(.35, -o.K.z)) / r, yaw = 180 + tk * .30, cv = c * 34 + o.air * 14 + side * 34;
    const roll = tr * 5 - side * o.gx * 16, Rp = E(yaw, lean * .72 + cv * .35, roll * .4), R1 = E(yaw + tk * .10, lean * .82 + cv * .65, roll * .7), R2 = E(yaw + tk * .22, lean * .86 + cv * .95, roll), R3 = E(yaw + tk * .36, lean * .84 + cv * 1.15, roll);
    R[ix.pelvis] = Rp; R[ix.spine_01] = R1; R[ix.spine_02] = R2; R[ix.spine_03] = R3; const lk = o.look; R[ix.neck_01] = E(yaw + tk * .2 - lk * 20, lean * .45 + cv * .6 + 8, roll * .5); R[ix.head] = E(yaw + tk * .1 - lk * 46, 4 + o.air * 16 * (1 - Math.abs(lk)) + (o.pitch || 0), 0);
    const at = (n, b, q) => this.rest[ix[n]].clone().sub(this.rest[ix[b]]).applyQuaternion(q), p1 = pel.clone().add(at('spine_01', 'pelvis', Rp)), p2 = p1.clone().add(at('spine_02', 'spine_01', R1)), p3 = p2.clone().add(at('spine_03', 'spine_02', R2));
    for (const n of 'lr') { const z = n === 'l' ? -1 : 1, hip = pel.clone().add(at('thigh_' + n, 'pelvis', Rp)), foot = v3(z * .272, .108, .055).lerp(pel.clone().add(v3(z * .15 + .05 * Math.sin(s.t * 2 + z), -.60, -.34 - .08 * z)), off); this.ik(hip, 'thigh_' + n, 'calf_' + n, 'foot_' + n, foot, v3(z * (.35 + .5 * c), .25, -1), v3(0, 0, 1)); const q = E(180 - z * 17, off * 40, 0); R[ix['foot_' + n]] = q; R[ix['ball_' + n]] = q.clone(); }
    // the bar hangs between harness and kite; hands follow it, elbows drop
    const hk = this.hook = pel.clone().add(v3(0, .115, .145).applyQuaternion(Rp)), K = o.K, ax = v3(1, 0, 0).addScaledVector(K, -K.x).normalize(), bar = this.barPos = hk.clone().addScaledVector(K, mix(.50, .33, o.sheet)); ax.applyAxisAngle(K, o.steer * .55); this.barAx = ax;
    const back = tr > 0 ? 'l' : 'r', lead = back === 'l' ? 'r' : 'l', gh = o.gk === 2 ? lead : back;
    for (const n of 'lr') { const z = n === 'l' ? -1 : 1; R[ix['clavicle_' + n]] = R3.clone(); const sh = p3.clone().add(at('clavicle_' + n, 'spine_03', R3)).add(at('upperarm_' + n, 'clavicle_' + n, R3)), dn = v3().crossVectors(ax, K), hand = bar.clone().addScaledVector(ax, z * .175).addScaledVector(K, -.088).addScaledVector(dn.y < 0 ? dn.negate() : dn, .026);
      if (o.free && n === back) hand.lerp(sh.clone().add(v3(z * .52, -.06 + .12 * w, .16)), o.free);
      if (o.grab > .01 && n === gh) { const g = off > .01 ? this.boardAt(sh, z, off) : v3([-.02 * z, z * .60, z * .60][o.gk] || 0, .05, o.gk === 0 ? -.20 : -.10); hand.lerp(g, o.grab); }
      this.ik(sh, 'upperarm_' + n, 'lowerarm_' + n, 'hand_' + n, hand, v3(z * .75, -1, .25), v3(0, -.3, -1)); }
    this.hands(.62); for (const n of 'lr') { const w = 1 - Math.max(n === gh ? o.grab : 0, n === back ? o.free : 0); if (w > .02) this.grip(n, ax.clone().multiplyScalar(n === 'l' ? 1 : -1), K, w); } this.hold = off;
  }
  // at the wheel of the yacht, facing +x. o: { rim(a) -> [point, tangent, axis] on the wheel in this body's frame, wheel, brace 0..1, look, dip }
  helming(o) {
    const s = this.s, R = this.R, ix = this.ix, r = Math.PI / 180, E = (yaw, pitch, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * r, yaw * r, roll * r, 'YXZ')); R.forEach(q => q.identity());
    const c = .16 + .30 * o.brace, w = Math.sin(s.t * 1.3), h = mix(.93, .60, c), pel = this.pelvis.set(-.06 - .05 * c, .02 + h + w * .004, w * .012), lean = 7 + 14 * c + (o.dip || 0) * 16, Rp = E(90, lean * .5, 0), R1 = E(90, lean * .8, 0), R2 = E(90 - o.look * 5, lean, 0), R3 = E(90 - o.look * 9, lean * .9, 0); R[ix.pelvis] = Rp; R[ix.spine_01] = R1; R[ix.spine_02] = R2; R[ix.spine_03] = R3; R[ix.neck_01] = E(90 - o.look * 26, lean * .4 + 4, 0); R[ix.head] = E(90 - o.look * 44, 2 + 7 * (o.dip || 0) + w, 0);
    const at = (n, b, q) => this.rest[ix[n]].clone().sub(this.rest[ix[b]]).applyQuaternion(q), p3 = pel.clone().add(at('spine_01', 'pelvis', Rp)).add(at('spine_02', 'spine_01', R1)).add(at('spine_03', 'spine_02', R2)), tr = Math.max(-.42, Math.min(.42, o.wheel * .22));
    for (const n of 'lr') { const z = n === 'l' ? -1 : 1; this.ik(pel.clone().add(at('thigh_' + n, 'pelvis', Rp)), 'thigh_' + n, 'calf_' + n, 'foot_' + n, v3(-.02 - z * .07, .088, z * (.19 + .09 * o.brace)), v3(1, .1, z * .35), v3(0, 0, 1)); const q = E(90 - z * 16, 0, 0); R[ix['foot_' + n]] = q; R[ix['ball_' + n]] = q.clone();
      R[ix['clavicle_' + n]] = R3.clone(); const sh = p3.clone().add(at('clavicle_' + n, 'spine_03', R3)).add(at('upperarm_' + n, 'clavicle_' + n, R3)), [p, tg, ax, rad] = o.rim(z * .95 + tr); o['g' + n] = [tg, ax, rad]; this.ik(sh, 'upperarm_' + n, 'lowerarm_' + n, 'hand_' + n, p.clone().addScaledVector(ax, -.075).addScaledVector(rad, .035), v3(-.35, -1, z * .55), v3(0, -.3, -1)); }
    this.hands(.6); for (const n of 'lr') { const [tg, ax] = o['g' + n]; this.grip(n, tg.clone().multiplyScalar(n === 'l' ? 1 : -1), ax); }
  }
  boardAt(sh, z, off) { return sh.clone().add(v3(z * .34, .02 + .06 * Math.sin(this.s.t * 3), -.36)); }
  // running down the sand with the board under the right arm; +x is where the runner is going, y = 0 the ground
  jog() {
    const s = this.s, R = this.R, ix = this.ix, r = Math.PI / 180, f = s.pace, a = s.step, E = (yaw, pitch, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch * r, yaw * r, roll * r, 'YXZ')); R.forEach(q => q.identity());
    const tw = Math.cos(a) * 9 * f, lean = 3 + 11 * f, pel = this.pelvis.set(0, mix(.925, .875, f) + Math.sin(a * 2 + .9) * .028 * f, 0), Rp = E(90 + tw * .6, lean * .8, 0), R1 = E(90, lean, 0), R2 = E(90 - tw * .5, lean, 0), R3 = E(90 - tw * .9, lean * 1.05, 0);
    R[ix.pelvis] = Rp; R[ix.spine_01] = R1; R[ix.spine_02] = R2; R[ix.spine_03] = R3; R[ix.neck_01] = E(90, lean * .6, 0); R[ix.head] = E(90, 2, 0);
    const at = (n, b, q) => this.rest[ix[n]].clone().sub(this.rest[ix[b]]).applyQuaternion(q), p3 = pel.clone().add(at('spine_01', 'pelvis', Rp)).add(at('spine_02', 'spine_01', R1)).add(at('spine_03', 'spine_02', R2));
    for (const n of 'lr') { const z = n === 'l' ? -1 : 1, q = a + (n === 'l' ? Math.PI : 0), sw = Math.max(0, Math.sin(q)), bk = Math.max(0, Math.cos(q)), hip = pel.clone().add(at('thigh_' + n, 'pelvis', Rp));       // swing: heel comes up behind, knee drives through
      const foot = v3(-.37 * Math.cos(q) * f + .03, .088 + (sw * .20 + bk * sw * .30 + bk * .06) * f, z * mix(.10, .065, f)); this.ik(hip, 'thigh_' + n, 'calf_' + n, 'foot_' + n, foot, v3(1, .1, z * .08), v3(0, 0, 1)); const pt = f * (bk * 48 - Math.max(0, -Math.cos(q)) * 14); R[ix['foot_' + n]] = E(90 - z * 6, pt, 0); R[ix['ball_' + n]] = E(90 - z * 6, pt * .45, 0);
      R[ix['clavicle_' + n]] = R3.clone(); const sh = p3.clone().add(at('clavicle_' + n, 'spine_03', R3)).add(at('upperarm_' + n, 'clavicle_' + n, R3));
      if (n === 'r' && !s.free) this.ik(sh, 'upperarm_r', 'lowerarm_r', 'hand_r', v3(.10, .875, .315), v3(-.35, -.1, 1), v3(0, -.3, -1)); else this.ik(sh, 'upperarm_' + n, 'lowerarm_' + n, 'hand_' + n, sh.clone().add(v3(mix(.05, .16 + .24 * Math.cos(q + Math.PI), f), mix(-.50, -.30 + .10 * Math.max(0, -Math.cos(q)), f), -z * mix(-.08, .02, f))), v3(-1, -.45, z * .25), v3(0, -.3, -1)); }
    this.hands(.45);
  }
  // flat on the deck. push: 0 chest down, 1 arms locked, chest up, one knee on the tail (duck dive and first half of the pop-up). pad: 0..1 stroking
  lie(push, pad) {
    const s = this.s, R = this.R, ix = this.ix, r = Math.PI / 180, base = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3(0, 0, -1), v3(1, 0, 0), v3(0, -1, 0)));
    const fl = s.swim, roll = Math.sin(s.stroke) * mix(6, 24, fl) * pad, up = (a, y = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(roll * r, y * r, a * r, 'YZX')).multiply(base); R.forEach(q => q.identity());
    const pel = this.pelvis.set(mix(-.16, -.30, push), mix(.172, .40, push), 0), Rp = R[ix.pelvis] = up(mix(3, -10, push)), R1 = R[ix.spine_01] = up(mix(mix(9, 3, fl), 2, push)), R2 = R[ix.spine_02] = up(mix(mix(16, 4, fl), 9, push)), R3 = R[ix.spine_03] = up(mix(mix(24, 6, fl), 15, push));
    const at = (n, b, q) => this.rest[ix[n]].clone().sub(this.rest[ix[b]]).applyQuaternion(q), p1 = pel.clone().add(at('spine_01', 'pelvis', Rp)), p2 = p1.add(at('spine_02', 'spine_01', R1)), p3 = p2.add(at('spine_03', 'spine_02', R2));
    R[ix.neck_01] = up(mix(mix(42, 16, fl), 30, push)); R[ix.head] = up(mix(mix(66, 34, fl), 34, push));
    const kick = Math.sin(s.t * mix(5, 13, fl)) * mix(.02 * pad, .13 * s.kick, fl);
    for (const n of 'lr') { const z = n === 'l' ? -1 : 1, hip = pel.clone().add(at('thigh_' + n, 'pelvis', Rp)), knee = n === 'r' ? push : 0;             // the knee that presses the tail under
      const foot = v3(mix(-1.02, knee ? -.72 : -1.02, push), mix(.16 + kick * z, knee ? .13 : .52, push), z * .085); this.ik(hip, 'thigh_' + n, 'calf_' + n, 'foot_' + n, foot, v3(.2, -1, 0), v3(0, 0, 1)); R[ix['foot_' + n]] = up(mix(-58, -50, push)); R[ix['ball_' + n]] = up(-52);
      R[ix['clavicle_' + n]] = R3.clone(); const sh = p3.clone().add(at('clavicle_' + n, 'spine_03', R3)).add(at('upperarm_' + n, 'clavicle_' + n, R3));
      const a = s.stroke + (n === 'l' ? Math.PI : 0), sn = Math.sin(a), pt = sh.clone().add(v3(.50 * Math.cos(a) + .06, -.05 + (sn > 0 ? .20 * sn : .50 * sn), z * (.13 + .20 * Math.max(sn, 0) + .05))), rest = v3(.30, .075, z * .19), rail = v3(.21, .075, z * .215);
      const tgt = rest.lerp(pt, pad).lerp(rail, push); if (s.reach > .01) tgt.lerp(v3(1.05, .17, z * .13), s.reach); this.ik(sh, 'upperarm_' + n, 'lowerarm_' + n, 'hand_' + n, tgt, v3(-.5, mix(.5 + .5 * Math.max(sn, 0), .15, push), z * .8), v3(0, -.3, -1)); }
    this.hands(.10);
  }
  stand(c, deck) {
    const s = this.s, E = (yaw, pitch, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), R = this.R, ix = this.ix, r = Math.PI / 180;
    R.forEach(q => q.identity()); const tb = s.tube, w = Math.sin(s.t * 2.3) * .5 + Math.sin(s.t * 3.7) * .5, ld = s.lead;
    // footage: head and front shoulder open into the turn first, hips follow, board last
    const yaw = 146 + s.twist * 15 + ld * 7, bend = mix(8, 58, c) + tb * 6 + s.air * 10 + deck * 14, side = -s.lean * 13;
    const no = s.nose, pel = this.pelvis.set(-.20 + c * .02 - ld * .03 + no * .86, .035 + mix(.915, .44, c) - tb * .02 + w * .008, .03 + c * .17);
    const Rp = E(yaw * r, bend * .60 * r, side * .4 * r), R1 = E((yaw - 6 + s.twist * 8 + ld * 6) * r, bend * .76 * r, side * .6 * r), R2 = E((yaw - 14 + s.twist * 16 + ld * 14) * r, bend * .94 * r, side * .8 * r), R3 = E((yaw - 24 + s.twist * 26 + ld * 22) * r, bend * r, side * r);
    R[ix.pelvis] = Rp; R[ix.spine_01] = R1; R[ix.spine_02] = R2; R[ix.spine_03] = R3;
    const at = (n, base, q) => this.rest[ix[n]].clone().sub(this.rest[ix[base]]).applyQuaternion(q);
    const p1 = pel.clone().add(at('spine_01', 'pelvis', Rp)), p2 = p1.clone().add(at('spine_02', 'spine_01', R1)), p3 = p2.clone().add(at('spine_03', 'spine_02', R2));
    R[ix.neck_01] = E((yaw - 45 + s.twist * 14 + ld * 20) * r, bend * .5 * r, side * .4 * r); R[ix.head] = E((yaw - 62 + s.twist * 20 + ld * 26) * r, (4 + tb * -4 + c * 6) * r, side * .2 * r);
    const fF = v3(.12 + no * .60, .112 + no * .035, .03), fB = v3(-.56 + no * 1.13, .112 + no * .015, .04), kF = v3(.16, .15, -1), kB = v3(.80 + .25 * c, .1, -.80), rp = v3(0, 0, 1);
    this.ik(pel.clone().add(at('thigh_r', 'pelvis', Rp)), 'thigh_r', 'calf_r', 'foot_r', fF, kF, rp); this.ik(pel.clone().add(at('thigh_l', 'pelvis', Rp)), 'thigh_l', 'calf_l', 'foot_l', fB, kB, rp);
    const qF = E(142 * r, 0, 0), qB = E(170 * r, 0, 0); for (const [a, q] of [['foot_r', qF], ['ball_r', qF], ['foot_l', qB], ['ball_l', qB]]) R[ix[a]] = q;
    const cl = n => { R[ix['clavicle_' + n]] = R3.clone(); return p3.clone().add(at('clavicle_' + n, 'spine_03', R3)).add(at('upperarm_' + n, 'clavicle_' + n, R3)); };
    const sR = cl('r'), sL = cl('l'), a = s.arms, le = s.lean, hard = Math.max(0, c - .6) * 1.6;
    const wd = Math.min(1, a * .9), tR = v3(mix(.30, .47, wd), mix(-.25, -.04, wd) - tb * .04 + w * .03 + le * -.18 - hard * .16, mix(-.24, -.17, wd) - le * .16 - ld * .14 + s.twist * -.10), tL = v3(mix(-.17, -.45, wd) + s.twist * .22 + ld * .12, mix(-.27, .0, wd) + le * .22 - w * .03 - tb * .04 - hard * .12, mix(-.27, -.10, wd) + tb * -.16 - s.twist * .24 + le * .1 + ld * .16);
    if (s.air > .01) { tR.lerp(v3(.42, .28, -.18), s.air); tL.lerp(v3(-.30, -.38, -.16), s.air); }
    const hR = sR.clone().add(tR), hL = sL.clone().add(tL); if (s.grab > .01) hL.lerp(v3(-.16, .09, -.235), s.grab); if (deck > .01) { hR.lerp(v3(.30, .075, -.17), deck); hL.lerp(v3(.10, .075, .19), deck); }
    this.ik(sR, 'upperarm_r', 'lowerarm_r', 'hand_r', hR, v3(-.25, -1, .35), v3(0, -.3, -1)); this.ik(sL, 'upperarm_l', 'lowerarm_l', 'hand_l', hL, v3(-.55, -.9, .35), v3(0, -.3, -1)); this.hands(.30);
  }
}
