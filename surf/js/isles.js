import { F, W, H, CELL, X0, Z0, get, load } from './atoll.js';
// Nine places on the real reef: who breaks where, where the boat lies, how to sail between them. Pure logic, runs in Node.
// x, z: roughly where the wave peels; wave: size as a share of the sea outside
export const ISLES = [
  { k: 'cokes', name: 'קוקס', isle: 'תולוסדו', note: 'ימני חזק וחלול בקצה התעלה', spot: 'storm', wave: 1.15, x: -742, z: -1428 },
  { k: 'chickens', name: 'צ׳יקנס', isle: 'וילינגילי הקטן', note: 'שמאלי ארוך, מול קוקס', spot: 'day', left: 1, wave: 1, x: -806, z: -1470 },
  { k: 'lohis', name: 'לוהיס', isle: 'לוהיפושי', note: 'שמאלי מהיר על שונית רדודה', spot: 'gold', left: 1, wave: .95, x: -98, z: -1372 },
  { k: 'pasta', name: 'פסטה פוינט', isle: 'קנו הורה', note: 'שמאלי מסודר, גל אחרי גל', spot: 'glass', left: 1, wave: .9, x: 456, z: -1482 },
  { k: 'sultans', name: 'סולטנס', isle: 'תמבורודו', note: 'ימני ארוך עם סוף חלול', spot: 'day', wave: 1.05, x: 538, z: -1420 },
  { k: 'honkys', name: 'הונקיס', isle: 'תמבורודו', note: 'הצד השני של אותו אי, שמאלי מתעקל', spot: 'gold', left: 1, wave: .9, x: 578, z: -1404 },
  { k: 'jails', name: 'ג׳יילברייקס', isle: 'הימאפושי', note: 'ימני נקי בשלושה קטעים', spot: 'glass', wave: .85, x: 660, z: -1418 },
  { k: 'ninjas', name: 'נינג׳אס', isle: 'קניפינולו', note: 'גל רך ליד חוף חול', spot: 'beach', wave: .65, x: 1182, z: -1478 },
  { k: 'lagoon', name: 'לגונת הקייט', isle: 'השרטון הלבן', note: 'מים שטוחים, חול לבן ורוח', spot: 'kite', wave: 1, x: -1052, z: -1438 }];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const ground = (X, Z) => get(X, Z, 0), depthAt = (X, Z) => Math.max(0, -get(X, Z, 0)), plants = (X, Z) => get(X, Z, 3);
