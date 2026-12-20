// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StructuredRecipe, UserPreferences } from '../src/types/recipe';

const mockState = vi.hoisted(() => ({
  currentUser: null as {
    uid: string;
    email: string;
    displayName: string;
    emailVerified: boolean;
    getIdToken: () => Promise<string>;
  } | null,
  listeners: new Set<(u: unknown) => void>(),
  savedRecipes: [] as StructuredRecipe[],
  saveImpl: null as ((recipe: StructuredRecipe, ownerId: string) => Promise<StructuredRecipe>) | null,
  prefs: {
    ownerId: 'uid_maya',
    preferredLanguage: 'hinglish' as const,
    unitSystem: 'both' as const,
    defaultServings: 4,
    katoriMl: 150,
    storeTranscriptHistory: false,
    reducedMotion: false,
  } as UserPreferences,
}));

vi.mock('../src/lib/firebase', () => ({
  app: {},
  auth: {
    get currentUser() {
      return mockState.currentUser;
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
    mockState.listeners.add(cb);
    cb(mockState.currentUser);
    return () => {
      mockState.listeners.delete(cb);
    };
  },
  signInWithPopup: vi.fn(async () => undefined),
  signOut: vi.fn(async () => {
    mockState.currentUser = null;
    for (const cb of mockState.listeners) cb(null);
  }),
}));

const repoSpies = vi.hoisted(() => ({
  saveUserRecipe: vi.fn(async (recipe: StructuredRecipe, ownerId: string) => {
    if (mockState.saveImpl) {
      return mockState.saveImpl(recipe, ownerId);
    }
    const saved: StructuredRecipe = {
      ...recipe,
      ownerId,
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-20T00:00:00.000Z',
    };
    mockState.savedRecipes = [saved, ...mockState.savedRecipes.filter((r) => r.id !== saved.id)];
    return saved;
  }),
}));

vi.mock('../src/services/recipeRepository', async () => {
  const { DEFAULT_PREFERENCES } = await import('../src/lib/preferencesDefaults');
  return {
    DEFAULT_PREFERENCES,
    listUserRecipes: vi.fn(async (uid: string) => mockState.savedRecipes.filter((r) => r.ownerId === uid)),
    listUserRecipesPage: vi.fn(async (uid: string) => ({
      recipes: mockState.savedRecipes.filter((r) => r.ownerId === uid),
      nextCursor: null,
      hasMore: false,
    })),
    listUserRecipeImages: vi.fn(async () => ({})),
    loadUserPreferences: vi.fn(async () => ({
      preferences: { ...mockState.prefs },
      exists: true,
    })),
    saveUserPreferences: vi.fn(async (ownerId: string, next: Omit<UserPreferences, 'ownerId'>) => {
      mockState.prefs = { ownerId, ...next };
      return mockState.prefs;
    }),
    saveUserRecipe: repoSpies.saveUserRecipe,
    deleteUserRecipe: vi.fn(async (id: string) => {
      mockState.savedRecipes = mockState.savedRecipes.filter((r) => r.id !== id);
    }),
  };
});

import App from '../src/App';
import { SettingsPage } from '../src/pages/SettingsPage';
import { RecipeDetailsSection } from '../src/components/recipe-result/RecipeDetailsSection';
import { CookingStepsSection } from '../src/components/recipe-result/CookingStepsSection';
import { RecipeDetailPage } from '../src/pages/RecipeDetailPage';

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}

