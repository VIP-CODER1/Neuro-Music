import type { SessionSummary } from '../hooks/useNeuroMusic';
import type { UserPreferences } from '@shared/types';

interface Props {
  summary: SessionSummary;
  preferences: UserPreferences | null;
  onDismiss: () => void;
}

export function SessionSummaryModal({ summary, preferences, onDismiss }: Props) {
  return (
    <div className="summary-overlay">
      <div className="summary-card">
        <h2>Session Complete</h2>
        <div className="summary-grid">
          <div>
            <span className="summary-label">Duration</span>
            <span className="summary-value">{summary.durationMin.toFixed(1)} min</span>
          </div>
          <div>
            <span className="summary-label">Mode</span>
            <span className="summary-value">{summary.mode}</span>
          </div>
          <div>
            <span className="summary-label">Feedback events</span>
            <span className="summary-value">{summary.feedbackCount}</span>
          </div>
          <div>
            <span className="summary-label">Generation</span>
            <span className="summary-value">{summary.generationMode}</span>
          </div>
        </div>
        {preferences && (
          <div className="personalization-note">
            <h4>Personalization updated</h4>
            <p>
              Preferred intensity for {summary.mode}:{' '}
              {Math.round(preferences.preferred_intensity_by_mode[summary.mode] * 100)}%
            </p>
            <p>Most used mode: {preferences.most_used_mode}</p>
            <p>Average session: {preferences.average_session_length_min.toFixed(1)} min</p>
          </div>
        )}
        <button type="button" className="btn primary" onClick={onDismiss}>
          Start New Session
        </button>
      </div>
    </div>
  );
}
