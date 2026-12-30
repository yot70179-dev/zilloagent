import { surfaceY, W, phase, shoal, depthAt } from './wave.js';
// Everything between the sand and the ride: running in, paddling, duck diving, swimming without the board, catching a wave.
// Nothing here happens by itself. The player paddles, dives, lets go of the board and decides which wave to take; the water pushes back.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
const WET = 8.5, REACH = 2.8, LINE = 38, OUTER = 22;                                               // LINE: metres offshore where the waves start to break
export const gap = () => 48 + 24 * W.L;                                                          // metres between waves; the shader draws the same spacing
export const ground = sh => sh < 0 ? -.12 - sh * .042 : -.12 - sh * .078;
export class Sea {
  // from: null = on the beach, else { p, z, board, tumble, power }: thrown in from a ride
  constructor(ride, from) {
    this.r = ride; this.H = W.H; this.wide = 1.72 * W.H + 1.5 * Math.max(0, W.H - 3.5); this.time = 0; this.step0 = 0; this.pace = 0; this.stroke = 0; this.wash = 0; this.air = 1; this.spent = false; this.count = 0; this.done = false; this.force = 0; this.turb = 0; this.body = 0; this.glide = 0;
    Object.assign(this, { d: 0, under: 0, pitch: 0, roll: 0, tumble: 0, m: 0, vx: 0, vz: 0, y: 0, face: 0, hit: 0, power: 0, cut: false, board: { on: true, p: 0, z: 0, sh: 0, y: 0, vz: 0, spin: 0 } });
    if (!from) { ride.tube = 8 * W.L; this.p = -ride.tube - 6 * W.L; this.sh = -13; this.state = 'run'; this.v = 0; this.z = 8.6 * (ride.current + 3) + 26; let best = 9, at = ride.x; for (let x = ride.x; x < ride.x + 300; x += 5) if (shoal(x + this.p) < best) { best = shoal(x + this.p); at = x; } ride.x = at; }
    else { this.sh = LINE + 8; this.z = from.z; this.p = from.p - OUTER * W.L; ride.x += OUTER * W.L; this.state = 'free'; this.v = 0; this.hit = 1; this.y = -.3; if (from.tumble) { this.face = Math.PI; this.drop(); this.crash(from.power || 1); } }
    this.tide();
  }
  get shore() { return this.z + this.sh; }
  get dry() { return this.state === 'run' || this.state === 'mount'; }
  get floor() { return Math.min(depthAt(this.r.x + this.p), Math.max(.3, this.sh * .078 + .12)); }
  get far() { return this.board.on ? 0 : Math.hypot(this.board.p - this.p, this.board.sh - this.sh); }
  get eta() { return this.dry ? 99 : (this.z - this.front) / Math.max(.5, this.r.current - this.vz); }
  // swell far out is lower and has not started to break
  tide() { const g = gap(); W.brk = W.L * mix(OUTER * sm(22, LINE, this.sh), 40, sm(.34 * g, .8 * g, this.z)); W.rise = mix(1, .62, sm(.42 * g, .84 * g, this.z)); this.b = phase(this.p, this.r.tube); this.broken = sm(.9, 1.2, this.b); this.front = mix(1.15 * this.H, this.wide, this.broken); }
  get pe() { return (this.p + W.brk) / W.L; }
  // will it already be white water when it gets here?
  get mean() { const k = W.brk; W.brk = W.L * OUTER * sm(22, LINE, this.sh); const b = phase(this.p, this.r.tube); W.brk = k; return b; }
  top(p, z) { return surfaceY(p, z, this.r.tube, this.H); }
  // what the wave does to a body at this spot. deep: metres under the surface
  field(p, z, deep) {
    const H = this.H, c = this.r.current, b = phase(p, this.r.tube), br = sm(.9, 1.2, b), fr = mix(1.15 * H, this.wide, br), foam = br * (1 - sm(fr - .8, fr + 1, z)) * sm(-1.3 * H - 1.5, -.2 * H, z), k = Math.exp(-Math.max(0, deep) / (.22 * H + .35)), h = cl(this.top(p, z) / H), un = 1 - br, k2 = Math.exp(-Math.max(0, deep) / (.7 * H + .4));
    const draw = z > .6 * H ? (1 - sm(1.5 * H, 3.6 * H, z)) : 0;
    const spent = .25 + .75 * sm(3, 26, this.sh);                               // white water runs out of push on its way up the beach
    return { z: c * (.82 * spent * foam * k + .42 * h * h * un * k2) - c * .20 * draw * (1 - foam) * k2, x: (.9 * (1 - sm(-2, 6, (p + W.brk) / W.L)) - .7 * sm(10, 22, (p + W.brk) / W.L)) * sm(22, LINE, this.sh), turb: foam * k * spent * Math.sqrt(H / 3), foam: foam * k };
  }
  drop(vz = 0, tied = true) { const b = this.board; if (!b.on) return; Object.assign(b, { on: false, tied, p: this.p + .9, sh: this.sh + .3, y: 0, vz, spin: 0 }); this.onDrop?.(); }
  toggle() { if (this.dry || this.tumble) return; if (this.board.on) this.drop(0, false); else if (this.far < REACH) { this.board.on = true; this.p = this.board.p; this.d = 0; this.onGrab?.(); } else return 'הגלשן רחוק. שחה אליו כדי לעלות'; }
  crash(power) { if (this.tumble > 0) return; this.tumble = .001; this.power = power; this.cut = false; this.long = .9 + .26 * this.H * power; this.onTumble?.(); }
  step(dt, sx, sy, sprint, dive) {
    const r = this.r, H = this.H, c = r.current; r.flow += c * dt; r.vp = 0; r.t += dt; this.time += dt; this.wash = Math.max(0, this.wash - dt * 1.3); this.tide();
    if (this.state === 'run') {
      const want = this.time < .7 ? 0 : (this.sh < 0 ? 3.9 : 3.5 - 1.3 * sm(0, WET, this.sh)); this.v += (want - this.v) * (1 - Math.exp(-dt * 3.2)); this.z -= (c + this.v) * dt; this.sh += this.v * dt; this.pace = cl(this.v / 3); const a = this.step0; this.step0 += dt * (this.v * 2.6 + this.pace * 1.6);
      this.y = ground(this.sh); if (Math.floor(a / Math.PI) !== Math.floor(this.step0 / Math.PI)) this.onStep?.(this.sh); if (this.sh > WET) { this.state = 'mount'; this.m = 0; this.y0 = this.y; this.onMount?.(); } this.wrap(); return;
    }
    if (this.state === 'mount') { this.m += dt / .95; this.v += (2 - this.v) * dt * 3; this.z -= (c + this.v) * dt; this.sh += this.v * dt; const k = sm(.05, .8, this.m); this.y = this.y0 + (this.top(this.p, this.z) - this.y0) * k + .42 * 4 * k * (1 - k); if (this.m >= 1) { this.state = 'free'; this.vz = -this.v; this.onPaddle?.(); } this.wrap(); return; }
    const on = this.board.on, L = Math.hypot(sx, sy), go = this.tumble ? 0 : sprint ? 1 : L > .15 ? cl(L) : 0, floor = Math.max(.25, this.floor - (on ? .55 : .38));
    // arms
    if (go && L > .15) { const want = Math.atan2(sx, sy); let e = want - this.face; e = Math.atan2(Math.sin(e), Math.cos(e)); this.face += e * (1 - Math.exp(-dt * (on ? 3.2 : 4.5))); }
    const top = (1 - .1 * (this.hurt || 0)) * (on ? (sprint ? 2.9 : 2.0) : (sprint ? 1.8 : 1.25)) * (1 - .3 * this.d) * (Math.cos(this.face) < -.4 ? Math.min(1, .68 * c / (sprint ? 2.9 : 2)) : 1), dir = [Math.sin(this.face), Math.cos(this.face)]; this.go = mix(this.go || 0, go, 1 - Math.exp(-dt * 5)); this.stroke -= dt * (3.4 + (sprint ? 3.4 : 1)) * this.go * (on ? 1 - this.d : 1);
    // under
    if (!dive) this.spent = false; const down = dive && !this.spent && !this.tumble, d0 = this.d; this.d += ((down ? 1 : 0) - this.d) * (1 - Math.exp(-dt * (down ? 4.2 : 2.1))); if (!down) this.d = Math.max(0, this.d - dt * .25); this.pitch += (cl((this.d - d0) / Math.max(dt, .001) * .42, -.5, .55) - this.pitch) * (1 - Math.exp(-dt * 9));
    this.deepT = down ? (this.deepT || 0) + dt : 0; const deep = Math.min(floor, (on ? .9 + H * .16 : 1.1) + Math.max(0, this.deepT - .6) * (on ? .5 : 1)); this.under += ((this.tumble ? Math.min(floor + .2, .55 + .32 * H * this.power) * Math.sin(Math.PI * cl(this.tumble / this.long * .92 + .04)) : this.d * deep) - this.under) * (1 - Math.exp(-dt * (this.tumble ? 7 : 5)));
    const f = this.field(this.p, this.z, this.under); this.turb = mix(this.turb, f.turb, 1 - Math.exp(-dt * 8)); this.force = mix(this.force, cl((Math.abs(f.z) / 7 + f.turb * .55)), 1 - Math.exp(-dt * 7));
    if (this.under > .45) { this.air -= dt / 9 * (1 + 1.6 * Math.min(1, f.turb) + (this.tumble ? .8 : 0)); if (this.air <= 0) { this.air = 0; this.spent = true; } } else this.air = Math.min(1, this.air + dt / 1.6);
    // water moves the body; the body moves through the water
    const grip = 1 - Math.exp(-dt * (1.7 + 3.5 * f.foam)); this.vx += (dir[0] * top * this.go + f.x + Math.sin(this.time * 9) * f.turb * 1.5 - this.vx) * grip; this.vz += (-dir[1] * top * this.go + f.z - this.vz) * grip;
    if (this.tumble) { this.tumble += dt; this.vz = mix(this.vz, c * .72 * this.power * Math.exp(-this.tumble * 1.1), dt * 6); this.roll += dt * (7.5 - 4 * this.tumble / this.long); this.wash = Math.max(this.wash, .5 * sm(.35, 0, this.tumble) || 0, .34 * (1 - sm(0, .5, this.tumble)));
      const deepest = this.floor; if (!this.cut && W.reef > .5 && this.sh > 24 && this.tumble > .3 && this.under > deepest - .75 && this.power * Math.min(1, H / 2.2) > .42) { this.cut = true; this.onReef?.(deepest < 1.15 && H > 1.6 ? 2 : 1); }
      if (this.tumble > this.long) { this.tumble = 0; this.roll = 0; this.onUp?.(); } }
    // riding the energy: on the open face, pointed at the beach and already moving, the wave takes you
    const s = this.top(this.p, this.z), h = s / H, facing = -dir[1], open = this.b > .10 && this.b < .88 && this.z > -.1 * H && h > .22 && h < 1.05;
    if (!this.tumble && this.d < .2 && open && facing > .4 && this.go > .35 && this.vz > .8) this.glide += dt; else this.glide = Math.max(0, this.glide - dt * 3);
    if (this.glide > 0) this.vz += (c * 1.02 - this.vz) * (1 - Math.exp(-dt * 7)) * sm(0, .2, this.glide);
    if (on && this.glide > .24) { this.take = { p: this.p + W.brk, z: this.z, brk: W.brk }; this.done = true; return; }
    if (!on && this.glide > .35) { this.body += dt; this.z += (.62 * H - this.z) * dt * 1.5; this.vx += (c * 1.15 * sm(.42, .70, this.b) - this.vx) * (1 - Math.exp(-dt * 6));       // slide along the open face, away from the lip
      if (this.sh < 13) this.glide = 0; } else if (this.body > 0 && this.glide === 0) { this.onBody?.(this.body); this.body = 0; }
    this.p = cl(this.p + this.vx * dt, -34 * W.L, 30 * W.L); if (this.sh < 4 && this.vz > 0) this.vz = 0; this.z += (this.vz - c) * dt; this.sh -= this.vz * dt; if (this.sh > 95) { const o = this.sh - 95; this.sh = 95; this.z += o; }
    this.sag = mix(this.sag || 0, this.tumble ? 1 : 0, 1 - Math.exp(-dt * 6)); const st = this.top(this.p, this.z); this.y = mix(st, Math.min(st, .25 * H), this.sag) - this.under;            // thrown down out of the lifted water
    // white water, or the lip, reaches you
    if (!this.hit && this.z < this.front && this.b > .86) { this.hit = 1; const safe = this.under > .28 * H + .1 || this.d > .62; if (!safe) { const k = cl(.55 + .5 * this.broken + (this.b < 1.1 ? .35 : 0), .5, 1.25) * (.4 + .6 * sm(4, 26, this.sh)); if (on) this.drop(c * .8); this.crash(on ? k : k * .75); } else this.onUnder?.(this.under > .32 * H + .25); }
    // the board is just a thing in the sea now
    const b = this.board; if (!b.on) { const bz = this.z + (this.sh - b.sh), g = this.field(b.p, bz, 0); b.vz += (g.z * 1.12 - b.vz) * (1 - Math.exp(-dt * 3)); if (b.sh < 5 && b.vz > 0) b.vz = 0; b.sh -= b.vz * dt; b.p += g.x * dt * .5; b.z = bz; if (b.tied) { const dx = this.p - b.p, ds = this.sh - b.sh, l = Math.hypot(dx, ds); if (l > 2.1) { b.p += dx / l * (l - 2.1); b.sh += ds / l * (l - 2.1); b.z = this.z + (this.sh - b.sh); } } b.y = this.top(b.p, b.z); b.spin += dt * (.15 + g.turb * 4); b.roll = g.turb; }
    this.wrap();
  }
  // the wave has gone past: the next swell line out there becomes the wave
  wrap() { if (this.z < -11) { this.z += gap(); this.hit = 0; this.count++; this.glide = 0; this.tide(); this.onPast?.(this.count); } }
}
