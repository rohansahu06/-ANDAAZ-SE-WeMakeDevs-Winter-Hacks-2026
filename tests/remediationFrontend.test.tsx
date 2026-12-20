// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyUserMeasurementConfirmation,
  resolveIngredientMeasurement,
} from '../src/domain/measurements';
import { useVoiceRecorder } from '../src/hooks/useVoiceRecorder';
import type { RecipeImageRecord, StructuredRecipe, UserPreferences } from '../src/types/recipe';

const firestoreMocks = vi.hoisted(() => ({
  getDocs: vi.fn(),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  deleteDoc: vi.fn(),
  writeBatch: vi.fn(),
  query: vi.fn((...args: unknown[]) => ({ type: 'query', args })),
  collection: vi.fn((_db: unknown, name: string) => ({ type: 'collection', name })),
  doc: vi.fn((_db: unknown, col: string, id: string) => ({ type: 'doc', col, id })),
  where: vi.fn((field: string, op: string, val: unknown) => ({ type: 'where', field, op, val })),
  orderBy: vi.fn((field: string, dir: string) => ({ type: 'orderBy', field, dir })),
  startAfter: vi.fn((cursor: unknown) => ({ type: 'startAfter', cursor })),
  limit: vi.fn((n: number) => ({ type: 'limit', n })),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
}));

vi.mock('firebase/firestore', () => ({
  collection: firestoreMocks.collection,
  deleteDoc: firestoreMocks.deleteDoc,
  doc: firestoreMocks.doc,
  getDoc: firestoreMocks.getDoc,
  getDocs: firestoreMocks.getDocs,
  limit: firestoreMocks.limit,
  orderBy: firestoreMocks.orderBy,
  query: firestoreMocks.query,
  serverTimestamp: firestoreMocks.serverTimestamp,
  setDoc: firestoreMocks.setDoc,
  startAfter: firestoreMocks.startAfter,
  updateDoc: firestoreMocks.updateDoc,
  where: firestoreMocks.where,
  writeBatch: firestoreMocks.writeBatch,
}));

vi.mock('../src/lib/firestoreClient', () => ({
  db: { __mock: true },
}));

vi.mock('../src/lib/firebase', () => ({
  app: {},
  auth: { currentUser: null },
  googleProvider: {},
  OperationType: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write',
  },
  handleFirestoreError: (err: unknown) => {
    throw err instanceof Error ? err : new Error(String(err));
  },
}));

import {
  deleteUserRecipe,
  listUserRecipesPage,
  saveUserRecipe,
} from '../src/services/recipeRepository';

const BASE_RECIPE: StructuredRecipe = {
  id: 'rec_repo_1',
  ownerId: 'uid_owner',
  title: 'Aloo Gobhi',
  description: 'Dry spiced cauliflower and potato.',
  cuisine: 'North Indian',
  servings: 4,
  prepTimeMinutes: 10,
  cookTimeMinutes: 20,
  language: 'hinglish',
  originalTranscript: 'Do aloo aur swaad anusar namak.',
  correctedTranscript: 'Do aloo aur swaad anusar namak (edited).',
  imageKey: 'indian_spices_ingredients',
  imageMetadata: {
    imageId: 'img_new_1',
    status: 'ready',
    source: 'ai_generated',
    provider: 'google-gemini-interactions',
    model: 'gemini-3.1-flash-lite-image',
    prompt: 'Overhead shot',
    altText: 'Aloo Gobhi',
    fingerprint: 'fp_1',
  },
  ingredients: [
    {
      id: 'ing_1',
      name: 'Potato',
      spokenName: 'aloo',
      quantity: 2,
      unit: 'piece',
      gramsEstimate: 240,
      gramsRangeMin: 200,
      gramsRangeMax: 280,
      isLiquid: false,
      provenance: 'estimated',
      originalExpression: 'do aloo',
      confidence: 'medium',
      needsClarification: false,
      clarificationQuestion: null,
      preparationState: 'cubed',
      scalable: true,
      userNote: '',
    },
  ],
  steps: [
    {
      stepNumber: 1,
      instruction: 'Cook aloo and gobhi until tender.',
      durationMinutes: 15,
      heatLevel: 'medium',
      tip: null,
    },
  ],
  aiSuggestions: [],
  uncertainties: [],
};

