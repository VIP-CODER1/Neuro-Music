import { createHash, randomUUID } from 'crypto';
import type { SessionMode, PhrasePlan, AudioParameters } from '../../shared/types.js';
import { getModeProfile } from '../../shared/modeProfiles.js';

const CHORD_POOLS: Record<SessionMode, string[][]> = {
  focus: [
    ['Am', 'F', 'C', 'G'],
    ['Dm7', 'G7', 'Cmaj7', 'Am7'],
    ['Em', 'C', 'G', 'D'],
    ['Am7', 'Fmaj7', 'Cmaj7', 'G6'],
  ],
  calm: [
    ['Cmaj7', 'Am7', 'Fmaj7', 'G6'],
    ['Dm7', 'G7', 'Em7', 'Am7'],
    ['F', 'Am', 'Em', 'C'],
    ['G6', 'Em7', 'Cmaj7', 'Am7'],
  ],
  sleep: [
    ['Am', 'F', 'C', 'G'],
    ['Dm', 'Am', 'Em', 'Am'],
    ['Fmaj7', 'Cmaj7', 'Am7', 'Em7'],
    ['Am', 'Em', 'F', 'C'],
  ],
};

const MELODY_SCALES: Record<SessionMode, number[]> = {
  focus: [57, 60, 62, 64, 65, 67, 69, 72],
  calm: [48, 52, 55, 57, 60, 62, 64, 67],
  sleep: [45, 48, 50, 52, 55, 57, 60],
};

export function createFallbackPhrase(
  mode: SessionMode,
  params: AudioParameters,
  seed: string,
  recentHashes: string[] = []
): PhrasePlan {
  const profile = getModeProfile(mode);
  const hash = createHash('sha256').update(`${seed}-${Date.now()}`).digest('hex');
  const variant = parseInt(hash.slice(0, 8), 16);

  let attempts = 0;
  let phrase: PhrasePlan;
  do {
    phrase = buildPhrase(mode, params, profile.default_layers, variant + attempts);
    attempts++;
  } while (recentHashes.includes(hashMotif(phrase)) && attempts < 8);

  return phrase;
}

function buildPhrase(
  mode: SessionMode,
  params: AudioParameters,
  defaultLayers: string[],
  variant: number
): PhrasePlan {
  const pools = CHORD_POOLS[mode];
  const chords = pools[variant % pools.length];
  const scale = MELODY_SCALES[mode];
  const noteCount = Math.max(2, Math.floor(2 + params.density * 6));
  const melody = Array.from({ length: noteCount }, (_, i) => ({
    note: scale[(variant + i * 2) % scale.length],
    duration: mode === 'sleep' ? 2 : mode === 'calm' ? 1.5 : 1,
    velocity: 0.3 + params.intensity * 0.4,
  }));

  return {
    phrase_id: randomUUID(),
    bars: 4,
    chords,
    melody,
    layers: {
      pad: defaultLayers.includes('pad'),
      pulse: defaultLayers.includes('pulse') && params.density > 0.35,
      texture: defaultLayers.includes('texture'),
      drone: defaultLayers.includes('drone'),
      melody: defaultLayers.includes('melody') && params.density > 0.2,
    },
    density_hint: params.density,
    brightness_hint: params.harmonic_brightness,
  };
}

function hashMotif(phrase: PhrasePlan): string {
  const key = `${phrase.chords.join('-')}|${phrase.melody.map((n) => n.note).join(',')}`;
  return createHash('md5').update(key).digest('hex').slice(0, 8);
}

export { hashMotif as fallbackHashMotif };
