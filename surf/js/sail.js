import { K, swell, chop } from './storm.js';
// An 11 m sloop in a gale. Pure logic, runs in Node. World as in storm.js: wind blows to +x, swell rolls to +z.
// Heading h: the bow points at (cos h, sin h) in (X, Z). phi: heel, positive = starboard rail down.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), D = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), G = 9.81;
export const REEF = [1, .80, .62, .42, 0], REEFS = ['מפרש מלא', 'ריף ראשון', 'ריף שני', 'ריף שלישי', 'המפרש קרוע'];
const AREA = REEF.map(r => 36 * r ** 1.7), FURL = [1, .7, .45, .25, 0], JAREA = 32;
export const JIBS = ['חלוץ מלא', 'חלוץ 70%', 'חלוץ 45%', 'חלוץ סערה', 'חלוץ מגולגל'];
export const furlOf = i => FURL[i];
const o = [0, 0], o2 = [0, 0], sea = (X, Z) => swell(X, Z) + .45 * chop(X, Z);
// lift and drag of a soft sail at an angle of attack in radians
const CL = a => { const d = a / D; return d <= 0 ? 0 : d < 17 ? 1.35 * d / 17 : d < 45 ? 1.35 - .5 * (d - 17) / 28 : Math.max(0, .85 * (90 - d) / 45); }, CD = a => .07 + 1.2 * Math.sin(Math.max(a, 0)) ** 2;