describe('Measurement Confirmation Validation Regression Tests', () => {
  it('keeps NaN, Infinity, -Infinity, zero, and negative quantities as unknown instead of user_confirmed/high', () => {
    const base = resolveIngredientMeasurement({
      id: 'salt_1',
      name: 'Salt',
      spokenName: 'namak',
      quantity: null,
      unit: 'unknown',
      originalExpression: 'swaad anusar namak',
      preparationState: 'unspecified',
      explicitlySpoken: false,
      katoriMl: 150,
    });

    for (const badQty of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -2]) {
      const updated = applyUserMeasurementConfirmation(base, {
        quantity: badQty,
        unit: 'tsp',
        katoriMl: 150,
      });
      expect(updated.provenance).toBe('unknown');
      expect(updated.confidence).toBe('low');
      expect(updated.quantity).toBeNull();
      expect(updated.gramsEstimate).toBeNull();
      expect(updated.scalable).toBe(false);
    }

    const valid = applyUserMeasurementConfirmation(base, {
      quantity: 0.5,
      unit: 'tsp',
      katoriMl: 150,
    });
    expect(valid.provenance).toBe('user_confirmed');
    expect(valid.confidence).toBe('high');
    expect(valid.quantity).toBe(0.5);
  });
});

describe('Direct recipeRepository Batching & Pagination Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('orders recipes by updatedAt desc and paginates with startAfter cursor including empty pages', async () => {
    const makeSnap = (id: string, title: string, iso: string) => ({
      id,
      data: () => ({
        ...BASE_RECIPE,
        id,
        title,
        createdAt: { toDate: () => new Date(iso) },
        updatedAt: { toDate: () => new Date(iso) },
      }),
    });

    const snap1 = makeSnap('r1', 'First', '2026-12-10T10:00:00.000Z');
    const snap2 = makeSnap('r2', 'Second', '2026-12-09T10:00:00.000Z');
    const snap3 = makeSnap('r3', 'Third', '2026-12-08T10:00:00.000Z');

    firestoreMocks.getDocs.mockResolvedValueOnce({ docs: [snap1, snap2, snap3] });
    const page1 = await listUserRecipesPage('uid_owner', { pageSize: 2 });

    expect(firestoreMocks.orderBy).toHaveBeenCalledWith('updatedAt', 'desc');
    expect(firestoreMocks.limit).toHaveBeenCalledWith(3);
    expect(page1.recipes.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextCursor).toBe(snap2);

    firestoreMocks.getDocs.mockResolvedValueOnce({ docs: [snap3] });
    const page2 = await listUserRecipesPage('uid_owner', { pageSize: 2, cursor: page1.nextCursor });
    expect(firestoreMocks.startAfter).toHaveBeenCalledWith(snap2);
    expect(page2.recipes.map((r) => r.id)).toEqual(['r3']);
    expect(page2.hasMore).toBe(false);
    expect(page2.nextCursor).toBeNull();

    firestoreMocks.getDocs.mockResolvedValueOnce({ docs: [] });
    const emptyPage = await listUserRecipesPage('uid_owner', { pageSize: 2 });
    expect(emptyPage).toEqual({ recipes: [], nextCursor: null, hasMore: false });
  });

  it('commits recipe save, new image write, and stale image deletes in a single atomic writeBatch', async () => {
    const ops: Array<{ type: string; id: string }> = [];
    const batch = {
      set: vi.fn((ref: { id: string }) => ops.push({ type: 'set', id: ref.id })),
      update: vi.fn((ref: { id: string }) => ops.push({ type: 'update', id: ref.id })),
      delete: vi.fn((ref: { id: string }) => ops.push({ type: 'delete', id: ref.id })),
      commit: vi.fn(async () => undefined),
    };
    firestoreMocks.writeBatch.mockReturnValueOnce(batch);
    firestoreMocks.getDocs.mockResolvedValueOnce({
      docs: [{ id: 'img_stale_old' }, { id: 'img_new_1' }],
    });

    const pendingImg: Omit<RecipeImageRecord, 'ownerId' | 'createdAt' | 'updatedAt'> = {
      id: 'img_new_1',
      recipeId: 'rec_repo_1',
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      mimeType: 'image/png',
      width: 128,
      height: 128,
      byteSize: 68,
      provider: 'google-gemini-interactions',
      model: 'gemini-3.1-flash-lite-image',
      prompt: 'Overhead shot',
      altText: 'Aloo Gobhi',
      fingerprint: 'fp_1',
    };

    await saveUserRecipe(BASE_RECIPE, 'uid_owner', false, pendingImg);

    expect(firestoreMocks.writeBatch).toHaveBeenCalledTimes(1);
    expect(batch.commit).toHaveBeenCalledTimes(1);
    expect(ops).toEqual([
      { type: 'set', id: 'rec_repo_1' },
      { type: 'set', id: 'img_new_1' },
      { type: 'delete', id: 'img_stale_old' },
    ]);
  });

  it('includes originalTranscript: "" when updating an existing recipe with privacy redaction enabled', async () => {
    firestoreMocks.updateDoc.mockResolvedValueOnce(undefined);
    await saveUserRecipe(
      { ...BASE_RECIPE, originalTranscript: '', correctedTranscript: '' },
      'uid_owner',
      true
    );
    expect(firestoreMocks.updateDoc).toHaveBeenCalledTimes(1);
    const updatePayload = firestoreMocks.updateDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(updatePayload.originalTranscript).toBe('');
    expect(updatePayload.correctedTranscript).toBe('');
  });

  it('commits image deletions and recipe deletion atomically so a failed batch never orphans images first', async () => {
    const ops: Array<{ type: string; id: string }> = [];
    const batch = {
      set: vi.fn(),
      update: vi.fn(),
      delete: vi.fn((ref: { col: string; id: string }) => ops.push({ type: ref.col, id: ref.id })),
      commit: vi.fn(async () => {
        throw new Error('Batch failed');
      }),
    };
    firestoreMocks.writeBatch.mockReturnValueOnce(batch);
    firestoreMocks.getDocs.mockResolvedValueOnce({
      docs: [{ id: 'img_1' }, { id: 'img_2' }],
    });

    await expect(deleteUserRecipe('rec_repo_1', 'uid_owner')).rejects.toThrow('Batch failed');
    expect(firestoreMocks.deleteDoc).not.toHaveBeenCalled();
    expect(batch.commit).toHaveBeenCalledTimes(1);
    expect(ops).toEqual([
      { type: 'recipeImages', id: 'img_1' },
      { type: 'recipeImages', id: 'img_2' },
      { type: 'recipes', id: 'rec_repo_1' },
    ]);
  });
});

