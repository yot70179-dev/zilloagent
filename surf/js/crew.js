import { K, seaY, swell } from './storm.js';
import { beam, sheer } from './hull.js';
import { ground, depthAt } from './isles.js';
// The person aboard: at the wheel, walking the deck or the cabin, jumping, swimming, diving, paddling the board, on the beach. Pure logic.
// On deck x, z are in the boat's frame; in the water and ashore X, Z are in the world. Angles are world headings like the boat's.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), o = [0, 0];
const tw = x => mix(1.02, .60, ((x + 1.5) / 4.6) ** 1.5), roof = (x, z) => sheer(x) + mix(.46, .30, (x + 1.5) / 4.6) + .07 * (1 - (z / 1.02) ** 2);
// height of whatever is underfoot, or null where nobody can stand
export function deckY(x, z) {
  const a = Math.abs(z); if (x > 5.35 || x < -5.02 || a > beam(x) - .16) return null; if (Math.hypot(x - 1.62, z) < .24 || Math.hypot(x - 3.62, z) < .42 || Math.hypot(x + 3.45, z) < .26 || Math.abs(x + 3.66) < .12 && a < .5) return null;
  if (x > -4.72 && x < -1.5) return a > .99 ? sheer(x) + .16 : x > -3.28 && a > .45 || x < -4.3 ? .88 : .42; if (x >= -1.5 && x < 3.1 && a < tw(x) + .02) return x < -.3 ? null : roof(x, z); return sheer(x);
}
const free = (c, X, Z, r = .35) => { for (const q of c.solid || []) { const x = X - q[0], z = Z - q[1]; if (x > 9 || x < -9 || z > 9 || z < -9) continue; if (q.length > 3) { if (Math.abs(x * q[3] - z * q[4]) < q[5] + r && Math.abs(x * q[4] + z * q[3]) < q[6] + r) return false; } else if (Math.hypot(x, z) < q[2] + r) return false; } return true; };
export class Crew {
  constructor(b) { Object.assign(this, { b, mode: 'helm', x: -4.24, z: 0, y: .42, X: b.X, Z: b.Z, face: b.h, cy: b.h, t: 0, st: 0, go: 0, step0: 0, board: 'rack', under: 0, air: 1, stroke: 0, cx: -.9, cz: 0, home: false, vx: 0, vz: 0, shore: false }); }
  get wet() { return this.mode === 'swim' || this.mode === 'land'; }
  get out() { return this.wet || this.mode === 'air' && this.st > .45; }
  world(x, z) { const b = this.b, c = Math.cos(b.h), s = Math.sin(b.h); return [b.X + c * x - s * z, b.Z + s * x + c * z]; }
  local(X, Z) { const b = this.b, c = Math.cos(b.h), s = Math.sin(b.h), dx = X - b.X, dz = Z - b.Z; return [c * dx + s * dz, -s * dx + c * dz]; }
  to(m) { this.mode = m; this.st = 0; this.go = 0; this.home = false; }
  stand() { this.to('deck'); this.x = -4.05; this.z = .72; this.y = .42; this.face = this.b.h; this.cy = this.b.h; }
  helm() { this.to('helm'); }
  toggleBoard() { this.board = this.board === 'rack' ? 'hand' : 'rack'; }
  jump() {
    const x = this.x, z = this.z, w = beam(cl(x, -5, 5.2)), aft = x < -4.6 && Math.abs(z) < 1, bow = x > 4.6, s = Math.sign(z) || 1; this.from = [x, z, this.y]; this.tgt = aft ? [-7.6, z] : bow ? [8, z] : [x + .5, s * (w + 2.1)]; this.to('air'); const a = Math.atan2(this.tgt[1] - z, this.tgt[0] - x); this.face = wrap(a + this.b.h); [this.X, this.Z] = this.world(x, z); this.T = .95; }
  // nearest thing to do, for the button
  get nearHelm() { return this.mode === 'deck' && Math.hypot(this.x + 4.2, this.z) < 1.3; }
  get ladder() { const [x, z] = this.local(this.X, this.Z); return Math.hypot(x + 5.9, z); }
  get atLine() { const p = K.isle ? K.isle.line : [1e6, 0]; return Math.hypot(p[0] - this.X, p[1] - this.Z); }
  step(dt, ix, iy, sprint, dive) {
    this.t += dt; this.st += dt; const b = this.b, m = this.mode, k = cl(Math.hypot(ix, iy)), X0 = this.X, Z0 = this.Z; if (m === 'helm' || m === 'cabin') { [this.X, this.Z] = this.world(this.x, this.z); this.face = this.cy = b.h; if (m === 'cabin' && !b.sleep) this.cabin(dt, ix, iy); return; }
    const turn = () => { this.cy = wrap(this.cy + ix * 1.7 * dt * (iy < -.3 ? .4 : 1)); }, dir = this.cy + Math.atan2(ix, iy), look = (a, q) => { this.face = wrap(this.face + wrap(a - this.face) * (1 - Math.exp(-dt * q))); };
    if (m === 'deck') {
      turn(); this.cy = wrap(this.cy + b.w * dt); this.face = wrap(this.face + b.w * dt); const sp = (sprint ? 2.3 : 1.45) * k, a = dir - b.h, nx = this.x + Math.cos(a) * sp * dt, nz = this.z + Math.sin(a) * sp * dt, ok = (x, z) => { const y = deckY(x, z); return y !== null && Math.abs(y - this.fy) < .92; }; this.fy ??= this.y; if (k > .05) { look(dir, 9); if (ok(nx, nz)) { this.x = nx; this.z = nz; } else if (ok(nx, this.z)) this.x = nx; else if (ok(this.x, nz)) this.z = nz; }
      const y = deckY(this.x, this.z); if (y !== null) this.fy = y; this.y += (this.fy - this.y) * (1 - Math.exp(-dt * 11)); this.go += (k * (sprint ? .75 : .42) - this.go) * (1 - Math.exp(-dt * 9)); this.step0 += dt * sp * 4.3; [this.X, this.Z] = this.world(this.x, this.z);
    } else if (m === 'air') { const q = cl(this.st / this.T), f = this.from, g = this.tgt; [this.X, this.Z] = this.world(mix(f[0], g[0], q), mix(f[1], g[1], q)); const w = seaY(this.X, this.Z); this.y = mix(f[2] + b.y, w, q) + Math.sin(Math.PI * q) * .95; if (q >= 1) { this.to('swim'); this.plunge = .9; const s = Math.sin(this.face - b.h); if (Math.abs(s) > .5) this.cy = wrap(this.face - Math.sign(s) * 1.1); this.onSplash?.(); } }
    else if (m === 'swim') {
      if (!this.home) turn(); let d = dir, kk = k; const bd = this.board === 'hand'; if (this.home) { const [lx, lz] = this.local(this.X, this.Z), side = Math.abs(lz) < 3.4 && lx > -6, p = side ? this.world(-7.6, (Math.sign(lz) || 1) * 3.6) : this.world(-6, 0); d = Math.atan2(p[1] - this.Z, p[0] - this.X); kk = 1; this.cy = wrap(this.cy + wrap(d - this.cy) * dt * 1.5); if (k > .5) this.home = false; if (this.ladder < 1.4) return this.climb(); }
      this.plunge = Math.max(0, (this.plunge || 0) - dt); const dv = dive && this.air > 0 && !this.home; this.under += ((dv ? 1 : 0) - this.under) * (1 - Math.exp(-dt * 1.7)); this.air = cl(this.air + (this.under > .4 ? -dt / 14 : dt / 4)); if (this.air <= 0) this.blown = 1.5; this.blown = Math.max(0, (this.blown || 0) - dt); if (this.blown) this.under *= Math.exp(-dt * 2);
      const top = (bd && this.under < .3 ? (sprint ? 3.7 : 2.7) : sprint ? 2.1 : 1.35) * kk; this.go += (kk - this.go) * (1 - Math.exp(-dt * 3)); this.sp = mix(this.sp || 0, top, 1 - Math.exp(-dt * 2)); if (kk > .05) look(d, 3.2); this.stroke += dt * (1.5 + 3 * this.go * (sprint ? 1.4 : 1)); let nx = this.X + Math.cos(this.face) * this.sp * dt, nz = this.Z + Math.sin(this.face) * this.sp * dt; swell(this.X, this.Z, o); if (o[1] > .35 && this.under < .5) nz += 2.2 * o[1] * dt;
      const [lx, lz] = this.local(nx, nz); if (lx > -5.5 && lx < 6.1 && this.under < .7) { const w = beam(cl(lx, -5, 5.9)) + .45; if (Math.abs(lz) < w) [nx, nz] = this.world(lx, (Math.sign(lz) || 1) * w); }
      const i = K.isle; this.X = nx; this.Z = nz; const dp = i ? Math.max(depthAt(nx, nz), .2) : 20, w = seaY(nx, nz); this.y = w - this.under * Math.max(Math.min(3.2, dp - .55), .2) - .6 * Math.sin(Math.PI * this.plunge / .9) * (this.plunge > 0 ? 1 : 0); if (i && ground(nx, nz) > -.55 && this.under < .5) { this.to('land'); this.onLand?.(); }
    } else if (m === 'climb') { const q = cl(this.st / 1.3), p = [mix(-5.7, -4.9, cl(q * 2 - 1)), 0]; [this.X, this.Z] = this.world(...p); this.y = mix(-.1, 1.10, cl(q * 1.6)); this.face = b.h; this.step0 += dt * 7; this.go = .4; if (q >= 1) { this.to('deck'); this.x = -4.92; this.z = 0; this.y = this.fy = sheer(-4.92); this.cy = b.h; this.onBoard?.(); } }
    else if (m === 'land') { turn(); const sp = (sprint ? 4.6 : 1.9) * k, nx = this.X + Math.cos(dir) * sp * dt, nz = this.Z + Math.sin(dir) * sp * dt, y0 = ground(this.X, this.Z); if (k > .05) { look(dir, 8); if (ground(this.X + Math.cos(dir) * .5, this.Z + Math.sin(dir) * .5) - y0 < .55) { if (free(this, nx, nz)) { this.X = nx; this.Z = nz; } else if (free(this, nx, this.Z)) this.X = nx; else if (free(this, this.X, nz)) this.Z = nz; } } this.go += (k * (sprint ? 1 : .45) - this.go) * (1 - Math.exp(-dt * 8)); this.step0 += dt * sp * (sprint ? 2.6 : 3.7); this.y = ground(this.X, this.Z); if (this.y < -.7) { this.to('swim'); this.under = 0; } }
    if (this.wet) { this.vx = (this.X - X0) / dt; this.vz = (this.Z - Z0) / dt; }
  }
  // how far back the camera may stand before a wall or a roof is in the way
  room(a, R) { for (let r = 1; r < R; r += .3) if (!free(this, this.X - Math.cos(a) * r, this.Z - Math.sin(a) * r, .5)) return Math.max(1.5, r - .3); return R; }
  climb() { this.to('climb'); this.under = 0; }
  cabin(dt, ix, iy) { this.yaw = (this.yaw || 0) + ix * 1.9 * dt; const v = Math.abs(iy) > .15 ? iy * 1.1 * dt : 0, f = v => { const nx = this.cx + Math.cos(this.yaw) * v, nz = this.cz + Math.sin(this.yaw) * v, ok = (x, z) => x > -1.12 && x < 2.42 && (x < -.12 ? Math.abs(z) < .48 : x < 1.12 ? z > .12 && z < .50 : x < 1.62 ? Math.abs(z) < .30 : Math.abs(z) < .52); if (ok(nx, nz)) { this.cx = nx; this.cz = nz; } else if (ok(nx, this.cz)) this.cx = nx; else if (ok(this.cx, nz)) this.cz = nz; else { const g = this.cx < 1 ? .30 : 0; this.cz += Math.sign(g - this.cz) * Math.min(Math.abs(g - this.cz), Math.abs(v)); } }; if (v) f(v); this.bob = (this.bob || 0) + Math.abs(v) * 5; }
}
