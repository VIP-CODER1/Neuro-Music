export type SessionMode = 'focus' | 'calm' | 'sleep';
export type SessionStatus = 'idle' | 'playing' | 'paused' | 'completed' | 'error';
export type FeedbackType = 'thumbs_up' | 'thumbs_down' | 'skip' | 'restart';
export type AdaptationTrigger =
  | 'session_start'
  | 'elapsed_time'
  | 'intensity_change'
  | 'feedback'
  | 'timer_progress'
  | 'skip'
  | 'restart'
  | 'scheduled_tick';

export interface AudioParameters {
  intensity: number;
  density: number;
  tempo_bpm: number;
  spatial_depth: number;
  harmonic_brightness: number;
}

export interface MelodyNote {
  note: number;
  duration: number;
  velocity?: number;
}

export interface PhrasePlan {
  phrase_id: string;
  bars: number;
  chords: string[];
  melody: MelodyNote[];
  layers: {
    pad: boolean;
    pulse: boolean;
    texture: boolean;
    drone: boolean;
    melody: boolean;
  };
  density_hint: number;
  brightness_hint: number;
}

export interface FeedbackEvent {
  timestamp_ms: number;
  type: FeedbackType;
}

export interface SessionState {
  session_id: string;
  timestamp_ms: number;
  mode: SessionMode;
  status: SessionStatus;
  audio_state: {
    playback_status: 'stopped' | 'playing' | 'paused' | 'transitioning';
    session_duration_ms: number;
    parameters: AudioParameters;
    active_layers: string[];
    current_phrase: {
      phrase_id: string;
      source: 'llm' | 'fallback' | 'cached';
      bars: number;
      chords: string[];
      motif_hash?: string;
      generated_at_ms?: number;
    };
    phrase_queue_depth?: number;
    transport_position_sec?: number;
  };
  user_signals: {
    intensity_slider: number;
    target_duration_min?: number;
    focus_timer_progress?: number;
    wind_down_timer_progress?: number;
    feedback_events: FeedbackEvent[];
    skip_count?: number;
    restart_count?: number;
  };
  adaptation_state: {
    last_trigger: AdaptationTrigger;
    last_reason: string;
    target_parameters: AudioParameters;
    update_interval_ms: number;
    contradiction_frozen_until_ms?: number;
    llm_available?: boolean;
    generation_mode?: 'llm' | 'fallback';
  };
}

export interface UserPreferences {
  version: string;
  preferred_intensity: number;
  preferred_intensity_by_mode: Record<SessionMode, number>;
  most_used_mode: SessionMode;
  mode_usage_count: Record<SessionMode, number>;
  average_session_length_min: number;
  total_sessions: number;
  feedback_score_by_mode: Record<SessionMode, number>;
  recent_feedback: Array<{ mode: SessionMode; type: FeedbackType; timestamp_ms: number }>;
}

export interface ModeProfile {
  mode: SessionMode;
  label: string;
  description: string;
  base: AudioParameters;
  default_layers: string[];
  default_duration_min: number;
}

export interface PlaybackHeartbeat {
  phraseId: string;
  transportTime: number;
  isPlaying: boolean;
  queueDepth: number;
}
