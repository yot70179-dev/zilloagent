import * as THREE from '../lib/three.module.min.js';
// HDR frame -> bloom chain -> filmic tone curve, wet-lens drops, vignette.
const V = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const m = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: V, fragmentShader: 'varying vec2 v;' + f, depthTest: false, depthWrite: false });
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.s = new THREE.Scene(); this.s.add(this.q); this.q.frustumCulled = false;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.b = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.down = m({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `uniform sampler2D t;uniform vec2 px;uniform float first;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);vec3 s=min(texture2D(t,v+o*px).rgb,vec3(24.));if(first>.5){float l=max(s.r,max(s.g,s.b));s*=max(l-1.05,0.)/max(l,.001);}c+=s;}gl_FragColor=vec4(c*.25,1.);}`);
    this.up = m({ t: { value: null }, px: { value: new THREE.Vector2() } }, `uniform sampler2D t;uniform vec2 px;void main(){vec3 c=texture2D(t,v).rgb*4.;for(int i=0;i<4;i++){float a=float(i)*1.5708;vec2 o=vec2(cos(a),sin(a));c+=texture2D(t,v+o*px).rgb*2.+texture2D(t,v+(o+vec2(-o.y,o.x))*px).rgb;}gl_FragColor=vec4(c/16.,1.);}`); this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.fin = m({ t: { value: null }, g: { value: null }, wet: { value: 0 }, under: { value: 0 }, expo: { value: 1 }, time: { value: 0 }, asp: { value: 1 } }, `uniform sampler2D t,g;uniform float wet,under,expo,time,asp;
      vec2 h2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
      vec3 drops(vec2 u,float n,float amt){vec2 q=u*vec2(asp,1.)*n;q.y+=time*.05*n*.12;vec2 i=floor(q),f=fract(q)-.5;vec2 r=h2(i+n);float s=(.10+.26*r.x*r.x)*step(1.-amt,r.y);vec2 d=f-(r-.5)*.5;d.y*=.86;float k=smoothstep(s,s*.55,length(d));return vec3(d*k/max(s,.01),k);}
      vec3 aces(vec3 x){x*=.62;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec2 u=v;vec3 k=vec3(0.);if(wet>.01){k=drops(u,7.,wet*.55)+drops(u+.31,15.,wet*.5);u-=k.xy*.055;}
      if(under>.01){u+=under*.012*vec2(sin(u.y*18.+time*3.),cos(u.x*15.+time*2.4));}
      vec3 c=texture2D(t,u).rgb;vec2 e=(u-.5);float ca=.0016*dot(e,e)*4.;c.r=texture2D(t,u+e*ca).r;c.b=texture2D(t,u-e*ca).b;
      vec3 bl=texture2D(g,u).rgb;c+=bl*.12;c=mix(c,(c*.25+bl*.3+vec3(.0,.07,.085))*vec3(.35,.95,1.),under);c*=1.+k.z*.10;c*=expo;c*=1.-.42*pow(length((v-.5)*vec2(1.05,1.)),2.6)*1.6;
      c=aces(c);float l=dot(c,vec3(.3,.6,.1));c=mix(vec3(l),c,1.10);c=pow(max(c,0.),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.16);
      c+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.018;gl_FragColor=vec4(c,1.);}`);
  }
  size(w, h, dpr) { w = Math.round(w * dpr); h = Math.round(h * dpr); this.rt.setSize(w, h); this.b.forEach((b, i) => b.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1))); this.fin.uniforms.asp.value = w / h; }
  pass(mat, to) { this.q.material = mat; this.r.setRenderTarget(to); this.r.render(this.s, this.cam); }
  render(scene, cam) {
    const r = this.r; r.autoClear = true; r.setRenderTarget(this.rt); r.render(scene, cam); r.autoClear = false; let src = this.rt;
    this.b.forEach((b, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(.5 / b.width, .5 / b.height); u.first.value = i ? 0 : 1; this.pass(this.down, b); src = b; });
    for (let i = 4; i > 0; i--) { const u = this.up.uniforms; u.t.value = this.b[i].texture; u.px.value.set(1 / this.b[i].width, 1 / this.b[i].height); this.pass(this.up, this.b[i - 1]); }
    const u = this.fin.uniforms; u.t.value = this.rt.texture; u.g.value = this.b[0].texture; this.pass(this.fin, null);
  }
}
