// Tumbleworks sounds: everything is synthesized with WebAudio, no audio files.
// A tiny helper builds short blips, thuds and booms from oscillators and noise.
export function createAudio() {
  return { ctx: null, enabled: true, master: null };
}

function ensure(audio) {
  if (!audio.enabled) return null;
  try {
    if (!audio.ctx) {
      const Ctx = window.AudioContext ?? window.webkitAudioContext;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.4;
      audio.master.connect(audio.ctx.destination);
    }
    if (audio.ctx.state === 'suspended') void audio.ctx.resume();
    return audio.ctx;
  } catch {
    return null;
  }
}

function tone(audio, freq, dur, type = 'sine', vol = 0.5, slideTo = null, delay = 0) {
  const ctx = ensure(audio);
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(audio.master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(audio, dur, vol = 0.5, low = 400, delay = 0) {
  const ctx = ensure(audio);
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = low;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audio.master);
  src.start(t0);
}

export const sfx = {
  click(audio) { tone(audio, 660, 0.06, 'triangle', 0.25); },
  place(audio) { tone(audio, 300, 0.09, 'triangle', 0.35, 180); noise(audio, 0.05, 0.12, 1200); },
  thud(audio, strength = 1) {
    const v = Math.min(1, strength);
    tone(audio, 110, 0.12, 'sine', 0.3 * v, 55);
    noise(audio, 0.08, 0.2 * v, 500);
  },
  bounce(audio) { tone(audio, 240, 0.1, 'sine', 0.3, 420); },
  pop(audio) { tone(audio, 520, 0.09, 'sine', 0.35, 900); noise(audio, 0.06, 0.15, 2000); },
  glass(audio) {
    tone(audio, 1900, 0.25, 'sine', 0.18, 900);
    tone(audio, 2600, 0.18, 'sine', 0.1, 1400, 0.03);
    noise(audio, 0.2, 0.2, 5000);
  },
  boom(audio) {
    tone(audio, 90, 0.5, 'sine', 0.7, 30);
    noise(audio, 0.45, 0.6, 900);
    tone(audio, 55, 0.6, 'triangle', 0.4, 28, 0.05);
  },
  portal(audio) { tone(audio, 700, 0.22, 'sine', 0.25, 1400); tone(audio, 1400, 0.18, 'sine', 0.12, 500, 0.08); },
  star(audio) { tone(audio, 880, 0.12, 'sine', 0.3); tone(audio, 1320, 0.2, 'sine', 0.25, null, 0.1); },
  win(audio) {
    [523, 659, 784, 1047].forEach((f, i) => tone(audio, f, 0.28, 'triangle', 0.3, null, i * 0.11));
  },
  lose(audio) { tone(audio, 320, 0.3, 'sawtooth', 0.2, 160); },
};
