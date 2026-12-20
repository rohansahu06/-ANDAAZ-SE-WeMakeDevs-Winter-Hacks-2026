import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { AudioValidationError } from '../audio/audioValidation';
import { RecipeExtractionError } from '../services/recipeExtractionService';
import { RecipeImageError } from '../services/recipeImageService';
import { TranscriptionServiceError } from '../services/transcriptionService';

function isPayloadTooLargeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const candidate = err as { type?: unknown; status?: unknown };
  return candidate.type === 'entity.too.large' || candidate.status === 413;
}

/**
 * Centralized Express error handler for `/api/*` routes.
 * Maps known domain/validation/upload errors cleanly and never leaks stack traces.
 */
export function apiErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.path.startsWith('/api')) {
    next(err);
    return;
  }

  if (err instanceof multer.MulterError) {
    const isLimit = err.code === 'LIMIT_FILE_SIZE';
    const message = isLimit
      ? 'Audio file exceeds the 20 MB limit.'
      : 'Invalid multipart audio upload.';
    res.status(isLimit ? 413 : 400).json({ error: message });
    return;
  }

  if (err instanceof Error && /multipart|boundary|part header/i.test(err.message)) {
    res.status(400).json({ error: 'Invalid multipart audio upload.' });
    return;
  }

  if (err instanceof RecipeImageError) {
    res.status(err.statusCode).json({
      ok: false,
      code: err.errorCode,
      error: err.message,
      data: err.result,
    });
    return;
  }

  if (
    err instanceof AudioValidationError ||
    err instanceof TranscriptionServiceError ||
    err instanceof RecipeExtractionError
  ) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'Malformed JSON request body.' });
    return;
  }

  if (isPayloadTooLargeError(err)) {
    res.status(413).json({ error: 'Request JSON payload exceeds the 512 KB limit.' });
    return;
  }

  console.error('[API Error]', err instanceof Error ? err.message : 'Unknown error');
  res.status(500).json({
    error: 'An unexpected server error occurred while processing your request.',
  });
}
