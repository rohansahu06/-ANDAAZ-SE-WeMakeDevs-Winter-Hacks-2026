import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { NextFunction, Request, Response } from 'express';
import firebaseAppletConfig from '../../../firebase-applet-config.json';

export interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
}

export interface FirebaseAuthVerifier {
  verifyIdToken: (idToken: string) => Promise<VerifiedFirebaseUser>;
}

declare global {
  namespace Express {
    interface Request {
      auth?: VerifiedFirebaseUser;
    }
  }
}

/**
 * Allowed clock skew when verifying `iat` (issued-at) is not unreasonably in the future.
 * Matches standard 5-minute OIDC / JWT clock-skew tolerance.
 */
export const MAX_IAT_CLOCK_SKEW_SECONDS = 300;
const MAX_FIREBASE_UID_LENGTH = 128;
const FIREBASE_PROJECT_ID_PATTERN = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const KNOWN_PLACEHOLDER_PROJECT_IDS = new Set([
  'remixed-project-id',
  'default-ghp-project',
  'default_ghp_project',
  'your-project-id',
  'your_project_id',
  'my-project-id',
  'example-project',
  'placeholder',
  'placeholder-project',
]);

export class FirebaseAuthConfigError extends Error {
  readonly statusCode = 503;
  constructor(message: string) {
    super(message);
    this.name = 'FirebaseAuthConfigError';
  }
}

export class FirebaseAuthUnavailableError extends Error {
  readonly statusCode = 503;
  constructor(message: string) {
    super(message);
    this.name = 'FirebaseAuthUnavailableError';
  }
}

class FirebaseAuthTokenError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'FirebaseAuthTokenError';
    this.code = code;
  }
}

function assertEmulatorAllowed(): void {
  const emulatorHost = process.env.FIREBASE_AUTH_EMULATOR_HOST?.trim();
  if (emulatorHost && process.env.NODE_ENV === 'production') {
    throw new FirebaseAuthConfigError(
      'Server authentication configuration is invalid for production.'
    );
  }
}

export function resolveAndValidateFirebaseProjectId(): string {
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const rawProjectId = envProjectId || firebaseAppletConfig?.projectId?.trim() || '';

  if (!rawProjectId) {
    throw new FirebaseAuthConfigError(
      'Server authentication is unavailable because FIREBASE_PROJECT_ID is not configured.'
    );
  }

  const normalized = rawProjectId.toLowerCase();
  if (KNOWN_PLACEHOLDER_PROJECT_IDS.has(normalized)) {
    throw new FirebaseAuthConfigError(
      'Server authentication is unavailable because FIREBASE_PROJECT_ID uses a placeholder value.'
    );
  }

  if (!FIREBASE_PROJECT_ID_PATTERN.test(rawProjectId)) {
    throw new FirebaseAuthConfigError(
      'Server authentication is unavailable because FIREBASE_PROJECT_ID is malformed.'
    );
  }

  return rawProjectId;
}

/**
 * Returns the singleton Firebase Admin SDK app initialized with only `projectId`.
 *
 * Security & SDK notes:
 * - `firebase-admin` v14.7.0 verifies Firebase ID tokens cryptographically against Google's
 *   official Secure Token X.509 certificate endpoint
 *   (`https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com`)
 *   via `UrlKeyFetcher` — NOT a JWKS endpoint. No service-account JSON key or IAM role is
 *   needed for ID token signature verification.
 * - Do NOT pass `checkRevoked = true` here because revocation lookups require IAM roles
 *   unavailable on Google-hosted (Starter Tier) projects.
 * - Local Auth Emulator: `FIREBASE_AUTH_EMULATOR_HOST` may only be used outside production.
 *   In production (`NODE_ENV=production`), `assertEmulatorAllowed()` fails closed with 503
 *   so unsigned emulator tokens can never be accepted.
 * - Key-rotation limitation (firebase-admin v14.7.0): `UrlKeyFetcher` caches certificates per
 *   `cache-control: max-age` and does NOT force a refresh when encountering an unknown `kid`
 *   before expiry (nor does it guard against non-numeric `max-age` or deduplicate concurrent
 *   refreshes). We intentionally do NOT delete/recreate the Admin app on attacker-controlled
 *   unknown `kid` headers (to prevent cache-busting DoS against Google's certificate endpoint)
 *   and never bypass signature checks. Operational mitigation: monitor sustained 401 spikes,
 *   let clients refresh tokens/retry, and recycle the Node process only if stuck on stale certs.
 */
function getFirebaseAdminApp(): App {
  assertEmulatorAllowed();
  const expectedProjectId = resolveAndValidateFirebaseProjectId();

  if (getApps().length > 0) {
    const existingApp = getApp();
    const existingProjectId = existingApp.options.projectId?.trim();
    if (!existingProjectId || existingProjectId !== expectedProjectId) {
      throw new FirebaseAuthConfigError(
        'Server authentication is unavailable due to a Firebase project configuration mismatch.'
      );
    }
    return existingApp;
  }

  return initializeApp({ projectId: expectedProjectId });
}

/**
 * Additional defense-in-depth claim checks applied strictly AFTER Firebase Admin
 * cryptographic signature verification succeeds.
 */
