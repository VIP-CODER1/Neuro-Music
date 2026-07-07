import type { PhrasePlan } from './types.js';

export const PHRASE_JSON_SCHEMA = {
  type: 'object',
  required: ['phrase_id', 'bars', 'chords', 'melody', 'layers', 'density_hint', 'brightness_hint'],
  properties: {
    phrase_id: { type: 'string' },
    bars: { type: 'number', minimum: 2, maximum: 8 },
    chords: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 8 },
    melody: {
      type: 'array',
      items: {
        type: 'object',
        required: ['note', 'duration'],
        properties: {
          note: { type: 'number', minimum: 36, maximum: 84 },
          duration: { type: 'number', minimum: 0.25, maximum: 4 },
          velocity: { type: 'number', minimum: 0.1, maximum: 1 },
        },
      },
    },
    layers: {
      type: 'object',
      required: ['pad', 'pulse', 'texture', 'drone', 'melody'],
      properties: {
        pad: { type: 'boolean' },
        pulse: { type: 'boolean' },
        texture: { type: 'boolean' },
        drone: { type: 'boolean' },
        melody: { type: 'boolean' },
      },
    },
    density_hint: { type: 'number', minimum: 0, maximum: 1 },
    brightness_hint: { type: 'number', minimum: 0, maximum: 1 },
  },
};

export function buildLLMPrompt(
  mode: string,
  params: { intensity: number; density: number; harmonic_brightness: number },
  elapsedSec: number,
  feedbackSummary: string,
  recentMotifs: string[],
  modeDescription: string
): string {
  return `Compose a ${mode} ambient phrase plan as JSON only.

Mode profile: ${modeDescription}
Current parameters: intensity=${params.intensity.toFixed(2)}, density=${params.density.toFixed(2)}, brightness=${params.harmonic_brightness.toFixed(2)}
Session elapsed: ${Math.floor(elapsedSec)}s
Recent feedback: ${feedbackSummary || 'none'}
Avoid repeating motifs: ${recentMotifs.join(', ') || 'none'}

Output ONLY valid JSON matching this exact structure:
{
  "phrase_id": "unique-id",
  "bars": 4,
  "chords": ["Am7", "Fmaj7", "Cmaj7", "G6"],
  "melody": [{"note": 60, "duration": 1, "velocity": 0.5}],
  "layers": {"pad": true, "pulse": false, "texture": true, "drone": false, "melody": true},
  "density_hint": 0.5,
  "brightness_hint": 0.5
}

Rules:
- Use standard chord symbols (Am, Cmaj7, F, G6, Dm7, Em, etc.)
- Melody notes as MIDI numbers (48-72 range for ambient)
- 4-6 bars, 2-8 melody notes
- Match ${mode} mood: focus=rhythmic/brighter, calm=warm/sparse, sleep=slow/dark/minimal
- No markdown, no explanation, JSON only`;
}

export function extractJsonFromLLMResponse(text: string): unknown {
  const trimmed = text.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No JSON object found');
  return JSON.parse(candidate.slice(start, end + 1));
}

export function hashMotif(phrase: PhrasePlan): string {
  const key = `${phrase.chords.join('-')}|${phrase.melody.map((n) => n.note).join(',')}`;
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash << 5) - hash + key.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(16);
}
