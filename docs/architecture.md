# Neuro Music — Architecture Proposal

**Version:** 1.0.0  
**Status:** Approved for implementation  
**Date:** 2026-07-07

---

## Executive Summary

Neuro Music is a **local-first desktop application** that generates adaptive AI soundscapes for Focus, Calm, and Sleep. A local LLM (via Ollama) composes structured musical phrases; a Tone.js audio engine renders them in real time with continuous parameter adaptation driven by session context and explicit user feedback.

---

## 1. Audio Generation Strategy

### Chosen Approach

**Hybrid: Local LLM-generated arrangement plans over procedural synthesis**

The LLM outputs structured JSON "phrase plans" containing:
- Chord progressions (symbolic names, e.g. `["Am7", "Fmaj7", "Cmaj7", "G6"]`)
- Melody note events (MIDI note numbers + durations in beats)
- Layer activation flags (pad, pulse, texture, drone)
- Section metadata (phrase length in bars, suggested density)

The **Tone.js** engine interprets these plans and renders audio using:
- `PolySynth` + `FMSynth` for harmonic content
- `MembraneSynth` + filtered noise for rhythmic pulse
- `Noise` + low-pass filters for ambient texture
- `Reverb` + `StereoWidener` for spatial depth

### Justification

| Criterion | Rationale |
|-----------|-----------|
| **Timebox realism** | Full symbolic MIDI rendering + SoundFont loading adds complexity. Procedural synthesis from LLM JSON is achievable in 24–48h while still proving end-to-end generation. |
| **Continuous playback** | Phrases are 4–8 bars. While phrase N plays, the LLM generates phrase N+1 in a background queue. Crossfade overlap (500ms) at phrase boundaries prevents gaps. |
| **Seamless looping** | Each phrase loops internally via Tone.Transport scheduling until the next phrase is ready. Layer volumes ramp over 2–4s during transitions. |
| **CPU / memory** | Tone.js synthesis: ~5–15% CPU on modern laptop. Ollama llama3.2:3b: ~2GB RAM, 3–15s per generation turn on CPU. Total footprint ~2.5GB. |
| **Failure cases** | LLM may output invalid JSON, unknown chord symbols, or repetitive motifs. Mitigated by schema validation, chord normalization map, repetition detector, and procedural fallback composer. |

### Alternatives Considered

- **Pure symbolic MIDI + SoundFont**: Higher fidelity but SoundFont loading, voice allocation, and glitch-free streaming add 1–2 days.
- **Authored loops only**: Violates "new music generation using local LLM" requirement.
- **Hosted APIs**: Violates offline constraint.

---

## 2. Local Model Stack

### Model

| Property | Value |
|----------|-------|
| **Model** | `llama3.2:3b` via Ollama |
| **Why** | Small enough for CPU inference on typical laptops; strong JSON adherence with structured prompts; widely available on Windows |
| **Output format** | JSON phrase plan (see `shared/phraseSchema.ts`) |
| **Runtime** | Ollama HTTP API at `http://127.0.0.1:11434` |
| **Expected latency** | 3–15 seconds per phrase on CPU; 1–4 seconds on GPU |
| **Generation frequency** | New phrase requested every 30–60 seconds or when queue depth < 1 |

### Prompt Contract

```
System: You are a music composition assistant. Output ONLY valid JSON matching the phrase schema.
User: Compose a {mode} phrase. Mode profile: {modeProfile}. Current params: intensity={intensity}, density={density}, brightness={brightness}. Session elapsed: {elapsed}s. Recent feedback: {feedbackSummary}. Avoid repeating: {recentMotifs}.
```

### Context Bounding

- Prompt includes only: current mode, 5 target parameters, last 3 feedback events, last 2 phrase motif hashes
- Session history beyond 20 minutes summarized into a 1-line preference string from stored profile
- Max prompt tokens: ~800 (keeps generation fast)

### Fallback Behavior

