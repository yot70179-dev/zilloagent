// node sim.test.mjs
import assert from 'node:assert/strict'; import { Sim, N, SHAPES } from './sim.js';
let seed = 1; const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const solo = () => { const s = new Sim({ count: 2, rng, powers: false }); s.players[1].idle = true; const p = s.players[0]; s.wipe(p); s.wipe(s.players[1]); s.players[1].x = 40; s.spawn(p, [0, 0]); s.beads = []; p.a = p.want = 0; p.safe = 0; return [s, p]; };
const go = (s, p, a, t) => { p.want = a; for (let i = 0; i < t * 60; i++) s.step(1 / 60); };
const recount = s => { for (const p of s.players) assert.equal(s.own.reduce((n, o) => n + (o === p.id), 0), p.count, 'count drift'); };
{ const [s, p] = solo(), b = p.count; go(s, p, 0, 1.2); assert(p.out); go(s, p, Math.PI / 2, 1); go(s, p, Math.PI, 1.3); go(s, p, -Math.PI / 2, 1.1); assert(p.alive && p.count > b * 2, 'loop fills'); recount(s); assert(!s.trail.some(x => x === 1 && !p.out)); console.log('loop ok', b, p.count); }
{ const [s, p] = solo(); go(s, p, 0, 1.6); for (const a of [1.57, 3.14, 4.71]) go(s, p, a, .45); go(s, p, 4.71, .6); assert(!p.alive, 'crossing your own thread ends the run'); s.revive(p); assert(p.alive && !p.out); console.log('self + revive ok'); }
{ const [s, p] = solo(); go(s, p, 0, 1.5); const q = s.players[1]; q.idle = false; q.bot = false; s.spawn(q, [8, 12]); q.a = q.want = -Math.PI / 2; p.idle = true; p.idle = false; p.speed = 0; for (let i = 0; i < 120 && p.alive; i++) { q.want = -Math.PI / 2; s.step(1 / 60); } assert(!p.alive && q.kills === 1, 'cut'); console.log('cut ok'); }
{ const meet = (pout, qout, big) => { const [s, p] = solo(), q = s.players[1]; q.idle = false; q.bot = false; s.spawn(q, [20, 0]); p.safe = q.safe = 0; p.speed = q.speed = 0; p.out = pout; q.out = qout; if (big) p.count += 500; Object.assign(q, { x: 1, z: 0 }); p.x = 0; p.z = 0; s.contact(); return [p.alive, q.alive]; };
  assert.deepEqual(meet(false, true), [true, false], 'touching a rival who is outside knocks them out'); assert.deepEqual(meet(true, false), [false, true]); assert.deepEqual(meet(false, false), [true, true]); assert.deepEqual(meet(true, true, true), [true, false], 'both outside: more land wins'); console.log('touch ok'); }
for (const out of [false, true]) { const [s, p] = solo(), q = s.players[1]; q.idle = false; s.spawn(q, [22, 0]); if (out) go(s, p, 0, .9); q.idle = false; q.safe = 0; const a = p.count, b = q.count; assert(a && b); s.kill(q, p, 'cut'); assert.equal(p.count, a + b, 'the land passes to the player'); assert.equal(q.count, 0); recount(s); q.idle = true; q.respawn = 99; go(s, p, Math.PI, 2.5); assert(p.alive && p.count >= a + b); recount(s); s.spawn(q); recount(s); if (out) console.log('inherit ok'); }
// ---- senses ----
{ const [s, p] = solo(), q = s.players[1]; q.idle = false; s.spawn(q, [0, 30]); q.idle = true; Object.assign(q, { x: 12, z: 0, a: 0, look: 0 });
  assert(!s.sees(q, 0, 0), 'behind its back'); q.a = Math.PI; assert(s.sees(q, 0, 0), 'in front'); assert(!s.sees(q, -30, 0), 'too far');
  s.obstacles.push({ x: 6, z: 0, r: 2 }); assert(!s.sees(q, 0, 0), 'hidden by a button'); s.obstacles.pop(); s.night = true; q.x = 14; assert(!s.sees(q, 0, 0), 'dark'); s.night = false;
  p.x = 0; p.z = 0; q.x = 12; s.observe(q); assert(q.mem[1] && !q.mem[1].aware, 'needs a moment to react'); s.t += 1; s.observe(q); assert(q.mem[1].aware); q.a = 0; s.t += .3; s.observe(q); assert(q.mem[1], 'remembers'); s.t += 9; s.observe(q); assert(!q.mem[1], 'forgets'); console.log('senses ok'); }
{ const run = back => { const s = new Sim({ count: 2, rng, powers: false, diff: .9 }), [p, q] = s.players; s.wipe(p); s.wipe(q); s.spawn(p, [-20, 0]); s.spawn(q, [6, 9]); s.beads = []; p.safe = q.safe = 0; p.a = p.want = 0; q.trait = { hunt: 1.5, wary: .7, loop: 1 }; q.plan = []; q.think = 1.9; q.a = q.want = back ? Math.PI / 2 : -Math.PI / 2; q.speed = 0; for (let i = 0; i < 114; i++) s.step(1 / 60); q.speed = 1; p.speed = 0; let mood = ''; for (let i = 0; i < 40; i++) { s.step(1 / 60); if (q.mood === 'hunt') mood = 'hunt'; } return mood; };
  assert.equal(run(false), 'hunt', 'sees the thread and goes for it'); console.log('hunts what it sees ok'); }
