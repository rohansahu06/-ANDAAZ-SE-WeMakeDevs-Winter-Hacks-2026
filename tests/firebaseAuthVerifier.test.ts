import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteApp, getApps, initializeApp } from 'firebase-admin/app';

const require = createRequire(import.meta.url);
const cjsHttps = require('https') as typeof import('node:https');

const PROJECT_ID = 'numeric-stronghold-s7jcg';
const ISSUER = `https://securetoken.google.com/${PROJECT_ID}`;
const CERT_URL_HOST = 'www.googleapis.com';
const CERT_URL_PATH = '/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const TEST_KID = 'test-rsa-kid-1';

const rsaPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const rsaPublicPem = rsaPair.publicKey.export({ type: 'spki', format: 'pem' }).toString();
const rsaPrivateKey = rsaPair.privateKey;

const altRsaPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const ecPair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signRs256Jwt(
  payload: Record<string, unknown>,
  headerOverrides: Record<string, unknown> = {},
  privateKey: crypto.KeyObject = rsaPrivateKey
): string {
  const header = { alg: 'RS256', typ: 'JWT', kid: TEST_KID, ...headerOverrides };
  const signingInput = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}`;
  const sig = crypto.createSign('RSA-SHA256').update(signingInput).sign(privateKey);
  return `${signingInput}.${base64Url(sig)}`;
}

function signHs256Jwt(payload: Record<string, unknown>, secret = 'super-secret-hs256-key'): string {
  const header = { alg: 'HS256', typ: 'JWT', kid: TEST_KID };
  const signingInput = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}`;
  const sig = crypto.createHmac('sha256', secret).update(signingInput).digest();
  return `${signingInput}.${base64Url(sig)}`;
}

function signEs256Jwt(payload: Record<string, unknown>): string {
  const header = { alg: 'ES256', typ: 'JWT', kid: TEST_KID };
  const signingInput = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}`;
  const sig = crypto.createSign('SHA256').update(signingInput).sign({
    key: ecPair.privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${signingInput}.${base64Url(sig)}`;
}

function createUnsignedJwt(payload: Record<string, unknown>): string {
  const header = { alg: 'none', typ: 'JWT', kid: TEST_KID };
  return `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}.`;
}

function makeValidPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Math.floor(Date.now() / 1000);
  return {
    iss: ISSUER,
    aud: PROJECT_ID,
    auth_time: now - 30,
    user_id: 'uid_verified_user',
    sub: 'uid_verified_user',
    iat: now - 10,
    exp: now + 3600,
    email: 'cook@example.test',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' },
    ...overrides,
  };
}

function stubHttpsCertEndpoint(
  handler: () =>
    | { kind: 'ok'; certs: Record<string, string>; cacheControl?: string }
    | { kind: 'httpError'; statusCode: number; body: string; contentType?: string }
    | { kind: 'networkError'; error: Error }
) {
  return vi.spyOn(cjsHttps, 'request').mockImplementation(((...args: unknown[]) => {
    const reqOptions = (typeof args[0] === 'string' ? new URL(args[0]) : args[0]) as {
      hostname?: string;
      host?: string;
      path?: string;
      pathname?: string;
    };
    const callback = args.find((arg) => typeof arg === 'function') as
      | ((res: EventEmitter & { statusCode: number; headers: Record<string, string>; setEncoding: () => void }) => void)
      | undefined;

    const hostname = reqOptions?.hostname ?? reqOptions?.host ?? '';
    const reqPath = reqOptions?.path ?? reqOptions?.pathname ?? '';
    const reqEmitter = Object.assign(new EventEmitter(), {
      write: vi.fn(),
      end: vi.fn(() => {
        if (hostname !== CERT_URL_HOST || !reqPath.startsWith(CERT_URL_PATH)) {
          process.nextTick(() => {
            reqEmitter.emit('error', new Error(`Unexpected outbound request blocked in test: ${hostname}${reqPath}`));
          });
          return;
        }
        const result = handler();
        if (result.kind === 'networkError') {
          process.nextTick(() => {
            reqEmitter.emit('error', result.error);
          });
          return;
        }

        const headers: Record<string, string> =
          result.kind === 'ok'
            ? {
                'content-type': 'application/json; charset=UTF-8',
                'cache-control': result.cacheControl ?? 'public, max-age=3600',
              }
            : {
                'content-type': result.contentType ?? 'text/plain',
              };
        const res = Object.assign(new EventEmitter(), {
          statusCode: result.kind === 'ok' ? 200 : result.statusCode,
          headers,
          setEncoding: vi.fn(),
        });
        const body = result.kind === 'ok' ? JSON.stringify(result.certs) : result.body;
        process.nextTick(() => {
          callback?.(res);
          res.emit('data', Buffer.from(body, 'utf8'));
          res.emit('end');
        });
      }),
      setTimeout: vi.fn(),
      abort: vi.fn(),
      destroy: vi.fn(),
      on: EventEmitter.prototype.on,
    });
    return reqEmitter as unknown as ReturnType<typeof cjsHttps.request>;
  }) as typeof cjsHttps.request);
}

