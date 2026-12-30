import { K, swell, chop } from './storm.js';
import { nearest, clearOf, depthAt, ground, route } from './isles.js';
// An 11 m sloop in a gale. Pure logic, runs in Node. World as in storm.js: wind blows to +x, swell rolls to +z.
// Heading h: the bow points at (cos h, sin h) in (X, Z). phi: heel, positive = starboard rail down.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), D = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), G = 9.81;
export const REEF = [1, .80, .62, .42, 0], REEFS = ['מפרש מלא', 'ריף ראשון', 'ריף שני', 'ריף שלישי', 'המפרש קרוע'];
const AREA = REEF.map(r => 36 * r ** 1.7), FURL = [1, .7, .45, .25, 0], JAREA = 32;
export const JIBS = ['חלוץ מלא', 'חלוץ 70%', 'חלוץ 45%', 'חלוץ סערה', 'חלוץ מגולגל'];
// The states of the sea. kn: wind in knots; wave: metres; cur: current in m/s (X, Z); far: length of the course; sky: which photograph; front: wind and waves grow under way
export const SEAS = [
  { k: 'calm', name: 'ים שקט', note: 'רוח קלה ושקיעה, מקום טוב ללמוד', kn: 9, wave: .3, cur: [.12, .16], far: .5, sky: 'gold' },
  { k: 'breeze', name: 'רוח טובה', note: 'שמש, רוח נעימה וגל קטן', kn: 15, wave: .8, cur: [.18, -.22], far: .85, sky: 'day' },
  { k: 'swell', name: 'גל ארוך', note: 'גבעות מים גדולות ורוח בינונית', kn: 20, wave: 2.4, cur: [-.15, .35], far: 1, sky: 'beach' },
  { k: 'gale', name: 'סערה', note: 'ברקים, גשם וגלים נשברים', kn: 32, wave: 2.4, cur: [.40, .30], far: 1, sky: 'kite' },
  { k: 'hurri', name: 'סופה', note: 'הכי קשה. ריף שלישי וחלוץ סערה', kn: 45, wave: 3.7, cur: [.55, .45], far: 1, sky: 'storm' },
  { k: 'front', name: 'מזג אוויר משתנה', note: 'יוצאים בשמש, החזית תופסת אותך בדרך', kn: 12, wave: .6, cur: [.25, .20], far: 1.15, sky: 'day', front: [[45, 12, .6], [110, 22, 1.4], [150, 26, 1.8], [250, 38, 3.0]] }];
export const PILOT = { mark: 'למצוף', hold: 'שומר כיוון', wind: 'לפי הרוח' }, GEAR = { 0: 'כבוי', 1: 'לאט', 2: 'חזק', '-1': 'אחורה' };
export const furlOf = i => FURL[i];
const o = [0, 0], o2 = [0, 0], sea = (X, Z) => swell(X, Z) + .45 * chop(X, Z);
// lift and drag of a soft sail at an angle of attack in radians
const CL = a => { const d = a / D; return d <= 0 ? 0 : d < 17 ? 1.35 * d / 17 : d < 45 ? 1.35 - .5 * (d - 17) / 28 : Math.max(0, .85 * (90 - d) / 45); }, CD = a => .07 + 1.2 * Math.sin(Math.max(a, 0)) ** 2;

