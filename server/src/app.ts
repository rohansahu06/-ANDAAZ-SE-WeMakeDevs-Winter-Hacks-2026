import express, { type NextFunction, type Request, type Response } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import multer from 'multer';
import { isGeminiConfigured } from './ai/geminiClient';
import { MAX_AUDIO_BYTES, validateAudioUpload } from './audio/audioValidation';
import { createFirebaseAuthMiddleware, type FirebaseAuthVerifier } from './auth/firebaseAuth';
import { apiErrorHandler } from './middleware/apiErrorHandler';
import { createApiJsonCompressionMiddleware } from './middleware/compression';
import {
  createHelmetMiddleware,
  createPermissionsPolicyMiddleware,
  enforceApiNoStoreCache,
  enforceApiOriginAndCors,
  isAllowedBrowserOrigin,
  rejectUnsafePrototypeKeys,
  requireJsonContentType,
} from './middleware/securityPolicy';
import { type RecipeExtractionDeps } from './services/recipeExtractionService';
import {
  generateRecipeImage,
  getConfiguredImageModel,
  isPaidImageGenerationEnabled,
  type RecipeImageServiceDeps,
} from './services/recipeImageService';
import {
  transcribeCookingAudio,
  type TranscriptionServiceDeps,
} from './services/transcriptionService';
import { createConcurrencyGuard } from './utils/concurrencyLimiter';
import { createRecipeExtractionCoalescer } from './utils/extractionCoalescer';
import {
  extractRecipeRequestSchema,
  generateRecipeImageRequestSchema,
  transcribeBodySchema,
} from './validation/schemas';

export { isAllowedBrowserOrigin };

export interface CreateApiAppOptions {
  authVerifier?: FirebaseAuthVerifier;
  imageServiceDeps?: RecipeImageServiceDeps;
  extractionServiceDeps?: RecipeExtractionDeps;
  transcriptionServiceDeps?: TranscriptionServiceDeps;
  maxConcurrentAudioTranscriptions?: number;
}

const MAX_AUDIO_MULTIPART_CONTENT_LENGTH = MAX_AUDIO_BYTES + 128 * 1024;

function rejectOversizedAudioContentLength(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const rawLen = req.get('content-length');
  if (rawLen) {
    const contentLength = Number(rawLen);
    if (Number.isFinite(contentLength) && contentLength > MAX_AUDIO_MULTIPART_CONTENT_LENGTH) {
      res.status(413).json({
        error: 'Audio upload exceeds the 20 MB limit.',
      });
      return;
    }
  }
  next();
}

function attachDisconnectAbort(res: Response) {
  const controller = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) {
      controller.abort(new Error('Client disconnected before response completed.'));
    }
  };
  res.on('close', onClose);
  return {
    signal: controller.signal,
    cleanup: () => {
      res.off('close', onClose);
    },
  };
}

