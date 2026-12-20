// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StructuredRecipe, UserPreferences } from '../src/types/recipe';

const authState = vi.hoisted(() => ({
  currentUser: null as {
    uid: string;
    email: string;
    displayName: string;
    emailVerified: boolean;
    getIdToken: () => Promise<string>;
  } | null,
  listeners: new Set<(u: unknown) => void>(),
  savedRecipes: [] as StructuredRecipe[],
  remotePreferences: {
    ownerId: 'user_asha',
    preferredLanguage: 'hinglish' as const,
    unitSystem: 'both' as const,
    defaultServings: 4,
    katoriMl: 150,
    storeTranscriptHistory: true,
    reducedMotion: false,
  } as UserPreferences,
}));

vi.mock('../src/lib/firebase', () => ({
  app: {},
  auth: {
    get currentUser() {
      return authState.currentUser;
    },
  },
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

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, cb: (u: unknown) => void) => {
    authState.listeners.add(cb);
    cb(authState.currentUser);
    return () => {
      authState.listeners.delete(cb);
    };
  },
  signInWithPopup: vi.fn(async () => {
    authState.currentUser = {
      uid: 'user_asha',
      email: 'asha@kitchen.example',
      displayName: 'Asha Ji',
      emailVerified: true,
      getIdToken: async () => 'mock-id-token-asha-1234567890',
    };
    for (const cb of authState.listeners) cb(authState.currentUser);
  }),
  signOut: vi.fn(async () => {
    authState.currentUser = null;
    for (const cb of authState.listeners) cb(null);
  }),
}));

vi.mock('../src/services/recipeRepository', async () => {
  const { DEFAULT_PREFERENCES } = await import('../src/lib/preferencesDefaults');
  return {
    DEFAULT_PREFERENCES,
    listUserRecipes: vi.fn(async (uid: string) =>
      authState.savedRecipes.filter((r) => r.ownerId === uid)
    ),
    listUserRecipesPage: vi.fn(async (uid: string) => ({
      recipes: authState.savedRecipes.filter((r) => r.ownerId === uid),
      nextCursor: null,
      hasMore: false,
    })),
    listUserRecipeImages: vi.fn(async () => ({})),
    loadUserPreferences: vi.fn(async () => ({
      preferences: { ...authState.remotePreferences },
      exists: true,
    })),
    saveUserPreferences: vi.fn(async (ownerId: string, prefs: Omit<UserPreferences, 'ownerId'>) => {
      authState.remotePreferences = { ownerId, ...prefs };
      return authState.remotePreferences;
    }),
    saveUserRecipe: vi.fn(async (recipe: StructuredRecipe, ownerId: string) => {
      const saved: StructuredRecipe = {
        ...recipe,
        ownerId,
        createdAt: recipe.createdAt ?? '2026-12-17T10:00:00.000Z',
        updatedAt: new Date().toISOString(),
      };
      authState.savedRecipes = [
        saved,
        ...authState.savedRecipes.filter((existing) => existing.id !== saved.id),
      ];
      return saved;
    }),
    deleteUserRecipe: vi.fn(async (recipeId: string) => {
      authState.savedRecipes = authState.savedRecipes.filter((r) => r.id !== recipeId);
    }),
  };
});

