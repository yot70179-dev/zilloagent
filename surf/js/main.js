import * as THREE from '../lib/three.module.min.js';
import { Sky, SPOTS } from './sky.js';
import { Water } from './water.js';
import { Post } from './post.js';
import { Surfer } from './surfer.js';
import { Spray } from './spray.js';
import { Sound } from './audio.js';
import { Ride, autopilot } from './ride.js';
import { PaddleOut } from './paddle.js';
import { Bed, Shore } from './world.js';
import { phase, amp, sample, setWave, surfaceY, U, NU, NB, LAND } from './wave.js';

const $ = i => document.getElementById(i), cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const Q = new URLSearchParams(location.search), touch = matchMedia('(pointer:coarse)').matches, detail = Q.has('low') ? 0 : touch ? 0 : 1;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('havit.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('havit.' + k, JSON.stringify(v)); } catch { } } };
const V3 = (...a) => new THREE.Vector3(...a);

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const loader = new THREE.TextureLoader(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .12, 6000);
let bed, shore, out = null, wash = 0, sink = 0, refl, size = 3, sc = 1;
let sky, water, post, surfer, spray, sun, trail, ride, spot, sound = new Sound();
let mode = 'load', view = store.get('view', 3), time = 0, wet = 0, under = 0, shake = 0, heat = [], spotName = store.get('spot', 'glass'), paused = false, resultT = 0, scale = 1, ema = 16, camP = V3(), camL = V3(), snap = true, tubeMix = 0;
if (!SPOTS[spotName]) spotName = 'glass';

/* ---------- input ---------- */
const keys = {}, stick = { on: false, id: 0, x: 0, y: 0, dx: 0, dy: 0 };
addEventListener('keydown', e => { keys[e.code] = 1; if (/Arrow|Space/.test(e.code) && mode === 'ride') e.preventDefault(); if (e.repeat) return; if (e.code === 'KeyC') cycle(); if (e.code === 'KeyP' || e.code === 'Escape') pause(); if (e.code === 'KeyM') mute(); if (e.code === 'Space') press('air'); if (e.code === 'KeyX' || e.code === 'KeyE') press('trick'); if (e.code === 'KeyZ' || e.code === 'KeyQ') press('dive'); });
addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; stick.on = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'ride' && !paused) pause(); });
const pad = $('view'); pad.addEventListener('pointerdown', e => { if (mode !== 'ride' || paused) return; pad.setPointerCapture(e.pointerId); Object.assign(stick, { on: true, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); knob(); });
pad.addEventListener('pointermove', e => { if (!stick.on || e.pointerId !== stick.id) return; const R = 58; let dx = e.clientX - stick.x, dy = e.clientY - stick.y; const l = Math.hypot(dx, dy); if (l > R * 1.35) { const k = 1 - R * 1.35 / l; stick.x += dx * k; stick.y += dy * k; dx *= 1 - k; dy *= 1 - k; } stick.dx = cl(dx / R, -1, 1); stick.dy = cl(dy / R, -1, 1); knob(); });
// big thumb buttons: they work while the other thumb is steering
const held = {}; function press(k) { if (mode !== 'ride' || paused) return; const r = ride; if (out) return; if (k === 'dive') { if (r.dive()) { boom(40); sound.burst(1, 420, 1.3); } return; } if (k === 'air' && r.air) return; const h = r.want(k); if (h) hint(h, 1800); }
for (const k of ['air', 'trick', 'dive']) { const b = $('b-' + k); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); held[k] = 1; b.classList.add('on'); press(k); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => { held[k] = 0; b.classList.remove('on'); }); b.addEventListener('contextmenu', e => e.preventDefault()); }
const raw = () => [(keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0) || (stick.on ? stick.dx : 0), (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0) || (stick.on ? -stick.dy : 0)];
for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, e => { if (e.pointerId === stick.id) { stick.on = false; stick.dx = stick.dy = 0; knob(); } });
function knob() { const s = $('stick'); s.hidden = !stick.on; s.style.transform = `translate(${stick.x}px,${stick.y}px)`; s.firstElementChild.style.transform = `translate(${stick.dx * 40}px,${stick.dy * 40}px)`; }
function input() {
  let x = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), y = (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0);
  if (stick.on) { x = Math.abs(stick.dx) < .14 ? 0 : stick.dx; y = Math.abs(stick.dy) < (view === 3 ? .14 : .4) ? 0 : -stick.dy; if (view === 3 && Math.abs(stick.dx) < .4) x = 0; } return view === 3 ? [y, x] : [view === 1 ? x : -x, y];
}

/* ---------- light on the rider, taken from the same table the water uses ---------- */
const diving = () => !!(held.dive || stick.on || keys.Space || keys.ArrowDown || keys.KeyS || keys.KeyZ || keys.KeyQ);
function lightAt(u, b, c) { const j = Math.round(cl(b / 2) * (NB - 1)), i = Math.round(cl(u) * (NU - 1)); return water.light[(j * NU + i) * 4 + c]; }

