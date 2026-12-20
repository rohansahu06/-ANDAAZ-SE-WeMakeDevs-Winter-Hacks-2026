// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiApp } from '../server/src/app';
import { HomePage } from '../src/pages/HomePage';
import { createTestAuthVerifier, TEST_AUTH_HEADER } from './helpers/testAuth';

describe('HomePage interactions & honest provenance copy', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('navigates cleanly from hero, studio card, and footer controls and keeps provenance cues honest', async () => {
    const onNavigate = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(HomePage, { onNavigate, reducedMotion: true }));
    });

    expect(container.textContent).toContain("From Grandma's Andaaz to Perfect Measurements.");
    expect(container.textContent).toContain('1 mutthi (~28–42 g)');
    expect(container.textContent).toContain('To taste / Needs confirmation');

    const findBtn = (label: string) =>
      Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.trim().includes(label)
      ) as HTMLButtonElement;

    await act(async () => {
      findBtn('Record a Recipe').click();
      findBtn('Explore Recipes').click();
      findBtn('Open Voice Recording Studio').click();
      findBtn('Settings & Privacy').click();
    });

    expect(onNavigate).toHaveBeenNthCalledWith(1, 'record');
    expect(onNavigate).toHaveBeenNthCalledWith(2, 'library');
    expect(onNavigate).toHaveBeenNthCalledWith(3, 'record');
    expect(onNavigate).toHaveBeenNthCalledWith(4, 'settings');

    await act(async () => root.unmount());
  });
});

describe('Exact-Origin CORS & Preflight Handling for Split Deployments', () => {
  const savedEnv = {
    NODE_ENV: process.env.NODE_ENV,
    APP_URL: process.env.APP_URL,
    ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
  };

  afterEach(() => {
    process.env.NODE_ENV = savedEnv.NODE_ENV;
    if (savedEnv.APP_URL === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = savedEnv.APP_URL;
    if (savedEnv.ALLOWED_ORIGINS === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = savedEnv.ALLOWED_ORIGINS;
  });

  it('answers OPTIONS preflight with exact Access-Control-Allow-Origin and rejects untrusted origins without CORS headers', async () => {
    process.env.NODE_ENV = 'production';
    process.env.APP_URL = 'https://andaaz-se.example.com';
    process.env.ALLOWED_ORIGINS = 'https://main.d12345.amplifyapp.com';

    const app = createApiApp({ authVerifier: createTestAuthVerifier() });

    const preflightOk = await request(app)
      .options('/api/recipes/extract')
      .set('Origin', 'https://main.d12345.amplifyapp.com')
      .set('Access-Control-Request-Method', 'POST');

    expect(preflightOk.status).toBe(204);
    expect(preflightOk.headers['access-control-allow-origin']).toBe(
      'https://main.d12345.amplifyapp.com'
    );
    expect(preflightOk.headers['access-control-allow-origin']).not.toBe('*');
    expect(preflightOk.headers['access-control-allow-headers']).toContain('Authorization');
    expect(preflightOk.headers.vary).toContain('Origin');

    const crossSiteAllowed = await request(app)
      .post('/api/recipes/extract')
      .set('Origin', 'https://main.d12345.amplifyapp.com')
      .set('Sec-Fetch-Site', 'cross-site')
      .set('Authorization', TEST_AUTH_HEADER)
      .send({ transcript: 'hi' });
    // Passes origin, CSRF, and auth checks and reaches schema validation (400)
    expect(crossSiteAllowed.status).toBe(400);
    expect(crossSiteAllowed.headers['access-control-allow-origin']).toBe(
      'https://main.d12345.amplifyapp.com'
    );

    const blocked = await request(app)
      .options('/api/recipes/extract')
      .set('Origin', 'https://evil-attacker.example.com')
      .set('Access-Control-Request-Method', 'POST');
    expect(blocked.status).toBe(403);
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });
});
