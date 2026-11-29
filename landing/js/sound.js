/**
 * Xen — Signal Matrix Sonic Palette (Web Audio API)
 * Strictly opt-in (off by default). Zero audio nodes created before user gesture.
 */

class XenSoundEngine {
  constructor() {
    this.enabled = false;
    this.volume = 0.35;
    this.ctx = null;
    this.listeners = new Set();
  }

  ensureContext() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(next) {
    this.enabled = Boolean(next);
    if (this.enabled) {
      this.ensureContext();
      this.playLockChord();
    }
    this.notify();
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, Number(val)));
    this.notify();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    for (const fn of this.listeners) fn(this.enabled, this.volume);
  }

  tone({ freq = 440, endFreq = null, duration = 0.08, type = 'sine', gainPeak = 0.16, delay = 0 }) {
    if (!this.enabled || this.volume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }
    const peak = Math.min(0.25, gainPeak * this.volume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playClick() {
    this.tone({ freq: 680, endFreq: 420, duration: 0.045, type: 'triangle', gainPeak: 0.12 });
  }

  playStep() {
    this.tone({ freq: 520, endFreq: 560, duration: 0.055, type: 'sine', gainPeak: 0.11 });
  }

  playLockChord() {
    this.tone({ freq: 440, duration: 0.14, type: 'sine', gainPeak: 0.12, delay: 0 });
    this.tone({ freq: 660, duration: 0.18, type: 'sine', gainPeak: 0.1, delay: 0.045 });
  }

  playAlert() {
    this.tone({ freq: 310, endFreq: 240, duration: 0.12, type: 'sawtooth', gainPeak: 0.08 });
  }
}

export const xenSound = new XenSoundEngine();
