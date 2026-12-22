/**
 * Procedural tactile Web Audio engine for hyper-realistic cardboard & wood puzzle foley,
 * soft musical snap chimes, and subtle optional room/hearth/mountain ambience.
 * Zero external audio assets needed; unlocks gracefully on first iOS touch.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.masterGain = null;
    this.ambientGain = null;
    this.ambientNodes = [];
    this.currentSetting = 'winter-cabin';
    this.noiseBuffer = null;
    this.snapStreak = 0;
    this.lastSnapTime = 0;
    this.hearthTimer = null;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.72;
      this.masterGain.connect(this.ctx.destination);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.0;
      this.ambientGain.connect(this.masterGain);

      this.noiseBuffer = this._createNoiseBuffer(2.5);
      this._startAmbientLoop(this.currentSetting);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    if (!this.enabled) return;
    this.ensureContext();
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (this.enabled) {
      this.ensureContext();
      if (this.ambientGain && this.ctx) {
        this.ambientGain.gain.setTargetAtTime(0.11, this.ctx.currentTime, 0.35);
      }
    } else {
      if (this.ambientGain && this.ctx) {
        this.ambientGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.15);
      }
    }
  }

  setSetting(settingId) {
    this.currentSetting = settingId;
    if (this.ctx && this.enabled) {
      this._startAmbientLoop(settingId);
    }
  }

  _createNoiseBuffer(seconds) {
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    // Pink-ish warm noise
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.05) * 2.1;
    }
    return buf;
  }

  _stopAmbientLoop() {
    if (this.hearthTimer) {
      clearInterval(this.hearthTimer);
      this.hearthTimer = null;
    }
    for (const node of this.ambientNodes) {
      try {
        node.stop?.();
        node.disconnect?.();
      } catch {
        // ignore
      }
    }
    this.ambientNodes = [];
  }

  _startAmbientLoop(settingId) {
    if (!this.ctx || !this.noiseBuffer) return;
    this._stopAmbientLoop();

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    if (settingId === 'winter-cabin') {
      filter.type = 'lowpass';
      filter.frequency.value = 260;
      filter.Q.value = 0.8;
    } else if (settingId === 'mountain') {
      filter.type = 'bandpass';
      filter.frequency.value = 480;
      filter.Q.value = 1.6;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 190;
      filter.Q.value = 0.5;
    }

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = settingId === 'mountain' ? 0.14 : 0.22;
    lfoGain.gain.value = settingId === 'mountain' ? 140 : 45;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    src.connect(filter);
    filter.connect(this.ambientGain);

    src.start();
    lfo.start();
    this.ambientNodes.push(src, filter, lfo, lfoGain);

    this.ambientGain.gain.setTargetAtTime(this.enabled ? 0.11 : 0, this.ctx.currentTime, 0.5);

    // Subtle organic fireplace crackles in Winter Cabin
    if (settingId === 'winter-cabin') {
      this.hearthTimer = setInterval(() => {
        if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
        if (Math.random() > 0.42) return;
        this._playHearthCrackle();
      }, 650);
    }
  }

  _playHearthCrackle() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800 + Math.random() * 2400;
    bp.Q.value = 3.5;

    const g = ctx.createGain();
    const peak = 0.014 + Math.random() * 0.018;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032 + Math.random() * 0.025);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 1.8, 0.07);
  }

  playPickup() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Velvety cardboard slide off felt/wood
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(950 + Math.random() * 250, now);
    bp.frequency.exponentialRampToValueAtTime(1600, now + 0.055);
    bp.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 1.5, 0.08);
  }

  playDrop(clusterSize = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm hollow wooden/cardboard tap pitched slightly lower for larger connected clusters
    const pitchScale = Math.max(0.76, 1 - Math.log2(clusterSize) * 0.06);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    const baseFreq = (175 + Math.random() * 28) * pitchScale;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.58, now + 0.05);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.075);

    // Subtle cardboard friction settles
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1350;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.08, now + 0.006);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.masterGain);
    src.start(now, Math.random() * 1.5, 0.06);
  }

  playRotate() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.05);
    bp.Q.value = 2.0;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.1, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 1.5, 0.07);
  }

  playSnap(clusterSize = 2) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Gentle rising pentatonic harmonic streak for calm rewarding feedback
    if (now - this.lastSnapTime < 8) {
      this.snapStreak = Math.min(7, this.snapStreak + 1);
    } else {
      this.snapStreak = 0;
    }
    this.lastSnapTime = now;

    // 1) Crisp tactile wooden-cardboard CLICK
    const clickOsc = ctx.createOscillator();
    clickOsc.type = 'sine';
    clickOsc.frequency.setValueAtTime(420 + Math.random() * 45, now);
    clickOsc.frequency.exponentialRampToValueAtTime(135, now + 0.036);

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.001, now);
    clickGain.gain.linearRampToValueAtTime(0.24, now + 0.003);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

    clickOsc.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.055);

    // 2) Warm marimba/kalimba overtone note
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
    const freq = pentatonic[this.snapStreak % pentatonic.length];

    const chime = ctx.createOscillator();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(freq, now + 0.01);

    const chimeOver = ctx.createOscillator();
    chimeOver.type = 'triangle';
    chimeOver.frequency.setValueAtTime(freq * 2, now + 0.01);

    const cg = ctx.createGain();
    const boost = Math.min(0.14, 0.085 + clusterSize * 0.003);
    cg.gain.setValueAtTime(0.001, now + 0.01);
    cg.gain.linearRampToValueAtTime(boost, now + 0.022);
    cg.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);

    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now + 0.01);
    og.gain.linearRampToValueAtTime(boost * 0.25, now + 0.02);
    og.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);

    chime.connect(cg);
    chimeOver.connect(og);
    cg.connect(this.masterGain);
    og.connect(this.masterGain);

    chime.start(now + 0.01);
    chimeOver.start(now + 0.01);
    chime.stop(now + 0.46);
    chimeOver.stop(now + 0.2);

    // Gentle haptic pulse on supported mobile browsers
    try {
      navigator.vibrate?.(10);
    } catch {
      // ignore
    }
  }

  playSpread() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Cascading flurry of cardboard glides and light wooden taps
    for (let i = 0; i < 8; i++) {
      const t = now + i * 0.055 + Math.random() * 0.02;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 800 + Math.random() * 900;
      bp.Q.value = 1.4;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(t, Math.random() * 1.4, 0.11);
    }
  }

  playHint() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [659.25, 987.77];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.09;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.55);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  playComplete() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Warm, calm Cmaj9 harp-like arpeggio
    const chord = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    chord.forEach((freq, i) => {
      const t = now + i * 0.11;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const harmonic = ctx.createOscillator();
      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 2, t);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 1.55);

      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.001, t);
      hg.gain.linearRampToValueAtTime(0.025, t + 0.02);
      hg.gain.exponentialRampToValueAtTime(0.0008, t + 0.45);

      osc.connect(g);
      harmonic.connect(hg);
      g.connect(this.masterGain);
      hg.connect(this.masterGain);

      osc.start(t);
      harmonic.start(t);
      osc.stop(t + 1.65);
      harmonic.stop(t + 0.5);
    });
  }
}
