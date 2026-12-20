import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AudioValidationError,
  MAX_AUDIO_BYTES,
  validateAudioUpload,
} from '../server/src/audio/audioValidation';
import { parseFriendlyErrorMessage } from '../src/lib/errorMessage';
import {
  checkApiHealth,
  extractRecipeFromTranscript,
  requestRecipeImageGeneration,
  resolveApiUrl,
  transcribeAudioRecording,
} from '../src/services/voiceApi';
import type { StructuredRecipe } from '../src/types/recipe';

function makeMulterFile(bytes: Buffer, mimetype: string, size = bytes.length): Express.Multer.File {
  return {
    fieldname: 'audio',
    originalname: 'sample.bin',
    encoding: '7bit',
    mimetype,
    size,
    buffer: bytes,
    stream: undefined as unknown as Express.Multer.File['stream'],
    destination: '',
    filename: '',
    path: '',
  };
}

const SAMPLE_RECIPE: StructuredRecipe = {
  id: 'rec_api_1',
  ownerId: 'u1',
  title: 'Moong Dal Khichdi',
  description: 'Simple home khichdi.',
  cuisine: 'Indian Home Cooking',
  servings: 4,
  prepTimeMinutes: 10,
  cookTimeMinutes: 15,
  language: 'hinglish',
  originalTranscript: 'Ek katori dal aur swaad anusar namak.',
  correctedTranscript: 'Ek katori dal aur swaad anusar namak.',
  imageKey: 'dish_dal_tadka',
  ingredients: [
    {
      id: 'i1',
      name: 'Salt',
      spokenName: 'namak',
      quantity: 1,
      unit: 'tsp',
      gramsEstimate: 6,
      gramsRangeMin: 6,
      gramsRangeMax: 6,
      isLiquid: false,
      provenance: 'user_confirmed',
      originalExpression: 'swaad anusar namak',
      confidence: 'high',
      needsClarification: false,
      clarificationQuestion: null,
      preparationState: 'unspecified',
      scalable: true,
      userNote: 'Verified spoon',
    },
    {
      id: 'i2',
      name: 'Moong Dal',
      spokenName: 'dal',
      quantity: 1,
      unit: 'katori',
      gramsEstimate: 132,
      gramsRangeMin: 114,
      gramsRangeMax: 150,
      isLiquid: false,
      provenance: 'estimated',
      originalExpression: 'ek katori dal',
      confidence: 'medium',
      needsClarification: true,
      clarificationQuestion: 'Confirm bowl size',
      preparationState: 'washed',
      scalable: true,
      userNote: '',
    },
  ],
  steps: [{ stepNumber: 1, instruction: 'Cook until soft.', durationMinutes: 15, heatLevel: 'medium', tip: null }],
  aiSuggestions: [],
  uncertainties: [],
};

describe('parseFriendlyErrorMessage', () => {
  it('extracts JSON-encoded Firestore errors, plain messages, and safe fallbacks', () => {
    expect(parseFriendlyErrorMessage(new Error('{"error":"Permission denied."}'), 'fallback')).toBe(
      'Permission denied.'
    );
    expect(parseFriendlyErrorMessage(new Error('{"error":"   "}'), 'fallback')).toBe('{"error":"   "}');
    expect(parseFriendlyErrorMessage(new Error('Network offline'), 'fallback')).toBe('Network offline');
    expect(parseFriendlyErrorMessage(new Error('{invalid json'), 'fallback')).toBe('{invalid json');
    expect(parseFriendlyErrorMessage(new Error(''), 'fallback')).toBe('fallback');
    expect(parseFriendlyErrorMessage('raw string', 'fallback')).toBe('fallback');
    expect(parseFriendlyErrorMessage(null, 'fallback')).toBe('fallback');
  });
});