export function validateDecodedFirebaseIdTokenClaims(
  decoded: { uid?: unknown; sub?: unknown; exp?: unknown; iat?: unknown; email?: unknown; email_verified?: unknown },
  nowSeconds: number = Math.floor(Date.now() / 1000)
): VerifiedFirebaseUser {
  if (typeof decoded.exp !== 'number' || !Number.isFinite(decoded.exp)) {
    throw new FirebaseAuthTokenError(
      'auth/invalid-id-token',
      'Invalid authentication token. Please sign in again.'
    );
  }
  if (typeof decoded.iat !== 'number' || !Number.isFinite(decoded.iat)) {
    throw new FirebaseAuthTokenError(
      'auth/invalid-id-token',
      'Invalid authentication token. Please sign in again.'
    );
  }
  if (nowSeconds >= decoded.exp) {
    throw new FirebaseAuthTokenError(
      'auth/id-token-expired',
      'Your sign-in session expired. Please sign in again.'
    );
  }
  if (decoded.iat > nowSeconds + MAX_IAT_CLOCK_SKEW_SECONDS) {
    throw new FirebaseAuthTokenError(
      'auth/invalid-id-token',
      'Invalid authentication token. Please sign in again.'
    );
  }

  if (typeof decoded.uid !== 'string') {
    throw new FirebaseAuthTokenError(
      'auth/invalid-id-token',
      'Invalid authentication token. Please sign in again.'
    );
  }
  const uid = decoded.uid;
  if (
    uid.length === 0 ||
    uid.length > MAX_FIREBASE_UID_LENGTH ||
    uid.trim() !== uid
  ) {
    throw new FirebaseAuthTokenError(
      'auth/invalid-id-token',
      'Invalid authentication token. Please sign in again.'
    );
  }
  if (decoded.sub !== undefined && decoded.sub !== uid) {
    throw new FirebaseAuthTokenError(
      'auth/invalid-id-token',
      'Invalid authentication token. Please sign in again.'
    );
  }

  return {
    uid,
    email: typeof decoded.email === 'string' ? decoded.email : undefined,
    emailVerified: Boolean(decoded.email_verified),
  };
}

function isCertificateFetchFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const message = 'message' in error ? String((error as { message?: unknown }).message) : '';
  return (
    /Error fetching public keys for Google certs/i.test(message) ||
    /Error while making request:/i.test(message) ||
    /\b(ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ESOCKETTIMEDOUT)\b/.test(
      message
    ) ||
    /socket hang up|network timeout|request timeout|fetch failed/i.test(message)
  );
}

export const defaultFirebaseAuthVerifier: FirebaseAuthVerifier = {
  async verifyIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
    assertEmulatorAllowed();
    const app = getFirebaseAdminApp();
    let decoded: Record<string, unknown>;
    try {
      decoded = (await getAuth(app).verifyIdToken(idToken)) as Record<string, unknown>;
    } catch (error) {
      if (isCertificateFetchFailure(error)) {
        throw new FirebaseAuthUnavailableError(
          'Authentication service is temporarily unavailable. Please try again shortly.'
        );
      }
      throw error;
    }

    return validateDecodedFirebaseIdTokenClaims(decoded);
  },
};

export function extractBearerToken(authorizationHeader: string | undefined): string | null {
  if (!authorizationHeader) {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(authorizationHeader.trim());
  if (!match) {
    return null;
  }
  const token = match[1]?.trim();
  if (!token || token.length < 20 || token.length > 8192) {
    return null;
  }
  return token;
}

function isTokenRejectionError(error: unknown): boolean {
  if (error instanceof FirebaseAuthTokenError) {
    return true;
  }
  if (!error || typeof error !== 'object') {
    return false;
  }
  const code = 'code' in error ? String((error as { code?: unknown }).code) : '';
  return (
    code.startsWith('auth/id-token-') ||
    code === 'auth/argument-error' ||
    code === 'auth/user-disabled' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-id-token'
  );
}

/**
 * Verifies the Firebase ID token from `Authorization: Bearer <idToken>` and
 * attaches the verified user identity to `req.auth`.
 * - Missing/malformed/invalid/expired tokens -> HTTP 401
 * - Missing/invalid server auth config or emulator mode in production -> HTTP 503
 * - Temporary certificate-fetch / network outages -> HTTP 503
 * Never echoes raw tokens, certificate URLs, or stack traces.
 */
export function createFirebaseAuthMiddleware(
  verifier: FirebaseAuthVerifier = defaultFirebaseAuthVerifier
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req.get('authorization'));
    if (!token) {
      res.status(401).json({
        error: 'Authentication required. Please sign in with Google to use AI voice and recipe features.',
      });
      return;
    }

    try {
      const user = await verifier.verifyIdToken(token);
      if (!user || typeof user.uid !== 'string' || user.uid.trim().length === 0) {
        res.status(401).json({
          error: 'Invalid authentication session. Please sign in again.',
        });
        return;
      }
      if (!user.emailVerified) {
        res.status(403).json({
          error: 'A verified email address is required to use AI voice, recipe extraction, and image features.',
        });
        return;
      }
      req.auth = {
        uid: user.uid,
        email: user.email,
        emailVerified: true,
      };
      next();
    } catch (error) {
      if (
        error instanceof FirebaseAuthConfigError ||
        error instanceof FirebaseAuthUnavailableError
      ) {
        res.status(503).json({ error: error.message });
        return;
      }
      if (isCertificateFetchFailure(error)) {
        res.status(503).json({
          error: 'Authentication service is temporarily unavailable. Please try again shortly.',
        });
        return;
      }
      if (isTokenRejectionError(error)) {
        const code =
          error && typeof error === 'object' && 'code' in error
            ? String((error as { code?: unknown }).code)
            : '';
        res.status(401).json({
          error:
            code === 'auth/id-token-expired'
              ? 'Your sign-in session expired. Please sign in again.'
              : 'Invalid authentication token. Please sign in again.',
        });
        return;
      }
      // Fail closed on unexpected verification errors without leaking tokens or internals
      res.status(401).json({
        error: 'Unable to verify authentication token. Please sign in again.',
      });
    }
  };
}
