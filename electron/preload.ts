import { contextBridge, ipcRenderer } from 'electron';
import type {
  SessionMode,
  SessionState,
  PhrasePlan,
  FeedbackType,
  UserPreferences,
  PlaybackHeartbeat,
} from '../shared/types.js';

export interface NeuroMusicAPI {
  getPreferences: () => Promise<UserPreferences>;
  checkLLM: () => Promise<{ available: boolean; model: string }>;
  startSession: (payload: {
    mode: SessionMode;
    intensity: number;
    durationMin: number;
  }) => Promise<SessionState>;
  pauseSession: () => Promise<SessionState | null>;
  resumeSession: () => Promise<SessionState | null>;
  stopSession: () => Promise<{
    state: SessionState;
    preferences: UserPreferences;
    durationMin: number;
  } | null>;
  setIntensity: (value: number) => Promise<SessionState | null>;
  sendFeedback: (type: FeedbackType) => Promise<SessionState | null>;
  consumePhrase: () => Promise<PhrasePlan | null>;
  getSessionState: () => Promise<SessionState | null>;
  sendHeartbeat: (heartbeat: PlaybackHeartbeat) => void;
  onSessionState: (cb: (state: SessionState) => void) => () => void;
  onPhraseReady: (cb: (data: { phrase: PhrasePlan; source: string }) => void) => () => void;
  onAdaptationUpdate: (cb: (data: unknown) => void) => () => void;
  onSessionEnded: (cb: (data: unknown) => void) => () => void;
}

const api: NeuroMusicAPI = {
  getPreferences: () => ipcRenderer.invoke('get-preferences'),
  checkLLM: () => ipcRenderer.invoke('check-llm'),
  startSession: (payload) => ipcRenderer.invoke('start-session', payload),
  pauseSession: () => ipcRenderer.invoke('pause-session'),
  resumeSession: () => ipcRenderer.invoke('resume-session'),
  stopSession: () => ipcRenderer.invoke('stop-session'),
  setIntensity: (value) => ipcRenderer.invoke('set-intensity', value),
  sendFeedback: (type) => ipcRenderer.invoke('send-feedback', type),
  consumePhrase: () => ipcRenderer.invoke('consume-phrase'),
  getSessionState: () => ipcRenderer.invoke('get-session-state'),
  sendHeartbeat: (heartbeat) => ipcRenderer.send('playback-heartbeat', heartbeat),
  onSessionState: (cb) => {
    const handler = (_: unknown, state: SessionState) => cb(state);
    ipcRenderer.on('session-state', handler);
    return () => ipcRenderer.removeListener('session-state', handler);
  },
  onPhraseReady: (cb) => {
    const handler = (_: unknown, data: { phrase: PhrasePlan; source: string }) => cb(data);
    ipcRenderer.on('phrase-ready', handler);
    return () => ipcRenderer.removeListener('phrase-ready', handler);
  },
  onAdaptationUpdate: (cb) => {
    const handler = (_: unknown, data: unknown) => cb(data);
    ipcRenderer.on('adaptation-update', handler);
    return () => ipcRenderer.removeListener('adaptation-update', handler);
  },
  onSessionEnded: (cb) => {
    const handler = (_: unknown, data: unknown) => cb(data);
    ipcRenderer.on('session-ended', handler);
    return () => ipcRenderer.removeListener('session-ended', handler);
  },
};

contextBridge.exposeInMainWorld('neuroMusic', api);
