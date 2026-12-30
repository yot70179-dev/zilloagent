import * as THREE from '../lib/three.module.min.js';
import { bedGLSL } from './wave.js';
import { bedColor } from './water.js';
const v = value => ({ value });
// The floor you see when the camera is under water: same height sums and same picture as the one seen through the surface.
export class Bed {
  constructor(water, tex) {
    const g = new THREE.PlaneGeometry(90, 90, 150, 150).rotateX(-Math.PI / 2), w = water.u; this.u = { tBed: v(tex.bed), tCaus: v(tex.caustic), uC: v(new THREE.Vector2()), uMin: v(3.1), uDep: w.uDep, uReef: w.uReef, uX: w.uX, uFlow: w.uFlow, uT: w.uT, uSunCol: w.uSunCol, uAmb: w.uAmb, uFog: w.uFog, uSun: w.uSun };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: `uniform sampler2D tBed; uniform vec2 uC; uniform float uX,uFlow,uMin; varying vec3 vW; varying vec2 vQ; varying float vH; ${bedGLSL}
      void main(){ vec3 P=position; P.xz+=uC; vQ=P.xz+vec2(uX,uFlow); vec3 k=textureLod(tBed,vQ/7.3,2.).rgb; float big=textureLod(tBed,vQ/61.,1.).g, rf=uReef*smoothstep(.34,.60,big+(shoal(vQ.x)-.5)*.45); vH=mix((k.r-.5)*.12,k.g*.75-.2,rf); P.y=-max(depthOf(vQ),uMin)+vH; vW=P; gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: `precision highp float; uniform sampler2D tBed,tCaus; uniform vec3 uSunCol,uAmb,uFog,uSun; uniform float uT; varying vec3 vW; varying vec2 vQ; varying float vH; ${bedGLSL} ${bedColor}
      void main(){ vec3 V=vW-cameraPosition; float d=length(V); vec3 n=normalize(cross(dFdy(vW),dFdx(vW))); if(n.y<0.) n=-n; vec3 c=bedColor(vQ,max(-vW.y,0.),clamp(log2(1.+d*.10),0.,4.),uSunCol*max(uSun.y,.25)*(.35+.9*max(dot(n,uSun),0.)),uAmb*(.6+.5*n.y),uT)*1.15; gl_FragColor=vec4(mix(uFog*(.55+.75*max(V.y/d,0.)),c,exp(-d*.085)),1.); }` }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
  }
}
// Dry land for the sand spot: wet edge, beach, vegetated dunes and a low sandstone cliff, streaming past as you ride.
export class Shore {
  constructor(water, tex) {
    const P = [], I = [], xs = [], zs = []; for (let x = -900, d = 14; x < 900; x += d) { d = Math.abs(x) < 70 ? 2.2 : Math.min(26, 2.2 + (Math.abs(x) - 70) * .07); xs.push(x); } for (let z = -3; z < 230; z += z < 12 ? .8 : z < 90 ? 1.7 : 8) zs.push(z);
    for (const x of xs) for (const z of zs) P.push(x, 0, z); const n = zs.length; for (let a = 0; a < xs.length - 1; a++) for (let b = 0; b < n - 1; b++) { const o = a * n + b; I.push(o, o + 1, o + n, o + 1, o + n + 1, o + n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const w = water.u;
    this.u = { tSand: v(tex.sand), tRock: v(tex.coral), tFoam: w.tFoam, tEnv: w.tEnv, uShore: w.uShore, uX: w.uX, uT: w.uT, uSun: w.uSun, uSunCol: w.uSunCol, uAmb: w.uAmb, uHor: w.uHor, uFlat: v(0), uMan: v(new THREE.Vector3()), uKite: w.uKite };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: `uniform float uShore,uX,uFlat; varying vec3 vW; varying float vZ,vG;
      float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n2(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
      float land(float X,float z){ float y=-.12+z*.042+.25*smoothstep(16.,24.,z); float d=smoothstep(34.,52.,z); y+=d*(1.6+2.6*n2(vec2(X*.045,z*.05))+.9*n2(vec2(X*.16,z*.17))); float e=66.+16.*n2(vec2(X*.012,3.)); y+=smoothstep(e,e+7.,z)*(11.+9.*n2(vec2(X*.018,9.))+2.*n2(vec2(X*.2,z*.2))); if(uFlat>.5) y=min(-.12+z*.042,1.3+.4*n2(vec2(X*.045,z*.05))); return y; }
      void main(){ float X=mod(position.x+uX,4000.); vec3 P=position; vZ=P.z; P.y=land(X,P.z); vG=X; P.z+=uShore; vW=P; gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`,
      fragmentShader: `precision highp float; uniform sampler2D tSand,tRock,tFoam; uniform samplerCube tEnv; uniform vec3 uSun,uSunCol,uAmb,uHor,uMan; uniform float uT,uKite,uFlat; varying vec3 vW; varying float vZ,vG;
      void main(){ vec3 V=cameraPosition-vW; float d=length(V); V/=d; vec3 n=normalize(cross(dFdy(vW),dFdx(vW))); if(n.y<0.) n=-n; vec2 q=vec2(vG,vZ);
        vec3 k=texture2D(tSand,q/2.7).rgb, k2=texture2D(tSand,q.yx/19.).rgb; k*=k; k2*=k2; float g=dot(k,vec3(.33))/.20*.5+.5; vec3 sand=mix(vec3(.56,.455,.315),vec3(.71,.655,.555),uFlat)*mix(1.,g,.55)*(.75+dot(k2,vec3(1.2)));
        float foot=texture2D(tFoam,q/3.1).g; sand*=.86+.26*foot*smoothstep(9.,16.,vZ);
        float veg=smoothstep(.42,.62,texture2D(tFoam,q/27.).b+.35*(texture2D(tFoam,q/4.3).r-.5))*smoothstep(38.,50.,vZ); vec3 gr=mix(vec3(.055,.085,.028),vec3(.17,.17,.075),texture2D(tFoam,q/1.7).g); vec3 c=mix(sand,gr,veg*.9);
        float st=(1.-smoothstep(.55,.80,n.y))*smoothstep(55.,64.,vZ); vec3 r1=mix(texture2D(tRock,vec2(vG/29.,vW.y/17.+vG*.004)).rgb,texture2D(tRock,vec2(vG/7.3+.4,vW.y/5.1)).rgb,.45); r1*=r1; r1*=.62+.6*texture2D(tFoam,vec2(vG/47.,vW.y/60.)).b; c=mix(c,r1*vec3(1.15,1.0,.82)*1.25,st);
        float w=vZ+1.4*sin(vG*.12+uT*.5)+.8*sin(vG*.31-uT*.75), wet=1.-smoothstep(3.,9.5,w); c*=mix(1.,.36,wet);
        // the runner's shadow, thrown away from the sun, darkest under the feet
        float shd=0.; if(uMan.z>.01){ vec2 sd=-normalize(uSun.xz+1e-4), o=vW.xz-uMan.xy; float len=min(1.75*length(uSun.xz)/max(uSun.y,.1),6.), al=clamp(dot(o,sd),0.,len), ac=length(o-sd*al); float bw=.17+.13*smoothstep(.35,.55,al/len)*(1.-smoothstep(.75,.9,al/len)); shd=uMan.z*(1.-smoothstep(bw*.55,bw+.05+.05*al,ac))*.85; c*=1.-uMan.z*.35*exp(-dot(o,o)*7.); }
        c*=uSunCol*max(dot(n,uSun),0.)*(1.-shd)*.42+uAmb*(.35+.25*n.y); float F=.03+.97*pow(1.-max(dot(n,V),0.),5.); vec3 R=reflect(-V,normalize(mix(n,vec3(0,1,0),.9))); c=mix(c,textureLod(tEnv,vec3(R.x,abs(R.y)+.01,R.z),1.5).rgb,F*wet*.8);
        float sw=1.-smoothstep(1.2,4.4,w); c=mix(c,uSunCol*.24+uAmb*.5,smoothstep(.55,.8,texture2D(tFoam,q/2.2).r+sw*.5-.2)*sw);
        gl_FragColor=vec4(mix(mix(c,vec3(dot(c,vec3(.33)))*.8,uKite*.45),uHor*.92,1.-exp(-d/mix(1500.,430.,uKite))),1.); }` })); this.mesh.frustumCulled = false;
  }
}
