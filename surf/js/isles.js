import { K, RF, shape, offShore, deep } from './storm.js';
// The open world: six places on one sea. Pure data and heights, runs in Node; the models are in islescene.js.
// kind: palms (sandy bay under a green hill), reef (no land, coral heads awash), cliff (sandstone, no beach), cone (black volcano, no beach), bar (white sandbank), dunes (long low sand)
export const ISLES = [
  { k: 'palms', name: 'מפרץ הדקלים', note: 'חוף חול וגל רך', spot: 'beach', kind: 'palms', x: 330, z: -1330, R: 84, s: .6, hgt: 26, land: 1 },
  { k: 'reef', name: 'שונית התכלת', note: 'בלי חוף. חבית מעל אלמוגים', spot: 'day', kind: 'reef', x: 90, z: -1950, R: 58, s: 2.1, hgt: 1, land: 0 },
  { k: 'cliff', name: 'צוק המגדלור', note: 'בלי חוף. חבית בשעת הזהב', spot: 'gold', kind: 'cliff', x: 690, z: -1820, R: 74, s: 3.4, hgt: 36, land: 0 },
  { k: 'cone', name: 'ההר השחור', note: 'בלי חוף. גל כבד ומהיר', spot: 'storm', kind: 'cone', x: -330, z: -2360, R: 125, s: 1.2, hgt: 92, land: 0 },
  { k: 'bar', name: 'הלשון הלבנה', note: 'שרטון חול באמצע הים, גל זכוכית', spot: 'glass', kind: 'bar', x: -580, z: -1700, R: 46, s: 4.4, hgt: 1.7, land: 1 },
  { k: 'dunes', name: 'אי הדיונות', note: 'חוף ארוך ורוח לקייט', spot: 'kite', kind: 'dunes', x: -430, z: -1060, R: 88, s: 5.3, hgt: 7, land: 1 }];
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
const hs = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
export function noise(x, y) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return mix(mix(hs(i, j), hs(i + 1, j), u), mix(hs(i, j + 1), hs(i + 1, j + 1), u), v); }
const fb = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 7, y * 2.1) * .28 + noise(x * 4.3, y * 4.3 + 3) * .17;
// height of the ground, metres over mean sea level
export function ground(i, X, Z) {
  const t = -offShore(i, X, Z), n = fb(X * .030, Z * .030), m = fb(X * .10 + 9, Z * .10); if (t < 0) return Math.max(-3, t * .09); const q = cl(t / (i.R * .8));
  if (i.kind === 'palms') return Math.min(t, 24) * .075 + ss(18, 34, t) * (.9 + 1.4 * m) + ss(26, 74, t) * i.hgt * (.45 + .85 * n);
  if (i.kind === 'bar') return Math.min(t * .06, i.hgt) + .35 * ss(6, 20, t) * m;
  if (i.kind === 'dunes') return Math.min(t, 20) * .065 + ss(15, 30, t) * (i.hgt * n * 1.3 + 1.6 * m);
  if (i.kind === 'reef') return -.55 + ss(.60, .80, noise(X * .11, Z * .11)) * (1.3 + m) * ss(1, 9, t) + .25 * m;
  if (i.kind === 'cliff') { const st = (v, k) => { const a = v * k, f = Math.floor(a); return (f + ss(.55, 1, a - f)) / k; }; const e = t - 10 * ss(.35, .8, noise(X * .075 + 3, Z * .075)) - 3.5 * noise(X * .21, Z * .21); return ss(-.5, 5, t) * (1.1 + 2.2 * m) + ss(-.5, 6 + 5 * m, e) * i.hgt * .58 * (.72 + .5 * n) * (.86 + .14 * st(cl(t / 8), 4)) + ss(6, 50, t) * i.hgt * .34 * (.5 + n); }
  const a = Math.atan2(Z - i.z, X - i.x), rg = Math.abs(Math.sin(a * 5.5 + 3 * n)); return ss(-.5, 6, t - 5 * noise(X * .09, Z * .09)) * (3 + 10 * m) + ss(-.5, 4, t) * 1.5 * m + i.hgt * q ** 1.35 * (.74 + .44 * rg * (1 - q)) + 5 * m * ss(8, 40, t) - 9 * ss(.97, 1.15, t / (i.R * .8));
}
export const nearest = (X, Z) => { let b = null, d = 1e9; for (const i of ISLES) { const e = Math.hypot(X - i.x, Z - i.z) - i.R; if (e < d) { d = e; b = i; } } return b; };
export const around = (i, a, s) => { const r = i.R * shape(a, i.s) + s; return [i.x + Math.cos(a) * r, i.z + Math.sin(a) * r]; };
// where the boat anchors (out of the swell and the wind) and where surfers wait for waves
export const anchorage = i => around(i, -.18, RF + 21), lineup = i => around(i, -.18 - Math.min(.95, 60 / i.R), RF + 10);
export const depthAt = (X, Z) => K.isle ? deep(offShore(K.isle, X, Z)) : 40;
// a heading that keeps clear of every island on the way
export function clearOf(X, Z, h, W, near = 0) {
  for (const i of ISLES) { const dx = i.x - X, dz = i.z - Z, d = Math.hypot(dx, dz), safe = i.R * 1.2 + RF + 24; if (d > safe + 170 || near && Math.hypot(near[0] - i.x, near[1] - i.z) < safe + 20 && offShore(i, X, Z) < RF + 75 && Math.cos(Math.atan2(near[1] - Z, near[0] - X) - h) > .2 && offShore(i, (X + near[0]) / 2, (Z + near[1]) / 2) > RF + 9) continue;
    const b = Math.atan2(dz, dx), e = Math.atan2(Math.sin(h - b), Math.cos(h - b)), g = d <= safe ? 1.62 + .5 * cl((safe - d) / 25) : Math.asin(cl(safe / d)); if (Math.abs(e) >= g) continue; let s = Math.sign(e) || 1; const bad = k => Math.abs(Math.atan2(Math.sin(b + k * g - W), Math.cos(b + k * g - W))) < .72; if (bad(s) && !bad(-s)) s = -s; h = b + s * g; }
  return h;
}
