import type {
  SessionMode,
  AudioParameters,
  AdaptationTrigger,
  FeedbackType,
  FeedbackEvent,
} from '../../shared/types.js';
import { getModeProfile } from '../../shared/modeProfiles.js';

const UPDATE_INTERVAL_MS = 5000;
const CONTRADICTION_FREEZE_MS = 30000;

// Parameter change limits per tick
const RAMP_MAX_DELTA_NORMAL = 0.15;
const RAMP_MAX_DELTA_TEMPO = 8;

// Feedback influence strengths
const FEEDBACK_BRIGHTNESS_BUMP = 0.05;
const FEEDBACK_DENSITY_BUMP = 0.03;
const FEEDBACK_SOFTEN_FACTOR = 0.08;

export interface AdaptationInput {
  mode: SessionMode;
  elapsedMs: number;
  targetDurationMin: number;
  intensitySlider: number;
  feedbackEvents: FeedbackEvent[];
  lastFeedback?: FeedbackType;
  skipCount: number;
}

export interface AdaptationResult {
  target: AudioParameters;
  trigger: AdaptationTrigger;
  reason: string;
  frozen: boolean;
}

export class AdaptationEngine {
  private current: AudioParameters;
  private contradictionFrozenUntilMs = 0;
  private lastAutoDirection: Partial<AudioParameters> = {};
  private feedbackBias = { brightness: 0, density: 0, tempo: 0 };

  constructor(mode: SessionMode, preferredIntensity?: number) {
    const profile = getModeProfile(mode);
    this.current = { ...profile.base };
    if (preferredIntensity !== undefined) {
      this.current.intensity = clamp(
        profile.base.intensity + (preferredIntensity - 0.5) * 0.25,
        0.1,
        0.9
      );
    }
  }

  getUpdateInterval(): number {
    return UPDATE_INTERVAL_MS;
  }

  getCurrent(): AudioParameters {
    return { ...this.current };
  }

  tick(input: AdaptationInput): AdaptationResult {
    const profile = getModeProfile(input.mode);
    const progress = Math.min(1, input.elapsedMs / (input.targetDurationMin * 60 * 1000));
    const isFrozen = Date.now() < this.contradictionFrozenUntilMs;

    const sliderNorm = input.intensitySlider / 100;
    let target: AudioParameters = { ...this.current };
    let trigger: AdaptationTrigger = 'scheduled_tick';
    let reason = 'Scheduled adaptation tick';

    // 1. Apply user feedback from the last tick
    const feedbackResult = this._applyFeedback(input.lastFeedback, target, isFrozen);
    target = feedbackResult.target;
    if (feedbackResult.trigger) trigger = feedbackResult.trigger;
    if (feedbackResult.reason) reason = feedbackResult.reason;

    // 2. Calculate base targets from slider and feedback bias
    target = this._calculateBaseTargets(target, sliderNorm, profile.base, isFrozen);

    // 3. Apply mode-specific adaptation curves (if not frozen)
    const modeAdaptationResult = this._applyModeAdaptation(target, input.mode, progress, profile.base, isFrozen);
    target = modeAdaptationResult.target;
    // Only override trigger/reason if the mode adaptation is significant
    if (modeAdaptationResult.trigger) trigger = modeAdaptationResult.trigger;
    if (modeAdaptationResult.reason) reason = modeAdaptationResult.reason;

    if (input.elapsedMs < 10000 && !input.lastFeedback) {
      trigger = 'session_start';
      reason = 'Session start — applying mode profile fade-in targets';
    }

    target = this.applyRampLimits(this.current, target);

    // Store the direction of automatic change for contradiction detection
    this.lastAutoDirection = {
      intensity: target.intensity - this.current.intensity,
      density: target.density - this.current.density,
    };

    this.current = target;

    return {
      target,
      trigger,
      reason,
      frozen: isFrozen,
    };
  }

  setIntensitySlider(slider: number, mode: SessionMode): AdaptationResult {
    const profile = getModeProfile(mode);
    const norm = slider / 100;
    const target = this.applyRampLimits(this.current, {
      ...this.current,
      intensity: clamp(norm * 0.8 + profile.base.intensity * 0.2, 0.05, 0.95),
      density: clamp(profile.base.density + (norm - 0.5) * 0.5, 0.05, 0.95),
    });
    this.current = target;
    return {
      target,
      trigger: 'intensity_change',
      reason: `Intensity slider set to ${slider}%`,
      frozen: false,
    };
  }

