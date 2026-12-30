import { K, seaY, swell, slopeZ } from './storm.js';
// Kiting. World frame of storm.js: wind blows along +x, -z is out to sea. The rider always faces downwind; `a` is the kite's
// place across the wind window (0 overhead, - towards the sea, + towards the beach), `de` how deep it sits in the power zone.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, TAU = Math.PI * 2, G = 9.8;
export const LINE = 25, GRABS = ['אינדי', 'טייל', 'נוז', 'בורד אוף'];
export class Kiter {
  constructor(knots, len = 150) { Object.assign(this, { kn: knots, P: Math.pow(knots / 32, 1.05), len, left: len, t: 0, X: Math.random() * 600, Z: -104, vx: 0, vz: 0, y: 0, vy: 0, a: 0, av: 0, de: .25, roll: 0, s: -1, sm: 0, edge: 0, load: 0, over: 0, sheet: .4, state: 'wait', st: 0, down: 0, ws: 0, rot: 0, rv: 0, loop: 0, ls: 1, loops: 0, grab: 0, gk: 0, gT: {}, h: 0, top: 0, hang: 0, points: 0, tricks: [], best: 0, turn: 0, gust: 0, pull: 0, tT: 0, kv: [0, 0, 0], loopH: 0, done: false }); this.y = this.ground(); this.o = [0, 0]; this.dir(); }
  ground() { return seaY(this.X, this.Z); }
  // unit vector from the rider to the kite, world axes
  dir() {
    let a = this.a, d = this.de; if (this.loop > 0) { const f = this.loop * TAU; a += this.ls * .62 * Math.sin(f); d += (1 - Math.cos(f)) * .46; } this.aa = a; this.dd = d; const p = this.k; this.k = [Math.sin(d), Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a)]; if (this.down > 0) { const e = .045; this.k = [Math.cos(e) * Math.cos(this.a * .9), e, Math.cos(e) * Math.sin(this.a * .9)]; } return p;
  }
  want(k) { if (this.done) return; if (k === 'loop') { if (this.loop > 0 || this.down || this.state === 'fall') return; this.loop = .001; this.ls = this.state === 'air' ? -this.s : Math.sign(this.a || this.s); this.loopH = this.h; this.onLoop?.(); } }
  fall(why) { this.state = 'fall'; this.why = why; this.st = 0; this.load = 0; this.grab = 0; if (this.loop > .15 || why === 'loop') this.down = 1; this.loop = 0; this.combo = 0; this.onFall?.(why); }
  step(dt, sx, sy, jump, trick) {
    this.t += dt; this.st += dt; if (this.live) this.left = Math.max(0, this.left - dt); const D = -this.Z; this.gust = .5 * Math.sin(this.t * .61) + .3 * Math.sin(this.t * 1.7 + 1) + .2 * Math.sin(this.t * 3.1); const P = this.P * (1 + .10 * this.gust), st = this.state, up = st === 'ride' || st === 'air'; this.cue = '';
    if (st !== 'air') { if (D < 17 && this.vz > -2) { sx = -1; jump = false; this.cue = 'חוף! חוזרים לים'; } else if (D > 440) { sx = 1; this.cue = 'רחוק מדי, חוזרים'; } }
    if (this.live && this.left <= 0 && st !== 'air') { this.done = true; }
    // ---- kite: chases where the bar sends it, with its own weight and drag
    const pa = this.k, go = Math.abs(sx) > .12; let at = 0, rate = 1; if (this.down) { this.a = mix(this.a, cl(sx * 1.4, -1.4, 1.4), 1 - Math.exp(-dt * 1.2)); if (Math.abs(sx) > .3) { this.down -= dt / 1.5; if (this.down <= 0) { this.down = 0; this.a = Math.sign(sx) * 1.35; this.de = .2; this.av = 0; this.onLaunch?.(); } } }
    else { if (st === 'ride') at = this.jh ? this.s * .72 : go ? sx * 1.22 : this.s * 1.0; else if (st === 'air') { const land = this.vy < 0 && this.eta < 1.05; at = land ? this.s * .85 : -this.s * .16; rate = land ? 1.5 : 1.25; } else if (st === 'wait') at = go ? sx * 1.15 : 0;
      this.av += ((at - this.a) * 11 * rate - this.av * 4.6) * dt; this.av = cl(this.av, -2.6, 2.6); this.a = cl(this.a + this.av * dt, -1.36, 1.36); }
    if (this.loop > 0) { this.loop += dt / (1.62 / Math.pow(P, .25)); if (this.loop >= 1) { this.loop = 0; this.loops++; if (st === 'air') { this.airLoops++; this.vy += 2.6 * P; } } }
    this.de = mix(this.de, .17 + .22 * cl(Math.abs(this.av) / 2) + (st === 'ride' ? .07 : 0), 1 - Math.exp(-dt * 4)); this.dir(); if (pa) this.kv = this.k.map((v, i) => (v - pa[i]) * LINE / Math.max(dt, 1e-4));
    const lp = this.loop > 0 ? 1.1 * Math.sin(Math.PI * this.loop) : 0; this.pull = P * (.52 + .9 * Math.sin(this.dd) + .30 * cl(Math.abs(this.av) / 2) + lp) * (this.down ? 0 : 1); const F = this.pull * 9.4, fx = F * this.k[0], fz = F * this.k[2];
    const g = this.ground(), gv = (seaY(this.X + this.vx * .05, this.Z + this.vz * .05) - g) / .05; this.h = Math.max(0, this.y - g); swell(this.X, this.Z, this.o); this.foam = this.o[1];
    if (st === 'wait') { // floating on the back, board on the feet, kite overhead; a committed dive of the kite lifts you out
      this.vx = mix(this.vx, .9 * P, dt); this.vz = mix(this.vz, .8 * this.foam, dt); this.y = mix(this.y, g - .02, 1 - Math.exp(-dt * 7)); this.edge = mix(this.edge, 0, dt * 3); if (!this.down && Math.abs(this.a) > .42 && Math.sign(this.av || sx) === Math.sign(sx || 0) && go) { this.ws += dt * (1.1 + .5 * P); this.s = Math.sign(sx); } else this.ws = Math.max(0, this.ws - dt); this.sm = mix(this.sm, go ? Math.sign(sx) : this.sm, dt * 4); if (this.ws > .75) { this.state = 'ride'; this.st = 0; this.ws = 0; this.vz = this.s * 3.4; this.vx = 1.2; this.onUp?.(); }
    } else if (st === 'ride') {
      if (Math.abs(this.vz) > .8) this.s = Math.sign(this.vz); this.sm = mix(this.sm, this.s * cl(Math.abs(this.vz) / 3), 1 - Math.exp(-dt * 6)); this.turn = mix(this.turn, cl(Math.abs(sx * 1.2 - this.a) * (Math.sign(sx) === -this.s ? 1 : 0)), dt * 6);
      this.jh = jump && Math.abs(this.vz) > 3.2 && this.st > .35; if (this.jh) { this.load = Math.min(1, this.load + dt / .8); if (this.load >= 1) this.over += dt; } const e = this.jh ? .42 : sy < 0 ? .40 * -sy : -.50 * sy; this.edge = mix(this.edge, e, 1 - Math.exp(-dt * 5));
      const ga = (this.edge + .13) * cl(Math.abs(this.vz) / 3.5), ax = -Math.sin(ga) * this.s, az = Math.cos(ga); let al = this.vx * ax + this.vz * az, lx = this.vx - al * ax, lz = this.vz - al * az; const sl = slopeZ(this.X, this.Z);
      al += (fx * ax + fz * az - .031 * al * Math.abs(al) * (1 + .5 * Math.max(0, this.over - .35)) - .35 * al * this.foam - G * sl * .30 * az) * dt; const grip = Math.exp(-dt * 6.5), slip = fx * .055 * (1 - cl(this.edge * 1.6, -.6, .8)); lx = lx * grip + slip * (1 - grip); lz *= grip; this.vx = al * ax + lx; this.vz = al * az + lz;
      const ty = g + .01 * Math.min(4, Math.abs(al)); this.y = mix(this.y, ty, 1 - Math.exp(-dt * 13)); this.gv = mix(this.gv || 0, gv, 1 - Math.exp(-dt * 12)); this.vy = this.gv;
      if (!jump && this.load > 0) { if (this.load > .22) this.launch(P); else this.load = 0; this.over = 0; } if (this.over > 1.6) { this.load = Math.max(.2, this.load - dt * .5); }
      if (Math.abs(this.vz) < .5 && !go && this.st > 3 && Math.abs(this.a) < .2) { this.state = 'wait'; this.st = 0; this.ws = 0; }
      if (this.loop > .3 && this.loop < .5 && this.edge < .05 && P > 1.05 && Math.random() < dt * .8) this.fall('yank');
    } else if (st === 'air') this.fly(dt, sx, sy, jump, trick, P, g);
    else { this.vx *= Math.exp(-dt * 1.4); this.vz *= Math.exp(-dt * 1.7); this.vy = mix(this.vy, (g - .25 - this.y) * 4, 1 - Math.exp(-dt * 6)); this.y += this.vy * dt; if (this.st > 1.7 && !this.done) { this.state = 'wait'; this.st = 0; this.ws = 0; this.rot = this.rv = 0; this.sm = 0; this.onWait?.(); } }
    this.X += this.vx * dt; this.Z += this.vz * dt; this.Z = Math.min(this.Z, -3.2); this.sheet = mix(this.sheet, st === 'air' ? (jump ? .95 : .55) : this.jh ? .85 : .42 + .2 * cl(-this.edge * 2, 0, 1), dt * 8); if (!up) this.grab = mix(this.grab, 0, dt * 8);
  }
  launch(P) {
    const v = Math.hypot(this.vx, this.vz), L = this.load * (1 - .35 * cl(this.over - .4)), kick = cl(this.gv, -1.5, 3.4); this.vy = (2.7 + 4.5 * L) * Math.pow(P, .42) * cl(v / 10.5, .5, 1.15) + kick * .95; this.kick = kick; this.lift = 1; this.state = 'air'; this.st = 0; this.y0 = this.y; this.top = 0; this.rot = this.rv = 0; this.airLoops = 0; this.gT = {}; this.grabT = 0; this.maxLoopH = 0; this.load = this.over = 0; this.jh = false; this.vx *= .8; this.eta = 3; this.gk = 0; this.took = 0; this.onJump?.(kick);
  }
  fly(dt, sx, sy, jump, trick, P, g) {
    // the kite overhead carries most of the weight; sheeting in floats, a loop trades lift for a hard pull downwind and gives it back on the catch
    const lift = (.60 + .075 * Math.min(P, 1.4) + (jump ? .10 : 0) - (this.vy < 0 ? .04 : 0)) * Math.max(.0, Math.cos(this.aa)) * (this.loop > 0 ? 1 - .95 * Math.sin(Math.PI * this.loop) : 1); this.vy += (G * lift - G) * dt; this.vy = Math.max(this.vy, this.loop > 0 ? -11 : -7.2); if (this.vy < -5 && !this.loop) this.vy = mix(this.vy, -5, dt * 1.6);
    this.vx += ((this.loop > 0 ? 15 * Math.sin(Math.PI * this.loop) : 1.6) * P - this.vx * .28) * dt; this.vz -= this.vz * .05 * dt; this.y += this.vy * dt; this.h = this.y - g; this.top = Math.max(this.top, this.y - this.y0); this.eta = this.vy < 0 ? this.h / Math.max(.5, -this.vy) : 3; if (this.loop > 0) this.maxLoopH = Math.max(this.maxLoopH, this.loopH);
    // rotation: push the stick and hold; let go and the body squares up to the next full turn
    const turns = this.rot / TAU; if (Math.abs(sx) > .25 && !trick && this.st > .12) { this.rv = cl(this.rv + sx * 13 * dt, -5.6, 5.6); } else { const dirn = Math.sign(this.rv) || 1, near = Math.abs(this.rv) > 1.4 ? (dirn > 0 ? Math.ceil(turns - .12) : Math.floor(turns + .12)) : Math.round(turns), e = near * TAU - this.rot; this.rv = mix(this.rv, cl(e * 4.2, -4.6, 4.6), 1 - Math.exp(-dt * 7)); } this.rot += this.rv * dt;
    if (trick && !this.took) { this.took = 1; this.gk = sy < -.45 ? 3 : Math.abs(sx) > .4 ? (Math.sign(sx) === this.s ? 2 : 1) : 0; } if (!trick) this.took = 0; this.grab = mix(this.grab, trick ? 1 : 0, 1 - Math.exp(-dt * (this.gk === 3 ? 7 : 10))); if (this.grab > .6) this.gT[this.gk] = (this.gT[this.gk] || 0) + dt;
    if (this.h <= 0 && this.vy < 0) this.land();
  }
  land() {
    const e = Math.abs(this.rot - Math.round(this.rot / TAU) * TAU), n = Math.abs(Math.round(this.rot / TAU)); this.hang = this.st; this.h = 0; if (this.loop > .12 && this.loop < .82) return this.fall('loop'); if (this.gk === 3 && this.grab > .35) return this.fall('off'); if (e > 1.15) return this.fall('rot'); if (this.vy < -9.6) return this.fall('hard');
    const parts = [], H = this.top; let p = H * 26 + this.hang * 14; if (this.airLoops) { const mega = this.maxLoopH > 6; parts.push(mega ? 'מגה לופ' : 'קייט לופ'); p += (mega ? 620 : 380) * this.airLoops; } if (n) { parts.push((n > 1 ? { 2: 'דאבל ', 3: 'טריפל ' }[n] || n + '× ' : '') + (this.rot * this.s < 0 ? 'בק רול' : 'פרונט רול')); p += 210 * n ** 1.35; }
    for (const k in this.gT) if (this.gT[k] > .22) { parts.push(GRABS[k]); p += (k === '3' ? 420 : 130) + 130 * Math.min(this.gT[k], 2); } if (!parts.length) parts.push(H > 9 ? 'ביג אייר' : H > 4 ? 'קפיצה' : 'קפיצונת'); if (this.kick > 1.2) p += 90;
    const clean = e < .5 && this.vy > -7.5; if (!clean) p *= .7; const name = parts.slice(0, 3).join(' + '), rep = this.tricks.filter(t => t.name === name).length; p = Math.round(p * Math.max(.25, .8 ** rep)); this.points += p; const rec = H > this.best; this.best = Math.max(this.best, H); const T = { name, pts: p, top: H, hang: this.hang, clean, rec }; this.tricks.push(T);
    this.state = 'ride'; this.st = 0; this.rot = 0; this.rv = 0; this.grab = 0; this.loop = 0; this.vz = this.s * Math.max(clean ? 7 : 4, Math.abs(this.vz) * (clean ? .92 : .5)); this.vx = Math.min(this.vx, 6) * .5; this.gv = 0; this.onLand?.(T);
  }
}
// plays on its own behind the menu
export function pilot(k) { const c = k.t % 9, s = -k.Z > 190 ? 1 : -k.Z < 70 ? -1 : (pilot.s || -1); pilot.s = s; if (k.state === 'air') return [k.st > .3 && k.st < 1.2 && k.tricks.length % 2 ? s : 0, 0, false, k.tricks.length % 3 === 0 && k.st > .6 && k.eta > 1]; if (k.state === 'wait') return [s, 0, false, false]; return [s === k.s ? 0 : s, 0, c > 6 && c < 6.95 && s === k.s && k.st > 1.2, false]; }
