// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

const authSpy = vi.hoisted(() => ({
  callback: null as ((user: unknown) => void) | null,
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn((_auth: unknown, cb: (user: unknown) => void) => {
    authSpy.callback = cb;
    return () => {};
  }),
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
}));

const firestoreSpy = vi.hoisted(() => ({
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
  doc: vi.fn((_db: unknown, ...parts: string[]) => ({ path: parts.join('/') })),
  collection: vi.fn((_db: unknown, ...parts: string[]) => ({ path: parts.join('/') })),
  deleteDoc: vi.fn(),
  query: vi.fn((...args: unknown[]) => ({ args })),
  where: vi.fn(),
  orderBy: vi.fn(),
  limit: vi.fn(),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
  writeBatch: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  collection: firestoreSpy.collection,
  deleteDoc: firestoreSpy.deleteDoc,
  doc: firestoreSpy.doc,
  getDoc: firestoreSpy.getDoc,
  getDocs: firestoreSpy.getDocs,
  limit: firestoreSpy.limit,
  orderBy: firestoreSpy.orderBy,
  query: firestoreSpy.query,
  serverTimestamp: firestoreSpy.serverTimestamp,
  setDoc: firestoreSpy.setDoc,
  startAfter: vi.fn(),
  updateDoc: firestoreSpy.updateDoc,
  where: firestoreSpy.where,
  writeBatch: firestoreSpy.writeBatch,
}));

vi.mock('../src/lib/firestoreClient', () => ({
  db: { __mock: true },
}));

vi.mock('../src/lib/firebase', () => ({
  app: {},
  auth: { currentUser: null },
  googleProvider: {},
  OperationType: { CREATE: 'create', UPDATE: 'update', DELETE: 'delete', LIST: 'list', GET: 'get', WRITE: 'write' },
  handleFirestoreError: (err: unknown) => {
    throw err instanceof Error ? err : new Error(String(err));
  },
}));

import { CulinaryImage } from '../src/components/CulinaryImage';
import { HeroPhotoCarousel } from '../src/components/HeroPhotoCarousel';
import { CULINARY_IMAGES, HERO_ROTATION_SLIDES } from '../src/lib/culinaryAssets';
import {
  deleteUserRecipe,
  listUserRecipeImages,
  saveUserPreferences,
  saveUserRecipe,
} from '../src/services/recipeRepository';
import type { RecipeImageRecord, StructuredRecipe } from '../src/types/recipe';

