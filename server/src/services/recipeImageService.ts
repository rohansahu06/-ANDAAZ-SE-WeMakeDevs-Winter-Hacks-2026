import crypto from 'node:crypto';
import { buildRecipeImagePrompt } from '../../../src/domain/recipeImagePrompt';
import type { ImageGenerationResult } from '../../../src/types/recipe';
import { getAiClient, isGeminiConfigured } from '../ai/geminiClient';
import { createLinkedAbortController } from '../utils/abort';
import type { GenerateRecipeImageRequest } from '../validation/schemas';

export const DEFAULT_GEMINI_IMAGE_MODEL = 'gemini-3.1-flash-lite-image';
export const HIGH_QUALITY_GEMINI_IMAGE_MODEL = 'gemini-nano-banana-3';
export const ALLOWED_IMAGE_MODELS = new Set([
  'gemini-3.1-flash-lite-image',
  'gemini-nano-banana-3',
  'gemini-3-pro-image',
]);
export const IMAGE_GENERATION_TIMEOUT_MS = 25_000;
export const MAX_IMAGE_BYTES = 1_500_000;
export const MAX_REGENERATIONS_PER_RECIPE = 3;
const REGEN_WINDOW_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 64;
const MAX_CACHE_TTL_MS = 30 * 60 * 1000;

export interface ImageProviderOutput {
  base64Data: string;
  mimeType: string;
  width?: number;
  height?: number;
}

export interface RecipeImageServiceDeps {
  isPaidImageEnabled?: () => boolean;
  isKeyConfigured?: () => boolean;
  getModelName?: () => string;
  invokeImageProvider?: (params: {
    model: string;
    prompt: string;
    timeoutMs: number;
    supportsImageSize: boolean;
    signal?: AbortSignal;
  }) => Promise<ImageProviderOutput>;
}

export interface GenerateRecipeImageContext {
  uid?: string;
  signal?: AbortSignal;
}

export class RecipeImageError extends Error {
  readonly statusCode: number;
  readonly errorCode: string;
  readonly result: ImageGenerationResult;

  constructor(params: {
    message: string;
    statusCode: number;
    errorCode: string;
    result: ImageGenerationResult;
  }) {
    super(params.message);
    this.name = 'RecipeImageError';
    this.statusCode = params.statusCode;
    this.errorCode = params.errorCode;
    this.result = params.result;
  }
}

interface CacheEntry {
  result: ImageGenerationResult;
  createdAt: number;
}

const imageCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<ImageGenerationResult>>();
const regenerationTracker = new Map<string, { count: number; windowStart: number }>();

export function clearRecipeImageCacheForTesting(): void {
  imageCache.clear();
  inFlightRequests.clear();
  regenerationTracker.clear();
}

export function isPaidImageGenerationEnabled(): boolean {
  return process.env.ENABLE_PAID_IMAGE_GENERATION?.trim().toLowerCase() === 'true';
}

export function getConfiguredImageModel(): string {
  const configured = process.env.GEMINI_IMAGE_MODEL?.trim();
  return configured || DEFAULT_GEMINI_IMAGE_MODEL;
}

export function supportsHighResQualityConfig(model: string): boolean {
  return model === 'gemini-nano-banana-3' || model === 'gemini-3-pro-image';
}

export function validateGeneratedImageBuffer(
  base64Data: string,
  mimeTypeRaw: string
): { mimeType: 'image/webp' | 'image/jpeg' | 'image/png'; buffer: Buffer } {
  const normalizedMime = mimeTypeRaw.trim().toLowerCase();
  if (
    normalizedMime !== 'image/png' &&
    normalizedMime !== 'image/jpeg' &&
    normalizedMime !== 'image/webp'
  ) {
    throw new Error(`Unsupported generated image MIME type: ${mimeTypeRaw}`);
  }

  const cleanBase64 = base64Data.replace(/\s+/g, '');
  if (!cleanBase64 || cleanBase64.length < 32) {
    throw new Error('Generated image payload is empty or truncated.');
  }

  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length < 24) {
    throw new Error('Decoded image buffer is too small to be a valid photograph.');
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new Error('Generated image exceeds the maximum allowed byte budget.');
  }

  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (
    (normalizedMime === 'image/png' && !isPng) ||
    (normalizedMime === 'image/jpeg' && !isJpeg) ||
    (normalizedMime === 'image/webp' && !isWebp)
  ) {
    throw new Error('Generated image bytes do not match the declared image format.');
  }

  return { mimeType: normalizedMime, buffer };
}

