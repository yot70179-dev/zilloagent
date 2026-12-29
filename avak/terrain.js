// The land and the trail through it: pure numbers, no graphics. 1 m height grid, SIZE x SIZE metres, origin at the centre.
export const SIZE = 1024, G = SIZE + 1;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export function rand(s) { return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const h2 = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
export function noise(x, y, s = 0) { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10); return lerp(lerp(h2(i, j, s), h2(i + 1, j, s), u), lerp(h2(i, j + 1, s), h2(i + 1, j + 1, s), u), v) * 2 - 1; }
export function fbm(x, y, s, o = 5) { let a = .5, r = 0; for (let i = 0; i < o; i++) { r += a * noise(x, y, s + i * 17); const q = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = q; a *= .5; } return r; }

export class Terrain {
  constructor(kind, W) {
    this.kind = kind; this.W = W; const S = W.seed, desert = kind === 'desert', r = rand(S * 991);
    const base = (x, z) => {
      const wx = x + fbm(x / 160, z / 160, S + 50, 2) * 60, wz = z + fbm(x / 160, z / 160, S + 70, 2) * 60;
      let h = fbm(wx / 260, wz / 260, S, 5) * W.hill * 1.5 + fbm(x / 22, z / 22, S + 9, 3) * (desert ? .7 : 1.5);
      if (desert) { // terraced mesas, and dunes in the lows
        const m = fbm(wx / 190, wz / 190, S + 30, 4), t = smooth(.1, .17, m) * 17 + smooth(.24, .29, m) * 14 + smooth(.36, .4, m) * 12; h = h * .55 + t;
        const d = smooth(.02, -.16, m); h += d * (1 - Math.abs(noise(wx / 46 + wz / 130, wz / 90, S + 5))) ** 2 * 7;
      }
      const edge = Math.max(Math.abs(x), Math.abs(z)); return h + smooth(400, 512, edge) * (desert ? 46 : 60);
    };
    // --- closed trail: a wandering ring, resampled every metre
    const K = 26, C = []; for (let i = 0; i < K; i++) { const a = i / K * Math.PI * 2, R = 262 + fbm(Math.cos(a) * 1.5 + 9, Math.sin(a) * 1.5, S + 3, 2) * 210 + (i % 2 ? 26 : -26) * (.4 + r()); C.push([Math.cos(a) * R, Math.sin(a) * R]); }
    const P = []; for (let i = 0; i < K; i++) { const [a, b, c, d] = [-1, 0, 1, 2].map(k => C[(i + k + K) % K]); for (let j = 0; j < 80; j++) { const t = j / 80, q = k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3); P.push([q(0), q(1)]); } }
    let L = 0; const D = [0]; for (let i = 1; i <= P.length; i++) { const a = P[i - 1], b = P[i % P.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); D.push(L); }
    const n = this.n = Math.round(L), tx = this.tx = new Float32Array(n), tz = this.tz = new Float32Array(n), th = this.th = new Float32Array(n), curv = this.curv = new Float32Array(n), ang = this.ang = new Float32Array(n);
    for (let i = 0, j = 0; i < n; i++) { const d = i / n * L; while (D[j + 1] < d) j++; const t = (d - D[j]) / (D[j + 1] - D[j]), a = P[j], b = P[(j + 1) % P.length]; tx[i] = lerp(a[0], b[0], t); tz[i] = lerp(a[1], b[1], t); }
    const at = (A, i) => A[(i % n + n) % n]; this.at = at;
    for (let i = 0; i < n; i++) ang[i] = Math.atan2(at(tz, i + 3) - at(tz, i - 3), at(tx, i + 3) - at(tx, i - 3));
    for (let i = 0; i < n; i++) { let d = at(ang, i + 5) - at(ang, i - 5); d = Math.atan2(Math.sin(d), Math.cos(d)); curv[i] = d / 10; }
    // grade: heavily smoothed land height, then the builder's jumps on the straights
    let h = Float32Array.from(tx, (x, i) => base(x, tz[i])); for (let k = 0; k < 4; k++) { const w = 17, o = new Float32Array(n); let s = 0; for (let i = -w; i <= w; i++) s += at(h, i); for (let i = 0; i < n; i++) { o[i] = s / (2 * w + 1); s += at(h, i + w + 1) - at(h, i - w); } h = o; }
    for (let k = 0; k < 700; k++) for (let i = 0; i < n; i++) { const a = h[i], j = (i + 1) % n, d = h[j] - a, e = d - clamp(d, -.17, .17); h[i] += e / 2; h[j] -= e / 2; }
    this.jumps = []; const add = new Float32Array(n), kinds = ['table', 'whoops', 'double', 'roller', 'table', 'step']; let last = 40, k = 0;
    for (let i = 60; i < n - 90; i++) { let m = 0; for (let j = -14; j < 46; j += 4) m = Math.max(m, Math.abs(at(curv, i + j))); const g = (at(h, i + 30) - at(h, i)) / 30; if (m > .016 || i - last < 55 || Math.abs(g) > .16) continue;
      const t = kinds[k++ % 6]; let len; const bump = (s, l, H, top) => { for (let j = 0; j <= l; j++) { const u = j / l; add[(i + s + j) % n] += H * (top ? smooth(0, top, u) * smooth(1, 1 - top, u) : Math.sin(Math.PI * u) ** 2); } };
      if (t === 'table') { len = 30; bump(0, 30, 2.1, .3); } else if (t === 'whoops') { len = 45; for (let q = 0; q < 8; q++) bump(q * 5.5 | 0, 6, .5); } else if (t === 'double') { len = 36; bump(0, 13, 1.7); bump(20, 15, 1.7); } else if (t === 'roller') { len = 36; for (let q = 0; q < 3; q++) bump(q * 12, 11, .9); } else { len = 24; bump(0, 24, 1.8, .38); }
      this.jumps.push({ i, t, len }); last = i + len; i += len; }
    for (let i = 0; i < n; i++) th[i] = h[i] + add[i];
    // --- height grid with the trail cut in, plus the distance to the trail for every cell close by
    const H = this.H = new Float32Array(G * G), dist = this.dist = new Float32Array(G * G).fill(99), idx = this.idx = new Int16Array(G * G).fill(-1), side = this.side = new Float32Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) H[j * G + i] = base(i - SIZE / 2, j - SIZE / 2);
    const R = 25; for (let s = 0; s < n; s++) { const x = tx[s] + SIZE / 2, z = tz[s] + SIZE / 2; for (let j = Math.max(0, Math.ceil(z - R)); j <= Math.min(G - 1, z + R); j++) for (let i = Math.max(0, Math.ceil(x - R)); i <= Math.min(G - 1, x + R); i++) { const d = Math.hypot(i - x, j - z), q = j * G + i; if (d < dist[q]) { dist[q] = d; idx[q] = s; } } }
    for (let q = 0; q < G * G; q++) { const s = idx[q]; if (s < 0) continue; const x = q % G - SIZE / 2 - tx[s], z = (q / G | 0) - SIZE / 2 - tz[s], a = ang[s], lat = -x * Math.sin(a) + z * Math.cos(a), along = x * Math.cos(a) + z * Math.sin(a); side[q] = lat; const w = W.width, d = Math.abs(lat);
      const f = clamp(s + along, 0, n - 1.001), f0 = f | 0, c = clamp(curv[s] * 40, -1, 1); // berms on the outside of the bends
      const t = lerp(th[f0], th[f0 + 1], f - f0) + smooth(w * .5, w * 1.25, -lat * Math.sign(c)) * Math.abs(c) * 1.15 * smooth(w * 2.6, w * 1.5, d) - .1 * smooth(w, w * .3, d) + .13 * Math.exp(-(((d - w * 1.12) / .8) ** 2));
      H[q] = lerp(t, H[q], smooth(w * 1.3, w * 1.3 + 18, dist[q])); }
    // --- things standing on the land
    this.items = []; const cell = new Map(); this.cells = cell; const put = (t, x, z, s, rad) => { const o = { t, x, z, s, a: r() * 6.283, r: rad, y: this.height(x, z) }; this.items.push(o); if (rad) { const k = (x >> 3) * 4096 + (z >> 3); (cell.get(k) || cell.set(k, []).get(k)).push(o); } };
    const N = desert ? 5200 : 15000; for (let i = 0; i < N; i++) { const x = (r() - .5) * 980, z = (r() - .5) * 980, d = this.trail(x, z).d, sl = this.normal(x, z)[1], dn = fbm(x / 60, z / 60, S + 90, 3); if (d < W.width + 2.4) continue;
      if (!desert) { if (i % 9 === 0) { if (d > W.width + 2.6) put('rock', x, z, .3 + r() ** 3 * 2.1, 0); } else if (sl > .78 && dn > -.16 - r() * .25) { const s = .65 + r() * .75; put('pine', x, z, s, .22 * s + .1); } }
      else if (i % 3 === 0) { const s = .25 + r() ** 4 * 3.4; if (d > W.width + 1 + s * 1.3) put('rock', x, z, s, 0); } else if (sl > .87 && dn > -.05) put(i % 23 === 0 ? 'acacia' : 'bush', x, z, i % 23 === 0 ? .8 + r() * .5 : .5 + r() * .8, i % 23 === 0 ? .25 : 0); }
    for (const o of this.items) if (o.t === 'rock' && o.s > .55) { o.r = o.s * .8; const k = (o.x >> 3) * 4096 + (o.z >> 3); (cell.get(k) || cell.set(k, []).get(k)).push(o); }
  }
  height(x, z) { x = clamp(x + SIZE / 2, 0, SIZE - .001); z = clamp(z + SIZE / 2, 0, SIZE - .001); const i = x | 0, j = z | 0, u = x - i, v = z - j, q = j * G + i, H = this.H; return u + v < 1 ? H[q] + (H[q + 1] - H[q]) * u + (H[q + G] - H[q]) * v : H[q + G + 1] + (H[q + G] - H[q + G + 1]) * (1 - u) + (H[q + 1] - H[q + G + 1]) * (1 - v); }
  normal(x, z, e = .6) { const a = (this.height(x - e, z) - this.height(x + e, z)) / (2 * e), b = (this.height(x, z - e) - this.height(x, z + e)) / (2 * e), l = 1 / Math.hypot(a, 1, b); return [a * l, l, b * l]; }
  trail(x, z) { const i = clamp(Math.round(x + SIZE / 2), 0, SIZE), j = clamp(Math.round(z + SIZE / 2), 0, SIZE), q = j * G + i; return { d: this.dist[q], i: this.idx[q], lat: this.side[q] }; }
  near(x, z, f) { const a = x >> 3, b = z >> 3; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const c = this.cells.get((a + i) * 4096 + b + j); if (c) for (const o of c) f(o); } }
}