/* ---------- wake ---------- */
class Trail {
  constructor(tex) { this.N = 70; this.pts = []; const g = new THREE.BufferGeometry(); this.P = new Float32Array(this.N * 6); this.U = new Float32Array(this.N * 6); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('k', new THREE.BufferAttribute(this.U, 3)); const I = []; for (let i = 0; i < this.N - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(I); this.g = g; this.d = 0;
    this.u = { t: { value: tex }, c: { value: new THREE.Color() } }; this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec3 k; varying vec3 v; void main(){ v=k; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); gl_Position.z-=.0006*gl_Position.w; }', fragmentShader: 'uniform sampler2D t; uniform vec3 c; varying vec3 v; void main(){ float e=1.-abs(v.x), k=min(v.z,1.); vec2 q=vec2(v.x*(.18+.5*(1.-k)),v.y*.42); float f=texture2D(t,q).r*.55+texture2D(t,q.yx*2.3+.2).r*.45; float cov=(.30+.52*k)*(.35+.65*smoothstep(0.,.75,e))*smoothstep(0.,.25,k); float m=smoothstep(1.-cov-.08,1.22-cov,f)*smoothstep(0.,.10,e); gl_FragColor=vec4(c*(.70+.45*f),m*.92); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; }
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
  const add = (x, y, z, vx, vy, vz, sz, ...q) => spray.add(x, y, z, vx, vy * sc, vz * sc, sz * sc, ...q), r = ride, H = r.H, T = r.tube, v = r.vp, L = r.L, gust = 1 + .5 * Math.sin(time * .7);
  every('crown', 210, dt, () => { const p = -(rnd(.04, 1) ** 1.5) * (T + 5 * L); add(p, .25 + rnd(.5), H * rnd(.98, 1.2), v * rnd(.2, .7) + rnd(-1.5, 1.5), rnd(3, 5.5 + H * .8), rnd(.2, 4.5), rnd(.10, .34), rnd(1, 2.2), rnd(.6, 1.25), .85, 2, rnd(.75, .98), .75, .8); });
  every('crash', 190, dt, () => { const p = -(rnd(.1, 1) ** 1.6) * (T + 5 * L) + .1, a = at(p, 12.55), k = rnd(); add(p, .1 + rnd(.4), H * rnd(1.0, 1.25), v * rnd(.15, .6), rnd(2, 4.2 + H * .75), rnd(.4, 4.2), k < .4 ? rnd(.35, .8) : rnd(.30, .75), rnd(1, 2.2), rnd(.7, 1.4), k < .4 ? .85 : .55, k < .4 ? 2 : k < .8 ? 3 : 1, rnd(.6, .95), .62, k < .4 ? .5 : 1.7); });
  every('boil', 60, dt, () => { const p = -T - rnd(26) * L, a = at(p, rnd(5, 10)); add(p, a[1] + .2, a[2] + rnd(1.5), v * rnd(.4, .9), rnd(1.5, 5), rnd(-.5, 2.5), rnd(.5, 1.5), rnd(.8, 1.6), rnd(.9, 1.8), .5, rnd() < .4 ? 2 : rnd() < .5 ? 3 : 1, rnd(.6, .95), .7, 1.8); });
  every('lip', 130, dt, () => { const p = rnd(-T, 4.2 * L), a = at(p, rnd(5.6, 6.3)); add(p, a[1], a[2] + .05, rnd(-.6, .6) + v * .1, rnd(-.5, 1.4), rnd(0, 1.6), rnd(.12, .42), rnd(.6, 1.6), rnd(.4, .9), .7, rnd() < .65 ? 2 : 3, rnd(.7, .98), .7, .9); });
  every('drift', 110 * gust, dt, () => { const p = rnd(-14, 34) * L, a = at(p, rnd(4.1, 5.1)); add(p, a[1] + .02, a[2], v * rnd(0, .25), rnd(1.2, 3.4), rnd(-2, 0), rnd(.35, .9), rnd(1.6, 3.6), rnd(.8, 1.9), rnd(.14, .36), rnd() < .5 ? 2 : 1, rnd(.6, .95), .65, 2.2); });
  if (out) { const h = out.hit ? 0 : 1; every('wallf', 130 * h, dt, () => { const p = out.p + rnd(-8, 8), z = H * rnd(1.15, 1.6); add(p, surfaceY(p, z, T, H) + .1, z, 0, rnd(1, 4.4), rnd(1, 4.5), rnd(.18, .7), rnd(1, 2), rnd(.5, 1.1), .7, rnd() < .3 ? 3 : 2, .8, .65, 1.2); });
    if (out.state === 'run' || out.state === 'mount') { if (out.sh > .5 && out.pace > .2) every('wade', 90 * cl(out.sh / 3) * out.pace, dt, () => spray.add(out.p + rnd(-.35, .35), .04, out.z + rnd(-.4, .3), rnd(-1.4, 1.4), rnd(1, 3.4), rnd(-2.2, .8), rnd(.03, .11), 1.4, rnd(.35, .7), .8, 2, .9, .75, .6)); return; } if (out.d < .3 && !out.hit) every('stroke', 14, dt, () => spray.add(out.p + rnd(-.35, .35), out.y + .05, out.z - rnd(-.3, .5), 0, rnd(.4, 1.3), rnd(0, .8), rnd(.05, .13), 1.4, rnd(.25, .5), .6, 2, .85, .7, .8)); return; }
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
function placeOut(dt) {
  const o = out, s = surfer.s, g = surfer.g; g.visible = true; const wet0 = o.state === 'run' ? 0 : (o.state === 'mount' ? ss(.2, .9, o.m) : 1) * (1 - ss(.1, .6, o.d)); let lift = 0; if (wet0 > 0) { lift = Math.max(bob(o.p, o.z), bob(o.p, o.z - .6) - .05, bob(o.p, o.z + .6) - .05); lift += ss(o.front + 5 * sc, o.front + 1, o.z) * (.10 + .04 * Math.max(0, ride.H - 4)) * ride.H; } g.position.set(o.p, o.y + .03 + lift * wet0, o.z); g.rotation.set(0, 0, 0); g.quaternion.setFromEuler(new THREE.Euler(o.roll * .8, Math.PI / 2, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), (.05 + -o.pitch * .95) * (1 - o.d * .3) + (o.roll ? o.roll : 0)));
  const dry = o.state === 'run' ? 1 : o.state === 'mount' ? 1 - ss(.10, .85, o.m) : 0; surfer.board.position.set(0, 0, 0); surfer.board.rotation.set(0, 0, 0); Object.assign(s, { run: dry, step: o.step0, pace: o.pace, grab: 0 }); if (dry) g.quaternion.setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)); shore.u.uMan.value.set(o.p, o.z, o.sh < 2 ? dry : 0);
  Object.assign(s, { t: time, pop: 1, prone: 1, stroke: o.stroke, paddle: o.state === 'tumble' ? .4 : 1, duck: ss(.08, .6, o.d) }); surfer.pose();
  const li = Math.exp(-o.d * .9); sun.intensity = 2.5 * mix(.35, 1, li); scene.environmentIntensity = mix(.55, 1, li); sun.position.copy(g.position).addScaledVector(spot.sun, 9); sun.target.position.copy(g.position); sun.target.updateMatrixWorld(); water.u.uBoard.value.set(o.p, o.y, o.z, cl(1 - o.d * 2.5) * (1 - dry)); water.u.uBoardDir.value.set(0, 0, -1);
}
function place(dt) {
  if (out) return placeOut(dt); surfer.s.prone = surfer.s.duck = surfer.s.run = 0; shore.u.uMan.value.z = 0; if (snap) { surfer.board.position.set(0, 0, 0); surfer.board.rotation.set(0, 0, 0); }
  const r = ride, s = surfer.s, g = surfer.g, up = V3(0, 1, 0), n = V3(...r.n), tx = V3(...r.tx), tq = V3(...r.tq), climb = Math.abs(Math.sin(r.h)), sp = Math.hypot(r.vx, r.vq);
  if (r.state === 'fall') { const t = r.fallT; g.position.y += (t < .25 ? 1.5 : -3.2) * dt; g.position.z += 1.6 * dt; g.position.x -= r.vp * .3 * dt; g.rotateX(dt * 5.5); g.rotateZ(dt * 3); s.arms = 1; s.crouch = .3; surfer.board.position.y += dt * 1.2; surfer.board.rotation.z += dt * 4; surfer.pose(); g.visible = t < .75; sun.position.copy(g.position).addScaledVector(spot.sun, 9); water.u.uBoard.value.w = 0; return; }
  // leaving the wave: down on the deck and through the face, out the back
  if (r.state === 'dive') { const t = r.fallT, k = ss(0, .35, t), n0 = V3(...r.n); Object.assign(s, { prone: k, duck: k, paddle: 0, t: time, pop: 1 }); surfer.pose(); g.position.addScaledVector(n0, -dt * (1.2 + 5 * t)); g.position.y -= dt * .8; g.position.z -= dt * 3; g.rotateZ(-dt * .9 * (t < .6 ? 1 : 0)); g.visible = t < .8; water.u.uBoard.value.w = 0; sun.position.copy(g.position).addScaledVector(spot.sun, 9); return; }
  const w = r.air ? .2 : mix(.42, .86, climb), nn = n.clone().multiplyScalar(w).addScaledVector(up, 1 - w).normalize(); let d = tx.clone().multiplyScalar(Math.cos(r.h)).addScaledVector(tq, Math.sin(r.h)); d.addScaledVector(nn, -d.dot(nn)).normalize(); const z = V3().crossVectors(d, nn);
  mB.makeBasis(d, nn, z); qT.setFromRotationMatrix(mB); const roll = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -cl(r.turn, -3.4, 3.4) * .24 * cl(sp / 9 / r.rs)), trim = new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), .05 + r.stall * .13); qT.multiply(roll).multiply(trim);
  if (!r.air) { const a = V3(0, 1, 0).applyQuaternion(qT), ang = Math.acos(cl(a.y, -1, 1)), mx = mix(.75, 1.0, climb); if (ang > mx) qT.premultiply(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(a, up), 1 - mx / ang)); }   // nobody hangs past this and stays on
  if (r.vis) qT.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), r.vis.spin)); if (r.air) qT.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), r.air.flip)).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), r.air.spin)).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), .35 * Math.sin(cl(r.air.t / r.air.T) * 3.14)));
  if (snap) g.quaternion.copy(qT); else g.quaternion.slerp(qT, 1 - Math.exp(-dt * (r.air || r.vis ? 34 : 16))); g.position.set(...r.pos).addScaledVector(n, .035); g.visible = true;
  const e = (k, v, sp = 6) => s[k] = snap ? v : mix(s[k], v, 1 - Math.exp(-dt * sp));
  const ak = r.act?.k; e('crouch', cl(.50 + r.rail * .34 + r.tuck * .24 + (r.depth || 0) * .38 + (r.air ? .30 + r.air.grab * .2 : 0) + (ak === 'spin' ? .3 : ak === 'air' ? .35 : ak === 'float' ? -.1 : 0) + Math.sin(time * 1.7) * .03 - (r.t < .7 ? -.4 : 0), 0, 1.04)); s.grab = r.air ? r.air.grab : mix(s.grab, 0, cl(dt * 10)); s.pop = mode === 'menu' ? 1 : cl((r.t - .1) / 1.15); e('lead', cl(r.input * 1.1 - r.turn * .22, -1, 1), 7); e('twist', cl(r.turn * .38, -1, 1), 5); e('lean', cl(r.turn * .32, -1, 1)); e('tube', r.depth || 0, 4); e('air', r.air ? 1 : 0, 9); e('arms', cl(.14 + r.rail * .9 + (r.t < 1.6 ? .4 : 0) + (r.air ? .4 : 0) + (ak && ak !== 'drag' ? .45 : 0) - r.tuck * .5 - (r.depth || 0) * .3), 4); s.t = time; surfer.board.position.y = 0; surfer.board.rotation.z = 0; surfer.pose();
  const T = lightAt(r.u / LAND, r.b, 0) * r.H, ao = lightAt(r.u / LAND, r.b, 1), li = Math.exp(-T * .5); sun.intensity = mix(sun.intensity, 2.5 * mix(.10, 1, li), snap ? 1 : dt * 5); scene.environmentIntensity = mix(scene.environmentIntensity, mix(.8, 1.15, cl(ao * 1.2)), snap ? 1 : dt * 5);
  sun.position.copy(g.position).addScaledVector(spot.sun, 9); sun.target.position.copy(g.position); sun.target.updateMatrixWorld();
  water.u.uBoard.value.set(...r.pos, r.air ? cl(1 - r.airY) * .6 : 1); water.u.uBoardDir.value.copy(d);
}