// ---- hazards and goals ----
{ const s = new Sim({ count: 2, rng, moth: 2, goal: { type: 'moth', n: 2 } }), p = s.players[0]; p.safe = 0; for (let k = 0; k < 2; k++) { s.moth.stun = 0; s.moth.x = p.x; s.moth.z = p.z; s.step(1 / 60); s.moth.stun = 0; } assert.equal(s.moth.hits, 2); assert(s.progress().won); recount(s); console.log('moth ok'); }
{ const [s, p] = solo(); go(s, p, 0, 1.5); s.rollers = [{ x0: 9, z0: 0, x1: 9, z1: 1, v: 1, r: 2 }]; s.step(1 / 60); assert(!p.alive); console.log('roller ok'); }
{ const [s, p] = solo(); s.currents = [{ x: 0, z: 0, l: 40, w: 40, a: Math.PI / 2, v: .4 }]; go(s, p, 0, 1); assert(p.z > 2.5 && p.x > 7, 'swept sideways'); console.log('current ok'); }
{ const [s, p] = solo(), q = s.players[1]; Object.assign(q, { x: 8, z: 0, a: Math.PI, look: 0 }); p.hidden = 5; s.observe(q); assert(!q.mem[1], 'hidden in a bubble'); p.hidden = 0; s.observe(q); assert(q.mem[1]); console.log('bubble ok'); }
{ const s = new Sim({ count: 2, rng, powers: false, octo: 2, goal: { type: 'octo', n: 2 } }), [p, q] = s.players; s.wipe(q); q.idle = true; q.x = 40; s.wipe(p); s.spawn(p, [0, 9]); s.beads = []; p.shield = 99; for (let k = 1; k <= 2; k++) { p.a = p.want = 0; for (let i = 0; i < 900 && s.octo.hits < k; i++) { const a = Math.atan2(p.z, p.x), R = Math.hypot(p.x, p.z); p.want = a - Math.PI / 2 - (5.8 - R) * -.35; p.shield = 9; s.step(1 / 60); } assert.equal(s.octo.hits, k, 'loop round the octopus'); if (k < 2) s.spawn(p, [0, 9]); } assert(s.progress().won); for (const x of [p]) assert.equal(s.own.reduce((n, o) => n + (o === x.id), 0), x.count); console.log('octopus ok'); }
// the real fight, no shield: circle inside your rug while the arms are out, go round when it naps
{ let won = 0, tries = 12, secs = 0; for (let g = 0; g < tries; g++) {
  const s = new Sim({ count: 2, rng, powers: false, octo: 2, goal: { type: 'octo', n: 2 } }), [p, q] = s.players; s.wipe(q); q.idle = true; q.x = 45; const at = [0, 10.5]; s.spawn(p, at); s.beads = []; let run = false;
  for (let i = 0; i < 60 * 90 && p.alive && !s.progress().won; i++) {
    const R = Math.hypot(p.x, p.z), a = Math.atan2(p.z, p.x), o = s.octo, dx = p.x - at[0], dz = p.z - at[1];
    if (!run && o.rest > 5.2 && o.rest < 6.6 && R < 9.5) run = true; if (run && o.rest <= 0 && !p.out) run = false;
    p.want = run ? a - Math.PI / 2 - (5.6 - R) * -.4 : Math.atan2(dz, dx) + Math.PI / 2 + (Math.hypot(dx, dz) - 2) * .5; if (!run && !p.out && Math.hypot(dx, dz) > 4) p.want = Math.atan2(-dz, -dx);
    if (run && p.out && p.pts.length > 100 && p.x < 0 && p.z > 1) p.want = Math.atan2(at[1] - p.z, at[0] - p.x);      // lap done: home
    const h = o.hits; s.step(1 / 60); if (o.hits > h) { run = false; if (o.hits < 2) { s.spawn(p, at); } }
  } if (s.progress().won) { won++; secs += s.t; } }
  assert(won >= tries * .6, `octopus beatable: ${won}/${tries}`); console.log('octopus beatable', won + '/' + tries, 'avg s', (secs / won).toFixed(0)); }
{ const [s, p] = solo(); go(s, p, 0, 1); s.octo = { x: 8, z: -5, r: 1, n: 1, hits: 0, a: Math.PI / 2, len: 9, rest: -1, arms: 1 }; s.step(1 / 60); assert(!p.alive, 'arm cuts'); console.log('arm ok'); }
{ const s = new Sim({ count: 2, rng, goal: { type: 'area', n: 90, time: 1 } }); for (let i = 0; i < 70; i++) s.step(1 / 60); assert(s.progress().lost); console.log('clock ok'); }
const out = [];
for (const shape of Object.keys(SHAPES)) {
  const s = new Sim({ shape, count: 8, diff: .6, rng, obstacles: [{ x: 10, z: 10, r: 2.4 }], moth: 3, ice: [{ x: -10, z: 5, r: 6 }], rollers: [{ x0: -15, z0: -12, x1: 15, z1: -12, v: 6, r: 1.6 }] }); s.players[0].bot = true; let k = {}, top = 0, worst = 0;
  for (let i = 0; i < 60 * 60; i++) { const t = performance.now(); s.step(1 / 60); worst = Math.max(worst, performance.now() - t); for (const e of s.events) if (e.e === 'kill') k[e.why] = (k[e.why] || 0) + 1; s.events.length = 0; top = Math.max(top, ...s.players.map(p => s.pct(p))); for (const p of s.players) assert(!p.alive || s.inside(p.x, p.z, -.5)); }
  recount(s); out.push([shape, 'kills', JSON.stringify(k), 'top%', top.toFixed(1), 'worst ms', worst.toFixed(1)].join(' '));
}
console.log(out.join('\n'));