describe('voiceApi URL resolution & request helpers', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('resolves same-origin paths by default and validates explicit VITE_API_BASE_URL values', () => {
    expect(resolveApiUrl('/api/health', '')).toBe('/api/health');
    expect(resolveApiUrl('api/health', undefined)).toBe('/api/health');
    expect(resolveApiUrl('/api/recipes/extract', 'https://api.andaaz-se.example.com///')).toBe(
      'https://api.andaaz-se.example.com/api/recipes/extract'
    );
    expect(() => resolveApiUrl('/api/health', 'javascript:alert(1)')).toThrow(/protocol/i);
    expect(() => resolveApiUrl('/api/health', 'not-a-valid-url')).toThrow(/Invalid VITE_API_BASE_URL/i);
  });

  it('handles checkApiHealth success and failure responses', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 'ok', geminiConfigured: true, maxAudioBytes: 20971520 }), {
        status: 200,
      })
    );
    await expect(checkApiHealth()).resolves.toMatchObject({ status: 'ok', geminiConfigured: true });

    globalThis.fetch = vi.fn().mockResolvedValueOnce(new Response('fail', { status: 503 }));
    await expect(checkApiHealth()).rejects.toThrow(/Unable to reach ANDAAZ SE/i);
  });

  it('sends multipart audio with Bearer token in transcribeAudioRecording and surfaces server error messages', async () => {
    const fetchSpy = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, data: { originalTranscript: 'Ek katori dal', language: 'hinglish' } }), {
        status: 200,
      })
    );
    globalThis.fetch = fetchSpy;

    const blob = new Blob([new Uint8Array(512)], { type: 'audio/webm' });
    const res = await transcribeAudioRecording({
      blob,
      fileName: 'note.webm',
      language: 'hinglish',
      durationSeconds: 12.6,
      idToken: 'test-firebase-id-token-1234567890',
    });
    expect(res.originalTranscript).toBe('Ek katori dal');
    const [calledUrl, init] = fetchSpy.mock.calls[0];
    expect(calledUrl).toBe('/api/audio/transcribe');
    expect((init as RequestInit).method).toBe('POST');
    expect(((init as RequestInit).headers as Record<string, string>).Authorization).toBe(
      'Bearer test-firebase-id-token-1234567890'
    );
    expect(((init as RequestInit).body as FormData).get('durationSeconds')).toBe('13');

    await expect(
      transcribeAudioRecording({ blob, fileName: 'unauth.webm', language: 'en', durationSeconds: 5 })
    ).rejects.toThrow(/sign in with google/i);

    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: false, error: 'Unsupported audio MIME type.' }), { status: 400 })
    );
    await expect(
      transcribeAudioRecording({
        blob,
        fileName: 'bad.txt',
        language: 'en',
        durationSeconds: 5,
        idToken: 'test-firebase-id-token-1234567890',
      })
    ).rejects.toThrow('Unsupported audio MIME type.');
  });

  it('filters only user_confirmed overrides in extractRecipeFromTranscript and falls back cleanly on image failure', async () => {
    const fetchSpy = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, data: SAMPLE_RECIPE }), { status: 200 })
    );
    globalThis.fetch = fetchSpy;

    await extractRecipeFromTranscript({
      transcript: 'Ek katori dal aur swaad anusar namak.',
      originalTranscript: 'Ek katori dal aur swaad anusar namak.',
      language: 'hinglish',
      katoriMl: 150,
      defaultServings: 4,
      existingIngredients: SAMPLE_RECIPE.ingredients,
      idToken: 'test-firebase-id-token-1234567890',
    });

    const sentInit = fetchSpy.mock.calls[0][1] as RequestInit;
    expect((sentInit.headers as Record<string, string>).Authorization).toBe(
      'Bearer test-firebase-id-token-1234567890'
    );
    const sentBody = JSON.parse(String(sentInit.body));
    expect(sentBody.confirmedOverrides).toHaveLength(1);
    expect(sentBody.confirmedOverrides[0].name).toBe('Salt');

    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: false, code: 'PAID_KEY_REQUIRED', error: 'Disabled.' }), {
        status: 503,
      })
    );
    const imgFallback = await requestRecipeImageGeneration({
      recipe: SAMPLE_RECIPE,
      idToken: 'test-firebase-id-token-1234567890',
    });
    expect(imgFallback.status).toBe('failed');
    expect(imgFallback.errorCode).toBe('PAID_KEY_REQUIRED');
    expect(imgFallback.errorMessage).toBe('Disabled.');

    const unauthImg = await requestRecipeImageGeneration({ recipe: SAMPLE_RECIPE });
    expect(unauthImg.status).toBe('unavailable');
    expect(unauthImg.errorCode).toBe('AUTH_REQUIRED');
  });
});

