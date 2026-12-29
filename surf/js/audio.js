// Everything you hear is filtered noise, shaped live by speed and by how deep in the barrel you are.
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.c) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(), n = c.sampleRate * 4, b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let p = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; p = p * .985 + w * .06; d[i] = p * 1.4 + w * .18; } for (let i = 0; i < 4000; i++) { const t = i / 4000; d[i] = d[i] * t + d[n - 4000 + i] * (1 - t); } }
    this.buf = b; this.out = c.createGain(); this.out.gain.value = this.on ? .8 : 0; const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    const lay = (type, f, q) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopEnd = 3.9; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(this.out); s.start(0, Math.random() * 3); return { f: fl.frequency, g: g.gain }; };
    this.roar = lay('lowpass', 260, .4); this.wash = lay('bandpass', 900, .4); this.hiss = lay('highpass', 3800, .3); this.tube = lay('bandpass', 170, 3.2); this.wind = lay('bandpass', 1500, 1.4);
  }
  set(o) { if (!this.c) return; const t = this.c.currentTime, s = (p, v) => p.setTargetAtTime(v, t, .12);
    s(this.roar.g, .35 + .7 * o.near); s(this.roar.f, 200 + 260 * o.near); s(this.wash.g, .10 + .32 * o.near + .1 * o.tube); s(this.hiss.g, .03 + .16 * o.rail + .05 * o.near); s(this.tube.g, 1.7 * o.tube); s(this.wind.g, .02 + .10 * o.speed * (1 - .5 * o.tube)); s(this.wind.f, 900 + 1300 * o.speed); s(this.out.gain, this.on ? (o.under ? .22 : .8) : 0); }
  burst(vol, f = 1400, len = .5) { if (!this.c || !this.on) return; const c = this.c, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.buf; fl.type = 'bandpass'; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(f * .35, t + len); fl.Q.value = .5; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .03); g.gain.exponentialRampToValueAtTime(.001, t + len); s.connect(fl).connect(g).connect(this.out); s.start(t, Math.random() * 3); s.stop(t + len); }
  chime(up) { if (!this.c || !this.on) return; const c = this.c, t = c.currentTime; (up ? [523, 659, 784] : [440, 554]).forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + i * .07); g.gain.linearRampToValueAtTime(.07, t + i * .07 + .02); g.gain.exponentialRampToValueAtTime(.001, t + i * .07 + .5); o.connect(g).connect(this.out); o.start(t + i * .07); o.stop(t + i * .07 + .55); }); }
}
