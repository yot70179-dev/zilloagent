import * as THREE from '../lib/three.module.min.js';
import { Sky, SPOTS } from './sky.js';
import { Water } from './water.js';
import { Post } from './post.js';
import { Surfer } from './surfer.js';
import { Spray } from './spray.js';
import { Sound } from './audio.js';
import { Ride, autopilot, cross, norm } from './ride.js';
import { phase, amp, sample, U, NU, NB, LAND } from './wave.js';

const $ = i => document.getElementById(i), cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x); }, rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const Q = new URLSearchParams(location.search), touch = matchMedia('(pointer:coarse)').matches, detail = Q.has('low') ? 0 : touch ? 0 : 1;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('havit.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('havit.' + k, JSON.stringify(v)); } catch { } } };
const V3 = (...a) => new THREE.Vector3(...a);

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const loader = new THREE.TextureLoader(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .12, 6000);
let sky, water, post, surfer, spray, sun, trail, ride, spot, sound = new Sound();
let mode = 'load', view = 0, time = 0, wet = 0, under = 0, shake = 0, heat = [], spotName = store.get('spot', 'day'), paused = false, resultT = 0, scale = 1, ema = 16, camP = V3(), camL = V3(), snap = true, tubeMix = 0;
if (!SPOTS[spotName]) spotName = 'day';

/* ---------- input ---------- */
const keys = {}, stick = { on: false, id: 0, x: 0, y: 0, dx: 0, dy: 0 };
addEventListener('keydown', e => { keys[e.code] = 1; if (/Arrow|Space/.test(e.code) && mode === 'ride') e.preventDefault(); if (e.repeat) return; if (e.code === 'KeyC') cycle(); if (e.code === 'KeyP' || e.code === 'Escape') pause(); if (e.code === 'KeyM') mute(); });
addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; stick.on = false; });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'ride' && !paused) pause(); });
const pad = $('view'); pad.addEventListener('pointerdown', e => { if (mode !== 'ride' || paused) return; pad.setPointerCapture(e.pointerId); Object.assign(stick, { on: true, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); knob(); });
pad.addEventListener('pointermove', e => { if (!stick.on || e.pointerId !== stick.id) return; const R = 58; let dx = e.clientX - stick.x, dy = e.clientY - stick.y; const l = Math.hypot(dx, dy); if (l > R * 1.35) { const k = 1 - R * 1.35 / l; stick.x += dx * k; stick.y += dy * k; dx *= 1 - k; dy *= 1 - k; } stick.dx = cl(dx / R, -1, 1); stick.dy = cl(dy / R, -1, 1); knob(); });
for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, e => { if (e.pointerId === stick.id) { stick.on = false; stick.dx = stick.dy = 0; knob(); } });
function knob() { const s = $('stick'); s.hidden = !stick.on; s.style.transform = `translate(${stick.x}px,${stick.y}px)`; s.firstElementChild.style.transform = `translate(${stick.dx * 40}px,${stick.dy * 40}px)`; }
function input() {
  let x = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), y = (keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 1 : 0);
  if (stick.on) { x = Math.abs(stick.dx) < .14 ? 0 : stick.dx; y = Math.abs(stick.dy) < .4 ? 0 : -stick.dy; } return [view === 1 ? x : -x, y];
}

/* ---------- light on the rider, taken from the same table the water uses ---------- */
function lightAt(u, b, c) { const j = Math.round(cl(b / 2) * (NB - 1)), i = Math.round(cl(u) * (NU - 1)); return water.light[(j * NU + i) * 4 + c]; }

