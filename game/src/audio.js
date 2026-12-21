// Synthesised sound, no audio files: engine hum tracks the throttle, wind
// tracks the airspeed, a chime marks a ring, a thud marks the ground.

export function makeAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return false;
    }
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 62;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
    const noise = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 900;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    noise.connect(band).connect(windGain).connect(ctx.destination);
    noise.start();
    return true;
  }

  function tone(freq, seconds, gainValue, type = 'sine') {
    if (!ensure() || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  }

  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; return muted; },
    update(throttle, speedKt) {
      if (!ctx || muted) return;
      engine.frequency.value = 52 + throttle * 88;
      engineGain.gain.value = 0.018 + throttle * 0.05;
      windGain.gain.value = Math.min(0.06, speedKt / 4200);
    },
    ring(perfect) { tone(perfect ? 1180 : 880, 0.35, 0.12); if (perfect) setTimeout(() => tone(1560, 0.4, 0.1), 90); },
    radio() { tone(1320, 0.07, 0.05, 'square'); },
    thud() { tone(58, 0.4, 0.22, 'triangle'); },
    stall() { tone(740, 0.16, 0.07, 'square'); },
  };
}
