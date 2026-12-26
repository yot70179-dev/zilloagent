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
  heart: a => 40 - 9 * Math.sin(a) * Math.abs(Math.sin(a)) + 5 * Math.cos(2 * a) - 5 * Math.exp(-(((a + Math.PI * 1.5) % (Math.PI * 2) - Math.PI) ** 2) * 6),
  gear: a => 44 + 3.5 * Math.tanh(3 * Math.sin(8 * a)),
  leaf: a => 1 / Math.hypot(Math.cos(a) / 34, Math.sin(a) / 46) + 5 * Math.cos(2 * a + 1.2),
  bean: a => 42 + 6 * Math.cos(a) - 6 * Math.sin(2 * a),
};
// What kind of weaver a rival is: how much it likes hunting, how early it runs home, how far it dares to go.
export const TRAITS = [
  { name: 'חקלאי', hunt: .55, wary: 1, loop: 1 }, { name: 'צייד', hunt: 1.5, wary: .75, loop: .85 }, { name: 'זהיר', hunt: .4, wary: 1.6, loop: .7 },
  { name: 'חמדן', hunt: .7, wary: .7, loop: 1.4 }, { name: 'ערמומי', hunt: 1.15, wary: 1.2, loop: .95 },
];
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const cellOf = v => Math.floor((v + W / 2) / CELL);
const posOf = c => (c + .5) * CELL - W / 2;

