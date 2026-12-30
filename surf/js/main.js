import * as THREE from '../lib/three.module.min.js';
import { Sky, SPOTS } from './sky.js';
import { Water } from './water.js';
import { Post } from './post.js';
import { Surfer } from './surfer.js';
import { Spray } from './spray.js';
import { Sound } from './audio.js';
import { Ride, autopilot } from './ride.js';
import { Sea } from './sea.js';
import { Bed, Shore } from './world.js';
import { K } from './storm.js';
import { Kiter, pilot } from './kite.js';
import { KiteScene } from './kitescene.js';
import { W, phase, amp, sample, setWave, surfaceY, U, NU, NB, LAND } from './wave.js';

const $ = i => document.getElementById(i), cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const Q = new URLSearchParams(location.search), touch = matchMedia('(pointer:coarse)').matches, detail = Q.has('low') ? 0 : touch ? 0 : 1;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('havit.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('havit.' + k, JSON.stringify(v)); } catch { } } };
const V3 = (...a) => new THREE.Vector3(...a);

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const loader = new THREE.TextureLoader(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .12, 6000);
let kt = null, ks, kview = store.get('kview', 0), bed, shore, out = null, wash = 0, sink = 0, refl, size = 3, sc = 1;
let sky, water, post, surfer, spray, sun, trail, ride, spot, sound = new Sound();
let mode = 'load', view = store.get('view', 3), time = 0, wet = 0, under = 0, shake = 0, heat = [], spotName = store.get('spot', 'glass'), paused = false, resultT = 0, scale = 1, ema = 16, hurt = 0, sting = 0, carry = 0, camP = V3(), camL = V3(), snap = true, tubeMix = 0;
if (!SPOTS[spotName]) spotName = 'glass';

/* ---------- input ---------- */
const keys = {}, stick = { on: false, id: 0, x: 0, y: 0, dx: 0, dy: 0 };
addEventListener('keydown', e => { keys[e.code] = 1; if (/Arrow|Space/.test(e.code) && mode === 'ride') e.preventDefault(); if (e.repeat) return; if (e.code === 'KeyC') cycle(); if (e.code === 'KeyP' || e.code === 'Escape') pause(); if (e.code === 'KeyM') mute(); if (e.code === 'Space') press('air'); if (e.code === 'KeyX' || e.code === 'KeyE') press('trick'); if (e.code === 'KeyZ' || e.code === 'KeyQ') press('dive'); });
addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; stick.on = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'ride' && !paused) pause(); });
const pad = $('view'); pad.addEventListener('pointerdown', e => { if (mode !== 'ride' || paused) return; pad.setPointerCapture(e.pointerId); Object.assign(stick, { on: true, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); knob(); });
pad.addEventListener('pointermove', e => { if (!stick.on || e.pointerId !== stick.id) return; const R = 58; let dx = e.clientX - stick.x, dy = e.clientY - stick.y; const l = Math.hypot(dx, dy); if (l > R * 1.35) { const k = 1 - R * 1.35 / l; stick.x += dx * k; stick.y += dy * k; dx *= 1 - k; dy *= 1 - k; } stick.dx = cl(dx / R, -1, 1); stick.dy = cl(dy / R, -1, 1); knob(); });
// big thumb buttons: they work while the other thumb is steering
const held = {}; function press(k) { if (mode !== 'ride' || paused) return; const r = ride; if (kt) { if (k === 'dive') kt.want('loop'); return; } if (out) { if (k === 'trick') { const h = out.toggle(); if (h) hint(h, 1800); } return; } if (k === 'dive') { if (r.dive()) { boom(40); sound.burst(1, 420, 1.3); } return; } if (k === 'air' && r.air) return; const h = r.want(k); if (h) hint(h, 1800); }
for (const k of ['air', 'trick', 'dive']) { const b = $('b-' + k); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); held[k] = 1; b.classList.add('on'); press(k); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { held[k] = 0; b.classList.remove('on'); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
const raw = () => [(keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0) || (stick.on ? stick.dx : 0), (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0) || (stick.on ? -stick.dy : 0)];
for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, e => { if (e.pointerId === stick.id) { stick.on = false; stick.dx = stick.dy = 0; knob(); } });
function knob() { const s = $('stick'); s.hidden = !stick.on; s.style.transform = `translate(${stick.x}px,${stick.y}px)`; s.firstElementChild.style.transform = `translate(${stick.dx * 40}px,${stick.dy * 40}px)`; }
function input() {
  let x = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), y = (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0);
  if (stick.on) { x = Math.abs(stick.dx) < .14 ? 0 : stick.dx; y = Math.abs(stick.dy) < (view === 3 ? .14 : .4) ? 0 : -stick.dy; if (view === 3 && Math.abs(stick.dx) < .4) x = 0; } return view === 3 ? [y, x] : [view === 1 ? x : -x, y];
}

/* ---------- light on the rider, taken from the same table the water uses ---------- */
const diving = () => !!(held.dive || keys.KeyZ || keys.KeyQ || keys.ShiftLeft || keys.ShiftRight), sprinting = () => !!(held.air || keys.Space);
function lightAt(u, b, c) { const j = Math.round(cl(b / 2) * (NB - 1)), i = Math.round(cl(u) * (NU - 1)); return water.light[(j * NU + i) * 4 + c]; }