export class Boat {
  constructor(kn = 32, X = 0, Z = -1400, sea0 = {}) {
    const far = sea0.far || 1; this.wave0 = sea0.wave; this.front = sea0.front; this.cur = sea0.cur || [0, 0]; Object.assign(this, { pmode: 'mark', hdg: 0, twa: 1.6, veer: 0, thr: 0, jet: 0, keel: true, keelT: 1, anchor: false, anc: 0, gear: 1, fix: false, tq: { rud: 0, sail: 0, jet: 0, sea: 0 }, stage: 0, world: !!sea0.world, moor: null, stow: 0, aground: 0 }); K.isle = this.world ? nearest(X, Z) : null;
    const lv = kn < 21 ? 0 : kn < 27 ? 1 : kn < 37 ? 2 : 3; Object.assign(this, {
      kn, X, Z, h: -Math.PI / 2 + .1, u: 2.6, v: 0, w: 0, y: sea(X, Z), vy: 0, phi: .2, p: 0, pit: 0, q: 0, rud: 0, wheel: 0, boom: .5, lim: 40 * D, side: 1, reef: lv, jib: lv, t: 0, gust: 0,
      auto: true, pilot: false, engine: 0, pump: true, lights: true, hatch: true, below: false, sleep: false, bat: 82, fuel: 60, bilge: 6, energy: 90, main: 1, genoa: 1, tk: 0, direct: true,
      marks: [[60 * far, Z - 350 * far], [-250 * far, Z - 150 * far], [170 * far, Z + 170 * far]], at: 0, best: 0, maxHeel: 0, wave: 0, dist: 0, hands: 0, slept: 0, done: false, why: '', live: true, flap: 0, load: 0, spill: 0 });
    this.hullPts();
  }
  get vx() { return Math.cos(this.h) * this.u - Math.sin(this.h) * this.v; } get vz() { return Math.sin(this.h) * this.u + Math.cos(this.h) * this.v; }
  get mark() { return this.marks[Math.min(this.at, this.marks.length - 1)]; }
  get range() { return Math.hypot(this.mark[0] - this.X, this.mark[1] - this.Z); }
  hullPts() { const c = Math.cos(this.h), s = Math.sin(this.h), f = (a, b) => sea(this.X + c * a - s * b, this.Z + s * a + c * b); return this.pt = { b: f(4.2, 0), s: f(-4, 0), l: f(0, -1.4), r: f(0, 1.4), m: f(0, 0) }; }
  get cog() { return Math.atan2(this.vz + this.cur[1], this.vx + this.cur[0]); }
  // true wind angle now: + when the wind comes over the starboard side
  get twaNow() { return wrap(Math.PI + this.veer - this.h); }
  setPilot(m) { this.pmode = m; this.pilot = true; this.hdg = this.h; this.twa = this.twaNow; if (Math.abs(this.twa) < 48 * D) this.twa = (Math.sign(this.twa) || 1) * 48 * D; }
  // ten degrees at a time; from 'to the mark' or hand steering she goes over to holding a heading
  nudge(d) { if (this.pmode === 'wind' && this.pilot) { this.twa = wrap(this.twa - d); return; } if (this.pmode !== 'hold' || !this.pilot) this.setPilot('hold'); this.hdg = wrap(this.hdg + d); }
  // heading the autopilot wants: straight at the mark, or as close to the wind as she goes
  course() {
    const W = Math.PI + this.veer; if (this.anc > .5) return W; if (this.live && this.pmode === 'hold') return this.hdg; if (this.live && this.pmode === 'wind') return W - this.twa;
    const b = Math.atan2(this.mark[1] - this.Z, this.mark[0] - this.X), d = wrap(b - W), a = Math.abs(d); if (this.motor) { if (a < (this.up ? 62 : 52) * D) { if (!this.up && this.fuel > 0) { this.up = true; this.engine = 2; this.onMotor?.(true); } if (this.up) return b; } else if (this.up) { this.up = false; this.engine = 0; this.onMotor?.(false); } } if (this.engine === 2 && a < 50 * D) return b;
    if (a < (this.direct ? 44 : 50) * D) { if (this.direct || !this.tk) this.tk = Math.sign(d) || 1; this.direct = false; return W + this.tk * 50 * D; }
    this.direct = true; if (a > 158 * D) { this.rs ||= Math.sign(d) || 1; return W + this.rs * 154 * D; } this.rs = 0; return b;
  }
  goal() { const h = this.course(); return this.world && this.live && this.pmode === 'mark' ? clearOf(this.X, this.Z, h, this.u) : h; }
  // drop the hook here; sails come down with it
  drop() { this.moor = [this.X - Math.cos(this.veer) * 13, this.Z - Math.sin(this.veer) * 13]; this.pilot = this.up = this.motor = false; this.engine = 0; this.anchor = false; }
  weigh() { this.moor = null; this.u = Math.max(this.u, .6); this.rs = 0; this.direct = true; this.tk = 0; }
  head(p, name) { this.marks = route(this.X, this.Z, p); this.at = 0; this.goalName = name; this.arrived = false; if (this.moor) this.weigh(); this.setPilot('mark'); }
  steer() { const e = wrap(this.goal() - this.h); const q = this.tq, k = .088 * Math.max(Math.abs(this.flow || 0), 1.2); return cl(e * 1.5 - this.w * 1.7 - cl((q.sail + q.jet) / k, -.6, .6), -1, 1) * (this.u < -.3 ? -1 : 1); }
  // the steering cables: gybes, slams and forcing the wheel wear them; at nothing they part and the rudder hardly answers
  wear(k) { if (!this.live || this.gear <= 0) return; this.gear -= k; if (this.gear <= 0) { this.gear = 0; this.onSnap?.(); } }
  weather() { const f = this.front; if (!f || !this.live) return; const t = this.t; let i = 0; while (i < f.length && t >= f[i][0]) i++; const a = f[Math.max(0, i - 1)], b = f[Math.min(i, f.length - 1)], q = a === b ? 0 : (t - a[0]) / (b[0] - a[0]); this.kn = a[1] + (b[1] - a[1]) * q; this.wave0 = a[2] + (b[2] - a[2]) * q; this.veer = .45 * cl((t - f[0][0]) / 160); if (i !== this.stage) { this.stage = i; this.onFront?.(i); } }
  // sx: wheel, starboard +; sy: sheets, + eases, - hauls in (only when auto trim is off)
  step(dt, sx = 0, sy = 0) {
    if (this.done) return; this.t += dt; const t = this.t, tired = this.energy < 22 ? .45 : 1; if (this.bat <= 0) { this.pilot = this.pump = this.lights = false; } this.weather(); if (this.world) K.isle = nearest(this.X, this.Z); this.stow += cl((this.moor || this.up ? 1 : 0) - this.stow, -.22 * dt, .35 * dt);
    const pil = this.pilot || !this.live, cmd = pil ? this.steer() : this.below ? 0 : sx; this.rud += (cmd - this.rud) * (1 - Math.exp(-dt * (pil ? 4 : 5.5 * tired))); this.wheel += (this.rud * 2.6 - this.wheel) * (1 - Math.exp(-dt * 9));
    // --- wind, true then apparent
    this.gust = .55 * Math.sin(t * .31 + 1) + .3 * Math.sin(t * .83) + .15 * Math.sin(t * 2.1 + 2); const dir = this.veer + .10 * Math.sin(t * .11) + .05 * Math.sin(t * .47), tw = this.kn * .5144 * (1 + .17 * this.gust); this.tw = tw;
    const c = Math.cos(this.h), s = Math.sin(this.h), wx = Math.cos(dir) * tw - this.vx, wz = Math.sin(dir) * tw - this.vz, ax = wx * c + wz * s, az = -wx * s + wz * c, V = Math.hypot(ax, az), beta = Math.atan2(-az, -ax), ab = Math.abs(beta), lee = -Math.sign(beta) || 1; this.awa = beta; this.aws = V / .5144; this.V = V;
    // --- sheets and boom
    if (this.auto) { const hot = Math.max(0, Math.abs(this.phi) - 27 * D); this.lim += cl((cl(ab - 16 * D, 7 * D, 82 * D) + hot * 1.6) - this.lim, -.5 * dt, .8 * dt); } else this.lim = cl(this.lim + sy * .55 * dt, 6 * D, 85 * D); this.lim = Math.min(this.lim, 85 * D);
    const bt = lee * Math.min(this.lim, ab), b0 = this.boom, big = Math.sign(bt) !== Math.sign(b0) && ab > 110 * D; this.boom += cl((bt - this.boom) * 6, -2.6, 2.6) * dt; if (big) this.swing = Math.max(this.swing || 0, Math.abs(b0));
    if (this.swing && Math.sign(this.boom) === lee && Math.abs(this.boom) > .6 * Math.abs(bt)) { if (this.swing > 32 * D) { this.main -= (.16 + .012 * Math.max(0, this.kn - 22)) * (pil ? .35 : 1); this.p += lee * .5; this.wear(.10); this.onGybe?.(); } this.swing = 0; } this.side += (lee - this.side) * (1 - Math.exp(-dt * 4));
    // --- sails
    const up = Math.cos(this.phi) ** 2, q = .5 * 1.22 * V * V * up; let drive = 0, side = 0, load = 0; const one = (A, al, k) => { const L = q * A * CL(al) * k, d = q * A * CD(al) * k; drive += L * Math.sin(ab) - d * Math.cos(ab); side += L * Math.cos(ab) + d * Math.sin(ab); return Math.hypot(L, d); };
    const am = ab - Math.abs(this.boom), jl = cl(this.lim + 3 * D, 10 * D, 62 * D), aj = ab - jl; const fm = one(AREA[this.reef] * (1 - this.stow), am, 1), fj = one(JAREA * FURL[this.jib] * (1 - this.stow), aj, ab > 145 * D ? .4 : 1); this.flap = cl(1 - Math.min(am, 1) / (7 * D)) * cl(V / 14); this.jflap = cl(1 - aj / (6 * D)) * cl(V / 14); side += q * 12 * Math.sin(ab); drive -= q * 7 * Math.cos(ab);
    load = Math.max(fm / 6800, fj / 6000); this.load = load; if (fm > 6800) this.main -= (fm / 6800 - 1) * dt * .10; if (fj > 6000) this.genoa -= (fj / 6000 - 1) * dt * .10; this.main -= this.flap * dt * .004;
    this.main = Math.max(0, this.main); this.genoa = Math.max(0, this.genoa); if (this.main <= 0 && this.reef < 4) { this.reef = 4; this.main = 0; this.onTear?.('main'); } if (this.genoa <= 0 && this.jib < 4) { this.jib = 4; this.genoa = 0; this.onTear?.('jib'); }
    // --- sea
    const P = this.hullPts(), sf = (P.b - P.s) / 8.2, sr = (P.r - P.l) / 2.8, m = 6800 * (1 + this.bilge / 160); const pr = this.engine; drive += pr === 2 ? 3800 + (this.up ? 34 * this.aws * this.aws * .25 : 0) : pr === 1 ? 1700 : pr === -1 ? -2300 : 0; this.keelT += cl((this.keel ? 1 : 0) - this.keelT, -.25 * dt, .25 * dt); this.anc += cl((this.anchor ? 1 : 0) - this.anc, -.3 * dt, .4 * dt); const kt = this.keelT, an = Math.max(this.anc, this.moor ? 1 : 0);
    // --- surge, sway, yaw
    const u = this.u, fast = Math.max(0, Math.abs(u) - 3.9); drive -= an * (2600 * u + 2400 * u * Math.abs(u)); drive -= (104 + 26 * kt) * u * Math.abs(u) + 2600 * fast * fast * Math.sign(u) + m * G * cl(sf, -.32, .32) * .42; this.u += drive / m * dt; this.v += (lee * side - this.v * ((1300 + 3900 * kt + 5000 * an) * (Math.abs(this.u) + .6) + 2500 * Math.abs(this.v)) - m * G * cl(sr, -.4, .4) * .05) / m * dt;
    const flow = this.flow = pr > 0 ? Math.max(this.u, pr === 2 ? 2.6 : 1.7) : this.u, over = Math.max(0, Math.abs(this.phi) - 24 * D); const T = this.tq, sA = Math.sin(ab);
    // what turns her: rudder in the flow; main aft pushes the bow up to the wind, jib forward pushes it off, too much heel rounds her up; bow thruster and the propeller's sideways walk; waves, and the sea anchor pulling the bow to windward
    if (this.bat <= 2) this.thr = 0; this.jet += (this.thr - this.jet) * (1 - Math.exp(-dt * 5)); if (this.thr) this.bat = Math.max(0, this.bat - 1.5 * dt);
    T.rud = this.rud * (this.gear > 0 ? 1 : .12) * .088 * flow * (this.u < 0 ? .7 : 1); T.sail = -lee * (cl((fm - fj * 1.05) / (fm + fj + 900), -1, 1) * cl((fm + fj) / 4500) * sA * .15 + over * .75); T.jet = this.jet * .26 / (1 + (u / 2.6) ** 2) + (pr === -1 ? .05 : 0); T.sea = .10 * cl(-sr, -.5, .5) + an * .30 * Math.sin(Math.PI + this.veer - this.h);
    let wt = T.rud + T.sail + T.jet + T.sea; this.v += this.jet * .10 * dt; if (ab < 38 * D && this.u < 1.3) wt += lee * .15 * (this.rud * lee < -.3 ? .2 : 1); this.w += (wt - this.w) * (1 - Math.exp(-dt * 1.9)); this.h = wrap(this.h + this.w * dt);
    // --- roll, pitch, heave: springs onto the water she sits on
    const GM = (.98 + .20 * kt) * (1 - this.bilge / 190), rw = -Math.atan(sr) * .55; this.p += ((lee * side * 5.6 * Math.cos(this.phi) - m * G * GM * Math.sin(this.phi - rw)) / 32000 - 1.25 * this.p) * dt; this.phi += this.p * dt;
    this.q += ((Math.atan(sf) * .92 - this.pit) * 7.5 - 3 * this.q) * dt; this.pit += this.q * dt; const ym = (P.b + P.s + P.l + P.r + 2 * P.m) / 6 - this.bilge * .0028; this.vy += ((ym - this.y) * 9 - 3.4 * (this.vy - (this.ym === undefined ? 0 : (ym - this.ym) / dt))) * dt; this.ym = ym; this.y += this.vy * dt;
    this.X += (this.vx + this.cur[0]) * dt; this.Z += (this.vz + this.cur[1]) * dt; this.dist += Math.hypot(this.vx, this.vz) * dt;
    // --- the bow meets the water
    const im = P.b - (this.y + 4.2 * Math.sin(this.pit)), dv = (im - (this.im ?? im)) / dt; this.im = im; this.cool = Math.max(0, (this.cool || 0) - dt); if (dv > .75 && im > .12 && this.cool <= 0) { this.cool = .9; this.wear(cl(dv / 2.4) * .010); this.onSlam?.(cl(dv / 2.4)); } if (im > .85 && this.wetT !== 1) { this.wetT = 1; this.wear(.018); this.bilge += this.hatch ? 2 : .5; this.onGreen?.(); } if (im < .3) this.wetT = 0;
    // --- systems
    if (this.moor) { const q = 1 - Math.exp(-dt * .25); this.X += (this.moor[0] + Math.cos(this.veer) * 13 - this.X) * q - this.cur[0] * dt; this.Z += (this.moor[1] + Math.sin(this.veer) * 13 - this.Z) * q - this.cur[1] * dt; }
    // the bottom: with the keel down she needs 2.2 m, with it up 1.1
    if (this.world) { this.depth = depthAt(this.X, this.Z); const dft = 1.1 + 1.1 * kt; if (this.depth < dft) { const gx = ground(this.X + 5, this.Z) - ground(this.X - 5, this.Z), gz = ground(this.X, this.Z + 5) - ground(this.X, this.Z - 5), a = Math.atan2(-gz, -gx); this.X += Math.cos(a) * 1.6 * dt; this.Z += Math.sin(a) * 1.6 * dt; this.u *= Math.exp(-dt * 3); this.v *= Math.exp(-dt * 3); if (!this.aground) { this.wear(.12); this.onGround?.(); if (this.motor && this.marks.length) { this.marks = route(this.X, this.Z, this.marks[this.marks.length - 1]); this.at = 0; } } this.aground = 3; } else this.aground = Math.max(0, this.aground - dt); }
    const hd = Math.abs(this.phi) / D, dr = (n, r) => this[n] = cl(this[n] + r * dt, 0, 100); this.bilge = cl(this.bilge + ((hd > 34 ? (hd - 34) * .045 : 0) * (this.hatch ? 1 : .35) + .035) * dt, 0, 100); if (this.pump && this.bilge > .5) { dr('bilge', -.95); dr('bat', -.16); }
    dr('bat', .012 * (this.aws - 8) * .6 - .05 - (this.pilot ? .13 : 0) - (this.lights ? .03 : 0) + (this.engine ? .35 + .15 * Math.abs(this.engine) : 0)); if (this.engine) { dr('fuel', (this.engine === 2 ? -.26 : -.10) * (this.world ? .15 : 1)); if (this.fuel <= 0) { this.engine = 0; this.onEmpty?.(); } }
    if (this.live) { if (this.sleep) { dr('energy', 2.1); this.slept += dt; if (this.energy >= 100) this.onRested?.(); } else dr('energy', this.pilot || this.below ? .05 : -.20 - .1 * cl(hd / 40)); if (!this.pilot && !this.below) this.hands += dt; }
    if (Math.abs(this.rud) > .92 && this.u > 3) this.wear(.004 * dt); if (this.fix) { if (!this.below || this.sleep) this.fix = false; else { this.gear = Math.min(1, Math.max(0, this.gear) + dt / 9); dr('energy', -.8); if (this.gear >= 1) { this.fix = false; this.onFixed?.(); } } }
    if (hd > 68 && !this.kd) { this.kd = 1; this.bilge = cl(this.bilge + 14, 0, 100); this.main -= .12; this.onKnock?.(); } if (hd < 40) this.kd = 0;
    this.best = Math.max(this.best, this.u / .5144); this.maxHeel = Math.max(this.maxHeel, hd); this.wave = Math.max(this.wave, swell(this.X, this.Z) + .5 * chop(this.X, this.Z) + .4);
    if (this.live && this.world) { this.motor = this.pilot && this.pmode === 'mark' && !this.arrived && !!this.goalName; if (!this.motor && this.up) { this.up = false; this.engine = 0; } if (this.motor && this.at < this.marks.length - 1 && this.range < 17) { this.at++; } else if (this.range < 13 && this.at === this.marks.length - 1 && !this.arrived && !this.moor) { this.arrived = true; this.onArrive?.(); } } else if (this.live && this.range < 24) { this.at++; if (this.at >= this.marks.length) { this.done = true; this.why = 'home'; this.onDone?.(); } else { this.direct = true; this.tk = 0; this.onMark?.(this.at); } }
    if (this.live && this.bilge >= 99) { this.done = true; this.why = 'sunk'; this.onDone?.(); }
  }
}
