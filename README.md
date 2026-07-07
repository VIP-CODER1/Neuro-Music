# Neuro Music

Adaptive AI soundscapes for **Focus**, **Calm**, and **Sleep** — generated locally with Ollama and rendered in real time via Tone.js.
![Uploading image.png…]()

## Prerequisites

- **Node.js** 20+
- **Ollama** (optional but recommended for LLM composition): [https://ollama.com](https://ollama.com)

```bash
# Install and pull the local model
ollama pull llama3.2:3b
ollama serve
```

If Ollama is not running, the app uses a **procedural fallback composer** and remains fully functional offline.

## Setup

```bash
cd "Neuro Music"
npm install
```

## Run (Development)

```bash
npm run electron:dev
```

This starts the Vite dev server and Electron shell with hot reload.

## Run (Production Build)

```bash
npm start
```

## Demo Instructions

1. Launch the app (`npm run electron:dev` or `npm start`).
2. Confirm Ollama status in the header (green = LLM active, yellow = fallback).
3. Select a mode:
   - **Focus** — rhythmic pulse, brighter harmonics, gradual intensity ramp
   - **Calm** — warm pads, moderate tempo, gentle spatial drift
   - **Sleep** — deep drones, progressive wind-down over session duration
4. Adjust **Intensity** and **Duration** sliders.
5. Click **Start Session** (browser audio context requires user gesture).
6. Observe live adaptation indicators updating every ~5 seconds.
7. Use feedback controls:
   - 👍 increases brightness/density
   - 👎 softens texture (may freeze auto-ramp on contradiction)
   - **Skip phrase** triggers new LLM generation
   - **Restart flow** resets to mode baseline
8. Run a session for 5+ minutes to hear phrase transitions and parameter ramps.
9. End session to see summary and updated personalization defaults.
10. Start a second session — intensity defaults reflect prior usage.

### Example Product Prompt

> “Start a 30-minute focus session with low distraction, light rhythmic motion, and gradual intensity increase.”

Configure: **Focus** mode, **30 min** duration, **~40%** intensity.

## Architecture

See [docs/architecture.md](docs/architecture.md).

## Session State Schema

See [schema/session_state.schema.json](schema/session_state.schema.json).

Persisted snapshots: `%APPDATA%/neuro-music/sessions/` (Windows).

## Project Structure

```
docs/           Architecture proposal
schema/         JSON Schema for session state
electron/       Main process (LLM, adaptation, persistence)
shared/         Types, mode profiles, phrase schema
src/            React UI + Tone.js audio engine
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Ollama API endpoint |
| `OLLAMA_MODEL` | `llama3.2:3b` | Model for phrase generation |

## Completion Status

See [COMPLETION_NOTES.md](COMPLETION_NOTES.md).