import App from '../src/App';

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const nums = [0, 2, 4].map((idx) => {
    const channel = parseInt(clean.slice(idx, idx + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * nums[0] + 0.7152 * nums[1] + 0.0722 * nums[2];
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('Full Multi-Page App E2E Journey & WCAG 2.2 AA Contrast Verification', () => {
  const origScrollTo = window.scrollTo;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    authState.currentUser = null;
    authState.listeners.clear();
    authState.savedRecipes = [];
    window.scrollTo = vi.fn();

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/recipes/extract')) {
        const recipe: StructuredRecipe = {
          id: 'rec_e2e_khichdi',
          ownerId: '',
          title: 'Home Moong Dal Khichdi',
          description: 'Warm comfort khichdi with tempered ghee.',
          cuisine: 'Indian Home Cooking',
          servings: 4,
          prepTimeMinutes: 10,
          cookTimeMinutes: 15,
          language: 'hinglish',
          originalTranscript: 'Ek katori chawal aur swaad anusar namak.',
          correctedTranscript: 'Ek katori chawal aur swaad anusar namak.',
          imageKey: 'dish_dal_tadka',
          ingredients: [
            {
              id: 'ing_chawal',
              name: 'Basmati Rice',
              spokenName: 'chawal',
              quantity: 1,
              unit: 'katori',
              gramsEstimate: 153,
              gramsRangeMin: 132,
              gramsRangeMax: 174,
              isLiquid: false,
              provenance: 'estimated',
              originalExpression: 'ek katori chawal',
              confidence: 'medium',
              needsClarification: true,
              clarificationQuestion: 'Confirm katori size.',
              preparationState: 'washed',
              scalable: true,
              userNote: '',
            },
            {
              id: 'ing_namak',
              name: 'Salt (Namak)',
              spokenName: 'namak',
              quantity: null,
              unit: 'unknown',
              gramsEstimate: null,
              gramsRangeMin: null,
              gramsRangeMax: null,
              isLiquid: false,
              provenance: 'unknown',
              originalExpression: 'swaad anusar namak',
              confidence: 'low',
              needsClarification: true,
              clarificationQuestion: 'Salt is qualitative.',
              preparationState: 'unspecified',
              scalable: false,
              userNote: '',
            },
          ],
          steps: [
            {
              stepNumber: 1,
              instruction: 'Pressure cook washed rice and lentils with haldi.',
              durationMinutes: 12,
              heatLevel: 'medium',
              tip: null,
            },
          ],
          aiSuggestions: [],
          uncertainties: ['Salt is to taste.'],
        };
        return new Response(JSON.stringify({ ok: true, data: recipe }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.includes('/api/recipes/image')) {
        return new Response(
          JSON.stringify({
            ok: false,
            code: 'PAID_KEY_REQUIRED',
            error: 'Paid billing declined',
            data: {
              status: 'unavailable',
              prompt: '1. Dish: Home Moong Dal Khichdi...',
              altText: 'Home Moong Dal Khichdi',
              fingerprint: 'fp_khichdi',
              cameraAngle: '45-degree',
              lensSpec: '50mm f/2.8',
              provider: 'google-gemini-interactions',
              model: 'gemini-3.1-flash-lite-image',
              latencyMs: 5,
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        );
      }

      return new Response('{}', { status: 404 });
    });
  });

  afterEach(() => {
    window.scrollTo = origScrollTo;
    globalThis.fetch = origFetch;
  });

  it('verifies every text/surface and focus indicator pair across the UI satisfies WCAG 2.2 AA', () => {
    const pairs: Array<[string, string, string]> = [
      ['Primary espresso ink on warm cream', '#231C18', '#FAF8F4'],
      ['Primary espresso ink on white card', '#231C18', '#FFFFFF'],
      ['Secondary warm taupe on warm cream', '#5C4D43', '#FAF8F4'],
      ['Secondary warm taupe on white', '#5C4D43', '#FFFFFF'],
      ['Subtle earth label on warm cream', '#735743', '#FAF8F4'],
      ['Subtle earth label on white', '#735743', '#FFFFFF'],
      ['Primary CTA white on terracotta', '#FFFFFF', '#B55233'],
      ['Primary CTA hover white on deep terracotta', '#FFFFFF', '#9C4429'],
      ['Mobile active nav link on tint (#9C4429 on #F5EFE6)', '#9C4429', '#F5EFE6'],
      ['Accent text link on white (#9C4429 on #FFFFFF)', '#9C4429', '#FFFFFF'],
      ['Accent text link on cream (#9C4429 on #FAF8F4)', '#9C4429', '#FAF8F4'],
      ['Provenance estimated amber on cream (#8A4810 on #FAF8F4)', '#8A4810', '#FAF8F4'],
      ['Provenance estimated amber on white (#8A4810 on #FFFFFF)', '#8A4810', '#FFFFFF'],
      ['Error ink on soft rose alert', '#8C2F2B', '#FDF4F3'],
      ['Success ink on sage tint', '#2D6A4F', '#EEF6F1'],
      ['Warning amber ink on cream banner', '#6E4911', '#FDF8EE'],
    ];

    for (const [label, fg, bg] of pairs) {
      const ratio = contrastRatio(fg, bg);
      expect(ratio, `${label} contrast was ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5);
    }

    // WCAG 2.2 SC 2.4.11 / 1.4.11 Non-text UI & Focus Indicator (>= 3.0:1)
    expect(contrastRatio('#231C18', '#FAF8F4')).toBeGreaterThanOrEqual(3.0);
    expect(contrastRatio('#231C18', '#FFFFFF')).toBeGreaterThanOrEqual(3.0);
    expect(contrastRatio('#231C18', '#B55233')).toBeGreaterThanOrEqual(3.0);
  });

  it('runs complete user journey across Home -> Settings (pre-login) -> Record Written -> Result -> Sign In -> Save -> Library -> Detail -> Sign Out Purge', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const flush = async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 20));
      });
    };

    const waitFor = async <T>(finder: () => T | null | undefined, label: string): Promise<T> => {
      for (let i = 0; i < 60; i++) {
        const val = finder();
        if (val) return val;
        await flush();
      }
      throw new Error(`Timed out waiting for: ${label}`);
    };

    const findButton = (text: string) =>
      Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent?.includes(text)
      ) as HTMLButtonElement | undefined;

    await act(async () => {
      root.render(React.createElement(App));
    });
    await flush();

    // 1. Verify Skip Link & Home render
    expect(container.querySelector('a[href="#main-content"]')).not.toBeNull();
    expect(container.textContent).toContain('ANDAAZ SE');

    // 2. Navigate to Settings BEFORE sign in and calibrate katoriMl = 180
    const settingsLink = Array.from(container.querySelectorAll('nav a')).find(
      (a) => a.textContent?.trim() === 'Settings'
    ) as HTMLAnchorElement;
    await act(async () => {
      settingsLink.click();
    });

    const katoriInput = await waitFor(
      () => container.querySelector('#pref-katori') as HTMLInputElement | null,
      '#pref-katori'
    );
    await act(async () => {
      setInputValue(katoriInput, '180');
    });
    const savePrefsBtn = await waitFor(() => findButton('Save Preferences'), 'Save Preferences button');
    await act(async () => {
      savePrefsBtn.click();
    });
    await waitFor(
      () => (container.textContent?.includes('Preferences updated for this session') ? true : null),
      'session preferences confirmation'
    );

    // 3. Navigate to Record Studio, test written validation error + aria-invalid, then extract recipe
    const recordLink = Array.from(container.querySelectorAll('nav a')).find(
      (a) => a.textContent?.trim() === 'Record'
    ) as HTMLAnchorElement;
    await act(async () => {
      recordLink.click();
    });

    const toggleWrittenBtn = await waitFor(
      () => findButton('Prefer to type or paste instructions'),
      'written option toggle'
    );
    await act(async () => {
      toggleWrittenBtn.click();
    });

    const convertBtn = await waitFor(
      () => findButton('Convert Text to Structured Recipe'),
      'convert text button'
    );
    await act(async () => {
      convertBtn.click();
    });
    await flush();

    const textarea = await waitFor(
      () => container.querySelector('#written-recipe-input') as HTMLTextAreaElement | null,
      '#written-recipe-input'
    );
    expect(textarea.getAttribute('aria-invalid')).toBe('true');
    expect(textarea.getAttribute('aria-describedby')).toBe('studio-submit-error');

    await act(async () => {
      setInputValue(textarea, 'Ek katori chawal, ek chammach ghee, thoda namak aur paani.');
    });
    // Signed-out extraction surfaces inline Google Sign-In prompt
    await act(async () => {
      convertBtn.click();
    });
    const signInToConvertBtn = await waitFor(
      () => findButton('Sign in with Google'),
      'Inline sign-in prompt before AI extraction'
    );
    await act(async () => {
      signInToConvertBtn.click();
    });
    await flush();
    await act(async () => {
      convertBtn.click();
    });

    // 4. Verify RecipeResultPage, inline rename validation, and save while signed in
    await waitFor(
      () => (container.textContent?.includes('Home Moong Dal Khichdi') ? true : null),
      'RecipeResultPage heading'
    );

    const renameBtn = await waitFor(
      () => container.querySelector('button[aria-label="Edit name for Basmati Rice"]') as HTMLButtonElement | null,
      'Rename Basmati Rice'
    );
    await act(async () => {
      renameBtn.click();
    });
    const renameInput = await waitFor(
      () => container.querySelector('input[id^="edit-ing-name-"]') as HTMLInputElement | null,
      'edit-ing-name input'
    );
    await act(async () => {
      setInputValue(renameInput, '   ');
    });
    const saveNameBtn = await waitFor(() => findButton('Save Name'), 'Save Name button');
    await act(async () => {
      saveNameBtn.click();
    });
    expect(renameInput.getAttribute('aria-invalid')).toBe('true');
    await act(async () => {
      setInputValue(renameInput, 'Sona Masoori Rice');
    });
    await act(async () => {
      saveNameBtn.click();
    });

    const saveToLibBtn = await waitFor(
      () => findButton('Save to Recipe Library'),
      'Save to Recipe Library button'
    );
    await act(async () => {
      saveToLibBtn.click();
    });
    await waitFor(
      () => (container.textContent?.includes('saved to your recipe library') ? true : null),
      'saved notice'
    );

    // 5. Verify pre-login calibrated katoriMl = 180 was preserved even after auth loaded remote 150
    await act(async () => {
      settingsLink.click();
    });
    const katoriAfterAuth = await waitFor(
      () => container.querySelector('#pref-katori') as HTMLInputElement | null,
      '#pref-katori after auth'
    );
    expect(katoriAfterAuth.value).toBe('180');

    // 6. Open Library -> Detail -> Check cooking step (aria-live) -> Sign Out and verify memory purge
    const openLibLink = Array.from(container.querySelectorAll('nav a')).find(
      (a) => a.textContent?.trim() === 'Library'
    ) as HTMLAnchorElement;
    await act(async () => {
      openLibLink.click();
    });
    await waitFor(
      () => (container.textContent?.includes('Home Moong Dal Khichdi') ? true : null),
      'Library saved recipe card'
    );

    const openCookBtn = await waitFor(() => findButton('Open & Cook'), 'Open & Cook button');
    await act(async () => {
      openCookBtn.click();
    });

    const stepButton = await waitFor(
      () => container.querySelector('ol button[aria-pressed="false"]') as HTMLButtonElement | null,
      'Cooking step toggle button'
    );
    await act(async () => {
      stepButton.click();
    });
    await waitFor(
      () =>
        Array.from(container.querySelectorAll('[aria-live="polite"]')).some((el) =>
          el.textContent?.includes('1 / 1 completed')
        )
          ? true
          : null,
      '1 / 1 completed aria-live update'
    );

    // Sign out from Settings and confirm complete session purge
    await act(async () => {
      settingsLink.click();
    });
    const signOutBtn = await waitFor(() => findButton('Sign out'), 'Sign out button');
    await act(async () => {
      signOutBtn.click();
    });
    await waitFor(
      () => (container.textContent?.includes('Not signed in') ? true : null),
      'signed out state'
    );

    // Navigating to Library must not leak previous user's saved recipe in memory
    await act(async () => {
      openLibLink.click();
    });
    await waitFor(
      () => (container.textContent?.includes('Sign in to access your saved family recipes') ? true : null),
      'signed out library gate'
    );
    expect(container.textContent).not.toContain('Home Moong Dal Khichdi');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
