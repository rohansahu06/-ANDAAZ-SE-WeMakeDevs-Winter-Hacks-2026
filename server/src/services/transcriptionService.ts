import { analyzeTranscriptUncertainties } from '../../../src/domain/transcriptAnalyzer';
import type { RecipeLanguage, TranscriptionResult } from '../../../src/types/recipe';
import { getAudioAiClient, isGeminiConfigured } from '../ai/geminiClient';
import type { ValidatedAudioBuffer } from '../audio/audioValidation';
import {
  createLinkedAbortController,
  isAbortError,
  raceWithLinkedAbort,
} from '../utils/abort';

const TRANSCRIBE_TIMEOUT_MS = 45_000;

const TRANSCRIPTION_RULES_TEXT = [
  'Rules:',
  '1. Preserve spoken quantities, fractions, and household measures (ek mutthi, do katori, aadha chammach, 250 gram, thoda sa, swaad anusar) exactly as spoken.',
  '2. Do NOT convert household units into metric numbers during transcription.',
  '3. Do NOT invent words that were not spoken.',
  '4. If a word or phrase is muffled, overwhelmed by kitchen noise, or unclear, output [inaudible] at that spot.',
  '5. Output only the clean transcript text with natural punctuation.',
].join(' ');

const LANGUAGE_GUIDANCE: Record<RecipeLanguage, string> = {
  hi: 'The speaker is speaking primarily in Hindi (Devanagari or Romanized Hindi). Transcribe Hindi cooking words and household measurements accurately.',
  en: 'The speaker is speaking primarily in English, possibly with Indian ingredient names.',
  hinglish:
    'The speaker is speaking in Hinglish (a natural mix of Hindi and English). Preserve Hinglish terms like katori, mutthi, chammach, chutki, thoda sa, swaad anusar, and exact numbers verbatim.',
  auto: 'Detect Hindi, English, or Hinglish automatically and transcribe verbatim.',
};

const TRANSCRIPTION_PROMPTS: Record<RecipeLanguage, string> = {
  hi: `Transcribe this Indian home-cooking audio verbatim. ${LANGUAGE_GUIDANCE.hi} ${TRANSCRIPTION_RULES_TEXT}`,
  en: `Transcribe this Indian home-cooking audio verbatim. ${LANGUAGE_GUIDANCE.en} ${TRANSCRIPTION_RULES_TEXT}`,
  hinglish: `Transcribe this Indian home-cooking audio verbatim. ${LANGUAGE_GUIDANCE.hinglish} ${TRANSCRIPTION_RULES_TEXT}`,
  auto: `Transcribe this Indian home-cooking audio verbatim. ${LANGUAGE_GUIDANCE.auto} ${TRANSCRIPTION_RULES_TEXT}`,
};

function delayWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  if (signal.aborted) {
    return Promise.reject(new TranscriptionServiceError('Audio transcription was cancelled.', 499));
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new TranscriptionServiceError('Audio transcription was cancelled.', 499));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function extractUpstreamStatus(error: unknown): number | null {
  if (error instanceof TranscriptionServiceError) {
    return error.statusCode;
  }
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status <= 599) {
      return status;
    }
  }
  return null;
}

export interface TranscriptionServiceDeps {
  isKeyConfigured?: () => boolean;
  invokeAudioModel?: (params: {
    base64Audio: string;
    mimeType: string;
    instructionPrompt: string;
    timeoutMs: number;
    signal: AbortSignal;
  }) => Promise<{ output_text?: string | null }>;
}

