// Procedural harbour sounds: no audio files, just WebAudio oscillators and
// filtered noise shaped into splashes, plucks, reel clicks and gull cries.

export class HarbourAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambient = null;
  }

  wake() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startWaves();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  noiseBuffer(seconds) {
    const rate = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, Math.max(1, rate * seconds), rate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  startWaves() {
    // Slow breathing surf: looping noise through a low-pass whose cutoff and
    // gain wander on their own LFOs, so the harbour never sounds looped.
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(4);
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 0.028;
    lfo.connect(lfoGain).connect(gain.gain);
    const lfo2 = this.ctx.createOscillator();
    lfo2.frequency.value = 0.061;
    const lfo2Gain = this.ctx.createGain();
    lfo2Gain.gain.value = 190;
    lfo2.connect(lfo2Gain).connect(filter.frequency);
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    lfo.start();
    lfo2.start();
    this.ambient = { src, gain };
  }

  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  splash(big = 1) {
    if (!this.ctx || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.5);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(380, this.ctx.currentTime + 0.32);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22 * big, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.42);
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
  }

  castWhoosh() {
    if (!this.ctx || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.35);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 2.2;
    filter.frequency.setValueAtTime(500, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2100, this.ctx.currentTime + 0.22);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.1, this.ctx.currentTime + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.34);
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
  }

  pluck() { this.tone(660, 0.14, 'triangle', 0.14, 440); }
  nibble() { this.tone(880, 0.07, 'sine', 0.07, 700); }
  bite() { this.tone(1180, 0.16, 'square', 0.07, 1560); this.tone(1560, 0.2, 'square', 0.05, 1180, 0.09); }
  reelClick() { this.tone(1900 + Math.random() * 500, 0.03, 'square', 0.025); }
  snap() { this.tone(2400, 0.1, 'sawtooth', 0.12, 300); this.splash(0.6); }
  escape() { this.tone(520, 0.35, 'triangle', 0.12, 240); this.splash(0.8); }

  catchJingle(rarity) {
    const base = [523, 659, 784, 1047];
    base.forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.15, null, i * 0.09));
    if (rarity >= 4) [1319, 1568].forEach((f, i) => this.tone(f, 0.5, 'sine', 0.13, null, 0.38 + i * 0.12));
    this.splash(1.2);
  }

  coin() {
    this.tone(1320, 0.09, 'square', 0.05);
    this.tone(1760, 0.18, 'square', 0.05, null, 0.07);
  }

  gull() {
    const f = 1500 + Math.random() * 400;
    this.tone(f, 0.22, 'sawtooth', 0.018, f * 0.72);
    this.tone(f * 1.05, 0.18, 'sawtooth', 0.014, f * 0.7, 0.26);
  }

  dayBell() {
    this.tone(392, 1.4, 'sine', 0.16);
    this.tone(587, 1.1, 'sine', 0.07, null, 0.02);
    this.tone(392, 1.4, 'sine', 0.13, null, 0.55);
  }
}