/* ---------- cameras ---------- */
function floorAt(p, z) { const b = phase(p, ride.tube); let y = 0; for (let l = 10; l <= 14; l += .25) { sample(U(l), b, S); if (S[0] * ride.H >= z) { y = S[1] * ride.H * amp(p); break; } } return y; }
function shoot(dt) {
  const r = ride, H = r.H, [x, y, z] = out ? [out.p, Math.max(out.y, surfer.g.position.y - .03), out.z] : r.pos, L1 = r.L, por = innerHeight > innerWidth, P = V3(), L = V3(); let f = 62;
  if (out && (out.state === 'run' || out.state === 'mount')) {        // opens on the surfer and the dunes, then swings round behind to face the waves
    const k = ss(.9, 5.2, out.time), a = mix(por ? 2.5 : 2.25, .16, k), R = mix(por ? 4.9 : 4.3, por ? 4.5 : 3.8, k) - ss(0, 1, out.m) * .6, gy = Math.max(y, -.1); P.set(x + Math.sin(a) * R, Math.max(gy + mix(1.05, 1.95, k), .75), z + Math.cos(a) * R); L.set(x + mix(0, -.1, k), gy + mix(1.05, 1.0, k), z - mix(0, 3, k)); f = por ? 62 : 50; }
  else if (out) { const u = ss(.12, .75, out.d); P.set(x + mix(.5, 1.5, u), mix(Math.max(y, 0) + 1.25, y - .10, u), z + mix(3.5, 2.7, u)); L.set(x + mix(0, -.1, u), mix(Math.max(y, 0) + .55, y + .28, u), z - mix(3.5, 1.4, u)); f = por ? 74 : 60; }
  else if (mode === 'menu') { const a = time * .10; const c = mix(cl(x, -3 * L1, 14 * L1), 2 * L1, .35); P.set(c + (por ? .8 : 2.2) * L1 + Math.sin(a) * 1.6 * L1, H * .95 + 1.5, H * 1.4 + 9 * L1 + 2.5); L.set(c - (por ? .6 : 1.8) * L1, H * (por ? .34 : .5), 0); f = por ? 58 : 44; }
  else if (view === 0) {
    const inside = ss(5.5 * L1, -.5 * L1, x) * (r.state === 'fall' ? .3 : 1) * (r.air ? 0 : 1); tubeMix = mix(tubeMix, inside, snap ? 1 : 1 - Math.exp(-dt * (r.air ? 9 : 3.2))); const k = tubeMix, hk = cl(.45 + H * .13, .6, 1), back = mix(por ? 5.2 : 4.7, por ? 3.0 : 2.5, k) * mix(1, hk, k), px = x - back, tilt = r.air ? .6 : 0;
    P.set(px, mix(y * .72 + 1.75 + tilt, y * .5 + 1.12, k), mix(z + (r.air ? 4.4 : por ? 2.1 : 2.7), mix(z, H * .34, .6) + .16, k)); if (k > .4) { P.z = Math.min(P.z, mix(9, H * .46, ss(.4, .8, k))); P.y = Math.min(P.y, mix(9, H * .47, ss(.4, .8, k))); }
    L.set(x + mix(por ? .9 : 3.2, por ? 2.6 : 4.4, k), mix(y * .82 + .75, y * .72 + .82, k), mix(z - .1, mix(z, H * .5, .5) + .1, k)); f = mix(por ? 74 : 62, por ? 88 : 78, k) + cl(Math.hypot(r.vx, r.vq) - 9, 0, 5) * 1.1;
  } else if (view === 3) { const k = ss(3 * L1, -3 * L1, x), a = cl(H / 3, .55, 1.6), ex = cl(x - 3 * L1, 0, 9 * L1); P.set(x + mix(1.2, 3.4, k) * a, H * .92 + 1.15, H * 1.15 + mix(8.6, 6.4, k) * a + (por ? 1.2 : 0) + ex * .35); P.z *= 1.85; P.y = H * 1.42 + 2.1; P.x -= ex * .25; L.set(x - ex * (por ? .22 : .34) - mix(por ? .5 : 1.1, por ? .2 : .8, k) * a, mix(H * .44, y + .5, .35) - (por ? .25 * a : 0), z * .3); f = por ? 35 : 25.5;
  } else if (view === 1) { P.set(x + 6.2, 1.15 + y * .22, Math.max(z + 3.2, H * 1.0)); L.set(x - .9, y * .75 + .7, z - .35); f = por ? 74 : 56; }
  else { P.set(x - 4.5, H + 6.5, z + 9); L.set(x + 3, y * .6, z - .5); f = por ? 72 : 54; }
  if (r.air) { P.y += .5; } if (!out) P.y = Math.max(P.y, floorAt(P.x, P.z) + .42);
  const a = snap ? 1 : 1 - Math.exp(-dt * (mode === 'menu' ? 3 : 7.5)); camP.lerp(P, a); camL.lerp(L, snap ? 1 : 1 - Math.exp(-dt * 9)); shake = Math.max(0, shake - dt * 1.6); const q = shake * .16 + tubeMix * .012 * (view === 0 && mode === 'ride' ? 1 : 0);
  cam.position.copy(camP).add(V3(rnd(-q, q), rnd(-q, q), rnd(-q, q))); cam.lookAt(camL); if (mode === 'ride' && view === 0) cam.rotateZ(cl(r.turn * .022, -.08, .08)); cam.fov = snap ? f : mix(cam.fov, f, 1 - Math.exp(-dt * 4)); cam.updateProjectionMatrix(); snap = false; document.body.classList.toggle('dk', view === 0 && tubeMix > .35 || cam.position.y < 0);
}

