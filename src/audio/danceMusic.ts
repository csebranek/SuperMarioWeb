/**
 * Synthesized dance loop for the Fusion Frenzy race. Built from Web Audio oscillators and noise,
 * so no audio files are needed: four-on-the-floor kick, offbeat hats, claps, a bass line, and a
 * lead arpeggio over an Am - F - C - G loop at 124 BPM.
 */

const BPM = 124;
const SIXTEENTH_S = 60 / BPM / 4;
/** How far ahead of the audio clock notes are scheduled, in seconds. */
const LOOKAHEAD_S = 0.12;
const TICK_MS = 25;
const MASTER_GAIN = 0.22;

/** One bar per chord (Am, F, C, G): bass root in Hz plus lead chord tones. */
const CHORDS: { root: number; tones: number[] }[] = [
  { root: 110.0, tones: [440.0, 523.25, 659.25] },
  { root: 87.31, tones: [349.23, 440.0, 523.25] },
  { root: 130.81, tones: [523.25, 659.25, 783.99] },
  { root: 98.0, tones: [392.0, 493.88, 587.33] }
];
const SIXTEENTHS_PER_BAR = 16;

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/** A single decaying oscillator note, optionally pitch-swept (used for the kick). */
function blip(
  ctx: AudioContext,
  dest: AudioNode,
  type: OscillatorType,
  freq: number,
  t: number,
  dur: number,
  gain: number,
  sweepTo?: number
): void {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (sweepTo !== undefined) osc.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** A short filtered burst of noise (hats and claps). */
function noiseHit(
  ctx: AudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  t: number,
  dur: number,
  gain: number,
  filterType: BiquadFilterType,
  filterFreq: number
): void {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(g).connect(dest);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

/**
 * Starts the dance loop on the given audio context.
 * Returns a function that fades the music out and stops it.
 */
export function startDanceLoop(ctx: AudioContext): () => void {
  const master = ctx.createGain();
  master.gain.value = MASTER_GAIN;
  master.connect(ctx.destination);
  const noise = makeNoise(ctx);

  let step = 0;
  let nextT = ctx.currentTime + 0.1;

  const schedule = (): void => {
    while (nextT < ctx.currentTime + LOOKAHEAD_S) {
      const n = step++;
      const t = nextT;
      const chord = CHORDS[Math.floor(n / SIXTEENTHS_PER_BAR) % CHORDS.length];

      if (n % 4 === 0) blip(ctx, master, 'sine', 150, t, 0.3, 0.9, 40); // kick on every beat
      if (n % 4 === 2) noiseHit(ctx, master, noise, t, 0.05, 0.25, 'highpass', 7000); // offbeat hat
      if (n % 8 === 4) noiseHit(ctx, master, noise, t, 0.18, 0.45, 'bandpass', 1500); // clap on 2 and 4
      if (n % 2 === 0) blip(ctx, master, 'triangle', chord.root, t, 0.2, 0.35); // bass eighths
      if (n % 2 === 1) blip(ctx, master, 'square', chord.tones[(n >> 1) % 3], t, 0.12, 0.04); // lead

      nextT += SIXTEENTH_S;
    }
  };

  const timer = window.setInterval(schedule, TICK_MS);
  let stopped = false;

  return () => {
    if (stopped) return;
    stopped = true;
    window.clearInterval(timer);
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    window.setTimeout(() => master.disconnect(), 300);
  };
}
