// Everything heard is synthesised here: a thumb-piano tune that is composed per arena, and the effects.
let ac, music, fx, timer, step = 0, next = 0, seedTune = [], chords, root = 220, on = { music: true, fx: true };
const S = [0, 2, 4, 7, 9];
const hz = n => root * 2 ** ((S[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12);
function ping(f, t, len, vol, out, type = 'sine', to) {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0005, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + .02);
}
function noise(t, len, vol, freq, out) {
  const b = ac.createBuffer(1, Math.max(1, ac.sampleRate * len), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; g.gain.value = vol; s.connect(f).connect(g).connect(out); s.start(t);
}
export function unlock() {
  if (!ac) { const C = self.AudioContext || self.webkitAudioContext; if (!C) return; ac = new C(); music = ac.createGain(); fx = ac.createGain(); music.connect(ac.destination); fx.connect(ac.destination); apply(); }
  if (ac.state !== 'running') ac.resume().catch(() => {});
  if (!timer) { next = ac.currentTime + .1; timer = setInterval(tick, 60); }
}
function apply() { if (!ac) return; music.gain.value = on.music ? .5 : 0; fx.gain.value = on.fx ? .8 : 0; }
export function setAudio(o) { on = o; apply(); }
export function sleep(b) { if (!ac) return; if (b) ac.suspend().catch(() => {}); else ac.resume().catch(() => {}); }
export function tune(k) {
  let s = 77 + k * 1301; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  root = 196 * 2 ** ([0, 3, 5, -2, 7, 2, -4, 4, -5, 1, 0][k % 11] / 12); chords = [[0, 2, 4], [-2, 1, 3], [1, 3, 5], [-1, 2, 4]]; let n = 5; seedTune = [];
  for (let i = 0; i < 64; i++) { if (i >= 32 && i < 56) { seedTune.push(seedTune[i - 32]); continue; } n += Math.round((r() - .5) * 4); n = Math.max(3, Math.min(11, n)); seedTune.push(r() < (i % 4 === 0 ? .85 : i % 2 ? .22 : .5) ? n : null); }
}
function tick() {
  if (!ac || ac.state !== 'running') return; if (next < ac.currentTime - .5) next = ac.currentTime + .05;
  while (next < ac.currentTime + .22) {
    const i = step % 64, ch = chords[Math.floor(i / 8) % 4], n = seedTune[i];
    if (n != null) { ping(hz(n), next, .55, .16, music); ping(hz(n) * 3.01, next, .12, .035, music); }
    if (i % 8 === 0) ping(hz(ch[0] - 5), next, .9, .2, music, 'triangle'); if (i % 8 === 5) ping(hz(ch[0] - 5), next, .3, .13, music, 'triangle');
    if (i % 4 === 2) for (const c of ch) ping(hz(c), next, .22, .035, music, 'triangle');
    if (i % 2) noise(next, .04, .05, 7000, music); if (i % 8 === 4) noise(next, .09, .12, 1800, music);
    next += .15 + (step % 2 ? -.018 : .018); step++;
  }
}
tune(0);
export function sfx(k, v = 0) {
  if (!ac || !on.fx || ac.state !== 'running') return; const t = ac.currentTime;
  if (k === 'tap') ping(620, t, .08, .14, fx, 'triangle', 420);
  if (k === 'bead') { ping(hz(10 + v % 5), t, .18, .16, fx); ping(hz(12 + v % 5), t + .05, .22, .12, fx); }
  if (k === 'capture') { const m = Math.min(6, 2 + Math.floor(v / 500)); for (let i = 0; i <= m; i++) { ping(hz(5 + i), t + i * .045, .3, .13, fx, 'triangle'); noise(t + i * .045, .05, .13, 2600, fx); } }
  if (k === 'cut') { noise(t, .06, .8, 5200, fx); noise(t + .09, .08, .9, 3800, fx); ping(hz(7), t + .12, .3, .2, fx, 'triangle', hz(12)); }
  if (k === 'die') { noise(t, .07, .9, 4500, fx); for (let i = 0; i < 6; i++) ping(hz(8 - i * 2), t + .08 + i * .08, .2, .15, fx, 'triangle'); }
  if (k === 'spot') { ping(740, t, .09, .12, fx, 'triangle'); ping(880, t + .1, .14, .12, fx, 'triangle'); }
  if (k === 'power') for (let i = 0; i < 5; i++) ping(hz(5 + i * 2), t + i * .05, .25, .13, fx);
  if (k === 'win') [5, 7, 9, 10, 9, 10, 12, 15].forEach((n, i) => { ping(hz(n), t + i * .12, .5, .18, fx); ping(hz(n - 5), t + i * .12, .4, .1, fx, 'triangle'); });
}