/* ---------- wake ---------- */
class Trail {
  constructor(tex) { this.N = 70; this.pts = []; const g = new THREE.BufferGeometry(); this.P = new Float32Array(this.N * 6); this.U = new Float32Array(this.N * 6); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('k', new THREE.BufferAttribute(this.U, 3)); const I = []; for (let i = 0; i < this.N - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(I); this.g = g; this.d = 0;
    this.u = { t: { value: tex }, c: { value: new THREE.Color() } }; this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec3 k; varying vec3 v; void main(){ v=k; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); gl_Position.z-=.0006*gl_Position.w; }', fragmentShader: 'uniform sampler2D t; uniform vec3 c; varying vec3 v; void main(){ float e=1.-abs(v.x); float f=texture2D(t,vec2(v.x*.22,v.y*.5)).r*.6+texture2D(t,vec2(v.x*.5+.3,v.y*1.3)).g*.4; float cov=min(v.z,.95)*(.16+.58*smoothstep(0.,.6,e)); float m=smoothstep(1.-cov,1.25-cov,f)*smoothstep(0.,.12,e); gl_FragColor=vec4(c*(.72+.4*f),m*.86); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; }
  step(dt, r, on) {
    for (const a of this.pts) { a.p -= r.vp * dt; a.q += 5.2 * dt * ss(-1, 1.5, a.q); a.t += dt; } while (this.pts.length && (this.pts[0].t > 2.2 || this.pts[0].p < -14)) this.pts.shift(); this.d += dt; if (on && this.d > .028) { this.d = 0; this.pts.push({ p: r.p - .55 * Math.cos(r.h), q: r.q - .55 * Math.sin(r.h), t: 0, r: .55 + r.rail * .7, y: r.x + r.p }); if (this.pts.length > this.N - 1) this.pts.shift(); }
    const n = this.pts.length, o = [0, 0, 0], o2 = [0, 0, 0]; let k = 0;
    for (let i = 0; i < this.N; i++) { const a = this.pts[Math.min(i, n - 1)] || { p: 0, q: 0, t: 9, r: 0, y: 0 }, b = this.pts[Math.min(i + 1, n - 1)] || a, c = this.pts[Math.max(Math.min(i, n - 1) - 1, 0)] || a; let dx = b.p - c.p, dq = b.q - c.q; const l = Math.hypot(dx, dq) || 1, w = .14 + a.t * .42; dx *= w / l; dq *= w / l; const tp = q => Math.min(q, r.H * 1.45);
      r.at(a.p - dq, tp(a.q + dx), o); r.at(a.p + dq, tp(a.q - dx), o2); const al = i < n && a.t < 2.2 ? a.r * (1 - a.t / 2.2) : 0; for (const [p, e] of [[o, -1], [o2, 1]]) { this.P[k] = p[0]; this.P[k + 1] = p[1] + .035; this.P[k + 2] = p[2] + .03; this.U[k] = e; this.U[k + 1] = a.y; this.U[k + 2] = al; k += 3; } }
    this.g.attributes.position.needsUpdate = this.g.attributes.k.needsUpdate = true;
  }
}

/* ---------- spray ---------- */
const S = [0, 0, 0], acc = {}; const at = (p, land) => { const b = phase(p, ride.tube); sample(U(land), b, S); return [p, S[1] * ride.H * amp(p), S[0] * ride.H]; };
const every = (k, rate, dt, f) => { acc[k] = (acc[k] || 0) + rate * dt * (detail ? 1 : .6); while (acc[k] >= 1) { acc[k]--; f(); } };
function emit(dt) {
  const r = ride, H = r.H, T = r.tube, v = r.vp, gust = 1 + .5 * Math.sin(time * .7);
  every('crash', 95, dt, () => { const p = -(rnd(.1, 1) ** 1.6) * (T + 5) + .1, a = at(p, 12.55), k = rnd(); spray.add(p, .1 + rnd(.4), H * rnd(1.0, 1.25), v * rnd(.15, .6), rnd(2, 4.2 + H * .75), rnd(.4, 4.2), k < .4 ? rnd(.5, 1.0) : rnd(.35, .9), rnd(1, 2.2), rnd(.7, 1.5), k < .4 ? .85 : .72, k < .4 ? 2 : k < .8 ? 3 : 1, rnd(.6, .95), .62, k < .4 ? .5 : 1.7); });
  every('boil', 34, dt, () => { const p = -T - rnd(26), a = at(p, rnd(5, 10)); spray.add(p, a[1] + .2, a[2] + rnd(1.5), v * rnd(.4, .9), rnd(1.5, 5), rnd(-.5, 2.5), rnd(1, 2.3), rnd(.8, 1.6), rnd(.9, 1.8), .55, rnd() < .5 ? 3 : 1, rnd(.6, .95), .7, 1.8); });
  every('lip', 80, dt, () => { const p = rnd(-T, 4.2), a = at(p, rnd(5.6, 6.3)); spray.add(p, a[1], a[2] + .05, rnd(-.6, .6) + v * .1, rnd(-.5, 1.4), rnd(0, 1.6), rnd(.18, .5), rnd(.6, 1.4), rnd(.4, .8), .62, rnd() < .65 ? 2 : 3, rnd(.7, .98), .7, .9); });
  every('drift', 60 * gust, dt, () => { const p = rnd(-14, 34), a = at(p, rnd(4.1, 5.1)); spray.add(p, a[1] + .02, a[2], v * rnd(0, .25), rnd(1.2, 3.4), rnd(-2, 0), rnd(.35, .9), rnd(1.6, 3.6), rnd(.8, 1.9), rnd(.12, .30), rnd() < .3 ? 2 : 1, rnd(.6, .95), .65, 2.2); });
  if (r.state !== 'ride') return; const d = V3(...r.tx).multiplyScalar(Math.cos(r.h)).addScaledVector(V3(...r.tq), Math.sin(r.h)), n = V3(...r.n), side = V3().crossVectors(d, n).multiplyScalar(-Math.sign(r.turn || 1)), sp = Math.hypot(r.vx, r.vq);
  if (!r.air) {
    every('rail', 300 * r.rail ** 1.5 * cl(sp / 8), dt, () => { const k = rnd(-.85, -.1), e = rnd(.5, 1); spray.add(r.pos[0] + d.x * k + side.x * .2, r.pos[1] + d.y * k + side.y * .2 + .03, r.pos[2] + d.z * k + side.z * .2, r.vx * .72 + side.x * sp * .5 * e + n.x * 2, r.vq * .35 * r.tq[1] + side.y * sp * .42 * e + n.y * rnd(1, 3.4) + 1.2, side.z * sp * .42 * e + n.z * rnd(.6, 2.4), rnd(.14, .42), rnd(1.4, 3), rnd(.4, .95), .8, rnd() < .6 ? 2 : 3, .9, .75, .7); });
    every('plane', 46 * cl(sp / 9), dt, () => spray.add(r.pos[0] + d.x * rnd(-.5, .55), r.pos[1] + .03, r.pos[2] + rnd(-.22, .22), r.vx * .6, rnd(.5, 1.9), rnd(-1, 1.4), rnd(.06, .16), rnd(1, 2), rnd(.25, .45), .6, 2, .85, .7, .8));
  }
  if (r.depth > .5) every('mist', 9, dt, () => { const p = r.p - rnd(1, 4); spray.add(p, H * rnd(.2, .55), H * rnd(.1, .6), v + rnd(1, 5), rnd(-.2, .4), rnd(-.4, .4), rnd(.4, .9), 1.5, 1, .10, 1, .25, .4, 1); });
}
function spit() { for (let i = 0; i < (detail ? 46 : 26); i++) spray.add(rnd(-5, 0), ride.H * rnd(.12, .6), ride.H * rnd(.1, .7), ride.vp + rnd(5, 15), rnd(0, 2), rnd(-1, 2), rnd(.5, 1.2), rnd(1.6, 3), rnd(.7, 1.5), .38, rnd() < .7 ? 1 : 2, .75, .6, 1.3); wet = Math.max(wet, .75); sound.burst(.9, 900, 1.2); }
function boom(n = 60) { const [x, y, z] = ride.pos; for (let i = 0; i < n; i++) spray.add(x + rnd(-1, 1), y + rnd(.6), z + rnd(-.6, .6), ride.vp * rnd(.2, .8) + rnd(-2, 2), rnd(2, 7), rnd(-2, 3), rnd(.3, .9), rnd(1, 2.4), rnd(.6, 1.4), .8, rnd() < .5 ? 2 : 3, .85, .75, 1); }

/* ---------- rider placement ---------- */
const mB = new THREE.Matrix4(), qT = new THREE.Quaternion();
function place(dt) {
  const r = ride, s = surfer.s, g = surfer.g, up = V3(0, 1, 0), n = V3(...r.n), tx = V3(...r.tx), tq = V3(...r.tq), climb = Math.abs(Math.sin(r.h)), sp = Math.hypot(r.vx, r.vq);
  if (r.state === 'fall') { const t = r.fallT; g.position.y += (t < .25 ? 1.5 : -3.2) * dt; g.position.z += 1.6 * dt; g.position.x -= r.vp * .3 * dt; g.rotateX(dt * 5.5); g.rotateZ(dt * 3); s.arms = 1; s.crouch = .3; surfer.board.position.y += dt * 1.2; surfer.board.rotation.z += dt * 4; surfer.pose(); g.visible = t < .75; sun.position.copy(g.position).addScaledVector(spot.sun, 9); water.u.uBoard.value.w = 0; return; }
  const w = r.air ? .2 : mix(.42, .86, climb), nn = n.clone().multiplyScalar(w).addScaledVector(up, 1 - w).normalize(); let d = tx.clone().multiplyScalar(Math.cos(r.h)).addScaledVector(tq, Math.sin(r.h)); d.addScaledVector(nn, -d.dot(nn)).normalize(); const z = V3().crossVectors(d, nn);
  mB.makeBasis(d, nn, z); qT.setFromRotationMatrix(mB); const roll = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), -r.turn * .17 * cl(sp / 9)), trim = new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), .05 + r.stall * .13); qT.multiply(roll).multiply(trim);
  if (r.air) qT.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), r.air.spin)).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), .35 * Math.sin(cl(r.air.t / r.air.T) * 3.14)));
  if (snap) g.quaternion.copy(qT); else g.quaternion.slerp(qT, 1 - Math.exp(-dt * 16)); g.position.set(...r.pos).addScaledVector(n, .035); g.visible = true;
  const e = (k, v, sp = 6) => s[k] = snap ? v : mix(s[k], v, 1 - Math.exp(-dt * sp));
  e('crouch', cl(.36 + r.rail * .42 + r.tuck * .30 + (r.depth || 0) * .46 + (r.air ? .45 : 0) - (r.t < .7 ? -.4 : 0), 0, 1.02)); e('twist', cl(r.turn * .38, -1, 1)); e('lean', cl(r.turn * .32, -1, 1)); e('tube', r.depth || 0, 4); e('air', r.air ? 1 : 0, 9); e('arms', cl(r.rail * 1.1 + (r.t < 1.2 ? .8 : 0))); s.t = time; surfer.board.position.y = 0; surfer.board.rotation.z = 0; surfer.pose();
  const T = lightAt(r.u / LAND, r.b, 0) * r.H, ao = lightAt(r.u / LAND, r.b, 1), li = Math.exp(-T * .5); sun.intensity = mix(sun.intensity, 2.5 * mix(.10, 1, li), snap ? 1 : dt * 5); scene.environmentIntensity = mix(scene.environmentIntensity, mix(.8, 1.15, cl(ao * 1.2)), snap ? 1 : dt * 5);
  sun.position.copy(g.position).addScaledVector(spot.sun, 9); sun.target.position.copy(g.position); sun.target.updateMatrixWorld();
  water.u.uBoard.value.set(...r.pos, r.air ? cl(1 - r.airY) * .6 : 1); water.u.uBoardDir.value.copy(d);
}