/* ---------- flow ---------- */
function newRide() {
  ride = new Ride(); out = null; wash = 0; sc = Math.sqrt(ride.hs); tubeMix = 0; spray.clear(); trail.pts = []; snap = true; under = 0;
  ride.onTrick = (n, p, big, c) => { if (mode !== 'ride') return; const e = $('trick'); e.innerHTML = ''; const a = document.createElement('b'), b = document.createElement('span'); a.textContent = n; b.textContent = `+${p}` + (c > 1 ? `  ·  רצף ${c}` : ''); e.append(a, b); e.className = ''; void e.offsetWidth; e.className = big ? 'show big' : 'show'; sound.chime(big); };
  ride.onSpit = () => mode === 'ride' && spit(); ride.onAir = () => { if (mode === 'ride') sound.burst(.5, 2400, .4); boom(34); }; ride.onLand = () => { boom(34); shake = .5; if (mode === 'ride') sound.burst(.8, 700, .5); };
  ride.onFall = () => { boom(80); if (mode !== 'ride') return; shake = 1; wet = 1; sound.burst(1.3, 500, 1.6); navigator.vibrate?.(120); }; ride.onDone = () => { };
}
function setSize(h) { size = cl(h, .8, 6); store.set('size.' + spotName, size); setWave(size, spot.hol, Math.max(1.0, spot.dep * size), spot.reef); water.size(spot); $('szv').textContent = size.toFixed(1); $('sz').value = size; $('best').textContent = best() ? `השיא שלך כאן: ${best().toFixed(2)} מתוך 20` : spot.note; }
const best = () => store.get('best.' + spotName, 0);
async function setSpot(n) {
  spotName = n; store.set('spot', n); spot = await sky.load(n); size = store.get('size.' + n, spot.H); setWave(size, spot.hol, Math.max(1.0, spot.dep * size), spot.reef); water.setSpot(spot); setSize(size); scene.environment = sky.env.texture; post.fin.uniforms.expo.value = spot.expo; shore.mesh.visible = !!spot.shore;
  const pk = Math.max(spot.sunCol.r, 1); sun.color.copy(spot.sunCol).multiplyScalar(1 / pk); if (spot.disc || n === 'gold') sun.color.multiplyScalar(1.25); else sun.color.multiplyScalar(.5); sun.intensity = 2.5; spray.u.uAmb.value.copy(spot.amb); trail.u.c.value.copy(spot.amb).multiplyScalar(.75).add(spot.sunCol.clone().multiplyScalar(.17)); document.body.dataset.sky = n === 'glass' ? 'light' : ''; document.querySelectorAll('#spots button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === n));
}
function show(m) { mode = m; document.body.dataset.mode = m; $('menu').hidden = m !== 'menu'; $('hud').hidden = m !== 'ride'; $('hud').dataset.out = out ? 1 : 0; $('hud').dataset.run = 0; $('card').hidden = m !== 'result'; stick.on = false; knob(); }
function menu() { newRide(); show('menu'); }
function hint(t, ms) { const h = $('hint'); h.textContent = t; h.className = 'on'; clearTimeout(hint.t); hint.t = setTimeout(() => h.className = '', ms); }
function say(t) { const e = $('trick'), b = document.createElement('b'); b.textContent = t; e.replaceChildren(b); e.className = ''; void e.offsetWidth; e.className = 'show'; }
const rideHint = () => { if (store.get('hint3', 0) > 1) return; store.set('hint3', store.get('hint3', 0) + 1); hint(view === 3 ? 'למעלה מטפס, למטה יורד. אחורה נכנס לחבית, קדימה מאיץ. באוויר: צדדים לסיבוב, למעלה או למטה לסלטה, והחזקת ״אייר״ לגראב.' : 'שמאלה מטפס, ימינה יורד. למטה נכנס לחבית, למעלה מאיץ. באוויר: צדדים לסיבוב, למעלה או למטה לסלטה, והחזקת ״אייר״ לגראב.', 6500); };
function takeoff() { const w = wash; newRide(); wash = w; show('ride'); rideHint(); }
function go(paddle = heat.length === 0) {
  sound.start(); newRide(); if (paddle === true) { out = new PaddleOut(ride, 2); out.onStep = sh => sound.burst(sh > 0 ? .28 : .10, sh > 0 ? 1500 : 500, sh > 0 ? .28 : .09); out.onMount = () => { for (let i = 0; i < 40; i++) spray.add(out.p + rnd(-.5, .5), .05, out.z - rnd(-.4, 1), rnd(-2.4, 2.4), rnd(1, 4), rnd(-2.5, 2), rnd(.05, .22), 1.6, rnd(.4, .9), .8, 2, .9, .75, .7); sound.burst(.7, 800, .5); }; out.onPaddle = () => hint(touch ? 'החזק ״צלילה״ כשהקצף מתקרב. אפשר גם לצלול חופשי ולראות את הקרקעית.' : 'החזק רווח או את הכפתור כשהקצף מתקרב. אפשר גם לצלול חופשי ולראות את הקרקעית.', 5200); out.onTumble = () => { shake = 1; wet = 1; sound.burst(1.3, 500, 1.4); navigator.vibrate?.(90); say('הקצף תפס אותך'); }; out.onBack = () => { snap = true; hint('חזרת אחורה. צלול רגע לפני שהקצף מגיע.', 3200); }; out.onUnder = c => { sound.burst(1.1, 320, 1.6); if (c) say('צלילה נקייה'); }; out.onThrough = () => { snap = true; }; }
  show('ride'); if (!out) rideHint();
}
function startHeat() { heat = []; go(true); }
function result() {
  const s = ride.score, wv = { s, tricks: ride.tricks, tube: Math.max(ride.tubeBest, ride.tubeT), fell: ride.state === 'fall' }; heat.push(wv); const last = heat.length === 3, two = heat.map(h => h.s).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0), rec = last && two > best(); if (rec) store.set('best.' + spotName, two);
  $('cTitle').textContent = wv.fell ? { lip: 'הליפ תפס אותך', foam: 'הקצף בלע אותך', land: 'נחיתה לא נקייה' }[ride.why] || 'נפילה' : ride.state === 'dive' ? 'צללת החוצה מהגל' : 'רכבת עד הסוף'; $('cScore').textContent = s.toFixed(1); const top = {}; for (const t of wv.tricks) (top[t.name] ||= [0, 0], top[t.name][0]++, top[t.name][1] += t.pts); const li = Object.entries(top).sort((a, b) => b[1][1] - a[1][1]).slice(0, 4).map(([n, v]) => [n + (v[0] > 1 ? ` ×${v[0]}` : ''), '+' + v[1]]); if (wv.tube > .7) li.unshift(['הכי ארוך בתוך החבית', wv.tube.toFixed(1) + ' שנ׳']); if (!li.length) li.push(['אף תרגיל לא נספר', 'נסה לפנות חזק ליד הליפ']);
  $('cList').replaceChildren(...li.map(([a, b]) => { const l = document.createElement('li'), x = document.createElement('span'), y = document.createElement('b'); x.textContent = a; y.textContent = b; l.append(x, y); return l; }));
  $('cWaves').replaceChildren(...[0, 1, 2].map(i => { const e = document.createElement('i'); e.textContent = heat[i] ? heat[i].s.toFixed(1) : '·'; if (heat[i]) e.className = 'on'; return e; }));
  $('cTotal').textContent = last ? `סך המקצה: ${two.toFixed(2)} מתוך 20${rec ? '. שיא חדש!' : ''}` : `גל ${heat.length} מתוך 3. שני הגלים הטובים נספרים.`; $('next').textContent = last ? 'מקצה חדש' : 'לגל הבא'; $('next').onclick = last ? startHeat : () => go(false); show('result'); $('next').focus({ preventScroll: true });
}
function cycle() { if (mode !== 'ride') return; view = { 3: 0, 0: 1, 1: 2, 2: 3 }[view]; store.set('view', view); snap = true; $('cam').setAttribute('aria-label', 'מצלמה: ' + ['מאחור', 'מהמים', 'מהאוויר', 'מהערוץ'][view]); }
function pause() { if (mode !== 'ride') return; paused = !paused; $('paused').hidden = !paused; if (sound.c) paused ? sound.c.suspend() : sound.c.resume(); }
function mute() { sound.on = !sound.on; $('snd').setAttribute('aria-pressed', !sound.on); $('snd').querySelector('path').setAttribute('d', sound.on ? 'M4 9v6h4l5 4V5L8 9zM16 8a6 6 0 010 8M18.5 5.5a9.5 9.5 0 010 13' : 'M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6'); }