export class Boat {
  constructor(kn = 32, X = 0, Z = -1400) {
    const lv = kn < 21 ? 0 : kn < 27 ? 1 : kn < 37 ? 2 : 3; Object.assign(this, {
      kn, X, Z, h: -Math.PI / 2 + .1, u: 2.6, v: 0, w: 0, y: sea(X, Z), vy: 0, phi: .2, p: 0, pit: 0, q: 0, rud: 0, wheel: 0, boom: .5, lim: 40 * D, side: 1, reef: lv, jib: lv, t: 0, gust: 0,
      auto: true, pilot: false, engine: false, pump: true, lights: true, hatch: true, below: false, sleep: false, bat: 82, fuel: 60, bilge: 6, energy: 90, main: 1, genoa: 1, tk: 0, direct: true,
      marks: [[60, Z - 350], [-250, Z - 150], [170, Z + 170]], at: 0, best: 0, maxHeel: 0, wave: 0, dist: 0, hands: 0, slept: 0, done: false, why: '', live: true, flap: 0, load: 0, spill: 0 });
    this.hullPts();
  }
  get vx() { return Math.cos(this.h) * this.u - Math.sin(this.h) * this.v; } get vz() { return Math.sin(this.h) * this.u + Math.cos(this.h) * this.v; }
  get mark() { return this.marks[Math.min(this.at, this.marks.length - 1)]; }
  get range() { return Math.hypot(this.mark[0] - this.X, this.mark[1] - this.Z); }
  hullPts() { const c = Math.cos(this.h), s = Math.sin(this.h), f = (a, b) => sea(this.X + c * a - s * b, this.Z + s * a + c * b); return this.pt = { b: f(4.2, 0), s: f(-4, 0), l: f(0, -1.4), r: f(0, 1.4), m: f(0, 0) }; }
  // heading the autopilot wants: straight at the mark, or as close to the wind as she goes
  course() {
    const b = Math.atan2(this.mark[1] - this.Z, this.mark[0] - this.X), d = wrap(b - Math.PI), a = Math.abs(d); if (this.engine && a < 50 * D) return b;
    if (a < (this.direct ? 44 : 50) * D) { if (this.direct || !this.tk) this.tk = Math.sign(d) || 1; this.direct = false; return Math.PI + this.tk * 50 * D; }
    this.direct = true; if (a > 158 * D) return Math.PI + (Math.sign(d) || 1) * 156 * D; return b;
  }
  steer() { const e = wrap(this.course() - this.h); return cl(e * 1.5 - this.w * 1.7, -1, 1); }
  // sx: wheel, starboard +; sy: sheets, + eases, - hauls in (only when auto trim is off)
  step(dt, sx = 0, sy = 0) {
    if (this.done) return; this.t += dt; const t = this.t, tired = this.energy < 22 ? .45 : 1; if (this.bat <= 0) { this.pilot = this.pump = this.lights = false; }
    const pil = this.pilot || !this.live, cmd = pil ? this.steer() : this.below ? 0 : sx; this.rud += (cmd - this.rud) * (1 - Math.exp(-dt * (pil ? 4 : 5.5 * tired))); this.wheel += (this.rud * 2.6 - this.wheel) * (1 - Math.exp(-dt * 9));
    // --- wind, true then apparent
    this.gust = .55 * Math.sin(t * .31 + 1) + .3 * Math.sin(t * .83) + .15 * Math.sin(t * 2.1 + 2); const dir = .10 * Math.sin(t * .11) + .05 * Math.sin(t * .47), tw = this.kn * .5144 * (1 + .17 * this.gust); this.tw = tw;
    const c = Math.cos(this.h), s = Math.sin(this.h), wx = Math.cos(dir) * tw - this.vx, wz = Math.sin(dir) * tw - this.vz, ax = wx * c + wz * s, az = -wx * s + wz * c, V = Math.hypot(ax, az), beta = Math.atan2(-az, -ax), ab = Math.abs(beta), lee = -Math.sign(beta) || 1; this.awa = beta; this.aws = V / .5144; this.V = V;
    // --- sheets and boom
    if (this.auto) { const hot = Math.max(0, Math.abs(this.phi) - 27 * D); this.lim += cl((cl(ab - 16 * D, 7 * D, 82 * D) + hot * 1.6) - this.lim, -.5 * dt, .8 * dt); } else this.lim = cl(this.lim + sy * .55 * dt, 6 * D, 85 * D); this.lim = Math.min(this.lim, 85 * D);
    const bt = lee * Math.min(this.lim, ab), b0 = this.boom, big = Math.sign(bt) !== Math.sign(b0) && ab > 110 * D; this.boom += cl((bt - this.boom) * 6, -2.6, 2.6) * dt; if (big) this.swing = Math.max(this.swing || 0, Math.abs(b0));
    if (this.swing && Math.sign(this.boom) === lee && Math.abs(this.boom) > .6 * Math.abs(bt)) { if (this.swing > 32 * D) { this.main -= (.16 + .012 * Math.max(0, this.kn - 22)) * (pil ? .35 : 1); this.p += lee * .5; this.onGybe?.(); } this.swing = 0; } this.side += (lee - this.side) * (1 - Math.exp(-dt * 4));
    // --- sails
    const up = Math.cos(this.phi) ** 2, q = .5 * 1.22 * V * V * up; let drive = 0, side = 0, load = 0; const one = (A, al, k) => { const L = q * A * CL(al) * k, d = q * A * CD(al) * k; drive += L * Math.sin(ab) - d * Math.cos(ab); side += L * Math.cos(ab) + d * Math.sin(ab); return Math.hypot(L, d); };
    const am = ab - Math.abs(this.boom), jl = cl(this.lim + 3 * D, 10 * D, 62 * D), aj = ab - jl; const fm = one(AREA[this.reef], am, 1), fj = one(JAREA * FURL[this.jib], aj, ab > 145 * D ? .4 : 1); this.flap = cl(1 - Math.min(am, 1) / (7 * D)) * cl(V / 14); this.jflap = cl(1 - aj / (6 * D)) * cl(V / 14); side += q * 12 * Math.sin(ab); drive -= q * 7 * Math.cos(ab);
    load = Math.max(fm / 6800, fj / 6000); this.load = load; if (fm > 6800) this.main -= (fm / 6800 - 1) * dt * .10; if (fj > 6000) this.genoa -= (fj / 6000 - 1) * dt * .10; this.main -= this.flap * dt * .004;
    this.main = Math.max(0, this.main); this.genoa = Math.max(0, this.genoa); if (this.main <= 0 && this.reef < 4) { this.reef = 4; this.main = 0; this.onTear?.('main'); } if (this.genoa <= 0 && this.jib < 4) { this.jib = 4; this.genoa = 0; this.onTear?.('jib'); }
    // --- sea
    const P = this.hullPts(), sf = (P.b - P.s) / 8.2, sr = (P.r - P.l) / 2.8, m = 6800 * (1 + this.bilge / 160); if (this.engine) drive += 3400;
    // --- surge, sway, yaw
    const u = this.u, fast = Math.max(0, Math.abs(u) - 3.9); drive -= 130 * u * Math.abs(u) + 2600 * fast * fast * Math.sign(u) + m * G * cl(sf, -.32, .32) * .42; this.u += drive / m * dt; this.v += (lee * side - this.v * (5200 * (Math.abs(this.u) + .6) + 2500 * Math.abs(this.v)) - m * G * cl(sr, -.4, .4) * .05) / m * dt;
    const flow = this.engine ? Math.max(this.u, 2.2) : this.u, over = Math.max(0, Math.abs(this.phi) - 24 * D); let wt = this.rud * .088 * flow - lee * over * .75 + .10 * cl(-sr, -.5, .5); if (ab < 38 * D && this.u < 1.3) wt += lee * .15 * (this.rud * lee < -.3 ? .2 : 1); this.w += (wt - this.w) * (1 - Math.exp(-dt * 1.9)); this.h = wrap(this.h + this.w * dt);
    // --- roll, pitch, heave: springs onto the water she sits on
    const GM = 1.18 * (1 - this.bilge / 190), rw = -Math.atan(sr) * .55; this.p += ((lee * side * 5.6 * Math.cos(this.phi) - m * G * GM * Math.sin(this.phi - rw)) / 32000 - 1.25 * this.p) * dt; this.phi += this.p * dt;
    this.q += ((Math.atan(sf) * .92 - this.pit) * 7.5 - 3 * this.q) * dt; this.pit += this.q * dt; const ym = (P.b + P.s + P.l + P.r + 2 * P.m) / 6 - this.bilge * .0028; this.vy += ((ym - this.y) * 9 - 3.4 * (this.vy - (this.ym === undefined ? 0 : (ym - this.ym) / dt))) * dt; this.ym = ym; this.y += this.vy * dt;
    this.X += this.vx * dt; this.Z += this.vz * dt; this.dist += Math.hypot(this.vx, this.vz) * dt;
    // --- the bow meets the water
    const im = P.b - (this.y + 4.2 * Math.sin(this.pit)), dv = (im - (this.im ?? im)) / dt; this.im = im; this.cool = Math.max(0, (this.cool || 0) - dt); if (dv > .75 && im > .12 && this.cool <= 0) { this.cool = .9; this.onSlam?.(cl(dv / 2.4)); } if (im > .85 && this.wetT !== 1) { this.wetT = 1; this.bilge += this.hatch ? 2 : .5; this.onGreen?.(); } if (im < .3) this.wetT = 0;
    // --- systems
    const hd = Math.abs(this.phi) / D, dr = (n, r) => this[n] = cl(this[n] + r * dt, 0, 100); this.bilge = cl(this.bilge + ((hd > 34 ? (hd - 34) * .045 : 0) * (this.hatch ? 1 : .35) + .035) * dt, 0, 100); if (this.pump && this.bilge > .5) { dr('bilge', -.95); dr('bat', -.16); }
    dr('bat', .012 * (this.aws - 8) * .6 - .05 - (this.pilot ? .13 : 0) - (this.lights ? .03 : 0) + (this.engine ? .5 : 0)); if (this.engine) { dr('fuel', -.22); if (this.fuel <= 0) { this.engine = false; this.onEmpty?.(); } }
    if (this.live) { if (this.sleep) { dr('energy', 2.1); this.slept += dt; if (this.energy >= 100) this.onRested?.(); } else dr('energy', this.pilot || this.below ? .05 : -.20 - .1 * cl(hd / 40)); if (!this.pilot && !this.below) this.hands += dt; }
    if (hd > 68 && !this.kd) { this.kd = 1; this.bilge = cl(this.bilge + 14, 0, 100); this.main -= .12; this.onKnock?.(); } if (hd < 40) this.kd = 0;
    this.best = Math.max(this.best, this.u / .5144); this.maxHeel = Math.max(this.maxHeel, hd); this.wave = Math.max(this.wave, swell(this.X, this.Z) + .5 * chop(this.X, this.Z) + .4);
    if (this.live && this.range < 24) { this.at++; if (this.at >= this.marks.length) { this.done = true; this.why = 'home'; this.onDone?.(); } else { this.direct = true; this.tk = 0; this.onMark?.(this.at); } }
    if (this.live && this.bilge >= 99) { this.done = true; this.why = 'sunk'; this.onDone?.(); }
  }
}
