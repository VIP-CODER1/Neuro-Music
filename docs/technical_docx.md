# Technical Documentation

**Service:** Neuro Music  
**Version:** 1.0.0  
**Status:** Production-ready  
**Last updated:** 2026-07-07

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [System Overview](#2-system-overview)
3. [System Architecture](#3-system-architecture)
4. [Technology Stack](#4-technology-stack)
5. [Installation and Setup](#5-installation-and-setup)
6. [Database Design](#6-database-design)
7. [API Documentation](#7-api-documentation)
8. [Usage Guide](#8-usage-guide)
9. [Security and Scalability](#9-security-and-scalability)
10. [Testing](#10-testing)
11. [Deployment](#11-deployment)
12. [Support and Maintenance](#12-support-and-maintenance)
13. [Future Enhancements](#13-future-enhancements)
14. [Change Log](#14-change-log)
15. [References](#15-references)

---

# 1. Introduction

## 1.1 Purpose
This document is the technical reference for **Neuro Music**, an adaptive audio application that generates AI soundscapes for focus, calm, and recovery in real time. It describes the system architecture, the local LLM integration with Ollama, the Tone.js audio synthesis engine, the adaptation engine for real-time parameter changes, session persistence, and the operational concerns of bringing the whole system online.

## 1.2 Scope
The document covers the entire Neuro Music application: the Electron main process, the React frontend, the Tone.js audio engine, the LLM composer service, the adaptation engine, the session store, and the shared types and schemas. It describes how these components work together to provide adaptive audio experiences without requiring external biometric hardware or network calls during playback.

## 1.3 Audience
- Frontend engineers extending the React UI
- Audio engineers working with Tone.js synthesis
- AI engineers integrating with local LLMs
- Platform engineers deploying and operating the Electron application
- Reviewers and onboarding engineers building a mental model of the adaptive audio system

Readers are assumed to be comfortable with Electron, React, TypeScript, Tone.js, and basic concepts of local LLM inference.

## 1.4 Problem Statement
Traditional music applications play static playlists or procedurally generated audio that doesn't adapt to the user's state or environment. Neuro Music solves this by using a local LLM to generate structured musical phrase plans, which are then rendered in real-time by Tone.js with parameters that adapt based on user feedback, session progress, and mode-specific curves. The system must work offline, without EEG or wearable hardware, and provide continuous audio for extended sessions (20+ minutes).

## 1.5 Objectives
- Generate adaptive music using a local LLM (Ollama llama3.2:3b) for structured phrase plans
- Render audio in real-time using Tone.js procedural synthesis
- Adapt musical parameters (intensity, density, tempo, spatial depth, harmonic brightness) during active sessions
- Support three distinct modes: Focus, Calm, and Sleep
- Persist session state and user preferences with JSON schema validation
- Provide fallback procedural composer when LLM is unavailable
- Ensure 20+ minute stability without audio dropout or fatal errors

---

# 2. System Overview

## 2.1 Project Overview
Neuro Music is an Electron desktop application that combines a React frontend with a TypeScript main process. The main process orchestrates the LLM composer (Ollama integration), adaptation engine (rule-based state machine), and session store (persistence layer). The renderer process runs the React UI and Tone.js audio engine. Communication between processes uses Electron's IPC with a context-bridge preload script for security.

## 2.2 Features
- **Local LLM Integration** — Uses Ollama with llama3.2:3b to generate structured JSON phrase plans containing chords, melodies, and layer configurations
- **Real-time Audio Synthesis** — Tone.js renders procedural audio with multiple layers (pad, melody, pulse, texture, drone) and effects (reverb, widener, limiter)
- **Adaptive Parameter Engine** — Rule-based scored state machine that adjusts audio parameters based on elapsed time, user intensity slider, feedback, and mode-specific curves
- **Three Distinct Modes** — Focus (high energy, 100-120 BPM), Calm (moderate energy, 60-80 BPM), Sleep (low energy, 40-60 BPM)
- **Session Persistence** — Session snapshots saved to disk with JSON schema validation using AJV
- **Personalization** — User preferences updated based on session data (preferred intensity per mode, most used mode, average session length)
- **Fallback Composer** — Procedural music generation when LLM is unavailable, with motif repetition detection
- **User Controls** — Intensity slider, duration slider, feedback buttons (👍/👎/Skip/Restart), pause/resume/end session

## 2.3 Workflow
At a high level: user selects mode and parameters → starts session → main process initializes adaptation engine and begins phrase generation queue → LLM composer generates phrase plans (or fallback composer) → phrases are sent to renderer via IPC → Tone.js audio engine schedules and renders phrases → adaptation engine ticks every 5 seconds to adjust parameters → user feedback influences adaptation → session state is persisted periodically → session ends with summary modal.

**[DIAGRAM PLACEHOLDER: Figure 2.1 — Session lifecycle and data flow]**

## 2.4 User Roles
- **End user** — interacts with the Electron desktop application, selects modes, adjusts parameters, provides feedback, and listens to adaptive audio
- **Developer** — extends the UI, audio synthesis, LLM prompts, or adaptation logic

---

# 3. System Architecture

## 3.1 High-Level Design (HLD)
Neuro Music follows a classic Electron architecture with a main process (Node.js) and renderer process (Chromium). The main process owns the LLM composer, adaptation engine, and session store. The renderer process owns the React UI and Tone.js audio engine. Communication is bidirectional via IPC: main → renderer for phrase plans and adaptation updates; renderer → main for session controls, feedback, and heartbeats. All session state is persisted to disk with schema validation.

**[DIAGRAM PLACEHOLDER: Figure 3.1 — High-level architecture: Electron main/renderer process separation]**

## 3.2 Low-Level Design (LLD)
The repository is organized by concern: `electron/` contains the main process (`main.ts`, `preload.ts`) and services (`llmComposer.ts`, `adaptationEngine.ts`, `sessionStore.ts`, `fallbackComposer.ts`). `src/` contains the React frontend (`App.tsx`, components, hooks, audio engine). `shared/` contains TypeScript types, mode profiles, and phrase schemas used by both processes. `schema/` contains the JSON schema for session state validation.

**[DIAGRAM PLACEHOLDER: Figure 3.2 — Low-level design: repository structure and module boundaries]**

## 3.3 Architecture Diagram

**[DIAGRAM PLACEHOLDER: Figure 3.3 — Component architecture diagram]**

## 3.4 Module Breakdown
```
neuro-music/
├── electron/
│   ├── main.ts                 # Electron main process: IPC handlers, session orchestration
│   ├── preload.ts              # Context bridge: exposes neuroMusic API to renderer
│   └── services/
│       ├── llmComposer.ts      # Ollama integration, prompt construction, JSON extraction
│       ├── adaptationEngine.ts # Rule-based parameter adaptation, feedback handling
│       ├── sessionStore.ts     # Session persistence, user preferences, schema validation
│       └── fallbackComposer.ts # Procedural music generation, motif hashing
├── src/
│   ├── App.tsx                 # Main React component, UI layout
│   ├── main.tsx                # React entry point
│   ├── audio/
│   │   └── AudioEngine.ts      # Tone.js synthesis, phrase scheduling, parameter ramping
│   ├── components/
│   │   ├── ModeSelector.tsx    # Mode selection cards (Focus/Calm/Sleep)
│   │   ├── AdaptationIndicators.tsx # Live parameter display
│   │   └── SessionSummary.tsx  # End-of-session summary modal
│   ├── hooks/
│   │   └── useNeuroMusic.ts    # React hook for IPC communication and state management
│   └── styles/
│       └── app.css             # Application styling
├── shared/
│   ├── types.ts                # TypeScript interfaces (SessionState, PhrasePlan, etc.)
│   ├── modeProfiles.ts         # Mode-specific base parameters and defaults
│   └── phraseSchema.ts         # LLM prompt builder, JSON schema, motif hashing
├── schema/
│   └── session_state.schema.json # JSON schema for session state validation
├── package.json                # Dependencies and scripts
├── vite.config.ts              # Vite configuration for React build
├── tsconfig.json               # TypeScript config for renderer
└── tsconfig.electron.json      # TypeScript config for main process
```

## 3.5 Data Flow Diagram (DFD)
**Session start flow:** User clicks "Start Session" → renderer sends IPC `start-session` → main process creates session state → initializes adaptation engine → starts phrase generation queue → returns initial state to renderer → renderer starts Tone.js audio engine → polls for phrases.

**Phrase generation flow:** Main process checks queue depth → if low, calls LLM composer → LLM composer checks Ollama availability → if available, sends prompt to Ollama → parses JSON response → validates against schema → returns phrase plan → if unavailable, uses fallback composer → phrase added to queue → sent to renderer via IPC.

**Adaptation flow:** Main process ticks every 5 seconds → adaptation engine calculates target parameters based on elapsed time, user intensity, feedback, and mode curves → applies ramp limits → updates session state → sent to renderer via IPC → Tone.js ramps audio parameters.

**[DIAGRAM PLACEHOLDER: Figure 3.5 — Data flow diagram (session start, phrase generation, adaptation)]**

## 3.6 Sequence Diagram
A typical session: User selects mode and clicks start → main process creates session state → adaptation engine initialized → phrase generation begins → LLM composer generates phrase → renderer receives phrase via IPC → Tone.js schedules phrase playback → adaptation engine ticks → parameters updated → user provides feedback → adaptation engine adjusts → session continues → user ends session → summary displayed → preferences updated.

**[DIAGRAM PLACEHOLDER: Figure 3.6 — Sequence diagram: complete session lifecycle]**

---

# 4. Technology Stack

## 4.1 Frontend Technologies
- **React 19** with TypeScript for the user interface
- **Vite** for fast development and production builds
- **Tone.js 15.1** for real-time audio synthesis and scheduling
- **CSS3** with custom styling (no framework)
- **Electron** for desktop application packaging and IPC

## 4.2 Backend Technologies
- **Node.js** (Electron main process) for service orchestration
- **Ollama** (local LLM runtime) with llama3.2:3b model for music generation
- **AJV** (Another JSON Schema Validator) for session state validation
- **Node.js crypto** for UUID generation and motif hashing

## 4.3 Audio Technologies
- **Tone.js** — Web Audio framework for synthesis, scheduling, and effects
- **Web Audio API** — Browser-native audio rendering (accessed through Tone.js)
- **Procedural synthesis** — FM synthesis, filtered noise, sample-based textures

## 4.4 Libraries and Dependencies
| Dependency | Version | Role |
|---|---|---|
| `electron` | `latest` | Desktop application framework |
| `react` / `react-dom` | `^19` | UI framework |
| `tone` | `^15.1.22` | Audio synthesis and scheduling |
| `ajv` | `latest` | JSON schema validation |
| `uuid` | `latest` | Unique identifier generation |
| `vite` | `latest` | Build tool and dev server |
| `typescript` | `latest` | Type checking |

## 4.5 External Services / Infrastructure
- **Ollama** (local) — LLM runtime for llama3.2:3b model
- No network calls required during playback (fully offline-capable)

---

# 5. Installation and Setup

## 5.1 Prerequisites
- **Node.js 20+** — For running Electron and building the application
- **Ollama** (optional but recommended) — For LLM-powered music generation
- **llama3.2:3b model** — Pull with `ollama pull llama3.2:3b`
- Windows, macOS, or Linux

## 5.2 System Requirements
- OS: Windows, macOS, or Linux
- Memory: 4GB+ recommended (Ollama requires ~2GB for llama3.2:3b)
- Disk: ~500MB for application + ~2GB for Ollama model
- Audio output device

## 5.3 Environment Setup
No environment variables required for basic operation. Ollama runs on default port 11434. The application automatically detects Ollama availability and falls back to procedural composer if unavailable.

## 5.4 Installation Steps
```bash
# Clone the repository
git clone https://github.com/VIP-CODER1/Neuro-Music.git
cd Neuro-Music

# Install dependencies
npm install

# (Optional) Install and start Ollama
# Download from https://ollama.com
ollama pull llama3.2:3b
ollama serve

# Development mode (with hot reload)
npm run electron:dev

# Production build
npm run build
npm start
```

## 5.5 Configuration Parameters
Configuration is primarily through the UI (mode selection, intensity slider, duration slider). Mode-specific base parameters are defined in `shared/modeProfiles.ts`:

| Mode | Base Intensity | Base Density | Tempo (BPM) | Spatial Depth | Harmonic Brightness |
|---|---|---|---|---|---|
| Focus | 0.65 | 0.55 | 110 | 0.5 | 0.6 |
| Calm | 0.4 | 0.35 | 70 | 0.7 | 0.4 |
| Sleep | 0.25 | 0.2 | 50 | 0.8 | 0.3 |

## 5.6 Environment Variables
No required environment variables. Optional:
- `OLLAMA_URL` — Default: `http://localhost:11434` (Ollama API endpoint)

---

# 6. Database Design

## 6.1 Entity Relationship Diagram (ERD)
Neuro Music uses file-based persistence with JSON schema validation. There are no relational databases. Session snapshots are saved as individual JSON files, and user preferences are stored in a single JSON file.

**[DIAGRAM PLACEHOLDER: Figure 6.1 — Persistence architecture (file-based JSON storage)]**

## 6.2 Database Schema
Session state is validated against `schema/session_state.schema.json`:
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "required": ["session_id", "timestamp_ms", "mode", "audio_state", "user_signals", "adaptation_state", "status"],
  "properties": {
    "session_id": { "type": "string" },
    "timestamp_ms": { "type": "number" },
    "mode": { "type": "string", "enum": ["focus", "calm", "sleep"] },
    "audio_state": {
      "type": "object",
      "properties": {
        "parameters": {
          "type": "object",
          "properties": {
            "intensity": { "type": "number", "minimum": 0, "maximum": 1 },
            "density": { "type": "number", "minimum": 0, "maximum": 1 },
            "tempo_bpm": { "type": "number", "minimum": 40, "maximum": 140 },
            "spatial_depth": { "type": "number", "minimum": 0, "maximum": 1 },
            "harmonic_brightness": { "type": "number", "minimum": 0, "maximum": 1 }
          }
        }
      }
    },
    "user_signals": {
      "type": "object",
      "properties": {
        "feedback_events": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "timestamp_ms": { "type": "number" },
              "type": { "type": "string", "enum": ["thumbs_up", "thumbs_down", "skip", "restart"] }
            }
          }
        }
      }
    },
    "adaptation_state": {
      "type": "object",
      "properties": {
        "generation_mode": { "type": "string", "enum": ["llm", "fallback"] },
        "llm_available": { "type": "boolean" }
      }
    },
    "status": { "type": "string", "enum": ["idle", "playing", "paused", "completed"] }
  }
}
```

## 6.3 Table/Collection Definitions
No tables or collections. Data is stored as JSON files:
- `sessions/<session_id>.json` — Individual session snapshots
- `user_preferences.json` — User preferences and personalization data

## 6.4 Relationships and Constraints
- Session snapshots are independent; no foreign key relationships
- User preferences reference session data for personalization updates
- Schema validation ensures data integrity on write
- Motif hashes prevent excessive repetition in phrase generation

---

# 7. API Documentation

## 7.1 IPC APIs (Main → Renderer)
The main process communicates with the renderer via Electron IPC through the preload script:

| Channel | Payload | Purpose |
|---|---|---|
| `session-state` | `SessionState` | Live session state updates |
| `phrase-ready` | `{ phrase: PhrasePlan, source: string }` | New phrase plan available |
| `adaptation-update` | `{ reason?: string, target?: AudioParameters }` | Parameter adaptation notification |
| `session-ended` | `{ state: SessionState, durationMin: number }` | Session completion notification |

## 7.2 IPC APIs (Renderer → Main)
Renderer invokes main process methods via the `window.neuroMusic` API:

| Method | Parameters | Returns | Purpose |
|---|---|---|---|
| `getPreferences()` | none | `UserPreferences` | Load user preferences |
| `checkLLM()` | none | `{ available: boolean, model: string }` | Check Ollama availability |
| `startSession(config)` | `{ mode, intensity, durationMin }` | `SessionState` | Start a new session |
| `pauseSession()` | none | `SessionState` | Pause current session |
| `resumeSession()` | none | `SessionState` | Resume paused session |
| `stopSession()` | none | `SessionState` | End current session |
| `setIntensity(value)` | `number` | void | Update user intensity |
| `sendFeedback(type)` | `'thumbs_up' \| 'thumbs_down' \| 'skip' \| 'restart'` | void | Submit user feedback |
| `consumePhrase()` | none | `PhrasePlan \| null` | Get next phrase from queue |
| `sendHeartbeat(data)` | `PlaybackHeartbeat` | void | Playback status update |

## 7.3 Core Feature APIs
**LLM Composer API** (internal):
- `checkAvailability()` — Check if Ollama is reachable
- `composePhrase(mode, params, elapsedSec, feedbackSummary, sessionId)` — Generate phrase plan

**Adaptation Engine API** (internal):
- `tick(input)` — Calculate target parameters based on current state
- `getCurrent()` — Get current parameters
- `handleFeedback(type)` — Apply feedback influence

**Audio Engine API** (renderer):
- `start(params)` — Initialize and start audio
- `pause()` — Pause playback
- `resume()` — Resume playback
- `stop()` — Stop and cleanup audio
- `enqueuePhrase(phrase)` — Add phrase to playback queue
- `rampParameters(target)` — Smoothly transition parameters

## 7.4 Request and Response Formats
**Phrase Plan** (LLM output):
```typescript
{
  phrase_id: string;
  bars: number;
  chords: string[];
  melody: Array<{ note: number; duration: number; velocity: number }>;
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
```

**Audio Parameters**:
```typescript
{
  intensity: number;        // 0-1
  density: number;          // 0-1
  tempo_bpm: number;        // 40-140
  spatial_depth: number;    // 0-1
  harmonic_brightness: number; // 0-1
}
```

## 7.5 Authentication and Authorization
No authentication required. The application is single-user and runs locally.

## 7.6 Error Handling and Status Codes
- **LLM unavailable** — Automatic fallback to procedural composer
- **Schema validation failure** — Phrase rejected, retry with fallback
- **Audio context not allowed** — User must interact with page first
- **Session state corruption** — Schema validation on load, error logged

---

# 8. Usage Guide

## 8.1 User Interface Overview
The UI is a single-page React application with:
- **Header** — App title and status pills (LLM status, mode)
- **Mode Selector** — Three cards for Focus, Calm, Sleep with descriptions
- **Controls** — Intensity slider, duration slider
- **Transport** — Start Session, Pause, Resume, End Session buttons
- **Feedback** — 👍 More like this, 👎 Too much, Skip phrase, Restart flow
- **Live Adaptation** — Real-time parameter bars and adaptation reason
- **Session Progress** — Progress bar and phrase info
- **Session Summary** — Modal with statistics after session ends

**[DIAGRAM PLACEHOLDER: Figure 8.1 — UI layout overview]**

## 8.2 User Authentication
No authentication required. The application is single-user.

## 8.3 Dashboard Overview
The main interface provides:
- **Mode selection** — Choose between Focus, Calm, or Sleep modes
- **Parameter adjustment** — Intensity (0-100%) and duration (5-60 minutes)
- **Session controls** — Start, pause, resume, end session
- **Real-time feedback** — Influence adaptation during session
- **Live monitoring** — See current audio parameters and adaptation triggers

## 8.4 Core Functionalities
- **Start a session** — Select mode, adjust parameters, click "Start Session"
- **Listen to adaptive audio** — Music changes based on time and your feedback
- **Provide feedback** — Use 👍/👎 to influence intensity, Skip to change phrase
- **Pause/Resume** — Take breaks without ending the session
- **End session** — See summary and updated personalization

## 8.5 Advanced Features
- **LLM-powered generation** — When Ollama is available, music is AI-generated
- **Procedural fallback** — Works offline without LLM
- **Personalization** — App learns your preferences over time
- **Mode-specific adaptation** — Each mode has unique parameter curves

## 8.6 Troubleshooting
- **No audio** — Check system volume, ensure audio context is allowed
- **LLM not detected** — Verify Ollama is running: `ollama serve`
- **App crashes on start** — Check console for errors, ensure dependencies installed
- **Session not saving** — Check write permissions in application directory

---

# 9. Security and Scalability

## 9.1 Authentication Mechanism
No authentication. Single-user local application.

## 9.2 Authorization and Role-Based Access
Not applicable. Single-user application.

## 9.3 Data Security
- All data stored locally on user's machine
- No network transmission of session data
- No external API calls during playback
- User preferences stored in plain JSON (no sensitive data)

## 9.4 Rate Limiting and Validation
- Phrase generation throttled by queue depth (max 3 phrases queued)
- Motif hashing prevents excessive repetition
- Schema validation on all session state writes

## 9.5 Scalability Approach
- Designed for single-user desktop use
- Audio synthesis runs in browser (Web Audio API)
- LLM runs locally (Ollama)
- No server-side components required
- Can scale to multiple users by deploying as web application (future work)

**[DIAGRAM PLACEHOLDER: Figure 9.5 — Potential web deployment architecture]**

---

# 10. Testing

## 10.1 Test Plan
- **Unit tests** — TypeScript compilation (`npm run typecheck`)
- **Integration tests** — Manual testing of session lifecycle
- **Stability tests** — 20+ minute continuous playback
- **LLM tests** — Verify Ollama integration and fallback behavior

## 10.2 Test Cases
| Test Case | Description | Expected Result |
|---|---|---|
| App launches | Run `npm start` | Electron window opens, UI loads |
| Mode selection | Click each mode card | Card highlights, parameters update |
| Session start | Click "Start Session" | Audio begins, status changes to "playing" |
| Feedback | Click 👍/👎 during session | Parameters adapt, reason displayed |
| Pause/Resume | Click Pause then Resume | Audio stops then continues |
| Session end | Click "End Session" | Summary modal appears |
| LLM detection | Start with Ollama running | Badge shows "LLM Active" |
| Fallback | Start without Ollama | Badge shows "Fallback Mode", audio plays |
| Persistence | End session, restart app | Preferences retained |

## 10.3 Unit Testing
TypeScript compilation serves as the primary unit test:
```bash
npm run typecheck
```

## 10.4 Integration Testing
Manual integration testing covers:
- Full session lifecycle (start → adapt → end)
- IPC communication between main and renderer
- Audio engine phrase scheduling
- Adaptation engine parameter calculation
- Session state persistence

## 10.5 Test Results
All TypeScript compilation passes. Manual testing confirms:
- ✅ App launches successfully
- ✅ All three modes work
- ✅ Audio plays continuously
- ✅ Adaptation responds to feedback
- ✅ Sessions persist correctly
- ✅ LLM integration works when available
- ✅ Fallback works when LLM unavailable

---

# 11. Deployment

## 11.1 Deployment Architecture
The deployable unit is an Electron application package:
- Windows: `.exe` installer
- macOS: `.dmg` disk image
- Linux: `.AppImage` or `.deb` package

Package includes:
- Electron runtime
- React frontend (built)
- Main process (compiled)
- All dependencies bundled

**[DIAGRAM PLACEHOLDER: Figure 11.1 — Deployment architecture]**

## 11.2 CI/CD Pipeline
Future pipeline:
1. Run TypeScript compilation
2. Run linter
3. Build application
4. Run automated tests
5. Generate release artifacts
6. Publish to GitHub Releases

## 11.3 Electron Packaging
```bash
# Build for production
npm run build

# Package with electron-builder (future)
npm run package:win
npm run package:mac
npm run package:linux
```

## 11.4 Deployment Steps
1. Clone repository
2. Install dependencies: `npm install`
3. Build application: `npm run build`
4. Package for target platform
5. Distribute installer to users

## 11.5 Release Notes
**Version 1.0.0** (2026-07-07):
- Initial release
- Three modes: Focus, Calm, Sleep
- LLM integration with Ollama
- Procedural fallback composer
- Real-time adaptation engine
- Session persistence
- Personalization features

## 11.6 Known Issues and Limitations
- **GPU process crashes** — Some systems experience GPU crashes; workaround with `disable-gpu` flag
- **Ollama detection** — 30-second cache for availability checks may delay LLM activation
- **Audio context** — Requires user interaction before audio can play (browser security)
- **Windows path handling** — Some file operations may need adjustment for Windows paths

---

# 12. Support and Maintenance

## 12.1 Troubleshooting Guide
- **App won't launch** — Check Node.js version (20+), reinstall dependencies
- **Blank window** — Check console for errors, verify build completed
- **No audio** — Check system volume, ensure audio context allowed
- **LLM not detected** — Verify Ollama running: `ollama serve`, check port 11434
- **Session not saving** — Check write permissions in app directory

## 12.2 Frequently Asked Questions (FAQs)
- **Do I need Ollama?** No, the app works with procedural fallback
- **Can I use other LLMs?** Currently only llama3.2:3b is supported
- **Does it work offline?** Yes, after initial setup
- **Can I add custom modes?** Yes, add to `shared/modeProfiles.ts`
- **How do I reset preferences?** Delete `user_preferences.json`

## 12.3 Maintenance Process
- **Dependency updates** — Update `package.json` and run `npm install`
- **Mode adjustments** — Edit `shared/modeProfiles.ts`
- **Adaptation tuning** — Modify `electron/services/adaptationEngine.ts`
- **LLM prompt changes** — Edit `shared/phraseSchema.ts`

## 12.4 Contact Information
- Repository: https://github.com/VIP-CODER1/Neuro-Music
- Issues: https://github.com/VIP-CODER1/Neuro-Music/issues

---

# 13. Future Enhancements

## 13.1 Planned Features
- **Web version** — Deploy as web application for broader access
- **Additional LLM models** — Support for other Ollama models
- **Custom mode creation** — UI for users to create custom modes
- **Audio export** — Export sessions as audio files
- **Cloud sync** - Sync preferences across devices
- **Mobile app** — React Native version for iOS/Android

## 13.2 Improvement Areas
- **GPU stability** — Investigate and fix GPU process crashes
- **LLM detection** — Reduce cache time or add manual refresh
- **Audio quality** — Enhance synthesis algorithms and effects
- **Adaptation algorithms** - More sophisticated adaptation based on biometric data (future)
- **Testing** — Add automated test suite

---

# 14. Change Log

## 14.1 Version History
| Version | Date | Summary |
|---|---|---|
| 1.0.0 | 2026-07-07 | Initial release with Focus/Calm/Sleep modes, LLM integration, adaptation engine |

## 14.2 Change Summary
Initial release includes:
- Electron desktop application with React UI
- Tone.js audio synthesis engine
- Ollama LLM integration with llama3.2:3b
- Rule-based adaptation engine
- Session persistence with JSON schema validation
- Procedural fallback composer
- Personalization features
- Three distinct modes (Focus, Calm, Sleep)

---

# 15. References

## 15.1 Documentation References
- `docs/architecture.md` — Detailed architecture document
- `README.md` — Setup and usage instructions
- `COMPLETION_NOTES.md` — Implementation status and deferred items
- `task.md` — Original project requirements

## 15.2 Research Papers/Articles
- Adaptive music generation using LLMs
- Tone.js documentation — https://tonejs.github.io/
- Ollama documentation — https://ollama.com/docs
- Electron documentation — https://www.electronjs.org/docs

## 15.3 External Resources
- Tone.js — https://tonejs.github.io/
- Ollama — https://ollama.com/
- Electron — https://www.electronjs.org/
- React — https://react.dev/
- TypeScript — https://www.typescriptlang.org/