async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  fallbackResult: Omit<ImageGenerationResult, 'latencyMs'>
): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const start = Date.now();
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new RecipeImageError({
          message: `Image generation timed out after ${Math.round(ms / 1000)}s.`,
          statusCode: 504,
          errorCode: 'TIMEOUT',
          result: {
            ...fallbackResult,
            status: 'failed',
            latencyMs: Date.now() - start,
            errorCode: 'TIMEOUT',
            errorMessage: `Image generation timed out after ${Math.round(ms / 1000)}s.`,
          },
        })
      );
    }, ms);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function cloneResultForRecipe(
  result: ImageGenerationResult,
  recipeId: string
): ImageGenerationResult {
  return {
    ...result,
    imageRecord: result.imageRecord
      ? {
          ...result.imageRecord,
          recipeId,
        }
      : undefined,
  };
}

async function defaultInvokeGeminiImage(params: {
  model: string;
  prompt: string;
  timeoutMs: number;
  supportsImageSize: boolean;
  signal?: AbortSignal;
}): Promise<ImageProviderOutput> {
  const ai = getAiClient();
  const interaction = await ai.interactions.create(
    {
      model: params.model,
      input: params.prompt,
      response_format: {
        type: 'image',
        aspect_ratio: '4:3',
        ...(params.supportsImageSize ? { image_size: '1K' as const } : {}),
      },
      ...(params.model === HIGH_QUALITY_GEMINI_IMAGE_MODEL
        ? { generation_config: { thinking_level: 'medium' as const } }
        : {}),
      store: false,
    },
    {
      timeout_ms: params.timeoutMs,
      ...(params.signal ? { signal: params.signal } : {}),
    }
  );

  const img = interaction.output_image;
  if (!img?.data) {
    throw new Error('Image model returned no image output block.');
  }

  return {
    base64Data: img.data,
    mimeType: img.mime_type || 'image/png',
    width: 1200,
    height: 900,
  };
}

const MAX_REGEN_TRACKER_ENTRIES = 512;

function setBoundedCache(fingerprint: string, result: ImageGenerationResult) {
  const now = Date.now();
  for (const [key, entry] of imageCache.entries()) {
    if (now - entry.createdAt > MAX_CACHE_TTL_MS) {
      imageCache.delete(key);
    }
  }
  if (imageCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = imageCache.keys().next().value;
    if (oldestKey) imageCache.delete(oldestKey);
  }
  imageCache.set(fingerprint, { result, createdAt: now });
}

function pruneRegenerationTracker(now: number) {
  for (const [key, entry] of regenerationTracker.entries()) {
    if (now - entry.windowStart > REGEN_WINDOW_MS) {
      regenerationTracker.delete(key);
    }
  }
  while (regenerationTracker.size >= MAX_REGEN_TRACKER_ENTRIES) {
    const oldestKey = regenerationTracker.keys().next().value;
    if (!oldestKey) break;
    regenerationTracker.delete(oldestKey);
  }
}

function checkAndRecordRegeneration(uid: string | undefined, recipeId: string): boolean {
  const now = Date.now();
  const trackerKey = `${uid?.trim() || 'anonymous'}:${recipeId}`;
  const existing = regenerationTracker.get(trackerKey);
  if (!existing || now - existing.windowStart > REGEN_WINDOW_MS) {
    pruneRegenerationTracker(now);
    regenerationTracker.set(trackerKey, { count: 1, windowStart: now });
    return true;
  }
  if (existing.count >= MAX_REGENERATIONS_PER_RECIPE) {
    return false;
  }
  existing.count += 1;
  return true;
}

const IMAGE_PROVIDER_NAME = 'google-gemini-interactions';

type ImagePromptPlan = ReturnType<typeof buildRecipeImagePrompt>;

interface ImageFailureSpec {
  message: string;
  statusCode: number;
  errorCode: string;
  resultStatus: 'unavailable' | 'failed';
  errorMessage?: string;
}

function buildResultEnvelope(
  promptPlan: ImagePromptPlan,
  model: string,
  startedAt: number
): Omit<ImageGenerationResult, 'status' | 'latencyMs'> & { latencyMs: number } {
  return {
    prompt: promptPlan.prompt,
    altText: promptPlan.altText,
    fingerprint: promptPlan.fingerprint,
    cameraAngle: promptPlan.cameraAngle,
    lensSpec: promptPlan.lensSpec,
    provider: IMAGE_PROVIDER_NAME,
    model,
    latencyMs: Date.now() - startedAt,
  };
}

