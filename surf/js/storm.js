// The kite spot's sea. World frame: +x downwind, z runs to the beach (sand starts at Z = 0, open sea is negative), y up.
// Swell lines march to the beach, stand up and break in the shallows; a steep wind sea runs across them. Same sums in JS and GLSL.
export const K = { t: 0, H: 1.8, wind: 1, isle: null };
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
// An island bends the sea: swell stands up on its reef (RF metres off the shoreline, open-sea side only), breaks, and lies down in its lee.
export const RF = 38; export const shape = (a, s) => 1 + .16 * Math.sin(2 * a + s) + .09 * Math.sin(3 * a + 1.7 * s) + .05 * Math.sin(5 * a + 2.3 * s);
export const offShore = (i, X, Z) => { const dx = X - i.x, dz = Z - i.z; return Math.hypot(dx, dz) - i.R * shape(Math.atan2(dz, dx), i.s); };
export const deep = s => s < RF ? Math.max(0, Math.min(.10 + s * .07, 1.5)) : 1.5 + 11 * ss(RF, RF + 26, s);
function bend(X, Z) { const i = K.isle, dx = X - i.x, dz = Z - i.z, r = Math.hypot(dx, dz), s = offShore(i, X, Z), ex = ss(.15, .75, -dz / Math.max(r, 1)), br = ss(RF + 4, RF - 14, s), lee = 1 - .72 * ss(i.R * 1.25, i.R * .6, Math.abs(dx)) * ss(-.2 * i.R, i.R * .6, dz) * (1 - ss(i.R * 3, i.R * 6, dz)); return [mix(1 + .75 * ss(RF + 45, RF + 5, s) * ex, .42, br) * ss(0, 9, s) * lee, ss(RF + 7, RF - 3, s) * ss(1, 9, s) * ex, ss(-1, 26, s)]; }
export const GAP = 34, SPEED = 6.6;
// direction (radians off the wind), wavelength, height
const WS = [[.12, 14.5, .30], [-.42, 9.1, .21], [.50, 6.1, .145], [-.17, 4.1, .085], [.33, 2.7, .045]].map(([a, l, h]) => { const k = 6.2832 / l; return [Math.cos(a) * k, Math.sin(a) * k, Math.sqrt(9.8 * k), h, l]; });
export function chop(X, Z, out) {
  const g = .72 + .28 * Math.sin(X * .043 + Z * .061 - K.t * .23) * Math.sin(X * .021 - Z * .037 + 2), t = K.t; let y = 0, gx = 0, gz = 0;
  for (const [kx, kz, w, h] of WS) { const c = kx * Z - kz * X, p = kx * X + kz * Z - w * t + 1.1 * Math.sin(c * .31 + w) + .8 * Math.sin(c * .13 - w * 2), e = Math.exp(1.5 * (Math.sin(p) - 1)) * h * g * K.wind * (.62 + .38 * Math.sin(c * .19 + (kx * X + kz * Z) * .11 + w * 3)); y += e - h * g * K.wind * .37; gx += e * 1.5 * Math.cos(p) * kx; gz += e * 1.5 * Math.cos(p) * kz; }
  if (out) { out[0] = gx; out[1] = gz; } const s = ss(-1, -22, Z) * (K.isle ? .15 + .85 * bend(X, Z)[2] : 1); return y * s;
}
// height of the swell; o: [height, white water, steepness of the face here]
export function swell(X, Z, o) {
  const th = (Z - SPEED * K.t) / GAP + .42 * Math.sin(X * .011) + .13 * Math.sin(X * .031 + 1.7), i0 = Math.floor(th); let y = 0, foam = 0;
  for (let j = -1; j < 2; j++) {
    const id = i0 + j, d = (th - id - .5) * GAP, D = Math.max(d - Z, 0), r = .5 + .5 * Math.sin(id * 2.399 + .7), al = .72 + .28 * Math.sin(X * .021 + id * 1.9) * Math.sin(X * .0083 - id * .8), bk = ss(66 + 16 * r, 44 + 10 * r, D);
    const A = K.H * (.52 + .48 * r) * al * mix(.60, 1, ss(240, 95, D)) * mix(1, .40, bk) * ss(1, 22, D), wf = mix(mix(7, 3.1, ss(190, 72, D)), 1.7, bk), c = Math.cosh(cl(d / (d > 0 ? wf : 8.2), -9, 9)); y += A / (c * c);
    foam = Math.max(foam, ss(.10, .9, bk) * ss(-15, -2, d) * ss(2.6 * wf, 1.1 * wf, d));
  }
  if (K.isle) { const b = bend(X, Z); y *= b[0]; foam = Math.max(foam, b[1] * ss(.16, .42, y / K.H)); }
  if (o) { o[0] = y; o[1] = foam; } return y;
}
export const seaY = (X, Z) => swell(X, Z) + chop(X, Z);
export const slopeZ = (X, Z) => (swell(X, Z + .5) - swell(X, Z - .5));
const f = n => n < 0 ? `(${(+n).toFixed(5)})` : (+n).toFixed(5);
export const stormGLSL = /* glsl */`
uniform float uKite, uKH, uKW, uKT; uniform vec4 uIsle; float s3k(float a,float b,float x){x=clamp((x-a)/(b-a),0.,1.);return x*x*(3.-2.*x);}
float offsh(vec2 q){ vec2 d=q-uIsle.xy; float a=atan(d.y,d.x),s=uIsle.w; return length(d)-uIsle.z*(1.+.16*sin(2.*a+s)+.09*sin(3.*a+1.7*s)+.05*sin(5.*a+2.3*s)); }
vec3 kbend(vec2 q){ if(uIsle.z<1.) return vec3(1.,0.,1.); vec2 d=q-uIsle.xy; float r=length(d),R=uIsle.z,s=offsh(q),ex=s3k(.15,.75,-d.y/max(r,1.)),br=s3k(${f(RF + 4)},${f(RF - 14)},s),lee=1.-.72*s3k(R*1.25,R*.6,abs(d.x))*s3k(-.2*R,R*.6,d.y)*(1.-s3k(R*3.,R*6.,d.y));
  return vec3(mix(1.+.75*s3k(${f(RF + 45)},${f(RF + 5)},s)*ex,.42,br)*s3k(0.,9.,s)*lee,s3k(${f(RF + 7)},${f(RF - 3)},s)*s3k(1.,9.,s)*ex,s3k(-1.,26.,s)); }
// px: size of a pixel (or a mesh cell) here in metres; waves too small to show fade out
vec3 kchop(vec2 q,float px){ float g=.72+.28*sin(q.x*.043+q.y*.061-uKT*.23)*sin(q.x*.021-q.y*.037+2.); vec3 r=vec3(0.); float p,e,c;
${WS.map(([kx, kz, w, h, l]) => `  c=${f(kx)}*q.y-${f(kz)}*q.x; p=${f(kx)}*q.x+${f(kz)}*q.y; e=.62+.38*sin(c*.19+p*.11+${f(w * 3)}); p+=1.1*sin(c*.31+${f(w)})+.8*sin(c*.13-${f(w * 2)})-${f(w)}*uKT; e*=exp(1.5*(sin(p)-1.))*${f(h)}*(1.-s3k(${f(l * .22)},${f(l * .6)},px)); r+=vec3(e-${f(h * .37)}*(1.-s3k(${f(l * .22)},${f(l * .6)},px)),e*1.5*cos(p)*vec2(${f(kx)},${f(kz)}));`).join('\n')}
  return r*g*uKW*s3k(-1.,-22.,q.y)*(.15+.85*kbend(q).z); }
vec2 kswell(vec2 q){ float th=(q.y-${f(SPEED)}*uKT)/${f(GAP)}+.42*sin(q.x*.011)+.13*sin(q.x*.031+1.7),i0=floor(th),y=0.,fo=0.;
  for(float j=-1.;j<2.;j++){ float id=i0+j,d=(th-id-.5)*${f(GAP)},D=max(d-q.y,0.),r=.5+.5*sin(id*2.399+.7),al=.72+.28*sin(q.x*.021+id*1.9)*sin(q.x*.0083-id*.8),bk=s3k(66.+16.*r,44.+10.*r,D);
    float A=uKH*(.52+.48*r)*al*mix(.60,1.,s3k(240.,95.,D))*mix(1.,.40,bk)*s3k(1.,22.,D),wf=mix(mix(7.,3.1,s3k(190.,72.,D)),1.7,bk),c=cosh(clamp(d/(d>0.?wf:8.2),-9.,9.)); y+=A/(c*c);
    fo=max(fo,s3k(.10,.9,bk)*s3k(-15.,-2.,d)*s3k(2.6*wf,1.1*wf,d)); }
  if(uIsle.z>1.){ vec3 b=kbend(q); y*=b.x; fo=max(fo,b.y*s3k(.16,.42,y/uKH)); } return vec2(y,fo); }`;
