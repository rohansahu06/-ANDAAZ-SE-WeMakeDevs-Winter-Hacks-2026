import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecipeImageRecord, StructuredRecipe } from '../src/types/recipe';

const fsMock = vi.hoisted(() => {
  const batchOps: Array<{ type: 'set' | 'update' | 'delete'; ref: { path: string }; data?: Record<string, unknown> }> = [];
  const batchCommit = vi.fn(async () => undefined);
  const makeBatch = () => ({
    set: vi.fn((ref: { path: string }, data: Record<string, unknown>) => {
      batchOps.push({ type: 'set', ref, data });
    }),
    update: vi.fn((ref: { path: string }, data: Record<string, unknown>) => {
      batchOps.push({ type: 'update', ref, data });
    }),
    delete: vi.fn((ref: { path: string }) => {
      batchOps.push({ type: 'delete', ref });
    }),
    commit: batchCommit,
  });

  return {
    batchOps,
    batchCommit,
    collection: vi.fn((_db: unknown, name: string) => ({ kind: 'collection', path: name })),
    doc: vi.fn((_db: unknown, ...segments: string[]) => ({
      kind: 'doc',
      id: segments[segments.length - 1],
      path: segments.join('/'),
    })),
    query: vi.fn((col: { path: string }, ...constraints: unknown[]) => ({
      kind: 'query',
      path: col.path,
      constraints,
    })),
    where: vi.fn((field: string, op: string, value: unknown) => ({ kind: 'where', field, op, value })),
    orderBy: vi.fn((field: string, dir: string) => ({ kind: 'orderBy', field, dir })),
    limit: vi.fn((n: number) => ({ kind: 'limit', n })),
    startAfter: vi.fn((cursor: unknown) => ({ kind: 'startAfter', cursor })),
    serverTimestamp: vi.fn(() => ({ __type: 'serverTimestamp' })),
    getDoc: vi.fn(),
    getDocs: vi.fn(),
    setDoc: vi.fn(async (_ref: { path: string }, _data: Record<string, unknown>) => undefined),
    updateDoc: vi.fn(async (_ref: { path: string }, _data: Record<string, unknown>) => undefined),
    deleteDoc: vi.fn(async (_ref: { path: string }) => undefined),
    writeBatch: vi.fn(() => makeBatch()),
  };
});

vi.mock('firebase/firestore', () => ({
  collection: fsMock.collection,
  deleteDoc: fsMock.deleteDoc,
  doc: fsMock.doc,
  getDoc: fsMock.getDoc,
  getDocs: fsMock.getDocs,
  limit: fsMock.limit,
  orderBy: fsMock.orderBy,
  query: fsMock.query,
  serverTimestamp: fsMock.serverTimestamp,
  setDoc: fsMock.setDoc,
  startAfter: fsMock.startAfter,
  updateDoc: fsMock.updateDoc,
  where: fsMock.where,
  writeBatch: fsMock.writeBatch,
}));

vi.mock('../src/lib/firestoreClient', () => ({
  db: { __fakeDb: true },
}));

vi.mock('../src/lib/firebase', () => ({
  OperationType: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write',
  },
  handleFirestoreError: (err: unknown, op: string, path: string) => {
    const message = err instanceof Error ? err.message : String(err);
    throw new Error(`[${op}:${path}] ${message}`);
  },
}));

import {
  deleteRecipeImagesForRecipe,
  deleteUserRecipe,
  getUserRecipe,
  listUserRecipeImages,
  listUserRecipesPage,
  loadUserPreferences,
  saveUserPreferences,
  saveUserRecipe,
  saveUserRecipeImage,
} from '../src/services/recipeRepository';

function makeBaseRecipe(overrides: Partial<StructuredRecipe> = {}): StructuredRecipe {
  return {
    id: 'rec_integrity_1',
    ownerId: 'uid_alice',
    title: 'Dal Tadka\u0000\u0007',
    description: 'Homestyle yellow dal',
    cuisine: 'North Indian',
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 25,
    language: 'hinglish',
    originalTranscript: 'Ek katori dal aur thoda sa namak',
    correctedTranscript: 'Ek katori dal aur thoda sa namak',
    imageKey: 'dish_dal_tadka',
    ingredients: [
      {
        id: 'ing/1!',
        name: 'Toor Dal',
        spokenName: 'dal',
        quantity: 1,
        unit: 'katori',
        gramsEstimate: 132,
        gramsRangeMin: 114,
        gramsRangeMax: 150,
        isLiquid: false,
        provenance: 'estimated',
        originalExpression: 'ek katori dal',
        confidence: 'medium',
        needsClarification: true,
        clarificationQuestion: 'Confirm katori size',
        preparationState: 'washed',
        scalable: true,
        userNote: '',
      },
    ],
    steps: [
      {
        stepNumber: 9,
        instruction: 'Cook dal',
        durationMinutes: 20,
        heatLevel: 'medium',
        tip: null,
      },
    ],
    aiSuggestions: ['Serve with jeera rice'],
    uncertainties: ['thoda sa namak'],
    ...overrides,
  };
}

