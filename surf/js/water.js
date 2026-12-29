import * as THREE from '../lib/three.module.min.js';
import { geo, NU, NB, bakeLight } from './wave.js';
// The whole ocean is one mesh. x is distance from the peel point, the second axis walks along the wave profile.
export const waveGLSL = /* glsl */`
uniform highp sampler2D tGeo, tLight; uniform float uH, uTube, uX, uFlow, uT, uFade, uChop;
float s3(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
float phaseOf(float p){return .33*(1.-s3(14.,75.,p))+.22*(1.-s3(4.5,17.,p))+.2*(1.-s3(1.2,7.,p))+.25*(1.-s3(-1.6,2.6,p))+(1.-s3(-uTube-9.,-uTube,p));}
float ampOf(float p){return (1.-s3(20.,230.,p))*mix(.55,1.,s3(-90.,-14.,p))*uFade;}
float h1(float n){return fract(sin(n*127.1)*43758.5453);} float n1(float x){float i=floor(x);x-=i;x=x*x*(3.-2.*x);return mix(h1(i),h1(i+1.),x);}
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec4 tab(highp sampler2D t,float i,float b){float f=clamp(b/2.*${NB - 1}.,0.,${NB - 1}.001-.01);int j=int(f),k=int(clamp(i,0.,${NU - 1}.));return mix(texelFetch(t,ivec2(k,j),0),texelFetch(t,ivec2(k,j+1),0),f-float(j));}
`;
const vs = /* glsl */`
varying vec3 vW,vN,vTs; varying vec2 vS; varying vec4 vL; varying vec3 vK; varying float vD; varying float vC;
${waveGLSL}
float chop(vec2 q){ return .5*sin(q.x*.21+q.y*.13+uT*.7)+.34*sin(q.x*-.33+q.y*.41+uT*1.1)+.22*sin(q.x*.77+q.y*.52-uT*1.6)+.14*sin(q.x*1.3-q.y*1.05+uT*2.1); }
float ragged(float p,float b){ float x=p+uX; return b+(n1(x*.9)-.5+.45*(n1(x*2.6+7.)-.5))*.06*s3(.58,.78,b)*(1.-s3(.84,1.,b)); }
vec3 surf(float p,float i,float ext,float b,out float s){
  vec4 g=tab(tGeo,i,b); float z=g.x*uH+ext; s=g.z*uH+ext; float U=i/${NU - 1}.*14.;
  float flatness=max(1.-s3(1.5,3.2,U),s3(11.,13.,U));
  float y=g.y*uH*ampOf(p);
  y+=chop(vec2(p+uX,s+uFlow))*uChop*(.18+.82*flatness)*(1.-.8*s3(4.,5.,U)*(1.-s3(11.,12.,U)));
  float sw=1.-s3(60.,420.,abs(p)*.6); y+=uH*sw*uFade*(.42*exp(-pow((z+78.)/11.,2.))+.34*exp(-pow((z+150.)/15.,2.))+.26*exp(-pow((z+235.)/19.,2.)));
  return vec3(p,y,z);
}
void main(){
  float p=position.x,i=position.y,ext=position.z; float b=ragged(p,phaseOf(p)),s,s0; vec3 P=surf(p,i,ext,b,s);
  float e=max(.18,abs(p)*.012); vec3 dp=surf(p+e,i,ext,ragged(p+e,phaseOf(p+e)),s0)-surf(p-e,i,ext,ragged(p-e,phaseOf(p-e)),s0);
  float de=abs(ext)>0.?max(2.,abs(ext)*.05):0.; vec3 du=surf(p,min(i+1.,${NU - 1}.),ext+de,b,s0)-surf(p,max(i-1.,0.),ext-de,b,s0);
  vec3 N=normalize(cross(du,dp)); float U=i/${NU - 1}.*14.;
  float boil=s3(1.08,1.4,b)*s3(3.,4.5,U)*(1.-s3(12.6,13.6,U))+.55*s3(.93,1.03,b)*s3(12.1,12.5,U)*(1.-s3(12.9,13.3,U));
  if(boil>.01){ vec3 q=vec3(p+uX,P.y*1.2,P.z-uT*2.); float n=n3(q*.9+vec3(0,-uT*1.6,0))*.62+n3(q*2.3+vec3(0,-uT*3.,3.))*.38; P+=N*boil*(n-.25)*uH*.34; }
  vW=P; vN=N; vTs=normalize(du); float b0=phaseOf(p); vS=vec2(p+uX,tab(tGeo,i,b0).z*uH+ext+uFlow); vC=(tab(tGeo,i,b0).z-tab(tGeo,82.,b0).z)*uH+ext; vL=tab(tLight,i,b); vK=vec3(U,b,p); vD=boil;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const fs = /* glsl */`
