import * as THREE from '../lib/three.module.min.js';
import { geo, NU, NB, bakeLight, bedGLSL, W } from './wave.js';
import { stormGLSL, K } from './storm.js';
import { hullGLSL } from './hull.js';
// The whole ocean is one mesh. x is distance from the peel point, the second axis walks along the wave profile.
export const waveGLSL = /* glsl */`
uniform highp sampler2D tGeo, tLight; uniform float uH, uL, uTube, uX, uFlow, uT, uFade, uChop, uSets, uShore, uOut, uBrk, uRise;
float s3(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
float phaseOf(float p){p=(p+uBrk)/uL;float tb=uTube/uL;return .33*(1.-s3(14.,75.,p))+.22*(1.-s3(4.5,17.,p))+.2*(1.-s3(1.2,7.,p))+.25*(1.-s3(-1.6,2.6,p))+(1.-s3(-tb-9.,-tb,p));}
float ampOf(float p){p=(p+uBrk)/uL;return uRise*(1.-s3(20.,230.,p))*mix(.55,1.,s3(-90.,-14.,p))*uFade;}
float h1(float n){return fract(sin(n*127.1)*43758.5453);} float n1(float x){float i=floor(x);x-=i;x=x*x*(3.-2.*x);return mix(h1(i),h1(i+1.),x);}
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec2 h22(vec2 p){ vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973)); a+=dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
// round heads: x height of the nearest dome, yz its slope
vec3 dome(vec2 q){ vec2 i=floor(q),f=q-i,b=vec2(9.); float m=9.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(float(x),float(y)),d=g+.5+.36*sin(uT*1.9+6.283*h22(i+g))-f; float l=dot(d,d); if(l<m){ m=l; b=d; } } return vec3(max(1.-m*1.15,0.),b*2.3); }
// swells lined up out the back, and what is left of broken ones running up to the beach
float setAt(float z,float p,float k){ float g=(48.+24.*uL)*(k+1.)+5.*sin(k*2.3); return z+g+p*.035*sin(k*1.7)+3.*sin(p*.017+k*4.); }
float sets(float z,float p){ if(z>-12.) return 0.; float y=0.; for(float k=0.;k<7.;k++){ float d=setAt(z,p,k)/(5.5*uL+2.); float c=cosh(clamp(d*(d>0.?1.5:1.),-9.,9.)); y+=(.62-.03*k)*(1.-.25*min(k,1.)*(1.-sin(p*.011+k*2.7)))/(c*c); } return y*uSets; }
float bore(float z,float p,out float edge){ edge=0.; if(uShore<1.||z<9.) return 0.; float y=0.; for(float k=0.;k<3.;k++){ if(k>.5&&uOut>.5) break; float d=z-uShore+7.+k*15.+4.*sin(p*.045+k*2.+uX*.045)+1.6*sin((p+uX)*.21+k*5.); float w=(1.-.22*k); y+=w*s3(-7.,-.6,d)*(1.-s3(-.6,.5,d)); edge=max(edge,s3(-9.+3.*k,-.8,d)*(1.-s3(-.2,.9,d))*w); } return y*.30; }
vec4 tab(highp sampler2D t,float i,float b){float f=clamp(b/2.*${NB - 1}.,0.,${NB - 1}.001-.01);int j=int(f),k=int(clamp(i,0.,${NU - 1}.));return mix(texelFetch(t,ivec2(k,j),0),texelFetch(t,ivec2(k,j+1),0),f-float(j));}
`;
const vs = /* glsl */`
varying vec3 vW,vN,vTs; varying vec2 vS; varying vec4 vL; varying vec3 vK; varying vec3 vD; varying float vC,vP;
${waveGLSL}
${stormGLSL}
float chop(vec2 q){ return .5*sin(q.x*.21+q.y*.13+uT*.7)+.34*sin(q.x*-.33+q.y*.41+uT*1.1)+.22*sin(q.x*.77+q.y*.52-uT*1.6)+.14*sin(q.x*1.3-q.y*1.05+uT*2.1); }
float ragged(float p,float b){ float x=(p+uX)/uL; return b+(n1(x*.9)-.5+.45*(n1(x*2.6+7.)-.5))*.085*s3(.58,.78,b)*(1.-s3(.9,1.04,b)); }
vec3 surf(float p,float i,float ext,float b,out float s){
  vec4 g=tab(tGeo,i,b); float z=g.x*uH+ext; s=g.z*uH+ext; float U=i/${NU - 1}.*14.;
  float flatness=max(1.-s3(1.5,3.2,U),s3(11.,13.,U));
  float y=g.y*uH*ampOf(p);
  y+=chop(vec2(p+uX,s+uFlow))*uChop*(.18+.82*flatness)*(1.-.8*s3(4.,5.,U)*(1.-s3(11.,12.,U)));
  float e; y+=uH*sets(z,p)*uFade+bore(z,p,e);
  return vec3(p,y,z);
}
void main(){
  float p=position.x,i=position.y,ext=position.z;
  if(uKite>.5){ // open storm sea: no single wave to ride, the whole field moves
    float z=(i/${NU - 1}.-.5)*28.+ext; vec2 q=vec2(p+uX,z+uFlow); float D=length(vec2(p,z)),e=max(.12,D*.012); vec2 w=kswell(q); vec2 wx=kswell(q+vec2(e,0.)),wz=kswell(q+vec2(0.,e)); float ch=kchop(q,max(.16,D*.05)).x; vec3 P=vec3(p,w.x+ch,z),N=normalize(vec3(w.x-wx.x,e,w.x-wz.x));
    float boil=w.y; vP=.5; if(boil>.01){ vec2 o=q-vec2(0.,uT*1.2); float big=n3(vec3(o.x,P.y,o.y)*.62+vec3(0.,-uT*.7,0.)); float h=dome(o*.8+big).x*.62+dome(o*1.9+3.7).x*.38; vP=h; P+=normalize(N+vec3(.2,.55,.25))*boil*((h-.45)*.34+(big-.4)*.42); }
    vW=P; vN=N; vTs=vec3(0.,0.,1.); vS=q; vC=0.; vL=vec4(s3(.25,1.,w.x/uKH)*.32+max(ch,0.)*.22,1.,-.05,3.2); vK=vec3(14.,0.,p); vD=vec3(boil,0.,w.x/uKH); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); return; }
  float b=ragged(p,phaseOf(p)),s,s0; vec3 P=surf(p,i,ext,b,s);
  float e=max(.18,abs(p)*.012); vec3 dp=surf(p+e,i,ext,ragged(p+e,phaseOf(p+e)),s0)-surf(p-e,i,ext,ragged(p-e,phaseOf(p-e)),s0);
  float de=abs(ext)>0.?max(.8,abs(ext)*.01):0.; vec3 du=surf(p,min(i+1.,${NU - 1}.),ext+de,b,s0)-surf(p,max(i-1.,0.),ext-de,b,s0);
  vec3 N=normalize(cross(du,dp)); float U=i/${NU - 1}.*14.;
  float boil=s3(1.08,1.4,b)*s3(3.,4.5,U)*(1.-s3(12.6,13.6,U))+.55*s3(.93,1.03,b)*s3(12.1,12.5,U)*(1.-s3(12.9,13.3,U));
  float edge; bore(P.z,p,edge); vec3 q=vec3(p+uX,P.y*1.2,P.z-uT*2.);
  // broken water piles up in round heads with creases between them, rolling over each other as it comes
  if(boil>.01){ float f=1./max(uL,.45); vec2 o=vec2(p+uX,P.z-P.y*.9-uT*1.2)*f; float big=n3(q*.42*f+vec3(0.,-uT*.7,0.)); float h=dome(o*.62+big).x*.62+dome(o*1.45+3.7).x*.38; vP=h; P+=normalize(N+vec3(0.,.55,.25))*boil*((h-.45)*.20+(big-.45)*.26)*uH; } else vP=.5;
  if(edge>.01) P.y+=edge*(n3(q*2.1)-.3)*.16;
  vW=P; vN=N; vTs=normalize(du); float b0=phaseOf(p); vS=vec2(p+uX,tab(tGeo,i,b0).z*uH+ext+uFlow); vC=(tab(tGeo,i,b0).z-tab(tGeo,82.,b0).z)*uH+ext; vL=tab(tLight,i,b); vK=vec3(U,b,p); vD=vec3(boil,edge,sets(P.z,p));
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
// absorption of sea water per metre
const EXT = 'vec3(.62,.150,.125)';
export const bedColor = /* glsl */`
// the sea floor, lit through the moving surface. q: ground position, lod: blur, returns linear colour
vec3 bedColor(vec2 q,float d,float lod,vec3 sun,vec3 amb,float t){
  vec3 k=textureLod(tBed,q/7.3,lod).rgb, k2=textureLod(tBed,q.yx/2.1+.3,lod+1.).rgb, big=textureLod(tBed,q/61.,1.).rgb;
  float rf=uReef*smoothstep(.34,.60,big.g+(shoal(q.x)-.5)*.45), h=mix(k.r*.55+k2.r*.2,k.g*.75+k2.g*.35,rf);
  vec3 sand=vec3(.62,.52,.37)*(.72+.42*k.r)*(.85+.3*big.r);
  vec3 cor=mix(vec3(.105,.075,.042),vec3(.21,.145,.075),k.b); cor=mix(cor,vec3(.12,.13,.055),smoothstep(.55,.7,k2.b)); cor=mix(cor,vec3(.27,.17,.15),smoothstep(.86,.93,k.b)); cor*=.18+1.35*k.g*k.g+.3*k2.g;
  vec2 c=q/5.2; float ca=textureLod(tCaus,c+vec2(t*.021,t*.013),lod).r*textureLod(tCaus,c.yx*.83-vec2(t*.017,-t*.02),lod).g; ca=.38+3.4*ca*exp(-d*.10);
  return mix(sand,cor,rf)*(sun*ca*.34+amb*.34)*exp(-${EXT}*d*1.05);
}`;
const fs = /* glsl */`
precision highp float;
varying vec3 vW,vN,vTs; varying vec2 vS; varying vec4 vL; varying vec3 vK; varying vec3 vD; varying float vC,vP;
uniform sampler2D tWater,tFoam,tBed,tCaus,tRefl; uniform samplerCube tEnv; uniform float uH,uL,uTube,uT,uFlow,uX,uFade,uRip,uSink,uShore,uFex,uBrk,uRise; uniform vec2 uRes; uniform vec3 uSun,uSunCol,uAmb,uDeep,uScat,uHor,uFog; uniform vec4 uBoard; uniform vec3 uBoardDir; uniform float uReach;
${bedGLSL}
${stormGLSL}
${hullGLSL}
float s3(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
float phaseOf(float p){p=(p+uBrk)/uL;float tb=uTube/uL;return .33*(1.-s3(14.,75.,p))+.22*(1.-s3(4.5,17.,p))+.2*(1.-s3(1.2,7.,p))+.25*(1.-s3(-1.6,2.6,p))+(1.-s3(-tb-9.,-tb,p));}
float ampOf(float p){p=(p+uBrk)/uL;return uRise*(1.-s3(20.,230.,p))*mix(.55,1.,s3(-90.,-14.,p))*uFade;}
float h3_(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3_(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3_(i),h3_(i+vec3(1,0,0)),f.x),mix(h3_(i+vec3(0,1,0)),h3_(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3_(i+vec3(0,0,1)),h3_(i+vec3(1,0,1)),f.x),mix(h3_(i+vec3(0,1,1)),h3_(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec2 h22(vec2 p){ vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973)); a+=dot(a,a.yzx+33.33); return fract((a.xx+a.yz)*a.zy); }
// round heads: x height of the nearest dome, yz its slope
vec3 dome(vec2 q){ vec2 i=floor(q),f=q-i,b=vec2(9.); float m=9.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(float(x),float(y)),d=g+.5+.36*sin(uT*1.9+6.283*h22(i+g))-f; float l=dot(d,d); if(l<m){ m=l; b=d; } } return vec3(max(1.-m*1.15,0.),b*2.3); }
${bedColor}
void main(){
  float hullD=9.; if(uHullOn>.5){ if(inHull(vW)) discard; hullD=hullGap; }
  float U=vK.x,B=vK.y,p=vK.z; vec3 V=cameraPosition-vW; float dist=length(V); V/=dist; float iL=1./max(uL,.45);
  vec3 N=normalize(vN); vec3 Ts=normalize(vTs-N*dot(vTs,N)+vec3(0.,0.,1e-5)), Tx=cross(Ts,N); if(Tx.x<0.) Tx=-Tx;
  float face=s3(.25,.8,1.-N.y); vec2 st=vS; if(U<7.4) st.y=U>4.5?vC-uFlow*.55:vC+uFlow;   // the thrown lip and the back flow on their own
  float flats=s3(11.5,12.5,U);
  // --- surface texture: wind ripples on the flats, long glassy threads where water is drawn up the face
  vec4 a=texture2D(tWater,st*iL/vec2(mix(17.,3.6,face),mix(9.,15.,face))+vec2(uT*.006,0.));
  vec4 b=texture2D(tWater,vec2(st.y,-st.x)*iL/vec2(mix(3.3,9.,face),mix(6.8,1.6,face))+vec2(.3,uT*.011));
  float th1=texture2D(tWater,vec2(st.x/1.55,st.y/17.)*iL).b, th2=texture2D(tWater,vec2(st.x/.47+.3,st.y/9.)*iL).b; float thr=(th1*.6+th2*.4-.5)*face*(.35+.65*texture2D(tFoam,st*iL/vec2(9.,31.)).b)*.30*(.3+1.2*texture2D(tFoam,st*iL/vec2(23.,40.)).b);
  vec4 c=texture2D(tWater,st.yx/47.+vec2(uT*.004,.2)); vec4 d=texture2D(tWater,st/vec2(.93,mix(.93,2.4,face))+uT*.02); float gust=texture2D(tFoam,st/113.).b;
  vec2 sl=(a.xy-.502)*.62+vec2(-b.y+.502,b.x-.502)*mix(.5,.30,face)+(c.xy-.502)*.60*(1.-face)+(d.xy-.502)*.30*exp(-dist*.06)*gust;
  sl.x*=mix(.55,1.,face); sl*=uRip*mix(.55+.9*gust,.50,face)*(1.-.45*s3(18.,160.,dist)-.25*s3(160.,900.,dist)); 
  // glassy water seen low: long thin bands lying along the crests, bright sky one side and deep blue the other
  { vec2 lo=vec2(texture2D(tWater,st*iL/vec2(9.5,1.9)+vec2(uT*.010,uT*.016)).g,texture2D(tWater,st*iL/vec2(4.1,.72)+vec2(.4,-uT*.03)).g)-.502; sl.x*=mix(1.,.55,flats); sl.y+=(lo.x*.75+lo.y*.45*exp(-dist*.035))*flats*uRip*(1.-.4*s3(200.,900.,dist)); }
  float hgt=a.z*.5+b.z*.35+c.z*.15;
  sl.x+=(texture2D(tWater,vec2(st.x/1.55,st.y/17.)*iL).r-.5)*face*.30*uRip; vec3 n=normalize(N-Tx*sl.x*1.25-Ts*sl.y*1.25); vec3 kc=vec3(0.);
  if(uKite>.5){ float px=max(fwidth(vS.x),fwidth(vS.y)); kc=kchop(vS,px); n=normalize(vec3(N.x-kc.y*N.y,N.y,N.z-kc.z*N.y)-Tx*sl.x*1.05-Ts*sl.y*1.05); }
  // --- foam cover is needed by every branch
  float crst=uKite>.5?0.:vD.z; float low=texture2D(tFoam,st/67.).b, low2=texture2D(tFoam,st.yx*iL/23.+.37).b;
  float tubeIn=s3(.62,.8,B)*s3(7.,8.,U)*(1.-s3(12.2,12.8,U));
  float cov=0.; float shoalX=shoal(vS.x);
  float lipS=s3(5.05,5.9,U)*(1.-s3(6.7,7.5,U))*s3(.50,.74,B)*mix(.35,1.,s3(.8,3.2,dist));
  float drop=s3(5.7,6.9,U); cov=max(cov,lipS*(.30+.34*low2+.20*s3(.9,1.05,B)+.45*s3(6.35,6.75,U)+.62*drop*drop*s3(.84,1.02,B)*(.7+.6*low2)));
  cov=max(cov,s3(3.3,4.6,U)*(1.-s3(5.4,6.2,U))*s3(.47,.66,B)*(.16+.38*low2));
  cov=max(cov,tubeIn*(.02+.13*low2+.5*s3(1.01,1.2,B)));
  cov=max(cov,s3(1.05,1.36,B)*s3(3.2,5.,U)*(1.-s3(12.9,13.6,U))*1.05);
  float age=max(-(p+uBrk)*iL,0.); float wide=.35+age*.05; float lace=.62+.5*low2;
  cov=max(cov,s3(.90,1.,B)*s3(12.02,12.4,U)*(1.-s3(12.55+min(wide,.9)*.4,13.0+min(wide,1.1),U))*lace);
  cov=max(cov,s3(.92,1.25,B)*(1.-s3(4.,5.2,U))*s3(.6,2.4,U)*(.36+.3*low2)*exp(-age*.012));
  cov=max(cov,s3(12.7,13.3,U)*(s3(.56,.90,low)*.46*uRip+.08*s3(.4,.9,low2))*(1.-s3(60.,300.,dist)*.6));
  cov=max(cov,s3(10.2,11.6,U)*(1.-s3(12.6,13.2,U))*s3(.5,.95,low)*.24*uRip);
  cov=max(cov,face*.10*s3(.5,.95,low2)*(1.-tubeIn));
  cov=max(cov,uReef*s3(.72,.95,shoalX)*s3(9.6,11.,U)*(1.-s3(13.,14.,U))*(.12+.34*low2));      // boils where the ledge comes up
  cov=max(cov,s3(.40,.58,crst)*(.34+.5*low2)*s3(20.,90.,dist));
  cov=max(cov,vD.y*1.02);
  if(uKite>.5){ // whitecaps where the wind sea is steepest, spindrift streaks drawn out down the wind behind them
    vec2 wq=vec2(vS.x-uT*2.2,vS.y); float patchy=texture2D(tFoam,wq/71.).b*.6+texture2D(tFoam,wq.yx/29.+.3).b*.4, cap=s3(.20,.46,kc.x/uKW+(patchy-.5)*.75), gate=s3(.44,.72,texture2D(tFoam,vec2(wq.x/97.,wq.y/43.)+.2).b*.6+texture2D(tFoam,wq/17.).b*.4), wy=wq.y+3.2*(texture2D(tFoam,wq/53.).b-.5)+1.2*(texture2D(tFoam,wq/11.).b-.5), str=texture2D(tFoam,vec2(wq.x/31.,wy/5.3)).b, str2=texture2D(tFoam,vec2(wq.x/9.,wy/1.7)).b;
    cov=max(cov*.6,cap*(.42+.55*low2)*s3(.32,.62,patchy)); cov=max(cov,s3(.46,.86,str*.55+str2*.45)*(.26+.34*uKW)*(.25+1.1*gate)); cov=max(cov,s3(.62,1.,vD.z)*(1.-vD.x)*.50*low2*2.); cov*=s3(.22,.52,uKW); cov=max(cov,vD.x*(.6+.5*low2)); if(hullD<1.6) cov=max(cov,(1.-s3(.05,1.5,hullD+(low2-.5)*.9))*uHullOn*.62); }
  if(uKite>.5&&uIsle.z>1.){ float sh=offsh(vS)+1.7*sin(vS.x*.13+vS.y*.17+uT*.6)+.9*sin(vS.x*.37-vS.y*.29-uT*.9); cov=max(cov,(1.-s3(.5,8.,sh))*(.24+.5*low2)); }
  if(uShore>1.){ float w=vW.z-uShore; float sw=2.6*sin(vS.x*.12+uT*.55)+1.5*sin(vS.x*.31-uT*.8); cov=max(cov,s3(-8.,-1.,w+sw)*(.25+.5*low2)); }
  vec2 fsq=st*mix(1.,iL,.6)/vec2(1.,mix(1.,2.1,face)); if(U>4.6&&U<7.4) fsq=st*iL/vec2(.55,mix(1.,3.2,s3(.55,.8,B)));
  vec3 f1=texture2D(tFoam,fsq/6.3).rgb,f2=texture2D(tFoam,fsq.yx/2.35+vec2(uT*.01,.1)).rgb; float bw=max(s3(1.02,1.22,B)*s3(2.,4.,U)*(1.-s3(12.6,13.4,U)),s3(.1,.4,vD.y)); if(bw>.01){ vec2 wz=vec2(vS.x,vW.z+uFlow*.35-vW.y*.8)*mix(1.,iL,.6); f1=mix(f1,texture2D(tFoam,wz/4.7).rgb,bw); f2=mix(f2,texture2D(tFoam,wz.yx/1.9+vec2(0.,uT*.05)).rgb,bw); } float fv=clamp(f1.r*.68+f2.r*.36,0.,1.);
  float near0=exp(-dist*.035); float fz=texture2D(tFoam,fsq/.83+f1.rg*.05).g, fine=mix(.42,fz,near0);
  float thick=s3(.55,1.,cov), aa=clamp(fwidth(fv)*.9,.03,.30); float m=smoothstep(1.-cov-.07-aa,1.-cov+.15+aa,fv+(fine-.42)*.16)*s3(.0,.08,cov); m*=mix(1.,mix(.62+.50*fine,1.,s3(.25,.9,m)),near0*(1.-thick));
  m=max(m,s3(.22,.62,vD.x)*(.86+.14*fine));
  // ============ seen from below: Snell's window, a silver ceiling around it, white water as a glowing cloud
  if(uSink>.5&&dot(N,V)<0.){
    vec3 nn=-normalize(N-Tx*sl.x*1.7-Ts*sl.y*1.7+vec3(0.,1e-4,0.)); vec3 I=-V, r=refract(I,nn,1.33); vec3 fog=uFog*(.55+.75*max(I.y,0.));
    vec3 col; if(dot(r,r)>.01){ float ct=max(dot(I,-nn),0.); float F=s3(.70,.655,ct); vec3 e=textureLod(tEnv,vec3(r.x,abs(r.y)+.02,r.z),1.).rgb; e+=uSunCol*5.*pow(max(dot(r,uSun),0.),260.); col=mix(e*vec3(.62,.92,.95),fog,F); } else { vec3 rr=reflect(I,nn); col=fog*(.8+.9*hgt)+uScat*uSunCol*.10*s3(.4,.75,hgt); col+=uFog*.35*max(-rr.y,0.); }
    float cl=max(m,s3(.35,.95,cov)*.85); col=mix(col,(uFog*.6+uAmb*vec3(.30,.40,.42)+uSunCol*vec3(.10,.14,.15))*(.35+1.1*fv),cl);
    col=mix(fog,col,exp(-dist*.085)); gl_FragColor=vec4(max(col,0.),1.); return;
  }
  if(dot(n,V)<.02) n=normalize(n+V*(.04-dot(n,V)));
  // --- light inside the water: vL.x = metres of water between this point and the sun
  float T=vL.x*uH, ao=clamp(vL.y*1.25,0.,1.); vec3 ext=vec3(.80,.262,.225); vec3 thru=exp(-ext*max(T*(.72+.75*hgt)*(1.-thr*1.1),0.));
  float clear=exp(-T*3.); float back=pow(max(dot(-V,uSun),0.),3.); float lit=1.-exp(-T*2.2);
  vec3 body=uScat*uSunCol*thru*lit*(.25+.55*back)*(.66+.68*hgt)*(1.+thr*1.5);
  body+=uDeep*(uAmb*(.35+.9*ao)*.9+uSunCol*(1.-lit)*.30*(.7+.6*hgt))*(1.+thr*1.1);
  body+=uScat*uSunCol*vec3(.4,.85,1.)*.042*lit*exp(-T*.06)*(1.+thr*2.2);
  vec3 dark=uDeep*uAmb*(.35+.9*ao)+uScat*uSunCol*thru*lit*.12;
  // --- the sea floor through the surface
  vec3 rf=refract(-V,n,.752); float dp=depthOf(vS)+max(vW.y,-.5); if(uKite>.5&&uIsle.z>1.){ float sh=offsh(vS); dp=min(dp,(sh<38.?clamp(.10+sh*.07,.03,1.5+.9*(low2-.5)):1.5+11.*s3(38.,64.,sh))+max(vW.y,-.4)*.5); } if(uShore>1.) dp=min(dp,max(.0,(uShore-vW.z)*.055+.02)+.25*step(vW.z,uShore));
  float Lp=dp/max(-rf.y,.18); if(rf.y<-.02&&(U>9.4||U<4.2)&&Lp<14.){ vec2 q=vec2(vS.x+rf.x*Lp,vW.z+uFlow+rf.z*Lp+(U<11.?vW.y*.0:0.)); vec3 tr=exp(-${EXT}*Lp); vec3 bed=bedColor(q,dp,clamp(log2(1.+dist*.05/max(V.y,.12)),0.,6.),uSunCol*max(uSun.y,.25)*mix(clear,1.,.35),uAmb,uT); float k=exp(-Lp*.22); body=body*(1.-k*.85)+bed*tr; }
  // --- reflections. On the flats the wave itself stands in the mirror, with a hard torn edge against the sky
  vec3 R=reflect(-V,n); float NV=clamp(dot(n,V),0.,1.); float F=.02+.98*pow(1.-NV,mix(uFex,5.,face*(1.-s3(11.4,12.6,U)))); float crest=s3(.34,.52,crst); { float far=s3(14.,90.,dist)*s3(12.3,13.,U)+s3(14.,90.,dist)*(1.-s3(.5,3.,U)); far=min(far,1.);
    float band=texture2D(tFoam,vec2(vS.x/120.,vW.z/9.)).b*.55+texture2D(tWater,vec2(vS.x/38.,vW.z/2.7)).b*.45;      // wind-shivered bands: many small facets tip the mirror down into the blue
    F*=mix(1.,mix(uFex<3.?.13:.34,1.,s3(uFex<3.?.50:.38,uFex<3.?.98:.74,band+.20*s3(700.,2000.,dist)+.5*crest)),far*.8); }

  float an=atan(R.y,R.z+1e-5); float open=s3(vL.z-.05,vL.z+.10,an)*(1.-s3(vL.w-.12,vL.w+.05,an));
  open=max(open*s3(-.05,.03,R.y),s3(.62,.93,R.x)*.85*step(-.02,R.y));
  open=max(open,.80*max(s3(12.3,13.,U),1.-s3(3.,4.4,U)));      // on the flats a ray that dips under the horizon finds more bright ripples
  vec3 wall=mix(dark,uHor*vec3(.05,.07,.09),.45)+uScat*uSunCol*.05*exp(-ext*1.6);
  float aw=min(fwidth(R.y/min(R.z,-.02)),1.); if(uKite<.5&&U>10.9&&R.z<-.02){ float t=max(vW.z-uH*.12,uH*.05)/-R.z, hp=p+R.x*t, hy=vW.y+R.y*t, hb=phaseOf(hp); float top=uH*ampOf(hp)*mix(mix(.78,1.,s3(0.,.33,hb)),.60,s3(1.,1.7,hb)); float sf=top*(.05+.95*s3(9.,60.,dist))+.07+min(aw*max(vW.z-uH*.12,0.)*1.3,top*.6); float hit=1.-s3(top-sf,top+sf,hy); hit*=s3(10.9,11.6,U)*s3(-.9*top-.3,.05,hy);
    float up=clamp(hy/max(top,.1),0.,1.); vec3 wc=dark*.9+uScat*uSunCol*(.05+.32*up*up)*s3(.1,.5,hb)*(1.-s3(.8,1.,hb)); vec3 wf=(uSunCol*.24+uAmb*.45); wc=mix(wc,wf*(.75+.4*low2),max(s3(1.05,1.3,hb),s3(.8,.95,hb)*s3(.75,.95,up)*.6)); wall=mix(wall,wc,hit); open=mix(open,1.-hit,s3(10.9,11.6,U)); }
  open=max(open,s3(.80,.93,vW.y/max(uH*ampOf(p),.1))*s3(-.05,.2,N.y)*.92*(1.-s3(8.,10.,U)));   // along the very top of the wave there is only sky to mirror
  float rough=clamp(log2(1.+dist*.03),0.,2.6);
  vec3 env=textureLod(tEnv,vec3(R.x,abs(R.y)+.004,R.z),rough).rgb;
  if(uFex<3.) env*=mix(vec3(1.),vec3(.74,.87,1.),s3(14.,90.,dist)*(1.-s3(600.,1800.,dist)));
  vec3 mirror=mix(wall,env,open);
  vec4 rs=texture2D(tRefl,gl_FragCoord.xy/uRes+vec2(sl.x,sl.y*1.6)*vec2(.05,.09)*s3(1.2,.0,.4/dist)); float near=exp(-pow(length(vW-uBoard.xyz)/uReach,4.)); float Fb=F; if(rs.a>.01){ float ra=rs.a*near*uBoard.w; mirror=mix(mirror,rs.rgb/max(rs.a,.01),ra); Fb=mix(F,max(F,.17),ra); }
  vec3 col=mix(body,mirror,Fb);
  vec3 Hh=normalize(V+uSun+vec3(0.,1e-4,0.)); float nh=max(dot(n,Hh),0.); float gl=mix(1500.,240.,s3(4.,200.,dist));
  col+=uSunCol*clear*(pow(nh,gl)*2.6*(gl/500.)+pow(nh,70.)*.05)*(.02+.98*pow(1.-clamp(dot(V,Hh),0.,1.),5.))*9.*step(0.,dot(N,uSun)+.25);
  vec3 fthru0=exp(-vec3(.34,.085,.075)*T);
  // --- the falling sheet: streaked, half see-through, torn open at the edge
  if(lipS>.01){ vec2 sq=st*iL+vec2(texture2D(tFoam,st*iL/9.).b*.5,0.); float str=texture2D(tFoam,sq/vec2(2.3,13.)).b*.45+texture2D(tFoam,sq/vec2(.9,7.)).r*.40+texture2D(tFoam,sq/vec2(.31,3.4)+.4).r*.35; vec3 veil=(uScat*2.0+vec3(.055,.065,.07))*(uSunCol*.36*exp(-ext*T*.45)+uAmb*.44); col=mix(col,veil,lipS*s3(.22,.95,str)*.85); col=mix(col,uSunCol*.20*fthru0+uAmb*.42,lipS*s3(.62,.98,str)*.8); }
  // --- foam shading
  float rel=f2.g*.55+f1.g*.45; vec3 fn=normalize(N-Tx*(f1.g-.5)*.9-Ts*(f2.g-.5)*.9); float dif=max(dot(fn,uSun)*.72+.28,0.);
  vec3 fthru=exp(-vec3(.34,.085,.075)*T*1.15); float vb=max(vD.x,vD.y*.9);
  float crease=0.; if(vb>.01){ vec2 q=vec2(vS.x,vW.z-vW.y*.9-uT*1.2)*mix(1.,iL,.6); q+=.22*(vec2(f1.g,f2.g)-.5); float fk=exp(-dist*.06),fj=exp(-dist*.02); vec3 a0=dome(q*1.45+3.7),a1=dome(q*3.3+1.3),a2=dome(q*7.6+5.1); float k0=a0.x*.45+a1.x*.33*mix(.5,1.,fj)+a2.x*.22*fk+.11*(1.-fk); vec2 gr=a0.yz*.34+a1.yz*.30*fj+a2.yz*.26*fk;
    fn=normalize(mix(fn,normalize(N+vec3(0.,.55,.3)),.6*min(vb,1.))-(vec3(gr.x,0.,0.)+vec3(0.,-.67,.74)*gr.y)*.62*vb); float hd=clamp(k0*.72+vP*.34,0.,1.); crease=(1.-s3(.18,.62,hd))*min(vb*1.2,1.);
    dif=mix(dif,max(dot(fn,uSun)*.60+.42,0.)*(.72+.36*hd),min(vb*1.2,1.)); ao*=mix(1.,(.70+.36*hd)*(.84+.16*fn.y),min(vb,1.)); }
  vec3 foam=(uSunCol*dif*fthru*.36+uAmb*mix(vec3(.10,.42,.44),vec3(.62),ao))*mix(.86,mix(.62+.5*rel,.98+.10*rel,min(vb*1.5,1.)),thick); foam*=mix(vec3(1.),vec3(.60,.80,.84),crease)*mix(vec3(.80,.95,.97),vec3(1.),max(m*.7,thick))*mix(1.,.80+.42*fine,near0*.8); foam=max(foam,body*1.12+uAmb*.05);
  col=mix(col,foam,m*mix(.80,.98,thick));
  float milk=cov*(1.-m)*.36*(1.-tubeIn*.7); col=mix(col,(uScat*1.5+.05)*(uSunCol*.42*fthru+uAmb*.4*ao),milk);
  // board contact shadow
  vec3 q=vW-uBoard.xyz; float al=dot(q,uBoardDir),ac=length(q-uBoardDir*al); col*=1.-uBoard.w*.55*exp(-pow(al/(uReach*.2333),4.)-pow(ac/(uReach*.0889),2.));
  // aerial perspective
  col=mix(col,uHor*.94,(1.-exp(-dist/2100.))*.95);
  float al2=1.; if(uShore>1.) al2=1.-s3(uShore+1.,uShore+7.,vW.z); if(al2<.01) discard;
  col=clamp(col,0.,60.); if(!(col.r+col.g+col.b<200.)) col=uDeep;
  gl_FragColor=vec4(col,1.);
}`;

export class Water {
  constructor(sky, tex, detail) {
    const xs = [], step = detail ? .20 : .32; for (let x = -24; x <= 26; x += step) xs.push(x);
    for (let x = 26, d = step; x < 1900;) { d *= 1.085; x += d; xs.push(x); } for (let x = -24, d = step; x > -1900;) { d *= 1.11; x -= d; xs.unshift(x); }
    const back = [], front = []; for (let z = 1.4, d = 1.4; z < 2600; z += d) { back.push(z); d = z < 420 ? Math.min(d * 1.16, detail ? 2.6 : 4) : d * 1.25; } for (let z = 1.1, d = 1.1; z < 2400; z += d) { front.push(z); d = z < 150 ? Math.min(d * 1.1, 1.7) : d * 1.24; }
    const rows = []; for (const z of [...back].reverse()) rows.push([0, -z]); for (let i = 0; i < NU; i += detail ? 1 : 2) rows.push([i, 0]); if (!detail) rows.push([NU - 1, 0]); for (const z of front) rows.push([NU - 1, z]);
    const n = rows.length, P = new Float32Array(xs.length * n * 3), I = new Uint32Array((xs.length - 1) * (n - 1) * 6); let k = 0;
    for (const x of xs) for (const r of rows) { P[k++] = x; P[k++] = r[0]; P[k++] = r[1]; } k = 0;
    for (let a = 0; a < xs.length - 1; a++) for (let b = 0; b < n - 1; b++) { const o = a * n + b; I[k++] = o; I[k++] = o + 1; I[k++] = o + n; I[k++] = o + 1; I[k++] = o + n + 1; I[k++] = o + n; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    const dt = a => { const t = new THREE.DataTexture(a, NU, NB, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }, v = value => ({ value });
    this.u = { tGeo: v(dt(geo)), tLight: v(dt(new Float32Array(NU * NB * 4))), tWater: v(tex.water), tFoam: v(tex.foam), tBed: v(tex.bed), tCaus: v(tex.caustic), tRefl: v(null), tEnv: v(sky.rt.texture), uKite: v(0), uKH: v(1.8), uKW: v(1), uKT: v(0),
      uH: v(3), uL: v(1), uTube: v(9), uX: v(0), uFlow: v(0), uT: v(0), uFade: v(1), uChop: v(.1), uSets: v(1), uShore: v(0), uOut: v(0), uBrk: v(0), uRise: v(1), uDep: v(3), uReef: v(1), uRip: v(1), uFex: v(5), uSink: v(0), uRes: v(new THREE.Vector2(1, 1)), uSun: sky.u.uSun, uSunCol: sky.u.uSunCol, uHor: sky.u.uHor,
      uAmb: v(new THREE.Color()), uDeep: v(new THREE.Color()), uScat: v(new THREE.Color()), uFog: v(new THREE.Color()), uBoard: v(new THREE.Vector4(0, 0, 0, 0)), uBoardDir: v(new THREE.Vector3(1, 0, 0)), uReach: v(4.5), uHull: v(new THREE.Matrix4()), uHullOn: v(0), uIsle: v(new THREE.Vector4()) };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide })); this.mesh.frustumCulled = false;
  }
  // call after setWave: refreshes the profile, the light table and the colours
  setSpot(s) {
    const u = this.u; u.tGeo.value.needsUpdate = true; this.light = bakeLight(s.sun); const t = u.tLight.value; t.image.data = this.light; t.needsUpdate = true;
    u.uAmb.value.copy(s.amb); u.uDeep.value.copy(s.deep); u.uScat.value.copy(s.scat); u.uFog.value.copy(s.scat).multiply(s.sunCol).multiplyScalar(.30).add(s.deep.clone().multiply(s.amb).multiplyScalar(1.3)); u.uRip.value = s.rip; u.uFex.value = s.fex; u.uShore.value = s.shore || 0; this.size(s);
  }
  size(s) { const u = this.u; u.uKite.value = s.kite ? 1 : 0; u.uKH.value = K.H; u.uKW.value = K.wind; u.uH.value = W.H; u.uL.value = W.L; u.uDep.value = W.dep; u.uReef.value = W.reef; u.uChop.value = .13 * s.chop * Math.min(1, .35 + W.H * .2); }
}
