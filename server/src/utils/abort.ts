/**
 * Shared abort-controller utilities for backend AI and audio services.
 * Links a hard timeout timer with an optional caller/disconnect AbortSignal
 * and provides reliable cleanup to prevent timer or listener leaks.
 */
export interface LinkedAbortHandle {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
}

export function createLinkedAbortController(
  timeoutMs: number,
  externalSignal?: AbortSignal,
  label = 'Request'
): LinkedAbortHandle {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason ?? new Error('Client disconnected.'));
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      onExternalAbort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

export function raceWithLinkedAbort<T>(
  invocationPromise: Promise<T>,
  linked: LinkedAbortHandle,
  createTimeoutError: () => Error,
  createCancelError: () => Error
): Promise<T> {
  let onAbort: (() => void) | null = null;

  const abortPromise = new Promise<never>((_, reject) => {
    const rejectWithReason = () => {
      reject(linked.didTimeout() ? createTimeoutError() : createCancelError());
    };

    if (linked.signal.aborted) {
      rejectWithReason();
      return;
    }

    onAbort = rejectWithReason;
    linked.signal.addEventListener('abort', onAbort, { once: true });
  });

  return Promise.race([invocationPromise, abortPromise]).finally(() => {
    if (onAbort) {
      linked.signal.removeEventListener('abort', onAbort);
    }
  });
}

export function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = 'name' in error ? String((error as { name?: unknown }).name) : '';
  return name === 'AbortError' || name === 'RequestTimeoutError';
}
