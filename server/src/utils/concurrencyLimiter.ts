import type { NextFunction, Request, Response } from 'express';

export interface ConcurrencyGuardOptions {
  maxConcurrent: number;
  retryAfterSeconds?: number;
  busyMessage?: string;
}

export interface ConcurrencyGuard {
  middleware: (req: Request, res: Response, next: NextFunction) => void;
  getActiveCount: () => number;
}

/**
 * Lightweight fail-fast concurrency semaphore for memory-heavy endpoints
 * (e.g. multipart audio uploads and base64 transcription payloads).
 */
export function createConcurrencyGuard(options: ConcurrencyGuardOptions): ConcurrencyGuard {
  const maxConcurrent = Math.max(1, Math.floor(options.maxConcurrent));
  const retryAfterSeconds = Math.max(1, Math.floor(options.retryAfterSeconds ?? 5));
  const busyMessage =
    options.busyMessage ??
    'Server is busy processing other audio recordings. Please retry in a few seconds.';

  let activeCount = 0;

  const middleware = (_req: Request, res: Response, next: NextFunction) => {
    if (activeCount >= maxConcurrent) {
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res.status(503).json({ error: busyMessage });
      return;
    }

    activeCount += 1;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      activeCount = Math.max(0, activeCount - 1);
      res.off('finish', release);
      res.off('close', release);
    };

    res.on('finish', release);
    res.on('close', release);
    next();
  };

  return {
    middleware,
    getActiveCount: () => activeCount,
  };
}