export class Sim {
  constructor({ shape = 'hoop', obstacles = [], count = 7, diff = .5, rng = Math.random, powers = true, goal = null, ice = [], rollers = [], moth = 0, night = false, currents = [], octo = 0, bubbles = false }) {
    Object.assign(this, { shape: SHAPES[shape], obstacles: obstacles.map(o => ({ ...o })), goal, ice, night, currents, bubbles, bigLoop: 0, diff, rng, usePowers: powers, t: 0, events: [], beads: [], powers: [], freezeBy: 0, freezeT: 0 });
    this.own = new Uint8Array(N * N); this.trail = new Uint8Array(N * N); this.birth = new Uint16Array(N * N);
    this.tage = new Float32Array(N * N); this.mask = new Uint8Array(N * N);
    this.seen = new Uint8Array(N * N); this.stack = new Int32Array(N * N);
    this.dirty = null; this.total = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = posOf(i), z = posOf(j);
      if (Math.hypot(x, z) < this.shape(Math.atan2(z, x))) { this.mask[j * N + i] = 1; this.total++; }
    }
    this.rollers = rollers.map(q => ({ ...q, x: q.x0, z: q.z0, moving: true })); this.obstacles.push(...this.rollers);
    this.moth = moth ? { x: 0, z: -30, a: 0, hp: moth, hits: 0, stun: 4, eat: 0, to: null } : null;
    // the thread octopus sleeps in the middle; weave a loop right round it to tuck it in
    this.octo = octo ? { x: 0, z: 0, r: 3.6, n: octo, hits: 0, a: rng() * TAU, len: 5, rest: 5, arms: 3 } : null; if (this.octo) this.obstacles.push(this.octo);
    this.players = [];
    for (let i = 0; i < count; i++) {
      const p = { id: i + 1, bot: i > 0, idle: false, alive: false, x: 0, z: 0, a: 0, want: 0, speed: 1, out: false, pts: [], cells: [], count: 0, kills: 0, beads: 0,
        shield: 0, boost: 0, hidden: 0, respawn: 0, safe: 0, think: 0, plan: null, gen: 0, mem: {}, mood: 'farm', look: 0, trait: TRAITS[(i + Math.floor(rng() * 2)) % TRAITS.length] };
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
    if (p.count) this.wipe(p);
    const [x, z] = at || this.freeSpot(6), b = Math.round(this.t / TICK) & 65535;
    Object.assign(p, { x, z, a: this.rng() * TAU, alive: true, out: false, pts: [], cells: [], shield: 0, boost: 0, hidden: 0, safe: p.bot ? 1 : 2.5, plan: null, mem: {}, mood: 'farm', count: 0, gen: p.gen + 1 });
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
    let gain = 0; const before = p.count;
    for (let v = 1; v < h - 1; v++) for (let u = 1; u < w - 1; u++) if (!seen[v * w + u]) { const c = at(u, v); if (c >= 0 && own[c] !== id && mask[c] && this.take(c, p)) gain++; }
    gain += p.cells.length; if (p.id === 1) this.bigLoop = Math.max(this.bigLoop, 100 * (p.count - before) / this.total);
    this.clearTrail(p); this.touch(i0, j0, i1, j1);
    for (let k = this.beads.length; k--;) { const b = this.beads[k]; if (own[this.idx(b.x, b.z)] === id) this.gotBead(p, k); }
    this.events.push({ e: 'capture', p, gain });
    if (this.octo && own[this.idx(this.octo.x, this.octo.z)] === id) this.wrapped(p);
    for (const q of this.players) if (q !== p && q.alive && !q.idle && q.count < 14) this.kill(q, p, 'covered');
  }
  wrapped(p) {                                            // a loop closed round the octopus: it shakes the rug off
    const o = this.octo, R = 9, i0 = cellOf(o.x - R), i1 = cellOf(o.x + R), j0 = cellOf(o.z - R), j1 = cellOf(o.z + R);
    for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) { const c = j * N + i, k = this.own[c]; if (k && !this.players[k - 1].idle && Math.hypot(posOf(i) - o.x, posOf(j) - o.z) < R) { this.own[c] = 0; this.players[k - 1].count--; } }
    this.touch(i0, j0, i1, j1); o.rest = 4.5; if (p.id === 1) o.hits++; this.events.push({ e: 'octo', p, x: o.x, z: o.z });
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
    const won = { e: 'kill', p, by, why, x: p.x, z: p.z, gain: 0 }; this.events.push(won);
    this.clearTrail(p);
    if (p.bot && by && by.id === 1 && by !== p) for (let c = 0; c < N * N; c++) if (this.own[c] === p.id && this.take(c, by)) won.gain++;   // the player inherits the land of whoever they knock out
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
    this.hazards(dt);
    for (const p of this.players) {
      if (!p.alive) { if (p.bot && (p.respawn -= dt) < 0) this.spawn(p); continue; }
      p.shield -= dt; p.boost -= dt; p.safe -= dt; p.hidden -= dt;
      if (p.idle) continue;
      if (this.freezeT > 0 && this.freezeBy !== p.id) continue;
      if (p.bot && (p.think -= dt) < 0) { p.think = .09 + this.rng() * .05; this.ai(p); }
      this.move(p, dt);
    }
    this.contact();
    while (this.beads.length < 16) this.addBead();
    if (this.usePowers && (this.nextPower -= dt) < 0) {
      this.nextPower = 9; if (this.powers.length < 3) { const [x, z] = this.freeSpot(3); this.powers.push({ x, z, type: this.bubbles && this.rng() < .5 ? 'bubble' : ['shield', 'speed', 'freeze'][Math.floor(this.rng() * 3)] }); }
    }
  }
  move(p, dt) {
    const d = angDiff(p.a, p.want), slip = this.ice.some(o => Math.hypot(o.x - p.x, o.z - p.z) < o.r), m = (p.bot ? 6.5 : 9.5) * (slip ? .28 : 1) * dt; p.slip = slip; p.a += Math.max(-m, Math.min(m, d));
    let left = SPEED * p.speed * (p.boost > 0 ? 1.42 : 1) * (p.bot ? .9 + .1 * this.diff : 1) * dt;
    while (left > 0 && p.alive) {
      const s = Math.min(.16, left); left -= s;
      p.x += Math.cos(p.a) * s; p.z += Math.sin(p.a) * s;
      for (const q of this.currents) if (this.inCurrent(q, p.x, p.z)) { p.x += Math.cos(q.a) * s * q.v; p.z += Math.sin(q.a) * s * q.v; }
      for (const o of this.obstacles) { const dx = p.x - o.x, dz = p.z - o.z, l = Math.hypot(dx, dz) || 1, r = o.r + .75; if (l < r) { p.x = o.x + dx / l * r; p.z = o.z + dz / l * r; } }
      const th = Math.atan2(p.z, p.x), r = this.shape(th) - .4, l = Math.hypot(p.x, p.z);
      if (l > r) { p.x *= r / l; p.z *= r / l; }
      this.cell(p);
    }
    if (!p.alive) return;
    for (let k = this.beads.length; k--;) if (Math.hypot(this.beads[k].x - p.x, this.beads[k].z - p.z) < 1.4) this.gotBead(p, k);
    for (let k = this.powers.length; k--;) { const w = this.powers[k]; if (Math.hypot(w.x - p.x, w.z - p.z) < 1.8) { this.powers.splice(k, 1); this.power(p, w.type); } }
  }
  // Bodies touching: whoever is outside their own land is out. Both outside: the one with less land.
  contact() {
    const P = this.players;
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
      const p = P[i], q = P[j]; if (!p.alive || !q.alive || p.idle || q.idle || Math.hypot(p.x - q.x, p.z - q.z) > 1.7 || !(p.out || q.out)) continue;
      const lose = p.out && q.out ? (p.count < q.count ? p : q) : p.out ? p : q, by = lose === p ? q : p;
      if (lose.shield <= 0 && lose.safe <= 0) this.kill(lose, by, 'touch');
    }
  }
  // The whole body counts when it brushes a rival's trail, not just its middle.
  brush(p) {
    const r = p.bot ? .5 : .95;
    for (let k = -2; k <= 2; k++) {
      const c = this.idx(p.x + Math.cos(p.a + k * .7) * r, p.z + Math.sin(p.a + k * .7) * r), o = c < 0 ? 0 : this.trail[c]; if (!o || o === p.id) continue;
      const q = this.players[o - 1]; if (q.alive && q.shield <= 0 && q.safe <= 0) this.kill(q, p, 'cut');
    }
  }
  inCurrent(q, x, z) { const c = Math.cos(q.a), s = Math.sin(q.a), u = (x - q.x) * c + (z - q.z) * s, v = (z - q.z) * c - (x - q.x) * s; return Math.abs(u) < q.l && Math.abs(v) < q.w; }
  power(p, type) {
    if (type === 'freeze' && p.bot) type = 'shield';      // bots never freeze the player
    if (type === 'shield') p.shield = 6; if (type === 'speed') p.boost = 5; if (type === 'bubble') p.hidden = 5; if (type === 'freeze') { this.freezeBy = p.id; this.freezeT = 3; }
    this.events.push({ e: 'power', p, type });
  }
  cell(p) {
    const c = this.idx(p.x, p.z); if (c < 0) return;
    this.brush(p); const o = this.trail[c];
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
  // ---------- goals: every arena asks for something different ----------
  progress() {                                            // { now, need, lost }
    const g = this.goal, p = this.players[0], left = g?.time ? Math.max(0, g.time - this.t) : null; if (!g) return { now: 0, need: 1 };
    const now = { area: this.pct(p), hunt: p.kills, beads: p.beads, loop: this.bigLoop, moth: this.moth ? this.moth.hits : 0, octo: this.octo ? this.octo.hits : 0, survive: Math.min(this.t, g.n) }[g.type];
    return { now, need: g.n, left, won: now >= g.n && p.alive, lost: left === 0 && now < g.n };
  }
  // ---------- rolling yarn and the moth ----------
  hazards(dt) {
    for (const o of this.rollers) {
      const L = Math.hypot(o.x1 - o.x0, o.z1 - o.z0), u = (this.t * o.v / L) % 2, k = u < 1 ? u : 2 - u;
      o.x = o.x0 + (o.x1 - o.x0) * k; o.z = o.z0 + (o.z1 - o.z0) * k; o.dir = u < 1 ? 1 : -1;
      for (let a = 0; a < 9; a++) {
        const c = this.idx(o.x + (a ? Math.cos(a * TAU / 8) * o.r * .8 : 0), o.z + (a ? Math.sin(a * TAU / 8) * o.r * .8 : 0)), q = c >= 0 && this.trail[c] ? this.players[this.trail[c] - 1] : null;
        if (q && q.alive && q.shield <= 0 && q.safe <= 0) this.kill(q, null, 'roller');
      }
    }
    const oc = this.octo;
    if (oc && !(this.goal?.type === 'octo' && oc.hits >= oc.n)) {
      if ((oc.rest -= dt) < -5.5 && oc.arms > 1) oc.rest = 7;     // it tires: arms out for 5.5 s, then curled up for 7
      const want = oc.rest > 0 ? 3.4 : 9.5 + 2.5 * Math.sin(this.t * .8); oc.len += (want - oc.len) * Math.min(1, dt * 2.2); oc.a += (oc.rest > 0 ? .15 : .42 + .1 * oc.hits) * dt;
      for (let k = 0; k < oc.arms; k++) for (let d = oc.r; d < oc.len; d += .3) {
        const a = oc.a + k * TAU / oc.arms, c = this.idx(oc.x + Math.cos(a) * d, oc.z + Math.sin(a) * d), q = c >= 0 && this.trail[c] ? this.players[this.trail[c] - 1] : null;
        if (q && q.alive && q.shield <= 0 && q.safe <= 0) this.kill(q, null, 'octo');
      }
    }
    const m = this.moth; if (!m || m.hits >= m.hp) return; m.stun -= dt; const me = this.players[0];
    if (me.alive && !me.idle && m.stun <= 0 && Math.hypot(me.x - m.x, me.z - m.z) < 2.6) { m.hits++; m.stun = 3.2; m.to = null; m.eat = 0; m.a = Math.atan2(m.z - me.z, m.x - me.x); this.events.push({ e: 'moth', x: m.x, z: m.z }); }
    if (m.stun > 0) { if (this.inside(m.x + Math.cos(m.a) * 3, m.z + Math.sin(m.a) * 3)) { m.x += Math.cos(m.a) * 13 * dt; m.z += Math.sin(m.a) * 13 * dt; } else m.a += 2.4 * dt * 3; return; }
    if (!m.to) {                                          // it can smell the biggest rugs
      for (let k = 0; k < 60 && !m.to; k++) { const c = Math.floor(this.rng() * N * N), o = this.own[c]; if (o && this.players[o - 1].count > 1500 && (k > 30 || o === 1)) m.to = [posOf(c % N), posOf((c / N) | 0)]; }
      if (!m.to) m.to = this.freeSpot(6);
    }
    const dx = m.to[0] - m.x, dz = m.to[1] - m.z, d = Math.hypot(dx, dz);
    if (d > .6) { m.a += angDiff(m.a, Math.atan2(dz, dx)) * Math.min(1, dt * 5); const v = Math.min(d, (4.2 + 2.6 * this.diff) * dt); m.x += dx / d * v; m.z += dz / d * v; return; }
    if ((m.eat += dt) > 1.1) {
      m.eat = 0; m.to = null; const R = 2.1, i0 = cellOf(m.x - R), i1 = cellOf(m.x + R), j0 = cellOf(m.z - R), j1 = cellOf(m.z + R); let n = 0;
      for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) { const c = j * N + i, o = this.own[c]; if (o && this.players[o - 1].count > 600 && !this.players[o - 1].idle && Math.hypot(posOf(i) - m.x, posOf(j) - m.z) < R) { this.own[c] = 0; this.players[o - 1].count--; n++; } }
      if (n) { this.touch(i0, j0, i1, j1); this.events.push({ e: 'munch', x: m.x, z: m.z }); }
    }
  }
  // ---------- rivals: they act only on what they can see, or remember seeing ----------
  range(p) { return (12 + 13 * this.diff) * (this.night ? .62 : 1); }
  fov(p) { return 1.9 + 1.5 * this.diff; }                 // full angle, radians
  sees(p, x, z) {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d > this.range(p)) return false;
    if (d > 3.5 && Math.abs(angDiff(p.a + p.look, Math.atan2(dz, dx))) > this.fov(p) / 2) return false;
    for (const o of this.obstacles) {                     // buttons, cookies and trunks block the view
      const t = ((o.x - p.x) * dx + (o.z - p.z) * dz) / (d * d || 1); if (t > 0 && t < 1 && Math.hypot(p.x + dx * t - o.x, p.z + dz * t - o.z) < o.r * .85) return false;
    }
    return true;
  }
  observe(p) {
    const react = .55 - .45 * this.diff, keep = 1.4 + 3 * this.diff;
    for (const q of this.players) {
      if (q === p) continue; let m = p.mem[q.id];
      const clear = q.hidden <= 0, head = clear && q.alive && !q.idle && this.sees(p, q.x, q.z); let pts = null, root = false;
      if (clear && q.alive && q.out && q.shield <= 0 && q.safe <= 0) for (let k = 0; k < q.pts.length; k += 6) if (this.sees(p, q.pts[k], q.pts[k + 1])) { (pts ||= []).push(q.pts[k], q.pts[k + 1]); if (k < 6) root = true; }
      if (head || pts) {
        if (!m) m = p.mem[q.id] = { since: this.t, last: this.t, x: null };
        m.last = this.t; m.pts = pts; m.root = root ? [q.pts[0], q.pts[1]] : pts ? m.root : null; m.head = head;
        if (head) { m.x = q.x; m.z = q.z; m.a = q.a; m.at = this.t; m.fast = q.boost > 0; m.out = q.out; }
      } else if (m) { m.head = false; m.pts = null; if (this.t - m.last > keep || !q.alive) delete p.mem[q.id]; }
      if (m) m.aware = this.t - m.since >= react;         // nobody reacts the instant something appears
    }
  }
  guess(m) { const t = Math.min(1.2, this.t - m.at); return [m.x + Math.cos(m.a) * SPEED * t, m.z + Math.sin(m.a) * SPEED * t]; }
  setMood(p, k, q) { if (p.mood !== k) { p.mood = k; this.events.push({ e: 'mood', p, k, at: q }); } p.target = q || 0; }
  home(p) {
    let best = null, bd = 1e9;
    for (let k = 0; k < 20; k++) { const a = k * TAU / 20; for (let d = .6; d < Math.min(bd, 60); d += .6) { const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, c = this.idx(x, z); if (c < 0) break; if (this.own[c] === p.id) { bd = d; best = [x + Math.cos(a) * .8, z + Math.sin(a) * .8]; break; } } }
    return best && { x: best[0], z: best[1], d: bd };
  }
  ai(p) {
    this.observe(p);
    const T = p.trait, c = this.idx(p.x, p.z), at = c >= 0 && this.own[c] === p.id, home = at ? { x: p.x, z: p.z, d: 0 } : this.home(p) || { x: 0, z: 0, d: 30 };
    const hunters = this.players.filter(q => q !== p && q.alive && q.mood === 'hunt' && q.target === 1).length; let tx, tz, hunt = null, danger = -9, foe = 0; p.look = 0;
    for (const id in p.mem) {
      const m = p.mem[id]; if (!m.aware) continue;
      const crowd = +id === 1 && p.target !== 1 && hunters >= 1 + Math.round(this.diff * 1.4);   // only a few may chase the player at once
      if (m.x != null && p.out && p.shield <= 0) {        // can they reach my thread before I am home?
        const [ex, ez] = this.guess(m); let dE = Math.hypot(ex - p.x, ez - p.z);
        for (let k = 0; k < p.pts.length; k += 8) dE = Math.min(dE, Math.hypot(p.pts[k] - ex, p.pts[k + 1] - ez));
        const v = home.d * (m.fast ? 1.4 : 1) + 2 + 3.5 * T.wary * (.4 + .6 * this.diff) - dE; if (v > danger) { danger = v; foe = +id; }
      }
      if (!crowd && (m.pts || (m.x != null && m.out && this.t - m.at < 1))) {
        const escape = m.x == null ? 9 : m.root ? Math.hypot(m.x - m.root[0], m.z - m.root[1]) : 10;   // how far they are from safety
        const P = m.pts || [m.x - Math.cos(m.a) * 2, m.z - Math.sin(m.a) * 2];
        for (let k = 0; k < P.length; k += 2) {
          const d = Math.hypot(P[k] - p.x, P[k + 1] - p.z), lead = escape + 2.5 - d; if (lead < -7 * T.hunt * (1.1 - .6 * this.diff)) continue;
          let u = (9 + lead * .8) * T.hunt * (.45 + .75 * this.diff) - d * .55 - (p.out ? home.d * .35 * T.wary : 0); if (+id === 1) u *= .55 + .55 * this.diff; if (p.target === +id) u += 2;
          if (u > 0 && (!hunt || u > hunt.u)) hunt = { x: P[k], z: P[k + 1], u, d, id: +id };
        }
      }
    }
    const flee = danger > 0 && !(hunt && hunt.d < 2.5 + 2 * T.hunt);
    if (flee) { p.plan = []; tx = home.x; tz = home.z; this.setMood(p, 'flee', foe); }
    else if (hunt) { p.plan = []; tx = hunt.x; tz = hunt.z; this.setMood(p, 'hunt', hunt.id); }
    else {
      if (p.mood === 'hunt' && p.target && !p.mem[p.target]) this.setMood(p, 'lost'); else if (p.mood !== 'lost' || this.rng() < .08) this.setMood(p, 'farm');
      if (at && !(p.plan && p.plan.length && p.plan.fresh)) p.plan = this.makePlan(p);
      while (p.plan && p.plan.length && Math.hypot(p.plan[0][0] - p.x, p.plan[0][1] - p.z) < 1.8) { p.plan.shift(); p.plan.fresh = p.plan.length > 1; }
      if (p.plan && p.plan.length) [tx, tz] = p.plan[0]; else { tx = home.x; tz = home.z; }
      p.look = Math.sin(this.t * 1.7 + p.id * 2) * (.35 + .35 * this.diff);                            // glance around while working
    }
    if (flee || hunt) { const m = p.mem[flee ? foe : hunt.id]; if (m && m.x != null) p.look = Math.max(-.9, Math.min(.9, angDiff(p.a, Math.atan2(m.z - p.z, m.x - p.x)))); }
    const want = Math.atan2(tz - p.z, tx - p.x); let best = want, bs = 1e9;
    for (const off of [0, .35, -.35, .75, -.75, 1.25, -1.25, 1.9, -1.9, 2.6, -2.6]) {
      const a = want + off; let s = Math.abs(off) + Math.abs(angDiff(p.a, a)) * .12;
      for (let d = .8; d < 5.5; d += .5) {
        const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, k = this.idx(x, z);
        if (k < 0 || !this.mask[k] || this.obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + (o.moving ? 1.8 : .8))) { s += 3 * (6 - d) / 6; break; }
        if (this.own[k] === p.id) break;
        if (this.trail[k] === p.id && this.t - this.tage[k] > .25) { s += 12 * (6.5 - d); break; }
      }
      if (s < bs) { bs = s; best = a; }
    }
    p.want = best;
  }
  makePlan(p) {
    let best = null, bs = -1e9; const size = Math.sqrt(p.count) * CELL, T = p.trait, known = Object.values(p.mem).filter(m => m.aware && m.x != null);
    const treats = [...this.powers.map(w => [w.x, w.z, 6]), ...this.beads.map(b => [b.x, b.z, 1.6])].filter(w => this.sees(p, w[0], w[1]));
    for (let k = 0; k < 11; k++) {
      const treat = k < 2 && treats.length ? treats[Math.floor(this.rng() * treats.length)] : null, a = treat ? Math.atan2(treat[1] - p.z, treat[0] - p.x) : this.rng() * TAU, cx = Math.cos(a), cz = Math.sin(a); let d = 0;
      while (d < 70) { const c = this.idx(p.x + cx * d, p.z + cz * d); if (c < 0 || this.own[c] !== p.id) break; d += .7; }
      const L = treat ? Math.max(3, Math.hypot(treat[0] - p.x, treat[1] - p.z) - d + 1) : (4.5 + this.rng() * 5 + size * .3) * (.7 + .3 * T.loop) * (.85 + .25 * this.diff), side = this.rng() < .5 ? 1 : -1, w = L * (.7 + this.rng() * .8) * side;
      const ex = p.x + cx * d, ez = p.z + cz * d, P = [[ex, ez], [ex + cx * L, ez + cz * L], [ex + cx * L - cz * w, ez + cz * L + cx * w], [ex + cx * 1.5 - cz * w, ez + cz * 1.5 + cx * w]];
      let s = -d * .35 + this.rng() * 5 + (treat ? treat[2] : 0);
      for (const q of P.slice(1)) {
        const c = this.idx(q[0], q[1]); if (c < 0 || !this.mask[c]) s -= 9; else if (this.own[c] === p.id) s -= 5; else if (this.own[c]) s += 1.5 * T.hunt;
        if (this.octo && Math.hypot(this.octo.x - q[0], this.octo.z - q[1]) < 12) s -= 5 * T.wary;
        for (const o of this.rollers) if (Math.hypot(o.x - q[0], o.z - q[1]) < 9) s -= 3 * this.diff * T.wary;
        for (const m of known) s -= Math.max(0, 13 - Math.hypot(m.x - q[0], m.z - q[1])) * .35 * T.wary * this.diff;   // stay clear of rivals it knows about
      }
      if (s > bs) { bs = s; best = P; }
    }
    best.fresh = true; return best;
  }
}