/* ---------- wake ---------- */
class Trail {
  constructor(tex) { this.N = 70; this.pts = []; const g = new THREE.BufferGeometry(); this.P = new Float32Array(this.N * 6); this.U = new Float32Array(this.N * 6); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('k', new THREE.BufferAttribute(this.U, 3)); const I = []; for (let i = 0; i < this.N - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(I); this.g = g; this.d = 0;
    this.u = { t: { value: tex }, c: { value: new THREE.Color() } }; this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec3 k; varying vec3 v; varying float n; void main(){ v=k; n=distance(position,cameraPosition); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); gl_Position.z-=.0006*gl_Position.w; }', fragmentShader: 'uniform sampler2D t; uniform vec3 c; varying vec3 v; varying float n; void main(){ float e=1.-abs(v.x), k=min(v.z,1.); vec2 q=vec2(v.x*(.18+.5*(1.-k)),v.y*.42); float f=texture2D(t,q).r*.55+texture2D(t,q.yx*2.3+.2).r*.45; float cov=(.30+.52*k)*(.35+.65*smoothstep(0.,.75,e))*smoothstep(0.,.25,k); float m=smoothstep(1.-cov-.08,1.22-cov,f)*smoothstep(0.,.10,e); gl_FragColor=vec4(c*(.70+.45*f),m*.92*smoothstep(2.6,6.5,n)); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; }
  step(dt, r, on) {
    for (const a of this.pts) { a.p -= r.vp * dt; a.q += 3.4 * r.rs * dt * ss(-1 * r.hs, 1.5 * r.hs, a.q); a.t += dt; } while (this.pts.length && (this.pts[0].t > 3.2 || this.pts[0].p < -14)) this.pts.shift(); this.d += dt; if (on && this.d > .042) { this.d = 0; this.pts.push({ p: r.p - .55 * Math.cos(r.h), q: r.q - .55 * Math.sin(r.h), t: 0, r: .72 + r.rail * .6, y: r.x + r.p }); if (this.pts.length > this.N - 1) this.pts.shift(); }
    const n = this.pts.length, o = [0, 0, 0], o2 = [0, 0, 0]; let k = 0;
    for (let i = 0; i < this.N; i++) { const a = this.pts[Math.min(i, n - 1)] || { p: 0, q: 0, t: 9, r: 0, y: 0 }, b = this.pts[Math.min(i + 1, n - 1)] || a, c = this.pts[Math.max(Math.min(i, n - 1) - 1, 0)] || a; let dx = b.p - c.p, dq = b.q - c.q; const l = Math.hypot(dx, dq) || 1, w = .16 + a.t * .36; dx *= w / l; dq *= w / l; const tp = q => Math.min(q, r.H * 1.45);
      r.at(a.p - dq, tp(a.q + dx), o); r.at(a.p + dq, tp(a.q - dx), o2); const al = i < n && a.t < 3.2 ? a.r * (1 - a.t / 3.2) : 0; for (const [p, e] of [[o, -1], [o2, 1]]) { this.P[k] = p[0]; this.P[k + 1] = p[1] + .035; this.P[k + 2] = p[2] + .03; this.U[k] = e; this.U[k + 1] = a.y; this.U[k + 2] = al; k += 3; } }
    this.g.attributes.position.needsUpdate = this.g.attributes.k.needsUpdate = true;
  }
}

/* ---------- spray ---------- */
const S = [0, 0, 0], acc = {}; const at = (p, land) => { const b = phase(p, ride.tube); sample(U(land), b, S); return [p, S[1] * ride.H * amp(p), S[0] * ride.H]; };
const every = (k, rate, dt, f) => { acc[k] = (acc[k] || 0) + rate * dt * (detail ? 1 : .6); while (acc[k] >= 1) { acc[k]--; f(); } };
function emit(dt) {
  const bk = W.brk, add = (x, y, z, vx, vy, vz, sz, ...q) => spray.add(x, y, z, vx, vy * sc, vz * sc, sz * sc, ...q), r = ride, H = r.H, T = r.tube, v = r.vp, L = r.L, gust = 1 + .5 * Math.sin(time * .7);
  every('crown', 210, dt, () => { const p = -(rnd(.04, 1) ** 1.5) * (T + 5 * L) - bk; add(p, .25 + rnd(.5), H * rnd(.98, 1.2), v * rnd(.2, .7) + rnd(-1.5, 1.5), rnd(3, 5.5 + H * .8), rnd(.2, 4.5), rnd(.10, .34), rnd(1, 2.2), rnd(.6, 1.25), .85, 2, rnd(.75, .98), .75, .8); });
  every('crash', 190, dt, () => { const p = -(rnd(.1, 1) ** 1.6) * (T + 5 * L) + .1 - bk, a = at(p, 12.55), k = rnd(); add(p, .1 + rnd(.4), H * rnd(1.0, 1.25), v * rnd(.15, .6), rnd(2, 4.2 + H * .75), rnd(.4, 4.2), k < .4 ? rnd(.35, .8) : rnd(.30, .75), rnd(1, 2.2), rnd(.7, 1.4), k < .4 ? .85 : .55, k < .4 ? 2 : k < .8 ? 3 : 1, rnd(.6, .95), .62, k < .4 ? .5 : 1.7); });
  every('boil', 60, dt, () => { const p = -T - rnd(26) * L - bk, a = at(p, rnd(5, 10)); add(p, a[1] + .2, a[2] + rnd(1.5), v * rnd(.4, .9), rnd(1.5, 5), rnd(-.5, 2.5), rnd(.5, 1.5), rnd(.8, 1.6), rnd(.9, 1.8), .5, rnd() < .4 ? 2 : rnd() < .5 ? 3 : 1, rnd(.6, .95), .7, 1.8); });
  every('lip', 130, dt, () => { const p = rnd(-T, 4.2 * L) - bk, a = at(p, rnd(5.6, 6.3)); add(p, a[1], a[2] + .05, rnd(-.6, .6) + v * .1, rnd(-.5, 1.4), rnd(0, 1.6), rnd(.12, .42), rnd(.6, 1.6), rnd(.4, .9), .7, rnd() < .65 ? 2 : 3, rnd(.7, .98), .7, .9); });
  every('drift', 110 * gust, dt, () => { const p = rnd(-14, 34) * L - bk, a = at(p, rnd(4.1, 5.1)); add(p, a[1] + .02, a[2], v * rnd(0, .25), rnd(1.2, 3.4), rnd(-2, 0), rnd(.35, .9), rnd(1.6, 3.6), rnd(.8, 1.9), rnd(.14, .36), rnd() < .5 ? 2 : 1, rnd(.6, .95), .65, 2.2); });
  if (out) { const o = out, w0 = o.broken * (o.z > -H ? 1 : 0);
    every('wallf', 190 * w0, dt, () => { const p = o.p + rnd(-9, 9), z = H * rnd(.2, 1.65), k = rnd(); add(p, surfaceY(p, z, T, H) + .1, z, rnd(-1, 1), rnd(.6, 4.6), rnd(.8, 4.5), k < .5 ? rnd(.05, .3) : rnd(.35, .95), rnd(1, 2), rnd(.5, 1.1), k < .5 ? .85 : .6, k < .55 ? 2 : k < .8 ? 3 : 1, .85, .7, k < .5 ? .7 : 1.4); });
    if (o.dry) { if (o.sh > .5 && o.pace > .2) every('wade', 90 * cl(o.sh / 3) * o.pace, dt, () => spray.add(o.p + rnd(-.35, .35), .04, o.z + rnd(-.4, .3), rnd(-1.4, 1.4), rnd(1, 3.4), rnd(-2.2, .8), rnd(.03, .11), 1.4, rnd(.35, .7), .8, 2, .9, .75, .6)); return; }
    if (o.under < .35) { const go = o.go || 0, y = surfer.g.position.y + .1; every('stroke', 26 * go * (o.board.on ? 1 : 1.5), dt, () => spray.add(o.p + rnd(-.45, .45), y, o.z + rnd(-.5, .5), 0, rnd(.5, 1.9), rnd(-.6, .8), rnd(.03, .12), 1.4, rnd(.25, .5), .75, 2, .85, .75, .8));
      if (o.glide > .1) every('glide', 90, dt, () => spray.add(o.p + rnd(-.7, .7), y, o.z + rnd(.2, 1), rnd(-1.6, 1.6), rnd(.6, 2.6), rnd(.5, 2.5), rnd(.05, .2), 1.6, rnd(.3, .7), .8, 2, .9, .75, .7)); } return; }
  if (r.state !== 'ride') return; const d = V3(...r.tx).multiplyScalar(Math.cos(r.h)).addScaledVector(V3(...r.tq), Math.sin(r.h)), n = V3(...r.n), side = V3().crossVectors(d, n).multiplyScalar(-Math.sign(r.turn || 1)), sp = Math.hypot(r.vx, r.vq);
  if (!r.air) {
    every('rail', 620 * r.rail ** 1.5 * cl(sp / 8 / r.rs), dt, () => { const k = rnd(-.85, .1), e = rnd(.5, 1), f = rnd(.2, 1.35); spray.add(r.pos[0] + d.x * k + side.x * .2, r.pos[1] + d.y * k + side.y * .2 + .03, r.pos[2] + d.z * k + side.z * .2, r.vx * rnd(.55, .9) + side.x * sp * .55 * e * f + n.x * 2 * f + rnd(-.7, .7), r.vq * .35 * r.tq[1] + side.y * sp * .45 * e * f + n.y * rnd(.6, 3.6) + rnd(.4, 3.2) * f, side.z * sp * .45 * e * f + n.z * rnd(.4, 2.6) + rnd(-.6, .6), rnd(.035, .17) * (.5 + .5 * sc), rnd(.9, 2.4), rnd(.35, 1.05), .72, rnd() < .93 ? 2 : 1, .92, .8, .55); });
    every('plane', 46 * cl(sp / 9 / r.rs), dt, () => spray.add(r.pos[0] + d.x * rnd(-.5, .55), r.pos[1] + .03, r.pos[2] + rnd(-.22, .22), r.vx * .6, rnd(.5, 1.9), rnd(-1, 1.4), rnd(.06, .16), rnd(1, 2), rnd(.25, .45), .6, 2, .85, .7, .8));
  }
  if (r.depth > .5) every('mist', 9, dt, () => { const p = r.p - rnd(1, 4); spray.add(p, H * rnd(.2, .55), H * rnd(.1, .6), v + rnd(1, 5), rnd(-.2, .4), rnd(-.4, .4), rnd(.4, .9), 1.5, 1, .10, 1, .25, .4, 1); });
}
function spit() { for (let i = 0; i < (detail ? 46 : 26); i++) spray.add(rnd(-5, 0), ride.H * rnd(.12, .6), ride.H * rnd(.1, .7), ride.vp + rnd(5, 15), rnd(0, 2), rnd(-1, 2), rnd(.5, 1.2), rnd(1.6, 3), rnd(.7, 1.5), .38, rnd() < .7 ? 1 : 2, .75, .6, 1.3); wet = Math.max(wet, .75); sound.burst(.9, 900, 1.2); }
function boom(n = 60) { const [x, y, z] = ride.pos; for (let i = 0; i < n; i++) spray.add(x + rnd(-1, 1), y + rnd(.6), z + rnd(-.6, .6), ride.vp * rnd(.2, .95) + rnd(-3, 3), rnd(1, 7.5), rnd(-3, 3.5), rnd(.07, .42), rnd(1, 2.4), rnd(.5, 1.4), .75, rnd() < .85 ? 2 : 3, .85, .75, 1); }

/* ---------- rider placement ---------- */
const mB = new THREE.Matrix4(), qT = new THREE.Quaternion();
// the small stuff on top of the swell, same sums as the water shader, so whoever floats rides it
const smooth = (x, y) => .5 * Math.sin(x * .21 + y * .13 + time * .7) + .34 * Math.sin(x * -.33 + y * .41 + time * 1.1) + .22 * Math.sin(x * .77 + y * .52 - time * 1.6) + .14 * Math.sin(x * 1.3 - y * 1.05 + time * 2.1);
function bob(p, z) { sample(1, phase(p, ride.tube), S); const s = z + (S[2] - S[0]) * ride.H + ride.flow, d = z - out.shore + 7 + 4 * Math.sin(p * .045 + ride.x * .045) + 1.6 * Math.sin((p + ride.x) * .21); return smooth(p + ride.x, s) * water.u.uChop.value + (z < 9 ? 0 : .30 * ss(-7, -.6, d) * (1 - ss(-.6, .5, d))); }
const pose = { sit: 0, tread: 0, swim: 0, reach: 0, kick: 0, tilt: 0 }, qI = new THREE.Quaternion(), eul = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), spinZ = a => new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), a);
function placeOut(dt) {
  const o = out, s = surfer.s, g = surfer.g, B = surfer.board, on = o.board.on, tb = o.tumble > 0; g.visible = true; const to = (k, v, r = 4) => pose[k] = snap ? v : mix(pose[k], v, 1 - Math.exp(-dt * r));
  const dry = o.state === 'run' ? 1 : o.state === 'mount' ? 1 - ss(.10, .85, o.m) : 0, near = o.z > 0 && o.eta < 1.6 && o.mean > .86, idle = !o.dry && !tb && (o.go || 0) < .12 && o.d < .12 && !o.glide && !near;
  to('sit', idle && on ? 1 : 0, 3.2); to('tread', !on && !tb && !o.glide && o.d < .15 ? 1 - .85 * cl((o.go || 0) * 1.6) : 0, 3); to('swim', on || o.dry ? 0 : 1, 6); to('reach', on ? 0 : Math.max(o.d * .9, cl(o.glide * 3)), 5); to('kick', on ? 0 : tb ? .4 : .35 + .65 * cl((o.go || 0) + o.d), 5);
  const wet0 = o.state === 'run' ? 0 : (o.state === 'mount' ? ss(.2, .9, o.m) : 1) * (1 - ss(.1, .9, o.under)); let lift = 0; if (wet0 > 0) { lift = Math.max(bob(o.p, o.z), bob(o.p, o.z - .6) - .05, bob(o.p, o.z + .6) - .05); lift += o.broken * ss(o.front + 5 * sc, o.front + 1, o.z) * (.13 + .04 * Math.max(0, ride.H - 4)) * ride.H; }
  // lie along the water: nose up going over a swell, nose down when it takes you
  const fx = Math.sin(o.face), fz = -Math.cos(o.face), sl = o.dry ? 0 : (o.top(o.p + fx * .7, o.z + fz * .7) - o.top(o.p - fx * .7, o.z - fz * .7)) / 1.4; to('tilt', cl(Math.atan(sl), -.8, .8) * (1 - ss(.05, .5, o.d)) * (tb ? 0 : 1), 9);
  g.position.set(o.p, o.y + .03 + lift * wet0 - pose.swim * .17 - pose.tread * .30 * pose.swim, o.z);
  g.quaternion.copy(eul(0, dry ? Math.PI / 2 : Math.PI / 2 - o.face, 0)).multiply(eul(o.roll * .8, 0, 0)).multiply(spinZ(dry ? 0 : pose.tilt + .05 - o.pitch * .95 * (1 - o.d * .3) + pose.sit * .12 + pose.tread * 1.12 + (o.roll || 0)));
  B.position.set(0, 0, 0); B.rotation.set(0, 0, 0); shore.u.uMan.value.set(o.p, o.z, o.sh < 2 ? dry : 0); surfer.leash.visible = on || o.board.tied;
  if (!on) { const b = o.board, y = b.y + bob(b.p, b.z) + .02; g.updateMatrixWorld(true); qI.copy(g.quaternion).invert(); B.position.copy(V3(b.p, y, b.z).sub(g.position).applyQuaternion(qI)); B.quaternion.copy(qI).multiply(eul(0, b.spin, 0)).multiply(eul(b.roll * 2.4 * Math.sin(b.spin * 3), 0, b.roll * .8 * Math.sin(b.spin * 2))); }
  Object.assign(s, { run: dry, step: o.step0, pace: o.pace, grab: 0, nose: 0, t: time, pop: 1, prone: 1, stroke: o.stroke, sit: pose.sit, swim: pose.swim, reach: pose.reach, kick: pose.kick, paddle: tb ? .5 : on ? cl((o.go || 0) * 1.5) : cl((o.go || 0) * 1.5) * (1 - pose.reach) * (1 - pose.tread * .5) + pose.tread * .25, duck: on ? ss(.08, .6, o.d) : 0 }); surfer.pose();
  const li = Math.exp(-o.under * .7); sun.intensity = 2.5 * mix(.35, 1, li); scene.environmentIntensity = mix(.55, 1, li); sun.position.copy(g.position).addScaledVector(spot.sun, 9); sun.target.position.copy(g.position); sun.target.updateMatrixWorld(); water.u.uBoard.value.set(o.p, o.y, o.z, on ? cl(1 - o.d * 2.5) * (1 - dry) : 0); water.u.uBoardDir.value.set(fx, 0, fz);
}
function place(dt) {
  if (out) return placeOut(dt); surfer.s.prone = surfer.s.duck = surfer.s.run = surfer.s.sit = surfer.s.swim = surfer.s.reach = 0; surfer.leash.visible = true; shore.u.uMan.value.z = 0; if (snap) { surfer.board.position.set(0, 0, 0); surfer.board.rotation.set(0, 0, 0); }
  const r = ride, s = surfer.s, g = surfer.g, up = V3(0, 1, 0), n = V3(...r.n), tx = V3(...r.tx), tq = V3(...r.tq), climb = Math.abs(Math.sin(r.h)), sp = Math.hypot(r.vx, r.vq);
  if (r.state === 'fall') { const t = r.fallT; g.position.y += (t < .25 ? 1.5 : -3.2) * dt; g.position.z += 1.6 * dt; g.position.x -= r.vp * .3 * dt; g.rotateX(dt * 5.5); g.rotateZ(dt * 3); s.arms = 1; s.crouch = .3; surfer.board.position.y += dt * 1.2; surfer.board.rotation.z += dt * 4; surfer.pose(); g.visible = t < .75; sun.position.copy(g.position).addScaledVector(spot.sun, 9); water.u.uBoard.value.w = 0; return; }
  // leaving the wave: down on the deck and through the face, out the back
  if (r.state === 'dive') { const t = r.fallT, k = ss(0, .35, t), n0 = V3(...r.n); Object.assign(s, { prone: k, duck: k, paddle: 0, t: time, pop: 1 }); surfer.pose(); g.position.addScaledVector(n0, -dt * (1.2 + 5 * t)); g.position.y -= dt * .8; g.position.z -= dt * 3; g.rotateZ(-dt * .9 * (t < .6 ? 1 : 0)); g.visible = t < .8; water.u.uBoard.value.w = 0; sun.position.copy(g.position).addScaledVector(spot.sun, 9); return; }
  const w = r.air ? .2 : mix(.42, .86, climb), nn = n.clone().multiplyScalar(w).addScaledVector(up, 1 - w).normalize(); let d = tx.clone().multiplyScalar(Math.cos(r.h)).addScaledVector(tq, Math.sin(r.h)); d.addScaledVector(nn, -d.dot(nn)).normalize(); const z = V3().crossVectors(d, nn);
  mB.makeBasis(d, nn, z); qT.setFromRotationMatrix(mB); const roll = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -cl(r.turn, -3.4, 3.4) * .24 * cl(sp / 9 / r.rs)), trim = new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), .05 + r.stall * .13); qT.multiply(roll).multiply(trim);
  if (!r.air) { const a = V3(0, 1, 0).applyQuaternion(qT), ang = Math.acos(cl(a.y, -1, 1)), mx = mix(.75, 1.0, climb); if (ang > mx) qT.premultiply(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(a, up), 1 - mx / ang)); }   // nobody hangs past this and stays on
  if (r.vis) qT.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), r.vis.spin || 0)); if (r.air) qT.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), r.air.flip)).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), r.air.spin)).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), .35 * Math.sin(cl(r.air.t / r.air.T) * 3.14)));
  if (snap) g.quaternion.copy(qT); else g.quaternion.slerp(qT, 1 - Math.exp(-dt * (r.air || r.vis ? 34 : 16))); g.position.set(...r.pos).addScaledVector(n, .035); g.visible = true;
  const e = (k, v, sp = 6) => s[k] = snap ? v : mix(s[k], v, 1 - Math.exp(-dt * sp));
  const ak = r.act?.k; e('crouch', cl(.50 + r.rail * .34 + r.tuck * .24 + (r.depth || 0) * .38 + (r.air ? .30 + r.air.grab * .2 : 0) + (ak === 'spin' ? .3 : ak === 'air' ? .35 : ak === 'float' ? -.1 : ak === 'nose' ? -.28 : 0) + Math.sin(time * 1.7) * .03 - (r.t < .7 ? -.4 : 0), 0, 1.04)); s.nose = r.vis?.nose || 0; s.grab = r.air ? r.air.grab : mix(s.grab, 0, cl(dt * 10)); s.pop = mode === 'menu' ? 1 : cl((r.t - .1) / 1.15); e('lead', cl(r.input * 1.1 - r.turn * .22, -1, 1), 7); e('twist', cl(r.turn * .38, -1, 1), 5); e('lean', cl(r.turn * .32, -1, 1)); e('tube', r.depth || 0, 4); e('air', r.air ? 1 : 0, 9); e('arms', cl(.14 + r.rail * .9 + (r.t < 1.6 ? .4 : 0) + (r.air ? .4 : 0) + (ak && ak !== 'drag' ? .45 : 0) - r.tuck * .5 - (r.depth || 0) * .3), 4); s.t = time; surfer.board.position.y = 0; surfer.board.rotation.z = 0; surfer.pose();
  const T = lightAt(r.u / LAND, r.b, 0) * r.H, ao = lightAt(r.u / LAND, r.b, 1), li = Math.exp(-T * .5); sun.intensity = mix(sun.intensity, 2.5 * mix(.10, 1, li), snap ? 1 : dt * 5); scene.environmentIntensity = mix(scene.environmentIntensity, mix(.8, 1.15, cl(ao * 1.2)), snap ? 1 : dt * 5);
  sun.position.copy(g.position).addScaledVector(spot.sun, 9); sun.target.position.copy(g.position); sun.target.updateMatrixWorld();
  water.u.uBoard.value.set(...r.pos, r.air ? cl(1 - r.airY) * .6 : 1); water.u.uBoardDir.value.copy(d);
}