describe('useVoiceRecorder Lifecycle, Reset, Pause Metering & Metadata Tests', () => {
  const origMediaDevices = navigator.mediaDevices;
  const origMediaRecorder = (globalThis as { MediaRecorder?: unknown }).MediaRecorder;
  const origAudioContext = (globalThis as { AudioContext?: unknown }).AudioContext;
  const origAudio = (globalThis as { Audio?: unknown }).Audio;
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;
  const origRaf = globalThis.requestAnimationFrame;
  const origCancelRaf = globalThis.cancelAnimationFrame;

  afterEach(() => {
    Object.defineProperty(navigator, 'mediaDevices', { value: origMediaDevices, configurable: true });
    (globalThis as { MediaRecorder?: unknown }).MediaRecorder = origMediaRecorder;
    (globalThis as { AudioContext?: unknown }).AudioContext = origAudioContext;
    (globalThis as { Audio?: unknown }).Audio = origAudio;
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
    globalThis.requestAnimationFrame = origRaf;
    globalThis.cancelAnimationFrame = origCancelRaf;
  });

  it('detaches onstop/onerror before stop in resetRecording, stops/restarts rAF on pause/resume, and reads uploaded duration metadata', async () => {
    let recorderConstructedCount = 0;
    let onstopWasNullDuringStop = false;
    let nextRafId = 1;
    const cancelRafSpy = vi.fn();
    const requestRafSpy = vi.fn(() => nextRafId++);
    const createObjectUrlSpy = vi.fn(() => 'blob:mock-audio-url');
    const revokeObjectUrlSpy = vi.fn();

    globalThis.requestAnimationFrame = requestRafSpy;
    globalThis.cancelAnimationFrame = cancelRafSpy;
    URL.createObjectURL = createObjectUrlSpy;
    URL.revokeObjectURL = revokeObjectUrlSpy;

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: vi.fn() }],
        })),
      },
    });

    class FakeMediaRecorder {
      static isTypeSupported = () => true;
      state = 'inactive';
      mimeType = 'audio/webm';
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      constructor() {
        recorderConstructedCount += 1;
      }
      start() {
        this.state = 'recording';
      }
      pause() {
        this.state = 'paused';
      }
      resume() {
        this.state = 'recording';
      }
      stop() {
        onstopWasNullDuringStop = this.onstop === null && this.onerror === null;
        this.state = 'inactive';
        // Simulate browser firing onstop synchronously/asynchronously if handler wasn't cleared
        this.onstop?.();
      }
    }

    class FakeAudioContext {
      createMediaStreamSource = () => ({ connect: vi.fn() });
      createAnalyser = () => ({
        fftSize: 128,
        smoothingTimeConstant: 0.75,
        frequencyBinCount: 64,
        getByteTimeDomainData: vi.fn(),
      });
      close = vi.fn(async () => undefined);
    }

    class FakeAudio {
      preload = '';
      duration = 42.4;
      onloadedmetadata: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) {
        if (_value) {
          setTimeout(() => this.onloadedmetadata?.(), 0);
        }
      }
    }

    (globalThis as { MediaRecorder?: unknown }).MediaRecorder = FakeMediaRecorder;
    (globalThis as { AudioContext?: unknown }).AudioContext = FakeAudioContext;
    (globalThis as { Audio?: unknown }).Audio = FakeAudio;

    let hookApi!: ReturnType<typeof useVoiceRecorder>;
    function Harness() {
      hookApi = useVoiceRecorder();
      return null;
    }

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(Harness));
    });

    await act(async () => {
      await hookApi.startRecording();
    });
    expect(hookApi.status).toBe('recording');
    expect(requestRafSpy).toHaveBeenCalledTimes(1);

    // Pause stops rAF metering loop; resume restarts it
    await act(async () => {
      hookApi.pauseRecording();
    });
    expect(hookApi.status).toBe('paused');
    expect(cancelRafSpy).toHaveBeenCalledTimes(1);

    await act(async () => {
      hookApi.resumeRecording();
    });
    expect(hookApi.status).toBe('recording');
    expect(requestRafSpy).toHaveBeenCalledTimes(2);

    // Reset during recording clears onstop & onerror BEFORE .stop() so status stays idle and no blob URL is recreated
    createObjectUrlSpy.mockClear();
    await act(async () => {
      hookApi.resetRecording();
    });
    expect(recorderConstructedCount).toBe(1);
    expect(onstopWasNullDuringStop).toBe(true);
    expect(hookApi.status).toBe('idle');
    expect(hookApi.audioUrl).toBeNull();
    expect(createObjectUrlSpy).not.toHaveBeenCalled();

    // Uploaded application/ogg audio reads metadata duration
    const oggFile = new File([new Uint8Array(512)], 'family.ogg', { type: 'application/ogg' });
    await act(async () => {
      hookApi.loadUploadedAudio(oggFile);
      await new Promise((r) => setTimeout(r, 15));
    });
    expect(hookApi.status).toBe('recorded');
    expect(hookApi.durationSeconds).toBe(42);

    await act(async () => root.unmount());
  });

  it('stops microphone tracks immediately if component unmounts while getUserMedia permission prompt is pending', async () => {
    let resolveStream!: (stream: { getTracks: () => Array<{ stop: ReturnType<typeof vi.fn> }> }) => void;
    const stopTrackSpy = vi.fn();
    let recorderConstructed = false;

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(
          () =>
            new Promise((resolve) => {
              resolveStream = resolve;
            })
        ),
      },
    });
    (globalThis as { MediaRecorder?: unknown }).MediaRecorder = class {
      static isTypeSupported = () => true;
      constructor() {
        recorderConstructed = true;
      }
    };

    let hookApi!: ReturnType<typeof useVoiceRecorder>;
    function Harness() {
      hookApi = useVoiceRecorder();
      return null;
    }

    const container = document.createElement('div');
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(Harness)));

    let startPromise!: Promise<void>;
    await act(async () => {
      startPromise = hookApi.startRecording();
    });
    await act(async () => root.unmount());
    await act(async () => {
      resolveStream({ getTracks: () => [{ stop: stopTrackSpy }] });
      await startPromise;
    });

    expect(stopTrackSpy).toHaveBeenCalledTimes(1);
    expect(recorderConstructed).toBe(false);
  });
});

