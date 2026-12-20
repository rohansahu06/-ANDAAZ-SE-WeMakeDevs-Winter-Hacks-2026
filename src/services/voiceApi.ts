import { auth } from '../lib/firebase';
import type {
  ImageGenerationResult,
  IngredientItem,
  RecipeLanguage,
  StructuredRecipe,
  TranscriptionResult,
} from '../types/recipe';

const SIGN_IN_REQUIRED_MESSAGE =
  'Please sign in with Google to use AI voice transcription, recipe extraction, and image generation.';

async function getAuthHeaders(explicitToken?: string): Promise<Record<string, string>> {
  const token = explicitToken?.trim() || (await auth.currentUser?.getIdToken());
  if (!token) {
    throw new Error(SIGN_IN_REQUIRED_MESSAGE);
  }
  return { Authorization: `Bearer ${token}` };
}

/**
 * Resolves API endpoint URLs using VITE_API_BASE_URL when the frontend is hosted
 * separately from the Express API (e.g. AWS Amplify + Elastic Beanstalk).
 * Falls back to same-origin relative /api/* paths when unset.
 */
export function resolveApiUrl(
  apiPath: string,
  configuredBase: string | undefined = import.meta.env.VITE_API_BASE_URL
): string {
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  const rawBase = configuredBase?.trim();
  if (!rawBase) {
    return normalizedPath;
  }

  let parsed: URL;
  try {
    parsed = new URL(rawBase);
  } catch {
    throw new Error('Invalid VITE_API_BASE_URL configuration. Expected an http(s) origin URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Invalid VITE_API_BASE_URL protocol. Only http and https are allowed.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Invalid VITE_API_BASE_URL configuration. Embedded user credentials are not allowed.');
  }

  const base = rawBase.replace(/\/+$/, '');
  return `${base}${normalizedPath}`;
}

export async function checkApiHealth(): Promise<{
  status: string;
  geminiConfigured: boolean;
  imageGenerationEnabled?: boolean;
  imageModel?: string;
  maxAudioBytes: number;
}> {
  const res = await fetch(resolveApiUrl('/api/health'));
  if (!res.ok) {
    throw new Error('Unable to reach ANDAAZ SE server.');
  }
  return res.json();
}

export async function transcribeAudioRecording(params: {
  blob: Blob;
  fileName: string;
  language: RecipeLanguage;
  durationSeconds: number;
  signal?: AbortSignal;
  idToken?: string;
}): Promise<TranscriptionResult> {
  const authHeaders = await getAuthHeaders(params.idToken);
  const formData = new FormData();
  formData.append('audio', params.blob, params.fileName);
  formData.append('language', params.language);
  formData.append('durationSeconds', String(Math.round(params.durationSeconds)));

  const res = await fetch(resolveApiUrl('/api/audio/transcribe'), {
    method: 'POST',
    headers: authHeaders,
    body: formData,
    signal: params.signal,
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.ok) {
    throw new Error(body.error || `Audio transcription failed (HTTP ${res.status}).`);
  }

  return body.data as TranscriptionResult;
}

export async function extractRecipeFromTranscript(params: {
  transcript: string;
  originalTranscript?: string;
  language: RecipeLanguage;
  katoriMl: number;
  defaultServings: number;
  existingIngredients?: IngredientItem[];
  signal?: AbortSignal;
  idToken?: string;
}): Promise<StructuredRecipe> {
  const authHeaders = await getAuthHeaders(params.idToken);
  const confirmedOverrides = (params.existingIngredients ?? [])
    .filter(
      (item) =>
        item.provenance === 'user_confirmed' ||
        (item.provenance === 'unknown' && item.needsClarification === false)
    )
    .map((item) => ({
      spokenName: item.spokenName,
      name: item.name,
      quantity: item.provenance === 'unknown' ? null : item.quantity,
      unit: item.unit,
      userNote: item.userNote,
    }));

  const res = await fetch(resolveApiUrl('/api/recipes/extract'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify({
      transcript: params.transcript,
      originalTranscript: params.originalTranscript,
      language: params.language,
      katoriMl: params.katoriMl,
      defaultServings: params.defaultServings,
      confirmedOverrides,
    }),
    signal: params.signal,
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.ok) {
    throw new Error(body.error || `Recipe extraction failed (HTTP ${res.status}).`);
  }

  return body.data as StructuredRecipe;
}

export async function requestRecipeImageGeneration(params: {
  recipe: StructuredRecipe;
  confirmedDishName?: string;
  forceRegenerate?: boolean;
  signal?: AbortSignal;
  idToken?: string;
}): Promise<ImageGenerationResult> {
  let authHeaders: Record<string, string>;
  try {
    authHeaders = await getAuthHeaders(params.idToken);
  } catch (err) {
    return {
      status: 'unavailable',
      prompt: '',
      altText: params.recipe.title,
      fingerprint: params.recipe.imageMetadata?.fingerprint ?? '',
      provider: 'google-gemini-interactions',
      model: 'gemini-3.1-flash-lite-image',
      latencyMs: 0,
      errorCode: 'AUTH_REQUIRED',
      errorMessage: err instanceof Error ? err.message : SIGN_IN_REQUIRED_MESSAGE,
    };
  }

  const res = await fetch(resolveApiUrl('/api/recipes/image'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders },
    body: JSON.stringify({
      recipeId: params.recipe.id,
      title: params.recipe.title,
      cuisine: params.recipe.cuisine,
      confirmedDishName: params.confirmedDishName,
      ingredients: params.recipe.ingredients.map((i) => ({
        name: i.name,
        spokenName: i.spokenName,
        preparationState: i.preparationState,
        userNote: i.userNote,
      })),
      steps: params.recipe.steps.map((s) => ({
        instruction: s.instruction,
        heatLevel: s.heatLevel,
      })),
      uncertainties: params.recipe.uncertainties,
      forceRegenerate: Boolean(params.forceRegenerate),
    }),
    signal: params.signal,
  });

  const body = await res.json().catch(() => ({}));
  if (body?.data && typeof body.data === 'object') {
    return body.data as ImageGenerationResult;
  }

  return {
    status: 'failed',
    prompt: '',
    altText: params.recipe.title,
    fingerprint: params.recipe.imageMetadata?.fingerprint ?? '',
    provider: 'google-gemini-interactions',
    model: 'gemini-3.1-flash-lite-image',
    latencyMs: 0,
    errorCode: body?.code || `HTTP_${res.status}`,
    errorMessage: body?.error || `Image generation failed (HTTP ${res.status}).`,
  };
}