1. **Timeout (>20s)**: Use procedural fallback composer seeded by mode + session_id
2. **Invalid JSON**: Retry once with stricter prompt; then fallback
3. **Repetitive output**: Detect via motif hash collision; re-prompt with "avoid pattern X" or use fallback with variation seed
4. **Ollama unavailable**: Procedural composer runs locally (rule-based, not LLM) with visible UI indicator; app remains functional

---

## 3. Adaptation Engine

### Architecture

**Rule-based scored state machine** with **parameter interpolation**.

```
User Input + Session Context
        ↓
  AdaptationEngine.tick()  [every 5s]
        ↓
  Score triggers (time, intensity, feedback, timer progress)
        ↓
  Target parameter vector
        ↓
  ParameterInterpolator.ramp()  [2–4s linear/cubic ramps]
        ↓
  AudioEngine.applyParams()
```

### User Inputs Driving Adaptation

| Input | Effect |
|-------|--------|
| Session elapsed time | Gradual wind-down in Sleep; gradual intensity ramp in Focus |
| User intensity slider (0–100) | Direct mapping to intensity + density |
| Thumbs up / thumbs down | ±adjustment to brightness, density, tempo bias |
| Focus timer progress | Increases pulse rate toward midpoint, then holds |
| Wind-down timer progress | Decreases density, tempo, brightness |
| Skip / restart | Resets phrase queue, triggers immediate new LLM generation |

### Controllable Parameters (Mandatory)

| Parameter | Range | Audio Mapping |
|-----------|-------|---------------|
| **Intensity** | 0.0–1.0 | Master volume, layer gain, filter cutoff |
| **Density** | 0.0–1.0 | Note probability, layer count, pulse rate |
| **Tempo / pulse rate** | 40–140 BPM | Tone.Transport.bpm, pulse trigger rate |
| **Spatial depth / reverb** | 0.0–1.0 | Reverb wet/dry, decay time, stereo width |
| **Harmonic brightness / tonal tension** | 0.0–1.0 | Filter frequency, FM index, chord extensions |

### Transition Smoothing

- All parameter changes use **2–4 second linear ramps** via `Tone.js` automation
- Layer activation/deactivation: 3-second crossfade
- Phrase transitions: 500ms overlap crossfade between old and new schedulers
- Mode start: 5-second fade-in from silence; initial params from mode preset
- Loudness safety: max delta per tick capped at 0.15 normalized units

### Update Interval

- Adaptation decisions: **every 5 seconds**
- UI indicator refresh: **every 1 second**
- LLM generation: **async, every 30–60 seconds**

---

## 4. Session State Schema

See `/schema/session_state.schema.json` for the full versioned schema.

Key fields:
- `mode`: focus | calm | sleep
- `audio_state`: current params, active layers, current phrase metadata
- `user_signals`: intensity, feedback events, timer settings
- `adaptation_state`: last trigger, reason, target params
- `status`: idle | playing | paused | completed | error

Snapshots written every 10 seconds during playback and on session end.

---

## 5. App Architecture

### Chosen Platform

**Desktop app (Electron + React + TypeScript)**

Justification:
- Runs locally with a single `npm start` command
- Main process handles Ollama HTTP, file I/O, and IPC without CORS
- Renderer process runs Tone.js with full Web Audio API access
- Cross-platform (Windows primary target)

### Boundaries

