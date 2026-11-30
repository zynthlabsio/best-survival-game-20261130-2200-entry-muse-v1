// audio.js — every sound is synthesised in WebAudio: no files, nothing
// borrowed. Thocks and pops for work, a soft pentatonic pluck pattern for
// the day, crickets and wind at night. Sound starts on the first input,
// as browsers require, and a mute toggle lives on the M key.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let musicTimer = 0;
  let noteIndex = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, seconds, type, gain, slideTo) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + seconds);
    amp.gain.setValueAtTime(gain, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(amp).connect(master);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  }

  function noiseBurst(seconds, gain, filterFreq) {
    if (!ctx || muted) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    src.connect(filter).connect(amp).connect(master);
    src.start();
  }

  const SOUNDS = {
    chop: () => { noiseBurst(0.09, 0.5, 900); blip(140, 0.08, 'triangle', 0.25, 70); },
    pick: () => { blip(520, 0.07, 'sine', 0.18, 340); },
    pickup: () => { blip(660, 0.09, 'sine', 0.2, 990); },
    eat: () => { blip(300, 0.12, 'sine', 0.2, 190); noiseBurst(0.05, 0.12, 500); },
    hurt: () => { blip(200, 0.22, 'sawtooth', 0.22, 60); },
    craft: () => { blip(440, 0.1, 'triangle', 0.2); setTimeout(() => blip(587, 0.14, 'triangle', 0.2), 70); },
    build: () => { noiseBurst(0.12, 0.4, 700); blip(180, 0.12, 'triangle', 0.22, 120); },
    wolf: () => { blip(320, 0.5, 'sine', 0.1, 480); },
    fire: () => { noiseBurst(0.3, 0.05, 400); },
  };

  // A slow original melody: a pentatonic figure that breathes in the day
  // and thins to single notes at night.
  const MELODY = [392, 440, 523, 440, 349, 392, 440, 330, 392, 523, 587, 523, 440, 392, 349, 294];

  return {
    unlock: ensure,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    play(name) {
      if (!ensure()) return;
      SOUNDS[name]?.();
    },
    /** Ambient music + nature, called every frame with the time of day. */
    update(dt, darkness) {
      if (!ctx || muted) return;
      musicTimer -= dt;
      if (musicTimer <= 0) {
        musicTimer = darkness > 0.5 ? 2.6 : 1.3;
        const note = MELODY[noteIndex % MELODY.length];
        noteIndex++;
        blip(note, 1.4, 'sine', darkness > 0.5 ? 0.045 : 0.07);
        if (darkness > 0.5 && Math.random() < 0.6) blip(4200 + Math.random() * 800, 0.06, 'sine', 0.015);
        if (darkness <= 0.5 && Math.random() < 0.3) blip(2400 + Math.random() * 600, 0.09, 'sine', 0.02, 1800);
      }
    },
  };
}
