// The wave: a hand-shaped cross-section that morphs from open swell to barrel to white water.
// Everything is in units of wave height. z points to shore, y is up.
// b (phase): 0 swell, .55 vertical, .75 lip throwing, 1 full tube, 2 collapsed bore.
const KEYS = [
  [0,    [-7,0],[-3.2,.12],[-1.6,.42],[-.8,.66],[-.35,.76],[-.1,.78],[.1,.765],[.3,.72],[.55,.62],[.85,.46],[1.2,.28],[1.7,.10],[2.5,-.01],[4,0],[7,0]],
  [.33,  [-7,0],[-3,.16],[-1.4,.55],[-.65,.82],[-.25,.95],[-.05,.985],[.08,.97],[.2,.91],[.32,.79],[.47,.58],[.66,.34],[.98,.10],[1.6,-.07],[3,-.02],[7,0]],
  [.55,  [-7,0],[-2.8,.18],[-1.25,.6],[-.55,.87],[-.18,.99],[.04,1.03],[.19,1.0],[.235,.91],[.2,.76],[.185,.56],[.27,.31],[.55,.05],[1.2,-.1],[2.6,-.03],[7,0]],
  [.75,  [-7,0],[-2.6,.2],[-1.1,.62],[-.45,.88],[0,1.02],[.42,.99],[.74,.80],[.66,.79],[.38,.87],[.08,.73],[-.03,.40],[.22,.06],[.85,-.11],[2.4,-.03],[7,0]],
  [.88,  [-7,0],[-2.55,.2],[-1.05,.62],[-.42,.88],[.06,1.01],[.58,.90],[.94,.44],[.87,.45],[.56,.80],[.12,.76],[-.09,.38],[.18,.03],[.78,-.11],[2.3,-.03],[7,0]],
  [1,    [-7,0],[-2.5,.2],[-1,.61],[-.4,.87],[.1,.99],[.68,.80],[1.06,-.02],[.99,-.01],[.68,.66],[.14,.77],[-.13,.38],[.16,.01],[.72,-.11],[2.2,-.02],[7,0]],
  [1.3,  [-7,0],[-2.45,.19],[-1,.55],[-.4,.78],[.1,.87],[.68,.70],[1.16,-.02],[1.09,-.01],[.82,.50],[.42,.60],[.22,.32],[.4,.04],[.9,-.09],[2.3,-.02],[7,0]],
  [2,    [-7,0],[-2.4,.16],[-1.1,.40],[-.5,.56],[.1,.62],[.65,.52],[1.05,.30],[1.15,.22],[1.22,.16],[1.3,.11],[1.4,.07],[1.55,.03],[1.85,-.01],[2.8,0],[7,0]],
];
// a soft beach break: the crest crumbles down the face instead of throwing
const lerpK = (A, B, t) => A.map((a, i) => i ? [a[0] + (B[i][0] - a[0]) * t, a[1] + (B[i][1] - a[1]) * t] : a);
const V = KEYS[2], Z2 = KEYS[7], SOFT = KEYS.map((K, i) => i < 2 || i === 7 ? K : i === 2 ? lerpK(K, KEYS[1], .45) : [K[0], ...lerpK(lerpK(V, KEYS[1], .35), Z2, [0, 0, 0, .12, .3, .48, .74][i]).slice(1)]);
export const NU = 256, NB = 97, BMAX = 2, LAND = 14;      // LAND: landmarks 0..14 along u
export const U = i => i / LAND;

