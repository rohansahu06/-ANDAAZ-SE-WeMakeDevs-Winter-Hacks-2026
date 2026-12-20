import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firebase';
import { db } from '../lib/firestoreClient';
import { DEFAULT_PREFERENCES } from '../lib/preferencesDefaults';
import type {
  CulinaryImageKey,
  RecipeImageMetadata,
  RecipeImageRecord,
  StructuredRecipe,
  UserPreferences,
} from '../types/recipe';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const VALID_IMAGE_KEYS: ReadonlyArray<CulinaryImageKey> = [
  'uploaded_intergenerational_kitchen',
  'uploaded_dadi_ladle_pot',
  'uploaded_dadi_sunlit_pot',
  'uploaded_three_gen_measuring',
  'uploaded_three_gen_belan',
  'uploaded_cookbook_mutton_notes',
  'uploaded_chulha_roti',
  'uploaded_biryani_journal',
  'uploaded_chicken_masala_kadai',
  'uploaded_devanagari_masala',
  'hero_dadi_kitchen',
  'indian_household_measures',
  'recording_family_recipe',
  'dish_dal_tadka',
  'indian_spices_ingredients',
  'dish_paneer_masala',
];

function normalizeImageKey(raw: string): CulinaryImageKey {
  const trimmed = clampString(raw, 80) as CulinaryImageKey;
  return VALID_IMAGE_KEYS.includes(trimmed) ? trimmed : 'indian_spices_ingredients';
}

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned || `recipe_${Date.now()}`;
}

