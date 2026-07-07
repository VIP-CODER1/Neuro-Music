Neuro Music Assessment
Mandate
Build a production-grade adaptive audio application that generates AI soundscapes for focus, calm,
and recovery in real time.
No starter code
No hosted generation APIs in the core audio loop
New music generation using a local LLM is mandatory
Real-time adaptation is mandatory
The product must work without external EEG or biometric hardware
This is not a playlist demo. It is a product, systems, and execution test.
Assessment Goal
The candidate must design and implement a system that can:
Accept a user-selected mental-state goal such as Focus, Calm, or Sleep
Generate new music locally with a local LLM-driven composition or control layer
Adapt music parameters in real time based on session context and user feedback
Persist session data and preference signals
Deliver a working user-facing app with live controls and smooth playback
The solution should optimize for responsiveness, perceived audio quality, stability, and product clarity.
Timebox
Target completion window: 24-48 hours
The solution does not need a full commercial music engine. It must be deep enough to prove sound
architecture, working adaptation logic, and a usable end-to-end product.
Absolute Constraints
Rule Requirement
Hardware independence No EEG, heart-rate, or wearable dependency in the
main flow
Core behavior Audio must adapt during an active session, not only
between sessions
Network No required network calls during playback and
adaptation
• 
• 
• 
• 
• 
1. 
2. 
3. 
4. 
5. 
Rule
Local generation
Deliverable
Modes
Feedback loop
Architecture-first rule
What “Working” Means
Requirement
A local LLM must participate in generating new
music content, not only parameter control
Runnable local app with setup and demo instructions
Focus , 
Calm , and 
Sleep are all mandatory
User input must influence future adaptation
Coding begins only after architecture is written
A submission is considered working only if all of the following are true:
• 
• 
• 
• 
• 
• 
• 
The app launches locally without IDE-only steps
A user can start a session in any of the three required modes
Audio is continuously generated, layered, or adaptively sequenced
The system generates new music phrases, motifs, note events, or arrangement plans using a local
LLM
At least three musical parameters change during a session
The user can influence adaptation through explicit controls or feedback
A session can run for at least 
20 minutes without a fatal error or audio dropout
Phase 0: Architecture Defense
Before implementation, the candidate must create a written architecture proposal in Markdown and
commit it to the repository.
Required file:
/docs/architecture.md
Coding begins only after the architecture exists.
Required Architectural Decisions
All decisions must be explicit and justified.
1. Audio Generation Strategy
The candidate must choose and justify one of the following:
• 
• 
• 
Local LLM-generated symbolic music with local instrument rendering
Local LLM-generated arrangement plans over procedural synthesis
MIDI-driven generation with a local LLM composing note or chord sequences
Hybrid system combining local LLM composition with authored loops or adaptive transformation
• 
The justification must include:
• 
• 
• 
• 
• 
Why the chosen approach is realistic within the timebox
Which local LLM is used and why it is suitable for music token, MIDI, note-event, or structure
generation
How seamless looping or continuous playback is achieved
Expected CPU and memory characteristics
Failure cases introduced by the chosen audio strategy
2. Local Model Stack
The architecture document must explicitly define:
• 
• 
• 
• 
• 
• 
Which local LLM is used
Whether the model outputs note events, MIDI-like structures, section plans, or parameter
instructions
The runtime used to serve the model locally
Expected latency for music generation turns
How prompt context is bounded across long sessions
Fallback behavior if the model times out or produces unusable output
3. Adaptation Engine
The architecture document must explicitly define:
• 
• 
• 
• 
• 
Which user inputs drive adaptation
Which music parameters are controllable in real time
How the system avoids abrupt or distracting transitions
Whether adaptation is rule-based, scored, state-machine-driven, or model-driven
The update interval for adaptation decisions
Mandatory controllable parameters:
• 
• 
• 
• 
• 
Intensity
Density
Tempo or pulse rate
Spatial depth or reverb profile
Harmonic brightness or tonal tension
4. Session State Schema
A versioned JSON Schema must be committed at:
/schema/session_state.schema.json
Minimum required structure:
{
"$schema": "http://json-schema.org/draft-07/schema#",
"version": "1.0.0",
"type": "object",
"required": [
"session_id",
"timestamp_ms",
"mode",
"audio_state",
"user_signals",
"adaptation_state",
"status"
],
"properties": {
"session_id": { "type": "string" },
"timestamp_ms": { "type": "number" },
"mode": { "type": "string" },
"audio_state": { "type": "object" },
"user_signals": { "type": "object" },
"adaptation_state": { "type": "object" },
"status": { "type": "string" }
}
}
The implemented schema must cover:
• 
• 
• 
• 
• 
• 
• 
Active mode
Session duration
Generated musical segment metadata
Current musical parameter values
User adjustments and feedback events
Adaptation reason or trigger source
Playback status
5. App Architecture
The candidate must choose and justify one of the following:
• 
• 
• 
Desktop app
Web app with local-first runtime
Mobile-first prototype with local asset bundle
The architecture must define:
• 
• 
• 
Audio engine boundary
Local LLM generation boundary
UI boundary
Session persistence boundary
• 
Data flow between user input, adaptation logic, and playback engine
• 
6. Failure Modes
At least five failure modes must be documented with handling strategy.
Mandatory cases:
• 
• 
• 
• 
• 
Audible glitch during transition
User feedback contradicts the active adaptation direction
Session state becomes inconsistent with playback state
Audio asset or generator component fails mid-session
Local LLM output is malformed, repetitive, or unusable
No coding may begin until the architecture document has been reviewed.
Phase 1: Core Build
By the end of this phase, the candidate must deliver a working adaptive soundscape application with
live playback, live adaptation, and a wired UI.
Required Deliverables
1. Mode Selection
The app must support:
• 
• 
• 
Focus
Calm
Sleep
Each mode must start from a clearly different audio profile.
2. Continuous Audio Engine
The system must provide uninterrupted playback using one of the approved generation strategies.
The playback system must support:
• 
• 
• 
Layer activation or deactivation
Parameter interpolation over time
Safe transition logic without sudden jumps in loudness or texture
3. Local LLM Music Generation
The system must generate new musical content using a local LLM.
Acceptable outputs include:
• 
• 
Note sequences
Chord progressions
MIDI-like event structures
• 
Section or phrase plans that are rendered into audio locally
• 
The submission must show:
• 
• 
• 
The prompt or control contract sent to the local LLM
The structured output expected from the model
The rendering path from model output to audible playback
4. Real-Time Adaptation
During playback, the system must adapt based on at least three of the following:
• 
• 
• 
• 
• 
• 
Session elapsed time
User-selected intensity
Skip or restart behavior
Explicit thumbs-up or thumbs-down feedback
Focus timer progress
Wind-down timer progress
At least three musical parameters must change live.
5. Session Controls
A working UI must expose:
• 
• 
• 
• 
• 
Mode selector
Play and pause
Intensity control
Preference or feedback input
Session timer
6. State Persistence
The app must persist enough session data to influence a later session.
Examples include:
• 
• 
• 
• 
Preferred intensity range
Average session length
Most-used mode
Recent positive and negative feedback events
7. Schema-Conformant Output
The system must publish valid JSON snapshots or persisted records that conform exactly to:
/schema/session_state.schema.json
Phase 1 Checkpoint
All of the following are mandatory:
• 
• 
• 
• 
• 
• 
The UI is wired to real playback state
Audio changes during the session are observable
New music generation from the local LLM is observable in the playback flow
The three required modes feel distinct
Session state validates against 
/schema/session_state.schema.json
User input changes future or current adaptation behavior
If integration fails, the candidate must debug and complete integration.
Phase 2: Product Hardening
The candidate must improve robustness, audio quality, and personalization behavior.
A. Transition Quality
The system must reduce audible artifacts during:
• 
• 
• 
• 
Mode start
Layer changes
Intensity changes
Session completion
The candidate must explain the smoothing or interpolation strategy used.
B. Personalization Logic
The system must demonstrate a simple but defensible method for adapting future sessions from prior
usage.
Acceptable examples:
• 
• 
• 
Preference scoring
Rule-based profile adjustment
Lightweight local ranking logic
Required evidence
• 
• 
A stored preference representation
A visible change in default behavior after prior usage
C. Local Generation Robustness
The application must handle:
• 
• 
Repetitive model output
Invalid model output schema
• 
• 
Slow model response during an active session
Fallback continuation when fresh generation is temporarily unavailable
D. Reliability
The application must handle:
• 
• 
• 
• 
Missing local asset file
Corrupt persisted session state
Pause and resume edge cases
Rapid repeated user input
E. UX Completion
The UI must include:
• 
• 
• 
• 
• 
Current mode
Playback state
Session progress
Live adaptation indicators
End-of-session summary
Evaluation Criteria
The candidate will be evaluated on:
• 
• 
• 
• 
• 
• 
• 
Technical architecture quality
Local music generation design
Real-time audio behavior
Adaptation logic clarity
Product judgment
Stability under normal usage
Quality of tradeoff reasoning
Submission Expectations
The final submission must include:
• 
• 
• 
• 
• 
Source code
/docs/architecture.md
/schema/session_state.schema.json
Local setup instructions
Demo instructions
A short note explaining what was completed versus deferred
• 
Example Product Prompt
The system should be able to support a request such as:
“Start a 30-minute focus session with low distraction, light rhythmic motion, and
gradual intensity increase.”
Summary
Neuro Music is an adaptive audio product assessment. The challenge is not just to play ambient
sound, but to build a system that can generate, control, personalize, and sustain soundscapes that
respond to user intent in real time without relying on external neuro-hardware.