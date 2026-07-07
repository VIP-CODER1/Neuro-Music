import { useCallback, useEffect, useRef, useState } from 'react';
import type { SessionMode, SessionState, UserPreferences, PhrasePlan } from '@shared/types';
import { MODE_PROFILES } from '@shared/modeProfiles';
import { audioEngine } from '../audio/AudioEngine';

// Check if we're running in Electron
const isElectron = typeof window !== 'undefined' && !!(window as any).neuroMusic;

export interface SessionSummary {
  durationMin: number;
  mode: SessionMode;
  feedbackCount: number;
  generationMode: string;
}

export function useNeuroMusic() {
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [sessionState, setSessionState] = useState<SessionState | null>(null);
  const [llmStatus, setLlmStatus] = useState<{ available: boolean; model: string } | null>(null);
  const [adaptationReason, setAdaptationReason] = useState('');
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [selectedMode, setSelectedMode] = useState<SessionMode>('focus');
  const [intensity, setIntensity] = useState(55);
  const [durationMin, setDurationMin] = useState(30);
  const intensityDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!isElectron) {
      console.warn('Not running in Electron - using mock data');
      setPreferences({
        version: '1.0.0',
        preferred_intensity: 0.5,
        preferred_intensity_by_mode: { focus: 0.55, calm: 0.4, sleep: 0.25 },
        most_used_mode: 'focus',
        mode_usage_count: { focus: 0, calm: 0, sleep: 0 },
        average_session_length_min: 20,
        total_sessions: 0,
        feedback_score_by_mode: { focus: 0, calm: 0, sleep: 0 },
        recent_feedback: [],
      });
      setLlmStatus({ available: false, model: 'llama3.2:3b' });
      return;
    }

    void window.neuroMusic.getPreferences().then(setPreferences);
    void window.neuroMusic.checkLLM().then(setLlmStatus);

    const unsubState = window.neuroMusic.onSessionState(setSessionState);
    const unsubPhrase = window.neuroMusic.onPhraseReady(({ phrase }: { phrase: PhrasePlan }) => {
      audioEngine.enqueuePhrase(phrase);
    });
    const unsubAdapt = window.neuroMusic.onAdaptationUpdate((data: { reason?: string; target?: SessionState['audio_state']['parameters'] }) => {
      if (data.reason) setAdaptationReason(data.reason);
      if (data.target) audioEngine.rampParameters(data.target);
    });
    const unsubEnd = window.neuroMusic.onSessionEnded((data: { state: SessionState; durationMin: number }) => {
      void audioEngine.stop();
      setSummary({
        durationMin: data.durationMin,
        mode: data.state.mode,
        feedbackCount: data.state.user_signals.feedback_events.length,
        generationMode: data.state.adaptation_state.generation_mode ?? 'fallback',
      });
      void window.neuroMusic.getPreferences().then(setPreferences);
    });

    return () => {
      unsubState();
      unsubPhrase();
      unsubAdapt();
      unsubEnd();
      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    };
  }, []);

  useEffect(() => {
    if (preferences) {
      const pref = preferences.preferred_intensity_by_mode[selectedMode];
      setIntensity(Math.round(pref * 100));
    }
  }, [preferences, selectedMode]);

  const pollPhrase = useCallback(async () => {
    if (!isElectron) return;
    let phrase: PhrasePlan | null = await window.neuroMusic.consumePhrase();
    while (phrase) {
      audioEngine.enqueuePhrase(phrase);
      phrase = await window.neuroMusic.consumePhrase();
    }
  }, []);

  const startSession = useCallback(async () => {
    if (!isElectron) {
      console.warn('Not running in Electron - session start mocked');
      setSummary(null);
      return;
    }

    setSummary(null);
    const state = await window.neuroMusic.startSession({
      mode: selectedMode,
      intensity,
      durationMin,
    });
    setSessionState(state);
    await audioEngine.start(state.audio_state.parameters);
    await pollPhrase();

    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    heartbeatRef.current = setInterval(() => {
      window.neuroMusic.sendHeartbeat({
        phraseId: audioEngine.getCurrentPhraseId(),
        transportTime: audioEngine.getTransportTime(),
        isPlaying: audioEngine.isPlaying(),
        queueDepth: audioEngine.getQueueDepth(),
      });
    }, 2000);
  }, [selectedMode, intensity, durationMin, pollPhrase]);

  const pauseSession = useCallback(async () => {
    if (!isElectron) return;
    audioEngine.pause();
    await window.neuroMusic.pauseSession();
  }, []);

  const resumeSession = useCallback(async () => {
    if (!isElectron) return;
    audioEngine.resume();
    await window.neuroMusic.resumeSession();
  }, []);

  const stopSession = useCallback(async () => {
    if (!isElectron) return;
    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    await window.neuroMusic.stopSession();
  }, []);

  const handleIntensity = useCallback((value: number) => {
    setIntensity(value);
    if (!isElectron) return;
    if (intensityDebounce.current) clearTimeout(intensityDebounce.current);
    intensityDebounce.current = setTimeout(() => {
      void window.neuroMusic.setIntensity(value);
    }, 200);
  }, []);

  const sendFeedback = useCallback(async (type: 'thumbs_up' | 'thumbs_down' | 'skip' | 'restart') => {
    if (!isElectron) return;
    await window.neuroMusic.sendFeedback(type);
    if (type === 'skip' || type === 'restart') {
      await pollPhrase();
    }
  }, [pollPhrase]);

  const isPlaying = sessionState?.status === 'playing';
  const isPaused = sessionState?.status === 'paused';
  const isActive = isPlaying || isPaused;

  const progress = sessionState
    ? Math.min(
        1,
        sessionState.audio_state.session_duration_ms /
          ((sessionState.user_signals.target_duration_min ?? 20) * 60 * 1000)
      )
    : 0;

  return {
    preferences,
    sessionState,
    llmStatus,
    adaptationReason,
    summary,
    selectedMode,
    setSelectedMode,
    intensity,
    durationMin,
    setDurationMin,
    handleIntensity,
    startSession,
    pauseSession,
    resumeSession,
    stopSession,
    sendFeedback,
    isPlaying,
    isPaused,
    isActive,
    progress,
    modeProfiles: MODE_PROFILES,
  };
}
