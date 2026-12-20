import crypto from 'node:crypto';
import {
  extractStructuredRecipe,
  RecipeExtractionError,
  type RecipeExtractionDeps,
} from '../services/recipeExtractionService';

type ExtractionPayload = Parameters<typeof extractStructuredRecipe>[0];
type ExtractionResult = Awaited<ReturnType<typeof extractStructuredRecipe>>;

interface InFlightExtractionEntry {
  promise: Promise<ExtractionResult>;
  activeSubscribers: number;
  sharedController: AbortController;
}

/**
 * Coalesces identical concurrent in-flight extractions per UID so accidental double-clicks
 * or simultaneous retries share one Gemini call without cross-user caching.
 */
export function createRecipeExtractionCoalescer(deps?: RecipeExtractionDeps) {
  const inFlight = new Map<string, InFlightExtractionEntry>();

  return async function runCoalescedExtraction(
    uid: string,
    payload: Omit<ExtractionPayload, 'signal'>,
    signal: AbortSignal
  ): Promise<ExtractionResult> {
    if (signal.aborted) {
      throw new RecipeExtractionError('Recipe extraction was cancelled.', 499);
    }

    const keyHash = crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          uid,
          transcript: payload.transcript,
          originalTranscript: payload.originalTranscript ?? '',
          language: payload.language,
          katoriMl: payload.katoriMl,
          defaultServings: payload.defaultServings,
          confirmedOverrides: payload.confirmedOverrides ?? [],
        })
      )
      .digest('hex');

    let targetEntry = inFlight.get(keyHash);
    if (!targetEntry) {
      const sharedController = new AbortController();
      const promise = extractStructuredRecipe(
        { ...payload, signal: sharedController.signal },
        deps
      ).finally(() => {
        if (inFlight.get(keyHash)?.promise === promise) {
          inFlight.delete(keyHash);
        }
      });
      // Prevent unhandledRejection if every subscriber aborts before the shared call settles
      promise.catch(() => undefined);
      targetEntry = { promise, activeSubscribers: 0, sharedController };
      inFlight.set(keyHash, targetEntry);
    }

    targetEntry.activeSubscribers += 1;

    return new Promise<ExtractionResult>((resolve, reject) => {
      const releaseSubscriber = () => {
        targetEntry.activeSubscribers -= 1;
        if (targetEntry.activeSubscribers <= 0) {
          targetEntry.sharedController.abort();
        }
      };

      if (signal.aborted) {
        releaseSubscriber();
        reject(new RecipeExtractionError('Recipe extraction was cancelled.', 499));
        return;
      }

      let settled = false;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        releaseSubscriber();
        reject(new RecipeExtractionError('Recipe extraction was cancelled.', 499));
      };
      signal.addEventListener('abort', onAbort, { once: true });

      targetEntry.promise.then(
        (res) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          targetEntry.activeSubscribers -= 1;
          resolve(res);
        },
        (err) => {
          if (settled) return;
          settled = true;
          signal.removeEventListener('abort', onAbort);
          targetEntry.activeSubscribers -= 1;
          reject(err);
        }
      );
    });
  };
}