function clampString(val: string, maxLen: number): string {
  return (val ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeImageMetadata(meta?: RecipeImageMetadata): RecipeImageMetadata | undefined {
  if (!meta) return undefined;
  return {
    imageId: meta.imageId ? sanitizeId(meta.imageId) : null,
    status: meta.status,
    source: meta.source,
    provider: clampString(meta.provider, 80),
    model: clampString(meta.model, 80),
    prompt: clampString(meta.prompt, 2000),
    altText: clampString(meta.altText, 300),
    fingerprint: clampString(meta.fingerprint, 64),
    ...(meta.cameraAngle ? { cameraAngle: meta.cameraAngle } : {}),
    ...(meta.lensSpec ? { lensSpec: clampString(meta.lensSpec, 120) } : {}),
    ...(typeof meta.latencyMs === 'number'
      ? { latencyMs: Math.min(300000, Math.max(0, Math.round(meta.latencyMs))) }
      : {}),
    ...(meta.errorCode ? { errorCode: clampString(meta.errorCode, 64) } : {}),
    ...(meta.errorMessage ? { errorMessage: clampString(meta.errorMessage, 400) } : {}),
    ...(meta.updatedAt ? { updatedAt: clampString(meta.updatedAt, 64) } : {}),
  };
}

function prepareRecipePayload(recipe: StructuredRecipe, ownerId: string) {
  const recipeId = ID_PATTERN.test(recipe.id) ? recipe.id.slice(0, 128) : sanitizeId(recipe.id);
  const cleanMeta = sanitizeImageMetadata(recipe.imageMetadata);
  return {
    id: recipeId,
    ownerId,
    title: clampString(recipe.title || 'Untitled Family Recipe', 160),
    description: clampString(recipe.description ?? '', 400),
    cuisine: clampString(recipe.cuisine || 'Indian Home Cooking', 80),
    servings: Math.min(100, Math.max(1, Math.round(recipe.servings || 4))),
    prepTimeMinutes: Math.min(1440, Math.max(0, Math.round(recipe.prepTimeMinutes || 0))),
    cookTimeMinutes: Math.min(1440, Math.max(0, Math.round(recipe.cookTimeMinutes || 0))),
    language: recipe.language,
    originalTranscript: clampString(recipe.originalTranscript, 20000),
    correctedTranscript: clampString(recipe.correctedTranscript, 20000),
    imageKey: normalizeImageKey(recipe.imageKey),
    ...(cleanMeta ? { imageMetadata: cleanMeta } : {}),
    ingredients: recipe.ingredients.slice(0, 60).map((ing) => {
      const sanitizeOptionalNumber = (val: number | null, max = 100000): number | null =>
        typeof val === 'number' && Number.isFinite(val) && val >= 0
          ? Math.min(max, val)
          : null;
      const provenance =
        ing.provenance === 'explicit' ||
        ing.provenance === 'estimated' ||
        ing.provenance === 'user_confirmed' ||
        ing.provenance === 'unknown'
          ? ing.provenance
          : 'unknown';
      const confidence =
        ing.confidence === 'high' || ing.confidence === 'medium' || ing.confidence === 'low'
          ? ing.confidence
          : 'low';
      return {
        id: sanitizeId(ing.id),
        name: clampString(ing.name, 120),
        spokenName: clampString(ing.spokenName, 120),
        quantity: sanitizeOptionalNumber(ing.quantity),
        unit: clampString(ing.unit, 40),
        gramsEstimate: sanitizeOptionalNumber(ing.gramsEstimate, 500000),
        gramsRangeMin: sanitizeOptionalNumber(ing.gramsRangeMin, 500000),
        gramsRangeMax: sanitizeOptionalNumber(ing.gramsRangeMax, 500000),
        isLiquid: Boolean(ing.isLiquid),
        provenance,
        originalExpression: clampString(ing.originalExpression, 200),
        confidence,
        needsClarification: Boolean(ing.needsClarification),
        clarificationQuestion: ing.clarificationQuestion
          ? clampString(ing.clarificationQuestion, 400)
          : null,
        preparationState: clampString(ing.preparationState, 80),
        scalable: Boolean(ing.scalable),
        userNote: clampString(ing.userNote, 240),
      };
    }),
    steps: recipe.steps.slice(0, 50).map((step, idx) => ({
      stepNumber: idx + 1,
      instruction: clampString(step.instruction, 600),
      durationMinutes:
        typeof step.durationMinutes === 'number' && Number.isFinite(step.durationMinutes)
          ? Math.min(720, Math.max(0, step.durationMinutes))
          : null,
      heatLevel: step.heatLevel,
      tip: step.tip ? clampString(step.tip, 240) : null,
    })),
    aiSuggestions: recipe.aiSuggestions.slice(0, 20).map((s) => clampString(s, 300)),
    uncertainties: recipe.uncertainties.slice(0, 30).map((u) => clampString(u, 300)),
  };
}

export type RecipePageCursor = QueryDocumentSnapshot<DocumentData> | null;

export interface RecipeListPage {
  recipes: StructuredRecipe[];
  nextCursor: RecipePageCursor;
  hasMore: boolean;
}

const DEFAULT_RECIPE_PAGE_SIZE = 25;
const MAX_RECIPE_PAGE_SIZE = 100;
const IMAGE_PAGE_SIZE = 50;
const MAX_IMAGE_PAGES = 5;

function toOptionalIsoTimestamp(value: unknown): string | undefined {
  if (value && typeof value === 'object' && 'toDate' in value) {
    const maybeToDate = (value as { toDate?: unknown }).toDate;
    if (typeof maybeToDate === 'function') {
      return (maybeToDate.call(value) as Date).toISOString();
    }
  }
  return undefined;
}

function mapRecipeDocSnapshot(
  docSnap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>
): StructuredRecipe {
  const data = docSnap.data() ?? {};
  return {
    ...(data as Omit<StructuredRecipe, 'createdAt' | 'updatedAt'>),
    id: docSnap.id,
    createdAt: toOptionalIsoTimestamp(data.createdAt),
    updatedAt: toOptionalIsoTimestamp(data.updatedAt),
  };
}

export async function listUserRecipesPage(
  ownerId: string,
  options: {
    pageSize?: number;
    cursor?: RecipePageCursor;
  } = {}
): Promise<RecipeListPage> {
  const path = 'recipes';
  const requestedSize = options.pageSize ?? DEFAULT_RECIPE_PAGE_SIZE;
  const pageSize = Math.min(MAX_RECIPE_PAGE_SIZE, Math.max(1, Math.round(requestedSize)));

  try {
    const constraints = [
      where('ownerId', '==', ownerId),
      orderBy('updatedAt', 'desc'),
      ...(options.cursor ? [startAfter(options.cursor)] : []),
      limit(pageSize + 1),
    ];
    const q = query(collection(db, path), ...constraints);
    const snapshot = await getDocs(q);
    if (snapshot.docs.length === 0) {
      return { recipes: [], nextCursor: null, hasMore: false };
    }

    const hasMore = snapshot.docs.length > pageSize;
    const pageDocs = hasMore ? snapshot.docs.slice(0, pageSize) : snapshot.docs;
    const nextCursor = hasMore ? pageDocs[pageDocs.length - 1] ?? null : null;

    return {
      recipes: pageDocs.map((d) => mapRecipeDocSnapshot(d)),
      nextCursor,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listUserRecipes(ownerId: string): Promise<StructuredRecipe[]> {
  const page = await listUserRecipesPage(ownerId, { pageSize: DEFAULT_RECIPE_PAGE_SIZE });
  return page.recipes;
}

export async function getUserRecipe(recipeId: string): Promise<StructuredRecipe | null> {
  const path = `recipes/${recipeId}`;
  try {
    const snap = await getDoc(doc(db, 'recipes', recipeId));
    if (!snap.exists()) return null;
    return mapRecipeDocSnapshot(snap);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listUserRecipeImages(
  ownerId: string,
  targetImageIds?: string[]
): Promise<Record<string, RecipeImageRecord>> {
  const path = 'recipeImages';
  try {
    if (targetImageIds && targetImageIds.length > 0) {
      const uniqueIds = Array.from(
        new Set(
          targetImageIds
            .map((id) => id.trim())
            .filter((id) => ID_PATTERN.test(id))
        )
      ).slice(0, MAX_RECIPE_PAGE_SIZE);

      if (uniqueIds.length === 0) {
        return {};
      }

      const snapshots = await Promise.all(
        uniqueIds.map((imageId) => getDoc(doc(db, path, imageId)))
      );
      const map: Record<string, RecipeImageRecord> = {};
      for (const docSnap of snapshots) {
        if (!docSnap.exists()) continue;
        const data = docSnap.data() as Omit<RecipeImageRecord, 'createdAt' | 'updatedAt'>;
        if (data.ownerId === ownerId && !map[data.recipeId]) {
          map[data.recipeId] = {
            ...data,
            id: docSnap.id,
          };
        }
      }
      return map;
    }

    const map: Record<string, RecipeImageRecord> = {};
    let cursor: QueryDocumentSnapshot<DocumentData> | null = null;

    for (let pageIndex = 0; pageIndex < MAX_IMAGE_PAGES; pageIndex++) {
      const q: Query<DocumentData> = query(
        collection(db, path),
        where('ownerId', '==', ownerId),
        orderBy('updatedAt', 'desc'),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(IMAGE_PAGE_SIZE)
      );
      const snapshot: QuerySnapshot<DocumentData> = await getDocs(q);
      if (snapshot.docs.length === 0) break;

      for (const docSnap of snapshot.docs) {
        const data = docSnap.data() as Omit<RecipeImageRecord, 'createdAt' | 'updatedAt'>;
        if (!map[data.recipeId]) {
          map[data.recipeId] = {
            ...data,
            id: docSnap.id,
          };
        }
      }

      if (snapshot.docs.length < IMAGE_PAGE_SIZE) break;
      cursor = snapshot.docs[snapshot.docs.length - 1] ?? null;
    }

    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function prepareRecipeImagePayload(
  image: Omit<RecipeImageRecord, 'ownerId' | 'createdAt' | 'updatedAt'>,
  ownerId: string
) {
  const imageId = ID_PATTERN.test(image.id) ? image.id.slice(0, 128) : sanitizeId(image.id);
  const recipeId = ID_PATTERN.test(image.recipeId)
    ? image.recipeId.slice(0, 128)
    : sanitizeId(image.recipeId);

  return {
    id: imageId,
    recipeId,
    ownerId,
    dataUrl: image.dataUrl,
    mimeType: image.mimeType,
    width: Math.min(2048, Math.max(64, Math.round(image.width))),
    height: Math.min(2048, Math.max(64, Math.round(image.height))),
    byteSize: Math.min(360000, Math.max(24, Math.round(image.byteSize))),
    provider: clampString(image.provider, 80),
    model: clampString(image.model, 80),
    prompt: clampString(image.prompt, 2000),
    altText: clampString(image.altText, 300),
    fingerprint: clampString(image.fingerprint, 64),
    ...(image.cameraAngle ? { cameraAngle: image.cameraAngle } : {}),
    ...(image.lensSpec ? { lensSpec: clampString(image.lensSpec, 120) } : {}),
  };
}

export async function saveUserRecipeImage(
  image: Omit<RecipeImageRecord, 'ownerId' | 'createdAt' | 'updatedAt'>,
  ownerId: string
): Promise<RecipeImageRecord | null> {
  // Enforce safe single-document Firestore budget (~350 KB binary -> ~480k base64 chars)
  if (image.dataUrl.length > 480000 || image.byteSize > 360000) {
    return null;
  }

  const payload = prepareRecipeImagePayload(image, ownerId);
  const path = `recipeImages/${payload.id}`;
  const docRef = doc(db, 'recipeImages', payload.id);

  try {
    await setDoc(docRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteRecipeImagesForRecipe(
  recipeId: string,
  ownerId: string,
  keepImageId?: string | null
): Promise<void> {
  try {
    const q = query(
      collection(db, 'recipeImages'),
      where('ownerId', '==', ownerId),
      where('recipeId', '==', recipeId),
      limit(10)
    );
    const snapshot = await getDocs(q);
    await Promise.all(
      snapshot.docs
        .filter((d) => !keepImageId || d.id !== keepImageId)
        .map((d) => deleteDoc(doc(db, 'recipeImages', d.id)))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `recipeImages/${recipeId}`);
  }
}

export async function saveUserRecipe(
  recipe: StructuredRecipe,
  ownerId: string,
  isExisting = false,
  pendingImageRecord?: Omit<RecipeImageRecord, 'ownerId' | 'createdAt' | 'updatedAt'> | null,
  options?: { skipStaleImageCheck?: boolean }
): Promise<StructuredRecipe> {
  const rawPayload = prepareRecipePayload(recipe, ownerId);
  const matchingPendingImage =
    pendingImageRecord && pendingImageRecord.recipeId === rawPayload.id
      ? pendingImageRecord
      : null;
  const imageFitsBudget =
    matchingPendingImage !== null &&
    matchingPendingImage.dataUrl.length <= 480000 &&
    matchingPendingImage.byteSize <= 360000;
  const shouldDowngradeImageMeta =
    rawPayload.imageMetadata?.source === 'ai_generated' &&
    ((matchingPendingImage !== null && !imageFitsBudget) ||
      (!isExisting && matchingPendingImage === null));

  const payload = shouldDowngradeImageMeta && rawPayload.imageMetadata
    ? {
        ...rawPayload,
        imageMetadata: {
          ...rawPayload.imageMetadata,
          imageId: null,
          source: 'curated_reference' as const,
        },
      }
    : rawPayload;

  const docRef = doc(db, 'recipes', payload.id);
  const path = `recipes/${payload.id}`;

  try {
    const recipeUpdateFields = {
      title: payload.title,
      description: payload.description,
      cuisine: payload.cuisine,
      servings: payload.servings,
      prepTimeMinutes: payload.prepTimeMinutes,
      cookTimeMinutes: payload.cookTimeMinutes,
      language: payload.language,
      ...(payload.originalTranscript === '' ? { originalTranscript: '' } : {}),
      correctedTranscript: payload.correctedTranscript,
      imageKey: payload.imageKey,
      ...(payload.imageMetadata ? { imageMetadata: payload.imageMetadata } : {}),
      ingredients: payload.ingredients,
      steps: payload.steps,
      aiSuggestions: payload.aiSuggestions,
      uncertainties: payload.uncertainties,
      updatedAt: serverTimestamp(),
    };

    if (matchingPendingImage && imageFitsBudget) {
      const imagePayload = prepareRecipeImagePayload(matchingPendingImage, ownerId);
      const imageRef = doc(db, 'recipeImages', imagePayload.id);
      let staleDocs: QueryDocumentSnapshot<DocumentData>[] = [];
      if (!options?.skipStaleImageCheck) {
        const existingImagesQuery = query(
          collection(db, 'recipeImages'),
          where('ownerId', '==', ownerId),
          where('recipeId', '==', payload.id),
          limit(10)
        );
        const existingImagesSnap = await getDocs(existingImagesQuery);
        staleDocs = existingImagesSnap.docs;
      }

      // Atomically commit recipe write, new image doc, and any stale image cleanup together
      const batch = writeBatch(db);
      if (isExisting) {
        batch.update(docRef, recipeUpdateFields);
      } else {
        batch.set(docRef, {
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(imageRef, {
        ...imagePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      for (const staleDoc of staleDocs) {
        if (staleDoc.id !== imagePayload.id) {
          batch.delete(doc(db, 'recipeImages', staleDoc.id));
        }
      }
      await batch.commit();
    } else if (isExisting) {
      await updateDoc(docRef, recipeUpdateFields);
    } else {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      ...recipe,
      ...payload,
      updatedAt: new Date().toISOString(),
      createdAt: recipe.createdAt ?? new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, isExisting ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteUserRecipe(
  recipeId: string,
  ownerId?: string,
  options?: { skipImageLookup?: boolean }
): Promise<void> {
  const path = `recipes/${recipeId}`;
  try {
    if (!ownerId || options?.skipImageLookup) {
      await deleteDoc(doc(db, 'recipes', recipeId));
      return;
    }

    // Commit recipe doc and owned image metadata deletions atomically so a failed
    // recipe delete can never leave the recipe intact without its images.
    const batch = writeBatch(db);
    const q = query(
      collection(db, 'recipeImages'),
      where('ownerId', '==', ownerId),
      where('recipeId', '==', recipeId),
      limit(25)
    );
    const snapshot = await getDocs(q);
    for (const imgDoc of snapshot.docs) {
      batch.delete(doc(db, 'recipeImages', imgDoc.id));
    }
    batch.delete(doc(db, 'recipes', recipeId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export { DEFAULT_PREFERENCES };

export interface LoadedUserPreferencesResult {
  preferences: UserPreferences;
  exists: boolean;
}

export async function loadUserPreferences(
  ownerId: string
): Promise<LoadedUserPreferencesResult> {
  const path = `users/${ownerId}/preferences/settings`;
  try {
    const snap = await getDoc(doc(db, 'users', ownerId, 'preferences', 'settings'));
    if (!snap.exists()) {
      return {
        preferences: { ownerId, ...DEFAULT_PREFERENCES },
        exists: false,
      };
    }
    const data = snap.data();
    return {
      preferences: {
        ownerId,
        preferredLanguage: data.preferredLanguage ?? 'hinglish',
        unitSystem: data.unitSystem ?? 'both',
        defaultServings: data.defaultServings ?? 4,
        katoriMl: data.katoriMl ?? 150,
        storeTranscriptHistory: data.storeTranscriptHistory ?? true,
        reducedMotion: data.reducedMotion ?? false,
      },
      exists: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserPreferences(
  ownerId: string,
  prefs: Omit<UserPreferences, 'ownerId' | 'updatedAt'>,
  knownExists: boolean | null = null
): Promise<UserPreferences> {
  const path = `users/${ownerId}/preferences/settings`;
  const docRef = doc(db, 'users', ownerId, 'preferences', 'settings');
  const clamped = {
    ownerId,
    preferredLanguage: prefs.preferredLanguage,
    unitSystem: prefs.unitSystem,
    defaultServings: Math.min(24, Math.max(1, Math.round(prefs.defaultServings))),
    katoriMl: Math.min(400, Math.max(60, Math.round(prefs.katoriMl))),
    storeTranscriptHistory: Boolean(prefs.storeTranscriptHistory),
    reducedMotion: Boolean(prefs.reducedMotion),
  };

  try {
    const docExists =
      knownExists !== null ? knownExists : (await getDoc(docRef)).exists();
    if (docExists) {
      await updateDoc(docRef, {
        preferredLanguage: clamped.preferredLanguage,
        unitSystem: clamped.unitSystem,
        defaultServings: clamped.defaultServings,
        katoriMl: clamped.katoriMl,
        storeTranscriptHistory: clamped.storeTranscriptHistory,
        reducedMotion: clamped.reducedMotion,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...clamped,
        updatedAt: serverTimestamp(),
      });
    }
    return { ...clamped, updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
