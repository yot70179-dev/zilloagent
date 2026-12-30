// Shape of the yacht's hull, shared by the model and by the water shader (which must not draw sea inside the boat).
// Boat frame: +x bow, +y up, +z starboard, metres, y = 0 at the waterline. x runs from STERN to BOW.
export const STERN = -5.2, BOW = 6.0, LEN = BOW - STERN;
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const T = x => cl((x - STERN) / LEN);
export const beam = x => { const t = T(x); return t > .38 ? 1.86 * Math.max(1 - ((t - .38) / .62) ** 2.2, 0) ** .9 : 1.86 * (1 - .16 * ((.38 - t) / .38) ** 2); };   // half beam at the deck
export const sheer = x => 1.08 + .34 * T(x) ** 2;
export const keelY = x => { const t = T(x); return -.62 * (1 - (t < .45 ? ((.45 - t) / .47) ** 2 : ((t - .45) / .55) ** 2)); };
// half width at height y
export const width = (x, y) => { const t = T(x), k = ss(.45, 1, t), b = keelY(x), q = cl((y - b) / (sheer(x) - b)); return beam(x) * (1 - (1 - q) ** (3 - 1.75 * k)) ** (.5 + .45 * k); };
export const hullGLSL = /* glsl */`
uniform mat4 uHull; uniform float uHullOn; float hullGap=9.;
bool inHull(vec3 w){ if(uHullOn<.5) return false; vec3 p=(uHull*vec4(w,1.)).xyz; if(p.x<${STERN.toFixed(2)}||p.x>${BOW.toFixed(2)}) return false; float t=(p.x-(${STERN.toFixed(2)}))/${LEN.toFixed(2)};
  float bm=t>.38?1.86*pow(max(1.-pow((t-.38)/.62,2.2),0.),.9):1.86*(1.-.16*pow((.38-t)/.38,2.)), sh=1.08+.34*t*t, d=t<.45?(.45-t)/.47:(t-.45)/.55, kb=-.62*(1.-d*d); if(p.y>sh+.02||p.y<kb) return false;
  float k=clamp((t-.45)/.55,0.,1.); k=k*k*(3.-2.*k); float q=clamp((p.y-kb)/(sh-kb),0.,1.); hullGap=abs(p.z)-bm*pow(max(1.-pow(1.-q,3.-1.75*k),0.),.5+.45*k); return hullGap<-.02; }`;
