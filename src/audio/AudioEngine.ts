import * as Tone from 'tone';
import type { PhrasePlan, AudioParameters } from '@shared/types';

const CHORD_NOTES: Record<string, string[]> = {
  Am: ['A3', 'C4', 'E4'],
  Am7: ['A3', 'C4', 'E4', 'G4'],
  C: ['C4', 'E4', 'G4'],
  Cmaj7: ['C4', 'E4', 'G4', 'B4'],
  Dm: ['D4', 'F4', 'A4'],
  Dm7: ['D4', 'F4', 'A4', 'C5'],
  Em: ['E4', 'G4', 'B4'],
  Em7: ['E4', 'G4', 'B4', 'D5'],
  F: ['F3', 'A3', 'C4'],
  Fmaj7: ['F3', 'A3', 'C4', 'E4'],
  G: ['G3', 'B3', 'D4'],
  G6: ['G3', 'B3', 'D4', 'E4'],
  G7: ['G3', 'B3', 'D4', 'F4'],
};

function midiToNote(midi: number): string {
  return Tone.Frequency(midi, 'midi').toNote();
}

function resolveChord(symbol: string): string[] {
  return CHORD_NOTES[symbol] ?? CHORD_NOTES['Am'];
}

export class AudioEngine {
  private padSynth: Tone.PolySynth | null = null;
  private melodySynth: Tone.PolySynth | null = null;
  private pulseSynth: Tone.MembraneSynth | null = null;
  private droneSynth: Tone.FMSynth | null = null;
  private textureNoise: Tone.Noise | null = null;
  private textureFilter: Tone.Filter | null = null;
  private reverb: Tone.Reverb | null = null;
  private widener: Tone.StereoWidener | null = null;
  private masterGain: Tone.Gain | null = null;
  private limiter: Tone.Limiter | null = null;

  private phraseQueue: PhrasePlan[] = [];
  private currentPhraseId = '';
  private scheduledEvents: number[] = [];
  private layerGains: Record<string, Tone.Gain> = {};
  private initialized = false;
  private playing = false;
  private currentParams: AudioParameters = {
    intensity: 0.5,
    density: 0.5,
    tempo_bpm: 70,
    spatial_depth: 0.5,
    harmonic_brightness: 0.5,
  };

