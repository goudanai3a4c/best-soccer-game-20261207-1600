// Synthesised sound for Floodlit Cup Final — WebAudio only, no audio files.
// One file, one job: whistle, kick, save and crowd-roar effects, plus a mute
// toggle. The context is created on the first user gesture, so autoplay
// rules never block the game.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let noiseBuffer = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      const len = ctx.sampleRate * 2;
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return true;
    } catch {
      return false;
    }
  }

  function tone(freqStart, freqEnd, seconds, type, volume, when = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noise(seconds, filterFreq, volume, when = 0, sweepTo = null) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + seconds);
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + Math.min(0.25, seconds * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
    src.stop(t0 + seconds + 0.05);
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    // Short low thump for a kick or a pass.
    kick(power = 1) {
      if (!ensure()) return;
      tone(150, 48, 0.12, 'sine', 0.5 * power);
      noise(0.06, 900, 0.12 * power);
    },
    // A referee whistle: count blasts (1 kickoff, 2 half-time, 3 full-time).
    whistle(blasts = 1) {
      if (!ensure()) return;
      for (let i = 0; i < blasts; i++) {
        const at = i * 0.45;
        tone(2350, 2150, 0.34, 'square', 0.1, at);
        tone(2480, 2280, 0.34, 'square', 0.06, at);
      }
    },
    // Crowd roar that swells and fades after a goal.
    roar() {
      if (!ensure()) return;
      noise(3.2, 480, 0.5, 0, 700);
      noise(2.2, 1100, 0.18, 0.1);
    },
    // Disappointed "oooh" when the keeper saves.
    groan() {
      if (!ensure()) return;
      noise(0.9, 320, 0.22, 0, 240);
    },
    // Tiny UI click.
    click() {
      if (!ensure()) return;
      tone(880, 660, 0.06, 'triangle', 0.12);
    },
  };
}
