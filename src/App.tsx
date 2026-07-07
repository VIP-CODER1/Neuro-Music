import { useNeuroMusic } from './hooks/useNeuroMusic';
import { ModeSelector } from './components/ModeSelector';
import { AdaptationIndicators } from './components/AdaptationIndicators';
import { SessionSummaryModal } from './components/SessionSummary';

function formatTime(ms: number): string {
  const sec = Math.floor(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function App() {
  const {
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
    modeProfiles,
  } = useNeuroMusic();

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>Neuro Music</h1>
          <p className="subtitle">Adaptive AI soundscapes — Focus · Calm · Sleep</p>
        </div>
        <div className="status-pills">
          <span className={`pill ${llmStatus?.available ? 'ok' : 'warn'}`}>
            {llmStatus?.available ? `Ollama · ${llmStatus.model}` : 'Ollama offline · fallback mode'}
          </span>
          {sessionState && (
            <span className="pill">{sessionState.status}</span>
          )}
        </div>
      </header>

      <main className="main">
        <section className="panel session-setup">
          <h2>Session</h2>
          <ModeSelector
            selected={selectedMode}
            onSelect={setSelectedMode}
            profiles={modeProfiles}
            disabled={isActive}
          />

          <div className="controls-row">
            <label className="control">
              <span>Intensity {intensity}%</span>
              <input
                type="range"
                min={5}
                max={95}
                value={intensity}
                onChange={(e) => handleIntensity(Number(e.target.value))}
                disabled={false}
              />
            </label>
            <label className="control">
              <span>Duration {durationMin} min</span>
              <input
                type="range"
                min={5}
                max={60}
                value={durationMin}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                disabled={isActive}
              />
            </label>
          </div>

          {preferences && !isActive && (
            <p className="personalization-hint">
              Personalized default for {selectedMode}:{' '}
              {Math.round(preferences.preferred_intensity_by_mode[selectedMode] * 100)}% intensity
              {preferences.total_sessions > 0 && ` · ${preferences.total_sessions} prior sessions`}
            </p>
          )}

          <div className="transport-controls">
            {!isActive && (
              <button type="button" className="btn primary large" onClick={() => void startSession()}>
                Start Session
              </button>
            )}
            {isPlaying && (
              <button type="button" className="btn" onClick={() => void pauseSession()}>
                Pause
              </button>
            )}
            {isPaused && (
              <button type="button" className="btn primary" onClick={() => void resumeSession()}>
                Resume
              </button>
            )}
            {isActive && (
              <button type="button" className="btn danger" onClick={() => void stopSession()}>
                End Session
              </button>
            )}
          </div>

          {sessionState && (
            <div className="session-progress">
              <div className="progress-header">
                <span>Session progress</span>
                <span>
                  {formatTime(sessionState.audio_state.session_duration_ms)} / {durationMin}:00
                </span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
              </div>
              {sessionState.audio_state.current_phrase.chords.length > 0 && (
                <p className="phrase-info">
                  Now playing: {sessionState.audio_state.current_phrase.chords.join(' → ')} ·{' '}
                  {sessionState.audio_state.current_phrase.source}
                </p>
              )}
            </div>
          )}
        </section>

        <section className="panel feedback-panel">
          <h2>Feedback</h2>
          <div className="feedback-buttons">
            <button
              type="button"
              className="btn feedback"
              disabled={!isActive}
              onClick={() => void sendFeedback('thumbs_up')}
            >
              👍 More like this
            </button>
            <button
              type="button"
              className="btn feedback"
              disabled={!isActive}
              onClick={() => void sendFeedback('thumbs_down')}
            >
              👎 Too much
            </button>
            <button
              type="button"
              className="btn feedback"
              disabled={!isActive}
              onClick={() => void sendFeedback('skip')}
            >
              Skip phrase
            </button>
            <button
              type="button"
              className="btn feedback"
              disabled={!isActive}
              onClick={() => void sendFeedback('restart')}
            >
              Restart flow
            </button>
          </div>
          <AdaptationIndicators state={sessionState} adaptationReason={adaptationReason} />
        </section>
      </main>

      <footer className="footer">
        <p>
          Example: “Start a 30-minute focus session with low distraction, light rhythmic motion, and gradual
          intensity increase.”
        </p>
      </footer>

      {summary && (
        <SessionSummaryModal
          summary={summary}
          preferences={preferences}
          onDismiss={() => window.location.reload()}
        />
      )}
    </div>
  );
}
