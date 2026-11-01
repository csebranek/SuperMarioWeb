import Phaser from 'phaser';

/**
 * Short sound effects synthesized with Web Audio, so no audio files are needed.
 */

/** Electric buzz with a falling pitch, played when the player takes a hit. No-op without Web Audio. */
export function playHurtSound(sm: Phaser.Sound.BaseSoundManager): void {
  if (!(sm instanceof Phaser.Sound.WebAudioSoundManager)) return;
  const ctx = sm.context;
  void ctx.resume();

  const t = ctx.currentTime;
  const dur = 0.35;

  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
  out.gain.exponentialRampToValueAtTime(0.001, t + dur);
  out.connect(ctx.destination);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 1400;
  filter.connect(out);

  // Two slightly detuned square waves make the buzz; the pitch drops to sound like a "bzzt".
  for (const detune of [0, 9]) {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(260, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + dur);
    osc.detune.value = detune;
    osc.connect(filter);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }
}

/** Short bow twang played when an arrow is loosed. No-op without Web Audio. */
export function playBowSound(sm: Phaser.Sound.BaseSoundManager): void {
  if (!(sm instanceof Phaser.Sound.WebAudioSoundManager)) return;
  const ctx = sm.context;
  void ctx.resume();

  const t = ctx.currentTime;
  const dur = 0.18;

  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
  out.gain.exponentialRampToValueAtTime(0.001, t + dur);
  out.connect(ctx.destination);

  // A falling triangle-wave sweep sounds like a string snapping forward.
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(700, t);
  osc.frequency.exponentialRampToValueAtTime(160, t + dur);
  osc.connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

/** Quick descending blip played when an arrow destroys a sea creature. No-op without Web Audio. */
export function playPopSound(sm: Phaser.Sound.BaseSoundManager): void {
  if (!(sm instanceof Phaser.Sound.WebAudioSoundManager)) return;
  const ctx = sm.context;
  void ctx.resume();

  const t = ctx.currentTime;
  const dur = 0.14;

  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(0.15, t + 0.01);
  out.gain.exponentialRampToValueAtTime(0.001, t + dur);
  out.connect(ctx.destination);

  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.setValueAtTime(880, t);
  osc.frequency.exponentialRampToValueAtTime(220, t + dur);
  osc.connect(out);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
