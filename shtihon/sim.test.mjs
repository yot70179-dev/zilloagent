// node sim.test.mjs
import assert from 'node:assert/strict'; import { Sim, N, SHAPES } from './sim.js';
let seed = 1; const rng = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const solo = () => { const s = new Sim({ count: 2, rng, powers: false }); s.players[1].idle = true; const p = s.players[0]; s.wipe(p); s.wipe(s.players[1]); s.players[1].x = 40; s.spawn(p, [0, 0]); s.beads = []; p.a = p.want = 0; p.safe = 0; return [s, p]; };
const go = (s, p, a, t) => { p.want = a; for (let i = 0; i < t * 60; i++) s.step(1 / 60); };
const recount = s => { for (const p of s.players) assert.equal(s.own.reduce((n, o) => n + (o === p.id), 0), p.count, 'count drift'); };
{ const [s, p] = solo(), b = p.count; go(s, p, 0, 1.2); assert(p.out); go(s, p, Math.PI / 2, 1); go(s, p, Math.PI, 1.3); go(s, p, -Math.PI / 2, 1.1); assert(p.alive && p.count > b * 2, 'loop fills'); recount(s); assert(!s.trail.some(x => x === 1 && !p.out)); console.log('loop ok', b, p.count); }
{ const [s, p] = solo(); go(s, p, 0, 1.6); for (const a of [1.57, 3.14, 4.71]) go(s, p, a, .45); go(s, p, 4.71, .6); assert(!p.alive, 'crossing your own thread ends the run'); s.revive(p); assert(p.alive && !p.out); console.log('self + revive ok'); }
{ const [s, p] = solo(); go(s, p, 0, 1.5); const q = s.players[1]; q.idle = false; q.bot = false; s.spawn(q, [8, 12]); q.a = q.want = -Math.PI / 2; p.idle = true; p.idle = false; p.speed = 0; for (let i = 0; i < 120 && p.alive; i++) { q.want = -Math.PI / 2; s.step(1 / 60); } assert(!p.alive && q.kills === 1, 'cut'); console.log('cut ok'); }
const out = [];
for (const shape of Object.keys(SHAPES)) {
  const s = new Sim({ shape, count: 8, diff: .6, rng, obstacles: [{ x: 10, z: 10, r: 2.4 }] }); s.players[0].bot = true; let k = {}, top = 0, worst = 0;
  for (let i = 0; i < 60 * 75; i++) { const t = performance.now(); s.step(1 / 60); worst = Math.max(worst, performance.now() - t); for (const e of s.events) if (e.e === 'kill') k[e.why] = (k[e.why] || 0) + 1; s.events.length = 0; top = Math.max(top, ...s.players.map(p => s.pct(p))); for (const p of s.players) assert(!p.alive || s.inside(p.x, p.z, -.5)); }
  recount(s); out.push([shape, 'kills', JSON.stringify(k), 'top%', top.toFixed(1), 'worst ms', worst.toFixed(1)].join(' '));
}
console.log(out.join('\n'));
