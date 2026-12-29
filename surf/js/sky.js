import * as THREE from '../lib/three.module.min.js';
// Three light setups. Colours are linear; sun angles match the offline backdrop renders.
const rad = Math.PI / 180, dir = (az, el) => new THREE.Vector3(Math.cos(el * rad) * Math.cos(az * rad), Math.sin(el * rad), Math.cos(el * rad) * Math.sin(az * rad));
const c = (...a) => new THREE.Color(...a);
export const SPOTS = {
  day:   { sun: dir(-62, 46),  sunCol: c(3.3, 3.05, 2.7),  zen: c(.035, .15, .50), hor: c(.42, .66, .92), amb: c(.42, .62, .92),  cloudAmb: c(.42, .52, .70), glow: .5, deep: c(.010, .085, .125), scat: c(.030, .40, .40), H: 4.4, speed: 8.3, expo: .82, disc: 1 },
  gold:  { sun: dir(-38, 11),  sunCol: c(3.9, 1.95, .80),  zen: c(.10, .17, .40),  hor: c(1.02, .60, .36), amb: c(.44, .42, .56),  cloudAmb: c(.40, .34, .46), glow: 1.5, deep: c(.018, .075, .13), scat: c(.045, .30, .42),  H: 4.9, speed: 8.7, expo: 1.04, disc: 1 },
  storm: { sun: dir(-100, 32), sunCol: c(1.15, 1.2, 1.25), zen: c(.20, .27, .36),  hor: c(.50, .58, .66), amb: c(.52, .62, .74),  cloudAmb: c(.40, .47, .56), glow: .15, deep: c(.014, .070, .085), scat: c(.045, .36, .33), H: 5.8, speed: 9.2, expo: .95, disc: 0 },
};
export const skyGLSL = /* glsl */`
uniform sampler2D tClouds, tIsland; uniform vec3 uSun, uSunCol, uZen, uHor, uCloudAmb; uniform float uGlow, uDisc;
vec3 skyBase(vec3 d){
  float y=max(d.y,0.), mu=max(dot(d,uSun),0.);
  vec3 c=mix(uHor,uZen,1.-exp(-y*3.4)); c=mix(c,uHor*1.06,exp(-y*16.)*.7);
  c+=uSunCol*uGlow*(.055*pow(mu,5.)+.16*pow(mu,48.)+.5*pow(mu,700.));
  return c;
}
vec3 sky(vec3 d,float disc){
  vec3 c=skyBase(d); float az=atan(d.z,d.x), e=asin(clamp(d.y,-1.,1.));
  c+=disc*uDisc*uSunCol*14.*smoothstep(.99985,.99994,dot(d,uSun));
  if(e>0.){ vec3 k=texture2D(tClouds,vec2(az/6.2831853+.5,e/1.5707963)).rgb; k*=k; k.r*=2.4;
    vec3 cl=uSunCol*k.r*.40+uCloudAmb*k.g; float far=exp(-max(e,0.)*22.); c=mix(c*(1.-k.b)+cl, uHor*1.05, far*.55*min(k.b*1.4,1.)); }
  vec2 u=vec2((az*57.29578+20.)/160.,(e*57.29578+.3)/14.3);
  if(u.x>0.&&u.x<1.&&u.y<1.){ vec4 k=texture2D(tIsland,vec2(u.x,clamp(u.y,.003,1.))); c=mix(c,k.rgb*k.rgb*mix(1.0,1.6,uDisc),k.a*step(0.,e+.0045)); }
  return c;
}`;
export class Sky {
  constructor(renderer, loader) {
    this.r = renderer; this.tex = {}; this.loader = loader;
    this.u = { tClouds: { value: null }, tIsland: { value: null }, uSun: { value: new THREE.Vector3() }, uSunCol: { value: c() }, uZen: { value: c() }, uHor: { value: c() }, uCloudAmb: { value: c() }, uGlow: { value: 1 }, uDisc: { value: 1 }, uShow: { value: 1 } };
    this.mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: this.u,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform float uShow; ${skyGLSL} void main(){ vec3 d=normalize(vD); if(d.y<0.) d=normalize(vec3(d.x,-d.y*.15*(1.-uShow),d.z)); gl_FragColor=vec4(sky(d,uShow),1.); }` });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
    this.rt = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    this.cube = new THREE.CubeCamera(.1, 100, this.rt); this.scene = new THREE.Scene(); this.pm = new THREE.PMREMGenerator(renderer);
  }
  async load(name) {
    const get = async (f, alpha) => { if (!this.tex[f]) { const t = await this.loader.loadAsync('img/' + f); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.premultiplyAlpha = false; t.wrapS = alpha ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; this.tex[f] = t; } return this.tex[f]; };
    const [a, b] = await Promise.all([get(`clouds-${name}.jpg`), get(`island-${name}.webp`, 1)]), s = this.spot = SPOTS[name], u = this.u;
    u.tClouds.value = a; u.tIsland.value = b; u.uSun.value.copy(s.sun); u.uSunCol.value.copy(s.sunCol); u.uZen.value.copy(s.zen); u.uHor.value.copy(s.hor); u.uCloudAmb.value.copy(s.cloudAmb); u.uGlow.value = s.glow; u.uDisc.value = s.disc;
    const parent = this.mesh.parent; this.scene.add(this.mesh); u.uShow.value = 0;
    this.cube.update(this.r, this.scene); u.uShow.value = 1; if (parent) parent.add(this.mesh);
    this.env?.dispose(); this.env = this.pm.fromCubemap(this.rt.texture); return s;
  }
}