  async initialize(): Promise<void> {
    if (this.initialized) return;
    await Tone.start();

    this.limiter = new Tone.Limiter(-3).toDestination();
    this.masterGain = new Tone.Gain(0).connect(this.limiter);
    this.reverb = new Tone.Reverb({ decay: 4, wet: 0.35 }).connect(this.masterGain);
    this.widener = new Tone.StereoWidener(0.3).connect(this.reverb);

    for (const layer of ['pad', 'melody', 'pulse', 'drone', 'texture']) {
      this.layerGains[layer] = new Tone.Gain(0).connect(this.widener);
    }

    this.padSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sine' },
      envelope: { attack: 1.2, decay: 0.5, sustain: 0.7, release: 2.5 },
    });

    this.melodySynth = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 2,
      modulationIndex: 1.5,
      envelope: { attack: 0.05, decay: 0.2, sustain: 0.3, release: 1.5 },
    });

    this.pulseSynth = new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 4,
      envelope: { attack: 0.001, decay: 0.3, sustain: 0, release: 0.8 },
    });

    this.droneSynth = new Tone.FMSynth({
      harmonicity: 1,
      modulationIndex: 0.5,
      envelope: { attack: 3, decay: 1, sustain: 0.8, release: 4 },
    });

    this.textureFilter = new Tone.Filter(800, 'lowpass');
    this.textureNoise = new Tone.Noise('pink').connect(this.textureFilter);
    this.textureFilter.connect(this.layerGains.texture);
    this.textureNoise.volume.value = -24;

    this.padSynth.connect(this.layerGains.pad);
    this.melodySynth.connect(this.layerGains.melody);
    this.pulseSynth.connect(this.layerGains.pulse);
    this.droneSynth.connect(this.layerGains.drone);

    Tone.Transport.loop = false;
    this.initialized = true;
  }

  async start(initialParams: AudioParameters): Promise<void> {
    await this.initialize();
    this.currentParams = { ...initialParams };
    this.applyParamsImmediate(initialParams);
    this.masterGain?.gain.rampTo(0.7 * initialParams.intensity, 5);
    Tone.Transport.bpm.value = initialParams.tempo_bpm;
    if (Tone.Transport.state !== 'started') Tone.Transport.start();
    this.playing = true;
  }

  pause(): void {
    Tone.Transport.pause();
    this.playing = false;
  }

  resume(): void {
    Tone.Transport.start();
    this.playing = true;
  }

  async stop(): Promise<void> {
    this.clearScheduled();
    this.masterGain?.gain.rampTo(0, 3);
    await new Promise((r) => setTimeout(r, 3100));
    Tone.Transport.stop();
    Tone.Transport.cancel();
    this.playing = false;
    this.phraseQueue = [];
  }

  enqueuePhrase(phrase: PhrasePlan): void {
    this.phraseQueue.push(phrase);
    if (!this.currentPhraseId) {
      this.playNextPhrase();
    }
  }

  getQueueDepth(): number {
    return this.phraseQueue.length;
  }

  getCurrentPhraseId(): string {
    return this.currentPhraseId;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  getTransportTime(): number {
    return Tone.Transport.seconds;
  }

  rampParameters(params: AudioParameters, rampSec = 3): void {
    this.currentParams = { ...params };
    Tone.Transport.bpm.rampTo(params.tempo_bpm, rampSec);

    const intensityGain = 0.3 + params.intensity * 0.7;
    this.masterGain?.gain.rampTo(intensityGain, rampSec);

    const reverbWet = 0.15 + params.spatial_depth * 0.65;
    this.reverb?.wet.rampTo(reverbWet, rampSec);

    this.widener?.width.rampTo(0.2 + params.spatial_depth * 0.6, rampSec);

    const brightness = params.harmonic_brightness;
    this.padSynth?.set({ envelope: { release: 1.5 + params.spatial_depth } });
    this.melodySynth?.set({
      modulationIndex: 0.5 + brightness * 3,
    } as any);
    this.textureFilter?.frequency.rampTo(400 + brightness * 2000, rampSec);
    this.textureNoise!.volume.rampTo(-30 + params.density * 12, rampSec);
  }

  private applyParamsImmediate(params: AudioParameters): void {
    Tone.Transport.bpm.value = params.tempo_bpm;
    this.masterGain!.gain.value = 0.3 + params.intensity * 0.7;
    this.reverb!.wet.value = 0.15 + params.spatial_depth * 0.65;
    this.widener!.width.value = 0.2 + params.spatial_depth * 0.6;
    this.melodySynth?.set({ modulationIndex: 0.5 + params.harmonic_brightness * 3 } as any);
    this.textureFilter!.frequency.value = 400 + params.harmonic_brightness * 2000;
  }

  private playNextPhrase(): void {
    const phrase = this.phraseQueue.shift();
    if (!phrase) return;

    this.clearScheduled();
    this.currentPhraseId = phrase.phrase_id;

    const barDuration = (60 / Tone.Transport.bpm.value) * 4;
    const phraseDuration = barDuration * phrase.bars;
    const now = Tone.Transport.seconds + 0.1;

    this.crossfadeLayers(phrase.layers, 2);

    phrase.chords.forEach((chord, i) => {
      const time = now + i * barDuration;
      const notes = resolveChord(chord);
      if (phrase.layers.pad) {
        const id = Tone.Transport.schedule((t) => {
          this.padSynth?.triggerAttackRelease(notes, barDuration * 0.95, t, 0.15 + this.currentParams.intensity * 0.2);
        }, time);
        this.scheduledEvents.push(id);
      }
      if (phrase.layers.drone && i === 0) {
        const id = Tone.Transport.schedule((t) => {
          this.droneSynth?.triggerAttackRelease(notes[0], phraseDuration, t, 0.1);
        }, time);
        this.scheduledEvents.push(id);
      }
    });

    if (phrase.layers.melody) {
      let beat = 0;
      phrase.melody.forEach((note) => {
        const beatDur = (60 / Tone.Transport.bpm.value) * note.duration;
        const time = now + beat;
        const id = Tone.Transport.schedule((t) => {
          this.melodySynth?.triggerAttackRelease(
            midiToNote(note.note),
            beatDur * 0.9,
            t,
            (note.velocity ?? 0.5) * this.currentParams.intensity
          );
        }, time);
        this.scheduledEvents.push(id);
        beat += beatDur;
      });
    }

    if (phrase.layers.pulse) {
      const pulseInterval = (60 / Tone.Transport.bpm.value) / (1 + this.currentParams.density);
      for (let t = now; t < now + phraseDuration; t += pulseInterval) {
        const id = Tone.Transport.schedule((time) => {
          this.pulseSynth?.triggerAttackRelease('C2', '8n', time, 0.08 + this.currentParams.density * 0.15);
        }, t);
        this.scheduledEvents.push(id);
      }
    }

    if (phrase.layers.texture) {
      this.textureNoise?.start();
    }

    const nextId = Tone.Transport.schedule(() => {
      this.playNextPhrase();
    }, now + phraseDuration - 0.5);
    this.scheduledEvents.push(nextId);
  }

  private crossfadeLayers(layers: PhrasePlan['layers'], sec: number): void {
    const map: Record<string, boolean> = layers;
    for (const [layer, active] of Object.entries(map)) {
      const gain = this.layerGains[layer];
      if (!gain) continue;
      gain.gain.rampTo(active ? 1 : 0, sec);
    }
  }

  private clearScheduled(): void {
    this.scheduledEvents.forEach((id) => Tone.Transport.clear(id));
    this.scheduledEvents = [];
  }

  dispose(): void {
    this.clearScheduled();
    this.padSynth?.dispose();
    this.melodySynth?.dispose();
    this.pulseSynth?.dispose();
    this.droneSynth?.dispose();
    this.textureNoise?.dispose();
    this.reverb?.dispose();
  }
}

export const audioEngine = new AudioEngine();