describe('Audio Magic-Byte & Boundary Validation', () => {
  it('accepts valid WAV, OGG, FLAC, MP3 (ID3 & frame sync), MP4/M4A, and WebM headers', () => {
    const wav = Buffer.alloc(300, 0);
    wav.write('RIFF', 0, 'ascii');
    wav.write('WAVE', 8, 'ascii');
    expect(validateAudioUpload(makeMulterFile(wav, 'audio/wav')).mimeType).toBe('audio/wav');

    const ogg = Buffer.alloc(300, 0);
    ogg.write('OggS', 0, 'ascii');
    expect(validateAudioUpload(makeMulterFile(ogg, 'audio/ogg')).mimeType).toBe('audio/ogg');
    expect(validateAudioUpload(makeMulterFile(ogg, 'application/ogg')).mimeType).toBe('audio/ogg');

    const flac = Buffer.alloc(300, 0);
    flac.write('fLaC', 0, 'ascii');
    expect(validateAudioUpload(makeMulterFile(flac, 'audio/flac')).mimeType).toBe('audio/flac');

    const id3 = Buffer.alloc(300, 0);
    id3.write('ID3', 0, 'ascii');
    expect(validateAudioUpload(makeMulterFile(id3, 'audio/mpeg')).mimeType).toBe('audio/mp3');

    const mp3Frame = Buffer.alloc(300, 0);
    mp3Frame[0] = 0xff;
    mp3Frame[1] = 0xfb;
    expect(validateAudioUpload(makeMulterFile(mp3Frame, 'audio/mp3')).mimeType).toBe('audio/mp3');

    const mp4 = Buffer.alloc(300, 0);
    mp4.write('ftyp', 4, 'ascii');
    expect(validateAudioUpload(makeMulterFile(mp4, 'audio/mp4')).mimeType).toBe('audio/mp4');

    const webm = Buffer.alloc(300, 0);
    webm[0] = 0x1a;
    webm[1] = 0x45;
    webm[2] = 0xdf;
    webm[3] = 0xa3;
    expect(validateAudioUpload(makeMulterFile(webm, 'video/webm')).mimeType).toBe('audio/webm');
  });

  it('rejects missing, empty, oversized, corrupted, and disallowed MIME uploads', () => {
    expect(() => validateAudioUpload(undefined)).toThrow(AudioValidationError);
    expect(() => validateAudioUpload(makeMulterFile(Buffer.alloc(100), 'audio/wav'))).toThrow(/empty or too short/i);
    expect(() =>
      validateAudioUpload(makeMulterFile(Buffer.alloc(300), 'audio/wav', MAX_AUDIO_BYTES + 1))
    ).toThrow(/20 MB/i);

    const garbage = Buffer.alloc(300, 0x41);
    expect(() => validateAudioUpload(makeMulterFile(garbage, 'audio/wav'))).toThrow(/Unsupported or corrupted/i);

    const wav = Buffer.alloc(300, 0);
    wav.write('RIFF', 0, 'ascii');
    wav.write('WAVE', 8, 'ascii');
    expect(() => validateAudioUpload(makeMulterFile(wav, 'application/javascript'))).toThrow(/Unsupported audio MIME/i);
  });
});
