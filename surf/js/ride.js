import { sample, uFromS, phase, amp, U, LAND, W, shoal, depthAt } from './wave.js';
// Ride physics, in the wave's own frame. p: metres ahead of the breaking point. q: metres up the face from the trough.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const A = [0, 0, 0], B = [0, 0, 0], G = 9.8;
export class Ride {
  constructor() { const H = this.H = W.H, L = this.L = W.L; this.rs = Math.sqrt(H / 4.4); this.base = 8.3 * this.rs; this.current = 6.4 * this.rs; this.hs = H / 4.4; this.x0 = Math.random() * 900; this.reset(); }
  reset() { Object.assign(this, { p: 6 * this.L, q: this.H * .95, vx: this.base * .92, vq: -1, h: -.55, turn: 0, input: 0, t: 0, x: this.x0, flow: 0, bed: .5, depthM: 3, vp: this.base, tube: 9 * this.L, state: 'ride', air: null, points: 0, tubeT: 0, tubeBest: 0, tubeTotal: 0, tricks: [], swing: 0, swingV: 0, hot: 0, lipT: 0, combo: 0, comboT: 0, rail: 0, stall: 0, tuck: 0, best: '', len: 55 }); this.derive(); }
  at(p, q, out) { const b = phase(p, this.tube), u = uFromS(-q / this.H, b); sample(u, b, A); const a = amp(p); out[0] = p; out[1] = A[1] * this.H * a; out[2] = A[0] * this.H; return u; }
  top(b) { return 5.2 + W.hol * (4.1 * ss(.52, .82, b) + .9 * ss(.84, .95, b)) + (1 - W.hol) * .5 * ss(.6, .9, b); }
  derive() {
    this.b = phase(this.p, this.tube); const T = this.top(this.b); sample(U(T), this.b, A); this.qTop = -A[2] * this.H;
    const a = [0, 0, 0], c = [0, 0, 0], d = [0, 0, 0], e = [0, 0, 0], o = this.pos = [0, 0, 0]; this.u = this.at(this.p, this.q, o) * LAND; this.at(this.p, this.q + .28, a); this.at(this.p, this.q - .28, c); this.at(this.p + .5, this.q, d); this.at(this.p - .5, this.q, e);
    this.tq = norm(a.map((v, i) => v - c[i])); this.tx = norm(d.map((v, i) => v - e[i])); this.n = norm(cross(this.tq, this.tx)).map(v => -v); if (this.n[1] < 0 && this.b < .5) this.n = this.n.map(v => -v); this.slope = this.tq[1];
  }
  // judges tire of repeats: every repeat of the same trick is worth less
  say(name, pts, big) { this.combo = this.comboT > 0 ? Math.min(this.combo + 1, 6) : 1; this.comboT = 3.2; const k = 1 + (this.combo - 1) * .2; const seen = this.tricks.filter(t => t.name === name).length; pts = Math.round(pts * k * Math.max(.03, .68 ** seen)); this.points += pts; this.tricks.push({ name, pts, big, combo: this.combo }); this.onTrick?.(name, pts, big, this.combo); }
  get score() { return Math.min(10, 10 * (1 - Math.exp(-this.points / 2400))); }
  fall(why) { if (this.state !== 'ride') return; this.state = 'fall'; this.why = why; this.fallT = 0; this.onFall?.(why); }
  // steer: -1 down the face .. +1 up; push: -1 stall (hand in the wall) .. +1 tuck for speed
  step(dt, steer, push) {
    this.t += dt; const H = this.H;
    // the sea floor shapes the wave: a ledge makes it stand up, run faster and throw a longer tube; a channel lets it fatten and slow
    const X = this.x + this.p, L = this.L, rs = this.rs; this.depthM = depthAt(X); this.bed = mix(this.bed, shoal(this.x), 1 - Math.exp(-dt * 1.6)); this.tube = (3.2 + 11.5 * this.bed) * L; const pulse = .84 + .32 * this.bed;
    const lead = this.p / L - 2.9; this.vp = this.base * pulse + (this.state === 'ride' ? rs * (lead > 0 ? Math.min(lead * .2, 4.4) : Math.max(lead * .30, -2.8)) : 0) - (this.t < 2.5 ? 1.2 * rs : 0);
    this.x += this.vp * dt; this.flow += this.current * dt; this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    if (this.state !== 'ride') { this.fallT = (this.fallT || 0) + dt; this.p -= this.vp * dt * .25; return; }
    this.stall = mix(this.stall, cl(-push), dt * 6); this.tuck = mix(this.tuck, cl(push), dt * 6);
    if (this.air) return this.fly(dt, steer); this.input = mix(this.input, steer, 1 - Math.exp(-dt * 12));
    const face = ss(-.4 * this.hs, 1.6 * this.hs, this.q), w = 2.1 * rs * face, free = Math.abs(steer) < .08, sp = Math.hypot(this.vx, this.vq);
    let om; if (free) { const aim = cl((H * .40 - this.q) * .26 / this.hs - this.vq * .05 / rs, -.55, .55); om = cl((aim - this.h) * 2.6, -2.2, 2.2); } else om = steer * mix(1.7, 3.3, cl(sp / 11 / rs)) * (1 - this.tuck * .35);
    this.turn = mix(this.turn, om, 1 - Math.exp(-dt * 7)); this.h = cl(this.h + this.turn * dt, -1.2, 2.7);
    // water rushes up the face; the board only slides along its own axis relative to it
    let rx = this.vx, rq = this.vq - w; const cx = Math.cos(this.h), cq = Math.sin(this.h), r0 = Math.hypot(rx, rq); let al = rx * cx + rq * cq, px = rx - al * cx, pq = rq - al * cq; const grip = Math.exp(-dt * 6.5); px *= grip; pq *= grip;
    const keep = Math.sqrt(Math.max(0, r0 * r0 - px * px - pq * pq)); al = al > 0 ? mix(al, keep, .80) : al + 4 * dt;
    al -= (.0125 * (1 - .22 * this.tuck) + .040 * this.stall + .0035 * Math.abs(this.turn)) * al * Math.abs(al) * dt / (rs * rs);
    const pl = this.p / L, pocket = ss(-9, 0, pl) * (1 - ss(7, 19, pl)) * (.8 + .4 * this.bed); al += (2.3 * pocket + 1.5 * this.tuck) * dt * (cx > -.2 ? 1 : .3);
    rx = al * cx + px; rq = al * cq + pq; this.vx = rx; this.vq = rq + w - G * this.slope * dt;
    this.p += (this.vx - this.vp) * dt; this.q += this.vq * dt; this.rail = Math.abs(this.turn) * cl(sp / 10 / rs) / 3.3;
    this.derive();
    if (this.q < -H * 1.25) { this.q = -H * 1.25; this.vq = Math.max(0, this.vq); if (this.h < 0) this.h *= 1 - 3 * dt; }
    if (this.p > 27 * L) { this.p = 27 * L; this.vx = Math.min(this.vx, this.vp); }
    // turns
    this.swing += this.turn * dt; const dirn = Math.sign(this.turn); if (dirn !== this.swingV && Math.abs(this.turn) > .5) { this.endTurn(sp); this.swingV = dirn; this.swing = 0; this.maxQ = this.q; } this.maxQ = Math.max(this.maxQ || 0, this.q);
    // lip
    const over = this.q - this.qTop;
    if (over > 0) {
      if (this.b < .80 && this.vq > 3.6 * Math.max(rs, .82) && this.h > .3) return this.launch();
      this.q = this.qTop; this.lipT += dt; if (this.vq > 0) this.vq = -1.2 * rs; this.h = Math.min(this.h, .35) - 2.6 * dt; if (W.hol > .6 && this.b > .84 && this.lipT > .55) return this.fall('lip');
    } else this.lipT = Math.max(0, this.lipT - dt * 2);
    // barrel
    const z = this.pos[2] / H, inTube = W.hol > .6 && this.b > .84 && this.b < 1.24 && z < .78 && pl < 1.2; this.inTube = inTube; this.depth = mix(this.depth || 0, inTube ? cl((1.8 - pl) / 4) : 0, 1 - Math.exp(-dt * 5));
    if (inTube) { this.tubeT += dt; this.tubeTotal += dt; this.points += 115 * dt * (1 + cl(-pl / 8)); } else if (this.tubeT > 0 && pl > 1.2) { if (this.tubeT > .7) { this.tubeBest = Math.max(this.tubeBest, this.tubeT); this.say(this.tubeT > 4 ? 'טיוב ענק!' : this.tubeT > 2 ? 'טיוב עמוק!' : 'טיוב', 160 * this.tubeT, this.tubeT > 2); this.onSpit?.(); } this.tubeT = 0; }
    if (this.b > (W.hol > .6 ? 1.2 : 1.6)) return this.fall('foam'); if (W.hol > .6 && pl < -.8 && z >= .84) return this.fall(z > 1.6 ? 'foam' : 'lip');
    if (this.t > this.len) { this.state = 'done'; this.say('סיום מושלם', 180, true); this.onDone?.(); }
  }
  endTurn(sp) {
    const a = Math.abs(this.swing), deg = a * 57.3; if (deg < 62 || sp < 5.5 * this.rs) return; const k = sp / 9 / this.rs, hi = (this.maxQ || 0) / this.qTop, pocket = 1.35 - cl(this.p / this.L / 22);
    if (this.swingV < 0 && hi > .82 && deg > 75) this.say(deg > 125 ? 'סנאפ' : 'אוף דה ליפ', 1.5 * deg * k * pocket, deg > 125); else if (this.swingV < 0 && deg > 115) this.say('קאטבק', 1.25 * deg * k * pocket, false); else if (this.swingV > 0 && deg > 85 && this.q < this.H * .35) this.say('בוטום טרן', .7 * deg * k * pocket, false);
  }
  launch() { const v = Math.min(this.vq, 9); this.air = { t: 0, T: .42 + v * .098, y: .35 + v * v / 26, spin: 0, w: 0, arm: false, s0: 0, p: this.p, q0: this.qTop, h0: this.h }; this.onAir?.(); }
  fly(dt, steer) {
    const a = this.air; a.t += dt; if (a.t < .02) a.s0 = steer; if (Math.abs(steer) < .25 || steer * a.s0 < 0) a.arm = true; if (!a.arm) steer = 0; a.w = mix(a.w, steer * 8.4, 1 - Math.exp(-dt * 6)); if (Math.abs(steer) < .1) { const near = Math.round(a.spin / 6.283) * 6.283; a.w = mix(a.w, (near - a.spin) * 5, dt * 8); } a.spin += a.w * dt; this.p += Math.max(this.vx * .97 - this.vp, (1.4 - this.p / this.L * .1) * this.rs) * dt;
    const k = cl(a.t / a.T); this.q = mix(a.q0, a.q0 - .9, k * k); this.derive(); const y = 4 * k * (1 - k) * a.y; this.pos[1] += y; this.pos[2] += Math.sin(k * 3.1416) * .7; this.airY = y; this.h = mix(a.h0, -.7, k);
    if (k >= 1) { const full = Math.round(a.spin / 6.283), miss = Math.abs(a.spin - full * 6.283), deg = Math.abs(full) * 360; this.air = null; this.airY = 0; this.vq = -3.2 * this.rs; this.h = -.7; this.turn = 0; this.lipT = 0; if (miss > 1.15) return this.fall('land'); this.say(deg ? `אייר ${deg}` : 'אייר', 130 + a.y * 60 + deg * .75, true); this.onLand?.(); }
  }
}
export const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// the attract-mode surfer: sets a line, tucks into the barrel, carves out, repeats
export function autopilot(r) {
  if (r.air) return [r.air.t < .06 ? 0 : r.air.t < r.air.T * .45 ? .9 : 0, 0]; const c = r.t % 14, H = r.H, pl = r.p / r.L, hold = k => cl((H * k - r.q) * .5 / r.hs - r.h * 1.2 - r.vq * .12 / r.rs, -1, 1) || .09;
  if (c < 7.5) return [hold(.34), pl > -1.6 ? -.75 : 1]; if (pl < 5) return [hold(.38), 1];
  const tgt = Math.sin(r.t * 2.4) > 0 ? .80 : .16; return [cl((tgt * H - r.q) * .4 / r.hs - r.h * .8, -1, 1), .5];
}
