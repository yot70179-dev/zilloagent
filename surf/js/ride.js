import { sample, uFromS, phase, amp, U, LAND, W, shoal, depthAt } from './wave.js';
// Ride physics, in the wave's own frame. p: metres ahead of the breaking point. q: metres up the face from the trough.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const A = [0, 0, 0], B = [0, 0, 0], G = 9.8;
export class Ride {
  constructor() { W.brk = 0; W.rise = 1; const H = this.H = W.H, L = this.L = W.L; this.rs = Math.sqrt(H / 4.4); this.base = 8.3 * this.rs; this.current = 6.4 * this.rs; this.hs = H / 4.4; this.x0 = Math.random() * 900; this.reset(); }
  reset() { Object.assign(this, { quiet: 0, p: 6 * this.L, q: this.H * .95, vx: this.base * .92, vq: -1, h: -.55, turn: 0, input: 0, t: 0, x: this.x0, flow: 0, bed: .5, depthM: 3, vp: this.base, tube: 9 * this.L, state: 'ride', air: null, points: 0, tubeT: 0, tubeBest: 0, tubeTotal: 0, tricks: [], swing: 0, swingV: 0, hot: 0, lipT: 0, combo: 0, comboT: 0, rail: 0, act: null, vis: null, hold: false, stall: 0, tuck: 0, best: '', len: 55 }); this.derive(); }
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
    if (this.air) return this.fly(dt); if (this.act) steer = 0; this.input = mix(this.input, steer, 1 - Math.exp(-dt * 12));
    const face = ss(-.4 * this.hs, 1.6 * this.hs, this.q), w = 2.1 * rs * face, free = Math.abs(steer) < .08, sp = Math.hypot(this.vx, this.vq);
    let om; if (free) { const aim = cl((H * .40 - this.q) * .26 / this.hs - this.vq * .05 / rs, -.55, .55); om = cl((aim - this.h) * 2.6, -2.2, 2.2); } else om = steer * mix(1.7, 3.3, cl(sp / 11 / rs)) * (1 - this.tuck * .35);
    if (this.act && this.act.k !== 'drag') { this.perform(dt); if (!this.act && this.state !== 'ride') return; } else { if (this.act) this.perform(dt); this.turn = mix(this.turn, om, 1 - Math.exp(-dt * 7)); this.h = cl(this.h + this.turn * dt, -1.2, 2.7); }
    // water rushes up the face; the board only slides along its own axis relative to it
    let rx = this.vx, rq = this.vq - w; const cx = Math.cos(this.h), cq = Math.sin(this.h), r0 = Math.hypot(rx, rq); let al = rx * cx + rq * cq, px = rx - al * cx, pq = rq - al * cq; const grip = Math.exp(-dt * 6.5); px *= grip; pq *= grip;
    const keep = Math.sqrt(Math.max(0, r0 * r0 - px * px - pq * pq)); al = al > 0 ? mix(al, keep, .80) : al + 4 * dt;
    al -= (.0125 * (1 - .22 * this.tuck) + .040 * this.stall + .0035 * Math.abs(this.turn)) * al * Math.abs(al) * dt / (rs * rs);
    const pl = this.p / L, pocket = ss(-9, 0, pl) * (1 - ss(7, 19, pl)) * (.8 + .4 * this.bed); al += (2.3 * pocket + 1.5 * this.tuck) * dt * (cx > -.2 ? 1 : .3);
    rx = al * cx + px; rq = al * cq + pq; this.vx = rx; this.vq = rq + w - G * this.slope * dt;
    this.p += (this.vx - this.vp) * dt; this.q += this.vq * dt; this.rail = Math.abs(this.turn) * cl(sp / 10 / rs) / 3.3;
    this.derive(); const fl = this.act?.k === 'float';
    if (this.q < -H * 1.25) { this.q = -H * 1.25; this.vq = Math.max(0, this.vq); if (this.h < 0) this.h *= 1 - 3 * dt; }
    if (this.p > 27 * L) { this.p = 27 * L; this.vx = Math.min(this.vx, this.vp); }
    // turns
    this.swing += this.turn * dt; const dirn = Math.sign(this.turn); if (!this.act && dirn !== this.swingV && Math.abs(this.turn) > .5) { this.endTurn(sp); this.swingV = dirn; this.swing = 0; this.maxQ = this.q; } this.maxQ = Math.max(this.maxQ || 0, this.q);
    // lip
    const over = this.q - this.qTop;
    if (over > 0) {
      if (this.b < .80 && (this.act?.k === 'air' || !this.act && this.vq > 3.6 * Math.max(rs, .82) && this.h > .3)) return this.launch();
      this.q = this.qTop; this.lipT += dt; if (this.vq > 0) this.vq = -1.2 * rs; if (!fl) this.h = Math.min(this.h, .35) - 2.6 * dt; if (!fl && W.hol > .6 && this.b > .84 && this.lipT > .55) return this.fall('lip');
    } else this.lipT = Math.max(0, this.lipT - dt * 2);
    // barrel
    const z = this.pos[2] / H, inTube = W.hol > .6 && this.b > .84 && this.b < 1.24 && z < .78 && pl < 1.2; this.inTube = inTube; this.depth = mix(this.depth || 0, inTube ? cl((1.8 - pl) / 4) : 0, 1 - Math.exp(-dt * 5));
    if (inTube) { this.tubeT += dt; this.tubeTotal += dt; this.points += 115 * dt * (1 + cl(-pl / 8)); } else if (this.tubeT > 0 && pl > 1.2) { if (this.tubeT > .7) { this.tubeBest = Math.max(this.tubeBest, this.tubeT); this.say(this.tubeT > 4 ? 'טיוב ענק!' : this.tubeT > 2 ? 'טיוב עמוק!' : 'טיוב', 160 * this.tubeT, this.tubeT > 2); this.onSpit?.(); } this.tubeT = 0; }
    if (this.b > (W.hol > .6 ? 1.2 : 1.6)) return this.fall('foam'); if (!fl && W.hol > .6 && pl < -.8 && z >= .84) return this.fall(z > 1.6 ? 'foam' : 'lip');
    if (this.t > this.len) { this.state = 'done'; this.say('סיום מושלם', 180, true); this.onDone?.(); }
  }
  endTurn(sp) {
    if (this.t < (this.quiet || 0)) return;
    const a = Math.abs(this.swing), deg = a * 57.3; if (deg < 62 || sp < 5.5 * this.rs) return; const k = sp / 9 / this.rs, hi = (this.maxQ || 0) / this.qTop, pocket = 1.35 - cl(this.p / this.L / 22);
    if (this.swingV < 0 && hi > .82 && deg > 75) this.say(deg > 125 ? 'סנאפ' : 'אוף דה ליפ', 1.5 * deg * k * pocket, deg > 125); else if (this.swingV < 0 && deg > 115) this.say('קאטבק', 1.25 * deg * k * pocket, false); else if (this.swingV > 0 && deg > 85 && this.q < this.H * .35) this.say('בוטום טרן', .7 * deg * k * pocket, false);
  }
  launch() { const v = Math.min(Math.max(this.vq, this.act?.k === 'air' ? 6.2 * Math.max(this.rs, .85) : 0), 9); this.act = null; this.air = { t: 0, T: .62 + v * .105, y: Math.min(.45 + v * v / 32, 2.4), spin: 0, goS: 0, flip: 0, goF: 0, lx: 9, ly: 9, grab: 0, grabT: 0, p: this.p, q0: this.qTop, h0: this.h }; this.onAir?.(); }
  // one tap of left/right is one full spin, one tap of up/down one flip; holding repeats only while there is time to land it
  fly(dt) {
    const a = this.air, R = 6.2832, [ax, ay] = this.stickAir || [0, 0]; a.t += dt; const left = a.T - a.t, turn = (v, last, now, go) => { const s = Math.abs(v) > .5 ? Math.sign(v) : 0; if (last === 9) return [s, go]; if (s && s !== last && Math.abs(go) < 3 * R) go += s * R; else if (s && Math.abs(go - now) < 1.2 && left > .62) go += s * R; return [s, go]; };
    [a.lx, a.goS] = turn(ax, a.lx, a.spin, a.goS); [a.ly, a.goF] = turn(ay, a.ly, a.flip, a.goF);
    const run = (x, to, w) => { const d = to - x, m = Math.min(Math.abs(d), w * dt * cl(.35 + Math.abs(d) * 1.1, 0, 1)); return x + Math.sign(d) * m; }; a.spin = run(a.spin, a.goS, 11.5); a.flip = run(a.flip, a.goF, 9.6); const g = this.hold ? 1 : 0; a.grab = mix(a.grab, g, 1 - Math.exp(-dt * 9)); if (g) a.grabT += dt;
    this.p += Math.max(this.vx * .97 - this.vp, (1.4 - this.p / this.L * .1) * this.rs) * dt;
    const k = cl(a.t / a.T); this.q = mix(a.q0, a.q0 - .9, k * k); this.derive(); const y = 4 * k * (1 - k) * a.y; this.pos[1] += y; this.pos[2] += Math.sin(k * 3.1416) * .7; this.airY = y; this.h = mix(a.h0, -.7, k);
    if (k >= 1) { const miss = Math.max(Math.abs(a.spin - Math.round(a.spin / R) * R), Math.abs(a.flip - Math.round(a.flip / R) * R)), deg = Math.abs(Math.round(a.spin / R)) * 360, fl = Math.abs(Math.round(a.flip / R)), grab = a.grabT > .22; this.air = null; this.airY = 0; this.vq = -3.2 * this.rs; this.h = -.7; this.turn = 0; this.lipT = 0; if (miss > 1.5) return this.fall('land');
      const name = [fl ? (deg ? 'רודאו ' + deg : (fl > 1 ? 'דאבל ' : '') + (a.flip > 0 ? 'בקפליפ' : 'פרונטפליפ')) : deg ? 'אייר ' + deg : '', grab ? 'גראב' : ''].filter(Boolean).join(' + '); this.say(deg || fl ? name : grab ? 'אייר + גראב' : 'אייר', 130 + a.y * 60 + deg * .75 + fl * 420 + (grab ? 90 + 160 * Math.min(1, a.grabT) : 0), true); this.onLand?.(); }
  }
  // the trick buttons. Returns a hint when the moment is wrong
  want(k) {
    if (k === 'trick' && this.act?.k === 'snap' && this.act.t < .75) { this.act.slide = 1; return; }                    // second tap: let the tail go
    if (this.state !== 'ride' || this.air || this.act || this.t < 1.3) return; const pl = this.p / this.L, hi = this.q / this.qTop;
    if (k === 'air') { if (this.b > .80) return this.inTube ? 'צא קודם מהחבית, ואז לאוויר' : 'קצת קדימה, הליפ כבר נופל כאן'; this.act = { k, t: 0 }; return; }
    if (this.inTube) this.act = { k: 'drag', t: 0, T: 1.1 }; else if (hi > .60 && this.b > .50) this.act = { k: 'float', t: 0, T: 1.25 }; else if (this.H < 2.3 && pl > 1.5 && hi > .2 && hi < .62) this.act = { k: 'nose', t: 0, T: 2.6 }; else if (hi < .30) this.act = { k: 'spin', t: 0, T: .85, h0: this.h }; else if (pl > 7) this.act = { k: 'cut', t: 0, T: 1.5, h0: this.h }; else this.act = { k: 'snap', t: 0, T: 1.0, h0: this.h };
  }
  // scripted lines: each one takes over the steering, the water still does the rest
  perform(dt) {
    const a = this.act, rs = this.rs; a.t += dt; const k = cl(a.t / (a.T || 1)), curve = (...pts) => { const x = k * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(x)), f = ss(0, 1, x - i); return mix(pts[i], pts[i + 1], f); }; this.vis = null;
    const line = h => { this.turn = mix(this.turn, cl((h - this.h) / Math.max(dt, .001), -6.5, 6.5), 1 - Math.exp(-dt * 14)); this.h = mix(this.h, h, 1 - Math.exp(-dt * 13)); };
    if (a.k === 'air') { line(1.12); this.vx += (this.vp * 1.04 - this.vx) * dt * 2.5; this.vq = Math.max(this.vq, Math.min(this.vq + 16 * rs * dt, 6.4 * rs)); if (a.t > 2.6) this.act = null; return; }
    if (a.k === 'float') { this.q = mix(this.q, this.qTop - .02, 1 - Math.exp(-dt * 7)); this.vq = 0; line(curve(.5, .05, .05, -.5)); this.vx = mix(this.vx, this.vp + 1.4 * rs, dt * 5); this.lipT = 0; }
    if (a.k === 'snap') { line(curve(a.h0, 1.15, 1.0, -1.05, -.75)); this.vx += (this.vp * 1.02 - this.vx) * dt * 3; if (a.slide) { a.T = 1.25; this.vis = { spin: -1.75 * Math.sin(3.1416 * ss(.30, 1, k)) }; } }
    if (a.k === 'nose') { line(cl((this.H * .42 - this.q) * .3 / this.hs, -.25, .25)); this.vis = { nose: ss(0, .24, k) * (1 - ss(.80, 1, k)) }; this.vx += (this.vp * 1.03 - this.vx) * dt * 3; this.vq *= 1 - dt * 3; }
    if (a.k === 'cut') { line(curve(a.h0, 1.0, 2.35, 2.2, .7, .05)); this.vx += (this.vp * (k < .25 ? 1 : k < .7 ? .5 : 1.05) - this.vx) * dt * 6; this.vq = cl(this.vq, -3 * rs, 3 * rs); }
    if (a.k === 'spin') { line(curve(a.h0, .1, .1)); this.vis = { spin: 6.2832 * ss(.05, .95, k) }; this.vx += (this.vp * 1.05 - this.vx) * dt * 3; }
    if (k >= 1) { this.act = null; this.vis = null; this.quiet = this.t + .9; this.swing = 0; this.swingV = 0; this.say(...{ float: ['פלואטר', 210, false], snap: a.slide ? ['טייל סלייד', 340, true] : ['סנאפ', 230, true], nose: ['האנג טן', 300, true], cut: ['קאטבק', 220, false], spin: ['360 על המים', 260, true], drag: ['יד בקיר', 130, false] }[a.k]); if (a.k === 'float') { this.vq = -2.2 * rs; this.h = -.6; } }
  }
  dive() { if (this.state !== 'ride' || this.air || this.t < 1.3) return false; this.act = this.vis = null; this.state = 'dive'; this.fallT = 0; this.say('צלילה החוצה', 60, false); return true; }
}
export const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// the attract-mode surfer: sets a line, tucks into the barrel, carves out, repeats
export function autopilot(r) {
  if (r.air) { r.stickAir = [r.air.t > .1 && r.air.t < .3 ? 1 : 0, 0]; r.hold = r.air.t > .3; return [0, 0]; } const c = r.t % 14, H = r.H, pl = r.p / r.L, hold = k => cl((H * k - r.q) * .5 / r.hs - r.h * 1.2 - r.vq * .12 / r.rs, -1, 1) || .09;
  if (c < 7.5) return [hold(.34), pl > -1.6 ? -.75 : 1]; if (pl < 5) return [hold(.38), 1];
  const tgt = Math.sin(r.t * 2.4) > 0 ? .80 : .16; return [cl((tgt * H - r.q) * .4 / r.hs - r.h * .8, -1, 1), .5];
}
