import Ajv from 'ajv';
import type { SessionMode, PhrasePlan, AudioParameters } from '../../shared/types.js';
import {
  buildLLMPrompt,
  extractJsonFromLLMResponse,
  PHRASE_JSON_SCHEMA,
  hashMotif,
} from '../../shared/phraseSchema.js';
import { getModeProfile } from '../../shared/modeProfiles.js';
import { createFallbackPhrase } from './fallbackComposer.js';

const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? 'llama3.2:3b';
const GENERATION_TIMEOUT_MS = 20000;
const AVAILABILITY_CHECK_INTERVAL_MS = 30000;
const AVAILABILITY_CHECK_TIMEOUT_MS = 3000;

const ajv = new Ajv();
const validatePhrase = ajv.compile(PHRASE_JSON_SCHEMA);

export class LLMComposer {
  private llmAvailable = false;
  private recentMotifHashes: string[] = [];
  private lastCheckMs = 0;

  async checkAvailability(): Promise<boolean> {
    // Force check on startup or if cache expired
    if (Date.now() - this.lastCheckMs < AVAILABILITY_CHECK_INTERVAL_MS && this.lastCheckMs > 0) {
      console.log('LLM availability check (cached):', this.llmAvailable);
      return this.llmAvailable;
    }
    try {
      console.log('Checking LLM availability at:', OLLAMA_URL);
      const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(AVAILABILITY_CHECK_TIMEOUT_MS) });
      this.llmAvailable = res.ok;
      console.log('LLM availability check result:', this.llmAvailable, 'status:', res.status);
    } catch (err) {
      this.llmAvailable = false;
      console.log('LLM availability check failed:', err);
    }
    this.lastCheckMs = Date.now();
    return this.llmAvailable;
  }

  isAvailable(): boolean {
    return this.llmAvailable;
  }

  async composePhrase(
    mode: SessionMode,
    params: AudioParameters,
    elapsedSec: number,
    feedbackSummary: string,
    sessionId: string
  ): Promise<{ phrase: PhrasePlan; source: 'llm' | 'fallback' }> {
    const available = await this.checkAvailability();
    if (!available) {
      return {
        phrase: createFallbackPhrase(mode, params, sessionId, this.recentMotifHashes),
        source: 'fallback',
      };
    }

    const profile = getModeProfile(mode);
    const prompt = buildLLMPrompt(
      mode,
      params,
      elapsedSec,
      feedbackSummary,
      this.recentMotifHashes.slice(-3),
      profile.description
    );

    try {
      const phrase = await this.requestWithRetry(prompt, mode, params, sessionId);
      const motifHash = hashMotif(phrase);
      if (this.recentMotifHashes.includes(motifHash)) {
        phrase.melody = phrase.melody.map((n, i) => ({
          ...n,
          note: n.note + (i % 2 === 0 ? 2 : -2),
        }));
      }
      this.recentMotifHashes.push(hashMotif(phrase));
      if (this.recentMotifHashes.length > 10) this.recentMotifHashes.shift();
      return { phrase, source: 'llm' };
    } catch {
      return {
        phrase: createFallbackPhrase(mode, params, `${sessionId}-${Date.now()}`, this.recentMotifHashes),
        source: 'fallback',
      };
    }
  }

  private async requestWithRetry(
    prompt: string,
    mode: SessionMode,
    params: AudioParameters,
    sessionId: string
  ): Promise<PhrasePlan> {
    // First attempt with the standard prompt
    try {
      return await this.callOllama(prompt);
    } catch (e1) {
      console.warn(`LLM first attempt failed: ${e1}. Retrying with stricter prompt.`);
      // Second attempt with a stricter prompt to enforce JSON output
      const stricterPrompt = `${prompt}\n\nCRITICAL: Return ONLY raw JSON. No markdown fences.`;
      return this.callOllama(stricterPrompt).catch((e2) => {
        console.error(`LLM second attempt failed: ${e2}. Using fallback composer.`);
        return createFallbackPhrase(mode, params, sessionId, this.recentMotifHashes);
      });
    }
  }

  private async callOllama(prompt: string): Promise<PhrasePlan> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), GENERATION_TIMEOUT_MS);

    try {
      const res = await fetch(`${OLLAMA_URL}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: OLLAMA_MODEL,
          prompt,
          stream: false,
          options: { temperature: 0.8, num_predict: 512 },
        }),
        signal: controller.signal,
      });

      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);

      const data = (await res.json()) as { response?: string };
      if (!data.response) throw new Error('Empty Ollama response');

      const parsed = extractJsonFromLLMResponse(data.response);
      if (!validatePhrase(parsed)) {
        throw new Error(`Invalid phrase schema: ${JSON.stringify(validatePhrase.errors)}`);
      }
      return parsed as unknown as PhrasePlan;
    } finally {
      clearTimeout(timeout);
    }
  }
}
