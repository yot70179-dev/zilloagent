// Motorcycle dynamics, no graphics. Two sprung wheels, tyre friction limits, weight transfer, real pitch in the air.
import { clamp, lerp, noise } from './terrain.js';
export const WB = .74, CG = .92, TRAVEL = .3, SAG = .1, GRAV = 9.81, DT = 1 / 240;
const RATIO = [15.5, 22, 28, 34, 40.5, 47]; // top speed of each gear, m/s
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export class Bike {
  constructor(T, spec, W) { this.T = T; this.spec = spec; this.W = W; this.m = spec.kg + 82; this.k = this.m * GRAV / 2 / SAG * spec.stiff; this.I = this.m * .36; this.Iz = this.m * .32; this.in = { gas: 0, brake: 0, steer: 0, lean: 0 }; this.reset(0); }
  reset(i, lat = 0) { const T = this.T, n = T.n, raw = Math.floor(i); i = (raw % n + n) % n; const a = T.ang[i]; this.x = T.tx[i] - Math.sin(a) * lat; this.z = T.tz[i] + Math.cos(a) * lat; this.yaw = a; const f = T.height(this.x + Math.cos(a) * WB, this.z + Math.sin(a) * WB), r = T.height(this.x - Math.cos(a) * WB, this.z - Math.sin(a) * WB); this.pitch = Math.atan2(f - r, 2 * WB); this.y = (f + r) / 2 + CG; this.vx = this.vy = this.vz = 0; this.wy = this.wp = 0; this.lean = this.leanV = 0; this.delta = 0; this.c = [SAG, SAG]; this.N = [0, 0]; this.spin = [0, 0]; this.slip = 0; this.slide = 0; this.gear = 0; this.rpm = 2000; this.air = 0; this.down = 0; this.body = 0; this.s = raw; this.shift = 0; this.hit = 0; this.land = 0; this.flip = 0; }
  // yaw is measured from +x towards +z
  step() {
    const { T, W, spec, m } = this, I = this.in, dt = DT; if (this.down) { this.tumble(dt); return; }
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    let Fx = 0, Fy = -m * GRAV, Fz = 0, Tp = 0, Ty = 0; const v = this.vx * cy + this.vz * sy, vl = -this.vx * sy + this.vz * cy, sp3 = Math.hypot(this.vx, this.vy, this.vz); this.v = v; this.vl = vl;
    const steerMax = clamp(Math.atan(2 * WB * 1.12 * W.grip * GRAV / Math.max(v * v, 1)), .02, .62);
    // steer input, with a rider's reflex: the bars follow a slide so it can be caught
    const slideA = v > 3 ? Math.atan2(vl, v) : 0, want = I.steer * steerMax + clamp(slideA * .85 , -.5, .5); this.delta += clamp(want - this.delta, -5 * dt, 5 * dt);
    let grounded = 0; const soft = T.trail(this.x, this.z).d < W.width * 1.4 ? 1 : .86; this.on = soft === 1;
    // engine
    const pw = spec.hp * 745.7 * .86; let ideal = 0; while (ideal < 5 && v > RATIO[ideal] * .93) ideal++; if (this.shift > 0) this.shift -= dt; else if (ideal > this.gear || v < RATIO[Math.max(0, this.gear - 1)] * .72) { const g = clamp(ideal > this.gear ? this.gear + 1 : this.gear - 1, 0, 5); if (g !== this.gear) { this.gear = g; this.shift = .16; } }
    const front = this.N[0] / (m * GRAV), hold = I.lean > .25 ? 1 : clamp(.62 + front * 6, .62, 1); this.tc = lerp(this.tc ?? 1, hold, .05); // the throttle hand keeps the front wheel down unless the rider sits back
    const cut = (this.shift > .06 ? .15 : 1) * this.tc, drive = I.gas * cut * Math.min(pw / Math.max(v, 1), m * GRAV * (spec.two ? .98 : 1.02)); let slip = 0;
    for (let w = 0; w < 2; w++) {
      const arm = w ? -WB : WB, ax = this.x + cy * cp * arm, az = this.z + sy * cp * arm, bottom = this.y + sp * arm - CG * cp - (TRAVEL - (TRAVEL - SAG)); // unloaded wheel hangs SAG below the ride height
      const px = ax + cy * sp * CG, pz = az + sy * sp * CG, g = T.height(px, pz) + noise(px * 1.7, pz * 1.7, 4) * .028 * (soft === 1 ? 1 : 1.8), nr = T.normal(px, pz), pen = (g - bottom) * nr[1];
      const c0 = this.c[w]; if (pen <= 0) { this.c[w] = Math.max(0, c0 - 2.2 * dt); this.N[w] = 0; if (w) this.spin[1] += (Math.max(v, 0) + (I.gas ? 14 * I.gas : 0) - I.brake * 9) / .335 * dt; else this.spin[0] += v / .35 * dt; continue; }
      grounded++; const c = Math.min(pen, TRAVEL + .1), cd = clamp((c - c0) / dt, -6, 9); this.c[w] = c;
      let N = this.k * c + cd * m * (cd > 0 ? 3.6 : 5.2); if (c > TRAVEL) N += (c - TRAVEL) * 9e4; N = clamp(N, 0, m * 95); this.N[w] = N;
      // tyre: longitudinal then what is left sideways
      const del = w ? 0 : this.delta, a = this.yaw + del, tx = Math.cos(a), tz = Math.sin(a), mu = W.grip * soft * spec.grip * (w ? 1 : 1.12) * 1.12, lim = mu * N;
      const wv = this.wy * arm, ux = this.vx - sy * wv, uz = this.vz + cy * wv, along = ux * tx + uz * tz, across = -ux * tz + uz * tx; let L = w ? drive : 0; L -= clamp(along * 60, -1, 1) * W.roll / 2 * (soft === 1 ? 1 : 1.5);
      if (I.brake) { const b = I.brake * m * GRAV * (w ? .3 : .56); if (along > .3) L -= b; else if (w && !I.gas && along > -2.5) L -= m * 1.3; }
      if (w && !I.gas) L -= clamp(along * 14, 0, 190);
      if (Math.abs(L) > lim) { if (w && L > 0) slip = clamp((L - lim) / (lim + 1), 0, 1.5); L = clamp(L, -lim, lim); }
      const left = Math.sqrt(Math.max(lim * lim - L * L * (w ? .8 : .5), lim * lim * .12)), S = clamp(-across * m * 16, -left, left); if (w) this.slide = Math.abs(across);
      // forces: normal, along the ground, across
      const k = -(nr[0] * tx + nr[2] * tz) / nr[1], q = 1 / Math.hypot(1, k), fa = L * q, fy = N * nr[1] + L * k * q, fx = N * nr[0] + fa * tx - S * tz, fz = N * nr[2] + fa * tz + S * tx; Fx += fx; Fy += fy; Fz += fz;
      const fwd = fx * cy + fz * sy, rx = arm * cp + sp * CG, ry = -(CG * .78) * cp + arm * sp; Tp += rx * fy - ry * fwd; Ty += arm * (S * Math.cos(del) + (w ? 0 : L * Math.sin(del)));
      this.spin[w] += (along + (w ? slip * 9 : 0)) / (w ? .335 : .35) * dt;
    }
    const drag = .42 * sp3; Fx -= drag * this.vx; Fy -= drag * this.vy; Fz -= drag * this.vz;
    // rider: body weight, balance and a little instinct. lean>0 is back
    this.body += clamp(I.lean - this.body, -4.5 * dt, 4.5 * dt); this.slip = lerp(this.slip, slip, .06);
    const n = T.normal(this.x, this.z, 1.2), slope = Math.atan2(-(n[0] * cy + n[2] * sy), n[1]), rel = wrap(this.pitch - slope);
    if (grounded && !this.N[0]) Ty += (I.steer * steerMax * v / (2 * WB) * .8 - this.wy) * this.Iz * 7; // steering from the pegs
    if (grounded) { Tp += this.body * m * (this.N[0] && this.N[1] ? 1.9 : 3); if (!this.N[0]) { const e = Math.max(0, rel - (this.body > .3 ? .62 : .16)); Tp -= e * m * 26 + e * e * m * 90 + this.wp * m * 1.4; }; if (!this.N[1]) Tp += Math.max(0, -rel - .12) * m * 24 - this.wp * m * 1.1; if (this.air > .35) { const hard = -(this.vx * n[0] + this.vy * n[1] + this.vz * n[2]); this.land = Math.max(this.land, hard); } this.air = 0; this.flip = 0; }
    else { this.air += dt; const tgt = I.lean * 2.6 + (I.lean ? 0 : clamp(-rel * 1.7 , -1, 1)) + (I.gas - I.brake) * .25; Tp += (tgt - this.wp) * this.I * 4.2; this.flip += this.wp * dt; Ty += (I.steer * .5 - this.wy) * this.Iz * 1.2; }
    this.vx += Fx / m * dt; this.vy += Fy / m * dt; this.vz += Fz / m * dt; this.wp += Tp / this.I * dt; this.wp *= 1 - .5 * dt; this.wy += Ty / this.Iz * dt; if (grounded) this.wy *= 1 - 2.4 * dt;
    if (Math.abs(slideA) > .7 && grounded && v > 3) this.wy *= 1 - 5 * dt;
    this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt; this.pitch = wrap(this.pitch + this.wp * dt); this.yaw = wrap(this.yaw + this.wy * dt);
    // lean angle follows the cornering force (positive leans to the right)
    const lt = grounded ? clamp(Math.atan(v * this.wy / GRAV) * 1.12 + I.steer * .1, -.92, .92) : I.steer * .22; this.leanV += ((lt - this.lean) * 60 - this.leanV * 13) * dt; this.lean += this.leanV * dt;
    const g = RATIO[this.gear], r = clamp(Math.max(v, 0) / g, 0, 1.05) * 9200 + this.slip * 2200 + (grounded ? 0 : I.gas * 2500); this.rpm += (clamp(Math.max(r, 1900 + I.gas * 2600), 1900, spec.two ? 9600 : 10800) - this.rpm) * dt * 14;
    if (grounded && (Math.abs(rel) > 1.25 || this.land > 15.5)) this.crash(this.land > 15.5 ? 'נחיתה קשה מדי' : 'התהפכות');
    if (T.height(this.x, this.z) > this.y - .25) { if (sp3 > 7 && Math.abs(rel) > .9) this.crash('התהפכות'); this.y = T.height(this.x, this.z) + .3; this.vy = Math.max(this.vy, 0); }
    T.near(this.x, this.z, o => { const dx = this.x - o.x, dz = this.z - o.z, d = Math.hypot(dx, dz), R = o.r + .32; if (d < R && this.y - CG < o.y + (o.t === 'rock' ? o.s * .8 : 5)) { const nx = dx / (d || 1), nz = dz / (d || 1), vn = this.vx * nx + this.vz * nz; this.x = o.x + nx * R; this.z = o.z + nz * R; if (vn < 0) { if (vn < -5.5) this.crash(o.t === 'rock' ? 'סלע' : 'עץ'); this.hit = Math.max(this.hit, -vn); this.vx -= 1.25 * vn * nx; this.vz -= 1.25 * vn * nz; } } });
    const t = T.trail(this.x, this.z); if (t.i >= 0) { const d = ((t.i - this.s) % T.n + T.n * 1.5) % T.n - T.n / 2; if (Math.abs(d) < 60) this.s += d; } this.off = t.d;
  }
  crash(why) { if (this.down) return; this.down = .001; this.why = why; this.tv = [this.vx * .6, Math.max(this.vy, 0) + 2.2, this.vz * .6]; this.roll = this.lean; }
  tumble(dt) { this.down += dt; const T = this.T, g = T.height(this.x, this.z) + .55; this.vy -= GRAV * dt; this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt; this.lean += (1.45 * Math.sign(this.lean || 1) - this.lean) * dt * 5; if (this.y < g) { this.y = g; this.vy = Math.abs(this.vy) * .25; const f = Math.exp(-dt * 2.6); this.vx *= f; this.vz *= f; this.wy *= f; this.pitch += (0 - this.pitch) * dt * 5; } this.yaw += this.wy * dt; this.N = [0, 0]; this.slip = 0; this.v = Math.hypot(this.vx, this.vz); this.rpm += (1900 - this.rpm) * dt * 4; }
}
// A rider for rivals, the garage film and the tests: looks ahead, brakes for the bend, steers at the line
export function pilot(b, skill = 1, lane = 0) {
  const T = b.T, n = T.n, v = Math.max(b.v || 0, 0), s = (Math.round(b.s) % n + n) % n, look = 4 + v * .42, i = ((s + Math.round(look)) % n + n) % n, a = T.ang[i], x = T.tx[i] - Math.sin(a) * lane, z = T.tz[i] + Math.cos(a) * lane, head = v > 4 ? Math.atan2(b.vz, b.vx) : b.yaw, e = wrap(Math.atan2(z - b.z, x - b.x) - head), far = Math.hypot(x - b.x, z - b.z);
  let vmax = 32 * skill; for (let d = 0; d < 12 + v * 2.6; d += 2) { const c = Math.abs(T.curv[(s + d) % n]), vc = Math.sqrt(.44 * b.W.grip * GRAV / Math.max(c, .001)) * skill; vmax = Math.min(vmax, Math.sqrt(vc * vc + 2 * 3.4 * d)); }
  for (const j of T.jumps) { const d = ((j.i - s) % n + n) % n, cap = { whoops: 13, double: 15, roller: 14, table: 17, step: 18 }[j.t] * (.5 + .5 * skill); if (d < 6 + v * 2) vmax = Math.min(vmax, Math.sqrt(cap * cap + 2 * 3.4 * d)); else if (d > n - j.len) vmax = Math.min(vmax, cap); }
  if (b.off > b.W.width * 1.5) vmax = Math.min(vmax, 9);
  const I = b.in, k = vmax - v, yr = 2 * Math.max(v, 3) * Math.sin(clamp(e, -1.4, 1.4)) / Math.max(far, 3), lim = 1.12 * b.W.grip * GRAV / Math.max(v, 4); I.steer = clamp(yr / lim * 1.15 + (yr - b.wy) * .12, -1, 1); I.gas = b.air > .1 ? .3 : clamp(k * .35 + .12, 0, 1); I.brake = k < -.8 && b.air === 0 ? clamp(-k * .25, 0, .9) : 0; I.lean = 0;
}
export const stepBike = (b, t) => { for (let i = 0, n = Math.round(t / DT); i < n; i++) b.step(); };
// puts a rider who fell, got stuck or wandered off back on the trail; returns true when it did
export function rescue(b, dt, far = 24) { b.idle = Math.abs(b.v) < .8 && !b.down ? (b.idle || 0) + dt : 0; if (b.down > 2.1 || b.idle > 4 || b.off > far) { b.reset(b.s + 2); b.idle = 0; return true; } }