/* ---------- cameras ---------- */
function floorAt(p, z) { const b = phase(p, ride.tube); let y = 0; for (let l = 10; l <= 14; l += .25) { sample(U(l), b, S); if (S[0] * ride.H >= z) { y = S[1] * ride.H * amp(p); break; } } return y; }
function shoot(dt) {
  const r = ride, H = r.H, [x, y, z] = r.pos, por = innerHeight > innerWidth, P = V3(), L = V3(); let f = 62;
  if (mode === 'menu') { const a = time * .10; P.set(10.5 + Math.sin(a) * 3, 1.5 + .25 * Math.sin(time * .5), H * 1.75 + Math.cos(a) * 1.2); L.set(por ? 1.6 : -1.2, H * (por ? .30 : .40), H * .25); f = por ? 66 : 52; }
  else if (view === 0) {
    const inside = ss(5.5, -.5, x) * (r.state === 'fall' ? .3 : 1) * (r.air ? 0 : 1); tubeMix = mix(tubeMix, inside, snap ? 1 : 1 - Math.exp(-dt * (r.air ? 9 : 3.2))); const k = tubeMix, back = mix(por ? 5.2 : 4.7, por ? 3.5 : 3.0, k), px = x - back, tilt = r.air ? .6 : 0;
    P.set(px, mix(y * .72 + 1.75 + tilt, y * .5 + 1.12, k), mix(z + (r.air ? 4.4 : por ? 2.1 : 2.7), mix(z, H * .42, .55) + .32, k)); if (k > .4) { P.z = Math.min(P.z, mix(9, H * .60, ss(.4, .8, k))); P.y = Math.min(P.y, mix(9, H * .47, ss(.4, .8, k))); }
    L.set(x + mix(por ? .9 : 3.2, por ? 2.6 : 4.4, k), mix(y * .82 + .75, y * .72 + .82, k), mix(z - .1, mix(z, H * .5, .5) + .1, k)); f = mix(por ? 74 : 62, por ? 88 : 78, k) + cl(Math.hypot(r.vx, r.vq) - 9, 0, 5) * 1.1;
  } else if (view === 1) { P.set(x + 6.2, 1.15 + y * .22, Math.max(z + 3.2, H * 1.0)); L.set(x - .9, y * .75 + .7, z - .35); f = por ? 74 : 56; }
  else { P.set(x - 4.5, H + 6.5, z + 9); L.set(x + 3, y * .6, z - .5); f = por ? 72 : 54; }
  P.y = Math.max(P.y, floorAt(P.x, P.z) + .42);
  const a = snap ? 1 : 1 - Math.exp(-dt * (mode === 'menu' ? 3 : 7.5)); camP.lerp(P, a); camL.lerp(L, snap ? 1 : 1 - Math.exp(-dt * 9)); shake = Math.max(0, shake - dt * 1.6); const q = shake * .16 + tubeMix * .012 * (view === 0 && mode === 'ride' ? 1 : 0);
  cam.position.copy(camP).add(V3(rnd(-q, q), rnd(-q, q), rnd(-q, q))); cam.lookAt(camL); if (mode === 'ride' && view === 0) cam.rotateZ(cl(r.turn * .022, -.08, .08)); cam.fov = snap ? f : mix(cam.fov, f, 1 - Math.exp(-dt * 4)); cam.updateProjectionMatrix(); snap = false;
}

