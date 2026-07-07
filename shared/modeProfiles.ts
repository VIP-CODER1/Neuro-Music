import type { ModeProfile } from './types.js';

export const MODE_PROFILES: Record<string, ModeProfile> = {
  focus: {
    mode: 'focus',
    label: 'Focus',
    description: 'Light rhythmic motion with gradual intensity increase',
    base: {
      intensity: 0.55,
      density: 0.6,
      tempo_bpm: 90,
      spatial_depth: 0.35,
      harmonic_brightness: 0.65,
    },
    default_layers: ['pad', 'pulse', 'texture', 'melody'],
    default_duration_min: 30,
  },
  calm: {
    mode: 'calm',
    label: 'Calm',
    description: 'Warm pads and gentle ambient textures',
    base: {
      intensity: 0.35,
      density: 0.4,
      tempo_bpm: 65,
      spatial_depth: 0.55,
      harmonic_brightness: 0.45,
    },
    default_layers: ['pad', 'texture', 'melody'],
    default_duration_min: 20,
  },
  sleep: {
    mode: 'sleep',
    label: 'Sleep',
    description: 'Deep drones with progressive wind-down',
    base: {
      intensity: 0.2,
      density: 0.15,
      tempo_bpm: 48,
      spatial_depth: 0.7,
      harmonic_brightness: 0.25,
    },
    default_layers: ['drone', 'pad', 'texture'],
    default_duration_min: 45,
  },
};

export function getModeProfile(mode: string): ModeProfile {
  return MODE_PROFILES[mode] ?? MODE_PROFILES.calm;
}
