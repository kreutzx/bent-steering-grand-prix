// audio.js — all sound synthesized with WebAudio: engine hum, item jingles,
// countdown beeps, storm crackle and a bouncy original race loop. No files.
export class SoundEngine {
  constructor() {
    this.ctx = null; this.muted = false; this.musicStep = 0; this.nextNote = 0;
  }
  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.engineOsc = this.ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
    this.engineFilter = this.ctx.createBiquadFilter(); this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 700;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
  tone(freq, dur = 0.15, type = 'square', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  noise(dur = 0.25, vol = 0.2, freq = 1200) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
    const gain = this.ctx.createGain(); gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master); src.start(t);
  }
  play(name) {
    if (!this.ctx) return;
    switch (name) {
      case 'count': this.tone(440, 0.16, 'square', 0.2); break;
      case 'go': this.tone(880, 0.45, 'square', 0.24); this.tone(1320, 0.45, 'triangle', 0.18, null, 0.02); break;
      case 'coin': this.tone(1245, 0.09, 'square', 0.12); this.tone(1865, 0.16, 'square', 0.12, null, 0.07); break;
      case 'itemBox': [660, 880, 1100].forEach((f, i) => this.tone(f, 0.1, 'triangle', 0.16, null, i * 0.06)); break;
      case 'itemUse': this.tone(520, 0.14, 'triangle', 0.16, 780); break;
      case 'boost': this.noise(0.4, 0.16, 900); this.tone(300, 0.4, 'sawtooth', 0.1, 900); break;
      case 'hit': this.tone(700, 0.5, 'square', 0.16, 140); this.noise(0.3, 0.18, 500); break;
      case 'shieldPop': this.tone(980, 0.2, 'sine', 0.2, 1500); break;
      case 'storm': this.noise(0.7, 0.28, 2400); this.tone(120, 0.7, 'sawtooth', 0.12, 60); break;
      case 'swap': this.tone(400, 0.35, 'sine', 0.2, 1600); this.tone(1600, 0.35, 'sine', 0.14, 400, 0.05); break;
      case 'jump': this.tone(350, 0.4, 'triangle', 0.18, 950); break;
      case 'pitFix': [523, 659, 784].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.16, null, i * 0.08)); break;
      case 'lap': [784, 988, 1175].forEach((f, i) => this.tone(f, 0.14, 'square', 0.14, null, i * 0.09)); break;
      case 'fanfare': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.24, 'square', 0.16, null, i * 0.16)); break;
      default: break;
    }
  }
  updateEngine(speedRatio, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(70 + speedRatio * 230, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1400, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing && !this.muted ? 0.035 + speedRatio * 0.03 : 0, t, 0.1);
    this.updateMusic(racing);
  }
  updateMusic(racing) {
    if (!this.ctx || this.muted || !racing) return;
    const bass = [131, 131, 165, 196, 147, 147, 175, 220];
    const lead = [523, 659, 784, 659, 587, 698, 880, 784];
    while (this.nextNote < this.ctx.currentTime + 0.25) {
      const delay = Math.max(0, this.nextNote - this.ctx.currentTime);
      const step = this.musicStep % 8;
      this.tone(bass[step], 0.2, 'triangle', 0.11, null, delay);
      if (this.musicStep % 2 === 0) this.tone(lead[step], 0.16, 'square', 0.045, null, delay);
      this.musicStep++;
      this.nextNote = Math.max(this.nextNote, this.ctx.currentTime) + 0.21;
    }
  }
}
