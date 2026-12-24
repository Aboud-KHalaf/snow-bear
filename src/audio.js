// أصوات مولّدة برمجياً: ريح، صرير الثلج، ورصّه
export class Sound {
  constructor() { this.on = true; this.last = 0; }
  start() {
    if (this.ctx) { if (this.on) this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.ctx = new A(), b = this.buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.out = c.createGain(); this.out.gain.value = this.on ? 1 : 0; this.out.connect(c.destination);
    const s = c.createBufferSource(); s.buffer = b; s.loop = true;
    const f = this.wf = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 320; f.Q.value = 0.7;
    this.wg = c.createGain(); this.wg.gain.value = 0; s.connect(f).connect(this.wg).connect(this.out); s.start();
  }
  toggle() { this.on = !this.on; this.start(); if (this.ctx) this.out.gain.setTargetAtTime(this.on ? 1 : 0, this.ctx.currentTime, 0.1); return this.on; }
  wind(g) { if (this.ctx) { this.wg.gain.setTargetAtTime(0.025 + 0.09 * Math.max(0, g), this.ctx.currentTime, 0.6); this.wf.frequency.setTargetAtTime(260 + 420 * Math.max(0, g), this.ctx.currentTime, 0.8); } }
  grain(freq, vol, dur, q = 1) {
    if (!this.ctx || !this.on) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random() * 2.5, dur + 0.05);
  }
  crunch(v, r = 0.2) { const n = performance.now(); if (n - this.last < 38) return; this.last = n; this.grain(700 + Math.random() * 1500 - r * 500, Math.min(0.2, v * 0.12), 0.05 + Math.random() * 0.05, 2.2); if (Math.random() < 0.35) this.grain(230, Math.min(0.2, v * 0.16), 0.09); }
  pack(r = 0.3) { this.grain(150, 0.55, 0.2 + r * 0.25, 0.8); this.grain(900, 0.22, 0.14, 0.9); setTimeout(() => this.grain(1500, 0.1, 0.1, 1.5), 50); }
  tick() { this.grain(2400, 0.16, 0.035, 3); this.grain(420, 0.2, 0.07, 1); }
}