function createRecipeImageError(
  promptPlan: ImagePromptPlan,
  model: string,
  startedAt: number,
  spec: ImageFailureSpec
): RecipeImageError {
  return new RecipeImageError({
    message: spec.message,
    statusCode: spec.statusCode,
    errorCode: spec.errorCode,
    result: {
      status: spec.resultStatus,
      ...buildResultEnvelope(promptPlan, model, startedAt),
      errorCode: spec.errorCode,
      errorMessage: spec.errorMessage ?? spec.message,
    },
  });
}

function classifyImageProviderError(
  err: unknown,
  model: string,
  externalSignal: AbortSignal | undefined,
  didTimeout: boolean
): ImageFailureSpec {
  if (externalSignal?.aborted) {
    return {
      message: 'Image generation was cancelled.',
      statusCode: 499,
      errorCode: 'CANCELLED',
      resultStatus: 'failed',
      errorMessage: 'Image generation request was cancelled.',
    };
  }

  if (
    didTimeout ||
    (err instanceof Error && (err.name === 'AbortError' || err.name === 'RequestTimeoutError'))
  ) {
    const timeoutMsg = `Image generation timed out after ${Math.round(IMAGE_GENERATION_TIMEOUT_MS / 1000)}s.`;
    return {
      message: timeoutMsg,
      statusCode: 504,
      errorCode: 'TIMEOUT',
      resultStatus: 'failed',
      errorMessage: timeoutMsg,
    };
  }

  const lower = (err instanceof Error ? err.message : 'Image generation request failed.').toLowerCase();

  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      message: 'Image generation quota or rate limit exceeded. Please retry shortly.',
      statusCode: 429,
      errorCode: 'QUOTA_EXHAUSTED',
      resultStatus: 'failed',
      errorMessage: 'Image generation rate limit or quota exceeded. Please try again later.',
    };
  }

  if (
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('billing') ||
    lower.includes('paid')
  ) {
    return {
      message: 'A billing-enabled Gemini API key is required for this image model.',
      statusCode: 403,
      errorCode: 'PAID_KEY_REQUIRED',
      resultStatus: 'unavailable',
      errorMessage: 'A billing-enabled Gemini API key is required for live image generation.',
    };
  }

  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      message: `Image model "${model}" is unavailable in this environment.`,
      statusCode: 503,
      errorCode: 'MODEL_UNAVAILABLE',
      resultStatus: 'unavailable',
      errorMessage: `Image model "${model}" is currently unavailable.`,
    };
  }

  return {
    message: 'Unable to generate recipe photograph right now.',
    statusCode: 502,
    errorCode: 'PROVIDER_ERROR',
    resultStatus: 'failed',
    errorMessage: 'Image provider failed to produce a photograph. Your recipe data is safe.',
  };
}

