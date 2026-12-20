import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApiApp } from '../server/src/app';
import { createTestAuthVerifier, TEST_AUTH_HEADER } from './helpers/testAuth';

describe('Express API Security & Integration Tests', () => {
  const app = createApiApp({ authVerifier: createTestAuthVerifier() });

  it('returns server health status without exposing secrets', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.geminiConfigured).toBe('boolean');
    expect(JSON.stringify(res.body)).not.toContain('AIza');
  });

  it('rejects unauthenticated requests to protected AI routes with 401', async () => {
    expect((await request(app).post('/api/audio/transcribe')).status).toBe(401);
    expect((await request(app).post('/api/recipes/extract').send({ transcript: 'Ek katori dal' })).status).toBe(401);
    expect((await request(app).post('/api/recipes/image').send({ recipeId: 'r1', title: 'Dal' })).status).toBe(401);
  });

  it('rejects missing audio file on /api/audio/transcribe', async () => {
    const res = await request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', TEST_AUTH_HEADER);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/no audio/i);
  });

  it('rejects empty or tiny audio uploads', async () => {
    const tiny = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x00, 0x01]);
    const res = await request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', TEST_AUTH_HEADER)
      .attach('audio', tiny, { filename: 'empty.webm', contentType: 'audio/webm' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/empty|short/i);
  });

  it('blocks spoofed non-audio files pretending to have an audio MIME type', async () => {
    const fakeScript = Buffer.from('#!/bin/bash\nrm -rf /\n'.repeat(30), 'utf8');
    const res = await request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', TEST_AUTH_HEADER)
      .attach('audio', fakeScript, { filename: 'attack.webm', contentType: 'audio/webm' });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/unsupported|corrupted/i);
  });

  it('validates /api/recipes/extract request payload bounds', async () => {
    const shortRes = await request(app)
      .post('/api/recipes/extract')
      .set('Authorization', TEST_AUTH_HEADER)
      .send({ transcript: 'hi' });
    expect(shortRes.status).toBe(400);

    const badKatoriRes = await request(app)
      .post('/api/recipes/extract')
      .set('Authorization', TEST_AUTH_HEADER)
      .send({ transcript: 'Do mutthi chawal aur thoda namak', katoriMl: 9999 });
    expect(badKatoriRes.status).toBe(400);
  });

  it(
    'extracts structured recipe from real Hinglish prompt via Gemini + deterministic measurement engine when GEMINI_API_KEY is configured',
    async () => {
      if (!process.env.GEMINI_API_KEY) {
        return;
      }

      const res = await request(app)
        .post('/api/recipes/extract')
        .set('Authorization', TEST_AUTH_HEADER)
        .send({
          transcript:
            'Do mutthi chawal lena, ek chammach tel dalna, thoda sa namak aur zaroorat ke hisaab se paani dalna. Phir medium flame par achhe se paka lena.',
          language: 'hinglish',
          katoriMl: 150,
          defaultServings: 4,
        });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.data.ingredients.length).toBeGreaterThanOrEqual(3);
      expect(res.body.data.steps.length).toBeGreaterThanOrEqual(1);
      expect(res.body.data.originalTranscript).toContain('Do mutthi chawal');

      const salt = res.body.data.ingredients.find((i: { name: string; spokenName: string }) =>
        `${i.name} ${i.spokenName}`.toLowerCase().includes('salt') ||
        `${i.name} ${i.spokenName}`.toLowerCase().includes('namak')
      );
      if (salt) {
        expect(['unknown', 'estimated']).toContain(salt.provenance);
      }
    },
    30_000
  );
});