/* ---------- cameras ---------- */
function floorAt(p, z) { const b = phase(p, ride.tube); let y = 0; for (let l = 10; l <= 14; l += .25) { sample(U(l), b, S); if (S[0] * ride.H >= z) { y = S[1] * ride.H * amp(p); break; } } return y; }
function shoot(dt) {
  const r = ride, H = r.H; let [x, y, z] = out ? [out.p, out.y, out.z] : r.pos, f = 62; const L1 = r.L, por = innerHeight > innerWidth, P = V3(), L = V3();
  if (out?.dry) {        // opens on the surfer and the dunes, then swings round behind to face the waves
    const k = ss(.9, 5.2, out.time), a = mix(por ? 2.5 : 2.25, .16, k), R = mix(por ? 4.9 : 4.3, por ? 4.5 : 3.8, k) - ss(0, 1, out.m) * .6, gy = Math.max(y, -.1); P.set(x + Math.sin(a) * R, Math.max(gy + mix(1.05, 1.95, k), .75), z + Math.cos(a) * R); L.set(x + mix(0, -.1, k), gy + mix(1.05, 1.0, k), z - mix(0, 3, k)); f = por ? 62 : 50; }
  else if (out) { const u = ss(.25, .95, out.under), bk = ss(.3, .9, -Math.cos(out.face)) * (1 - u), R = por ? 1.12 : 1; y = out.y + (surfer.g.position.y - out.y) * (1 - u); P.set(x + mix(.5, 1.5, u) + bk * .9, mix(Math.max(y, 0) + 1.25 + bk * .35, y - .10, u), z + mix(3.5, 2.8, u) * R + bk * 1.0); L.set(x + mix(0, -.1, u), mix(Math.max(y, 0) + .55, y + .22, u), z - mix(3.5, 1.4, u)); if (out.tumble) { P.y = Math.max(P.y, -out.floor + .5) + .35; L.y -= .75; } f = por ? 74 : 60; }
  else if (mode === 'menu') { const a = time * .10; const c = mix(cl(x, -3 * L1, 14 * L1), 2 * L1, .35); P.set(c + (por ? .8 : 2.2) * L1 + Math.sin(a) * 1.6 * L1, H * .95 + 1.5, H * 1.4 + 9 * L1 + 2.5); L.set(c - (por ? .6 : 1.8) * L1, H * (por ? .34 : .5), 0); f = por ? 58 : 44; }
  else if (view === 0) {
    const inside = ss(5.5 * L1, -.5 * L1, x) * (r.state === 'fall' ? .3 : 1) * (r.air ? 0 : 1); tubeMix = mix(tubeMix, inside, snap ? 1 : 1 - Math.exp(-dt * (r.air ? 9 : 3.2))); const k = tubeMix, hk = cl(.45 + H * .13, .6, 1), back = mix(por ? 5.2 : 4.7, por ? 3.0 : 2.5, k) * mix(1, hk, k), px = x - back, tilt = r.air ? .6 : 0;
    P.set(px, mix(y * .72 + 1.75 + tilt, y * .5 + 1.12, k), mix(z + (r.air ? 4.4 : por ? 2.1 : 2.7), mix(z, H * .34, .6) + .16, k)); if (k > .4) { P.z = Math.min(P.z, mix(9, H * .46, ss(.4, .8, k))); P.y = Math.min(P.y, mix(9, H * .47, ss(.4, .8, k))); }
    L.set(x + mix(por ? .9 : 3.2, por ? 2.6 : 4.4, k), mix(y * .82 + .75, y * .72 + .82, k), mix(z - .1, mix(z, H * .5, .5) + .1, k)); f = mix(por ? 74 : 62, por ? 88 : 78, k) + cl(Math.hypot(r.vx, r.vq) - 9, 0, 5) * 1.1;
  } else if (view === 3) { const k = ss(3 * L1, -3 * L1, x), a = cl(H / 3, .55, 1.6), ex = cl(x - 3 * L1, 0, 9 * L1); P.set(x + mix(1.2, 3.4, k) * a, H * .92 + 1.15, H * 1.15 + mix(8.6, 6.4, k) * a + (por ? 1.2 : 0) + ex * .35); P.z *= 1.85; P.y = H * 1.42 + 2.1; P.x -= ex * .25; L.set(x - ex * (por ? .22 : .34) - mix(por ? .5 : 1.1, por ? .2 : .8, k) * a, mix(H * .44, y + .5, .35) - (por ? .25 * a : 0), z * .3); f = por ? 35 : 25.5;
  } else if (view === 1) { P.set(x + 6.2, 1.15 + y * .22, Math.max(z + 3.2, H * 1.0)); L.set(x - .9, y * .75 + .7, z - .35); f = por ? 74 : 56; }
  else { P.set(x - 4.5, H + 6.5, z + 9); L.set(x + 3, y * .6, z - .5); f = por ? 72 : 54; }
  if (r.air) { P.y += .5; } if (!out) P.y = Math.max(P.y, floorAt(P.x, P.z) + .42);
  const a = snap ? 1 : 1 - Math.exp(-dt * (mode === 'menu' ? 3 : out ? 13 : 7.5)); camP.lerp(P, a); camL.lerp(L, snap ? 1 : 1 - Math.exp(-dt * (out ? 14 : 9))); shake = Math.max(0, shake - dt * 1.6); const q = shake * .16 + (out ? out.turb * .035 : 0) + tubeMix * .012 * (view === 0 && mode === 'ride' ? 1 : 0);
  cam.position.copy(camP).add(V3(rnd(-q, q), rnd(-q, q), rnd(-q, q))); cam.lookAt(camL); if (mode === 'ride' && view === 0) cam.rotateZ(cl(r.turn * .022, -.08, .08)); cam.fov = snap ? f : mix(cam.fov, f, 1 - Math.exp(-dt * 4)); cam.updateProjectionMatrix(); snap = false; document.body.classList.toggle('dk', view === 0 && tubeMix > .35 || cam.position.y < 0);
}

