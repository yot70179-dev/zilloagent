import { surfaceY, W, shoal } from './wave.js';
// Getting out: prone, facing the ocean, while broken waves roll in. Go under each one or get washed back.
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export class PaddleOut {
  constructor(ride, waves) {
    this.r = ride; this.left = waves; this.H = W.H; this.far = 10 + 20 * W.L + 2.2 * W.H; this.front = 1.72 * W.H; ride.tube = 8 * W.L; this.p = -ride.tube - 13 * W.L; this.stroke = 0; this.v = 1.1; this.wash = 0; this.done = false; this.deep = Math.min(1.7, .9 + W.H * .2);
    let best = 9; for (let x = ride.x; x < ride.x + 300; x += 5) if (shoal(x + this.p) < best) { best = shoal(x + this.p); this.x = x; } ride.x = this.x;      // surfers paddle out through the channel
    this.start();
  }
  start() { Object.assign(this, { z: this.far, d: 0, held: 0, hit: 0, state: 'paddle', roll: 0, tumble: 0, pitch: 0 }); this.y = 0; }
  get eta() { return (this.z - this.front) / (this.r.current + this.v); }
  step(dt, push, dive) {
    const r = this.r; r.flow += r.current * dt; r.vp = 0; r.t += dt; this.held = dive ? this.held + dt : 0; const down = dive && this.held < 2.3 && this.state !== 'tumble';
    this.v += ((down ? 1.5 : 1.0 + .9 * cl(push)) - this.v) * (1 - Math.exp(-dt * 3)); this.stroke -= dt * (4.2 + 2.6 * cl(push)) * (1 - this.d);
    const d0 = this.d; this.d += ((down ? 1 : 0) - this.d) * (1 - Math.exp(-dt * (down ? 3.6 : 2.1))); if (!down) this.d = Math.max(0, this.d - dt * .25); this.pitch += (cl((this.d - d0) / Math.max(dt, .001) * .42, -.5, .55) - this.pitch) * (1 - Math.exp(-dt * 9));
    this.wash = Math.max(0, this.wash - dt * 1.15);
    if (this.state === 'tumble') { this.tumble += dt; this.z += (r.current * .15) * dt; this.roll += dt * 7; this.y = -.7 - .5 * Math.sin(this.tumble * 3); this.wash = Math.max(this.wash, sm(0, .25, this.tumble) * .75); if (this.tumble > 1.7) { this.wash = 1; this.start(); this.onBack?.(); } return; }
    this.z -= (r.current + this.v) * dt; const s = surfaceY(this.p, this.z, r.tube, this.H), k = sm(.15, .6, this.d); this.y = s * (1 - k) - this.d * this.deep;
    if (!this.hit && this.z < this.front) { this.hit = 1; if (this.d < .52) { this.state = 'tumble'; this.onTumble?.(); return; } this.clean = this.d > .8; this.onUnder?.(this.clean); }
    // the cloud of white water rolls over the lens; when it clears, the next wave is on its way
    if (this.hit) { this.wash = Math.max(this.wash, sm(this.front - 2.2, -.4 * this.H, this.z)); if (this.z < -.5 * this.H - .6) { this.left--; this.wash = 1; if (this.left <= 0) this.done = true; else { const d = this.d; this.start(); this.d = d; this.held = 9; this.onThrough?.(); } } }
  }
}
