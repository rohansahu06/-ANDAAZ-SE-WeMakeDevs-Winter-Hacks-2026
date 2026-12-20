import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';

const COMPRESSIBLE_STATIC_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
};

const MIN_COMPRESS_BYTES = 512;
const MAX_STATIC_CACHE_ENTRIES = 48;

type SupportedEncoding = 'br' | 'gzip';

interface CachedStaticVariant {
  mtimeMs: number;
  etag: string;
  contentType: string;
  cacheControl: string;
  encoding: SupportedEncoding | 'identity';
  body: Buffer;
}

function selectPreferredEncoding(acceptEncodingHeader: string | undefined): SupportedEncoding | null {
  if (!acceptEncodingHeader) return null;
  const normalized = acceptEncodingHeader.toLowerCase();
  if (/\bbr\b/.test(normalized)) return 'br';
  if (/\bgzip\b/.test(normalized)) return 'gzip';
  return null;
}

function compressBufferAsync(raw: Buffer, encoding: SupportedEncoding): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (encoding === 'br') {
      zlib.brotliCompress(
        raw,
        {
          params: {
            [zlib.constants.BROTLI_PARAM_QUALITY]: 5,
            [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
          },
        },
        (err, result) => {
          if (err) reject(err);
          else resolve(result);
        }
      );
      return;
    }

    zlib.gzip(raw, { level: 6 }, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
}

function resolveCacheControl(normalizedPath: string): string {
  if (normalizedPath.endsWith('.html')) {
    return 'no-cache';
  }
  if (
    normalizedPath.includes('/assets/optimized/') ||
    /\/assets\/[^/]+\.(js|css|woff2?|webp|png|svg)$/i.test(normalizedPath)
  ) {
    return 'public, max-age=31536000, immutable';
  }
  return 'public, max-age=604800, stale-while-revalidate=86400';
}

export function createStaticCompressionHandler(distDir: string) {
  const resolvedDist = path.resolve(distDir);
  const cache = new Map<string, CachedStaticVariant>();

  const setBoundedCache = (key: string, value: CachedStaticVariant) => {
    if (cache.has(key)) {
      cache.delete(key);
    } else if (cache.size >= MAX_STATIC_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }
    cache.set(key, value);
  };

  return async function serveCompressedStatic(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> {
    if (req.method !== 'GET' || req.path.startsWith('/api')) {
      next();
      return;
    }

    const encoding = selectPreferredEncoding(req.get('accept-encoding'));
    if (!encoding) {
      next();
      return;
    }

    const rawRelPath = req.path === '/' ? '/index.html' : req.path;
    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(rawRelPath);
    } catch {
      next();
      return;
    }

    if (
      decodedPath.includes('\0') ||
      decodedPath.includes('\\') ||
      decodedPath.split('/').some((seg) => seg.startsWith('.'))
    ) {
      res.status(403).send('Forbidden');
      return;
    }

    const ext = path.extname(decodedPath).toLowerCase();
    const contentType = COMPRESSIBLE_STATIC_TYPES[ext];
    if (!contentType) {
      next();
      return;
    }

    const candidatePath = path.resolve(resolvedDist, `.${decodedPath}`);
    if (candidatePath !== resolvedDist && !candidatePath.startsWith(`${resolvedDist}${path.sep}`)) {
      res.status(403).send('Forbidden');
      return;
    }

    try {
      const stat = await fs.stat(candidatePath);
      if (!stat.isFile()) {
        next();
        return;
      }

      const normalizedPath = candidatePath.replaceAll('\\', '/');
      const cacheKey = `${normalizedPath}:${encoding}`;
      const cached = cache.get(cacheKey);
      let variant: CachedStaticVariant;

      if (cached && cached.mtimeMs === stat.mtimeMs) {
        variant = cached;
      } else {
        const raw = await fs.readFile(candidatePath);
        const compressed =
          raw.length >= MIN_COMPRESS_BYTES ? await compressBufferAsync(raw, encoding) : raw;
        const useCompressed = compressed.length < raw.length;
        const etag = `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}-${
          useCompressed ? encoding : 'id'
        }"`;
        variant = {
          mtimeMs: stat.mtimeMs,
          etag,
          contentType,
          cacheControl: resolveCacheControl(normalizedPath),
          encoding: useCompressed ? encoding : 'identity',
          body: useCompressed ? compressed : raw,
        };
        setBoundedCache(cacheKey, variant);
      }

      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Cache-Control', variant.cacheControl);
      res.setHeader('ETag', variant.etag);

      if (req.get('if-none-match') === variant.etag) {
        res.status(304).end();
        return;
      }

      res.setHeader('Content-Type', variant.contentType);
      if (variant.encoding !== 'identity') {
        res.setHeader('Content-Encoding', variant.encoding);
      }
      res.setHeader('Content-Length', String(variant.body.length));
      res.status(200).send(variant.body);
    } catch {
      next();
    }
  };
}

export function createApiJsonCompressionMiddleware() {
  return function compressJsonResponse(req: Request, res: Response, next: NextFunction): void {
    const encoding = selectPreferredEncoding(req.get('accept-encoding'));
    if (!encoding || req.method === 'HEAD') {
      next();
      return;
    }

    const originalJson = res.json.bind(res);
    res.json = function compressedJson(body?: unknown): Response {
      if (res.headersSent || res.getHeader('Content-Encoding')) {
        return originalJson(body);
      }

      const serialized = JSON.stringify(body);
      if (!serialized || serialized.length < MIN_COMPRESS_BYTES) {
        return originalJson(body);
      }

      const raw = Buffer.from(serialized, 'utf8');
      if (raw.length < MIN_COMPRESS_BYTES) {
        return originalJson(body);
      }

      res.setHeader('Vary', 'Accept-Encoding');
      try {
        const compressed =
          encoding === 'br'
            ? zlib.brotliCompressSync(raw, {
                params: {
                  [zlib.constants.BROTLI_PARAM_QUALITY]: 4,
                  [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
                },
              })
            : zlib.gzipSync(raw, { level: 4 });

        if (compressed.length >= raw.length) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Content-Length', String(raw.length));
          return res.send(raw);
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', encoding);
        res.setHeader('Content-Length', String(compressed.length));
        return res.send(compressed);
      } catch {
        return originalJson(body);
      }
    };

    next();
  };
}
