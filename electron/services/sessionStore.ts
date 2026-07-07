import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import Ajv from 'ajv';
import { randomUUID } from 'crypto';
import type { SessionState, UserPreferences, SessionMode } from '../../shared/types.js';

const __schemaDir = dirname(fileURLToPath(import.meta.url));
const sessionSchema = JSON.parse(
  readFileSync(join(__schemaDir, '../../schema/session_state.schema.json'), 'utf-8')
);

const ajv = new Ajv({ strict: false });
const validateSession = ajv.compile(sessionSchema);

const DEFAULT_PREFERENCES: UserPreferences = {
  version: '1.0.0',
  preferred_intensity: 0.5,
  preferred_intensity_by_mode: { focus: 0.55, calm: 0.4, sleep: 0.25 },
  most_used_mode: 'calm',
  mode_usage_count: { focus: 0, calm: 0, sleep: 0 },
  average_session_length_min: 20,
  total_sessions: 0,
  feedback_score_by_mode: { focus: 0, calm: 0, sleep: 0 },
  recent_feedback: [],
};

export class SessionStore {
  private dataDir: string;

  constructor(userDataPath: string) {
    this.dataDir = join(userDataPath, 'neuro-music');
    if (!existsSync(this.dataDir)) mkdirSync(this.dataDir, { recursive: true });
  }

  loadPreferences(): UserPreferences {
    const path = join(this.dataDir, 'preferences.json');
    if (!existsSync(path)) return { ...DEFAULT_PREFERENCES };
    try {
      const raw = readFileSync(path, 'utf-8');
      const parsed = JSON.parse(raw) as UserPreferences;
      return { ...DEFAULT_PREFERENCES, ...parsed };
    } catch {
      return { ...DEFAULT_PREFERENCES };
    }
  }

  savePreferences(prefs: UserPreferences): void {
    writeFileSync(join(this.dataDir, 'preferences.json'), JSON.stringify(prefs, null, 2));
  }

  saveSessionSnapshot(state: SessionState): boolean {
    if (!validateSession(state)) {
      console.warn('Invalid session snapshot:', validateSession.errors);
      return false;
    }
    const dir = join(this.dataDir, 'sessions');
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const file = join(dir, `${state.session_id}.json`);
    writeFileSync(file, JSON.stringify(state, null, 2));
    return true;
  }

  updatePreferencesFromSession(state: SessionState, durationMin: number): UserPreferences {
    const prefs = this.loadPreferences();
    const mode = state.mode;

    prefs.total_sessions += 1;
    prefs.mode_usage_count[mode] = (prefs.mode_usage_count[mode] ?? 0) + 1;

    const counts = prefs.mode_usage_count;
    prefs.most_used_mode = (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'calm') as SessionMode;

    const n = prefs.total_sessions;
    prefs.average_session_length_min = calculateRunningAverage(
      prefs.average_session_length_min, n, durationMin
    );

    const sliderNorm = state.user_signals.intensity_slider / 100;
    prefs.preferred_intensity = calculateRunningAverage(prefs.preferred_intensity, n, sliderNorm);

    prefs.preferred_intensity_by_mode[mode] = calculateRunningAverage(
      prefs.preferred_intensity_by_mode[mode], counts[mode], sliderNorm
    );

    for (const fb of state.user_signals.feedback_events) {
      if (fb.type === 'thumbs_up') prefs.feedback_score_by_mode[mode] += 0.1;
      if (fb.type === 'thumbs_down') prefs.feedback_score_by_mode[mode] -= 0.1;
      prefs.recent_feedback.push({ mode, type: fb.type, timestamp_ms: fb.timestamp_ms });
    }
    prefs.recent_feedback = prefs.recent_feedback.slice(-20);

    this.savePreferences(prefs);
    return prefs;
  }

  createSessionId(): string {
    return randomUUID();
  }
}

export function buildInitialState(
  sessionId: string,
  mode: SessionMode,
  intensitySlider: number,
  targetDurationMin: number,
  params: import('../../shared/types.js').AudioParameters
): SessionState {
  return {
    session_id: sessionId,
    timestamp_ms: Date.now(),
    mode,
    status: 'idle',
    audio_state: {
      playback_status: 'stopped',
      session_duration_ms: 0,
      parameters: params,
      active_layers: [],
      current_phrase: {
        phrase_id: 'pending',
        source: 'fallback',
        bars: 4,
        chords: [],
      },
      phrase_queue_depth: 0,
      transport_position_sec: 0,
    },
    user_signals: {
      intensity_slider: intensitySlider,
      target_duration_min: targetDurationMin,
      focus_timer_progress: 0,
      wind_down_timer_progress: 0,
      feedback_events: [],
      skip_count: 0,
      restart_count: 0,
    },
    adaptation_state: {
      last_trigger: 'session_start',
      last_reason: 'Session initialized',
      target_parameters: params,
      update_interval_ms: 5000,
      llm_available: false,
      generation_mode: 'fallback',
    },
  };
}

function calculateRunningAverage(currentAverage: number, count: number, newValue: number): number {
  if (count <= 0) return newValue; // Should not happen if called correctly
  if (count === 1) return newValue; // This is the first data point for this average
  // Formula: new_avg = old_avg * (n-1)/n + new_value / n
  return (currentAverage * (count - 1) + newValue) / count;
}

export { validateSession };
