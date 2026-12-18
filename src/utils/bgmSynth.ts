import type { BgMusicId } from '../types/studio';

/**
 * Generates clean, royalty-free procedural background music via Web Audio API
 * so preview and client-side video export work 100% offline/no-CDN with zero cost.
 */
export function renderProceduralBgmBuffer(
  ctx: BaseAudioContext,
  track: BgMusicId,
  durationSec: number
): AudioBuffer | null {
  if (track === 'none' || durationSec <= 0) return null;

  const sampleRate = ctx.sampleRate;
  const totalSamples = Math.ceil(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, totalSamples, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  const bpm = track === 'upbeat-shop' ? 120 : track === 'chill-review' ? 96 : 84;
  const beatSec = 60 / bpm;

  // Pleasant major7 / pentatonic chord progressions
  const progressions: Record<Exclude<BgMusicId, 'none'>, number[][]> = {
    'upbeat-shop': [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 392.0],  // G6
    ],
    'chill-review': [
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [196.0, 246.94, 293.66, 349.23], // G7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
    ],
    'lofi-warm': [
      [233.08, 293.66, 349.23, 440.0], // Bbmaj7
      [196.0, 233.08, 293.66, 349.23], // Gm7
      [261.63, 311.13, 392.0, 466.16], // Cm7
      [174.61, 220.0, 261.63, 311.13], // F7
    ],
  };

  const chords = progressions[track];
  const barSec = beatSec * 4;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barSec) % chords.length;
    const beatPos = (t % beatSec) / beatSec;
    const barPos = (t % barSec) / barSec;
    const chord = chords[barIdx];

    // Warm electric-piano pad
    let pad = 0;
    const padEnv = Math.min(1, barPos * 10) * Math.exp(-barPos * 1.15);
    for (let n = 0; n < chord.length; n++) {
      const f = chord[n];
      pad += Math.sin(2 * Math.PI * f * t) * 0.12 + Math.sin(4 * Math.PI * f * t) * 0.025;
    }
    pad *= padEnv;

    // Gentle plucked arpeggio on eighth notes
    const eighthIdx = Math.floor(t / (beatSec / 2));
    const eighthPos = (t % (beatSec / 2)) / (beatSec / 2);
    const arpFreq = chord[eighthIdx % chord.length] * 2;
    const arpEnv = Math.exp(-eighthPos * 7.5);
    const pluck =
      track === 'lofi-warm'
        ? Math.sin(2 * Math.PI * arpFreq * 0.5 * t) * arpEnv * 0.08
        : Math.sin(2 * Math.PI * arpFreq * t) * arpEnv * 0.1;

    // Soft kick on beats 1 & 3 (or every beat for upbeat)
    let kick = 0;
    const beatInBar = Math.floor((t % barSec) / beatSec);
    const triggerKick =
      track === 'upbeat-shop' ? true : beatInBar === 0 || beatInBar === 2;
    if (triggerKick && beatPos < 0.25) {
      const kEnv = Math.exp(-beatPos * 22);
      const kFreq = 110 * Math.exp(-beatPos * 14) + 46;
      kick = Math.sin(2 * Math.PI * kFreq * beatPos * beatSec) * kEnv * 0.22;
    }

    // Soft hi-hat shimmer on off-beats
    const hatEnv = Math.exp(-Math.abs(eighthPos - 0.02) * 38);
    const noise = Math.sin(i * 12.9898) * 43758.5453;
    const white = (noise - Math.floor(noise)) * 2 - 1;
    const hat = eighthIdx % 2 === 1 ? white * hatEnv * 0.032 : 0;

    // Fade in / fade out
    const fadeIn = Math.min(1, t / 0.35);
    const fadeOut = Math.min(1, Math.max(0, (durationSec - t) / 0.5));
    const master = fadeIn * fadeOut * 0.72;

    const mono = (pad + kick + hat) * master;
    left[i] = Math.max(-0.95, Math.min(0.95, mono + pluck * master * 0.9));
    right[i] = Math.max(-0.95, Math.min(0.95, mono + pluck * master * 1.1));
  }

  return buffer;
}