export async function transcribeCookingAudio(
  params: {
    audio: ValidatedAudioBuffer;
    language: RecipeLanguage;
    durationSeconds: number;
    signal?: AbortSignal;
  },
  deps: TranscriptionServiceDeps = {}
): Promise<TranscriptionResult> {
  const configured = (deps.isKeyConfigured ?? isGeminiConfigured)();
  if (!configured) {
    throw new TranscriptionServiceError(
      'Speech transcription is unavailable because GEMINI_API_KEY is not configured on the server.',
      503
    );
  }

  if (params.signal?.aborted) {
    throw new TranscriptionServiceError('Audio transcription was cancelled.', 499);
  }

  let base64Audio: string | null = params.audio.buffer.toString('base64');
  // Release multi-MB raw audio buffer reference before awaiting upstream network I/O
  params.audio.buffer = Buffer.alloc(0);

  const instructionPrompt =
    TRANSCRIPTION_PROMPTS[params.language] ?? TRANSCRIPTION_PROMPTS.auto;

  let lastError: unknown = null;

  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (params.signal?.aborted) {
        throw new TranscriptionServiceError('Audio transcription was cancelled.', 499);
      }

      const linked = createLinkedAbortController(TRANSCRIBE_TIMEOUT_MS, params.signal);
      try {
        const audioPayload = base64Audio;
        const invocationPromise = deps.invokeAudioModel
          ? deps.invokeAudioModel({
              base64Audio: audioPayload,
              mimeType: params.audio.mimeType,
              instructionPrompt,
              timeoutMs: TRANSCRIBE_TIMEOUT_MS,
              signal: linked.signal,
            })
          : getAudioAiClient().interactions.create(
              {
                model: 'gemini-3.5-transcribe',
                input: [
                  {
                    type: 'audio',
                    data: audioPayload,
                    mime_type: params.audio.mimeType,
                  },
                  {
                    type: 'text',
                    text: instructionPrompt,
                  },
                ],
                store: false,
              },
              {
                timeout_ms: TRANSCRIBE_TIMEOUT_MS,
                signal: linked.signal,
              }
            );

        const interaction = await raceWithLinkedAbort(
          invocationPromise,
          linked,
          () =>
            new TranscriptionServiceError(
              `Audio transcription timed out after ${Math.round(TRANSCRIBE_TIMEOUT_MS / 1000)}s.`,
              504
            ),
          () => new TranscriptionServiceError('Audio transcription was cancelled.', 499)
        );

        const transcript = (interaction.output_text ?? '').trim();
        if (!transcript) {
          throw new TranscriptionServiceError(
            'No audible speech could be transcribed from the recording. Please try speaking closer to the microphone.',
            422
          );
        }

        const analysis = analyzeTranscriptUncertainties(transcript);
        const confidence =
          analysis.warnings.length > 0
            ? 'low'
            : analysis.uncertainTokens.some((t) => t.category === 'speech')
              ? 'medium'
              : 'high';

        return {
          originalTranscript: transcript,
          detectedLanguage: params.language,
          confidence,
          uncertainTokens: analysis.uncertainTokens,
          warnings: analysis.warnings,
          durationSeconds: params.durationSeconds,
          provider: 'gemini-3.5-transcribe',
        };
      } catch (error) {
        if (params.signal?.aborted) {
          throw new TranscriptionServiceError('Audio transcription was cancelled.', 499);
        }
        if (linked.didTimeout() || (isAbortError(error) && linked.signal.aborted)) {
          throw new TranscriptionServiceError(
            `Audio transcription timed out after ${Math.round(TRANSCRIBE_TIMEOUT_MS / 1000)}s.`,
            504
          );
        }
        lastError = error;
        const status = extractUpstreamStatus(error);
        // Fail fast on permanent 4xx errors (except 429 rate-limit) and 504 timeouts
        if (status === 504 || (status !== null && status >= 400 && status < 500 && status !== 429)) {
          if (error instanceof TranscriptionServiceError) {
            throw error;
          }
          throw new TranscriptionServiceError(
            status === 504
              ? 'Audio transcription timed out. Please retry with a shorter clip.'
              : 'Audio transcription request was rejected. Please verify the audio recording and retry.',
            status
          );
        }
        if (attempt === 0) {
          await delayWithSignal(600, params.signal);
        }
      } finally {
        linked.cleanup();
      }
    }

    if (lastError instanceof TranscriptionServiceError) {
      throw lastError;
    }
    const statusCode = extractUpstreamStatus(lastError) ?? 502;
    const safeMessage =
      statusCode === 429
        ? 'Audio transcription rate limit reached. Please retry in a few seconds.'
        : 'Audio transcription service is temporarily unavailable. Please retry.';
    throw new TranscriptionServiceError(safeMessage, statusCode);
  } finally {
    base64Audio = null;
  }
}

export class TranscriptionServiceError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'TranscriptionServiceError';
    this.statusCode = statusCode;
  }
}
