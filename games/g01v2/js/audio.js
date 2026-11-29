/* audio.js — tiny WebAudio synth (starts after the first touch, as iOS requires) */
(function () {
'use strict';
const V = window.V;
const SC = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.7, 1318.5, 1568, 1760, 2093];

class Audio {
  constructor() { this.ac = null; this.master = null; this.noiseBuf = null; this.last = {}; this.ambT = 4; }
  unlock() {
    if (!this.ac) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ac = new AC();
        this.master = this.ac.createGain(); this.master.gain.value = 0.55;
        const comp = this.ac.createDynamicsCompressor();
        this.master.connect(comp); comp.connect(this.ac.destination);
        const len = this.ac.sampleRate * 1.0;
        this.noiseBuf = this.ac.createBuffer(1, len, this.ac.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this._wind();
      } catch (e) { this.ac = null; }
    }
    if (this.ac && this.ac.state === 'suspended') this.ac.resume();
  }
  get ok() { return this.ac && this.ac.state === 'running'; }
  tone(f, t0, dur, type, gain, f2) {
    if (!this.ok) return;
    const a = this.ac, t = a.currentTime + (t0 || 0);
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.1, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  noise(t0, dur, freq, q, gain, f2) {
    if (!this.ok) return;
    const a = this.ac, t = a.currentTime + (t0 || 0);
    const s = a.createBufferSource(); s.buffer = this.noiseBuf;
    const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q || 1;
    if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain || 0.1, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  _wind() {
    const a = this.ac;
    const s = a.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
    this.windGain = a.createGain(); this.windGain.gain.value = 0.0;
    s.connect(f); f.connect(this.windGain); this.windGain.connect(this.master);
    s.start();
  }
  setWind(x) { if (this.windGain && this.ok) this.windGain.gain.setTargetAtTime(0.012 + x * 0.05, this.ac.currentTime, 0.4); }
  /* named effects */
  play(name, p) {
    if (!this.ok) return;
    const now = this.ac.currentTime;
    if (this.last[name] && now - this.last[name] < 0.03) return;
    this.last[name] = now;
    p = p === undefined ? 0 : p;
    switch (name) {
      case 'pop': { const f = SC[Math.min(SC.length - 1, Math.floor(p))] || 880; this.tone(f * 0.5, 0, 0.12, 'sine', 0.16, f * 1.2); this.tone(f, 0.04, 0.22, 'triangle', 0.08); this.tone(f * 1.5, 0.08, 0.18, 'sine', 0.04); break; }
      case 'whoosh': this.noise(0, 0.35, 600, 0.8, 0.05, 2400); break;
      case 'plip': this.tone(1800 + Math.random() * 600, 0, 0.08, 'sine', 0.03, 900); break;
      case 'splat': this.noise(0, 0.12, 500, 1.2, 0.05, 200); this.tone(320, 0, 0.08, 'sine', 0.04, 140); break;
      case 'chomp': this.noise(0, 0.08, 900, 1.5, 0.12, 400); this.tone(210 + Math.random() * 60, 0, 0.09, 'triangle', 0.1, 120); break;
      case 'crunch': for (let i = 0; i < 3; i++) this.noise(i * 0.05, 0.05, 1800, 2, 0.08, 900); break;
      case 'tick': this.tone(2400, 0, 0.05, 'sine', 0.04); break;
      case 'sparkle': for (let i = 0; i < 4; i++) this.tone(SC[6 + ((i * 3 + Math.floor(Math.random() * 3)) % 5)], i * 0.05, 0.25, 'sine', 0.035); break;
      case 'giggle': for (let i = 0; i < 4; i++) this.tone(700 + i * 90 + Math.random() * 40, i * 0.075, 0.07, 'sine', 0.06, 900 + i * 90); break;
      case 'boing': this.tone(220, 0, 0.3, 'sine', 0.1, 520); break;
      case 'voice': { const f = p || 400; this.tone(f, 0, 0.12, 'triangle', 0.07, f * 1.35); this.tone(f * 1.3, 0.11, 0.14, 'triangle', 0.06, f * 1.05); break; }
      case 'yay': { const f = p || 400; for (let i = 0; i < 3; i++) this.tone(f * (1 + i * 0.25), i * 0.09, 0.14, 'triangle', 0.06, f * (1.2 + i * 0.25)); break; }
      case 'fanfare': [523, 659, 784, 1047, 1319, 1568].forEach((f, k) => { this.tone(f, k * 0.1, 0.45, 'triangle', 0.07); this.tone(f / 2, k * 0.1, 0.3, 'sine', 0.04); }); break;
      case 'tada': [784, 988, 1175, 1568].forEach((f, k) => this.tone(f, k * 0.07, 0.6, 'triangle', 0.06)); break;
      case 'throw': this.tone(400, 0, 0.3, 'sine', 0.08, 1200); this.noise(0, 0.3, 800, 0.8, 0.04, 2000); break;
      case 'catch': this.tone(660, 0, 0.12, 'triangle', 0.08); this.tone(990, 0.08, 0.2, 'triangle', 0.07); break;
      case 'bird': { const b = 2400 + Math.random() * 800; for (let i = 0; i < 3; i++) this.tone(b, i * 0.11, 0.07, 'sine', 0.02, b * 1.4); break; }
      case 'leaf': this.noise(0, 0.4, 2500, 0.6, 0.05, 1200); break;
      case 'bloom': this.tone(1047, 0, 0.3, 'sine', 0.05, 1568); this.tone(1568, 0.1, 0.3, 'sine', 0.03); break;
      case 'press': this.tone(330 + p * 40, 0, 0.08, 'triangle', 0.08, 500 + p * 50); break;
    }
  }
  ambient(dt) {
    if (!this.ok) return;
    this.ambT -= dt;
    if (this.ambT <= 0) { this.ambT = 5 + Math.random() * 9; this.play('bird'); }
  }
}
V.Audio = Audio;
})();
