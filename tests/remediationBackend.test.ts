import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiApp } from '../server/src/app';
import {
  FirebaseAuthConfigError,
  type FirebaseAuthVerifier,
} from '../server/src/auth/firebaseAuth';
import { extractStructuredRecipe } from '../server/src/services/recipeExtractionService';
import {
  clearRecipeImageCacheForTesting,
  generateRecipeImage,
  MAX_REGENERATIONS_PER_RECIPE,
} from '../server/src/services/recipeImageService';
import { transcribeCookingAudio } from '../server/src/services/transcriptionService';

const VALID_PNG_BASE64 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  ...Array.from({ length: 32 }, (_, i) => i + 1),
]).toString('base64');

const VALID_WEBM_BYTES = (() => {
  const buf = Buffer.alloc(512, 0);
  buf[0] = 0x1a;
  buf[1] = 0x45;
  buf[2] = 0xdf;
  buf[3] = 0xa3;
  return buf;
})();

const SAMPLE_AI_JSON = JSON.stringify({
  title: 'Jeera Dal',
  description: 'Simple home-style lentil dish.',
  cuisine: 'North Indian',
  servings: 4,
  prepTimeMinutes: 10,
  cookTimeMinutes: 20,
  ingredients: [
    {
      name: 'Toor Dal',
      spokenName: 'arhar dal',
      quantity: 1,
      unit: 'katori',
      originalExpression: 'ek katori arhar dal',
      preparationState: 'washed',
      explicitlySpoken: false,
    },
  ],
  steps: [
    {
      stepNumber: 1,
      instruction: 'Pressure cook washed dal with turmeric.',
      durationMinutes: 15,
      heatLevel: 'medium',
      tip: null,
    },
  ],
  aiSuggestions: [],
  uncertainties: [],
});

const SAMPLE_IMAGE_BODY = {
  recipeId: 'shared_recipe_1',
  title: 'Palak Paneer',
  cuisine: 'North Indian',
  ingredients: [
    { name: 'Spinach', spokenName: 'palak', preparationState: 'blanched', userNote: '' },
    { name: 'Paneer', spokenName: 'paneer', preparationState: 'cubed', userNote: '' },
  ],
  steps: [{ instruction: 'Simmer paneer cubes in spinach puree.', heatLevel: 'medium' as const }],
  uncertainties: [],
};

