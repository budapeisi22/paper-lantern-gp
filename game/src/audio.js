// Synthesised festival audio: no files, no network. A little WebAudio
// engine hum, drift hiss, item chimes and a pentatonic pluck loop that
// only starts after the player's first interaction (autoplay rules).

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.nextPluck = 0;
    this.pluckStep = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a lowpass, pitch follows speed.
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 70;
    const sub = this.ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 35;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter);
    sub.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    sub.start();
    this.subOsc = sub;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  setEngine(speedRatio, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 62 + Math.abs(speedRatio) * 190;
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.06);
    this.subOsc.frequency.setTargetAtTime(f / 2, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.055 : 0.0, t, 0.1);
    this.pluckLoop(racing);
  }

  // A gentle pentatonic pattern, quiet enough to race over.
  pluckLoop(racing) {
    if (!racing || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (now < this.nextPluck) return;
    this.nextPluck = now + 0.34;
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const pattern = [0, 2, 4, 3, 2, 1, 2, 4, 5, 4, 2, 1];
    const note = scale[pattern[this.pluckStep % pattern.length]];
    this.pluckStep++;
    this.tone(note, 0.32, 'triangle', 0.045);
    if (this.pluckStep % 4 === 0) this.tone(note / 2, 0.6, 'sine', 0.05);
  }

  tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise(dur, vol, freq) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
  }

  pickup() { this.tone(880, 0.12, 'triangle', 0.14); this.tone(1318, 0.2, 'triangle', 0.12); }
  boost() { this.noise(0.5, 0.16, 900); this.tone(320, 0.45, 'sawtooth', 0.05, 880); }
  driftReady() { this.tone(1567, 0.16, 'square', 0.05); }
  hit() { this.noise(0.3, 0.22, 300); this.tone(140, 0.35, 'square', 0.12, 60); }
  slip() { this.tone(700, 0.4, 'sine', 0.12, 180); }
  rocket() { this.noise(0.7, 0.12, 1400); }
  count(final) { this.tone(final ? 1046 : 523, final ? 0.6 : 0.25, 'square', 0.1); }
  lap() { this.tone(784, 0.15, 'triangle', 0.13); this.tone(1046, 0.28, 'triangle', 0.13); }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.42, 'triangle', 0.14), i * 150);
    });
  }
}
