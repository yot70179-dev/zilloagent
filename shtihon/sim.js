// Shtihon rules: no rendering here, so it can be tested in Node.
export const N = 320, W = 104, CELL = W / N, SPEED = 9.2, TICK = .02;
const TAU = Math.PI * 2;
export const SHAPES = {
  hoop: () => 47,
  oval: a => 1 / Math.hypot(Math.cos(a) / 36, Math.sin(a) / 50),
  cushion: a => 42 / Math.pow(Math.abs(Math.cos(a)) ** 5 + Math.abs(Math.sin(a)) ** 5, .2),
  flower: a => 41 + 6 * Math.cos(5 * a + Math.PI / 2),
  clover: a => 39 + 9 * Math.cos(4 * a),
  star: a => 40 + 8 * Math.cos(3 * a + Math.PI / 2),
  bean: a => 42 + 6 * Math.cos(a) - 6 * Math.sin(2 * a),
};
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const cellOf = v => Math.floor((v + W / 2) / CELL);
const posOf = c => (c + .5) * CELL - W / 2;

export class Sim {
  constructor({ shape = 'hoop', obstacles = [], count = 7, diff = .5, rng = Math.random, powers = true }) {
    Object.assign(this, { shape: SHAPES[shape], obstacles, diff, rng, usePowers: powers, t: 0, events: [], beads: [], powers: [], freezeBy: 0, freezeT: 0 });
    this.own = new Uint8Array(N * N); this.trail = new Uint8Array(N * N); this.birth = new Uint16Array(N * N);
    this.tage = new Float32Array(N * N); this.mask = new Uint8Array(N * N);
    this.seen = new Uint8Array(N * N); this.stack = new Int32Array(N * N);
    this.dirty = null; this.total = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = posOf(i), z = posOf(j);
      if (Math.hypot(x, z) < this.shape(Math.atan2(z, x))) { this.mask[j * N + i] = 1; this.total++; }
    }
    this.players = [];
    for (let i = 0; i < count; i++) {
      const p = { id: i + 1, bot: i > 0, idle: false, alive: false, x: 0, z: 0, a: 0, want: 0, speed: 1, out: false, pts: [], cells: [], count: 0, kills: 0, beads: 0,
        shield: 0, boost: 0, respawn: 0, safe: 0, think: 0, plan: null, bold: .35 + rng() * .65, gen: 0 };
      this.players.push(p); this.spawn(p);
    }
    for (let i = 0; i < 16; i++) this.addBead();
    this.nextPower = 5;
  }
  idx(x, z) { const i = cellOf(x), j = cellOf(z); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; }
  inside(x, z, m = 0) { return Math.hypot(x, z) < this.shape(Math.atan2(z, x)) - m; }
  touch(i0, j0, i1, j1) { const d = this.dirty; this.dirty = d ? [Math.min(d[0], i0), Math.min(d[1], j0), Math.max(d[2], i1), Math.max(d[3], j1)] : [i0, j0, i1, j1]; }
  freeSpot(m = 5) {
    let best = null, bs = -1e9;
    for (let k = 0; k < 50; k++) {
      const a = this.rng() * TAU, r = Math.sqrt(this.rng()) * 46, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!this.inside(x, z, m) || this.obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + m)) continue;
      let s = this.rng() * 3;
      for (const p of this.players) if (p.alive) s += Math.min(0, Math.hypot(p.x - x, p.z - z) - 24);
      for (let q = 0; q < 8; q++) { const c = this.idx(x + Math.cos(q) * 4, z + Math.sin(q) * 4); if (c >= 0 && this.own[c]) s -= 7; }
      if (s > bs) { bs = s; best = [x, z]; }
    }
    return best || [0, 0];
  }
  spawn(p, at) {
    const [x, z] = at || this.freeSpot(6), b = Math.round(this.t / TICK) & 65535;
    Object.assign(p, { x, z, a: this.rng() * TAU, alive: true, out: false, pts: [], cells: [], shield: 0, boost: 0, safe: 2.5, plan: null, count: 0, gen: p.gen + 1 });
    p.want = p.a;
    const R = 4.3, i0 = cellOf(x - R), i1 = cellOf(x + R), j0 = cellOf(z - R), j1 = cellOf(z + R);
    for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) {
      const c = j * N + i;
      if (Math.hypot(posOf(i) - x, posOf(j) - z) < R && this.mask[c]) {
        const o = this.own[c]; if (o && o !== p.id) this.players[o - 1].count--;
        if (o !== p.id) p.count++; this.own[c] = p.id; this.birth[c] = b;
      }
    }
    this.touch(i0, j0, i1, j1); this.events.push({ e: 'spawn', p });
  }
  addBead() { const [x, z] = this.freeSpot(2); this.beads.push({ x, z, k: this.rng() }); }
  clearTrail(p) { for (const c of p.cells) if (this.trail[c] === p.id) this.trail[c] = 0; p.cells = []; p.pts = []; p.out = false; }
  pct(p) { return 100 * p.count / this.total; }
  stamp(p, x, z) {
    const R = .47, i0 = cellOf(x - R), i1 = cellOf(x + R), j0 = cellOf(z - R), j1 = cellOf(z + R);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (i < 0 || j < 0 || i >= N || j >= N) continue;
      const c = j * N + i;
      if (!this.mask[c] || this.own[c] === p.id || this.trail[c] === p.id) continue;
      if (Math.hypot(posOf(i) - x, posOf(j) - z) > R + .1) continue;
      p.cells.push(c);
      if (this.trail[c]) continue;                        // leave a rival's thread for the head to cut
      this.trail[c] = p.id; this.tage[c] = this.t;
    }
  }
  capture(p) {
    const { own, seen, stack, mask, birth } = this, id = p.id;
    let i0 = N, j0 = N, i1 = 0, j1 = 0;
    for (const c of p.cells) if (own[c] !== id) this.take(c, p);
    for (let j = 0, c = 0; j < N; j++) for (let i = 0; i < N; i++, c++) if (own[c] === id) { if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; }
    const li = i0 - 1, lj = j0 - 1, w = i1 - i0 + 3, h = j1 - j0 + 3; let sp = 0;
    seen.fill(0, 0, w * h);
    const at = (u, v) => { const i = u + li, j = v + lj; return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
    const push = (u, v) => { if (u < 0 || v < 0 || u >= w || v >= h) return; const s = v * w + u; if (seen[s]) return; const c = at(u, v); if (c >= 0 && own[c] === id) return; seen[s] = 1; stack[sp++] = s; };
    push(0, 0);
    while (sp) { const s = stack[--sp], u = s % w, v = (s - u) / w; push(u + 1, v); push(u - 1, v); push(u, v + 1); push(u, v - 1); }
    let gain = p.cells.length;
    for (let v = 1; v < h - 1; v++) for (let u = 1; u < w - 1; u++) if (!seen[v * w + u]) { const c = at(u, v); if (c >= 0 && own[c] !== id && mask[c] && this.take(c, p)) gain++; }
    this.clearTrail(p); this.touch(i0, j0, i1, j1);
    for (let k = this.beads.length; k--;) { const b = this.beads[k]; if (own[this.idx(b.x, b.z)] === id) this.gotBead(p, k); }
    this.events.push({ e: 'capture', p, gain });
    for (const q of this.players) if (q !== p && q.alive && !q.idle && q.count < 14) this.kill(q, p, 'covered');
  }
  take(c, p) {
    const o = this.own[c];
    if (o) { const q = this.players[o - 1]; if (q.idle) return false; q.count--; }
    this.own[c] = p.id; p.count++;
    const x = posOf(c % N), z = posOf((c / N) | 0);
    this.birth[c] = Math.round((this.t + Math.hypot(x - p.x, z - p.z) * .013) / TICK) & 65535;
    return true;
  }
  gotBead(p, k) { const b = this.beads[k]; this.beads.splice(k, 1); p.beads++; this.events.push({ e: 'bead', p, x: b.x, z: b.z }); }
  kill(p, by, why) {
    if (!p.alive || p.idle) return;
    p.alive = false; p.respawn = 3.5 + this.rng() * 3;
    if (by && by !== p) by.kills++;
    this.events.push({ e: 'kill', p, by, why, x: p.x, z: p.z });
    this.clearTrail(p);
    if (!p.bot) return;                                   // the player's rug waits, in case they continue
    this.wipe(p);
  }
  wipe(p) { for (let c = 0; c < N * N; c++) if (this.own[c] === p.id) this.own[c] = 0; p.count = 0; this.touch(0, 0, N - 1, N - 1); }
  revive(p) {                                             // back on the nearest cell of the rug that is left
    let best = -1, bd = 1e9;
    for (let c = 0; c < N * N; c++) if (this.own[c] === p.id) { const d = Math.hypot(posOf(c % N) - p.x, posOf((c / N) | 0) - p.z); if (d < bd) { bd = d; best = c; } }
    if (best < 0 || p.count < 60) return this.spawn(p);
    Object.assign(p, { x: posOf(best % N), z: posOf((best / N) | 0), alive: true, safe: 3.5, gen: p.gen + 1 });
  }
  step(dt) {
    this.t += dt; if (this.freezeT > 0) this.freezeT -= dt;
    for (const p of this.players) {
      if (!p.alive) { if (p.bot && (p.respawn -= dt) < 0) this.spawn(p); continue; }
      p.shield -= dt; p.boost -= dt; p.safe -= dt;
      if (p.idle) continue;
      if (this.freezeT > 0 && this.freezeBy !== p.id) continue;
      if (p.bot && (p.think -= dt) < 0) { p.think = .09 + this.rng() * .05; this.ai(p); }
      this.move(p, dt);
    }
    while (this.beads.length < 16) this.addBead();
    if (this.usePowers && (this.nextPower -= dt) < 0) {
      this.nextPower = 9; if (this.powers.length < 3) { const [x, z] = this.freeSpot(3); this.powers.push({ x, z, type: ['shield', 'speed', 'freeze'][Math.floor(this.rng() * 3)] }); }
    }
  }
  move(p, dt) {
    const d = angDiff(p.a, p.want), m = (p.bot ? 6.5 : 9.5) * dt; p.a += Math.max(-m, Math.min(m, d));
    let left = SPEED * p.speed * (p.boost > 0 ? 1.42 : 1) * (p.bot ? .9 + .1 * this.diff : 1) * dt;
    while (left > 0 && p.alive) {
      const s = Math.min(.16, left); left -= s;
      p.x += Math.cos(p.a) * s; p.z += Math.sin(p.a) * s;
      for (const o of this.obstacles) { const dx = p.x - o.x, dz = p.z - o.z, l = Math.hypot(dx, dz) || 1, r = o.r + .75; if (l < r) { p.x = o.x + dx / l * r; p.z = o.z + dz / l * r; } }
      const th = Math.atan2(p.z, p.x), r = this.shape(th) - .4, l = Math.hypot(p.x, p.z);
      if (l > r) { p.x *= r / l; p.z *= r / l; }
      this.cell(p);
    }
    if (!p.alive) return;
    for (let k = this.beads.length; k--;) if (Math.hypot(this.beads[k].x - p.x, this.beads[k].z - p.z) < 1.4) this.gotBead(p, k);
    for (let k = this.powers.length; k--;) { const w = this.powers[k]; if (Math.hypot(w.x - p.x, w.z - p.z) < 1.8) { this.powers.splice(k, 1); this.power(p, w.type); } }
  }
  power(p, type) {
    if (type === 'freeze' && p.bot) type = 'shield';      // bots never freeze the player
    if (type === 'shield') p.shield = 6; if (type === 'speed') p.boost = 5; if (type === 'freeze') { this.freezeBy = p.id; this.freezeT = 3; }
    this.events.push({ e: 'power', p, type });
  }
  cell(p) {
    const c = this.idx(p.x, p.z); if (c < 0) return;
    const o = this.trail[c];
    if (o) {
      const q = this.players[o - 1];
      if (o === p.id) { if (p.out && this.t - this.tage[c] > .5 && this.own[c] !== p.id && p.shield <= 0) return this.kill(p, p, 'self'); }
      else if (q.alive && q.shield <= 0 && q.safe <= 0) this.kill(q, p, 'cut');
    }
    if (this.own[c] === p.id) { if (p.out) { p.pts.push(p.x, p.z); this.capture(p); } }
    else {
      if (!p.out) { p.out = true; p.pts = [p.x - Math.cos(p.a) * .5, p.z - Math.sin(p.a) * .5]; this.events.push({ e: 'leave', p }); }
      const n = p.pts.length;
      if (Math.hypot(p.pts[n - 2] - p.x, p.pts[n - 1] - p.z) > .34) p.pts.push(p.x, p.z);
      this.stamp(p, p.x, p.z);
    }
  }
  // ---------- rivals ----------
  home(p) {
    let best = null, bd = 1e9;
    for (let k = 0; k < 20; k++) { const a = k * TAU / 20; for (let d = .6; d < Math.min(bd, 60); d += .6) { const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, c = this.idx(x, z); if (c < 0) break; if (this.own[c] === p.id) { bd = d; best = [x + Math.cos(a) * .8, z + Math.sin(a) * .8]; break; } } }
    return best && { x: best[0], z: best[1], d: bd };
  }
  ai(p) {
    const c = this.idx(p.x, p.z), at = c >= 0 && this.own[c] === p.id; let tx, tz;
    const home = at ? { x: p.x, z: p.z, d: 0 } : this.home(p) || { x: 0, z: 0, d: 30 };
    let hunt = null, hd = 5 + 9 * p.bold * this.diff;
    for (const q of this.players) {
      if (q === p || !q.alive || !q.out || q.shield > 0 || q.safe > 0) continue;
      const reach = q.bot ? hd : hd * (.45 + .75 * this.diff);
      for (let k = 0; k < q.pts.length; k += 6) { const d = Math.hypot(q.pts[k] - p.x, q.pts[k + 1] - p.z); if (d < reach && (!hunt || d < hunt.d)) hunt = { x: q.pts[k], z: q.pts[k + 1], d }; }
    }
    if (p.out && p.shield <= 0) {
      let risk = false;
      for (const q of this.players) { if (q === p || !q.alive || q.idle) continue; for (let k = 0; k < p.pts.length && !risk; k += 8) if (Math.hypot(p.pts[k] - q.x, p.pts[k + 1] - q.z) < 2.5 + home.d * (.25 + .75 * this.diff)) risk = true; }
      if (risk && !(hunt && hunt.d < 3)) p.plan = [];
    }
    if (hunt && (!p.out || hunt.d < home.d + 5)) { tx = hunt.x; tz = hunt.z; }
    else {
      if (at && !(p.plan && p.plan.length && p.plan.fresh)) p.plan = this.makePlan(p);
      while (p.plan && p.plan.length && Math.hypot(p.plan[0][0] - p.x, p.plan[0][1] - p.z) < 1.8) { p.plan.shift(); p.plan.fresh = p.plan.length > 1; }
      if (p.plan && p.plan.length) [tx, tz] = p.plan[0]; else { tx = home.x; tz = home.z; }
    }
    const want = Math.atan2(tz - p.z, tx - p.x); let best = want, bs = 1e9;
    for (const off of [0, .35, -.35, .75, -.75, 1.25, -1.25, 1.9, -1.9, 2.6, -2.6]) {
      const a = want + off; let s = Math.abs(off) + Math.abs(angDiff(p.a, a)) * .12;
      for (let d = .8; d < 5.5; d += .5) {
        const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, k = this.idx(x, z);
        if (k < 0 || !this.mask[k] || this.obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + .8)) { s += 3 * (6 - d) / 6; break; }
        if (this.own[k] === p.id) break;
        if (this.trail[k] === p.id && this.t - this.tage[k] > .25) { s += 12 * (6.5 - d); break; }
      }
      if (s < bs) { bs = s; best = a; }
    }
    p.want = best;
  }
  makePlan(p) {
    let best = null, bs = -1e9; const size = Math.sqrt(p.count) * CELL;
    for (let k = 0; k < 9; k++) {
      const a = this.rng() * TAU, cx = Math.cos(a), cz = Math.sin(a); let d = 0;
      while (d < 70) { const c = this.idx(p.x + cx * d, p.z + cz * d); if (c < 0 || this.own[c] !== p.id) break; d += .7; }
      const L = (4.5 + this.rng() * 5 + size * .3) * (.6 + p.bold * .6), side = this.rng() < .5 ? 1 : -1, w = L * (.7 + this.rng() * .8) * side;
      const ex = p.x + cx * d, ez = p.z + cz * d, P = [[ex, ez], [ex + cx * L, ez + cz * L], [ex + cx * L - cz * w, ez + cz * L + cx * w], [ex + cx * 1.5 - cz * w, ez + cz * 1.5 + cx * w]];
      let s = -d * .35 + this.rng() * 5;
      for (const q of P.slice(1)) { const c = this.idx(q[0], q[1]); if (c < 0 || !this.mask[c]) s -= 9; else if (this.own[c] === p.id) s -= 5; else if (this.own[c]) s += 1.5; }
      if (s > bs) { bs = s; best = P; }
    }
    best.fresh = true; return best;
  }
}