/* ---------- flow ---------- */
function newRide() {
  if (spot?.kite) return newKite(); if (kt) { kt = null; ks.show(false); $('hud').dataset.kite = 0; } surfer.full.value = spotName === 'storm' ? 1 : 0;
  ride = new Ride(); out = null; wash = 0; sc = Math.sqrt(ride.hs); tubeMix = 0; spray.clear(); trail.pts = []; snap = true; under = 0;
  ride.onTrick = (n, p, big, c) => { if (mode !== 'ride') return; const e = $('trick'); e.innerHTML = ''; const a = document.createElement('b'), b = document.createElement('span'); a.textContent = n; b.textContent = `+${p}` + (c > 1 ? `  ·  רצף ${c}` : ''); e.append(a, b); e.className = ''; void e.offsetWidth; e.className = big ? 'show big' : 'show'; sound.chime(big); };
  ride.onSpit = () => mode === 'ride' && spit(); ride.onAir = () => { if (mode === 'ride') sound.burst(.5, 2400, .4); boom(34); }; ride.onLand = () => { boom(34); shake = .5; if (mode === 'ride') sound.burst(.8, 700, .5); };
  ride.onFall = () => { boom(80); if (mode !== 'ride') return; shake = 1; wet = 1; sound.burst(1.3, 500, 1.6); navigator.vibrate?.(120); }; ride.onDone = () => { };
}
function setSize(h) { if (spot.kite) return setWind(h); $('tag').textContent = 'אתה מחליט מתי לחתור, מתי לצלול ואיזה גל לתפוס. והשונית רדודה.'; $('scl').textContent = 'ניקוד הגל'; $('szl').firstElementChild.textContent = 'גובה הגל'; $('szl').lastElementChild.textContent = 'מטר'; $('sz').min = .8; $('sz').max = 6; $('sz').step = .2; $('sz').setAttribute('aria-label', 'גובה הגל במטרים'); $('go').textContent = 'לתפוס גל'; size = cl(h, .8, 6); store.set('size.' + spotName, size); setWave(size, spot.hol, Math.max(1.0, spot.dep * size), spot.reef); water.size(spot); $('szv').textContent = size.toFixed(1); $('sz').value = size; $('best').textContent = best() ? `השיא שלך כאן: ${best().toFixed(2)} מתוך 20` : spot.note; }
const best = () => store.get('best.' + spotName, 0);
async function setSpot(n) {
  spotName = n; store.set('spot', n); spot = await sky.load(n); document.body.classList.toggle('kt', !!spot.kite); if (spot.kite && !ks) ks = new KiteScene({ scene, cam, surfer, spray, sun, water, sound, foam: trail.u.t.value, detail }); size = spot.kite ? spot.H : store.get('size.' + n, spot.H); setWave(size, spot.hol, Math.max(1.0, spot.dep * size), spot.reef); water.setSpot(spot); setSize(size); scene.environment = sky.env.texture; post.fin.uniforms.expo.value = spot.expo; shore.mesh.visible = !!spot.shore; if (ks) { ks.wc.value.copy(spot.amb).multiplyScalar(.78).add(spot.sunCol.clone().multiplyScalar(.16)); ks.ru.uC.value.copy(spot.hor).multiplyScalar(1.15); ks.gear.u.uSunD.value.copy(spot.sun); ks.gear.u.uSunK.value.copy(spot.sunCol); ks.gear.lu.uA.value.copy(spot.amb).add(spot.sunCol.clone().multiplyScalar(.16)); }
  const pk = Math.max(spot.sunCol.r, 1); sun.color.copy(spot.sunCol).multiplyScalar(1 / pk); if (spot.disc || n === 'gold') sun.color.multiplyScalar(1.25); else sun.color.multiplyScalar(.5); sun.intensity = 2.5; spray.u.uAmb.value.copy(spot.amb); trail.u.c.value.copy(spot.amb).multiplyScalar(.75).add(spot.sunCol.clone().multiplyScalar(.17)); document.body.dataset.sky = n === 'glass' ? 'light' : ''; document.querySelectorAll('#spots button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === n));
}
function show(m) { mode = m; document.body.dataset.mode = m; $('menu').hidden = m !== 'menu'; $('hud').hidden = m !== 'ride'; $('hud').dataset.out = out ? 1 : 0; $('b-dive').textContent = 'צלילה'; $('b-air').textContent = out ? 'חתור' : 'אייר'; if (!out) { $('b-trick').textContent = 'תרגיל'; $('b-trick').style.opacity = 1; } $('hud').dataset.run = 0; $('card').hidden = m !== 'result'; stick.on = false; knob(); }
function menu() { setSize(+$('sz').value); newRide(); show('menu'); }
function hint(t, ms) { const h = $('hint'); h.textContent = t; h.className = 'on'; clearTimeout(hint.t); hint.t = setTimeout(() => h.className = '', ms); }
function say(t, sub) { const e = $('trick'), b = document.createElement('b'), c = document.createElement('span'); b.textContent = t; c.textContent = sub || ''; e.replaceChildren(b, c); e.className = ''; void e.offsetWidth; e.className = 'show'; }
const rideHint = () => { if (store.get('hint3', 0) > 1) return; store.set('hint3', store.get('hint3', 0) + 1); hint(view === 3 ? 'למעלה מטפס, למטה יורד. אחורה נכנס לחבית, קדימה מאיץ. באוויר: צדדים לסיבוב, למעלה או למטה לסלטה, והחזקת ״אייר״ לגראב.' : 'שמאלה מטפס, ימינה יורד. למטה נכנס לחבית, למעלה מאיץ. באוויר: צדדים לסיבוב, למעלה או למטה לסלטה, והחזקת ״אייר״ לגראב.', 6500); };
// ---------- kite session
const kbest = () => store.get('best.kite', { p: 0, h: 0 });
function setWind(kn) { $('tag').textContent = 'סערה, רוח מהצד ועפיפון תשעה מטר. טוענים, משחררים ועפים.'; $('scl').textContent = 'נקודות'; if (kn < 12) kn = store.get('wind', 32); size = spot.H; kn = cl(Math.round(kn), 18, 45); store.set('wind', kn); K.wind = kn / 32; K.H = .75 + (kn - 18) / 27 * 2.05; const s = $('sz'); s.min = 18; s.max = 45; s.step = 1; s.value = kn; s.setAttribute('aria-label', 'עוצמת הרוח בקשרים'); $('szl').firstElementChild.textContent = 'רוח'; $('szl').lastElementChild.textContent = 'קשר'; $('szv').textContent = kn; $('go').textContent = 'להרים עפיפון'; water.size(spot); const b = kbest(); $('best').textContent = b.p ? `השיא שלך: ${b.p.toLocaleString('he')} נק׳  ·  הקפיצה הגבוהה ${b.h.toFixed(1)} מ׳` : spot.note; }
function newKite(live) {
  ride ||= new Ride(); out = null; wash = 0; under = 0; sc = 1; tubeMix = 0; trail.pts = []; wet = 0; hurt = 0; sting = 0; surfer.cut.value = 0; const o = ride; o.onTrick = o.onSpit = o.onAir = o.onLand = o.onFall = null; Object.assign(surfer.s, { prone: 0, duck: 0, run: 0, sit: 0, swim: 0, reach: 0, pop: 1 });
  kt = new Kiter(+$('sz').value); kt.live = !!live; if (!live) { Object.assign(kt, { state: 'ride', st: 2, vz: -9, Z: -150, a: -.8, sm: -1 }); } ks.show(true); ks.start(kt); ks.snap2 = undefined; snap = true; $('hud').dataset.kite = live ? 1 : 0; const k = kt;
  k.onUp = () => { ks.burst(30, .7); if (live) { sound.burst(.6, 900, .5); tip('kite2', touch ? 'גרור הצידה כדי לכוון את העפיפון ולהחליף כיוון. למטה חורק ומעמיס, למעלה פותח ומאיץ. החזק ״קפיצה״ לטעינה ושחרר.' : 'חצים לצדדים מכוונים את העפיפון, למטה מעמיס, למעלה מאיץ. החזק רווח לטעינה ושחרר לקפיצה.', 7500); } };
  k.onJump = kick => { ks.burst(46); if (!live) return; sound.burst(.8, 1800, .6); if (kick > 1.2) hint('גל בדיוק בזמן, בעיטה גבוהה', 1600); else tip('kite3', touch ? 'באוויר: צדדים לסלטה, ״גראב״ לתפוס את הבורד, ״לופ״ לסיבוב העפיפון. שחרר הכול לפני הנחיתה.' : 'באוויר: חצים לצדדים לסלטה, X לגראב (עם למטה: בורד אוף), Z ללופ. שחרר לפני הנחיתה.', 5200); };
  k.onLand = T => { ks.burst(T.clean ? 40 : 90, 1 + cl(T.top / 14)); ks.shake = .35 + cl(T.top / 14) * .6; if (!live) return; sound.burst(.9, 650, .6); navigator.vibrate?.(40); if (T.top < 1) return; const e = $('trick'), a = document.createElement('b'), b = document.createElement('span'); a.textContent = T.name; b.textContent = `${T.top.toFixed(1)} מ׳  ·  ${T.hang.toFixed(1)} שנ׳  ·  +${T.pts}${T.clean ? '' : '  ·  נחיתה רועדת'}`; e.replaceChildren(a, b); e.className = ''; void e.offsetWidth; e.className = T.pts > 700 ? 'show big' : 'show'; sound.chime(T.pts > 700); };
  k.onLoop = () => { if (live) sound.burst(1, 380, 1.3); };
  k.onFall = w => { ks.burst(110, 1.3); ks.shake = 1; if (!live) return; wet = 1; wash = .8; sound.burst(1.3, 500, 1.5); navigator.vibrate?.(130); say({ loop: 'הלופ לא נסגר', off: 'הבורד לא חזר לרגליים', rot: 'נחיתה על הצד', hard: 'נחיתה חזקה מדי', yank: 'העפיפון עקר אותך' }[w] || 'נפילה'); };
  k.onWait = () => { if (live) hint(k.down ? 'העפיפון במים. גרור הצידה והחזק עד שהוא עולה.' : 'גרור הצידה: העפיפון צולל ומושך אותך לעמידה.', 4200); }; k.onLaunch = () => { if (live) sound.burst(.7, 1300, .9); };
  if (live) hint(touch ? 'אתה במים והעפיפון מעליך. גרור הצידה כדי להצליל אותו ולעלות על הבורד.' : 'אתה במים והעפיפון מעליך. החזק חץ שמאלה או ימינה כדי להצליל אותו ולעלות על הבורד.', 6000);
}
function kiteResult() {
  const k = kt, b = kbest(), rec = k.points > b.p, hi = k.best > b.h; if (rec || hi) store.set('best.kite', { p: Math.max(b.p, k.points), h: Math.max(b.h, k.best) }); $('cTitle').textContent = 'הסשן נגמר'; $('cScore').textContent = k.points.toLocaleString('he'); const top = [...k.tricks].filter(t => t.top >= 1).sort((a, c) => c.pts - a.pts).slice(0, 4), li = [['הקפיצה הגבוהה', k.best.toFixed(1) + ' מ׳'], ...top.map(t => [t.name, '+' + t.pts])];
  $('cList').replaceChildren(...li.map(([a, c]) => { const l = document.createElement('li'), x = document.createElement('span'), y = document.createElement('b'); x.textContent = a; y.textContent = c; l.append(x, y); return l; })); $('cWaves').replaceChildren(); $('cTotal').textContent = rec && hi ? 'שיא נקודות ושיא גובה!' : rec ? 'שיא נקודות חדש!' : hi ? 'שיא גובה חדש!' : `השיא: ${b.p.toLocaleString('he')} נק׳, ${b.h.toFixed(1)} מ׳`; $('next').textContent = 'סשן חדש'; $('next').onclick = startHeat; show('result'); $('next').focus({ preventScroll: true });
}
function kiteTick(dt) {
  const k = kt, live = k.live && mode === 'ride', auto = !live || globalThis.__bot; let [ix, iy] = raw(), jump = sprinting(), grab = !!(held.trick || keys.KeyX || keys.KeyE); if (auto) [ix, iy, jump, grab] = mode === 'result' ? [0, 0, false, false] : pilot(k); if (!live && mode !== 'result') k.left = 99;
  const slow = live && k.state === 'air' ? mix(1, .74, ss(1.2, 5, k.h)) : 1, d = dt * slow; let left = d; while (left > 1e-5) { const h = Math.min(left, 1 / 60); K.t += h; k.step(h, ix, iy, jump, grab); left -= h; }
  const u = water.u; u.uKT.value = K.t; u.uX.value = k.X; u.uFlow.value = k.Z; u.uT.value = time; u.uBrk.value = 2000; u.uRise.value = 0; u.uFade.value = 1; u.uTube.value = 9; u.uShore.value = -k.Z; u.uOut.value = 0; u.uSink.value = sink = 0;
  const ax = ks.place(d, time, ix); ks.emit(d); ks.wakeStep(d); spray.step(d, k.vx, .4, 7 + 8 * K.wind, k.vz); ks.shoot(dt, mode === 'menu' ? 0 : kview, innerHeight > innerWidth, time, mode === 'menu'); const fl = ks.weather(dt, true); sky.mesh.position.copy(cam.position);
  const g = surfer.g, hw = cl(1 - k.h / 3); sun.intensity = 2.5; scene.environmentIntensity = 1 + fl * .8; sun.position.copy(g.position).addScaledVector(spot.sun, 9); sun.target.position.copy(g.position); sun.target.updateMatrixWorld(); u.uBoard.value.set(0, k.y - Math.max(0, k.h), 0, hw * (k.state === 'fall' ? 0 : 1)); u.uBoardDir.value.copy(ax);
  shore.u.uMan.value.z = 0; shore.mesh.visible = sky.mesh.visible = spray.mesh.visible = true; bed.mesh.visible = trail.mesh.visible = false; scene.fog.density = 0; scene.background = null; document.body.classList.toggle('dk', true); wet = Math.max(0, wet - dt * .3); const rain = ks.ru.uA.value; if (live) wet = Math.max(wet, .05 * rain);
  const f = post.fin.uniforms; f.wet.value = mode === 'menu' ? 0 : wet; f.under.value = 0; f.time.value = time; f.wash.value = mode === 'ride' ? wash : 0; f.sink.value = 0; f.hurt.value = 0; f.expo.value = spot.expo * (1 + fl * .55);
  if (!live) { if (mode === 'menu') sound.set?.({ near: .1, rail: 0, tube: 0, speed: .2, under: 0 }); return; }
  const sp = Math.hypot(k.vx, k.vz); $('scr').textContent = k.points.toLocaleString('he'); $('spd').textContent = Math.round(sp * 3.6); const s0 = Math.ceil(k.left); $('sess').textContent = `${Math.floor(s0 / 60)}:${String(s0 % 60).padStart(2, '0')}`; const hi = k.state === 'air' && k.h > .8; $('alt').className = hi ? 'on' : ''; if (hi) { $('altV').textContent = (k.y - k.y0).toFixed(1); $('hint').className = ''; } $('best2').textContent = k.best.toFixed(1); $('b-air').style.setProperty('--load', k.jh ? k.load : 0); $('b-air').classList.toggle('hot', !!k.jh && k.load > .97 && k.over < .45); const c = k.cue; if (c) $('dive').textContent = c; $('dive').className = c ? 'on' : '';
  sound.set({ near: .12 + .5 * k.foam, rail: k.state === 'ride' ? cl(Math.max(0, k.edge) * 1.6 + k.turn) * cl(sp / 9) : 0, tube: 0, speed: cl(.35 + .35 * K.wind + .25 * k.pull * .4 + (k.state === 'air' ? .15 : 0)), under: 0, gale: K.wind }); if (k.done && k.state !== 'fall' || k.done && k.st > 1.2) kiteResult();
}
function takeoff() { const w = wash; newRide(); wash = w; ride.points += carry; carry = 0; show('ride'); rideHint(); sess(); }
// the wave the player chose, exactly where it picked them up
function caught() {
  const t = out.take, r0 = ride, C = camP.clone(), D = camL.clone(); newRide(); const r = ride; snap = false; camP.copy(C); camL.copy(D); r.x = r0.x - t.brk; r.flow = r0.flow; r.p = cl(t.p, 1.5 * r.L, 15 * r.L); r.tube = r0.tube;
  const b = phase(r.p, r.tube); for (let l = 14; l > 5; l -= .1) { sample(U(l), b, S); if (S[0] * r.H <= t.z) break; } r.q = cl(-S[2] * r.H, r.H * .5, r.H * .95); r.derive(); surfer.board.position.set(0, 0, 0); surfer.board.rotation.set(0, 0, 0); surfer.s.sit = surfer.s.swim = surfer.s.reach = 0; surfer.leash.visible = true;
  r.points += carry; carry = 0; show('ride'); rideHint(); sess(); sound.burst(.8, 1100, .7);
}
function sess() { $('sess').textContent = `גל ${Math.min(heat.length + 1, 3)} מתוך 3` + (hurt ? `  ·  פציעות ${hurt}/3` : ''); }
function toSea(from) {
  if (!from) newRide(); out = new Sea(ride, from); const o = out; o.hurt = hurt; under = 0; trail.pts = []; snap = true; Object.assign(pose, { sit: 0, tread: 0, swim: from?.tumble ? 1 : 0, reach: 0, kick: 0, tilt: 0 });
  o.onStep = sh => sound.burst(sh > 0 ? .28 : .10, sh > 0 ? 1500 : 500, sh > 0 ? .28 : .09);
  o.onMount = () => { for (let i = 0; i < 40; i++) spray.add(o.p + rnd(-.5, .5), .05, o.z - rnd(-.4, 1), rnd(-2.4, 2.4), rnd(1, 4), rnd(-2.5, 2), rnd(.05, .22), 1.6, rnd(.4, .9), .8, 2, .9, .75, .7); sound.burst(.7, 800, .5); };
  o.onPaddle = () => tip('sea', touch ? 'אתה מחליט: גרור לכיוון כדי לחתור, ״חתור״ למהירות, ״צלילה״ כשהקצף מגיע.' : 'אתה מחליט: חצים לחתירה, רווח למהירות, Z לצלילה כשהקצף מגיע, X לעזוב את הגלשן.', 6500);
  o.onTumble = () => { shake = 1; wet = 1; sound.burst(1.3, 500, 1.4); navigator.vibrate?.(90); if (o.time > .2) say('הגל לקח אותך'); };
  o.onUp = () => { if (!o.board.on) hint(o.board.tied ? 'עלית לאוויר. הגלשן על הליש: ״גלשן״ כדי לעלות, או שחה חופשי.' : 'עלית לאוויר. אפשר לשחות חופשי או לחזור לגלשן.', 4200); };
  o.onDrop = () => sound.burst(.35, 900, .4); o.onGrab = () => { sound.burst(.35, 700, .4); };
  o.onUnder = c => { sound.burst(1.1, 320, 1.6); if (c) say('צלילה נקייה'); };
  o.onBody = t => { if (t < .8) return; const p = Math.round(70 * t); carry = Math.min(400, carry + p); say('בודי סרף', `${t.toFixed(1)} שנ׳  ·  +${p} לגל הבא`); sound.chime(false); };
  o.onReef = n => { hurt = Math.min(3, hurt + n); o.hurt = hurt; sting = 1; shake = 1.2; sound.burst(1.2, 180, .5); navigator.vibrate?.([140, 60, 140]); say(n > 1 ? 'נחבטת בשונית!' : 'נחתכת מהשונית', hurt > 2 ? 'אי אפשר להמשיך ככה' : 'החתירה נחלשה'); sess(); if (hurt > 2) setTimeout(() => { if (out === o && mode === 'ride') result('השונית ניצחה הפעם'); }, 2600); };
  sess();
}
const tip = (k, t, ms) => { const n = store.get('tip.' + k, 0); if (n > 2) return; store.set('tip.' + k, n + 1); hint(t, ms); };
function go(paddle = true) { sound.start(); if (paddle === true) toSea(); else newRide(); show('ride'); if (!out) rideHint(); }
function startHeat() { if (spot.kite) { sound.start(); newKite(true); show('ride'); $('b-air').textContent = 'קפיצה'; $('b-trick').textContent = 'גראב'; $('b-dive').textContent = 'לופ'; return; } heat = []; hurt = 0; carry = 0; go(true); }
// a wave is over: note the score and stay in the water
function endWave() {
  const r = ride, wv = { s: r.score, tricks: r.tricks, tube: Math.max(r.tubeBest, r.tubeT), fell: r.state === 'fall' }; heat.push(wv); const why = r.state === 'fall' ? { lip: 'הליפ תפס אותך', foam: 'הקצף בלע אותך', land: 'נחיתה לא נקייה' }[r.why] || 'נפילה' : r.state === 'dive' ? 'צללת החוצה מהגל' : 'רכבת עד הסוף';
  const z = cl(r.pos[2], 0, r.H * 1.5), hard = r.state === 'fall' ? cl(.55 + (r.why === 'lip' ? .55 : r.why === 'land' ? .1 : .4), .5, 1.2) : 0; wash = .95; toSea(hard ? { p: r.p, z, tumble: 1, power: hard } : { p: r.p, z: -.9 * r.H - 1.2 }); show('ride'); say(why, `גל ${heat.length}: ${wv.s.toFixed(1)}`); const o = out;
  if (heat.length >= 3) setTimeout(() => { if (out === o && mode === 'ride') result(); }, 3200); else if (!hard) hint('חתור בחזרה ללוקיישן ובחר את הגל הבא.', 3600);
}
function result(title) {
  const top2 = heat.map(h => h.s).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0), rec = heat.length && top2 > best(); if (rec) store.set('best.' + spotName, top2);
  $('cTitle').textContent = title || 'המקצה נגמר'; $('cScore').textContent = top2.toFixed(1); const top = {}, tube = Math.max(0, ...heat.map(h => h.tube)); for (const t of heat.flatMap(h => h.tricks)) (top[t.name] ||= [0, 0], top[t.name][0]++, top[t.name][1] += t.pts);
  const li = Object.entries(top).sort((a, b) => b[1][1] - a[1][1]).slice(0, 4).map(([n, v]) => [n + (v[0] > 1 ? ` ×${v[0]}` : ''), '+' + v[1]]); if (tube > .7) li.unshift(['הכי ארוך בתוך החבית', tube.toFixed(1) + ' שנ׳']); if (!li.length) li.push(['אף תרגיל לא נספר', 'נסה לפנות חזק ליד הליפ']);
  $('cList').replaceChildren(...li.map(([a, b]) => { const l = document.createElement('li'), x = document.createElement('span'), y = document.createElement('b'); x.textContent = a; y.textContent = b; l.append(x, y); return l; }));
  $('cWaves').replaceChildren(...[0, 1, 2].map(i => { const e = document.createElement('i'); e.textContent = heat[i] ? heat[i].s.toFixed(1) : '·'; if (heat[i]) e.className = 'on'; return e; }));
  $('cTotal').textContent = `שני הגלים הטובים, מתוך 20${rec ? '. שיא חדש!' : ''}`; $('next').textContent = 'מקצה חדש'; $('next').onclick = startHeat; show('result'); $('next').focus({ preventScroll: true });
}
function cycle() { if (mode !== 'ride') return; if (kt) { kview = (kview + 1) % 4; store.set('kview', kview); ks.snap2 = undefined; $('cam').setAttribute('aria-label', 'מצלמה: ' + ['מאחור', 'מהמים', 'מהחוטים', 'מהחוף'][kview]); return; } view = { 3: 0, 0: 1, 1: 2, 2: 3 }[view]; store.set('view', view); snap = true; $('cam').setAttribute('aria-label', 'מצלמה: ' + ['מאחור', 'מהמים', 'מהאוויר', 'מהערוץ'][view]); }
function pause() { if (mode !== 'ride') return; paused = !paused; $('paused').hidden = !paused; if (sound.c) paused ? sound.c.suspend() : sound.c.resume(); }
function mute() { sound.on = !sound.on; $('snd').setAttribute('aria-pressed', !sound.on); $('snd').querySelector('path').setAttribute('d', sound.on ? 'M4 9v6h4l5 4V5L8 9zM16 8a6 6 0 010 8M18.5 5.5a9.5 9.5 0 010 13' : 'M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6'); }

