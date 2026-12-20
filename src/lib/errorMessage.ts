/**
 * Extracts a clean user-facing message from Error instances, including
 * JSON-serialized error objects returned by handleFirestoreError.
 */
export function parseFriendlyErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof Error) || !err.message) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(err.message) as { error?: unknown; authInfo?: unknown; path?: unknown };
    if (typeof parsed.error === 'string' && parsed.error.trim()) {
      return parsed.error.trim();
    }
    if (parsed && typeof parsed === 'object' && ('authInfo' in parsed || 'path' in parsed)) {
      return fallback;
    }
  } catch {
    // Plain error message string
  }
  return err.message;
}
