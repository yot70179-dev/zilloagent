import { surfaceY, W, shoal, depthAt } from './wave.js';
// Getting out: run down the sand, jump on the board, then paddle out prone while broken waves roll in. Go under each one or get washed back.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const WET = 8.5, BREATH = 7;                                                                     // metres offshore where the board goes down; seconds of air
export const ground = sh => sh < 0 ? -.12 - sh * .042 : -.12 - sh * .078;                     // sand under the feet, sh metres out from the waterline
export class PaddleOut {
  constructor(ride, waves) {
    this.r = ride; this.left = waves; this.H = W.H; this.far = 10 + 20 * W.L + 2.2 * W.H; this.front = 1.72 * W.H + 1.5 * Math.max(0, W.H - 3.5); ride.tube = 8 * W.L; this.p = -ride.tube - 13 * W.L; this.stroke = 0; this.wash = 0; this.done = false; this.fails = 0; this.step0 = 0; this.pace = 0; this.time = 0;
    let best = 9; for (let x = ride.x; x < ride.x + 300; x += 5) if (shoal(x + this.p) < best) { best = shoal(x + this.p); this.x = x; } ride.x = this.x;      // surfers paddle out through the channel
    this.reset(); this.sh = -13; this.state = 'run'; this.v = 0; this.z = this.far + 8.6 * ride.current + 24;
  }
  reset() { Object.assign(this, { z: this.far, d: 0, held: 0, hit: 0, state: 'paddle', roll: 0, tumble: 0, pitch: 0, m: 0, deepD: 0, v: 1.1 }); this.y = 0; }
  get shore() { return this.z + this.sh; }
  get air() { return cl(1 - this.held / BREATH); }
  get eta() { return this.state === 'run' || this.state === 'mount' ? 99 : (this.z - this.front) / (this.r.current + this.v); }
  move(v, dt) { this.z -= (this.r.current + v) * dt; this.sh += v * dt; }
  step(dt, push, dive) {
    const r = this.r; r.flow += r.current * dt; r.vp = 0; r.t += dt; this.time += dt; this.wash = Math.max(0, this.wash - dt * 1.15);
    if (this.state === 'run') {
      // deep water drags at the legs
      const want = this.time < .7 ? 0 : (this.sh < 0 ? 3.7 + .7 * cl(push) : 3.3 - 1.3 * sm(0, WET, this.sh)); this.v += (want - this.v) * (1 - Math.exp(-dt * 3.2)); this.move(this.v, dt); this.pace = cl(this.v / 3); const a = this.step0; this.step0 += dt * (this.v * 2.6 + this.pace * 1.6);
      this.y = ground(this.sh); if (Math.floor(a / Math.PI) !== Math.floor(this.step0 / Math.PI)) this.onStep?.(this.sh); if (this.sh > WET) { this.state = 'mount'; this.m = 0; this.y0 = this.y; this.onMount?.(); } return;
    }
    if (this.state === 'mount') { this.m += dt / .95; this.v += (2.2 - this.v) * dt * 3; this.move(this.v, dt); const s = surfaceY(this.p, this.z, r.tube, this.H), k = sm(.05, .8, this.m); this.y = this.y0 + (s - this.y0) * k + .42 * 4 * k * (1 - k); if (this.m >= 1) { this.state = 'paddle'; this.held = 0; this.onPaddle?.(); } return; }
    if (!dive) this.spent = false; this.held = dive && !this.spent ? this.held + dt : Math.max(0, Math.min(this.held, BREATH) - dt * 7); if (this.held > BREATH) this.spent = true;
    const down = dive && !this.spent && this.state !== 'tumble';
    this.v += ((down ? 1.5 : 1.0 + .9 * cl(push)) - this.v) * (1 - Math.exp(-dt * 3)); this.stroke -= dt * (4.2 + 2.6 * cl(push)) * (1 - this.d);
    const d0 = this.d; this.d += ((down ? 1 : 0) - this.d) * (1 - Math.exp(-dt * (down ? 4.2 : 2.1))); if (!down) this.d = Math.max(0, this.d - dt * .25); this.pitch += (cl((this.d - d0) / Math.max(dt, .001) * .42, -.5, .55) - this.pitch) * (1 - Math.exp(-dt * 9));
    // keep holding and you keep going down, as far as the sand allows
    const floor = Math.min(2.5, Math.max(1.1, Math.min(depthAt(r.x + this.p), this.sh * .055 + 1.2) - .5)), deep = Math.min(floor, .9 + W.H * .2 + Math.max(0, this.held - .8) * .5); this.deepD += (deep - this.deepD) * (1 - Math.exp(-dt * 2));
    if (this.state === 'tumble') { this.tumble += dt; this.z -= r.current * -.15 * dt; this.roll += dt * 7; this.y = -.7 - .5 * Math.sin(this.tumble * 3); this.wash = Math.max(this.wash, sm(0, .25, this.tumble) * .75); if (this.tumble > 1.5) { this.wash = 1; this.fails++; const left = this.fails % 2 ? this.left : this.left - 1; this.left = left; if (left <= 0) this.done = true; else { this.reset(); this.sh = Math.max(30, this.sh - 6); this.onBack?.(); } } return; }
    this.move(this.v, dt); const s = surfaceY(this.p, this.z, r.tube, this.H), k = sm(.15, .6, this.d); this.y = s * (1 - k) - this.d * this.deepD;
    if (!this.hit && this.z < this.front) { this.hit = 1; if (this.d < .34) { this.state = 'tumble'; this.onTumble?.(); return; } this.clean = this.d > .7; this.onUnder?.(this.clean); }
    // the cloud of white water rolls over the lens; when it clears, the next wave is on its way
    if (this.hit) { this.wash = Math.max(this.wash, sm(this.front - 2.2, -.4 * this.H, this.z)); if (this.z < -.5 * this.H - .6) { this.left--; this.wash = 1; if (this.left <= 0) this.done = true; else { const d = this.d, h = this.held, sh = this.sh; this.reset(); this.sh = sh; this.d = d; this.held = h; this.spent = true; this.onThrough?.(); } } }
  }
}
