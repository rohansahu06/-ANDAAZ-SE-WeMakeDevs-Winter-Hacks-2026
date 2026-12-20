import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApiApp } from '../server/src/app';
import {
  AudioValidationError,
  MAX_AUDIO_BYTES,
  validateAudioUpload,
} from '../server/src/audio/audioValidation';
import { extractStructuredRecipe } from '../server/src/services/recipeExtractionService';
import {
  confirmedIngredientOverrideSchema,
  rawAiIngredientSchema,
} from '../server/src/validation/schemas';

const VALID_EXTRACTION_JSON = JSON.stringify({
  title: 'Kanda Poha',
  description: 'Flattened rice breakfast with onion and mustard seeds.',
  cuisine: 'Maharashtrian Home Cooking',
  servings: 2,
  prepTimeMinutes: 10,
  cookTimeMinutes: 15,
  ingredients: [
    {
      name: 'Flattened Rice (Poha)',
      spokenName: 'पोहा',
      quantity: 2,
      unit: 'katori',
      originalExpression: 'दो कटोरी पोहा',
      preparationState: 'rinsed',
      explicitlySpoken: false,
    },
    {
      name: 'Salt (Namak)',
      spokenName: 'नमक',
      quantity: null,
      unit: 'unknown',
      originalExpression: 'स्वादानुसार नमक',
      preparationState: 'unspecified',
      explicitlySpoken: false,
    },
  ],
  steps: [
    {
      stepNumber: 1,
      instruction: 'Rinse poha gently and temper mustard seeds in oil.',
      durationMinutes: 10,
      heatLevel: 'medium',
      tip: null,
    },
  ],
  aiSuggestions: ['Add lemon juice after turning off heat.'],
  uncertainties: ['Salt amount is qualitative (swaad anusar).'],
});

function makeMulterFile(buf: Buffer, mimetype: string, originalname = 'sample.bin'): Express.Multer.File {
  return {
    fieldname: 'audio',
    originalname,
    encoding: '7bit',
    mimetype,
    size: buf.length,
    buffer: buf,
    stream: undefined as unknown as Express.Multer.File['stream'],
    destination: '',
    filename: '',
    path: '',
  };
}