function resize() { const d = Math.min(devicePixelRatio || 1, touch ? 1.6 : 1.75) * scale; renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false); renderer.domElement.width = innerWidth * d; renderer.domElement.height = innerHeight * d; renderer.setSize(Math.round(innerWidth * d), Math.round(innerHeight * d), false); post.size(innerWidth, innerHeight, d); refl.setSize(Math.round(innerWidth * d * .6), Math.round(innerHeight * d * .6)); water.u.uRes.value.set(Math.round(innerWidth * d), Math.round(innerHeight * d)); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }

/* ---------- loop ---------- */
function tick(dt) {
  time += dt; wash = Math.max(0, wash - dt * 1.1); if (kt) return kiteTick(dt);
  if (out && mode === 'ride') {
    const o = out, [ix, iy] = raw(); let left = dt; while (left > 1e-5 && !o.done) { const h = Math.min(left, 1 / 60); o.step(h, ix, iy, sprinting(), diving()); left -= h; } wash = Math.max(wash, o.wash); if (o.done) caught(); else {
      const e = o.eta, m = o.mean, open = m > .12 && m < .86, cue = o.dry || o.tumble || o.hit ? '' : m > .86 && e < 1.1 && e > -.2 && !diving() ? 'צלול עכשיו' : open && o.z > 0 && e < 2.4 && e > -.3 && !o.glide ? 'חתור לחוף!' : ''; if (cue) $('dive').textContent = cue; $('dive').className = cue ? 'on' : '';
      const t = o.board.on ? 'לעזוב' : 'גלשן'; if ($('b-trick').textContent !== t) $('b-trick').textContent = t; $('b-trick').style.opacity = o.board.on || o.far < 2.8 ? 1 : .45; if (!o.dry && o.sh > 38 && open && !o.told) { o.told = 1; tip('line', touch ? 'הגעת לליין־אפ. כשגל מתקרב גרור למטה, לכיוון החוף, והחזק ״חתור״ כדי לתפוס אותו.' : 'הגעת לליין־אפ. כשגל מתקרב החזק חץ למטה ורווח כדי לתפוס אותו.', 6500); } } }
  const r = ride, slow = mode === 'menu' ? .55 : out ? 1 : r.air ? .66 : r.state === 'fall' ? .6 : 1, d = dt * slow, [st, pu] = mode === 'menu' ? autopilot(r) : r.t < .9 ? [0, 0] : (globalThis.__bot ? autopilot(r) : input());
  if (mode === 'ride') { r.stickAir = raw(); r.hold = !!(held.air || keys.Space); }
  const n = out ? 0 : Math.max(1, Math.ceil(d / .012)); for (let i = 0; i < n; i++) r.step(d / n, st, pu);
  const u = water.u; u.uTube.value = r.tube; u.uX.value = r.x; u.uFlow.value = r.flow; u.uT.value = time; u.uBrk.value = W.brk; u.uRise.value = W.rise; u.uFade.value = r.state === 'done' ? cl(1 - (resultT) * .12, .5) : 1; const sh = u.uShore.value = out ? Math.max(1.5, out.shore) : spot.shore ? spot.shore - 14 * cl(r.t / 55) : 0; u.uOut.value = out ? 1 : 0; if (out) { $('b-dive').style.setProperty('--air', out.air); $('hud').dataset.run = out.dry ? 1 : 0; }
  place(d); emit(d); spray.step(d, r.vp, -5.5); trail.step(d, r, r.state === 'ride' && !r.air && !out); shoot(dt); sky.mesh.position.copy(cam.position);
  sink = cam.position.y < (out ? surfaceY(cam.position.x, cam.position.z, r.tube, r.H) : -9) - .04 ? 1 : 0; u.uSink.value = sink; bed.mesh.visible = !!sink; sky.mesh.visible = !sink; spray.mesh.visible = trail.mesh.visible = !sink; shore.mesh.visible = !sink && sh > 1; scene.fog.density = sink ? .085 : 0; scene.fog.color.copy(u.uFog.value).multiplyScalar(.75); scene.background = sink ? scene.fog.color : null; if (sink) bed.u.uC.value.set(cam.position.x, cam.position.z - 12);
  if (!out && r.state === 'dive') { under = ss(.35, .7, r.fallT); wet = 1; } if (!out && r.state === 'fall') under = ss(.45, .8, r.fallT) * (1 - ss(1.9, 2.5, r.fallT) * .25) * (view === 0 ? 1 : .0); wet = Math.max(0, wet - dt * .32); if (r.depth > .7) wet = Math.max(wet, .12);
  const f = post.fin.uniforms; f.wet.value = mode === 'menu' ? 0 : wet; f.under.value = mode === 'ride' || mode === 'result' ? under : 0; f.time.value = time; f.wash.value = mode === 'ride' ? wash : 0; f.sink.value = sink; sting = Math.max(0, sting - dt * .22); f.hurt.value = mode === 'menu' ? 0 : Math.max(sting * .9, hurt * .10); surfer.cut.value = mode === 'menu' ? 0 : mix(surfer.cut.value, hurt / 3, Math.min(1, dt * 4));
  if (mode === 'ride' && out) sound.set({ near: Math.max(out.turb, (1 - cl(Math.abs(out.eta) / 5)) * (.45 + .55 * out.broken)), rail: 0, tube: 0, speed: .1, under: sink });
  else if (mode === 'ride') { $('dep').textContent = r.depthM.toFixed(1); const sp = Math.hypot(r.vx, r.vq); $('spd').textContent = Math.round(sp * 3.6); $('scr').textContent = r.score.toFixed(1); const tb = r.tubeT > .3; $('tube').className = tb ? 'on' : ''; if (tb) $('hint').className = ''; if (tb) $('tubeT').textContent = r.tubeT.toFixed(1); sound.set({ near: 1 - cl(r.p / 24 / r.L), rail: r.rail, tube: r.depth || 0, speed: cl(sp / 14 / Math.max(r.rs, .6)), under: r.state === 'fall' && r.fallT > .4 }); $('dep').parentNode.className = r.depthM < 1.25 ? 'red' : ''; if (r.state !== 'ride') { resultT += dt; if (resultT > (r.state === 'fall' ? .85 : .75)) { resultT = 0; endWave(); } } else resultT = 0; }
  else if (mode === 'menu' && (r.state !== 'ride')) { resultT += dt; if (resultT > 1.2) { resultT = 0; newRide(); } }
}
const mM = new THREE.Matrix4(), mR = new THREE.Matrix4(), black = new THREE.Color(0);
function reflect() {
  const g = surfer.g; if (!g.visible || sink) { water.u.uBoard.value.w = 0; } const n = out || kt ? V3(0, 1, 0) : V3(...ride.n), c = g.position, d = 2 * (n.dot(c) - .03 - (kt ? Math.max(0, kt.h) : 0));
  mR.set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, d * n.x, -2 * n.y * n.x, 1 - 2 * n.y * n.y, -2 * n.y * n.z, d * n.y, -2 * n.z * n.x, -2 * n.z * n.y, 1 - 2 * n.z * n.z, d * n.z, 0, 0, 0, 1);
  g.updateMatrix(); mM.copy(g.matrix); g.matrixAutoUpdate = false; g.matrix.premultiply(mR); g.updateMatrixWorld(true); cam.layers.set(1); const sh = renderer.shadowMap, bg = scene.background; sh.autoUpdate = false; scene.background = null; renderer.autoClear = true; renderer.setRenderTarget(refl); renderer.render(scene, cam);
  sh.autoUpdate = true; scene.background = bg; cam.layers.set(0); g.matrixAutoUpdate = true; g.updateMatrixWorld(true);
}
let last = 0; function frame(t) {
  requestAnimationFrame(frame); const raw = t - last; last = t; if (paused) return; const dt = Math.min(raw / 1000, .05); if (dt <= 0) return; tick(dt); reflect(); post.render(scene, cam);
  ema = mix(ema, Math.min(raw, 80), .04); if (time > 3 && (frame.c = (frame.c || 0) + 1) > 70) { if (ema > 21 && scale > .5) { scale = Math.max(.5, scale * .87); resize(); frame.c = 0; } else if (ema < 13 && scale < 1) { scale = Math.min(1, scale * 1.08); resize(); frame.c = 0; } }
}
async function boot() {
  const bar = $('bar'); let done = 0; const total = 10, inc = v => { done++; bar.style.transform = `scaleX(${done / total})`; return v; }, tx = async (f, rep, srgb) => { const t = await loader.loadAsync('img/' + f); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return inc(t); };
  sky = new Sky(renderer, loader); const [w, f, p, bd, ca, sa, co, hu] = await Promise.all([tx('water.webp', 1), tx('foam.webp', 1), tx('spray.png'), tx('seabed.webp', 1), tx('caustic.webp', 1), tx('sand.webp', 1), tx('coral.webp', 1), tx('human.webp')]); try { await document.fonts.load('700 70px Karantina', 'HAVIT'); } catch { } inc();
  water = new Water(sky, { water: w, foam: f, bed: bd, caustic: ca }, detail); bed = new Bed(water, { bed: bd, caustic: ca }); shore = new Shore(water, { sand: sa, coral: co }); refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); water.u.tRefl.value = refl.texture; scene.fog = new THREE.FogExp2(0, 0); renderer.setClearColor(0, 0); spray = new Spray(p, sky, detail ? 3000 : 1600); surfer = new Surfer(hu); surfer.g.traverse(o => o.layers.enable(1)); trail = new Trail(f); post = new Post(renderer); inc();
  sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.castShadow = true; sun.layers.enable(1); sun.shadow.mapSize.set(1024, 1024); const c = sun.shadow.camera; c.left = c.bottom = -1.5; c.right = c.top = 1.5; c.near = 1; c.far = 18; sun.shadow.normalBias = .02; sun.shadow.bias = -.0006;
  scene.add(sky.mesh, water.mesh, bed.mesh, shore.mesh, trail.mesh, spray.mesh, surfer.g, sun, sun.target); $('spots').innerHTML = Object.entries(SPOTS).map(([k, v]) => `<button data-s="${k}">${v.name}</button>`).join(''); $('spots').onclick = async e => { const b = e.target.closest('button'); if (!b) return; await setSpot(b.dataset.s); newRide(); };
  await setSpot(Q.get('spot') || spotName); inc(); resize(); addEventListener('resize', resize); $('go').onclick = startHeat; $('sz').oninput = e => { setSize(+e.target.value); newRide(); }; $('skip').onclick = () => { if (out && heat.length < 3 && hurt < 3) { wash = 1; takeoff(); } }; $('home').onclick = menu; $('cam').onclick = cycle; $('stop').onclick = pause; $('resume').onclick = pause; $('quit').onclick = () => { pause(); menu(); }; $('snd').onclick = mute; menu();
  globalThis.__g = { tick: d => tick(d), reflect, water, surfer, get out() { return out; }, toSea, endWave, W, spray, get hurt() { return hurt; }, set hurt(v) { hurt = v; }, get heat() { return heat; }, setSize, setSpot, get kt() { return kt; }, get ks() { return ks; }, K, startHeat, set kview(v) { kview = v; ks.snap2 = undefined; }, takeoff, newRide, post, scene, cam, get ride() { return ride; }, set view(v) { view = v; snap = true; }, go, result, show, get wet() { return wet; }, renderer }; if (Q.has('hold')) { document.title = 'ready'; return; } requestAnimationFrame(t => { last = t; frame(t); });
}
boot().catch(e => { console.error(e); $('load').textContent = 'לא הצלחתי להפעיל תלת־ממד בדפדפן הזה. נסה דפדפן עדכני עם האצת חומרה.'; });