function makeSampleRecipe(): StructuredRecipe {
  return {
    id: 'rec_journey_1',
    ownerId: 'uid_maya',
    title: 'Nani Jeera Aloo',
    description: 'Pan-roasted potatoes with cumin.',
    cuisine: 'North Indian',
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 15,
    language: 'hinglish',
    originalTranscript: '250 gram aloo aur thoda sa namak.',
    correctedTranscript: '250 gram aloo aur thoda sa namak.',
    imageKey: 'indian_spices_ingredients',
    ingredients: [
      {
        id: 'ing_aloo',
        name: 'Potato',
        spokenName: 'aloo',
        quantity: 250,
        unit: 'g',
        gramsEstimate: 250,
        gramsRangeMin: 250,
        gramsRangeMax: 250,
        isLiquid: false,
        provenance: 'explicit',
        originalExpression: '250 gram aloo',
        confidence: 'high',
        needsClarification: false,
        clarificationQuestion: null,
        preparationState: 'cubed',
        scalable: true,
        userNote: '',
      },
      {
        id: 'ing_namak',
        name: 'Salt',
        spokenName: 'namak',
        quantity: null,
        unit: 'to taste / as needed',
        gramsEstimate: null,
        gramsRangeMin: null,
        gramsRangeMax: null,
        isLiquid: false,
        provenance: 'unknown',
        originalExpression: 'thoda sa namak',
        confidence: 'low',
        needsClarification: true,
        clarificationQuestion: 'Enter exact salt or keep to taste.',
        preparationState: 'unspecified',
        scalable: false,
        userNote: '',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Roast jeera in ghee.',
        durationMinutes: 2,
        heatLevel: 'medium',
        tip: null,
      },
    ],
    aiSuggestions: [],
    uncertainties: ['thoda sa namak'],
  };
}