describe('Backend Auth, Scoped Rate Limits, Image Concurrency & Abort Forwarding', () => {
  beforeEach(() => {
    clearRecipeImageCacheForTesting();
  });

  it('rejects missing, malformed, invalid, and expired tokens with 401 and fails closed with 503 on config errors', async () => {
    const expiredToken = 'expired-firebase-token-value-1234567890';
    const invalidToken = 'invalid-firebase-token-value-1234567890';
    const validToken = 'valid-firebase-token-value-1234567890';

    const verifier: FirebaseAuthVerifier = {
      async verifyIdToken(token: string) {
        if (token === expiredToken) {
          throw Object.assign(new Error('Token expired'), { code: 'auth/id-token-expired' });
        }
        if (token === validToken) {
          return { uid: 'uid_alice', email: 'alice@example.test', emailVerified: true };
        }
        throw Object.assign(new Error('Bad token'), { code: 'auth/argument-error' });
      },
    };

    const app = createApiApp({
      authVerifier: verifier,
      extractionServiceDeps: {
        isKeyConfigured: () => true,
        invokeModel: async () => ({ output_text: SAMPLE_AI_JSON }),
      },
      transcriptionServiceDeps: {
        isKeyConfigured: () => true,
        invokeAudioModel: async () => ({ output_text: 'Ek katori dal aur thoda namak.' }),
      },
      imageServiceDeps: {
        isPaidImageEnabled: () => true,
        isKeyConfigured: () => true,
        invokeImageProvider: async () => ({ base64Data: VALID_PNG_BASE64, mimeType: 'image/png' }),
      },
    });

    // Public health route remains accessible without auth
    expect((await request(app).get('/api/health')).status).toBe(200);

    // Missing header -> 401
    expect(
      (await request(app).post('/api/recipes/extract').send({ transcript: 'Ek katori dal.' })).status
    ).toBe(401);

    // Malformed header -> 401
    expect(
      (
        await request(app)
          .post('/api/recipes/extract')
          .set('Authorization', 'Basic dXNlcjpwYXNz')
          .send({ transcript: 'Ek katori dal.' })
      ).status
    ).toBe(401);

    // Expired token -> 401 with safe message that never echoes the raw token
    const expiredRes = await request(app)
      .post('/api/recipes/extract')
      .set('Authorization', `Bearer ${expiredToken}`)
      .send({ transcript: 'Ek katori dal.' });
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error).toMatch(/expired/i);
    expect(JSON.stringify(expiredRes.body)).not.toContain(expiredToken);

    // Invalid token -> 401 without echoing token
    const invalidRes = await request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', `Bearer ${invalidToken}`)
      .attach('audio', VALID_WEBM_BYTES, { filename: 'clip.webm', contentType: 'audio/webm' });
    expect(invalidRes.status).toBe(401);
    expect(JSON.stringify(invalidRes.body)).not.toContain(invalidToken);

    // Valid token -> 200 on all 3 protected routes
    const extractOk = await request(app)
      .post('/api/recipes/extract')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ transcript: 'Ek katori arhar dal paka lo.' });
    expect(extractOk.status).toBe(200);

    const transcribeOk = await request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', `Bearer ${validToken}`)
      .attach('audio', VALID_WEBM_BYTES, { filename: 'clip.webm', contentType: 'audio/webm' });
    expect(transcribeOk.status).toBe(200);

    const imageOk = await request(app)
      .post('/api/recipes/image')
      .set('Authorization', `Bearer ${validToken}`)
      .send(SAMPLE_IMAGE_BODY);
    expect(imageOk.status).toBe(200);

    // Config failure -> 503 fail closed
    const brokenAuthApp = createApiApp({
      authVerifier: {
        async verifyIdToken() {
          throw new FirebaseAuthConfigError('Server authentication is unavailable.');
        },
      },
    });
    const configErrRes = await request(brokenAuthApp)
      .post('/api/recipes/extract')
      .set('Authorization', `Bearer ${validToken}`)
      .send({ transcript: 'Ek katori dal.' });
    expect(configErrRes.status).toBe(503);
  });

  it('scopes image regeneration rate limits by verified uid + recipeId', async () => {
    const tokenA = 'user-token-alice-1234567890';
    const tokenB = 'user-token-bob-123456789012';
    const invokeImageProvider = vi.fn().mockResolvedValue({
      base64Data: VALID_PNG_BASE64,
      mimeType: 'image/png',
    });

    const app = createApiApp({
      authVerifier: {
        async verifyIdToken(token) {
          return {
            uid: token === tokenA ? 'uid_alice' : 'uid_bob',
            emailVerified: true,
          };
        },
      },
      imageServiceDeps: {
        isPaidImageEnabled: () => true,
        isKeyConfigured: () => true,
        invokeImageProvider,
      },
    });

    for (let i = 0; i < MAX_REGENERATIONS_PER_RECIPE; i++) {
      const res = await request(app)
        .post('/api/recipes/image')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ ...SAMPLE_IMAGE_BODY, forceRegenerate: true });
      expect(res.status).toBe(200);
    }

    const aliceBlocked = await request(app)
      .post('/api/recipes/image')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ ...SAMPLE_IMAGE_BODY, forceRegenerate: true });
    expect(aliceBlocked.status).toBe(429);

    // Bob using the exact same recipeId has his own independent regeneration budget
    const bobAllowed = await request(app)
      .post('/api/recipes/image')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ ...SAMPLE_IMAGE_BODY, forceRegenerate: true });
    expect(bobAllowed.status).toBe(200);
  });

  it('deduplicates concurrent image requests with identical fingerprints without mutating recipeId across callers', async () => {
    let resolveProvider!: (value: { base64Data: string; mimeType: string }) => void;
    const providerPromise = new Promise<{ base64Data: string; mimeType: string }>((resolve) => {
      resolveProvider = resolve;
    });

    const invokeImageProvider = vi.fn(() => providerPromise);
    const deps = {
      isPaidImageEnabled: () => true,
      isKeyConfigured: () => true,
      invokeImageProvider,
    };

    const reqA = generateRecipeImage({ ...SAMPLE_IMAGE_BODY, recipeId: 'recipe_alpha', forceRegenerate: false }, deps, { uid: 'uid_1' });
    const reqB = generateRecipeImage({ ...SAMPLE_IMAGE_BODY, recipeId: 'recipe_beta', forceRegenerate: false }, deps, { uid: 'uid_2' });

    resolveProvider({ base64Data: VALID_PNG_BASE64, mimeType: 'image/png' });
    const [resA, resB] = await Promise.all([reqA, reqB]);

    expect(invokeImageProvider).toHaveBeenCalledTimes(1);
    expect(resA.status).toBe('ready');
    expect(resB.status).toBe('ready');
    expect(resA.imageRecord?.recipeId).toBe('recipe_alpha');
    expect(resB.imageRecord?.recipeId).toBe('recipe_beta');
    expect(resA.imageRecord).not.toBe(resB.imageRecord);
  });

  it('forwards timeoutMs and AbortSignal and cancels extraction fallback and transcription retry immediately on abort', async () => {
    const extractAbort = new AbortController();
    const invokeExtract = vi.fn(async ({ timeoutMs, signal }: { timeoutMs: number; signal: AbortSignal }) => {
      expect(timeoutMs).toBeGreaterThan(0);
      expect(signal).toBeInstanceOf(AbortSignal);
      extractAbort.abort();
      throw Object.assign(new Error('503 temporary'), { status: 503 });
    });

    await expect(
      extractStructuredRecipe(
        {
          transcript: 'Ek katori dal aur thoda sa namak.',
          language: 'hinglish',
          katoriMl: 150,
          defaultServings: 4,
          signal: extractAbort.signal,
        },
        {
          isKeyConfigured: () => true,
          invokeModel: invokeExtract,
        }
      )
    ).rejects.toMatchObject({ statusCode: 499 });
    expect(invokeExtract).toHaveBeenCalledTimes(1);

    const transcribeAbort = new AbortController();
    const invokeTranscribe = vi.fn(async ({ timeoutMs, signal }: { timeoutMs: number; signal: AbortSignal }) => {
      expect(timeoutMs).toBeGreaterThan(0);
      expect(signal).toBeInstanceOf(AbortSignal);
      transcribeAbort.abort();
      throw Object.assign(new Error('503 temporary'), { status: 503 });
    });

    await expect(
      transcribeCookingAudio(
        {
          audio: { buffer: VALID_WEBM_BYTES, mimeType: 'audio/webm', byteLength: VALID_WEBM_BYTES.length },
          language: 'hinglish',
          durationSeconds: 10,
          signal: transcribeAbort.signal,
        },
        {
          isKeyConfigured: () => true,
          invokeAudioModel: invokeTranscribe,
        }
      )
    ).rejects.toMatchObject({ statusCode: 499 });
    expect(invokeTranscribe).toHaveBeenCalledTimes(1);
  });
});
