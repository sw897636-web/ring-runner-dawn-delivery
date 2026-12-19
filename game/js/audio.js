// audio.js — every sound synthesized live with WebAudio: the little engine's
// putter, ring chimes, parcel thumps and the sad crunch. No audio files.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null, muted = false;

  function ensureStarted() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    ctx = new AudioCtor();

    // Engine: a sawtooth putter through a low-pass, pitch follows throttle.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();

    // Wind: filtered noise that grows with airspeed.
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = noiseBuffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const windSource = ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter).connect(windGain).connect(ctx.destination);
    windSource.start();
    return true;
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  return {
    unlock() { ensureStarted(); },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
      return muted;
    },
    updateEngine(plane) {
      if (!ctx || muted) return;
      const now = ctx.currentTime;
      const rpm = 42 + plane.throttle * 96 + plane.speed * 0.22;
      engineOsc.frequency.setTargetAtTime(plane.crashed ? 30 : rpm, now, 0.08);
      engineGain.gain.setTargetAtTime(
        plane.crashed ? 0 : 0.018 + plane.throttle * 0.05, now, 0.1);
      windGain.gain.setTargetAtTime(
        Math.min(0.055, Math.max(0, plane.speed - 24) * 0.0009), now, 0.15);
    },
    ringChime() { tone(880, 0.34, 'sine', 0.16); tone(1318, 0.42, 'sine', 0.11); },
    missBuzz() { tone(196, 0.28, 'square', 0.05, 164); },
    parcelAway() { tone(620, 0.5, 'sine', 0.07, 240); },
    parcelThump(good) {
      tone(good ? 523 : 220, 0.3, 'triangle', 0.14);
      if (good) tone(784, 0.4, 'triangle', 0.11);
    },
    touchdownThud(hard) { tone(hard > 10 ? 82 : 110, 0.32, 'sine', 0.22, 48); },
    crashCrunch() {
      tone(70, 0.7, 'sawtooth', 0.2, 34);
      tone(140, 0.5, 'square', 0.08, 52);
    },
    fanfare() {
      [523, 659, 784, 1046].forEach((freq, i) => {
        setTimeout(() => tone(freq, 0.5, 'triangle', 0.15), i * 130);
      });
    },
  };
}