const cr = (a, b, c, d, t) => .5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
let KS = KEYS;
function keyAt(b) {
  let i = 0; while (i < KS.length - 2 && b > KS[i + 1][0]) i++;
  const A = KS[i], B = KS[i + 1]; let t = Math.min(1, Math.max(0, (b - A[0]) / (B[0] - A[0])));
  const P = KS[Math.max(0, i - 1)], Q = KS[Math.min(KS.length - 1, i + 2)], out = [];
  const h = B[0] - A[0], h0 = A[0] - P[0] || h, h1 = Q[0] - B[0] || h;
  for (let k = 1; k <= 15; k++) out.push([0, 1].map(c => {          // cubic Hermite over uneven phases
    const m = (B[k][c] - A[k][c]) / h, m0 = A === P ? m : .5 * (m + (A[k][c] - P[k][c]) / h0), m1 = B === Q ? m : .5 * (m + (Q[k][c] - B[k][c]) / h1);
    const t2 = t * t, t3 = t2 * t;
    return A[k][c] * (2 * t3 - 3 * t2 + 1) + m0 * h * (t3 - 2 * t2 + t) + B[k][c] * (3 * t2 - 2 * t3) + m1 * h * (t3 - t2);
  }));
  return out;
}
// geometry table: z, y, arclength, unused
export const geo = new Float32Array(NU * NB * 4);
// W: the wave being surfed. L scales every distance along the wave with its size, hol is how hollow it breaks.
export const W = { H: 3, L: 1, hol: 1, dep: 3, reef: 1, brk: 0, rise: 1 };      // brk: how far down the line this wave still is from breaking, rise: how much of its height it has
export function setWave(H, hol, dep, reef) {
  W.H = H; W.L = Math.pow(H / 4.4, .8); W.dep = dep; W.reef = reef; if (hol === W.hol && geo[4]) return; W.hol = hol; KS = KEYS.map((K, i) => lerpK(SOFT[i], K, hol));
  for (let j = 0; j < NB; j++) {
    const K = keyAt(j / (NB - 1) * BMAX); let s = 0, pz, py;
    for (let i = 0; i < NU; i++) {
      const f = i / (NU - 1) * LAND, k = Math.min(LAND - 1, f | 0), t = f - k, g = n => K[Math.min(LAND, Math.max(0, n))];
      const z = cr(g(k - 1)[0], g(k)[0], g(k + 1)[0], g(k + 2)[0], t), y = cr(g(k - 1)[1], g(k)[1], g(k + 1)[1], g(k + 2)[1], t);
      if (i) s += Math.hypot(z - pz, y - py); pz = z; py = y;
      geo.set([z, y, s, 0], (j * NU + i) * 4);
    }
  }
  // arclength is measured from the trough (landmark 12) so the texture stays put there
  for (let j = 0; j < NB; j++) {
    const f = 12 / LAND * (NU - 1), i = f | 0, o = j * NU, s0 = geo[(o + i) * 4 + 2] + (geo[(o + i + 1) * 4 + 2] - geo[(o + i) * 4 + 2]) * (f - i);
    for (let k = 0; k < NU; k++) geo[(o + k) * 4 + 2] -= s0;
  }
}
// light table for a given sun: metres-of-water (in wave heights) towards the sun, sky visibility, open-sky angles
export function bakeLight(sun) {
  const out = new Float32Array(NU * NB * 4), len = Math.hypot(sun.z, sun.y), RAYS = 18, ST = 3;
  const Z = [], Y = [];
  for (let j = 0; j < NB; j += 2) {
    const o = j * NU * 4; Z.length = Y.length = 0;
    for (let i = 0; i < NU; i += ST) { Z.push(geo[o + i * 4]); Y.push(geo[o + i * 4 + 1]); }
    Z.push(7); Y.push(0);
    const n = Z.length, row = [];
    const hits = (z, y, dz, dy, first) => {
      const r = [];
      for (let k = 0; k < n - 1; k++) {
        const ez = Z[k + 1] - Z[k], ey = Y[k + 1] - Y[k], d = dz * ey - dy * ez; if (Math.abs(d) < 1e-9) continue;
        const wz = Z[k] - z, wy = Y[k] - y, t = (wz * ey - wy * ez) / d, v = (wz * dy - wy * dz) / d;
        if (t > 1e-4 && v >= 0 && v < 1) { r.push(t); if (first) return r; }
      }
      return r.sort((a, b) => a - b);
    };
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), c = Math.min(n - 1, i + 1); let tz = Z[c] - Z[a], ty = Y[c] - Y[a]; const l = Math.hypot(tz, ty) || 1; tz /= l; ty /= l;
      const nz = -ty, ny = tz, e = .012;                              // outward normal (u runs back to front)
      const h = hits(Z[i] - nz * e, Y[i] - ny * e, sun.z / len, sun.y / len); let T = 0, last = 0, inside = true;
      for (const t of h) { if (inside) T += t - last; last = t; inside = !inside; }
      if (inside && h.length) T += .4;
      let open = 0, w = 0, lo = 9, hi = -9;
      for (let r = 0; r < RAYS; r++) {
        const an = (r + .5) / RAYS * Math.PI, dz = Math.cos(an), dy = Math.sin(an), cs = dz * nz + dy * ny; if (cs < -.3) continue;
        const free = cs > 0 && !hits(Z[i] + nz * e, Y[i] + ny * e, dz, dy, true).length; w += Math.max(cs, 0) + .15; if (free) { open += cs + .15; lo = Math.min(lo, an); hi = Math.max(hi, an); }
      }
      if (lo > hi) lo = hi = 1.57;
      row.push([T / len, w ? open / Math.max(w, 1.2) : 0, lo - .09, hi + .09]);
    }
    for (let i = 0; i < NU; i++) { const f = i / ST, k = Math.min(n - 2, f | 0), t = Math.min(1, f - k); for (let c = 0; c < 4; c++) out[o + i * 4 + c] = row[k][c] * (1 - t) + row[k + 1][c] * t; }
  }
  for (let j = 1; j < NB; j += 2) for (let i = 0; i < NU * 4; i++) out[j * NU * 4 + i] = .5 * (out[(j - 1) * NU * 4 + i] + out[(j + 1) * NU * 4 + i]);
  return out;
}
const mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// how far along its life the wave is at distance p ahead of the peel point; tube = barrel length in metres
export const phase = (p, tube) => { p = (p + W.brk) / W.L; tube /= W.L; return .33 * (1 - ss(14, 75, p)) + .22 * (1 - ss(4.5, 17, p)) + .2 * (1 - ss(1.2, 7, p)) + .25 * (1 - ss(-1.6, 2.6, p)) + (1 - ss(-tube - 9, -tube, p)); };
export const amp = p => { p = (p + W.brk) / W.L; return W.rise * mix(.0, 1, 1 - ss(20, 230, p)) * mix(.55, 1, ss(-90, -14, p)); };
// The sea floor. X runs along the reef, Z towards the beach; 1 is a shallow ledge, 0 a deep channel. Same sums in GLSL below.
export const shoal = X => Math.min(1, Math.max(0, .5 + .30 * Math.sin(X * .023 + 1) + .22 * Math.sin(X * .049 + 2.4) + .10 * Math.sin(X * .11)));
export const depthAt = X => W.dep * (1.45 - .95 * shoal(X));
export const bedGLSL = /* glsl */`uniform float uDep,uReef; float shoal(float X){ return clamp(.5+.30*sin(X*.023+1.)+.22*sin(X*.049+2.4)+.10*sin(X*.11),0.,1.); }
float depthOf(vec2 q){ return uDep*(1.45-.95*shoal(q.x)); }`;
export function sample(u, b, out) {
  const fu = Math.min(NU - 1.001, Math.max(0, u * (NU - 1))), fb = Math.min(NB - 1.001, Math.max(0, b / BMAX * (NB - 1)));
  const i = fu | 0, j = fb | 0, a = fu - i, c = fb - j;
  for (let k = 0; k < 3; k++) out[k] = mix(mix(geo[(j * NU + i) * 4 + k], geo[(j * NU + i + 1) * 4 + k], a), mix(geo[((j + 1) * NU + i) * 4 + k], geo[((j + 1) * NU + i + 1) * 4 + k], a), c);
  return out;
}
const tmp = [0, 0, 0];
export function uFromS(s, b) {                                          // inverse arclength
  let lo = 0, hi = 1; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; sample(m, b, tmp); if (tmp[2] < s) lo = m; else hi = m; } return (lo + hi) / 2;
}
setWave(3.01, .999, 3, 1);
// height of the water at distance z from the crest line, scanning in from the beach
export function surfaceY(p, z, tube, H) { const b = phase(p, tube), a = amp(p), o = [0, 0, 0]; z /= H; let pz = 9, py = 0; for (let l = 14; l >= 0; l -= .25) { sample(l / 14, b, o); if (o[0] <= z) { const t = (pz - z) / Math.max(pz - o[0], 1e-6); return (py + (o[1] - py) * Math.min(1, t)) * H * a; } pz = o[0]; py = o[1]; } return 0; }