  private _applyFeedback(
    lastFeedback: FeedbackType | undefined,
    currentTarget: AudioParameters,
    isFrozen: boolean
  ): { target: AudioParameters; trigger?: AdaptationTrigger; reason?: string } {
    let trigger: AdaptationTrigger | undefined;
    let reason: string | undefined;
    let target = { ...currentTarget };

    switch (lastFeedback) {
      case 'thumbs_up':
        this.feedbackBias.brightness += FEEDBACK_BRIGHTNESS_BUMP;
        this.feedbackBias.density += FEEDBACK_DENSITY_BUMP;
        trigger = 'feedback';
        reason = 'Positive feedback — increasing brightness and density';
        break;
      case 'thumbs_down':
        this.feedbackBias.brightness -= FEEDBACK_SOFTEN_FACTOR;
        this.feedbackBias.density -= FEEDBACK_SOFTEN_FACTOR;
        this.feedbackBias.tempo -= 3;
        if (!isFrozen && this.detectContradiction()) {
          this.contradictionFrozenUntilMs = Date.now() + CONTRADICTION_FREEZE_MS;
          reason = 'Contradictory feedback — pausing auto-ramp for 30s';
        } else {
          trigger = 'feedback';
          reason = 'Negative feedback — softening texture and tempo';
        }
        break;
      case 'skip':
        trigger = 'skip';
        reason = 'Skip requested — shifting density and brightness';
        target.density = clamp(target.density + 0.1, 0.05, 0.95);
        target.harmonic_brightness = clamp(target.harmonic_brightness + 0.05, 0.1, 0.9);
        break;
      case 'restart':
        trigger = 'restart';
        reason = 'Session restart — resetting to mode baseline';
        // This will be handled by the main process re-creating the session.
        // We just signal the trigger.
        break;
    }
    return { target, trigger, reason };
  }

  private _calculateBaseTargets(
    target: AudioParameters,
    sliderNorm: number,
    base: AudioParameters,
    isFrozen: boolean
  ): AudioParameters {
    const newTarget = { ...target };
    newTarget.intensity = clamp(sliderNorm * 0.7 + base.intensity * 0.3 + this.feedbackBias.density * 0.1, 0.05, 0.95);
    newTarget.density = clamp(base.density + (sliderNorm - 0.5) * 0.4 + this.feedbackBias.density + (isFrozen ? 0 : 0), 0.05, 0.95);
    newTarget.harmonic_brightness = clamp(base.harmonic_brightness + this.feedbackBias.brightness, 0.1, 0.9);
    return newTarget;
  }

  private _applyModeAdaptation(
    currentTarget: AudioParameters,
    mode: SessionMode,
    progress: number,
    base: AudioParameters,
    isFrozen: boolean
  ): { target: AudioParameters; trigger?: AdaptationTrigger; reason?: string } {
    if (isFrozen) return { target: currentTarget };

    let target = { ...currentTarget };
    let trigger: AdaptationTrigger | undefined;
    let reason: string | undefined;

    if (mode === 'focus' && progress > 0.05) {
      const focusBoost = progress < 0.7 ? progress * 0.25 : 0.25 - (progress - 0.7) * 0.1;
      target.intensity = clamp(target.intensity + focusBoost, 0.1, 0.85);
      target.tempo_bpm = clamp(base.tempo_bpm + progress * 15 + this.feedbackBias.tempo, 70, 120);
      target.density = clamp(target.density + progress * 0.15, 0.2, 0.85);
      trigger = 'timer_progress';
      reason = `Focus timer ${Math.round(progress * 100)}% — ramping intensity and pulse`;
    } else if (mode === 'sleep' && progress > 0.05) {
      target.intensity = clamp(base.intensity * (1 - progress * 0.5), 0.05, 0.4);
      target.density = clamp(base.density * (1 - progress * 0.6), 0.05, 0.3);
      target.tempo_bpm = clamp(base.tempo_bpm - progress * 12, 40, 55);
      target.spatial_depth = clamp(base.spatial_depth + progress * 0.2, 0.3, 0.95);
      target.harmonic_brightness = clamp(base.harmonic_brightness - progress * 0.15, 0.1, 0.4);
      trigger = 'elapsed_time';
      reason = `Sleep wind-down ${Math.round(progress * 100)}% — reducing density and tempo`;
    } else if (mode === 'calm') {
      target.spatial_depth = clamp(base.spatial_depth + Math.sin(progress * Math.PI) * 0.1, 0.2, 0.8);
      target.tempo_bpm = clamp(base.tempo_bpm + this.feedbackBias.tempo, 55, 80);
      trigger = 'elapsed_time';
      reason = 'Calm session — gentle spatial drift';
    }

    return { target, trigger, reason };
  }

  private detectContradiction(): boolean {
    const isRampingUp = (this.lastAutoDirection.intensity ?? 0) > 0.01 || (this.lastAutoDirection.density ?? 0) > 0.01;
    const isRequestingDown = this.feedbackBias.density < -0.05;
    return isRampingUp && isRequestingDown;
  }

  private applyRampLimits(from: AudioParameters, to: AudioParameters): AudioParameters {
    return {
      intensity: clampWithDelta(from.intensity, to.intensity, RAMP_MAX_DELTA_NORMAL),
      density: clampWithDelta(from.density, to.density, RAMP_MAX_DELTA_NORMAL),
      tempo_bpm: clampWithDelta(from.tempo_bpm, to.tempo_bpm, RAMP_MAX_DELTA_TEMPO),
      spatial_depth: clampWithDelta(from.spatial_depth, to.spatial_depth, RAMP_MAX_DELTA_NORMAL),
      harmonic_brightness: clampWithDelta(from.harmonic_brightness, to.harmonic_brightness, RAMP_MAX_DELTA_NORMAL),
    };
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function clampWithDelta(from: number, to: number, maxDelta: number): number {
  const delta = to - from;
  if (Math.abs(delta) <= maxDelta) return to;
  return from + Math.sign(delta) * maxDelta;
}

export { UPDATE_INTERVAL_MS };