function makeImageRecord(
  overrides: Partial<Omit<RecipeImageRecord, 'ownerId' | 'createdAt' | 'updatedAt'>> = {}
): Omit<RecipeImageRecord, 'ownerId' | 'createdAt' | 'updatedAt'> {
  return {
    id: 'img_new_1',
    recipeId: 'rec_integrity_1',
    dataUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=',
    mimeType: 'image/webp',
    width: 1024,
    height: 768,
    byteSize: 2048,
    provider: 'google-gemini-interactions',
    model: 'gemini-3.1-flash-lite-image',
    prompt: 'Studio dal tadka',
    altText: 'Dal Tadka',
    fingerprint: 'fp_dal_1',
    cameraAngle: '45-degree',
    lensSpec: '50mm f/2.8',
    ...overrides,
  };
}

describe('Recipe Repository Data Integrity & Firestore Boundary Suite', () => {
  beforeEach(() => {
    fsMock.batchOps.length = 0;
    vi.clearAllMocks();
  });

  it('sanitizes corrupt numeric, enum, boolean, control-char, and imageKey fields before writing', async () => {
    const dirtyRecipe = makeBaseRecipe({
      id: 'bad/id with spaces',
      imageKey: 'nonexistent_key' as StructuredRecipe['imageKey'],
      servings: 999,
      prepTimeMinutes: -5,
      cookTimeMinutes: 5000,
      ingredients: [
        {
          id: 'bad ing!#',
          name: 'Namak\u0000',
          spokenName: 'namak',
          quantity: Number.NaN,
          unit: 'g',
          gramsEstimate: Number.POSITIVE_INFINITY,
          gramsRangeMin: -10,
          gramsRangeMax: 9999999,
          isLiquid: 0 as unknown as boolean,
          provenance: 'invented' as StructuredRecipe['ingredients'][number]['provenance'],
          originalExpression: 'bad\u0007expr',
          confidence: 'extreme' as StructuredRecipe['ingredients'][number]['confidence'],
          needsClarification: 1 as unknown as boolean,
          clarificationQuestion: null,
          preparationState: 'raw',
          scalable: 0 as unknown as boolean,
          userNote: 'note\u0008',
        },
      ],
      steps: [
        {
          stepNumber: 42,
          instruction: 'Simmer',
          durationMinutes: Number.NaN,
          heatLevel: 'simmer',
          tip: 'Watch heat',
        },
      ],
    });

    const saved = await saveUserRecipe(dirtyRecipe, 'uid_alice', false);
    expect(fsMock.setDoc).toHaveBeenCalledTimes(1);
    const written = fsMock.setDoc.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(written.id).toBe('bad_id_with_spaces');
    expect(written.title).toBe('Dal Tadka');
    expect(written.imageKey).toBe('indian_spices_ingredients');
    expect(written.servings).toBe(100);
    expect(written.prepTimeMinutes).toBe(0);
    expect(written.cookTimeMinutes).toBe(1440);

    const ing = (written.ingredients as Array<Record<string, unknown>>)[0];
    expect(ing.id).toBe('bad_ing__');
    expect(ing.name).toBe('Namak');
    expect(ing.quantity).toBeNull();
    expect(ing.gramsEstimate).toBeNull();
    expect(ing.gramsRangeMin).toBeNull();
    expect(ing.gramsRangeMax).toBe(500000);
    expect(ing.provenance).toBe('unknown');
    expect(ing.confidence).toBe('low');
    expect(ing.isLiquid).toBe(false);
    expect(ing.needsClarification).toBe(true);
    expect(ing.scalable).toBe(false);

    const step = (written.steps as Array<Record<string, unknown>>)[0];
    expect(step.stepNumber).toBe(1);
    expect(step.durationMinutes).toBeNull();
    expect(saved.ownerId).toBe('uid_alice');
  });

  it('enforces image payload budget guards and downgrades ai_generated metadata when over budget or missing', async () => {
    const oversized = makeImageRecord({ dataUrl: 'x'.repeat(480001) });
    expect(await saveUserRecipeImage(oversized, 'uid_alice')).toBeNull();
    expect(fsMock.setDoc).not.toHaveBeenCalled();

    const oversizedBytes = makeImageRecord({ byteSize: 360001 });
    expect(await saveUserRecipeImage(oversizedBytes, 'uid_alice')).toBeNull();

    const recipeWithAiMeta = makeBaseRecipe({
      imageMetadata: {
        imageId: 'img_new_1',
        status: 'ready',
        source: 'ai_generated',
        provider: 'google-gemini-interactions',
        model: 'gemini-3.1-flash-lite-image',
        prompt: 'p',
        altText: 'Dal',
        fingerprint: 'fp',
      },
    });

    const savedDowngraded = await saveUserRecipe(recipeWithAiMeta, 'uid_alice', false, oversized);
    expect(savedDowngraded.imageMetadata?.source).toBe('curated_reference');
    expect(savedDowngraded.imageMetadata?.imageId).toBeNull();

    // New recipe claiming ai_generated without a pending image record also downgrades cleanly
    const savedNoImage = await saveUserRecipe(recipeWithAiMeta, 'uid_alice', false, null);
    expect(savedNoImage.imageMetadata?.source).toBe('curated_reference');
    expect(savedNoImage.imageMetadata?.imageId).toBeNull();
  });

  it('commits recipe, image, and stale image cleanup atomically via writeBatch', async () => {
    fsMock.getDocs.mockResolvedValueOnce({
      docs: [{ id: 'img_stale_old' }, { id: 'img_new_1' }],
    });

    const recipe = makeBaseRecipe({
      imageMetadata: {
        imageId: 'img_new_1',
        status: 'ready',
        source: 'ai_generated',
        provider: 'google-gemini-interactions',
        model: 'gemini-3.1-flash-lite-image',
        prompt: 'p',
        altText: 'Dal',
        fingerprint: 'fp',
      },
    });

    await saveUserRecipe(recipe, 'uid_alice', true, makeImageRecord());
    expect(fsMock.writeBatch).toHaveBeenCalledTimes(1);
    expect(fsMock.batchCommit).toHaveBeenCalledTimes(1);
    expect(fsMock.batchOps.map((op) => `${op.type}:${op.ref.path}`)).toEqual([
      'update:recipes/rec_integrity_1',
      'set:recipeImages/img_new_1',
      'delete:recipeImages/img_stale_old',
    ]);

    // skipStaleImageCheck skips getDocs query entirely
    fsMock.batchOps.length = 0;
    fsMock.getDocs.mockClear();
    await saveUserRecipe(recipe, 'uid_alice', false, makeImageRecord(), {
      skipStaleImageCheck: true,
    });
    expect(fsMock.getDocs).not.toHaveBeenCalled();
    expect(fsMock.batchOps.map((op) => `${op.type}:${op.ref.path}`)).toEqual([
      'set:recipes/rec_integrity_1',
      'set:recipeImages/img_new_1',
    ]);
  });

  it('deletes recipe and owned images atomically and propagates batch commit failures', async () => {
    fsMock.getDocs.mockResolvedValueOnce({
      docs: [{ id: 'img_a' }, { id: 'img_b' }],
    });

    await deleteUserRecipe('rec_integrity_1', 'uid_alice');
    expect(fsMock.batchOps.map((op) => `${op.type}:${op.ref.path}`)).toEqual([
      'delete:recipeImages/img_a',
      'delete:recipeImages/img_b',
      'delete:recipes/rec_integrity_1',
    ]);

    // Failure during commit wraps via handleFirestoreError
    fsMock.getDocs.mockResolvedValueOnce({ docs: [{ id: 'img_c' }] });
    fsMock.batchCommit.mockRejectedValueOnce(new Error('network unavailable'));
    await expect(deleteUserRecipe('rec_integrity_1', 'uid_alice')).rejects.toThrow(
      '[delete:recipes/rec_integrity_1] network unavailable'
    );

    // skipImageLookup bypasses query and calls deleteDoc directly
    await deleteUserRecipe('rec_integrity_1', 'uid_alice', { skipImageLookup: true });
    expect(fsMock.deleteDoc).toHaveBeenCalledTimes(1);
  });

  it('handles deleteRecipeImagesForRecipe keeping specified image id', async () => {
    fsMock.getDocs.mockResolvedValueOnce({
      docs: [{ id: 'img_keep' }, { id: 'img_drop_1' }, { id: 'img_drop_2' }],
    });

    await deleteRecipeImagesForRecipe('rec_integrity_1', 'uid_alice', 'img_keep');
    expect(fsMock.deleteDoc).toHaveBeenCalledTimes(2);
    expect(fsMock.deleteDoc.mock.calls.map((c) => c[0].path)).toEqual([
      'recipeImages/img_drop_1',
      'recipeImages/img_drop_2',
    ]);
  });

  it('paginates listUserRecipesPage using pageSize + 1 lookahead and maps timestamps', async () => {
    const fakeDate = new Date('2026-12-18T12:00:00.000Z');
    const makeDocSnap = (id: string) => ({
      id,
      data: () => ({
        title: `Recipe ${id}`,
        ownerId: 'uid_alice',
        createdAt: { toDate: () => fakeDate },
        updatedAt: { toDate: () => fakeDate },
      }),
    });

    fsMock.getDocs.mockResolvedValueOnce({
      docs: [makeDocSnap('r1'), makeDocSnap('r2'), makeDocSnap('r3')],
    });
    const page1 = await listUserRecipesPage('uid_alice', { pageSize: 2 });
    expect(page1.recipes).toHaveLength(2);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextCursor?.id).toBe('r2');
    expect(page1.recipes[0].createdAt).toBe('2026-12-18T12:00:00.000Z');

    fsMock.getDocs.mockResolvedValueOnce({ docs: [] });
    const empty = await listUserRecipesPage('uid_alice', { pageSize: 2, cursor: page1.nextCursor });
    expect(empty).toEqual({ recipes: [], nextCursor: null, hasMore: false });
  });

  it('enforces cross-user ownerId guard and invalid-ID filtering in listUserRecipeImages', async () => {
    expect(await listUserRecipeImages('uid_alice', ['bad/id', '   '])).toEqual({});
    expect(fsMock.getDoc).not.toHaveBeenCalled();

    fsMock.getDoc
      .mockResolvedValueOnce({
        exists: () => true,
        id: 'img_alice',
        data: () => ({ ownerId: 'uid_alice', recipeId: 'rec_1', dataUrl: 'a' }),
      })
      .mockResolvedValueOnce({
        exists: () => true,
        id: 'img_bob',
        data: () => ({ ownerId: 'uid_bob', recipeId: 'rec_2', dataUrl: 'b' }),
      })
      .mockResolvedValueOnce({
        exists: () => false,
        id: 'img_missing',
        data: () => undefined,
      });

    const map = await listUserRecipeImages('uid_alice', ['img_alice', 'img_bob', 'img_missing', 'img_alice']);
    expect(fsMock.getDoc).toHaveBeenCalledTimes(3); // deduplicated img_alice
    expect(Object.keys(map)).toEqual(['rec_1']);
    expect(map.rec_1.id).toBe('img_alice');

    // Full paginated fallback
    fsMock.getDocs.mockResolvedValueOnce({
      docs: [
        { id: 'img_p1', data: () => ({ ownerId: 'uid_alice', recipeId: 'rec_p1', dataUrl: 'p' }) },
      ],
    });
    const fullMap = await listUserRecipeImages('uid_alice');
    expect(fullMap.rec_p1.id).toBe('img_p1');
  });

  it('handles getUserRecipe missing doc and Firestore error wrapping', async () => {
    fsMock.getDoc.mockResolvedValueOnce({ exists: () => false });
    expect(await getUserRecipe('missing')).toBeNull();

    fsMock.getDoc.mockRejectedValueOnce(new Error('permission-denied'));
    await expect(getUserRecipe('rec_denied')).rejects.toThrow('[get:recipes/rec_denied] permission-denied');
  });

  it('loads default preferences when absent and clamps/branches saveUserPreferences create vs update', async () => {
    fsMock.getDoc.mockResolvedValueOnce({ exists: () => false });
    const loadedMissing = await loadUserPreferences('uid_alice');
    expect(loadedMissing.exists).toBe(false);
    expect(loadedMissing.preferences.ownerId).toBe('uid_alice');
    expect(loadedMissing.preferences.katoriMl).toBe(150);

    fsMock.getDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ katoriMl: 180, storeTranscriptHistory: false }),
    });
    const loadedExisting = await loadUserPreferences('uid_alice');
    expect(loadedExisting.exists).toBe(true);
    expect(loadedExisting.preferences.katoriMl).toBe(180);
    expect(loadedExisting.preferences.storeTranscriptHistory).toBe(false);
    expect(loadedExisting.preferences.defaultServings).toBe(4);

    // knownExists=false triggers setDoc with clamped values
    const created = await saveUserPreferences(
      'uid_alice',
      {
        preferredLanguage: 'hi',
        unitSystem: 'metric',
        defaultServings: 99,
        katoriMl: 10,
        storeTranscriptHistory: false,
        reducedMotion: true,
      },
      false
    );
    expect(fsMock.setDoc).toHaveBeenCalledTimes(1);
    expect(created.defaultServings).toBe(24);
    expect(created.katoriMl).toBe(60);

    // knownExists=true triggers updateDoc with clamped max
    const updated = await saveUserPreferences(
      'uid_alice',
      {
        preferredLanguage: 'en',
        unitSystem: 'household',
        defaultServings: 0,
        katoriMl: 900,
        storeTranscriptHistory: true,
        reducedMotion: false,
      },
      true
    );
    expect(fsMock.updateDoc).toHaveBeenCalledTimes(1);
    expect(updated.defaultServings).toBe(1);
    expect(updated.katoriMl).toBe(400);
  });
});
