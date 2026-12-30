// The kite spot's sea. World frame: +x downwind, z runs to the beach (sand starts at Z = 0, open sea is negative), y up.
// Swell lines march to the beach, stand up and break in the shallows; a steep wind sea runs across them. Same sums in JS and GLSL.
export const K = { t: 0, H: 1.8, wind: 1, isle: null };
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
import { get, W, H, CELL, X0, Z0 } from './atoll.js';
// In the open world the reef bends the sea: the swell factor and the white water come from the atoll's own field.
const calm = (X, Z) => .15 + .85 * ss(-.2, -6, get(X, Z, 0));
export const GAP = 34, SPEED = 6.6;
// direction (radians off the wind), wavelength, height
const WS = [[.12, 14.5, .30], [-.42, 9.1, .21], [.50, 6.1, .145], [-.17, 4.1, .085], [.33, 2.7, .045]].map(([a, l, h]) => { const k = 6.2832 / l; return [Math.cos(a) * k, Math.sin(a) * k, Math.sqrt(9.8 * k), h, l]; });
export function chop(X, Z, out) {
  const g = .72 + .28 * Math.sin(X * .043 + Z * .061 - K.t * .23) * Math.sin(X * .021 - Z * .037 + 2), t = K.t; let y = 0, gx = 0, gz = 0;
  for (const [kx, kz, w, h] of WS) { const c = kx * Z - kz * X, p = kx * X + kz * Z - w * t + 1.1 * Math.sin(c * .31 + w) + .8 * Math.sin(c * .13 - w * 2), e = Math.exp(1.5 * (Math.sin(p) - 1)) * h * g * K.wind * (.62 + .38 * Math.sin(c * .19 + (kx * X + kz * Z) * .11 + w * 3)); y += e - h * g * K.wind * .37; gx += e * 1.5 * Math.cos(p) * kx; gz += e * 1.5 * Math.cos(p) * kz; }
  if (out) { out[0] = gx; out[1] = gz; } const s = ss(-1, -22, Z) * (K.isle ? calm(X, Z) : 1); return y * s;
}
// height of the swell; o: [height, white water, steepness of the face here]
export function swell(X, Z, o) {
  const th = (Z - SPEED * K.t) / GAP + .42 * Math.sin(X * .011) + .13 * Math.sin(X * .031 + 1.7), i0 = Math.floor(th); let y = 0, foam = 0;
  for (let j = -1; j < 2; j++) {
    const id = i0 + j, d = (th - id - .5) * GAP, D = Math.max(d - Z, 0), r = .5 + .5 * Math.sin(id * 2.399 + .7), al = .72 + .28 * Math.sin(X * .021 + id * 1.9) * Math.sin(X * .0083 - id * .8), bk = ss(66 + 16 * r, 44 + 10 * r, D);
    const A = K.H * (.52 + .48 * r) * al * mix(.60, 1, ss(240, 95, D)) * mix(1, .40, bk) * ss(1, 22, D), wf = mix(mix(7, 3.1, ss(190, 72, D)), 1.7, bk), c = Math.cosh(cl(d / (d > 0 ? wf : 8.2), -9, 9)); y += A / (c * c);
    foam = Math.max(foam, ss(.10, .9, bk) * ss(-15, -2, d) * ss(2.6 * wf, 1.1 * wf, d));
  }
  if (K.isle) { y *= get(X, Z, 1); foam = Math.max(foam, get(X, Z, 2) * ss(.16, .42, y / K.H)); }
  if (o) { o[0] = y; o[1] = foam; } return y;
}
export const seaY = (X, Z) => swell(X, Z) + chop(X, Z);
export const slopeZ = (X, Z) => (swell(X, Z + .5) - swell(X, Z - .5));
const f = n => n < 0 ? `(${(+n).toFixed(5)})` : (+n).toFixed(5);
export const stormGLSL = /* glsl */`
uniform float uKite, uKH, uKW, uKT; uniform float uAtoll; uniform sampler2D tAtoll; float s3k(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
vec4 atoll(vec2 q){ return textureLod(tAtoll,(q-vec2(${f(X0)},${f(Z0)}))/vec2(${f(W * CELL)},${f(H * CELL)}),0.); }
// px: size of a pixel (or a mesh cell) here in metres; waves too small to show fade out
vec3 kchop(vec2 q,float px){ float g=.72+.28*sin(q.x*.043+q.y*.061-uKT*.23)*sin(q.x*.021-q.y*.037+2.); vec3 r=vec3(0.); float p,e,c;
${WS.map(([kx, kz, w, h, l]) => `  c=${f(kx)}*q.y-${f(kz)}*q.x; p=${f(kx)}*q.x+${f(kz)}*q.y; e=.62+.38*sin(c*.19+p*.11+${f(w * 3)}); p+=1.1*sin(c*.31+${f(w)})+.8*sin(c*.13-${f(w * 2)})-${f(w)}*uKT; e*=exp(1.5*(sin(p)-1.))*${f(h)}*(1.-s3k(${f(l * .22)},${f(l * .6)},px)); r+=vec3(e-${f(h * .37)}*(1.-s3k(${f(l * .22)},${f(l * .6)},px)),e*1.5*cos(p)*vec2(${f(kx)},${f(kz)}));`).join('\n')}
  return r*g*uKW*s3k(-1.,-22.,q.y)*(uAtoll>.5?.15+.85*s3k(-.2,-6.,atoll(q).x):1.); }
vec2 kswell(vec2 q){ float th=(q.y-${f(SPEED)}*uKT)/${f(GAP)}+.42*sin(q.x*.011)+.13*sin(q.x*.031+1.7),i0=floor(th),y=0.,fo=0.;
  for(float j=-1.;j<2.;j++){ float id=i0+j,d=(th-id-.5)*${f(GAP)},D=max(d-q.y,0.),r=.5+.5*sin(id*2.399+.7),al=.72+.28*sin(q.x*.021+id*1.9)*sin(q.x*.0083-id*.8),bk=s3k(66.+16.*r,44.+10.*r,D);
    float A=uKH*(.52+.48*r)*al*mix(.60,1.,s3k(240.,95.,D))*mix(1.,.40,bk)*s3k(1.,22.,D),wf=mix(mix(7.,3.1,s3k(190.,72.,D)),1.7,bk),c=cosh(clamp(d/(d>0.?wf:8.2),-9.,9.)); y+=A/(c*c);
    fo=max(fo,s3k(.10,.9,bk)*s3k(-15.,-2.,d)*s3k(2.6*wf,1.1*wf,d)); }
  if(uAtoll>.5){ vec4 b=atoll(q); y*=b.y; fo=max(fo,b.z*s3k(.16,.42,y/uKH)); } return vec2(y,fo); }`;
