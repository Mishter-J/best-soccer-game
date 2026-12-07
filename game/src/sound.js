// Sunset Strikers — every sound is synthesized with WebAudio.
// One job: whistle, kick, crowd and click, made from oscillators and noise,
// so the game ships no audio files and never touches the network.

export function createSound() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function tone(freq, dur, type, vol, slideTo) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, lowFreq, highFreq) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = lowFreq;
    filter.Q.value = 0.6;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
    void highFreq;
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    click() {
      tone(660, 0.07, 'triangle', 0.25);
    },
    kick(power) {
      tone(150 + power * 60, 0.12, 'sine', 0.5, 55);
      noise(0.08, 0.18, 900, 0);
    },
    bounce() {
      tone(220, 0.06, 'sine', 0.2, 110);
    },
    whistle(long) {
      tone(2350, long ? 0.9 : 0.28, 'square', 0.12);
      tone(2480, long ? 0.9 : 0.28, 'square', 0.07);
      if (long) {
        setTimeout(() => tone(2350, 0.5, 'square', 0.12), 1000);
      }
    },
    cheer() {
      noise(1.6, 0.5, 700, 0);
      noise(1.2, 0.35, 1400, 0);
      tone(523, 0.5, 'triangle', 0.08);
      tone(659, 0.5, 'triangle', 0.08);
      tone(784, 0.7, 'triangle', 0.08);
    },
    groan() {
      noise(0.7, 0.22, 400, 0);
      tone(196, 0.5, 'sawtooth', 0.05, 130);
    },
  };
}
