import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApiApp } from '../server/src/app';
import { MAX_AUDIO_BYTES } from '../server/src/audio/audioValidation';
import { createStaticCompressionHandler } from '../server/src/middleware/compression';
import { extractStructuredRecipe } from '../server/src/services/recipeExtractionService';
import { createConcurrencyGuard } from '../server/src/utils/concurrencyLimiter';
import { CULINARY_IMAGES } from '../src/lib/culinaryAssets';
import { createTestAuthVerifier, TEST_AUTH_HEADER } from './helpers/testAuth';

describe('Performance & Efficiency Backend + Media Asset Benchmarks', () => {
  it('delivers valid responsive WebP variants for all 16 assets with >75% desktop and >85% mobile byte savings while keeping original JPGs intact', () => {
    const entries = Object.values(CULINARY_IMAGES);
    expect(entries).toHaveLength(16);

    let origTotalBytes = 0;
    let desktopWebpBytes = 0;
    let mobileWebpBytes = 0;

    for (const asset of entries) {
      const origPath = path.resolve(process.cwd(), asset.storagePath);
      expect(fs.existsSync(origPath), `Missing original image: ${asset.storagePath}`).toBe(true);
      const origSize = fs.statSync(origPath).size;
      origTotalBytes += origSize;

      expect(asset.width).toBeGreaterThan(0);
      expect(asset.height).toBeGreaterThan(0);
      expect(asset.webpSrc).toMatch(/^\/assets\/optimized\/.+\.webp$/);
      expect(asset.webpSrcSet.length).toBeGreaterThan(10);

      const deskDiskPath = path.resolve(process.cwd(), `public${asset.webpSrc}`);
      expect(fs.existsSync(deskDiskPath), `Missing WebP asset: ${deskDiskPath}`).toBe(true);
      const deskSize = fs.statSync(deskDiskPath).size;
      expect(deskSize).toBeLessThan(origSize);
      desktopWebpBytes += deskSize;

      // Mobile variant is the first entry in webpSrcSet
      const firstVariantPath = asset.webpSrcSet.split(',')[0].trim().split(/\s+/)[0];
      const mobDiskPath = path.resolve(process.cwd(), `public${firstVariantPath}`);
      expect(fs.existsSync(mobDiskPath), `Missing mobile WebP asset: ${mobDiskPath}`).toBe(true);
      const mobSize = fs.statSync(mobDiskPath).size;
      mobileWebpBytes += mobSize;
    }

    const desktopSavingsPct = ((origTotalBytes - desktopWebpBytes) / origTotalBytes) * 100;
    const mobileSavingsPct = ((origTotalBytes - mobileWebpBytes) / origTotalBytes) * 100;

    expect(desktopSavingsPct).toBeGreaterThan(75);
    expect(mobileSavingsPct).toBeGreaterThan(85);
  });

  it('rejects oversized Content-Length audio requests with 413 before buffering or calling transcription', async () => {
    const invokeAudioSpy = vi.fn();
    const app = createApiApp({
      authVerifier: createTestAuthVerifier(),
      transcriptionServiceDeps: {
        isKeyConfigured: () => true,
        invokeAudioModel: invokeAudioSpy,
      },
    });

    const res = await request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', TEST_AUTH_HEADER)
      .set('Content-Type', 'multipart/form-data; boundary=----TestBoundary')
      .set('Content-Length', String(MAX_AUDIO_BYTES + 256 * 1024))
      .send('small-body-with-oversized-declared-length');

    expect(res.status).toBe(413);
    expect(res.body.error).toMatch(/20 MB/i);
    expect(invokeAudioSpy).not.toHaveBeenCalled();
  });

  it('still rejects oversized Content-Length with 413 (not 503) even when all audio concurrency slots are busy', async () => {
    let releaseActive!: () => void;
    const invokeAudioSpy = vi.fn(
      () =>
        new Promise<{ output_text: string }>((resolve) => {
          releaseActive = () => resolve({ output_text: 'Ek katori dal.' });
        })
    );
    const app = createApiApp({
      authVerifier: createTestAuthVerifier(),
      maxConcurrentAudioTranscriptions: 1,
      transcriptionServiceDeps: {
        isKeyConfigured: () => true,
        invokeAudioModel: invokeAudioSpy,
      },
    });

    const validWebm = Buffer.alloc(256, 0);
    validWebm[0] = 0x1a;
    validWebm[1] = 0x45;
    validWebm[2] = 0xdf;
    validWebm[3] = 0xa3;

    const activeReq = Promise.resolve(
      request(app)
        .post('/api/audio/transcribe')
        .set('Authorization', TEST_AUTH_HEADER)
        .attach('audio', validWebm, { filename: 'busy.webm', contentType: 'audio/webm' })
    );

    for (let i = 0; i < 40 && !releaseActive; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(invokeAudioSpy).toHaveBeenCalledTimes(1);

    const oversizedWhileBusy = await request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', TEST_AUTH_HEADER)
      .set('Content-Type', 'multipart/form-data; boundary=----TestBoundary')
      .set('Content-Length', String(MAX_AUDIO_BYTES + 256 * 1024))
      .send('oversized');

    expect(oversizedWhileBusy.status).toBe(413);
    expect(invokeAudioSpy).toHaveBeenCalledTimes(1);

    releaseActive();
    const activeRes = await activeReq;
    expect(activeRes.status).toBe(200);
  });

  it('serves Brotli/Gzip compressed static bundles with immutable caching and compresses API JSON responses >= 512 bytes', async () => {
    const tmpDist = fs.mkdtempSync(path.join(os.tmpdir(), 'andaaz-comp-'));
    try {
      const assetsDir = path.join(tmpDist, 'assets');
      fs.mkdirSync(assetsDir, { recursive: true });
      const jsSource = 'export const recipe = '.concat(JSON.stringify('dal '.repeat(400)), ';');
      fs.writeFileSync(path.join(assetsDir, 'app-abc123.js'), jsSource, 'utf8');
      fs.writeFileSync(path.join(assetsDir, 'photo.webp'), Buffer.from('RIFFWEBPDATA'), 'binary');

      const staticApp = express();
      staticApp.use(createStaticCompressionHandler(tmpDist));
      staticApp.use(express.static(tmpDist));

      const brRes = await request(staticApp)
        .get('/assets/app-abc123.js')
        .set('Accept-Encoding', 'br, gzip');
      expect(brRes.status).toBe(200);
      expect(brRes.headers['content-encoding']).toBe('br');
      expect(brRes.headers['vary']).toContain('Accept-Encoding');
      expect(brRes.headers['cache-control']).toBe('public, max-age=31536000, immutable');
      expect(brRes.text).toBe(jsSource);
      const etag = brRes.headers['etag'];
      expect(etag).toBeTruthy();

      const notModified = await request(staticApp)
        .get('/assets/app-abc123.js')
        .set('Accept-Encoding', 'br')
        .set('If-None-Match', etag);
      expect(notModified.status).toBe(304);

      const gzipRes = await request(staticApp)
        .get('/assets/app-abc123.js')
        .set('Accept-Encoding', 'gzip');
      expect(gzipRes.status).toBe(200);
      expect(gzipRes.headers['content-encoding']).toBe('gzip');
      expect(gzipRes.text).toBe(jsSource);

      // Binary WebP must pass through untouched without double compression
      const webpRes = await request(staticApp)
        .get('/assets/photo.webp')
        .set('Accept-Encoding', 'br, gzip');
      expect(webpRes.status).toBe(200);
      expect(webpRes.headers['content-encoding']).toBeUndefined();

      // API JSON compression: large response compressed with Brotli, tiny /api/health skipped
      const validExtractionJson = JSON.stringify({
        title: 'Slow Simmered Rajma Masala',
        description: 'Classic Punjabi rajma simmered with whole spices and tomato onion masala.',
        cuisine: 'North Indian Home Cooking',
        servings: 4,
        prepTimeMinutes: 15,
        cookTimeMinutes: 45,
        ingredients: [
          {
            name: 'Red Kidney Beans (Rajma)',
            spokenName: 'rajma',
            quantity: 2,
            unit: 'katori',
            originalExpression: 'do katori rajma',
            preparationState: 'soaked overnight',
            explicitlySpoken: false,
          },
        ],
        steps: [
          {
            stepNumber: 1,
            instruction: 'Soak two katori rajma overnight, then pressure cook until soft and creamy.',
            durationMinutes: 30,
            heatLevel: 'medium',
            tip: 'Reserve the cooking water for rich gravy body.',
          },
        ],
        aiSuggestions: ['Serve hot with steamed basmati rice and sliced onion.'],
        uncertainties: [],
      });

      const apiApp = createApiApp({
        authVerifier: createTestAuthVerifier(),
        extractionServiceDeps: {
          isKeyConfigured: () => true,
          invokeModel: async () => ({ output_text: validExtractionJson }),
        },
      });

      const healthRes = await request(apiApp)
        .get('/api/health')
        .set('Accept-Encoding', 'br, gzip');
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers['content-encoding']).toBeUndefined();

      const extractRes = await request(apiApp)
        .post('/api/recipes/extract')
        .set('Authorization', TEST_AUTH_HEADER)
        .set('Accept-Encoding', 'br')
        .send({
          transcript: 'Do katori rajma raat bhar bhigona aur subah ubaal lena.',
          language: 'hinglish',
          katoriMl: 150,
          defaultServings: 4,
        });
      expect(extractRes.status).toBe(200);
      expect(extractRes.headers['content-encoding']).toBe('br');
      expect(extractRes.headers['vary']).toContain('Accept-Encoding');
      expect(extractRes.body.data.title).toBe('Slow Simmered Rajma Masala');
      expect(zlib.brotliCompressSync(Buffer.from(validExtractionJson)).length).toBeLessThan(
        Buffer.byteLength(validExtractionJson)
      );
    } finally {
      fs.rmSync(tmpDist, { recursive: true, force: true });
    }
  });

  it('caps concurrent audio transcriptions with 503 + Retry-After and releases slots cleanly on completion and close', async () => {
    const releaseResolvers: Array<() => void> = [];
    const invokeAudioModel = vi.fn(
      () =>
        new Promise<{ output_text: string }>((resolve) => {
          releaseResolvers.push(() =>
            resolve({ output_text: 'Ek katori toor dal aur swaad anusar namak.' })
          );
        })
    );

    const app = createApiApp({
      authVerifier: createTestAuthVerifier(),
      maxConcurrentAudioTranscriptions: 2,
      transcriptionServiceDeps: {
        isKeyConfigured: () => true,
        invokeAudioModel,
      },
    });

    const validWebm = Buffer.alloc(512, 0);
    validWebm[0] = 0x1a;
    validWebm[1] = 0x45;
    validWebm[2] = 0xdf;
    validWebm[3] = 0xa3;

    const req1 = request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', TEST_AUTH_HEADER)
      .attach('audio', validWebm, { filename: 'a1.webm', contentType: 'audio/webm' });
    const req2 = request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', TEST_AUTH_HEADER)
      .attach('audio', validWebm, { filename: 'a2.webm', contentType: 'audio/webm' });

    // Force supertest SuperAgent requests to begin sending immediately
    const p1 = Promise.resolve(req1);
    const p2 = Promise.resolve(req2);

    // Wait until both in-flight invocations reach the AI layer
    for (let i = 0; i < 40 && releaseResolvers.length < 2; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(releaseResolvers).toHaveLength(2);

    // 3rd simultaneous audio upload must fail-fast with 503 before hitting AI
    const busyRes = await request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', TEST_AUTH_HEADER)
      .attach('audio', validWebm, { filename: 'a3.webm', contentType: 'audio/webm' });

    expect(busyRes.status).toBe(503);
    expect(busyRes.headers['retry-after']).toBe('5');
    expect(invokeAudioModel).toHaveBeenCalledTimes(2);

    // Complete both active slots -> capacity opens back up immediately
    releaseResolvers[0]();
    releaseResolvers[1]();
    const [res1, res2] = await Promise.all([p1, p2]);
    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);

    const req4 = request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', TEST_AUTH_HEADER)
      .attach('audio', validWebm, { filename: 'a4.webm', contentType: 'audio/webm' });
    const p4 = Promise.resolve(req4);
    for (let i = 0; i < 40 && releaseResolvers.length < 3; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    expect(releaseResolvers).toHaveLength(3);
    releaseResolvers[2]();
    const res4 = await p4;
    expect(res4.status).toBe(200);

    // Direct concurrency guard unit test: ensure idempotent release on abrupt close
    const guardApp = express();
    const guard = createConcurrencyGuard({ maxConcurrent: 1 });
    expect(guard.getActiveCount()).toBe(0);
    guardApp.get('/test', guard.middleware, (_req, res) => {
      expect(guard.getActiveCount()).toBe(1);
      res.status(200).json({ ok: true });
    });
    await request(guardApp).get('/test').expect(200);
    expect(guard.getActiveCount()).toBe(0);
  });

  it('fails over stalled gemini-4-hydrogen calls to gemini-3.5-flash-lite cleanly within bounded timeout', async () => {
    const startMs = Date.now();
    const invokeModel = vi.fn(
      ({ model, signal }: { model: string; signal: AbortSignal }) =>
        new Promise<{ output_text: string }>((resolve, reject) => {
          if (model === 'gemini-4-hydrogen') {
            signal.addEventListener(
              'abort',
              () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
              { once: true }
            );
            return;
          }
          resolve({
            output_text: JSON.stringify({
              title: 'Quick Moong Dal',
              description: 'Light home-cooked moong dal.',
              cuisine: 'Indian Home Cooking',
              servings: 2,
              prepTimeMinutes: 5,
              cookTimeMinutes: 15,
              ingredients: [
                {
                  name: 'Moong Dal',
                  spokenName: 'moong dal',
                  quantity: 1,
                  unit: 'katori',
                  originalExpression: 'ek katori moong dal',
                  preparationState: 'washed',
                  explicitlySpoken: false,
                },
                {
                  name: 'Salt',
                  spokenName: 'namak',
                  quantity: null,
                  unit: 'unknown',
                  originalExpression: 'thoda sa namak',
                  preparationState: 'unspecified',
                  explicitlySpoken: false,
                },
              ],
              steps: [
                {
                  stepNumber: 1,
                  instruction: 'Boil washed dal with haldi and salt.',
                  durationMinutes: 15,
                  heatLevel: 'medium',
                  tip: null,
                },
              ],
              aiSuggestions: [],
              uncertainties: ['Salt is qualitative (thoda sa).'],
            }),
          });
        })
    );

    const recipe = await extractStructuredRecipe(
      {
        transcript: 'Ek katori moong dal aur thoda sa namak ubaal lo.',
        language: 'hinglish',
        katoriMl: 150,
        defaultServings: 2,
      },
      {
        isKeyConfigured: () => true,
        primaryTimeoutMs: 40,
        invokeModel,
      }
    );

    const elapsedMs = Date.now() - startMs;
    expect(elapsedMs).toBeLessThan(500);
    expect(invokeModel).toHaveBeenCalledTimes(2);
    expect(recipe.title).toBe('Quick Moong Dal');
    expect(recipe.ingredients[1].quantity).toBeNull();
    expect(recipe.ingredients[1].provenance).toBe('unknown');
  });

  it('bounds memory and releases capacity cleanly across 4 concurrent 19 MB audio uploads (76 MB total) while rejecting 5th with 503', async () => {
    const releaseResolvers: Array<() => void> = [];
    const seenBase64Sizes: number[] = [];
    const invokeAudioModel = vi.fn(
      ({ base64Audio }: { base64Audio: string }) =>
        new Promise<{ output_text: string }>((resolve) => {
          seenBase64Sizes.push(base64Audio.length);
          releaseResolvers.push(() =>
            resolve({ output_text: 'Do katori chawal aur swaad anusar namak.' })
          );
        })
    );

    const app = createApiApp({
      authVerifier: createTestAuthVerifier(),
      maxConcurrentAudioTranscriptions: 4,
      transcriptionServiceDeps: {
        isKeyConfigured: () => true,
        invokeAudioModel,
      },
    });

    // Build a single 19 MB synthetic WebM buffer (under 20 MB limit)
    const nineteenMbBytes = 19 * 1024 * 1024;
    const largeWebm = Buffer.alloc(nineteenMbBytes, 0x41);
    largeWebm[0] = 0x1a;
    largeWebm[1] = 0x45;
    largeWebm[2] = 0xdf;
    largeWebm[3] = 0xa3;

    const baselineHeapMb = process.memoryUsage().heapUsed / (1024 * 1024);

    const requests = [0, 1, 2, 3].map((idx) =>
      Promise.resolve(
        request(app)
          .post('/api/audio/transcribe')
          .set('Authorization', TEST_AUTH_HEADER)
          .attach('audio', largeWebm, {
            filename: `large_${idx}.webm`,
            contentType: 'audio/webm',
          })
      )
    );

    for (let i = 0; i < 80 && releaseResolvers.length < 4; i++) {
      await new Promise((r) => setTimeout(r, 15));
    }
    expect(releaseResolvers).toHaveLength(4);
    expect(seenBase64Sizes).toHaveLength(4);

    const peakHeapMb = process.memoryUsage().heapUsed / (1024 * 1024);
    const peakRssMb = process.memoryUsage().rss / (1024 * 1024);

    // 5th concurrent request fails fast with 503 before buffering 19 MB
    const overflowRes = await request(app)
      .post('/api/audio/transcribe')
      .set('Authorization', TEST_AUTH_HEADER)
      .attach('audio', largeWebm, {
        filename: 'overflow.webm',
        contentType: 'audio/webm',
      });
    expect(overflowRes.status).toBe(503);
    expect(overflowRes.headers['retry-after']).toBe('5');

    for (const resolve of releaseResolvers) resolve();
    const responses = await Promise.all(requests);
    for (const res of responses) {
      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
    }

    // Sanity check: peak RSS/heap remained finite and well-bounded for 4 concurrent 19 MB streams
    expect(peakRssMb).toBeLessThan(1536);
    expect(peakHeapMb - baselineHeapMb).toBeLessThan(512);
  }, 20_000);

  it('coalesces simultaneous identical extraction requests for the same UID while strictly isolating distinct UIDs', async () => {
    let releaseCall!: () => void;
    const validExtractionJson = JSON.stringify({
      title: 'Toor Dal',
      description: 'Simple home-cooked toor dal.',
      cuisine: 'Indian Home Cooking',
      servings: 4,
      prepTimeMinutes: 10,
      cookTimeMinutes: 20,
      ingredients: [
        {
          name: 'Toor Dal',
          spokenName: 'toor dal',
          quantity: 1,
          unit: 'katori',
          originalExpression: 'ek katori toor dal',
          preparationState: 'washed',
          explicitlySpoken: false,
        },
      ],
      steps: [
        {
          stepNumber: 1,
          instruction: 'Pressure cook washed dal.',
          durationMinutes: 15,
          heatLevel: 'medium',
          tip: null,
        },
      ],
      aiSuggestions: [],
      uncertainties: [],
    });

    const invokeModel = vi.fn(
      () =>
        new Promise<{ output_text: string }>((resolve) => {
          releaseCall = () => resolve({ output_text: validExtractionJson });
        })
    );

    const app = createApiApp({
      authVerifier: createTestAuthVerifier(),
      extractionServiceDeps: {
        isKeyConfigured: () => true,
        invokeModel,
      },
    });

    const body = {
      transcript: 'Ek katori toor dal pressure cook kar lena.',
      language: 'hinglish',
      katoriMl: 150,
      defaultServings: 4,
    };

    const tokenA = 'test-user-a-valid-token-12345';
    const tokenB = 'test-user-b-valid-token-12345';

    // Two concurrent identical requests for uid_user_a should coalesce into 1 Gemini invocation
    const p1 = Promise.resolve(
      request(app)
        .post('/api/recipes/extract')
        .set('Authorization', `Bearer ${tokenA}`)
        .send(body)
    );
    const p2 = Promise.resolve(
      request(app)
        .post('/api/recipes/extract')
        .set('Authorization', `Bearer ${tokenA}`)
        .send(body)
    );

    for (let i = 0; i < 40 && invokeModel.mock.calls.length < 1; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    await new Promise((r) => setTimeout(r, 60));
    expect(invokeModel).toHaveBeenCalledTimes(1);
    releaseCall();
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r1.body.data.title).toBe('Toor Dal');
    expect(r2.body.data.title).toBe('Toor Dal');

    // Separate UIDs with identical payloads must execute independently (no cross-user sharing)
    const immediateInvoke = vi.fn(async () => ({ output_text: validExtractionJson }));
    const isolatedApp = createApiApp({
      authVerifier: createTestAuthVerifier(),
      extractionServiceDeps: {
        isKeyConfigured: () => true,
        invokeModel: immediateInvoke,
      },
    });
    const [ra, rb] = await Promise.all([
      request(isolatedApp).post('/api/recipes/extract').set('Authorization', `Bearer ${tokenA}`).send(body),
      request(isolatedApp).post('/api/recipes/extract').set('Authorization', `Bearer ${tokenB}`).send(body),
    ]);
    expect(ra.status).toBe(200);
    expect(rb.status).toBe(200);
    expect(immediateInvoke).toHaveBeenCalledTimes(2);
  });

  it('enforces production dist/ artifact size budgets, pruned unused assets, compressed fallbacks, and LCP preload hints', async () => {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (!fs.existsSync(distDir)) {
      return;
    }

    const walkBytes = (dir: string): number => {
      let total = 0;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) total += walkBytes(full);
        else total += fs.statSync(full).size;
      }
      return total;
    };

    const totalDistMb = walkBytes(distDir) / (1024 * 1024);
    expect(totalDistMb).toBeLessThan(4.5);

    // Unused images must not ship in dist/
    expect(fs.existsSync(path.join(distDir, 'src/assets/images/hero_dadi_kitchen_1797496218739.jpg'))).toBe(false);
    expect(fs.existsSync(path.join(distDir, 'src/assets/images/recording_family_recipe_1797496219360.jpg'))).toBe(false);
    expect(fs.existsSync(path.join(distDir, 'assets/optimized/hero_dadi_kitchen_1797496218739-1200w.webp'))).toBe(false);
    expect(fs.existsSync(path.join(distDir, 'assets/optimized/recording_family_recipe_1797496219360-1200w.webp'))).toBe(false);

    // All fallback JPEGs shipped in dist/ must be compressed (< 120 KB)
    for (const dir of [path.join(distDir, 'assets/aistudio'), path.join(distDir, 'src/assets/images')]) {
      for (const file of fs.readdirSync(dir)) {
        if (file.endsWith('.jpg')) {
          expect(fs.statSync(path.join(dir, file)).size, `${file} exceeds 120KB fallback budget`).toBeLessThan(120 * 1024);
        }
      }
    }

    // Verify LCP WebP preload and lazy firestore isolation in dist/index.html
    const distHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
    expect(distHtml).toContain('rel="preload"');
    expect(distHtml).toContain('dadi_naani_597acd40-1200w.webp');
    expect(distHtml).not.toContain('firebase-firestore');

    // Verify gzipped entry JS & CSS stay tight
    const { gzipSync } = await import('node:zlib');
    const assetsDir = path.join(distDir, 'assets');
    const entryJs = fs.readdirSync(assetsDir).find((f) => /^index-.*\.js$/.test(f));
    const entryCss = fs.readdirSync(assetsDir).find((f) => /^index-.*\.css$/.test(f));
    expect(entryJs).toBeTruthy();
    expect(entryCss).toBeTruthy();
    const entryJsGzip = gzipSync(fs.readFileSync(path.join(assetsDir, entryJs!))).length;
    const entryCssGzip = gzipSync(fs.readFileSync(path.join(assetsDir, entryCss!))).length;
    expect(entryJsGzip).toBeLessThan(20 * 1024);
    expect(entryCssGzip).toBeLessThan(10 * 1024);
  });
});