describe('Security Hardening Round: Per-UID Rate Limits, Schema Bounds, Audio Magic Bytes & Extraction Edges', () => {
  it('isolates authenticated AI rate limits by uid while throttling unauthenticated IP floods', async () => {
    const tokenAlice = 'token-alice-nat-shared-1234567890';
    const tokenBob = 'token-bob-nat-shared-123456789012';
    const app = createApiApp({
      authVerifier: {
        async verifyIdToken(token) {
          if (token === tokenAlice) return { uid: 'uid_alice_nat', emailVerified: true };
          if (token === tokenBob) return { uid: 'uid_bob_nat', emailVerified: true };
          throw Object.assign(new Error('invalid'), { code: 'auth/argument-error' });
        },
      },
      extractionServiceDeps: {
        isKeyConfigured: () => true,
        invokeModel: async () => ({ output_text: VALID_EXTRACTION_JSON }),
      },
    });

    // Alice exhausts her 24 req/min budget
    for (let i = 0; i < 24; i++) {
      const res = await request(app)
        .post('/api/recipes/extract')
        .set('Authorization', `Bearer ${tokenAlice}`)
        .send({ transcript: 'Ek katori poha aur thoda namak.' });
      expect(res.status).toBe(200);
    }

    const aliceThrottled = await request(app)
      .post('/api/recipes/extract')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({ transcript: 'Ek katori poha aur thoda namak.' });
    expect(aliceThrottled.status).toBe(429);

    // Bob on the exact same IP/NAT is NOT blocked by Alice's AI budget
    const bobAllowed = await request(app)
      .post('/api/recipes/extract')
      .set('Authorization', `Bearer ${tokenBob}`)
      .send({ transcript: 'Ek katori poha aur thoda namak.' });
    expect(bobAllowed.status).toBe(200);

    // Pre-auth IP limiter stops unauthenticated flood once combined IP hits 60/min
    // (26 requests already used above on this app instance; next 34 return 401, then 429)
    let saw429 = false;
    for (let i = 0; i < 38; i++) {
      const res = await request(app)
        .post('/api/recipes/extract')
        .send({ transcript: 'Unauthenticated flood probe.' });
      if (res.status === 429) {
        saw429 = true;
        break;
      }
      expect(res.status).toBe(401);
    }
    expect(saw429).toBe(true);
  });

  it('rejects absurdly huge, infinite, and non-positive ingredient quantities in Zod schemas', () => {
    const base = {
      name: 'Salt',
      spokenName: 'namak',
      unit: 'g',
      originalExpression: 'namak',
    };

    expect(rawAiIngredientSchema.safeParse({ ...base, quantity: 1e9 }).success).toBe(false);
    expect(rawAiIngredientSchema.safeParse({ ...base, quantity: Number.POSITIVE_INFINITY }).success).toBe(false);
    expect(rawAiIngredientSchema.safeParse({ ...base, quantity: 0 }).success).toBe(false);
    expect(rawAiIngredientSchema.safeParse({ ...base, quantity: -5 }).success).toBe(false);
    expect(rawAiIngredientSchema.safeParse({ ...base, quantity: 250 }).success).toBe(true);
    expect(rawAiIngredientSchema.safeParse({ ...base, quantity: null }).success).toBe(true);

    const baseOverride = {
      name: 'Salt',
      spokenName: 'namak',
      unit: 'g',
    };
    expect(confirmedIngredientOverrideSchema.safeParse({ ...baseOverride, quantity: 200_000 }).success).toBe(false);
    expect(confirmedIngredientOverrideSchema.safeParse({ ...baseOverride, quantity: 1.5 }).success).toBe(true);
  });

  it('distinguishes raw AAC ADTS from MPEG-1 Layer III MP3 and rejects invalid/oversized/empty buffers', () => {
    const adts = Buffer.alloc(512, 0);
    adts[0] = 0xff;
    adts[1] = 0xf1; // ADTS AAC (layer bits == 00)
    expect(validateAudioUpload(makeMulterFile(adts, 'audio/aac', 'clip.aac')).mimeType).toBe('audio/aac');

    const mp3Sync = Buffer.alloc(512, 0);
    mp3Sync[0] = 0xff;
    mp3Sync[1] = 0xfb; // MPEG-1 Layer III (layer bits == 01)
    expect(validateAudioUpload(makeMulterFile(mp3Sync, 'audio/mpeg', 'clip.mp3')).mimeType).toBe('audio/mp3');

    const id3 = Buffer.alloc(512, 0);
    id3.write('ID3', 0, 'ascii');
    expect(validateAudioUpload(makeMulterFile(id3, 'audio/mp3', 'clip.mp3')).mimeType).toBe('audio/mp3');

    // Invalid random binary masquerading as audio/mp3
    const garbage = Buffer.alloc(512, 0x41);
    expect(() => validateAudioUpload(makeMulterFile(garbage, 'audio/mp3', 'fake.mp3'))).toThrow(
      AudioValidationError
    );

    // Empty (<256 bytes)
    const tiny = Buffer.alloc(64, 0x1a);
    expect(() => validateAudioUpload(makeMulterFile(tiny, 'audio/webm', 'tiny.webm'))).toThrow(
      AudioValidationError
    );

    // Oversized (>20 MB)
    const oversized = Buffer.alloc(MAX_AUDIO_BYTES + 1, 0);
    oversized[0] = 0x1a;
    oversized[1] = 0x45;
    oversized[2] = 0xdf;
    oversized[3] = 0xa3;
    expect(() => validateAudioUpload(makeMulterFile(oversized, 'audio/webm', 'huge.webm'))).toThrow(
      AudioValidationError
    );
  });

  it('handles Devanagari extraction, malformed JSON, hallucinated quantity, unavailable key, and permanent 4xx fail-fast', async () => {
    const ok = await extractStructuredRecipe(
      {
        transcript: 'दो कटोरी पोहा और स्वादानुसार नमक डालकर पकाएं।',
        language: 'hi',
        katoriMl: 150,
        defaultServings: 2,
      },
      {
        isKeyConfigured: () => true,
        invokeModel: async () => ({ output_text: VALID_EXTRACTION_JSON }),
      }
    );
    expect(ok.ingredients[0].provenance).toBe('estimated');
    expect(ok.ingredients[0].gramsRangeMin).toBeLessThan(140); // Flattened rice density, NOT raw rice
    expect(ok.ingredients[1].provenance).toBe('unknown');
    expect(ok.ingredients[1].quantity).toBeNull();

    // Unavailable key -> 503
    await expect(
      extractStructuredRecipe(
        { transcript: 'Ek katori dal.', language: 'hinglish', katoriMl: 150, defaultServings: 4 },
        { isKeyConfigured: () => false }
      )
    ).rejects.toMatchObject({ statusCode: 503 });

    // Malformed JSON -> 502
    await expect(
      extractStructuredRecipe(
        { transcript: 'Ek katori dal.', language: 'hinglish', katoriMl: 150, defaultServings: 4 },
        { isKeyConfigured: () => true, invokeModel: async () => ({ output_text: '{not-json' }) }
      )
    ).rejects.toMatchObject({ statusCode: 502 });

    // Empty output -> 502
    await expect(
      extractStructuredRecipe(
        { transcript: 'Ek katori dal.', language: 'hinglish', katoriMl: 150, defaultServings: 4 },
        { isKeyConfigured: () => true, invokeModel: async () => ({ output_text: '   ' }) }
      )
    ).rejects.toMatchObject({ statusCode: 502 });

    // Hallucinated 1e9 quantity fails Zod validation -> 502
    const absurd = JSON.parse(VALID_EXTRACTION_JSON);
    absurd.ingredients[0].quantity = 1e9;
    await expect(
      extractStructuredRecipe(
        { transcript: 'Ek katori poha.', language: 'hinglish', katoriMl: 150, defaultServings: 2 },
        { isKeyConfigured: () => true, invokeModel: async () => ({ output_text: JSON.stringify(absurd) }) }
      )
    ).rejects.toMatchObject({ statusCode: 502 });

    // Permanent 400 fails fast without invoking fallback model
    const invoke400 = vi.fn().mockRejectedValue(Object.assign(new Error('Invalid argument'), { status: 400 }));
    await expect(
      extractStructuredRecipe(
        { transcript: 'Ek katori dal.', language: 'hinglish', katoriMl: 150, defaultServings: 4 },
        { isKeyConfigured: () => true, invokeModel: invoke400 }
      )
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(invoke400).toHaveBeenCalledTimes(1);
  });

  it('rejects unverified Firebase accounts with HTTP 403 on protected AI endpoints', async () => {
    const unverifiedToken = 'token-unverified-user-12345';
    const verifiedToken = 'token-verified-user-12345';
    const app = createApiApp({
      authVerifier: {
        async verifyIdToken(token) {
          if (token === unverifiedToken) return { uid: 'uid_unverified', emailVerified: false };
          if (token === verifiedToken) return { uid: 'uid_verified', emailVerified: true };
          throw Object.assign(new Error('invalid'), { code: 'auth/argument-error' });
        },
      },
    });

    const extractBlocked = await request(app)
      .post('/api/recipes/extract')
      .set('Authorization', `Bearer ${unverifiedToken}`)
      .send({ transcript: 'Ek katori dal aur thoda namak.' });
    expect(extractBlocked.status).toBe(403);
    expect(extractBlocked.body.error).toMatch(/verified email address is required/i);

    const imageBlocked = await request(app)
      .post('/api/recipes/image')
      .set('Authorization', `Bearer ${unverifiedToken}`)
      .send({ recipeId: 'r1', title: 'Dal' });
    expect(imageBlocked.status).toBe(403);
    expect(imageBlocked.body.error).toMatch(/verified email address is required/i);

    const validWebm = Buffer.alloc(512, 0);
    validWebm[0] = 0x1a;
    validWebm[1] = 0x45;
    validWebm[2] = 0xdf;
    validWebm[3] = 0xa3;

    const audioBlocked = await request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', `Bearer ${unverifiedToken}`)
      .attach('audio', validWebm, { filename: 'test.webm', contentType: 'audio/webm' });
    expect(audioBlocked.status).toBe(403);
    expect(audioBlocked.body.error).toMatch(/verified email address is required/i);
  });

  it('rejects unexpected or mass-assigned fields with HTTP 400 via strict Zod schemas', async () => {
    const validToken = 'token-verified-user-strict-test';
    const app = createApiApp({
      authVerifier: {
        async verifyIdToken() {
          return { uid: 'uid_strict_tester', emailVerified: true };
        },
      },
    });

    // Mass-assignment injection on /api/recipes/extract
    const extractMassAssigned = await request(app)
      .post('/api/recipes/extract')
      .set('Authorization', `Bearer ${validToken}`)
      .send({
        transcript: 'Ek katori dal aur thoda namak.',
        ownerId: 'attacker_uid',
        role: 'super_admin',
        isAdmin: true,
      });
    expect(extractMassAssigned.status).toBe(400);
    expect(extractMassAssigned.body.error).toMatch(/invalid recipe extraction payload/i);

    // Unexpected fields on confirmedOverrides
    const overrideMassAssigned = await request(app)
      .post('/api/recipes/extract')
      .set('Authorization', `Bearer ${validToken}`)
      .send({
        transcript: 'Ek katori dal aur thoda namak.',
        confirmedOverrides: [
          {
            spokenName: 'namak',
            name: 'Salt',
            quantity: 1,
            unit: 'tsp',
            unauthorizedKey: 'exploit',
          },
        ],
      });
    expect(overrideMassAssigned.status).toBe(400);

    // Unexpected fields on /api/recipes/image
    const imageMassAssigned = await request(app)
      .post('/api/recipes/image')
      .set('Authorization', `Bearer ${validToken}`)
      .send({
        recipeId: 'rec_strict_1',
        title: 'Dal Tadka',
        ownerId: 'victim_uid',
        ingredients: [
          {
            name: 'Dal',
            maliciousFlag: true,
          },
        ],
      });
    expect(imageMassAssigned.status).toBe(400);
    expect(imageMassAssigned.body.error).toMatch(/invalid recipe image generation payload/i);
  });

  it('rejects prototype-pollution keys inside URL query strings with HTTP 400', async () => {
    const validToken = 'token-query-proto-test';
    const app = createApiApp({
      authVerifier: {
        async verifyIdToken() {
          return { uid: 'uid_proto_query', emailVerified: true };
        },
      },
    });

    const queryPolluted = await request(app)
      .get('/api/health?__proto__[polluted]=true')
      .set('Authorization', `Bearer ${validToken}`);
    expect(queryPolluted.status).toBe(400);
    expect(queryPolluted.body.error).toMatch(/invalid property key/i);

    const constructorQuery = await request(app)
      .get('/api/health?constructor[prototype][polluted]=true')
      .set('Authorization', `Bearer ${validToken}`);
    expect(constructorQuery.status).toBe(400);
    expect(constructorQuery.body.error).toMatch(/invalid property key/i);
  });

  it('rejects upstream AI JSON output containing prototype keys with HTTP 502 without polluting Object.prototype', async () => {
    const pollutedJson =
      JSON.stringify({
        title: 'Pollution Attempt',
        description: 'Dish',
        cuisine: 'Indian',
        servings: 4,
        prepTimeMinutes: 5,
        cookTimeMinutes: 10,
        ingredients: [
          {
            name: 'Dal',
            spokenName: 'dal',
            quantity: 1,
            unit: 'katori',
            originalExpression: 'ek katori dal',
            preparationState: 'washed',
            explicitlySpoken: false,
          },
        ],
        steps: [
          {
            stepNumber: 1,
            instruction: 'Boil dal.',
            durationMinutes: 10,
            heatLevel: 'medium',
            tip: null,
          },
        ],
        aiSuggestions: [],
        uncertainties: [],
      }).slice(0, -1) + ',"__proto__":{"pollutedByAi":true}}';

    await expect(
      extractStructuredRecipe(
        { transcript: 'Ek katori dal.', language: 'hinglish', katoriMl: 150, defaultServings: 4 },
        {
          isKeyConfigured: () => true,
          invokeModel: async () => ({ output_text: pollutedJson }),
        }
      )
    ).rejects.toMatchObject({
      statusCode: 502,
      message: 'AI extraction output contained unsafe property keys.',
    });

    expect((Object.prototype as unknown as Record<string, unknown>).pollutedByAi).toBeUndefined();
  });

  it('handles malformed multipart boundaries cleanly with HTTP 400 instead of 500', async () => {
    const validToken = 'token-multipart-test';
    const app = createApiApp({
      authVerifier: {
        async verifyIdToken() {
          return { uid: 'uid_multipart_tester', emailVerified: true };
        },
      },
    });

    const malformedBoundaryRes = await request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', `Bearer ${validToken}`)
      .set('Content-Type', 'multipart/form-data; boundary=')
      .send('--broken-stream-without-proper-boundary');

    expect(malformedBoundaryRes.status).toBe(400);
    expect(malformedBoundaryRes.body.error).toMatch(/no audio file was provided|invalid multipart/i);
  });
});