```
┌─────────────────────────────────────────────────────────────┐
│                     Electron Main Process                    │
│  ┌──────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │ LLM Composer │  │ Adaptation Eng. │  │ Session Store   │ │
│  │ (Ollama API) │  │ (5s tick)       │  │ (JSON files)    │ │
│  └──────┬───────┘  └────────┬────────┘  └────────┬────────┘ │
│         │                   │                     │          │
│         └───────────────────┼─────────────────────┘          │
│                             │ IPC (contextBridge)            │
├─────────────────────────────┼────────────────────────────────┤
│                     Renderer Process                         │
│  ┌──────────────┐  ┌────────┴────────┐  ┌─────────────────┐ │
│  │  React UI    │◄─┤  Session Hook   │──►│  Audio Engine   │ │
│  │  Controls    │  │  (state sync)   │  │  (Tone.js)      │ │
│  └──────────────┘  └─────────────────┘  └─────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

### Data Flow

1. User selects mode → UI sends `startSession(mode)` via IPC
2. Main process initializes session state, loads user preference profile
3. Main process requests first phrase from LLM Composer
4. Renderer receives phrase → AudioEngine schedules playback
5. Every 5s: AdaptationEngine computes new targets → IPC → AudioEngine ramps params
6. Every 30–60s: LLM generates next phrase → queued in AudioEngine
7. User feedback → IPC → AdaptationEngine adjusts scoring weights
8. Session end → snapshot persisted → preference profile updated

---

## 6. Failure Modes

| # | Failure | Handling Strategy |
|---|---------|-------------------|
| 1 | **Audible glitch during transition** | 2–4s parameter ramps; 500ms phrase crossfade; limit max gain delta per tick; master limiter at -3dB |
| 2 | **User feedback contradicts adaptation direction** | Feedback creates opposing score; contradiction detected when thumbs-down during auto ramp → freeze auto ramp for 30s, apply feedback-only adjustment |
| 3 | **Session state inconsistent with playback** | Renderer sends heartbeat `{ phraseId, transportTime, isPlaying }` every 2s; main process reconciles; on mismatch, authoritative state is playback + log warning |
| 4 | **Audio generator fails mid-session** | Try/catch around phrase scheduler; on failure, activate procedural fallback phrase; show non-blocking error toast; never stop Transport |
| 5 | **LLM output malformed / repetitive / unusable** | JSON schema validation → retry once → procedural fallback; repetition hash check → re-prompt or vary seed; UI shows "Local composition mode" badge |
| 6 | **Ollama not running** | Detect on startup; show setup instructions; enable procedural fallback; retry Ollama connection every 60s |
| 7 | **Corrupt persisted state** | Validate against JSON schema on load; if invalid, reset to default profile with user notification |
| 8 | **Rapid repeated user input** | Debounce slider (200ms); queue feedback events max 1 per 3s; coalesce adaptation ticks |

---

## 7. Mode Profiles

| Property | Focus | Calm | Sleep |
|----------|-------|------|-------|
| Base tempo | 90 BPM | 65 BPM | 48 BPM |
| Base intensity | 0.55 | 0.35 | 0.20 |
| Base density | 0.60 | 0.40 | 0.15 |
| Brightness | 0.65 | 0.45 | 0.25 |
| Reverb | 0.35 | 0.55 | 0.70 |
| Active layers | pulse, pad, texture | pad, texture | drone, pad |
| Adaptation curve | Gradual intensity increase | Stable with gentle drift | Progressive wind-down |

---

## 8. Personalization (Phase 2)

Stored in `userData/preferences.json`:
- Preferred intensity range (running average ± stddev)
- Most-used mode (count-based)
- Average session length
- Feedback score per mode (-1 to +1 rolling average)
- Default intensity offset per mode

On new session start, base parameters are adjusted:
```
adjustedIntensity = modeBase + (profile.preferredIntensity - 0.5) * 0.2
```

Visible effect: returning users see intensity slider pre-positioned differently per mode.

---

## 9. Implementation Phases

### Phase 0 (this document + schema)
- Architecture decisions documented
- JSON Schema committed

### Phase 1 — Core Build
- Electron scaffold, Tone.js engine, Ollama integration
- Three modes, live adaptation, UI controls
- Session persistence, schema-conformant snapshots

### Phase 2 — Product Hardening
- Transition smoothing polish
- Personalization from prior sessions
- LLM robustness (retry, fallback, repetition detection)
- Reliability edge cases
- End-of-session summary UX

---

## 10. Deferred Items

- GPU-accelerated model inference tuning
- SoundFont-based instrument rendering
- Mobile prototype
- Multi-user profiles
- Export session recording to WAV