precision highp float;
varying vec3 vW,vN,vTs; varying vec2 vS; varying vec4 vL; varying vec3 vK; varying float vD; varying float vC;
uniform sampler2D tWater,tFoam; uniform samplerCube tEnv; uniform float uH,uT,uFlow,uX; uniform vec3 uSun,uSunCol,uAmb,uDeep,uScat,uHor; uniform vec4 uBoard; uniform vec3 uBoardDir;
float s3(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
void main(){
  float U=vK.x,B=vK.y,p=vK.z; vec3 V=cameraPosition-vW; float dist=length(V); V/=dist;
  vec3 N=normalize(vN); vec3 Ts=normalize(vTs-N*dot(vTs,N)), Tx=cross(Ts,N); if(Tx.x<0.) Tx=-Tx;
  float face=s3(.25,.8,1.-N.y); vec2 st=vS; if(U<7.4) st.y=U>4.5?vC-uFlow*.55:vC+uFlow;   // the thrown lip and the back flow on their own
  // ripples: chop on the flats, pulled into long vertical threads where water is drawn up the face
  vec4 a=texture2D(tWater,st/vec2(mix(9.,3.1,face),mix(9.,13.,face))+vec2(uT*.006,0.));
  vec4 b=texture2D(tWater,vec2(st.y,-st.x)/vec2(mix(3.3,7.,face),mix(3.3,1.35,face))+vec2(.3,uT*.011));
  float th1=texture2D(tWater,vec2(st.x/1.55,st.y/17.)).b, th2=texture2D(tWater,vec2(st.x/.47+.3,st.y/9.)).b; float thr=(th1*.6+th2*.4-.5)*face*(.35+.65*texture2D(tFoam,st/vec2(9.,31.)).b)*.95;
  vec4 c=texture2D(tWater,st.yx/41.+vec2(uT*.004,.2)); vec4 d=texture2D(tWater,st/vec2(.93,mix(.93,2.4,face))+uT*.02);
  vec2 sl=(a.xy-.502)*.62+vec2(-b.y+.502,b.x-.502)*mix(.5,.34,face)+(c.xy-.502)*.55*(1.-face)+(d.xy-.502)*.26*exp(-dist*.05);
  sl*=mix(1.,.62,face)*(1.-.35*s3(60.,600.,dist)); float hgt=a.z*.5+b.z*.35+c.z*.15;
  sl.x+=(texture2D(tWater,vec2(st.x/1.55,st.y/17.)).r-.5)*face*.42; vec3 n=normalize(N-Tx*sl.x*1.25-Ts*sl.y*1.25); if(dot(n,V)<.02) n=normalize(n+V*(.04-dot(n,V)));
  // how much light gets here: vL.x = metres of water between this point and the sun
  float T=vL.x*uH, ao=clamp(vL.y*1.25,0.,1.); vec3 ext=vec3(.80,.262,.225); vec3 thru=exp(-ext*max(T*(.72+.75*hgt)*(1.-thr*1.1),0.));
  float clear=exp(-T*3.);
  float back=pow(max(dot(-V,uSun),0.),3.);
  float lit=1.-exp(-T*2.2);                              // 0: sun strikes this side, 1: glows from behind
  vec3 body=uScat*uSunCol*thru*lit*(.25+.55*back)*(.66+.68*hgt)*(1.+thr*1.5);
  body+=uDeep*(uAmb*(.35+.9*ao)*.9+uSunCol*(1.-lit)*.30*(.7+.6*hgt))*(1.+thr*1.1);
  body+=uScat*uSunCol*vec3(.4,.85,1.)*.042*lit*exp(-T*.06)*(1.+thr*2.2);
  body*=mix(1.,.74,(1.-face)*s3(12.,13.4,U));
  // reflection, with the wave itself hiding part of the sky
  vec3 R=reflect(-V,n); float NV=max(dot(n,V),0.); float F=.02+.98*pow(1.-NV,5.); F*=mix(1.,.72,s3(20.,400.,dist));
  float an=atan(R.y,R.z); float open=s3(vL.z-.12,vL.z+.22,an)*(1.-s3(vL.w-.22,vL.w+.12,an));
  open=max(open*s3(-.08,.05,R.y),s3(.62,.93,R.x)*.85*step(-.02,R.y)); float rough=clamp(log2(1.+dist*.05),0.,3.4);
  vec3 env=textureCubeLodEXT_(tEnv,vec3(R.x,abs(R.y)+.01,R.z),rough).rgb; vec3 wall=uScat*uSunCol*.16*exp(-ext*1.6)+uDeep*uAmb;
  vec3 col=mix(body,mix(wall,env,open),F*mix(.55,1.,open));
  vec3 Hh=normalize(V+uSun); float nh=max(dot(n,Hh),0.); float gl=mix(900.,220.,s3(4.,200.,dist));
  col+=uSunCol*clear*(pow(nh,gl)*2.6*(gl/500.)+pow(nh,70.)*.05)*(.02+.98*pow(1.-max(dot(V,Hh),0.),5.))*9.*step(0.,dot(N,uSun)+.25);
  // --- foam
  float low=texture2D(tFoam,st/67.).b, low2=texture2D(tFoam,st.yx/23.+.37).b;
  float tubeIn=s3(.62,.8,B)*s3(7.,8.,U)*(1.-s3(12.2,12.8,U));
  float cov=0.;
  cov=max(cov,s3(5.05,5.9,U)*(1.-s3(6.5,7.5,U))*s3(.50,.74,B)*(.62+.5*low2));
  cov=max(cov,s3(3.3,4.6,U)*(1.-s3(5.4,6.2,U))*s3(.47,.66,B)*(.22+.42*low2));
  cov=max(cov,tubeIn*(.04+.17*low2+.5*s3(1.01,1.2,B)));
  cov=max(cov,s3(1.05,1.36,B)*s3(3.2,5.,U)*(1.-s3(12.9,13.6,U))*1.05);
  float age=max(-p,0.); float wide=.35+age*.05;
  cov=max(cov,s3(.90,1.,B)*s3(12.02,12.4,U)*(1.-s3(12.75+min(wide,.9)*.5,13.0+min(wide,1.1),U))*1.05);
  cov=max(cov,s3(.92,1.25,B)*(1.-s3(4.,5.2,U))*s3(.6,2.4,U)*(.36+.3*low2)*exp(-age*.012));
  cov=max(cov,s3(12.7,13.3,U)*(s3(.50,.86,low)*.52+.10*s3(.4,.9,low2))*(1.-s3(60.,300.,dist)*.6));
  cov=max(cov,s3(10.2,11.6,U)*(1.-s3(12.6,13.2,U))*s3(.45,.92,low)*.27);
  cov=max(cov,face*.12*s3(.5,.95,low2)*(1.-tubeIn));
  cov=max(cov,(1.-s3(2.,4.,U))*.17*s3(.62,.95,low));
  vec2 fs=st/vec2(1.,mix(1.,2.1,face)); vec3 f1=texture2D(tFoam,fs/6.3).rgb,f2=texture2D(tFoam,fs.yx/2.35+vec2(uT*.01,.1)).rgb; float bw=s3(1.02,1.22,B)*s3(2.,4.,U)*(1.-s3(12.6,13.4,U)); if(bw>.01){ vec2 wz=vec2(vS.x,vW.z+uFlow*.35+vW.y*.8); f1=mix(f1,texture2D(tFoam,wz/4.7).rgb,bw); f2=mix(f2,texture2D(tFoam,wz.yx/1.9+vec2(0.,uT*.05)).rgb,bw); } float fv=clamp(f1.r*.68+f2.r*.36,0.,1.);
  float m=smoothstep(1.-cov-.10,1.-cov+.20,fv)*s3(.0,.08,cov); float thick=s3(.55,1.,cov);
  float rel=f2.g*.55+f1.g*.45; vec3 fn=normalize(N-Tx*(f1.g-.5)*.9-Ts*(f2.g-.5)*.9); float dif=max(dot(fn,uSun)*.72+.28,0.);
  vec3 fthru=exp(-vec3(.34,.085,.075)*T*1.15);
  if(vD>.01){ vec3 q=vec3(vS.x,vW.y,vW.z)*1.5-vec3(0,uT*2.2,0),e=vec3(.25,0,0); float k0=n3_(q)+.5*n3_(q*2.7),kx=n3_(q+e)+.5*n3_((q+e)*2.7),ky=n3_(q+e.yxz)+.5*n3_((q+e.yxz)*2.7),kz=n3_(q+e.yzx)+.5*n3_((q+e.yzx)*2.7);
    fn=normalize(fn-vec3(kx-k0,ky-k0,kz-k0)*4.2*vD); dif=mix(dif,max(dot(fn,uSun)*.8+.2,0.)*(.30+.62*k0),min(vD*1.2,1.)); ao*=mix(1.,.35+.7*k0,min(vD,1.)); }
  vec3 foam=(uSunCol*dif*fthru*.36+uAmb*mix(vec3(.10,.42,.44),vec3(.62),ao))*mix(.86,.62+.5*rel,thick); foam*=mix(vec3(.80,.95,.97),vec3(1.),max(m*.7,thick)); foam=max(foam,body*1.12+uAmb*.05);
  col=mix(col,foam,m*mix(.80,.98,thick));
  // milky aerated water under and around foam
  float milk=cov*(1.-m)*.38*(1.-tubeIn*.7); col=mix(col,(uScat*1.5+.05)*(uSunCol*.42*fthru+uAmb*.4*ao),milk);
  // board contact shadow
  vec3 q=vW-uBoard.xyz; float al=dot(q,uBoardDir),ac=length(q-uBoardDir*al); col*=1.-uBoard.w*.62*exp(-pow(al/1.05,4.)-pow(ac/.42,2.));
  // aerial perspective
  col=mix(col,uHor*.92,(1.-exp(-dist/2600.))*.92);
  gl_FragColor=vec4(max(col,0.),1.);
}`.replace('void main(){', `float h3_(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3_(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3_(i),h3_(i+vec3(1,0,0)),f.x),mix(h3_(i+vec3(0,1,0)),h3_(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3_(i+vec3(0,0,1)),h3_(i+vec3(1,0,1)),f.x),mix(h3_(i+vec3(0,1,1)),h3_(i+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){`).replaceAll('textureCubeLodEXT_', 'textureLod');

export class Water {
  constructor(sky, tex, detail) {
    const xs = [], step = detail ? .22 : .34; for (let x = -24; x <= 26; x += step) xs.push(x);
    for (let x = 26, d = step; x < 1900;) { d *= 1.085; x += d; xs.push(x); } for (let x = -24, d = step; x > -1900;) { d *= 1.11; x -= d; xs.unshift(x); }
    const rows = [], outer = []; for (let z = 1.6, d = 1.6; z < 2400; d *= 1.24, z += d) outer.push(z);
    for (const z of [...outer].reverse()) rows.push([0, -z]); for (let i = 0; i < NU; i += detail ? 1 : 2) rows.push([i, 0]); if (!detail) rows.push([NU - 1, 0]); for (const z of outer) rows.push([NU - 1, z]);
    const n = rows.length, P = new Float32Array(xs.length * n * 3), I = new Uint32Array((xs.length - 1) * (n - 1) * 6); let k = 0;
    for (const x of xs) for (const r of rows) { P[k++] = x; P[k++] = r[0]; P[k++] = r[1]; } k = 0;
    for (let a = 0; a < xs.length - 1; a++) for (let b = 0; b < n - 1; b++) { const o = a * n + b; I[k++] = o; I[k++] = o + 1; I[k++] = o + n; I[k++] = o + 1; I[k++] = o + n + 1; I[k++] = o + n; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const dt = a => { const t = new THREE.DataTexture(a, NU, NB, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
    this.u = { tGeo: { value: dt(geo) }, tLight: { value: dt(new Float32Array(NU * NB * 4)) }, tWater: { value: tex.water }, tFoam: { value: tex.foam }, tEnv: { value: sky.rt.texture },
      uH: { value: 4.6 }, uTube: { value: 9 }, uX: { value: 0 }, uFlow: { value: 0 }, uT: { value: 0 }, uFade: { value: 1 }, uChop: { value: .16 }, uSun: sky.u.uSun, uSunCol: sky.u.uSunCol, uHor: sky.u.uHor,
      uAmb: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uScat: { value: new THREE.Color() }, uBoard: { value: new THREE.Vector4(0, 0, 0, 0) }, uBoardDir: { value: new THREE.Vector3(1, 0, 0) } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide })); this.mesh.frustumCulled = false;
  }
  setSpot(s) { this.light = bakeLight(s.sun); const t = this.u.tLight.value; t.image.data = this.light; t.needsUpdate = true; this.u.uAmb.value.copy(s.amb); this.u.uDeep.value.copy(s.deep); this.u.uScat.value.copy(s.scat); this.u.uH.value = s.H; }
}
