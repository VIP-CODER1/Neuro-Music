import { app, BrowserWindow, ipcMain } from 'electron';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

// Disable GPU to prevent GPU process crashes
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-software-rasterizer');
import type {
  SessionMode,
  SessionState,
  PhrasePlan,
  PlaybackHeartbeat,
  FeedbackType,
  UserPreferences,
} from '../shared/types.js';
import { getModeProfile } from '../shared/modeProfiles.js';
import { hashMotif } from '../shared/phraseSchema.js';
import { LLMComposer } from './services/llmComposer.js';
import { AdaptationEngine } from './services/adaptationEngine.js';
import { SessionStore, buildInitialState } from './services/sessionStore.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

let mainWindow: BrowserWindow | null = null;
const store = new SessionStore(app.getPath('userData'));
const llmComposer = new LLMComposer();

let sessionState: SessionState | null = null;
let adaptationEngine: AdaptationEngine | null = null;
let adaptationTimer: ReturnType<typeof setInterval> | null = null;
let generationTimer: ReturnType<typeof setInterval> | null = null;
let sessionStartMs = 0;
let lastFeedbackType: FeedbackType | undefined;
let phraseQueue: PhrasePlan[] = [];
let isGenerating = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 780,
    minWidth: 900,
    minHeight: 640,
    title: 'Neuro Music',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  console.log('Loading URL:', devUrl || join(__dirname, '../../dist/index.html'));
  
  // Force open devtools
  mainWindow.webContents.openDevTools({ mode: 'detach' });
  
  if (devUrl) {
    mainWindow.loadURL(devUrl).then(() => {
      console.log('URL loaded successfully');
    }).catch((err) => {
      console.error('Failed to load URL:', err);
    });
  } else {
    mainWindow.loadFile(join(__dirname, '../../dist/index.html')).then(() => {
      console.log('File loaded successfully');
    }).catch((err) => {
      console.error('Failed to load file:', err);
    });
  }
}

function send(channel: string, payload: unknown) {
  mainWindow?.webContents.send(channel, payload);
}

function getFeedbackSummary(): string {
  if (!sessionState) return 'none';
  const recent = sessionState.user_signals.feedback_events.slice(-3);
  if (recent.length === 0) return 'none';
  return recent.map((f) => f.type).join(', ');
}

async function generatePhrase(): Promise<void> {
  if (!sessionState || !adaptationEngine || isGenerating) return;
  isGenerating = true;
  try {
    const elapsedSec = (Date.now() - sessionStartMs) / 1000;
    const params = adaptationEngine.getCurrent();
    const { phrase, source } = await llmComposer.composePhrase(
      sessionState.mode,
      params,
      elapsedSec,
      getFeedbackSummary(),
      sessionState.session_id
    );
    phraseQueue.push(phrase);
    sessionState.adaptation_state.generation_mode = source;
    sessionState.adaptation_state.llm_available = llmComposer.isAvailable();
    sessionState.audio_state.phrase_queue_depth = phraseQueue.length;
    send('phrase-ready', { phrase, source });
    publishState();
  } finally {
    isGenerating = false;
  }
}

function publishState() {
  if (!sessionState) return;
  sessionState.timestamp_ms = Date.now();
  store.saveSessionSnapshot(sessionState);
  send('session-state', sessionState);
}

function runAdaptationTick() {
  if (!sessionState || !adaptationEngine || sessionState.status !== 'playing') return;

  const elapsedMs = Date.now() - sessionStartMs;
  const targetDurationMin = sessionState.user_signals.target_duration_min ?? 20;
  const progress = Math.min(1, elapsedMs / (targetDurationMin * 60 * 1000));

  sessionState.audio_state.session_duration_ms = elapsedMs;
  sessionState.user_signals.focus_timer_progress =
    sessionState.mode === 'focus' ? progress : 0;
  sessionState.user_signals.wind_down_timer_progress =
    sessionState.mode === 'sleep' ? progress : 0;

  const result = adaptationEngine.tick({
    mode: sessionState.mode,
    elapsedMs,
    targetDurationMin,
    intensitySlider: sessionState.user_signals.intensity_slider,
    feedbackEvents: sessionState.user_signals.feedback_events,
    lastFeedback: lastFeedbackType,
    skipCount: sessionState.user_signals.skip_count ?? 0,
  });
  lastFeedbackType = undefined;

  sessionState.adaptation_state.last_trigger = result.trigger;
  sessionState.adaptation_state.last_reason = result.reason;
  sessionState.adaptation_state.target_parameters = result.target;
  sessionState.adaptation_state.contradiction_frozen_until_ms = result.frozen
    ? Date.now() + 30000
    : undefined;
  sessionState.audio_state.parameters = result.target;

  send('adaptation-update', result);
  publishState();

  if (phraseQueue.length < 2) {
    void generatePhrase();
  }
}

function clearTimers() {
  if (adaptationTimer) clearInterval(adaptationTimer);
  if (generationTimer) clearInterval(generationTimer);
  adaptationTimer = null;
  generationTimer = null;
}