describe('Component Validation, Scaling & App Failure-Recovery Journeys', () => {
  const origScrollTo = window.scrollTo;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    window.scrollTo = vi.fn();
    mockState.currentUser = null;
    mockState.listeners.clear();
    mockState.savedRecipes = [];
    mockState.saveImpl = null;
    repoSpies.saveUserRecipe.mockClear();
  });

  afterEach(() => {
    window.scrollTo = origScrollTo;
    globalThis.fetch = origFetch;
    document.body.innerHTML = '';
  });

  it('validates SettingsPage bounds, submits rounded preferences, and surfaces save errors', async () => {
    const onSave = vi.fn(async () => undefined);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    const renderSettings = (saveFn: typeof onSave) => {
      act(() => {
        root.render(
          <SettingsPage
            user={null}
            preferences={{
              preferredLanguage: 'hinglish',
              unitSystem: 'both',
              defaultServings: 4,
              katoriMl: 150,
              storeTranscriptHistory: true,
              reducedMotion: false,
            }}
            saving={false}
            onSavePreferences={saveFn}
            onSignIn={vi.fn(async () => undefined)}
            onSignOut={vi.fn(async () => undefined)}
          />
        );
      });
    };

    renderSettings(onSave);

    const katori = host.querySelector('#pref-katori') as HTMLInputElement;
    const servings = host.querySelector('#pref-servings') as HTMLInputElement;
    const form = host.querySelector('form') as HTMLFormElement;

    await act(async () => {
      setInputValue(katori, '40');
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('60 ml and 400 ml');
    expect(onSave).not.toHaveBeenCalled();

    await act(async () => {
      setInputValue(katori, '180.6');
      setInputValue(servings, '30');
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('1 and 24');

    // Valid rounded submit
    const checkboxes = host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    await act(async () => {
      setInputValue(servings, '6');
      checkboxes[0].click(); // toggle storeTranscriptHistory -> false
      checkboxes[1].click(); // toggle reducedMotion -> true
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        katoriMl: 181,
        defaultServings: 6,
        storeTranscriptHistory: false,
        reducedMotion: true,
      })
    );
    expect(host.querySelector('[role="status"]')?.textContent).toContain('Preferences updated');

    // Error path surfaces role="alert"
    const failingSave = vi.fn(async () => {
      throw new Error('Firestore offline');
    });
    renderSettings(failingSave);
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Firestore offline');

    act(() => root.unmount());
  });

  it('supports editing RecipeDetailsSection and CookingStepsSection with empty-step validation and renumbering', () => {
    let latestRecipe = makeSampleRecipe();
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    const rerender = () => {
      act(() => {
        root.render(
          <div>
            <RecipeDetailsSection
              recipe={latestRecipe}
              pendingClarificationCount={1}
              generatingImage={false}
              materiallyChanged={false}
              onUpdateRecipe={(next) => {
                latestRecipe = next;
                rerender();
              }}
            />
            <CookingStepsSection
              steps={latestRecipe.steps}
              aiSuggestions={['Serve hot']}
              uncertainties={['thoda sa namak']}
              onChangeSteps={(steps) => {
                latestRecipe = { ...latestRecipe, steps };
                rerender();
              }}
            />
          </div>
        );
      });
    };

    rerender();

    act(() => {
      (host.querySelector('button[aria-label="Edit recipe details"]') as HTMLButtonElement).click();
    });
    act(() => {
      setInputValue(host.querySelector('#edit-recipe-title') as HTMLInputElement, 'Dadi Jeera Aloo');
      setInputValue(host.querySelector('#edit-recipe-servings') as HTMLInputElement, '200');
      setInputValue(host.querySelector('#edit-recipe-prep') as HTMLInputElement, '15');
      setInputValue(host.querySelector('#edit-recipe-cook') as HTMLInputElement, '25');
    });
    expect(latestRecipe.title).toBe('Dadi Jeera Aloo');
    expect(latestRecipe.servings).toBe(100); // clamped
    expect(latestRecipe.prepTimeMinutes).toBe(15);
    expect(latestRecipe.cookTimeMinutes).toBe(25);

    const addStepBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Add Step')
    ) as HTMLButtonElement;
    act(() => addStepBtn.click());
    expect(latestRecipe.steps).toHaveLength(2);

    const doneBtn = Array.from(host.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Done'
    ) as HTMLButtonElement;
    act(() => doneBtn.click());
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('enter a cooking instruction');

    act(() => {
      setInputValue(host.querySelector('#edit-step-1') as HTMLTextAreaElement, 'Toss cubed potatoes.');
      setInputValue(
        host.querySelector('select[aria-label="Step 2 heat level"]') as HTMLSelectElement,
        'high'
      );
      setInputValue(
        host.querySelector('input[aria-label="Step 2 duration in minutes"]') as HTMLInputElement,
        '8'
      );
    });
    act(() => doneBtn.click());
    expect(latestRecipe.steps[1].instruction).toBe('Toss cubed potatoes.');
    expect(latestRecipe.steps[1].heatLevel).toBe('high');
    expect(latestRecipe.steps[1].durationMinutes).toBe(8);

    // Edit and remove step 1 -> remaining step re-indexed to 1
    act(() => {
      (host.querySelector('button[aria-label="Edit step 1"]') as HTMLButtonElement).click();
    });
    act(() => {
      (host.querySelector('button[aria-label="Remove step 1"]') as HTMLButtonElement).click();
    });
    expect(latestRecipe.steps).toHaveLength(1);
    expect(latestRecipe.steps[0].stepNumber).toBe(1);
    expect(latestRecipe.steps[0].instruction).toBe('Toss cubed potatoes.');

    act(() => root.unmount());
  });

  it('scales RecipeDetailPage servings up, down, and resets while keeping unknown salt untouched', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    act(() => {
      root.render(
        <RecipeDetailPage
          recipe={makeSampleRecipe()}
          defaultUnitSystem="both"
          onBackToLibrary={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn(async () => undefined)}
        />
      );
    });

    const inc = host.querySelector('button[aria-label="Increase servings"]') as HTMLButtonElement;
    const dec = host.querySelector('button[aria-label="Decrease servings"]') as HTMLButtonElement;

    for (let i = 0; i < 4; i++) {
      act(() => inc.click());
    }
    expect(host.textContent).toContain('500 g'); // doubled 250g -> 500g
    expect(host.textContent).toContain('To taste / Unknown');
    expect(host.querySelector('[role="note"]')?.textContent).toContain('do not scale linearly');

    act(() => dec.click());
    expect(host.textContent).toContain('437.5 g'); // 7/4 * 250 = 437.5g

    const resetBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Reset (4)')
    ) as HTMLButtonElement;
    act(() => resetBtn.click());
    expect(host.textContent).toContain('250 g');

    act(() => root.unmount());
  });

  it('prevents duplicate concurrent saves, strips transcripts when privacy preference is off, and surfaces save errors', async () => {
    mockState.currentUser = {
      uid: 'uid_maya',
      email: 'maya@kitchen.example',
      displayName: 'Maya',
      emailVerified: true,
      getIdToken: async () => 'token-maya-123456',
    };

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/recipes/extract')) {
        return new Response(JSON.stringify({ ok: true, data: makeSampleRecipe() }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ ok: false, error: 'Image skipped' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    let resolveSave!: (r: StructuredRecipe) => void;
    let firstSaveAttempt = true;
    mockState.saveImpl = (recipe, ownerId) => {
      if (firstSaveAttempt) {
        firstSaveAttempt = false;
        return new Promise<StructuredRecipe>((_resolve, reject) => {
          setTimeout(() => reject(new Error('Simulated Firestore write failure')), 30);
        });
      }
      return new Promise<StructuredRecipe>((resolve) => {
        resolveSave = (saved) => resolve(saved);
        setTimeout(() => resolveSave({ ...recipe, ownerId }), 10);
      });
    };

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    const flush = async () => {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 25));
      });
    };

    const waitFor = async <T,>(finder: () => T | null | undefined): Promise<T> => {
      for (let i = 0; i < 60; i++) {
        const val = finder();
        if (val) return val;
        await flush();
      }
      throw new Error('Timed out waiting in App failure-recovery journey');
    };

    await act(async () => {
      root.render(<App />);
    });
    await flush();

    // Go to Record -> Written -> Extract
    const recordLink = Array.from(host.querySelectorAll('nav a')).find(
      (a) => a.textContent?.trim() === 'Record'
    ) as HTMLAnchorElement;
    await act(async () => recordLink.click());
    const toggleWritten = await waitFor(() =>
      Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Prefer to type or paste instructions')
      )
    );
    await act(async () => toggleWritten.click());
    const textarea = await waitFor(
      () => host.querySelector('#written-recipe-input') as HTMLTextAreaElement | null
    );
    await act(async () => setInputValue(textarea, '250 gram aloo aur thoda sa namak'));
    const convertBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Convert Text to Structured Recipe')
    ) as HTMLButtonElement;
    await act(async () => convertBtn.click());

    await waitFor(() => (host.textContent?.includes('Nani Jeera Aloo') ? true : null));

    const saveBtn = await waitFor(() =>
      Array.from(host.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Save to Recipe Library')
      )
    );

    // Rapid double-click in same tick triggers savingRecipeInFlightRef mutex -> only 1 write!
    await act(async () => {
      saveBtn.click();
      saveBtn.click();
    });
    expect(repoSpies.saveUserRecipe).toHaveBeenCalledTimes(1);

    // Verify storeTranscriptHistory=false stripped transcripts on the saved payload
    const firstArg = repoSpies.saveUserRecipe.mock.calls[0][0] as StructuredRecipe;
    expect(firstArg.originalTranscript).toBe('');
    expect(firstArg.correctedTranscript).toBe('');
    expect(firstArg.ingredients).toHaveLength(2);

    // Wait for simulated failure notice
    await waitFor(() =>
      host.textContent?.includes('Simulated Firestore write failure') ? true : null
    );

    // Retry succeeds after failure recovery
    await act(async () => saveBtn.click());
    await waitFor(() => (host.textContent?.includes('saved to your recipe library') ? true : null));
    expect(repoSpies.saveUserRecipe).toHaveBeenCalledTimes(2);

    act(() => root.unmount());
  });
});
