(function (global) {
  'use strict';

  const TacticalArena = (global.TacticalArena = global.TacticalArena || {});

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this.noiseBuffer = null;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.noiseBuffer = this._createNoiseBuffer(this.ctx);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    _createNoiseBuffer(ctx) {
      const len = ctx.sampleRate * 0.5;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    _playNoise(duration, filterFreq, filterType, volume, pitchDecay) {
      const ctx = this.ensureContext();
      if (!ctx || !this.noiseBuffer) return;

      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType || 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, now);
      if (pitchDecay) {
        filter.frequency.exponentialRampToValueAtTime(Math.max(80, filterFreq * 0.25), now + duration);
      }

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      src.start(now);
      src.stop(now + duration);
    }

    _playTone(freqStart, freqEnd, duration, type, volume) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
      }

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + duration);
    }

    playShot(weaponId) {
      if (this.muted) return;
      switch (weaponId) {
        case 'shotgun':
          this._playNoise(0.22, 900, 'lowpass', 0.28, true);
          this._playTone(150, 42, 0.16, 'sawtooth', 0.2);
          break;
        case 'dmr':
          this._playNoise(0.18, 2200, 'bandpass', 0.24, true);
          this._playTone(260, 55, 0.14, 'square', 0.16);
          break;
        case 'smg':
          this._playNoise(0.06, 1900, 'bandpass', 0.12, true);
          this._playTone(210, 90, 0.05, 'triangle', 0.09);
          break;
        case 'rifle':
        default:
          this._playNoise(0.09, 1500, 'bandpass', 0.16, true);
          this._playTone(185, 68, 0.075, 'sawtooth', 0.12);
          break;
      }
    }

    playReload() {
      if (this.muted) return;
      this._playTone(520, 740, 0.06, 'square', 0.06);
      setTimeout(() => {
        if (!this.muted) this._playTone(760, 960, 0.07, 'triangle', 0.07);
      }, 90);
    }

    playEmpty() {
      if (this.muted) return;
      this._playTone(900, 500, 0.03, 'square', 0.05);
    }

    playHit(isKill) {
      if (this.muted) return;
      if (isKill) {
        this._playTone(620, 980, 0.12, 'triangle', 0.13);
      } else {
        this._playTone(1150, 750, 0.045, 'sine', 0.08);
      }
    }

    playWallHit() {
      if (this.muted) return;
      this._playNoise(0.04, 2400, 'highpass', 0.05, false);
    }

    playCrateBreak() {
      if (this.muted) return;
      this._playNoise(0.18, 600, 'lowpass', 0.2, true);
      this._playTone(140, 45, 0.14, 'square', 0.11);
    }

    playPickup() {
      if (this.muted) return;
      this._playTone(520, 780, 0.08, 'sine', 0.1);
      setTimeout(() => {
        if (!this.muted) this._playTone(780, 1040, 0.1, 'sine', 0.09);
      }, 65);
    }

    playDash() {
      if (this.muted) return;
      this._playNoise(0.11, 800, 'bandpass', 0.12, true);
    }

    playHurt() {
      if (this.muted) return;
      this._playTone(170, 70, 0.11, 'sawtooth', 0.14);
    }

    playBanner() {
      if (this.muted) return;
      this._playTone(330, 440, 0.14, 'triangle', 0.1);
      setTimeout(() => {
        if (!this.muted) this._playTone(440, 660, 0.22, 'triangle', 0.11);
      }, 110);
    }
  }

  TacticalArena.SoundEngine = SoundEngine;
})(window);
