import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApiApp, isAllowedBrowserOrigin } from '../server/src/app';

describe('Production Origin Policy & Helmet CSP Enforcement', () => {
  const savedEnv = {
    NODE_ENV: process.env.NODE_ENV,
    APP_URL: process.env.APP_URL,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
    ALLOW_PREVIEW_ORIGINS: process.env.ALLOW_PREVIEW_ORIGINS,
    ALLOW_PREVIEW_IFRAME: process.env.ALLOW_PREVIEW_IFRAME,
  };

  afterEach(() => {
    process.env.NODE_ENV = savedEnv.NODE_ENV;
    if (savedEnv.APP_URL === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = savedEnv.APP_URL;
    if (savedEnv.ALLOWED_ORIGINS === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = savedEnv.ALLOWED_ORIGINS;
    if (savedEnv.ALLOW_PREVIEW_ORIGINS === undefined) delete process.env.ALLOW_PREVIEW_ORIGINS;
    else process.env.ALLOW_PREVIEW_ORIGINS = savedEnv.ALLOW_PREVIEW_ORIGINS;
    if (savedEnv.ALLOW_PREVIEW_IFRAME === undefined) delete process.env.ALLOW_PREVIEW_IFRAME;
    else process.env.ALLOW_PREVIEW_IFRAME = savedEnv.ALLOW_PREVIEW_IFRAME;
  });

  it('strictly pins allowed origins in production and blocks arbitrary *.run.app and localhost cross-origins', () => {
    process.env.APP_URL = 'https://andaaz-se.example.com';
    process.env.ALLOWED_ORIGINS = 'https://kitchen.example.com, https://backup.example.com';

    const prodEnv = { nodeEnv: 'production', allowPreviewOrigins: 'false' };

    // Exact same-origin Host and explicitly configured origins are allowed
    expect(isAllowedBrowserOrigin('https://andaaz-se.example.com', 'andaaz-se.example.com', prodEnv)).toBe(true);
    expect(isAllowedBrowserOrigin('https://kitchen.example.com', 'andaaz-se.example.com', prodEnv)).toBe(true);
    expect(isAllowedBrowserOrigin('https://backup.example.com', 'andaaz-se.example.com', prodEnv)).toBe(true);
    expect(
      isAllowedBrowserOrigin(
        'https://ais-pre-abc123.asia-northeast1.run.app',
        'ais-pre-abc123.asia-northeast1.run.app',
        prodEnv
      )
    ).toBe(true);

    // Arbitrary third-party Cloud Run, Firebase preview, and localhost cross-origins are rejected in strict prod
    expect(isAllowedBrowserOrigin('https://attacker-other-app.asia-northeast1.run.app', 'andaaz-se.example.com', prodEnv)).toBe(false);
    expect(isAllowedBrowserOrigin('https://other-project.web.app', 'andaaz-se.example.com', prodEnv)).toBe(false);
    expect(isAllowedBrowserOrigin('https://other-project.firebaseapp.com', 'andaaz-se.example.com', prodEnv)).toBe(false);
    expect(isAllowedBrowserOrigin('http://localhost:3000', 'andaaz-se.example.com', prodEnv)).toBe(false);
    expect(isAllowedBrowserOrigin('javascript:alert(1)', 'andaaz-se.example.com', prodEnv)).toBe(false);
    expect(isAllowedBrowserOrigin('https://ais-pre-abc123.asia-northeast1.run.app', 'andaaz-se.example.com', prodEnv)).toBe(false);

    // Opting into ALLOW_PREVIEW_ORIGINS=true allows only AI Studio ais-(dev|pre)-* pattern, never arbitrary *.run.app
    const previewEnv = { nodeEnv: 'production', allowPreviewOrigins: 'true' };
    expect(
      isAllowedBrowserOrigin('https://ais-pre-abc123.asia-northeast1.run.app', 'andaaz-se.example.com', previewEnv)
    ).toBe(true);
    expect(
      isAllowedBrowserOrigin('https://attacker-other-app.asia-northeast1.run.app', 'andaaz-se.example.com', previewEnv)
    ).toBe(false);
  });

  it('enables production Content-Security-Policy without unsafe-inline scripts and sets X-Frame-Options SAMEORIGIN', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_PREVIEW_IFRAME;
    process.env.APP_URL = 'https://andaaz-se.example.com';

    const app = createApiApp();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);

    const csp = res.headers['content-security-policy'];
    expect(typeof csp).toBe('string');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-eval'/);
    expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');

    // Cross-origin request from unrelated Cloud Run app is blocked with 403 in production
    const blocked = await request(app)
      .post('/api/recipes/extract')
      .set('Origin', 'https://attacker-other-app.run.app')
      .send({ transcript: 'Ek katori dal aur thoda namak.' });
    expect(blocked.status).toBe(403);
  });

  it('enforces Permissions-Policy and API Cache-Control no-store headers across production API endpoints', async () => {
    process.env.NODE_ENV = 'production';
    const app = createApiApp();
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.headers['permissions-policy']).toBe(
      'microphone=(self), camera=(), geolocation=(), payment=(), usb=()'
    );
    expect(res.headers['cache-control']).toBe('no-store, no-cache, must-revalidate, proxy-revalidate');
    expect(res.headers['pragma']).toBe('no-cache');
  });

  it('rejects origins with embedded user credentials and enforces credential guards in resolveApiUrl', async () => {
    const prodEnv = { nodeEnv: 'production', allowPreviewOrigins: 'false' };
    expect(
      isAllowedBrowserOrigin('https://user:pass@andaaz-se.example.com', 'andaaz-se.example.com', prodEnv)
    ).toBe(false);
    expect(
      isAllowedBrowserOrigin('https://attacker:pwned@ais-pre-abc123.asia-northeast1.run.app', 'ais-pre-abc123.asia-northeast1.run.app', prodEnv)
    ).toBe(false);

    const { resolveApiUrl } = await import('../src/services/voiceApi');
    expect(() => resolveApiUrl('/api/health', 'https://user:pass@backend.example.com')).toThrow(
      /embedded user credentials/i
    );
    expect(() => resolveApiUrl('/api/health', 'javascript:alert(1)')).toThrow(/protocol/i);
    expect(() => resolveApiUrl('/api/health', 'ftp://backend.example.com')).toThrow(/protocol/i);
    expect(resolveApiUrl('/api/health', 'https://backend.example.com')).toBe(
      'https://backend.example.com/api/health'
    );
  });

  it('rejects encoded path traversal, null bytes, backslashes, and dotfiles in static compression handler', async () => {
    const expressModule = (await import('express')).default;
    const { createStaticCompressionHandler } = await import('../server/src/middleware/compression');
    const staticApp = expressModule();
    staticApp.use(createStaticCompressionHandler(process.cwd()));
    staticApp.get('*', (_req, res) => {
      res.status(200).send('safe-pass');
    });

    const traversalRes = await request(staticApp).get('/%2e%2e/package.json');
    expect(traversalRes.status).toBe(403);

    const nullByteRes = await request(staticApp).get('/assets/%00app.js');
    expect(nullByteRes.status).toBe(403);

    const backslashRes = await request(staticApp).get('/assets/%5c..%5cpackage.json');
    expect(backslashRes.status).toBe(403);

    const dotfileRes = await request(staticApp).get('/.env');
    expect(dotfileRes.status).toBe(403);
  });
});
