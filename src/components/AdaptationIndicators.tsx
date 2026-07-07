import type { SessionState } from '@shared/types';

interface Props {
  state: SessionState | null;
  adaptationReason: string;
}

export function AdaptationIndicators({ state, adaptationReason }: Props) {
  if (!state) return null;
  const params = state.audio_state.parameters;
  const items = [
    { label: 'Intensity', value: params.intensity },
    { label: 'Density', value: params.density },
    { label: 'Tempo', value: params.tempo_bpm, unit: 'BPM', max: 140 },
    { label: 'Spatial', value: params.spatial_depth },
    { label: 'Brightness', value: params.harmonic_brightness },
  ];

  return (
    <div className="adaptation-panel">
      <h3>Live Adaptation</h3>
      <p className="adaptation-reason">{adaptationReason || state.adaptation_state.last_reason}</p>
      <div className="param-bars">
        {items.map((item) => {
          const pct = item.max ? (item.value / item.max) * 100 : item.value * 100;
          return (
            <div key={item.label} className="param-bar">
              <div className="param-bar-header">
                <span>{item.label}</span>
                <span>
                  {item.unit ? `${Math.round(item.value)} ${item.unit}` : `${Math.round(pct)}%`}
                </span>
              </div>
              <div className="param-track">
                <div className="param-fill" style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
            </div>
          );
        })}
      </div>
      <div className="adaptation-meta">
        <span className="badge">
          {state.adaptation_state.generation_mode === 'llm' ? 'LLM Active' : 'Local Fallback'}
        </span>
        <span className="badge trigger">{state.adaptation_state.last_trigger.replace(/_/g, ' ')}</span>
        {state.audio_state.active_layers.length > 0 && (
          <span className="badge layers">Layers: {state.audio_state.active_layers.join(', ')}</span>
        )}
      </div>
    </div>
  );
}
