import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';

const AI_STUDIO_PREVIEW_HOST_PATTERN = /^ais-(dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/;
const UNSAFE_PROTOTYPE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function parseConfiguredOrigins(): Set<string> {
  const origins = new Set<string>();
  const candidates = [
    process.env.APP_URL,
    ...(process.env.ALLOWED_ORIGINS?.split(',') ?? []),
  ];
  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      origins.add(new URL(trimmed).origin);
    } catch {
      // Ignore malformed origin entries
    }
  }
  return origins;
}

export function isAllowedBrowserOrigin(
  originHeader: string,
  reqHost: string | undefined,
  env: { nodeEnv?: string; allowPreviewOrigins?: string } = {
    nodeEnv: process.env.NODE_ENV,
    allowPreviewOrigins: process.env.ALLOW_PREVIEW_ORIGINS,
  }
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(originHeader);
  } catch {
    return false;
  }

  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.username || parsed.password) {
    return false;
  }

  // Always allow exact same-origin requests matching the incoming Host header
  if (reqHost && parsed.host.toLowerCase() === reqHost.toLowerCase()) {
    return true;
  }

  // Always allow explicitly configured APP_URL / ALLOWED_ORIGINS
  const configuredOrigins = parseConfiguredOrigins();
  if (configuredOrigins.has(parsed.origin)) {
    return true;
  }

  const isProduction = env.nodeEnv === 'production';
  const allowPreview = !isProduction || env.allowPreviewOrigins === 'true';
  const hostname = parsed.hostname.toLowerCase();

  // Allow localhost / loopback only outside production
  if (!isProduction && (hostname === 'localhost' || hostname === '127.0.0.1')) {
    return true;
  }

  // Allow AI Studio preview and Firebase Hosting preview origins only outside strict production
  if (allowPreview && parsed.protocol === 'https:') {
    if (AI_STUDIO_PREVIEW_HOST_PATTERN.test(hostname)) {
      return true;
    }
    if (hostname.endsWith('.web.app') || hostname.endsWith('.firebaseapp.com')) {
      return true;
    }
  }

  return false;
}

export function hasUnsafePrototypeKeys(value: unknown, depth = 0): boolean {
  if (depth > 16 || value === null || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafePrototypeKeys(item, depth + 1));
  }
  const keys = Object.getOwnPropertyNames(value);
  for (const key of keys) {
    if (UNSAFE_PROTOTYPE_KEYS.has(key)) {
      return true;
    }
    const child = (value as Record<string, unknown>)[key];
    if (hasUnsafePrototypeKeys(child, depth + 1)) {
      return true;
    }
  }
  return false;
}

export function createHelmetMiddleware(env: {
  nodeEnv?: string;
  allowPreviewIframe?: string;
} = {
  nodeEnv: process.env.NODE_ENV,
  allowPreviewIframe: process.env.ALLOW_PREVIEW_IFRAME,
}) {
  const isProduction = env.nodeEnv === 'production';
  const allowPreviewIframe = !isProduction || env.allowPreviewIframe === 'true';
  const frameAncestors = allowPreviewIframe
    ? ["'self'", 'https://aistudio.google.com', 'https://*.google.com']
    : ["'self'"];

  return helmet({
    contentSecurityPolicy: isProduction
      ? {
          useDefaults: false,
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", 'https://apis.google.com', 'https://accounts.google.com'],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
            imgSrc: ["'self'", 'data:', 'blob:', 'https://*.googleusercontent.com'],
            mediaSrc: ["'self'", 'blob:', 'data:'],
            connectSrc: [
              "'self'",
              'https://*.googleapis.com',
              'https://*.firebaseio.com',
              'https://*.firebaseapp.com',
              'https://accounts.google.com',
              'https://identitytoolkit.googleapis.com',
              'https://securetoken.googleapis.com',
            ],
            frameSrc: [
              "'self'",
              'https://accounts.google.com',
              'https://*.firebaseapp.com',
            ],
            objectSrc: ["'none'"],
            baseUri: ["'self'"],
            formAction: ["'self'"],
            frameAncestors,
          },
        }
      : false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    frameguard: allowPreviewIframe ? false : { action: 'sameorigin' },
  });
}

export function createPermissionsPolicyMiddleware() {
  const policyValue = 'microphone=(self), camera=(), geolocation=(), payment=(), usb=()';
  return (_req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('Permissions-Policy', policyValue);
    next();
  };
}

export function enforceApiNoStoreCache(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  next();
}

export function enforceApiOriginAndCors(req: Request, res: Response, next: NextFunction): void {
  const isStateChanging =
    req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';

  const origin = req.get('origin');
  const originAllowed = origin ? isAllowedBrowserOrigin(origin, req.get('host')) : false;

  if (origin && !originAllowed) {
    res.status(403).json({
      error: 'Cross-origin request rejected by server origin policy.',
    });
    return;
  }

  if (!origin && isStateChanging) {
    const referer = req.get('referer');
    if (referer && !isAllowedBrowserOrigin(referer, req.get('host'))) {
      res.status(403).json({
        error: 'Cross-origin referer rejected by server origin policy.',
      });
      return;
    }
  }

  const fetchSite = req.get('sec-fetch-site')?.trim().toLowerCase();
  if (fetchSite === 'cross-site' && isStateChanging && !originAllowed) {
    res.status(403).json({
      error: 'Cross-site state-changing request rejected by server policy.',
    });
    return;
  }

  if (origin && originAllowed) {
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '600');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }

  next();
}

export function rejectUnsafePrototypeKeys(req: Request, res: Response, next: NextFunction): void {
  const rawUrl = req.url || '';
  if (/(?:^|[&;?])\s*(?:__proto__|constructor|prototype)\b/i.test(decodeURIComponent(rawUrl))) {
    res.status(400).json({ error: 'Invalid property key in request payload.' });
    return;
  }

  if (
    (req.body && typeof req.body === 'object' && hasUnsafePrototypeKeys(req.body)) ||
    (req.query && typeof req.query === 'object' && hasUnsafePrototypeKeys(req.query)) ||
    (req.params && typeof req.params === 'object' && hasUnsafePrototypeKeys(req.params))
  ) {
    res.status(400).json({ error: 'Invalid property key in request payload.' });
    return;
  }
  next();
}

export function requireJsonContentType(req: Request, res: Response, next: NextFunction): void {
  if (!req.is('application/json')) {
    res.status(415).json({
      error: 'Content-Type must be application/json.',
    });
    return;
  }
  next();
}