export async function generateRecipeImage(
  request: GenerateRecipeImageRequest,
  deps: RecipeImageServiceDeps = {},
  context: GenerateRecipeImageContext = {}
): Promise<ImageGenerationResult> {
  const startedAt = Date.now();
  const model = (deps.getModelName ?? getConfiguredImageModel)();

  const promptPlan = buildRecipeImagePrompt({
    title: request.title,
    cuisine: request.cuisine,
    ingredients: request.ingredients,
    steps: request.steps,
    uncertainties: request.uncertainties,
    confirmedDishName: request.confirmedDishName,
  });

  if (promptPlan.isAmbiguous) {
    return {
      status: 'ambiguous',
      ...buildResultEnvelope(promptPlan, model, startedAt),
      prompt: '',
      ambiguousReason: promptPlan.ambiguousReason,
      errorCode: 'AMBIGUOUS_DISH',
      errorMessage: promptPlan.ambiguousReason,
    };
  }

  if (!ALLOWED_IMAGE_MODELS.has(model)) {
    throw createRecipeImageError(promptPlan, model, startedAt, {
      message: `Configured image model "${model}" is not a supported image-generation model.`,
      statusCode: 400,
      errorCode: 'UNSUPPORTED_MODEL',
      resultStatus: 'unavailable',
      errorMessage: `Configured image model "${model}" is not supported for image generation.`,
    });
  }

  const paidEnabled = (deps.isPaidImageEnabled ?? isPaidImageGenerationEnabled)();
  if (!paidEnabled) {
    throw createRecipeImageError(promptPlan, model, startedAt, {
      message:
        'Live AI recipe image generation is disabled because paid Gemini API billing has not been approved. Your recipe, measurements, and 9-part DSLR photography prompt remain available.',
      statusCode: 503,
      errorCode: 'PAID_KEY_REQUIRED',
      resultStatus: 'unavailable',
      errorMessage:
        'Live AI dish photography requires an approved billing-enabled Gemini API key (ENABLE_PAID_IMAGE_GENERATION=true).',
    });
  }

  const keyConfigured = (deps.isKeyConfigured ?? isGeminiConfigured)();
  if (!keyConfigured) {
    throw createRecipeImageError(promptPlan, model, startedAt, {
      message: 'GEMINI_API_KEY is not configured on the server.',
      statusCode: 503,
      errorCode: 'API_KEY_MISSING',
      resultStatus: 'unavailable',
    });
  }

  if (request.forceRegenerate && !checkAndRecordRegeneration(context.uid, request.recipeId)) {
    throw createRecipeImageError(promptPlan, model, startedAt, {
      message: `Regeneration limit reached (max ${MAX_REGENERATIONS_PER_RECIPE} per recipe every 15 minutes) to prevent unnecessary cost.`,
      statusCode: 429,
      errorCode: 'REGENERATION_LIMIT_REACHED',
      resultStatus: 'failed',
      errorMessage: `Maximum ${MAX_REGENERATIONS_PER_RECIPE} regenerations per recipe allowed in 15 minutes.`,
    });
  }

  if (!request.forceRegenerate) {
    const cached = imageCache.get(promptPlan.fingerprint);
    if (cached && Date.now() - cached.createdAt <= MAX_CACHE_TTL_MS) {
      return cloneResultForRecipe(cached.result, request.recipeId);
    } else if (cached) {
      imageCache.delete(promptPlan.fingerprint);
    }

    const existingInFlight = inFlightRequests.get(promptPlan.fingerprint);
    if (existingInFlight) {
      return existingInFlight.then((sharedResult) =>
        cloneResultForRecipe(sharedResult, request.recipeId)
      );
    }
  }

  const invoke = deps.invokeImageProvider ?? defaultInvokeGeminiImage;

  const execution = (async (): Promise<ImageGenerationResult> => {
    const linked = createLinkedAbortController(IMAGE_GENERATION_TIMEOUT_MS, context.signal);
    try {
      const providerOutput = await withTimeout(
        invoke({
          model,
          prompt: promptPlan.prompt,
          timeoutMs: IMAGE_GENERATION_TIMEOUT_MS,
          supportsImageSize: supportsHighResQualityConfig(model),
          signal: linked.signal,
        }),
        IMAGE_GENERATION_TIMEOUT_MS,
        {
          status: 'failed',
          prompt: promptPlan.prompt,
          altText: promptPlan.altText,
          fingerprint: promptPlan.fingerprint,
          cameraAngle: promptPlan.cameraAngle,
          lensSpec: promptPlan.lensSpec,
          provider: IMAGE_PROVIDER_NAME,
          model,
        }
      );

      let validated;
      try {
        validated = validateGeneratedImageBuffer(providerOutput.base64Data, providerOutput.mimeType);
      } catch (validationErr) {
        const reason =
          validationErr instanceof Error
            ? validationErr.message
            : 'Invalid generated image payload.';
        throw createRecipeImageError(promptPlan, model, startedAt, {
          message: reason,
          statusCode: 502,
          errorCode: 'INVALID_IMAGE_RESPONSE',
          resultStatus: 'failed',
        });
      }

      const imageId = `img_${crypto.randomBytes(6).toString('hex')}`;
      const normalizedBase64 = validated.buffer.toString('base64');
      const dataUrl = `data:${validated.mimeType};base64,${normalizedBase64}`;

      const result: ImageGenerationResult = {
        status: 'ready',
        ...buildResultEnvelope(promptPlan, model, startedAt),
        imageRecord: {
          id: imageId,
          recipeId: request.recipeId,
          dataUrl,
          mimeType: validated.mimeType,
          width: providerOutput.width ?? 1200,
          height: providerOutput.height ?? 900,
          byteSize: validated.buffer.length,
          provider: IMAGE_PROVIDER_NAME,
          model,
          prompt: promptPlan.prompt,
          altText: promptPlan.altText,
          fingerprint: promptPlan.fingerprint,
          cameraAngle: promptPlan.cameraAngle,
          lensSpec: promptPlan.lensSpec,
        },
      };

      setBoundedCache(promptPlan.fingerprint, result);
      return result;
    } catch (err) {
      if (err instanceof RecipeImageError) {
        throw err;
      }
      throw createRecipeImageError(
        promptPlan,
        model,
        startedAt,
        classifyImageProviderError(err, model, context.signal, linked.didTimeout())
      );
    } finally {
      linked.cleanup();
      inFlightRequests.delete(promptPlan.fingerprint);
    }
  })();

  if (!request.forceRegenerate) {
    inFlightRequests.set(promptPlan.fingerprint, execution);
  }

  return execution;
}