function resize() { const d = Math.min(devicePixelRatio || 1, touch ? 1.6 : 1.75) * scale; renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false); renderer.domElement.width = innerWidth * d; renderer.domElement.height = innerHeight * d; renderer.setSize(Math.round(innerWidth * d), Math.round(innerHeight * d), false); post.size(innerWidth, innerHeight, d); refl.setSize(Math.round(innerWidth * d * .6), Math.round(innerHeight * d * .6)); water.u.uRes.value.set(Math.round(innerWidth * d), Math.round(innerHeight * d)); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }

/* ---------- loop ---------- */
function tick(dt) {
  time += dt; wash = Math.max(0, wash - dt * 1.1);
  if (out && mode === 'ride') { out.step(dt, input()[view === 3 ? 0 : 1], diving()); wash = Math.max(wash, out.wash); if (!out.done) $('dive').className = !out.hit && out.eta < .95 && out.state === 'paddle' && !diving() ? 'on' : ''; if (out.done) takeoff(); }
  const r = ride, slow = mode === 'menu' ? .55 : r.air ? .66 : r.state === 'fall' ? .6 : 1, d = dt * slow, [st, pu] = mode === 'menu' ? autopilot(r) : r.t < .9 ? [0, 0] : (globalThis.__bot ? autopilot(r) : input());
  if (mode === 'ride') { r.stickAir = raw(); r.hold = !!(held.air || keys.Space); }
  const n = out ? 0 : Math.max(1, Math.ceil(d / .012)); for (let i = 0; i < n; i++) r.step(d / n, st, pu);
  const u = water.u; u.uTube.value = r.tube; u.uX.value = r.x; u.uFlow.value = r.flow; u.uT.value = time; u.uFade.value = r.state === 'done' ? cl(1 - (resultT) * .12, .5) : 1; const sh = u.uShore.value = out ? Math.max(1.5, out.shore) : spot.shore ? spot.shore - 14 * cl(r.t / 55) : 0; u.uOut.value = out ? 1 : 0; if (out) { $('b-dive').style.setProperty('--air', out.air); $('hud').dataset.run = out.state === 'run' || out.state === 'mount' ? 1 : 0; }
  place(d); emit(d); spray.step(d, r.vp, -5.5); trail.step(d, r, r.state === 'ride' && !r.air && !out); shoot(dt); sky.mesh.position.copy(cam.position);
  sink = cam.position.y < (out ? surfaceY(cam.position.x, cam.position.z, r.tube, r.H) : -9) - .04 ? 1 : 0; u.uSink.value = sink; bed.mesh.visible = !!sink; sky.mesh.visible = !sink; spray.mesh.visible = trail.mesh.visible = !sink; shore.mesh.visible = !sink && sh > 1; scene.fog.density = sink ? .085 : 0; scene.fog.color.copy(u.uFog.value).multiplyScalar(.75); scene.background = sink ? scene.fog.color : null; if (sink) bed.u.uC.value.set(cam.position.x, cam.position.z - 12);
  if (r.state === 'dive') { under = ss(.35, .7, r.fallT); wet = 1; } if (r.state === 'fall') under = ss(.45, .8, r.fallT) * (1 - ss(1.9, 2.5, r.fallT) * .25) * (view === 0 ? 1 : .0); wet = Math.max(0, wet - dt * .32); if (r.depth > .7) wet = Math.max(wet, .12);
  const f = post.fin.uniforms; f.wet.value = mode === 'menu' ? 0 : wet; f.under.value = mode === 'ride' || mode === 'result' ? under : 0; f.time.value = time; f.wash.value = mode === 'ride' ? wash : 0; f.sink.value = sink;
  if (mode === 'ride' && out) sound.set({ near: 1 - cl(out.eta / 5), rail: 0, tube: 0, speed: .1, under: sink });
  else if (mode === 'ride') { $('dep').textContent = r.depthM.toFixed(1); const sp = Math.hypot(r.vx, r.vq); $('spd').textContent = Math.round(sp * 3.6); $('scr').textContent = r.score.toFixed(1); const tb = r.tubeT > .3; $('tube').className = tb ? 'on' : ''; if (tb) $('hint').className = ''; if (tb) $('tubeT').textContent = r.tubeT.toFixed(1); sound.set({ near: 1 - cl(r.p / 24 / r.L), rail: r.rail, tube: r.depth || 0, speed: cl(sp / 14 / Math.max(r.rs, .6)), under: r.state === 'fall' && r.fallT > .4 }); if (r.state !== 'ride') { resultT += dt; if (resultT > 2.1) result(); } else resultT = 0; }
  else if (mode === 'menu' && (r.state !== 'ride')) { resultT += dt; if (resultT > 1.2) { resultT = 0; newRide(); } }
}
const mM = new THREE.Matrix4(), mR = new THREE.Matrix4(), black = new THREE.Color(0);
function reflect() {
  const g = surfer.g; if (!g.visible || sink) { water.u.uBoard.value.w = 0; } const n = out ? V3(0, 1, 0) : V3(...ride.n), c = g.position, d = 2 * (n.dot(c) - .03);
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
  await setSpot(Q.get('spot') || spotName); inc(); resize(); addEventListener('resize', resize); $('go').onclick = startHeat; $('sz').oninput = e => { setSize(+e.target.value); newRide(); }; $('skip').onclick = () => { if (out) { wash = 1; takeoff(); } }; $('home').onclick = menu; $('cam').onclick = cycle; $('stop').onclick = pause; $('resume').onclick = pause; $('quit').onclick = () => { pause(); menu(); }; $('snd').onclick = mute; menu();
  globalThis.__g = { tick: d => tick(d), reflect, water, surfer, get out() { return out; }, setSize, setSpot, takeoff, newRide, post, scene, cam, get ride() { return ride; }, set view(v) { view = v; snap = true; }, go, result, show, get wet() { return wet; }, renderer }; if (Q.has('hold')) { document.title = 'ready'; return; } requestAnimationFrame(t => { last = t; frame(t); });
}
boot().catch(e => { console.error(e); $('load').textContent = 'לא הצלחתי להפעיל תלת־ממד בדפדפן הזה. נסה דפדפן עדכני עם האצת חומרה.'; });