describe('Direct defaultFirebaseAuthVerifier Cryptographic & Claim Hardening', () => {
  const savedEnv = {
    FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID,
    FIREBASE_AUTH_EMULATOR_HOST: process.env.FIREBASE_AUTH_EMULATOR_HOST,
    NODE_ENV: process.env.NODE_ENV,
  };

  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.resetModules();
    process.env.FIREBASE_PROJECT_ID = PROJECT_ID;
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    process.env.NODE_ENV = 'test';
    await Promise.all(getApps().map((app) => deleteApp(app)));
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (savedEnv.FIREBASE_PROJECT_ID === undefined) delete process.env.FIREBASE_PROJECT_ID;
    else process.env.FIREBASE_PROJECT_ID = savedEnv.FIREBASE_PROJECT_ID;
    if (savedEnv.FIREBASE_AUTH_EMULATOR_HOST === undefined) {
      delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    } else {
      process.env.FIREBASE_AUTH_EMULATOR_HOST = savedEnv.FIREBASE_AUTH_EMULATOR_HOST;
    }
    if (savedEnv.NODE_ENV === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = savedEnv.NODE_ENV;
    await Promise.all(getApps().map((app) => deleteApp(app)));
  });

  async function loadAuthModule() {
    return import('../server/src/auth/firebaseAuth');
  }

  function makeProtectedApp(middleware: express.RequestHandler) {
    const app = express();
    app.post('/protected', middleware, (req, res) => {
      res.status(200).json({ ok: true, auth: req.auth });
    });
    return app;
  }

  it('verifies a real RS256 Firebase ID token and rejects tampered, wrong-alg, wrong-kid, wrong-project, claim, OAuth & custom tokens', async () => {
    stubHttpsCertEndpoint(() => ({
      kind: 'ok',
      certs: { [TEST_KID]: rsaPublicPem },
      cacheControl: 'public, max-age=3600',
    }));

    const { createFirebaseAuthMiddleware, defaultFirebaseAuthVerifier, MAX_IAT_CLOCK_SKEW_SECONDS } =
      await loadAuthModule();
    const app = makeProtectedApp(createFirebaseAuthMiddleware(defaultFirebaseAuthVerifier));

    // 1. Valid RS256 token succeeds
    const validToken = signRs256Jwt(makeValidPayload());
    const validRes = await request(app)
      .post('/protected')
      .set('Authorization', `Bearer ${validToken}`);
    expect(validRes.status).toBe(200);
    expect(validRes.body.auth).toEqual({
      uid: 'uid_verified_user',
      email: 'cook@example.test',
      emailVerified: true,
    });

    // 2. Valid token with iat slightly in future within clock-skew allowance succeeds
    const withinSkewToken = signRs256Jwt(
      makeValidPayload({ iat: Math.floor(Date.now() / 1000) + Math.floor(MAX_IAT_CLOCK_SKEW_SECONDS / 2) })
    );
    expect(
      (await request(app).post('/protected').set('Authorization', `Bearer ${withinSkewToken}`)).status
    ).toBe(200);

    // 3. Tampered signature (signed with wrong RSA key)
    const wrongKeyToken = signRs256Jwt(makeValidPayload(), {}, altRsaPair.privateKey);
    expect(
      (await request(app).post('/protected').set('Authorization', `Bearer ${wrongKeyToken}`)).status
    ).toBe(401);

    // 4. Modified payload keeping original signature
    const parts = validToken.split('.');
    const tamperedPayloadToken = `${parts[0]}.${base64Url(JSON.stringify(makeValidPayload({ sub: 'uid_attacker' })))}.${parts[2]}`;
    expect(
      (await request(app).post('/protected').set('Authorization', `Bearer ${tamperedPayloadToken}`)).status
    ).toBe(401);

    // 5. alg=none, HS256, ES256 rejected
    const noneAlgToken = createUnsignedJwt(makeValidPayload());
    const hs256Token = signHs256Jwt(makeValidPayload());
    const es256Token = signEs256Jwt(makeValidPayload());
    for (const badAlgToken of [noneAlgToken, hs256Token, es256Token]) {
      expect(
        (await request(app).post('/protected').set('Authorization', `Bearer ${badAlgToken}`)).status
      ).toBe(401);
    }

    // 6. Missing kid and unknown kid rejected
    const missingKidToken = signRs256Jwt(makeValidPayload(), { kid: undefined });
    const unknownKidToken = signRs256Jwt(makeValidPayload(), { kid: 'rotated-unknown-kid' });
    expect(
      (await request(app).post('/protected').set('Authorization', `Bearer ${missingKidToken}`)).status
    ).toBe(401);
    expect(
      (await request(app).post('/protected').set('Authorization', `Bearer ${unknownKidToken}`)).status
    ).toBe(401);

    // 7. Wrong audience and issuer (including Google OIDC ID token issuer) rejected
    const wrongAudToken = signRs256Jwt(makeValidPayload({ aud: 'other-firebase-project' }));
    const wrongIssToken = signRs256Jwt(
      makeValidPayload({ iss: 'https://securetoken.google.com/other-firebase-project' })
    );
    const googleOidcToken = signRs256Jwt(
      makeValidPayload({ iss: 'https://accounts.google.com', aud: '12345.apps.googleusercontent.com' })
    );
    for (const badToken of [wrongAudToken, wrongIssToken, googleOidcToken]) {
      expect(
        (await request(app).post('/protected').set('Authorization', `Bearer ${badToken}`)).status
      ).toBe(401);
    }

    // 8. Expired exp and missing exp rejected
    const expiredToken = signRs256Jwt(
      makeValidPayload({ exp: Math.floor(Date.now() / 1000) - 60 })
    );
    const expiredRes = await request(app)
      .post('/protected')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error).toMatch(/expired/i);

    const noExpPayload = makeValidPayload();
    delete noExpPayload.exp;
    const missingExpToken = signRs256Jwt(noExpPayload);
    expect(
      (await request(app).post('/protected').set('Authorization', `Bearer ${missingExpToken}`)).status
    ).toBe(401);

    // 9. Missing iat and unreasonably future iat rejected
    const noIatPayload = makeValidPayload();
    delete noIatPayload.iat;
    const missingIatToken = signRs256Jwt(noIatPayload);
    const futureIatToken = signRs256Jwt(
      makeValidPayload({ iat: Math.floor(Date.now() / 1000) + MAX_IAT_CLOCK_SKEW_SECONDS + 120 })
    );
    expect(
      (await request(app).post('/protected').set('Authorization', `Bearer ${missingIatToken}`)).status
    ).toBe(401);
    expect(
      (await request(app).post('/protected').set('Authorization', `Bearer ${futureIatToken}`)).status
    ).toBe(401);

    // 10. Missing, empty, whitespace-only, untrimmed, and >128-char sub rejected
    const noSubPayload = makeValidPayload();
    delete noSubPayload.sub;
    const badSubs = [
      signRs256Jwt(noSubPayload),
      signRs256Jwt(makeValidPayload({ sub: '' })),
      signRs256Jwt(makeValidPayload({ sub: '   ' })),
      signRs256Jwt(makeValidPayload({ sub: ' uid_padded ' })),
      signRs256Jwt(makeValidPayload({ sub: 'u'.repeat(129) })),
    ];
    for (const badSubToken of badSubs) {
      expect(
        (await request(app).post('/protected').set('Authorization', `Bearer ${badSubToken}`)).status
      ).toBe(401);
    }

    // 11. Opaque Google OAuth access token and Firebase custom token rejected
    const oauthAccessToken = 'ya29.a0AfH6SMBxFakeOpaqueGoogleOAuthAccessTokenValue123456';
    const customToken = signRs256Jwt(
      {
        iss: 'firebase-adminsdk@numeric-stronghold-s7jcg.iam.gserviceaccount.com',
        sub: 'firebase-adminsdk@numeric-stronghold-s7jcg.iam.gserviceaccount.com',
        aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
        uid: 'uid_custom',
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      { kid: undefined }
    );
    expect(
      (await request(app).post('/protected').set('Authorization', `Bearer ${oauthAccessToken}`)).status
    ).toBe(401);
    expect(
      (await request(app).post('/protected').set('Authorization', `Bearer ${customToken}`)).status
    ).toBe(401);
  });

  it('returns 503 without leaking internal URLs or tokens when certificate retrieval fails', async () => {
    const token = signRs256Jwt(makeValidPayload());

    stubHttpsCertEndpoint(() => ({
      kind: 'httpError',
      statusCode: 500,
      body: 'Upstream error at https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
      contentType: 'text/plain',
    }));

    const { createFirebaseAuthMiddleware, defaultFirebaseAuthVerifier } = await loadAuthModule();
    const app = makeProtectedApp(createFirebaseAuthMiddleware(defaultFirebaseAuthVerifier));

    const httpFailRes = await request(app)
      .post('/protected')
      .set('Authorization', `Bearer ${token}`);
    expect(httpFailRes.status).toBe(503);
    expect(JSON.stringify(httpFailRes.body)).not.toContain('securetoken@system');
    expect(JSON.stringify(httpFailRes.body)).not.toContain(token);
  });

  it('returns 503 on network error during certificate fetch', async () => {
    const token = signRs256Jwt(makeValidPayload());

    stubHttpsCertEndpoint(() => ({
      kind: 'networkError',
      error: Object.assign(new Error('connect ECONNREFUSED 142.250.1.1'), { code: 'ECONNREFUSED' }),
    }));

    const { createFirebaseAuthMiddleware, defaultFirebaseAuthVerifier } = await loadAuthModule();
    const app = makeProtectedApp(createFirebaseAuthMiddleware(defaultFirebaseAuthVerifier));

    const netFailRes = await request(app)
      .post('/protected')
      .set('Authorization', `Bearer ${token}`);
    expect(netFailRes.status).toBe(503);
    expect(JSON.stringify(netFailRes.body)).not.toContain('ECONNREFUSED');
    expect(JSON.stringify(netFailRes.body)).not.toContain('142.250.1.1');
  });

  it('rejects placeholder/malformed project IDs, mismatched existing Admin app, and emulator host in production with 503', async () => {
    const {
      createFirebaseAuthMiddleware,
      defaultFirebaseAuthVerifier,
      FirebaseAuthConfigError,
      resolveAndValidateFirebaseProjectId,
    } = await loadAuthModule();
    const token = signRs256Jwt(makeValidPayload());
    const app = makeProtectedApp(createFirebaseAuthMiddleware(defaultFirebaseAuthVerifier));

    // Placeholder & malformed project IDs rejected
    process.env.FIREBASE_PROJECT_ID = 'remixed-project-id';
    expect(() => resolveAndValidateFirebaseProjectId()).toThrow(FirebaseAuthConfigError);
    expect(
      (await request(app).post('/protected').set('Authorization', `Bearer ${token}`)).status
    ).toBe(503);

    process.env.FIREBASE_PROJECT_ID = 'INVALID_UPPERCASE!';
    expect(() => resolveAndValidateFirebaseProjectId()).toThrow(FirebaseAuthConfigError);

    // Pre-existing Admin app with mismatched projectId rejected
    process.env.FIREBASE_PROJECT_ID = PROJECT_ID;
    initializeApp({ projectId: 'different-valid-project' });
    const mismatchRes = await request(app)
      .post('/protected')
      .set('Authorization', `Bearer ${token}`);
    expect(mismatchRes.status).toBe(503);
    await Promise.all(getApps().map((a) => deleteApp(a)));

    // FIREBASE_AUTH_EMULATOR_HOST in production fails closed with 503
    process.env.NODE_ENV = 'production';
    process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
    const emulatorProdRes = await request(app)
      .post('/protected')
      .set('Authorization', `Bearer ${token}`);
    expect(emulatorProdRes.status).toBe(503);
  });

  it('enforces strict extractBearerToken boundaries', async () => {
    const { extractBearerToken } = await loadAuthModule();

    expect(extractBearerToken(undefined)).toBeNull();
    expect(extractBearerToken('')).toBeNull();
    expect(extractBearerToken('Basic dXNlcjpwYXNz')).toBeNull();
    expect(extractBearerToken('Bearer ')).toBeNull();
    expect(extractBearerToken('Bearer token extra-part-value-123456')).toBeNull();
    expect(extractBearerToken(`Bearer ${'a'.repeat(19)}`)).toBeNull();
    expect(extractBearerToken(`Bearer ${'a'.repeat(20)}`)).toBe('a'.repeat(20));
    expect(extractBearerToken(`bearer ${'b'.repeat(20)}`)).toBe('b'.repeat(20));
    expect(extractBearerToken(`Bearer ${'c'.repeat(8192)}`)).toBe('c'.repeat(8192));
    expect(extractBearerToken(`Bearer ${'c'.repeat(8193)}`)).toBeNull();
  });
});