// coarse chart for the skipper: cells of 12.5 m with the least depth in each, and the way round shallow ones
const Q = 5, GW = Math.floor(W / Q), GH = Math.floor(H / Q); let G;
const cell = (X, Z) => [Math.min(GW - 1, Math.max(0, Math.floor((X - X0) / CELL / Q))), Math.min(GH - 1, Math.max(0, Math.floor((Z - Z0) / CELL / Q)))], mid = c => [X0 + (c % GW + .5) * Q * CELL, Z0 + (Math.floor(c / GW) + .5) * Q * CELL];
export async function setup() {
  await load(); if (G) return; const D = new Float32Array(GW * GH).fill(1e3); for (let j = 0; j < GH * Q; j++) for (let i = 0; i < GW * Q; i++) { const c = Math.floor(j / Q) * GW + Math.floor(i / Q); D[c] = Math.min(D[c], -F[(j * W + i) * 4]); }
  G = new Float32Array(GW * GH); for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { let m = 1e3, n = 1e3; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= GW || y >= GH) continue; const d = D[y * GW + x]; if (Math.abs(a) < 2 && Math.abs(b) < 2) m = Math.min(m, d); n = Math.min(n, d); } G[j * GW + i] = m < 3.4 ? 0 : n < 3.4 ? 3.2 : D[j * GW + i] < 6 ? 1.6 : 1; }
  // reach the main ocean from here? (closed lagoons are out)
  const sea = new Uint8Array(GW * GH), st = [Math.floor(GW / 2)]; sea[st[0]] = 1; while (st.length) { const c = st.pop(), x = c % GW; for (const n of [x ? c - 1 : -1, x < GW - 1 ? c + 1 : -1, c - GW, c + GW]) if (n >= 0 && n < sea.length && !sea[n] && G[n]) { sea[n] = 1; st.push(n); } } for (let c = 0; c < G.length; c++) if (!sea[c]) G[c] = 0;
  for (const i of ISLES) {
    // the line-up: strongest white water starting near the mark. The boat: nearest deep spot where the swell is small and nothing breaks
    let b = -1; for (let z = i.z - 30; z <= i.z + 30; z += 2.5) for (let x = i.x - 30; x <= i.x + 30; x += 2.5) { const d = -get(x, z, 0), s = get(x, z, 1) * (d > 1.6 && d < 5 ? 1 : .2) - Math.hypot(x - i.x, z - i.z) * .012; if (s > b) { b = s; i.line = [x, z - 4]; } }
    if (i.spot === 'kite') i.line = [i.x, i.z + 22]; b = 1e9; for (let c = 0; c < G.length; c++) { if (!G[c]) continue; const p = mid(c), d = Math.hypot(p[0] - i.line[0], p[1] - i.line[1]); if (d > 260) continue; const s = d + (get(p[0], p[1], 1) > .95 ? 25 : 0) + (get(p[0], p[1], 2) > .1 ? 90 : 0) + (d < 38 ? 60 : 0) + (p[1] < i.line[1] - 10 ? 45 : 0); if (s < b) { b = s; i.boat = p; } }
  }
}
export const nearest = (X, Z) => { let b = null, d = 1e9; for (const i of ISLES) { const e = Math.min(Math.hypot(X - i.boat[0], Z - i.boat[1]), Math.hypot(X - i.line[0], Z - i.line[1])); if (e < d) { d = e; b = i; } } return b; };
export const anchorage = i => i.boat, lineup = i => i.line;
const clear = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6); for (let k = 0; k <= n; k++) { const [x, z] = cell(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n), g = G[z * GW + x]; if (!g || g > 3) return false; } return true; };
// way points from here to there through deep water
export function route(X, Z, p) {
  const id = (x, z) => { const [i, j] = cell(x, z); let b = j * GW + i, d = 1e9; if (G[b]) return b; for (let c = 0; c < G.length; c++) if (G[c]) { const m = mid(c), e = Math.hypot(m[0] - x, m[1] - z); if (e < d) { d = e; b = c; } } return b; }, a = id(X, Z), z = id(p[0], p[1]), g = new Float32Array(G.length).fill(1e9), from = new Int32Array(G.length).fill(-1), open = [[0, a]], zx = z % GW, zy = Math.floor(z / GW); g[a] = 0;
  const push = e => { let i = open.push(e) - 1; while (i) { const u = (i - 1) >> 1; if (open[u][0] <= open[i][0]) break; [open[u], open[i]] = [open[i], open[u]]; i = u; } }, pop = () => { const t = open[0], l = open.pop(); if (open.length) { open[0] = l; let i = 0; for (;;) { let m = 2 * i + 1; if (m >= open.length) break; if (m + 1 < open.length && open[m + 1][0] < open[m][0]) m++; if (open[i][0] <= open[m][0]) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return t; };
  while (open.length) { const c = pop()[1]; if (c === z) break; const x = c % GW, y = Math.floor(c / GW); for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) { const i = x + e, j = y + b; if (!e && !b || i < 0 || j < 0 || i >= GW || j >= GH) continue; const n = j * GW + i; if (!G[n]) continue; const s = g[c] + Math.hypot(e, b) * G[n]; if (s < g[n] - 1e-4) { g[n] = s; from[n] = c; push([s + Math.hypot(i - zx, j - zy), n]); } } }
  const P = []; for (let c = z; c >= 0 && c !== a; c = from[c]) P.push(mid(c)); P.reverse(); if (!P.length) return [p]; const R = []; let o = [X, Z], k = 0; while (k < P.length) { let m = k; for (let q = Math.min(P.length - 1, k + 60); q > k; q--) if (clear(o, P[q])) { m = q; break; } R.push(o = P[m]); k = m + 1; } R[R.length - 1] = p; return R;
}
// a heading near h that keeps off the shallows just ahead
export function clearOf(X, Z, h, u) { const L = 16 + 7 * u, bad = a => { let s = 0; for (const q of [.4, .7, 1]) { const d = depthAt(X + Math.cos(a) * L * q, Z + Math.sin(a) * L * q); if (d < 3) s += (3 - d) * (1.6 - q); } return s; }; let b = h, m = bad(h); if (!m) return h; for (let k = 1; k < 13; k++) for (const s of [1, -1]) { const a = h + s * k * .22, v = bad(a) + k * .02; if (v < m - .05) { m = v; b = a; } } return b; }
