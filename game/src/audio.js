// Last Light Lagoon — all sound is synthesized live with WebAudio.
// No audio files, no network: water, plinks, splashes, a reel that clicks
// faster as tension climbs, and a soft music-box arpeggio that follows
// the evening down. Everything starts on the first user gesture.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = 0;
let chordStep = 0;

// A slow dusk progression: Cmaj9 – Am9 – Fmaj9 – G6, music-box style.
const CHORDS = [
  [261.6, 329.6, 392.0, 493.9, 587.3],
  [220.0, 261.6, 329.6, 392.0, 493.9],
  [174.6, 220.0, 261.6, 329.6, 392.0],
  [196.0, 246.9, 293.7, 392.0, 440.0],
];

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startWater();
  } catch { ctx = null; }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, gain = 0.15, freq = 900, q = 0.8, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

// A looping bed of filtered noise, breathing like small waves on piles.
function startWater() {
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; data[i] = last * 3.2; }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 420;
  const g = ctx.createGain(); g.gain.value = 0.055;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain).connect(g.gain);
  src.connect(filter).connect(g).connect(master);
  src.start(); lfo.start();
}

// Called once a frame; drops a music-box note every couple of seconds,
// sparser as the evening (0..1) deepens toward last light.
export function updateMusic(dt, evening, playing) {
  if (!ctx || muted || !playing) return;
  musicTimer -= dt;
  if (musicTimer > 0) return;
  musicTimer = 1.6 + Math.random() * 1.8 + evening * 1.2;
  const chord = CHORDS[Math.floor(chordStep / 4) % CHORDS.length];
  const note = chord[Math.floor(Math.random() * chord.length)] * (Math.random() < 0.25 ? 2 : 1);
  tone(note, 2.4, 'sine', 0.045);
  tone(note * 3, 0.7, 'sine', 0.008);
  chordStep++;
}

export const sfx = {
  castCharge() { tone(180, 0.25, 'triangle', 0.03, 320); },
  cast() { noise(0.35, 0.06, 1600, 0.6); tone(520, 0.3, 'sine', 0.03, 240); },
  plop() { tone(340, 0.18, 'sine', 0.1, 90); noise(0.18, 0.08, 700); },
  nibble() { tone(880, 0.07, 'sine', 0.05, 660); },
  bite() { tone(1174, 0.16, 'triangle', 0.12); tone(1568, 0.22, 'triangle', 0.1, null, 0.07); noise(0.3, 0.12, 1100); },
  hook(perfect) {
    tone(perfect ? 1318 : 880, 0.2, 'triangle', 0.12);
    if (perfect) { tone(1760, 0.3, 'sine', 0.1, null, 0.08); tone(2637, 0.4, 'sine', 0.06, null, 0.16); }
    noise(0.4, 0.14, 900);
  },
  reelClick(tension) { tone(1400 + tension * 900, 0.03, 'square', 0.012); },
  strain() { tone(196, 0.14, 'sawtooth', 0.035, 185); },
  snap() { noise(0.12, 0.2, 2600, 2); tone(220, 0.4, 'triangle', 0.08, 70, 0.05); },
  escape() { noise(0.5, 0.1, 600); tone(392, 0.5, 'sine', 0.06, 196); },
  catchFish(stars) {
    const base = [523, 659, 784, 1046, 1318];
    for (let i = 0; i < 2 + stars; i++) tone(base[i % base.length] * (i > 4 ? 2 : 1), 0.5, 'triangle', 0.09, null, i * 0.09);
    noise(0.6, 0.1, 800);
  },
  coin() { tone(1568, 0.12, 'square', 0.03); tone(2093, 0.25, 'square', 0.03, null, 0.07); },
  buy() { sfx.coin(); tone(1046, 0.3, 'triangle', 0.07, null, 0.12); },
  deny() { tone(220, 0.18, 'triangle', 0.07, 185); },
  quest() { [659, 880, 1108, 1318].forEach((f, i) => tone(f, 0.45, 'triangle', 0.08, null, i * 0.1)); },
  page() { noise(0.15, 0.05, 2200, 0.5); },
  cat() { tone(740, 0.22, 'sine', 0.06, 980); tone(980, 0.3, 'sine', 0.05, 620, 0.16); },
};