describe('App Session Cleanup, Transcript Privacy, Save Race & Preference Rollback', () => {
  it('omits both originalTranscript and correctedTranscript when storeTranscriptHistory is false, purges on external sign-out, guards post-save UID, and rolls back failed preference writes', async () => {
    vi.resetModules();

    const listeners = new Set<(u: unknown) => void>();
    const saveRecipeSpy = vi.fn();
    const savePrefsSpy = vi.fn();
    const listPageSpy = vi.fn(async () => ({
      recipes: [BASE_RECIPE],
      nextCursor: null,
      hasMore: false,
    }));
    let resolveDeferredSave!: (recipe: StructuredRecipe) => void;
    let mockUser: {
      uid: string;
      email: string;
      displayName: string;
      emailVerified: boolean;
      getIdToken: () => Promise<string>;
    } | null = {
      uid: 'uid_owner',
      email: 'owner@example.test',
      displayName: 'Owner',
      emailVerified: true,
      getIdToken: async () => 'token-owner-1234567890',
    };

    const mockPrefs: UserPreferences = {
      ownerId: 'uid_owner',
      preferredLanguage: 'hinglish',
      unitSystem: 'both',
      defaultServings: 4,
      katoriMl: 150,
      storeTranscriptHistory: false,
      reducedMotion: false,
    };

    vi.doMock('../src/lib/firebase', () => ({
      app: {},
      auth: {
        get currentUser() {
          return mockUser;
        },
      },
      googleProvider: {},
      OperationType: { CREATE: 'create', UPDATE: 'update', DELETE: 'delete', LIST: 'list', GET: 'get', WRITE: 'write' },
      handleFirestoreError: (err: unknown) => {
        throw err instanceof Error ? err : new Error(String(err));
      },
    }));

    vi.doMock('firebase/auth', () => ({
      onAuthStateChanged: (_a: unknown, cb: (u: unknown) => void) => {
        listeners.add(cb);
        cb(mockUser);
        return () => listeners.delete(cb);
      },
      signInWithPopup: vi.fn(),
      signOut: vi.fn(async () => {
        mockUser = null;
        for (const cb of listeners) cb(null);
      }),
    }));

    vi.doMock('../src/services/recipeRepository', async () => {
      const { DEFAULT_PREFERENCES } = await import('../src/lib/preferencesDefaults');
      return {
        DEFAULT_PREFERENCES,
        listUserRecipes: vi.fn(async () => [BASE_RECIPE]),
        listUserRecipesPage: listPageSpy,
        listUserRecipeImages: vi.fn(async () => ({})),
        loadUserPreferences: vi.fn(async () => ({ preferences: { ...mockPrefs }, exists: true })),
        saveUserPreferences: savePrefsSpy,
        saveUserRecipe: saveRecipeSpy,
        deleteUserRecipe: vi.fn(async () => undefined),
      };
    });

    const revokeSpy = vi.fn();
    const origRevoke = URL.revokeObjectURL;
    URL.revokeObjectURL = revokeSpy;
    window.scrollTo = vi.fn();

    const { default: IsolatedApp } = await import('../src/App');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(IsolatedApp));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    // 1. Open Library -> Edit recipe -> Save with storeTranscriptHistory=false clears BOTH transcripts
    const waitForButton = async (predicate: (btn: HTMLButtonElement) => boolean) => {
      for (let attempt = 0; attempt < 100; attempt++) {
        const found = Array.from(container.querySelectorAll('button')).find(predicate);
        if (found) return found;
        await act(async () => {
          await new Promise((r) => setTimeout(r, 20));
        });
      }
      throw new Error('Timed out waiting for button');
    };

    const libraryLink = Array.from(container.querySelectorAll('nav a')).find(
      (a) => a.textContent?.trim() === 'Library'
    ) as HTMLAnchorElement;
    await act(async () => libraryLink.click());
    const editBtn = await waitForButton((b) => b.textContent?.trim() === 'Edit');
    await act(async () => editBtn.click());

    saveRecipeSpy.mockImplementationOnce(
      (recipe: StructuredRecipe) =>
        new Promise<StructuredRecipe>((resolve) => {
          resolveDeferredSave = resolve;
          void recipe;
        })
    );
    const saveBtn = await waitForButton((b) => Boolean(b.textContent?.includes('Save')));
    await act(async () => saveBtn.click());

    expect(saveRecipeSpy).toHaveBeenCalledTimes(1);
    const sentRecipe = saveRecipeSpy.mock.calls[0][0] as StructuredRecipe;
    expect(sentRecipe.originalTranscript).toBe('');
    expect(sentRecipe.correctedTranscript).toBe('');
    expect(sentRecipe.ingredients.length).toBeGreaterThan(0);

    // 2. External sign-out while save is in flight clears state and prevents refreshLibrary call
    const listCallsBeforeSignOut = listPageSpy.mock.calls.length;
    await act(async () => {
      mockUser = null;
      for (const cb of listeners) cb(null);
    });
    await act(async () => {
      resolveDeferredSave({ ...sentRecipe, ownerId: 'uid_owner' });
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(listPageSpy.mock.calls.length).toBe(listCallsBeforeSignOut);
    expect(container.textContent).not.toContain('Aloo Gobhi');

    // 3. Failed preference save rolls back optimistic state
    await act(async () => {
      mockUser = {
        uid: 'uid_owner',
        email: 'owner@example.test',
        displayName: 'Owner',
        emailVerified: true,
        getIdToken: async () => 'token-owner-1234567890',
      };
      for (const cb of listeners) cb(mockUser);
      await new Promise((r) => setTimeout(r, 20));
    });
    const settingsLink = Array.from(container.querySelectorAll('nav a')).find(
      (a) => a.textContent?.trim() === 'Settings'
    ) as HTMLAnchorElement;
    await act(async () => settingsLink.click());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });

    const katoriInput = container.querySelector('#pref-katori') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    savePrefsSpy.mockRejectedValueOnce(new Error('Firestore offline'));
    await act(async () => {
      setter?.call(katoriInput, '220');
      katoriInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const savePrefsBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Save Preferences')
    ) as HTMLButtonElement;
    await act(async () => savePrefsBtn.click());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(container.textContent).toContain('Firestore offline');
    expect((container.querySelector('#pref-katori') as HTMLInputElement).value).toBe('150');

    URL.revokeObjectURL = origRevoke;
    await act(async () => root.unmount());
    container.remove();
  });

  it('shows a clear privacy notice in RecipeDetailPage when both transcripts are empty', async () => {
    const { RecipeDetailPage } = await import('../src/pages/RecipeDetailPage');
    const redactedRecipe: StructuredRecipe = {
      ...BASE_RECIPE,
      originalTranscript: '',
      correctedTranscript: '',
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(RecipeDetailPage, {
          recipe: redactedRecipe,
          defaultUnitSystem: 'both',
          onBackToLibrary: vi.fn(),
          onEditRecipe: vi.fn(),
          onDeleteRecipe: vi.fn(async () => undefined),
        })
      );
    });

    expect(container.textContent).toContain(
      'Transcript text was not saved for this recipe because transcript storage was turned off in Settings & Privacy.'
    );
    expect(container.textContent).not.toContain('Original Recording Transcript');

    await act(async () => root.unmount());
    container.remove();
  });

  it('renders untrusted user and AI strings in RecipeDetailPage without creating dangerous HTML elements (XSS inertness)', async () => {
    const { RecipeDetailPage } = await import('../src/pages/RecipeDetailPage');
    const maliciousRecipe: StructuredRecipe = {
      ...BASE_RECIPE,
      title: 'Dal Tadka <script>alert("xss-title")</script><img src="x" onerror="alert(1)">',
      description: 'Family dal <iframe src="javascript:alert(2)"></iframe>',
      originalTranscript: 'Spoken <a href="javascript:alert(3)">click me</a>',
      correctedTranscript: 'Corrected <svg onload="alert(4)"></svg>',
      ingredients: [
        {
          id: 'ing_xss',
          name: 'Toor Dal <img src=x onerror=alert(5)>',
          spokenName: 'toor dal <b onmouseover=alert(6)>',
          quantity: 1,
          unit: 'katori',
          gramsEstimate: 190,
          gramsRangeMin: 180,
          gramsRangeMax: 200,
          isLiquid: false,
          provenance: 'estimated',
          originalExpression: 'ek katori dal <script>malicious()</script>',
          confidence: 'medium',
          needsClarification: false,
          clarificationQuestion: null,
          preparationState: 'washed',
          scalable: true,
          userNote: '',
        },
      ],
      steps: [
        {
          stepNumber: 1,
          instruction: 'Boil dal <object data="malicious.swf"></object><embed src="evil.swf">',
          durationMinutes: 10,
          heatLevel: 'medium',
          tip: null,
        },
      ],
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(RecipeDetailPage, {
          recipe: maliciousRecipe,
          defaultUnitSystem: 'both',
          onBackToLibrary: vi.fn(),
          onEditRecipe: vi.fn(),
          onDeleteRecipe: vi.fn(async () => undefined),
        })
      );
    });

    // Zero executable or dangerous elements injected into the DOM
    const dangerousElements = container.querySelectorAll(
      'script, iframe, object, embed, img[onerror], svg[onload], b[onmouseover]'
    );
    expect(dangerousElements.length).toBe(0);

    // Text content is escaped and rendered safely as inert characters
    expect(container.textContent).toContain('<script>alert("xss-title")</script>');
    expect(container.textContent).toContain('<iframe src="javascript:alert(2)">');

    await act(async () => root.unmount());
    container.remove();
  });

  it('strips sensitive authInfo and path from Firestore errors displayed in UI via parseFriendlyErrorMessage', async () => {
    const { parseFriendlyErrorMessage } = await import('../src/lib/errorMessage');

    // Simulate an error thrown with FirestoreErrorInfo JSON
    const sensitiveError = new Error(
      JSON.stringify({
        authInfo: { uid: 'user_secret_uid_12345', email: 'secret@example.com' },
        path: 'recipes/recipe_123',
        operation: 'delete',
      })
    );

    const safeMessage = parseFriendlyErrorMessage(sensitiveError, 'Unable to delete recipe.');
    expect(safeMessage).not.toContain('user_secret_uid_12345');
    expect(safeMessage).not.toContain('secret@example.com');
    expect(safeMessage).not.toContain('recipes/recipe_123');
    expect(safeMessage).toBe('Unable to delete recipe.');
  });
});
