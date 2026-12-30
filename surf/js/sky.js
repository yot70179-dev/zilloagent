import * as THREE from '../lib/three.module.min.js';
// The five breaks. Skies are photographs; colours are linear.
const rad = Math.PI / 180, dir = (az, el) => new THREE.Vector3(Math.cos(el * rad) * Math.cos(az * rad), Math.sin(el * rad), Math.cos(el * rad) * Math.sin(az * rad));
const c = (...a) => new THREE.Color(...a);
// H: default wave height in metres; hol: 1 throws a barrel, 0 crumbles; dep: average depth over the sea floor in wave heights; rip: surface texture
export const SPOTS = {
  glass: { name: 'בוקר זכוכית', note: 'ים חלק כמו ראי, שמיים בהירים', sun: dir(-96, 44), sunCol: c(1.05, 1.03, 1.0), hor: c(1.34, 1.31, 1.27), amb: c(1.05, 1.06, 1.08), deep: c(.0065, .0175, .034), scat: c(.026, .092, .150), H: 3, hol: 1, dep: .95, reef: 1, rip: .62, chop: .5, fex: 2.7, expo: .90, disc: 0, island: '' },
  beach: { name: 'חוף חול', note: 'גל קטן ורך, מים צלולים', sun: dir(-58, 40), sunCol: c(3.2, 2.95, 2.55), hor: c(.66, .73, .80), amb: c(.42, .57, .80), deep: c(.012, .085, .105), scat: c(.045, .38, .36), H: 1.4, hol: .3, dep: 1.15, reef: 0, rip: .8, chop: .8, fex: 4.2, expo: .86, disc: 1, island: '', shore: 62 },
  day:   { name: 'צהריים טרופיים', note: 'שונית רדודה, חבית תכולה', sun: dir(-62, 46), sunCol: c(3.3, 3.05, 2.7), hor: c(.58, .64, .80), amb: c(.44, .60, .90), deep: c(.010, .085, .125), scat: c(.030, .40, .40), H: 3, hol: 1, dep: .60, reef: 1, rip: .85, chop: .8, fex: 4.4, expo: .84, disc: 1, island: 'day' },
  gold:  { name: 'שעת הזהב', note: 'האור מגיע מאחורי החבית', sun: dir(-38, 9), sunCol: c(3.9, 1.95, .80), hor: c(.86, .60, .50), amb: c(.56, .50, .60), deep: c(.018, .060, .10), scat: c(.045, .30, .40), H: 3, hol: 1, dep: .72, reef: 1, rip: .7, chop: .7, fex: 3.6, expo: .95, disc: 0, island: 'gold' },
  storm: { name: 'לפני הסערה', note: 'ים כבד ומהיר', sun: dir(-100, 24), sunCol: c(1.15, 1.2, 1.25), hor: c(.50, .52, .55), amb: c(.56, .61, .69), deep: c(.012, .055, .068), scat: c(.045, .33, .32), H: 4, hol: 1, dep: .85, reef: 1, rip: 1.1, chop: 1.3, fex: 3.6, expo: 1.02, disc: 0, island: 'storm' },
  sail:  { name: 'מפרשית', note: 'יאכטה אמיתית: מפרשים, מערכות ומיטה', kite: 1, sail: 1, sky: 'kite', sun: dir(-24, 15), sunCol: c(2.5, 2.25, 1.9), hor: c(.44, .50, .56), amb: c(.37, .42, .49), deep: c(.010, .046, .058), scat: c(.045, .27, .25), H: 1.8, hol: .3, dep: 3.2, reef: 0, rip: 1.0, chop: 0, fex: 4.4, expo: .98, disc: 0, island: '', shore: 1400 },
  kite:  { name: 'סערת קייט', note: 'רוח חזקה מהצד, גלים לקפוץ מהם', kite: 1, sun: dir(-24, 15), sunCol: c(2.5, 2.25, 1.9), hor: c(.44, .50, .56), amb: c(.37, .42, .49), deep: c(.010, .046, .058), scat: c(.045, .27, .25), H: 1.8, hol: .3, dep: 3.2, reef: 0, rip: 1.0, chop: 0, fex: 4.4, expo: .98, disc: 0, island: '', shore: 62 },
};
// the yacht sails under any of these skies: light and water colours of the matching break, but the open sea's own shape
export const seaSpot = s => { const a = SPOTS.sail, b = SPOTS[s.sky], deep = s.sky === 'beach' || s.sky === 'day'; return s.sky === 'kite' ? a : { ...a, sky: s.sky, sun: b.sun, sunCol: b.sunCol, hor: b.hor, amb: b.amb, deep: deep ? c(.008, .050, .085) : b.deep, scat: deep ? c(.026, .24, .27) : b.scat, expo: b.expo, disc: b.disc, rip: s.kn < 12 ? .6 : s.kn < 25 ? .85 : 1.05, fex: s.kn < 25 ? 3.8 : 4.4, soft: s.kn < 25 }; };
export const skyGLSL = /* glsl */`
uniform sampler2D tSky, tIsland; uniform vec3 uSun, uSunCol, uHor; uniform float uDisc, uIsl;
vec3 sky(vec3 d,float disc){
  float az=atan(d.z,d.x), e=asin(clamp(d.y,-1.,1.)), sa=atan(uSun.z,uSun.x);
  vec3 k=textureLod(tSky,vec2((az-sa)/6.2831853+.5,clamp(e/1.5707963,.012,.997)),0.).rgb; vec3 c=k*k*4.; c=mix(c,uHor,exp(-max(e,0.)*42.)*.85);
  float mu=dot(d,uSun); c+=disc*uDisc*uSunCol*14.*smoothstep(.99985,.99994,mu)+uDisc*uSunCol*(.10*pow(max(mu,0.),700.)+.02*pow(max(mu,0.),60.));
  vec2 u=vec2((az*57.29578+20.)/160.,(e*57.29578+.3)/14.3);
  if(uIsl>.5&&u.x>0.&&u.x<1.&&u.y<1.){ vec4 q=texture2D(tIsland,vec2(u.x,clamp(u.y,.003,1.))); c=mix(c,q.rgb*q.rgb*1.4,q.a*step(0.,e+.0045)); }
  return c;
}`;
export class Sky {
  constructor(renderer, loader) {
    this.r = renderer; this.tex = {}; this.loader = loader;
    this.u = { tSky: { value: null }, tIsland: { value: null }, uSun: { value: new THREE.Vector3() }, uSunCol: { value: c() }, uHor: { value: c() }, uIsl: { value: 0 }, uDisc: { value: 1 }, uShow: { value: 1 }, uSea: { value: c() }, uGnd: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: this.u,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform float uShow,uGnd; uniform vec3 uSea; ${skyGLSL} void main(){ vec3 d=normalize(vD); if(uGnd>.5&&d.y<0.){ gl_FragColor=vec4(mix(uHor*.42,uSea,smoothstep(0.,.35,-d.y)),1.); return; } if(d.y<0.) d=normalize(vec3(d.x,-d.y*.15*(1.-uShow),d.z)); gl_FragColor=vec4(sky(d,uShow),1.); }` });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    this.rt = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cube = new THREE.CubeCamera(.1, 100, this.rt); this.scene = new THREE.Scene(); this.pm = new THREE.PMREMGenerator(renderer);
  }
  async get(f, rep) { if (!this.tex[f]) { const t = await this.loader.loadAsync('img/' + f); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.premultiplyAlpha = false; if (rep) t.wrapS = THREE.RepeatWrapping; this.tex[f] = t; } return this.tex[f]; }
  async load(name, over) { const get = (f, r) => this.get(f, r);
    const s = over || SPOTS[name], u = this.u, [a, b] = await Promise.all([get(`sky-${s.sky || name}.webp`, 1), s.island ? get(`island-${s.island}.webp`) : null]);
    this.spot = s; u.tSky.value = a; u.tIsland.value = b; u.uIsl.value = b ? 1 : 0; u.uSun.value.copy(s.sun); u.uSunCol.value.copy(s.sunCol); u.uHor.value.copy(s.hor); u.uDisc.value = s.disc;
    const parent = this.mesh.parent; this.scene.add(this.mesh); u.uShow.value = 0;
    // what lights the rider has dark sea below the horizon; what the water mirrors is sky all round
    u.uSea.value.copy(s.deep).multiply(s.amb).multiplyScalar(2).add(s.scat.clone().multiply(s.sunCol).multiplyScalar(.10)); u.uGnd.value = 1; this.cube.update(this.r, this.scene); this.env?.dispose(); this.env = this.pm.fromCubemap(this.rt.texture); u.uGnd.value = 0; this.cube.update(this.r, this.scene); u.uShow.value = 1; if (parent) parent.add(this.mesh); return s;
  }
}