export function createApiApp(options: CreateApiAppOptions = {}): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(createHelmetMiddleware());
  app.use(createPermissionsPolicyMiddleware());
  app.use('/api', enforceApiNoStoreCache);
  app.use('/api', enforceApiOriginAndCors);
  app.use('/api', createApiJsonCompressionMiddleware());
  app.use(express.json({ limit: '512kb' }));
  app.use('/api', rejectUnsafePrototypeKeys);

  const preAuthIpLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many requests from this network. Please wait a moment before retrying.',
    },
  });

  const aiRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 24,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req: Request) =>
      req.auth?.uid ? `uid:${req.auth.uid}` : ipKeyGenerator(req.ip ?? 'unknown'),
    message: {
      error: 'Too many audio or AI requests. Please wait a moment before retrying.',
    },
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_AUDIO_BYTES,
      files: 1,
      fields: 5,
      fieldSize: 4096,
    },
  });

  const audioConcurrencyGuard = createConcurrencyGuard({
    maxConcurrent: options.maxConcurrentAudioTranscriptions ?? 4,
    retryAfterSeconds: 5,
    busyMessage:
      'Audio transcription capacity is temporarily busy. Please retry in a few seconds.',
  });

  const requireFirebaseAuth = createFirebaseAuthMiddleware(options.authVerifier);
  const runCoalescedExtraction = createRecipeExtractionCoalescer(options.extractionServiceDeps);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      geminiConfigured: isGeminiConfigured(),
      imageGenerationEnabled: isGeminiConfigured() && isPaidImageGenerationEnabled(),
      imageModel: getConfiguredImageModel(),
      maxAudioBytes: MAX_AUDIO_BYTES,
    });
  });

  function rejectNonMultipartAudioRequest(
    req: Request,
    res: Response,
    next: NextFunction
  ): void {
    if (!req.is('multipart/form-data')) {
      res.status(400).json({ error: 'No audio file was provided.' });
      return;
    }
    next();
  }

  app.post(
    '/api/audio/transcribe',
    preAuthIpLimiter,
    requireFirebaseAuth,
    aiRateLimiter,
    rejectOversizedAudioContentLength,
    rejectNonMultipartAudioRequest,
    audioConcurrencyGuard.middleware,
    upload.single('audio'),
    rejectUnsafePrototypeKeys,
    async (req: Request, res: Response, next: NextFunction) => {
      const disconnect = attachDisconnectAbort(res);
      try {
        const audio = validateAudioUpload(req.file);
        if (req.file) {
          (req.file as { buffer?: Buffer }).buffer = Buffer.alloc(0);
        }
        const bodyParsed = transcribeBodySchema.safeParse(req.body ?? {});
        if (!bodyParsed.success) {
          res.status(400).json({
            error: 'Invalid transcription request parameters.',
            details: bodyParsed.error.flatten().fieldErrors,
          });
          return;
        }

        const result = await transcribeCookingAudio(
          {
            audio,
            language: bodyParsed.data.language,
            durationSeconds: bodyParsed.data.durationSeconds,
            signal: disconnect.signal,
          },
          options.transcriptionServiceDeps
        );

        if (!res.writableEnded && !disconnect.signal.aborted) {
          res.json({ ok: true, data: result });
        }
      } catch (error) {
        if (!res.writableEnded && !disconnect.signal.aborted) {
          next(error);
        }
      } finally {
        disconnect.cleanup();
        if (req.file) {
          (req.file as { buffer?: Buffer }).buffer = Buffer.alloc(0);
        }
      }
    }
  );

  app.post(
    '/api/recipes/extract',
    preAuthIpLimiter,
    requireFirebaseAuth,
    aiRateLimiter,
    requireJsonContentType,
    async (req: Request, res: Response, next: NextFunction) => {
      const disconnect = attachDisconnectAbort(res);
      try {
        const parsed = extractRecipeRequestSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({
            error: 'Invalid recipe extraction payload.',
            details: parsed.error.flatten().fieldErrors,
          });
          return;
        }

        const recipe = await runCoalescedExtraction(
          req.auth?.uid ?? 'anonymous',
          parsed.data,
          disconnect.signal
        );
        if (!res.writableEnded && !disconnect.signal.aborted) {
          res.json({ ok: true, data: recipe });
        }
      } catch (error) {
        if (!res.writableEnded && !disconnect.signal.aborted) {
          next(error);
        }
      } finally {
        disconnect.cleanup();
      }
    }
  );

  app.post(
    '/api/recipes/image',
    preAuthIpLimiter,
    requireFirebaseAuth,
    aiRateLimiter,
    requireJsonContentType,
    async (req: Request, res: Response, next: NextFunction) => {
      const disconnect = attachDisconnectAbort(res);
      try {
        const parsed = generateRecipeImageRequestSchema.safeParse(req.body ?? {});
        if (!parsed.success) {
          res.status(400).json({
            error: 'Invalid recipe image generation payload.',
            details: parsed.error.flatten().fieldErrors,
          });
          return;
        }

        const result = await generateRecipeImage(
          parsed.data,
          options.imageServiceDeps,
          { uid: req.auth?.uid, signal: disconnect.signal }
        );
        if (!res.writableEnded && !disconnect.signal.aborted) {
          res.json({ ok: true, data: result });
        }
      } catch (error) {
        if (!res.writableEnded && !disconnect.signal.aborted) {
          next(error);
        }
      } finally {
        disconnect.cleanup();
      }
    }
  );

  app.use(apiErrorHandler);

  return app;
}