/* ---------- flow ---------- */
const NAMES = { day: ['צהריים טרופיים', 'גל 2.5 מטר, שמש גבוהה'], gold: ['שעת הזהב', 'גל 3 מטר, אור מאחורי החבית'], storm: ['לפני הסערה', 'גל 4 מטר, מהיר ועמוק'] };
function newRide() {
  ride = new Ride(spot); tubeMix = 0; spray.clear(); trail.pts = []; snap = true; under = 0;
  ride.onTrick = (n, p, big, c) => { if (mode !== 'ride') return; const e = $('trick'); e.innerHTML = ''; const a = document.createElement('b'), b = document.createElement('span'); a.textContent = n; b.textContent = `+${p}` + (c > 1 ? `  ·  רצף ${c}` : ''); e.append(a, b); e.className = ''; void e.offsetWidth; e.className = big ? 'show big' : 'show'; sound.chime(big); };
  ride.onSpit = () => mode === 'ride' && spit(); ride.onAir = () => { if (mode === 'ride') sound.burst(.5, 2400, .4); boom(18); }; ride.onLand = () => { boom(34); shake = .5; if (mode === 'ride') sound.burst(.8, 700, .5); };
  ride.onFall = () => { boom(80); if (mode !== 'ride') return; shake = 1; wet = 1; sound.burst(1.3, 500, 1.6); navigator.vibrate?.(120); }; ride.onDone = () => { };
}
async function setSpot(n) { spotName = n; store.set('spot', n); spot = await sky.load(n); water.setSpot(spot); scene.environment = sky.env.texture; post.fin.uniforms.expo.value = spot.expo; sun.color.copy(spot.sunCol).multiplyScalar(1 / Math.max(spot.sunCol.r, 1)); sun.color.multiplyScalar(spotName === 'storm' ? .55 : 1.25); sun.intensity = 2.5; spray.u.uAmb.value.copy(spot.amb); trail.u.c.value.copy(spot.amb).multiplyScalar(.75).add(spot.sunCol.clone().multiplyScalar(.17)); water.u.uChop.value = n === 'storm' ? .24 : .14; document.querySelectorAll('#spots button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === n)); $('best').textContent = store.get('best.' + n, 0) ? `השיא שלך כאן: ${store.get('best.' + n, 0).toFixed(2)} מתוך 20` : NAMES[n][1]; }
function show(m) { mode = m; document.body.dataset.mode = m; $('menu').hidden = m !== 'menu'; $('hud').hidden = m !== 'ride'; $('card').hidden = m !== 'result'; stick.on = false; knob(); }
function menu() { newRide(); show('menu'); }
function go() { sound.start(); newRide(); show('ride'); view = 0; if (!store.get('hint', 0)) { $('hint').className = 'on'; setTimeout(() => $('hint').className = '', 6500); store.set('hint', 1); } }
function startHeat() { heat = []; go(); }
function result() {
  const s = ride.score, wv = { s, tricks: ride.tricks, tube: Math.max(ride.tubeBest, ride.tubeT), fell: ride.state === 'fall' }; heat.push(wv); const last = heat.length === 3, two = heat.map(h => h.s).sort((a, b) => b - a).slice(0, 2).reduce((a, b) => a + b, 0), best = store.get('best.' + spotName, 0), rec = last && two > best; if (rec) store.set('best.' + spotName, two);
  $('cTitle').textContent = wv.fell ? { lip: 'הליפ תפס אותך', foam: 'הקצף בלע אותך', land: 'נחיתה לא נקייה' }[ride.why] || 'נפילה' : 'רכבת עד הסוף'; $('cScore').textContent = s.toFixed(1); const top = {}; for (const t of wv.tricks) (top[t.name] ||= [0, 0], top[t.name][0]++, top[t.name][1] += t.pts); const li = Object.entries(top).sort((a, b) => b[1][1] - a[1][1]).slice(0, 4).map(([n, v]) => [n + (v[0] > 1 ? ` ×${v[0]}` : ''), '+' + v[1]]); if (wv.tube > .7) li.unshift(['הכי ארוך בתוך החבית', wv.tube.toFixed(1) + ' שנ׳']); if (!li.length) li.push(['אף תרגיל לא נספר', 'נסה לפנות חזק ליד הליפ']);
  $('cList').replaceChildren(...li.map(([a, b]) => { const l = document.createElement('li'), x = document.createElement('span'), y = document.createElement('b'); x.textContent = a; y.textContent = b; l.append(x, y); return l; }));
  $('cWaves').replaceChildren(...[0, 1, 2].map(i => { const e = document.createElement('i'); e.textContent = heat[i] ? heat[i].s.toFixed(1) : '·'; if (heat[i]) e.className = 'on'; return e; }));
  $('cTotal').textContent = last ? `סך המקצה: ${two.toFixed(2)} מתוך 20${rec ? '. שיא חדש!' : ''}` : `גל ${heat.length} מתוך 3. שני הגלים הטובים נספרים.`; $('next').textContent = last ? 'מקצה חדש' : 'לגל הבא'; $('next').onclick = last ? startHeat : go; show('result'); $('next').focus({ preventScroll: true });
}
function cycle() { if (mode !== 'ride') return; view = (view + 1) % 3; snap = true; $('cam').setAttribute('aria-label', 'מצלמה: ' + ['מאחור', 'מהמים', 'מהאוויר'][view]); }
function pause() { if (mode !== 'ride') return; paused = !paused; $('paused').hidden = !paused; if (sound.c) paused ? sound.c.suspend() : sound.c.resume(); }
function mute() { sound.on = !sound.on; $('snd').setAttribute('aria-pressed', !sound.on); $('snd').querySelector('path').setAttribute('d', sound.on ? 'M4 9v6h4l5 4V5L8 9zM16 8a6 6 0 010 8M18.5 5.5a9.5 9.5 0 010 13' : 'M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6'); }

function resize() { const d = Math.min(devicePixelRatio || 1, touch ? 1.6 : 1.75) * scale; renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight, false); renderer.domElement.width = innerWidth * d; renderer.domElement.height = innerHeight * d; renderer.setSize(Math.round(innerWidth * d), Math.round(innerHeight * d), false); post.size(innerWidth, innerHeight, d); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }

/* ---------- loop ---------- */
function tick(dt) {
  time += dt; const r = ride, slow = mode === 'menu' ? .55 : r.air ? .78 : r.state === 'fall' ? .6 : 1, d = dt * slow, [st, pu] = mode === 'menu' ? autopilot(r) : r.t < .5 ? [0, 0] : (globalThis.__bot ? autopilot(r) : input());
  const n = Math.max(1, Math.ceil(d / .012)); for (let i = 0; i < n; i++) r.step(d / n, st, pu); if (r.state !== 'ride') r.x += 0;
  const u = water.u; u.uTube.value = r.tube; u.uX.value = r.x; u.uFlow.value = r.flow; u.uT.value = time; u.uFade.value = r.state === 'done' ? cl(1 - (resultT) * .12, .5) : 1;
  place(d); emit(d); spray.step(d, r.vp, -5.5); trail.step(d, r, r.state === 'ride' && !r.air); shoot(dt); sky.mesh.position.copy(cam.position);
  if (r.state === 'fall') under = ss(.45, .8, r.fallT) * (1 - ss(1.9, 2.5, r.fallT) * .25) * (view === 0 ? 1 : .0); wet = Math.max(0, wet - dt * .32); if (r.depth > .7) wet = Math.max(wet, .12);
  const f = post.fin.uniforms; f.wet.value = mode === 'menu' ? 0 : wet; f.under.value = mode === 'ride' || mode === 'result' ? under : 0; f.time.value = time;
  if (mode === 'ride') { const sp = Math.hypot(r.vx, r.vq); $('spd').textContent = Math.round(sp * 3.6); $('scr').textContent = r.score.toFixed(1); const tb = r.tubeT > .3; $('tube').className = tb ? 'on' : ''; if (tb) $('hint').className = ''; if (tb) $('tubeT').textContent = r.tubeT.toFixed(1); sound.set({ near: 1 - cl(r.p / 24), rail: r.rail, tube: r.depth || 0, speed: cl(sp / 14), under: r.state === 'fall' && r.fallT > .4 }); if (r.state !== 'ride') { resultT += dt; if (resultT > 2.1) result(); } else resultT = 0; }
  else if (mode === 'menu' && (r.state !== 'ride')) { resultT += dt; if (resultT > 1.2) { resultT = 0; newRide(); } }
}
let last = 0; function frame(t) {
  requestAnimationFrame(frame); const raw = t - last; last = t; if (paused) return; const dt = Math.min(raw / 1000, .05); if (dt <= 0) return; tick(dt); post.render(scene, cam);
  ema = mix(ema, Math.min(raw, 80), .04); if (time > 3 && (frame.c = (frame.c || 0) + 1) > 70) { if (ema > 21 && scale > .5) { scale = Math.max(.5, scale * .87); resize(); frame.c = 0; } else if (ema < 13 && scale < 1) { scale = Math.min(1, scale * 1.08); resize(); frame.c = 0; } }
}
async function boot() {
  const bar = $('bar'); let done = 0; const total = 6, inc = v => { done++; bar.style.transform = `scaleX(${done / total})`; return v; }, tx = async (f, rep, srgb) => { const t = await loader.loadAsync('img/' + f); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); return inc(t); };
  sky = new Sky(renderer, loader); const [w, f, p] = await Promise.all([tx('water.webp', 1), tx('foam.webp', 1), tx('spray.png')]); try { await document.fonts.load('700 70px Karantina', 'HAVIT'); } catch { } inc();
  water = new Water(sky, { water: w, foam: f }, detail); spray = new Spray(p, sky, detail ? 1500 : 800); surfer = new Surfer(); trail = new Trail(f); post = new Post(renderer); inc();
  sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const c = sun.shadow.camera; c.left = c.bottom = -1.5; c.right = c.top = 1.5; c.near = 1; c.far = 18; sun.shadow.normalBias = .02; sun.shadow.bias = -.0006;
  scene.add(sky.mesh, water.mesh, trail.mesh, spray.mesh, surfer.g, sun, sun.target); $('spots').innerHTML = Object.entries(NAMES).map(([k, v]) => `<button data-s="${k}">${v[0]}</button>`).join(''); $('spots').onclick = async e => { const b = e.target.closest('button'); if (!b) return; await setSpot(b.dataset.s); newRide(); };
  await setSpot(Q.get('spot') || spotName); inc(); resize(); addEventListener('resize', resize); $('go').onclick = startHeat; $('home').onclick = menu; $('cam').onclick = cycle; $('stop').onclick = pause; $('resume').onclick = pause; $('quit').onclick = () => { pause(); menu(); }; $('snd').onclick = mute; menu();
  globalThis.__g = { tick, post, scene, cam, get ride() { return ride; }, set view(v) { view = v; snap = true; }, go, result, show, get wet() { return wet; }, renderer }; if (Q.has('hold')) { document.title = 'ready'; return; } requestAnimationFrame(t => { last = t; frame(t); });
}
boot().catch(e => { console.error(e); $('load').textContent = 'לא הצלחתי להפעיל תלת־ממד בדפדפן הזה. נסה דפדפן עדכני עם האצת חומרה.'; });