function setupIpc() {
  ipcMain.handle('get-preferences', (): UserPreferences => store.loadPreferences());

  ipcMain.handle('check-llm', async () => {
    const available = await llmComposer.checkAvailability();
    return { available, model: 'llama3.2:3b' };
  });

  ipcMain.handle(
    'start-session',
    async (_e, payload: { mode: SessionMode; intensity: number; durationMin: number }) => {
      clearTimers();
      phraseQueue = [];

      const prefs = store.loadPreferences();
      const profile = getModeProfile(payload.mode);
      const preferred = prefs.preferred_intensity_by_mode[payload.mode];
      const defaultIntensity = Math.round((preferred ?? profile.base.intensity) * 100);

      const sessionId = store.createSessionId();
      adaptationEngine = new AdaptationEngine(payload.mode, preferred);
      const params = adaptationEngine.getCurrent();

      sessionState = buildInitialState(
        sessionId,
        payload.mode,
        payload.intensity ?? defaultIntensity,
        payload.durationMin ?? profile.default_duration_min,
        params
      );
      sessionState.status = 'playing';
      sessionState.audio_state.playback_status = 'playing';
      sessionStartMs = Date.now();

      await generatePhrase();

      adaptationTimer = setInterval(runAdaptationTick, 5000);
      generationTimer = setInterval(() => {
        if (phraseQueue.length < 2) void generatePhrase();
      }, 45000);

      publishState();
      return sessionState;
    }
  );

  ipcMain.handle('pause-session', () => {
    if (!sessionState) return null;
    sessionState.status = 'paused';
    sessionState.audio_state.playback_status = 'paused';
    publishState();
    return sessionState;
  });

  ipcMain.handle('resume-session', () => {
    if (!sessionState) return null;
    sessionState.status = 'playing';
    sessionState.audio_state.playback_status = 'playing';
    publishState();
    return sessionState;
  });

  ipcMain.handle('stop-session', () => {
    if (!sessionState) return null;
    const durationMin = (Date.now() - sessionStartMs) / 60000;
    sessionState.status = 'completed';
    sessionState.audio_state.playback_status = 'stopped';
    publishState(); // Save the final 'completed' state
    const prefs = store.updatePreferencesFromSession(sessionState, durationMin);
    clearTimers();
    send('session-ended', { state: sessionState, preferences: prefs, durationMin });
    return { state: sessionState, preferences: prefs, durationMin };
  });

  ipcMain.handle('set-intensity', (_e, value: number) => {
    if (!sessionState || !adaptationEngine) return null;
    sessionState.user_signals.intensity_slider = value;
    const result = adaptationEngine.setIntensitySlider(value, sessionState.mode);
    sessionState.adaptation_state.last_trigger = result.trigger;
    sessionState.adaptation_state.last_reason = result.reason;
    sessionState.adaptation_state.target_parameters = result.target;
    sessionState.audio_state.parameters = result.target;
    send('adaptation-update', result);
    publishState();
    return sessionState;
  });

  ipcMain.handle('send-feedback', (_e, type: FeedbackType) => {
    if (!sessionState) return null;
    sessionState.user_signals.feedback_events.push({ timestamp_ms: Date.now(), type });
    lastFeedbackType = type;
    if (type === 'skip') {
      sessionState.user_signals.skip_count = (sessionState.user_signals.skip_count ?? 0) + 1;
      phraseQueue = [];
      void generatePhrase();
    }
    if (type === 'restart') {
      sessionState.user_signals.restart_count = (sessionState.user_signals.restart_count ?? 0) + 1;
      phraseQueue = [];
      void generatePhrase();
    }
    publishState();
    return sessionState;
  });

  ipcMain.handle('consume-phrase', () => {
    const phrase = phraseQueue.shift() ?? null;
    if (sessionState && phrase) {
      sessionState.audio_state.current_phrase = {
        phrase_id: phrase.phrase_id,
        source: sessionState.adaptation_state.generation_mode ?? 'fallback',
        bars: phrase.bars,
        chords: phrase.chords,
        motif_hash: hashMotif(phrase),
        generated_at_ms: Date.now(),
      };
      sessionState.audio_state.active_layers = Object.entries(phrase.layers)
        .filter(([, v]) => v)
        .map(([k]) => k);
      sessionState.audio_state.phrase_queue_depth = phraseQueue.length;
      publishState();
    }
    return phrase;
  });

  ipcMain.on('playback-heartbeat', (_e, heartbeat: PlaybackHeartbeat) => {
    if (!sessionState) return;
    sessionState.audio_state.transport_position_sec = heartbeat.transportTime;
    sessionState.audio_state.phrase_queue_depth = heartbeat.queueDepth;
    sessionState.audio_state.playback_status = heartbeat.isPlaying ? 'playing' : 'paused';
    if (heartbeat.phraseId) {
      sessionState.audio_state.current_phrase.phrase_id = heartbeat.phraseId;
    }
  });

  ipcMain.handle('get-session-state', () => sessionState);
}

app.whenReady().then(() => {
  setupIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  clearTimers();
  if (process.platform !== 'darwin') app.quit();
});