describe('Frontend Rendering, Picture/WebP Delivery & Firestore Read-Savings Tests', () => {
  it('renders <picture> with responsive WebP srcSet and intrinsic width/height in CulinaryImage and HeroPhotoCarousel', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(CulinaryImage, {
          imageKey: 'dish_dal_tadka',
          priority: true,
        })
      );
    });

    const picture = container.querySelector('picture');
    const source = picture?.querySelector('source[type="image/webp"]');
    const img = picture?.querySelector('img');
    const asset = CULINARY_IMAGES.dish_dal_tadka;

    expect(picture).not.toBeNull();
    expect(source?.getAttribute('srcset')).toBe(asset.webpSrcSet);
    expect(img?.getAttribute('src')).toBe(asset.src);
    expect(img?.getAttribute('width')).toBe(String(asset.width));
    expect(img?.getAttribute('height')).toBe(String(asset.height));
    expect(img?.getAttribute('loading')).toBe('eager');

    await act(async () => {
      root.render(React.createElement(HeroPhotoCarousel, { reducedMotion: true }));
    });
    const heroSource = container.querySelector('picture source[type="image/webp"]');
    const heroImg = container.querySelector('picture img');
    expect(heroSource).not.toBeNull();
    expect(heroImg?.getAttribute('width')).toBeTruthy();
    expect(heroImg?.getAttribute('height')).toBeTruthy();

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('skips redundant Firestore getDoc read in saveUserPreferences when document existence is known', async () => {
    vi.clearAllMocks();
    firestoreSpy.updateDoc.mockResolvedValueOnce(undefined);
    firestoreSpy.setDoc.mockResolvedValueOnce(undefined);

    const prefs = {
      preferredLanguage: 'hinglish' as const,
      unitSystem: 'both' as const,
      defaultServings: 4,
      katoriMl: 180,
      storeTranscriptHistory: false,
      reducedMotion: false,
    };

    // Known existing doc -> updateDoc directly, 0 getDoc reads
    await saveUserPreferences('uid_1', prefs, true);
    expect(firestoreSpy.getDoc).not.toHaveBeenCalled();
    expect(firestoreSpy.updateDoc).toHaveBeenCalledTimes(1);

    // Known missing doc -> setDoc directly, 0 getDoc reads
    await saveUserPreferences('uid_1', prefs, false);
    expect(firestoreSpy.getDoc).not.toHaveBeenCalled();
    expect(firestoreSpy.setDoc).toHaveBeenCalledTimes(1);

    // Unknown existence -> falls back safely to getDoc
    firestoreSpy.getDoc.mockResolvedValueOnce({ exists: () => false });
    await saveUserPreferences('uid_1', prefs, null);
    expect(firestoreSpy.getDoc).toHaveBeenCalledTimes(1);
    expect(firestoreSpy.setDoc).toHaveBeenCalledTimes(2);
  });

  it('skips querying recipeImages Firestore collection when saved recipes do not use AI-generated images', async () => {
    vi.clearAllMocks();
    authSpy.callback = null;
    const repoMod = await import('../src/services/recipeRepository');
    const App = (await import('../src/App')).default;

    const listRecipesSpy = vi
      .spyOn(repoMod, 'listUserRecipesPage')
      .mockResolvedValueOnce({
        recipes: [
          {
            id: 'rec_curated_1',
            ownerId: 'uid_curated',
            title: 'Dal Tadka',
            description: 'Classic tempered yellow dal.',
            cuisine: 'North Indian',
            servings: 4,
            prepTimeMinutes: 10,
            cookTimeMinutes: 20,
            language: 'hinglish',
            originalTranscript: 'Ek katori dal',
            correctedTranscript: 'Ek katori dal',
            imageKey: 'dish_dal_tadka',
            imageMetadata: {
              imageId: null,
              status: 'unavailable',
              source: 'curated_reference',
              provider: 'google-gemini-interactions',
              model: 'gemini-nano-banana-3',
              prompt: 'p',
              altText: 'Dal',
              fingerprint: 'fp',
            },
            ingredients: [],
            steps: [],
            aiSuggestions: [],
            uncertainties: [],
          },
        ],
        nextCursor: null,
        hasMore: false,
      })
      .mockResolvedValueOnce({
        recipes: [
          {
            id: 'rec_ai_1',
            ownerId: 'uid_ai',
            title: 'Aloo Gobhi',
            description: 'Dry cauliflower curry.',
            cuisine: 'North Indian',
            servings: 4,
            prepTimeMinutes: 10,
            cookTimeMinutes: 20,
            language: 'hinglish',
            originalTranscript: 'Gobhi',
            correctedTranscript: 'Gobhi',
            imageKey: 'indian_spices_ingredients',
            imageMetadata: {
              imageId: 'img_ai_1',
              status: 'ready',
              source: 'ai_generated',
              provider: 'google-gemini-interactions',
              model: 'gemini-nano-banana-3',
              prompt: 'p',
              altText: 'Aloo Gobhi',
              fingerprint: 'fp',
            },
            ingredients: [],
            steps: [],
            aiSuggestions: [],
            uncertainties: [],
          },
        ],
        nextCursor: null,
        hasMore: false,
      });

    const listImagesSpy = vi
      .spyOn(repoMod, 'listUserRecipeImages')
      .mockResolvedValue({});
    const loadPrefsSpy = vi
      .spyOn(repoMod, 'loadUserPreferences')
      .mockResolvedValue({
        exists: false,
        preferences: {
          ownerId: 'uid_curated',
          preferredLanguage: 'hinglish',
          unitSystem: 'both',
          defaultServings: 4,
          katoriMl: 150,
          storeTranscriptHistory: true,
          reducedMotion: false,
        },
      });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(App));
    });

    // User 1 has only curated_reference recipes -> 0 recipeImages reads
    await act(async () => {
      authSpy.callback?.({ uid: 'uid_curated', email: 'c@example.test', emailVerified: true });
      await new Promise((r) => setTimeout(r, 25));
    });
    expect(listRecipesSpy).toHaveBeenCalledTimes(1);
    expect(listImagesSpy).not.toHaveBeenCalled();

    // User 2 has an ai_generated recipe -> loads recipeImages once
    await act(async () => {
      authSpy.callback?.({ uid: 'uid_ai', email: 'a@example.test', emailVerified: true });
      await new Promise((r) => setTimeout(r, 25));
    });
    expect(listRecipesSpy).toHaveBeenCalledTimes(2);
    expect(listImagesSpy).toHaveBeenCalledTimes(1);

    // Duplicate auth callback with identical UID must NOT re-fetch library & preferences
    await act(async () => {
      authSpy.callback?.({ uid: 'uid_ai', email: 'a@example.test', emailVerified: true });
      await new Promise((r) => setTimeout(r, 25));
    });
    expect(listRecipesSpy).toHaveBeenCalledTimes(2);
    expect(listImagesSpy).toHaveBeenCalledTimes(1);
    expect(loadPrefsSpy).toHaveBeenCalledTimes(2);

    loadPrefsSpy.mockRestore();
    listRecipesSpy.mockRestore();
    listImagesSpy.mockRestore();
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('uses deduplicated targeted getDoc reads in listUserRecipeImages and avoids unnecessary Firestore queries on new-save/non-AI-delete', async () => {
    vi.clearAllMocks();

    firestoreSpy.getDoc
      .mockResolvedValueOnce({
        exists: () => true,
        id: 'img_1',
        data: () => ({
          id: 'img_1',
          recipeId: 'rec_1',
          ownerId: 'uid_owner',
          dataUrl: 'data:image/webp;base64,AAA',
          mimeType: 'image/webp',
          width: 800,
          height: 600,
          byteSize: 2048,
          provider: 'google-gemini-interactions',
          model: 'gemini-3.1-flash-lite-image',
          prompt: 'p',
          altText: 'a',
          fingerprint: 'fp1',
        }),
      })
      .mockResolvedValueOnce({
        exists: () => true,
        id: 'img_other_user',
        data: () => ({
          id: 'img_other_user',
          recipeId: 'rec_other',
          ownerId: 'uid_intruder',
          dataUrl: 'data:image/webp;base64,BBB',
          mimeType: 'image/webp',
          width: 800,
          height: 600,
          byteSize: 2048,
          provider: 'google-gemini-interactions',
          model: 'gemini-3.1-flash-lite-image',
          prompt: 'p',
          altText: 'a',
          fingerprint: 'fp2',
        }),
      });

    const images = await listUserRecipeImages('uid_owner', ['img_1', 'img_other_user', 'img_1']);
    expect(firestoreSpy.getDocs).not.toHaveBeenCalled();
    expect(firestoreSpy.getDoc).toHaveBeenCalledTimes(2);
    expect(Object.keys(images)).toEqual(['rec_1']);

    // saveUserRecipe with skipStaleImageCheck skips getDocs scan completely
    const batch = {
      set: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      commit: vi.fn(async () => undefined),
    };
    firestoreSpy.writeBatch.mockReturnValueOnce(batch);

    const sampleRecipe: StructuredRecipe = {
      id: 'rec_new_1',
      ownerId: 'uid_owner',
      title: 'Jeera Rice',
      description: 'Steamed jeera rice.',
      cuisine: 'Indian Home Cooking',
      servings: 2,
      prepTimeMinutes: 5,
      cookTimeMinutes: 15,
      language: 'hinglish',
      originalTranscript: 'Ek katori chawal aur thoda jeera.',
      correctedTranscript: 'Ek katori chawal aur thoda jeera.',
      imageKey: 'indian_household_measures',
      imageMetadata: {
        imageId: 'img_new_1',
        status: 'ready',
        source: 'ai_generated',
        provider: 'google-gemini-interactions',
        model: 'gemini-3.1-flash-lite-image',
        prompt: 'p',
        altText: 'Jeera Rice',
        fingerprint: 'fp',
      },
      ingredients: [],
      steps: [],
      aiSuggestions: [],
      uncertainties: [],
    };
    const pendingImg: Omit<RecipeImageRecord, 'ownerId' | 'createdAt' | 'updatedAt'> = {
      id: 'img_new_1',
      recipeId: 'rec_new_1',
      dataUrl: 'data:image/webp;base64,AAAA',
      mimeType: 'image/webp',
      width: 800,
      height: 600,
      byteSize: 2048,
      provider: 'google-gemini-interactions',
      model: 'gemini-3.1-flash-lite-image',
      prompt: 'p',
      altText: 'Jeera Rice',
      fingerprint: 'fp',
    };

    await saveUserRecipe(sampleRecipe, 'uid_owner', false, pendingImg, {
      skipStaleImageCheck: true,
    });
    expect(firestoreSpy.getDocs).not.toHaveBeenCalled();
    expect(batch.commit).toHaveBeenCalledTimes(1);

    // deleteUserRecipe with skipImageLookup calls deleteDoc directly with 0 getDocs scans
    firestoreSpy.deleteDoc.mockResolvedValueOnce(undefined);
    await deleteUserRecipe('rec_new_1', 'uid_owner', { skipImageLookup: true });
    expect(firestoreSpy.getDocs).not.toHaveBeenCalled();
    expect(firestoreSpy.deleteDoc).toHaveBeenCalledTimes(1);
  });

  it('reserves HeroPhotoCarousel 44px caption space before rotation and skips redundant slide-0/reduced-motion preloads', async () => {
    const origImage = window.Image;
    const spawned: Array<{ src: string; srcset: string; sizes: string }> = [];

    class TrackingImage {
      srcValue = '';
      srcset = '';
      sizes = '';
      decoding = 'async';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      complete = false;
      naturalWidth = 0;

      constructor() {
        spawned.push(this);
      }

      set src(v: string) {
        this.srcValue = v;
      }

      get src() {
        return this.srcValue;
      }
    }

    window.Image = TrackingImage as unknown as typeof Image;

    try {
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);

      // With reducedMotion=true -> 0 background preloads spawned + reserved min-h-[44px] caption container
      await act(async () => {
        root.render(React.createElement(HeroPhotoCarousel, { reducedMotion: true }));
      });
      expect(spawned).toHaveLength(0);
      const captionRow = container.querySelector('.min-h-\\[44px\\]');
      expect(captionRow).not.toBeNull();

      // With reducedMotion=false -> preloads only slides 1..4 (skips slide 0 LCP image) using srcset + sizes
      await act(async () => {
        root.render(React.createElement(HeroPhotoCarousel, { reducedMotion: false }));
      });
      expect(spawned).toHaveLength(HERO_ROTATION_SLIDES.length - 1);
      expect(spawned.every((img) => img.srcset.includes('640w') && img.sizes.includes('580px'))).toBe(true);
      expect(spawned.some((img) => img.src.includes('dadi_naani_597acd40'))).toBe(false);

      await act(async () => {
        root.unmount();
      });
      container.remove();
    } finally {
      window.Image = origImage;
    }
  });
});
