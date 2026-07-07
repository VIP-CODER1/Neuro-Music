import type { SessionMode } from '@shared/types';
import type { ModeProfile } from '@shared/types';

interface Props {
  selected: SessionMode;
  onSelect: (mode: SessionMode) => void;
  profiles: Record<string, ModeProfile>;
  disabled?: boolean;
}

export function ModeSelector({ selected, onSelect, profiles, disabled }: Props) {
  return (
    <div className="mode-selector">
      {(Object.keys(profiles) as SessionMode[]).map((mode) => {
        const p = profiles[mode];
        return (
          <button
            key={mode}
            className={`mode-card ${selected === mode ? 'active' : ''}`}
            onClick={() => onSelect(mode)}
            disabled={disabled}
            type="button"
          >
            <span className="mode-label">{p.label}</span>
            <span className="mode-desc">{p.description}</span>
            <span className="mode-meta">
              {p.base.tempo_bpm} BPM · {Math.round(p.base.intensity * 100)}% intensity
            </span>
          </button>
        );
      })}
    </div>
  );
}
