import { EL, VG } from './atolldata.js';
// The east rim of North Male Atoll as the satellite sees it, one eighth of its size. Ground height, plants, and what the reef does to the swell.
// Pure data, runs in Node. World: X runs south-west along the reef (downwind), -Z is the open ocean to the south-east.
export const W = 1024, H = 512, CELL = 2.5, X0 = -1280, Z0 = -2040;
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const raw = async s => { const b = Uint8Array.from(atob(s), c => c.charCodeAt(0)), a = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); for (let j = 0; j < H; j++) for (let i = 1; i < W; i++) a[j * W + i] += a[j * W + i - 1]; return a; };
// four numbers a cell: height, swell factor, white water, plants
export const F = new Float32Array(W * H * 4);
let ready; export const load = () => ready ||= (async () => {
  const [e, g] = await Promise.all([raw(EL), raw(VG)]), at = (i, j) => (j * W + i) * 4;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const c = e[j * W + i], edge = Math.min(i, W - 1 - i, (H - 1 - j)), q = ss(1, 16, edge); let y = c >= 44 ? (c - 128) / 28 : -2 - (1 + (44 - c) / 8.4) ** 2; y = -40 * (1 - q) + y * q; F[at(i, j)] = y; F[at(i, j) + 3] = g[j * W + i] / 240 * q; }
  // the swell walks in from the ocean row by row: it stands up as the floor rises, spills on the reef edge, dies over the flat, creeps round corners into the lee
  let A = new Float32Array(W).fill(1), B = new Float32Array(W), S = new Float32Array(W);
  for (let j = 0; j < H; j++) { for (let i = 0; i < W; i++) B[i] = .25 * A[Math.max(i - 1, 0)] + .5 * A[i] + .25 * A[Math.min(i + 1, W - 1)];
    for (let i = 0; i < W; i++) { const o = at(i, j), d = -F[o]; let a = B[i]; const shoal = 1 + .8 * ss(15, 3, d); F[o + 1] = a * shoal * ss(-.1, .9, d); if (d < 3) { const br = ss(3, 1.8, d); S[i] = Math.max(S[i] * Math.exp(-CELL / 17), br * ss(.35, .8, a)); a *= 1 - (1 - Math.exp(-CELL / 26)) * br; if (d < 0) a *= .4; } else { S[i] *= Math.exp(-CELL / 9); a += (1 - a) * .006; } F[o + 2] = S[i] * ss(-.05, .3, d); A[i] = a; } }
})();
export const get = (X, Z, k) => { const x = cl((X - X0) / CELL - .5, 0, W - 1.001), z = cl((Z - Z0) / CELL - .5, 0, H - 1.001), i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, o = (j * W + i) * 4 + k, r = W * 4; return (F[o] * (1 - u) + F[o + 4] * u) * (1 - v) + (F[o + r] * (1 - u) + F[o + r + 4] * u) * v; };
