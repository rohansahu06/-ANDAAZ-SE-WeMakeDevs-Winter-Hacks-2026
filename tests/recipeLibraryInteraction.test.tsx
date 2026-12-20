// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { User } from 'firebase/auth';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipeLibraryPage } from '../src/pages/RecipeLibraryPage';
import type { RecipeImageRecord, StructuredRecipe } from '../src/types/recipe';

let container: HTMLDivElement | null = null;
let root: ReturnType<typeof createRoot> | null = null;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  if (root && container) {
    act(() => {
      root!.unmount();
    });
    container.remove();
  }
  container = null;
  root = null;
  vi.restoreAllMocks();
  vi.clearAllTimers();
});

const MOCK_USER: User = {
  uid: 'user_recipe_test',
  email: 'dadi@andaaz.test',
  displayName: 'Dadi',
  emailVerified: true,
  isAnonymous: false,
  metadata: {},
  providerData: [],
  refreshToken: 'mock-refresh',
  tenantId: null,
  delete: vi.fn(),
  getIdToken: vi.fn().mockResolvedValue('token'),
  getIdTokenResult: vi.fn(),
  reload: vi.fn(),
  toJSON: vi.fn(),
  phoneNumber: null,
  photoURL: null,
  providerId: 'firebase',
};

const MOCK_RECIPES: StructuredRecipe[] = [
  {
    id: 'recipe-biryani-1',
    ownerId: 'user_recipe_test',
    title: 'Dum Biryani',
    description: 'Hyderabadi style slow cooked rice',
    cuisine: 'Hyderabadi',
    servings: 6,
    prepTimeMinutes: 30,
    cookTimeMinutes: 45,
    language: 'hinglish',
    originalTranscript: 'Do katori basmati chawal aur aadha kilo gosht...',
    correctedTranscript: 'Do katori basmati chawal aur aadha kilo gosht...',
    imageKey: 'uploaded_biryani_journal',
    ingredients: [
      {
        id: 'ing-1',
        name: 'Basmati Rice',
        spokenName: 'basmati chawal',
        quantity: 2,
        unit: 'katori',
        gramsEstimate: 380,
        gramsRangeMin: 360,
        gramsRangeMax: 400,
        isLiquid: false,
        provenance: 'estimated',
        originalExpression: 'do katori basmati chawal',
        confidence: 'high',
        needsClarification: false,
        preparationState: 'washed and soaked',
        clarificationQuestion: null,
        scalable: true,
        userNote: '',
      },
      {
        id: 'ing-2',
        name: 'Garam Masala',
        spokenName: 'garam masala',
        quantity: null,
        unit: 'to taste',
        gramsEstimate: null,
        gramsRangeMin: null,
        gramsRangeMax: null,
        isLiquid: false,
        provenance: 'unknown',
        originalExpression: 'thoda sa garam masala',
        confidence: 'low',
        needsClarification: true,
        preparationState: 'ground',
        clarificationQuestion: 'How much garam masala?',
        scalable: false,
        userNote: '',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Soak rice for 30 minutes',
        durationMinutes: 30,
        heatLevel: 'low',
        tip: 'Long grain rice expands best',
      },
    ],
    aiSuggestions: [],
    uncertainties: ['Garam masala quantity was to-taste'],
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-10T15:00:00.000Z',
  },
  {
    id: 'recipe-tadka-2',
    ownerId: 'user_recipe_test',
    title: 'Arhar Dal Tadka',
    description: 'Comfort yellow lentils with garlic cumin tadka',
    cuisine: 'North Indian',
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 20,
    language: 'hi',
    originalTranscript: 'Ek katori arhar dal cooker mein teen seeti lagao...',
    correctedTranscript: 'Ek katori arhar dal cooker mein teen seeti lagao...',
    imageKey: 'dish_dal_tadka',
    ingredients: [
      {
        id: 'ing-3',
        name: 'Toor Dal',
        spokenName: 'arhar dal',
        quantity: 1,
        unit: 'katori',
        gramsEstimate: 190,
        gramsRangeMin: 180,
        gramsRangeMax: 200,
        isLiquid: false,
        provenance: 'estimated',
        originalExpression: 'ek katori arhar dal',
        confidence: 'high',
        needsClarification: false,
        preparationState: 'washed',
        clarificationQuestion: null,
        scalable: true,
        userNote: '',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Pressure cook dal with turmeric and salt',
        durationMinutes: 15,
        heatLevel: 'medium',
        tip: '3 whistles on medium flame',
      },
    ],
    aiSuggestions: [],
    uncertainties: [],
    createdAt: '2026-03-05T12:00:00.000Z',
    updatedAt: '2026-03-12T18:00:00.000Z',
  },
  {
    id: 'recipe-paneer-3',
    ownerId: 'user_recipe_test',
    title: 'Shahi Paneer',
    description: 'Mughlai rich cottage cheese gravy',
    cuisine: 'Mughlai',
    servings: 4,
    prepTimeMinutes: 15,
    cookTimeMinutes: 15,
    language: 'en',
    originalTranscript: 'Dice 250 grams paneer and simmer in cashew gravy...',
    correctedTranscript: 'Dice 250 grams paneer and simmer in cashew gravy...',
    imageKey: 'dish_paneer_masala',
    imageMetadata: {
      imageId: 'img_shahi_paneer',
      source: 'ai_generated',
      status: 'ready',
      provider: 'imagen-3.0-generate-002',
      model: 'imagen-3.0',
      prompt: 'A shallow copper kadai with shahi paneer garnished with ginger juliennes',
      altText: 'Shahi Paneer in copper kadai',
      fingerprint: 'fp_shahi_paneer',
    },
    ingredients: [
      {
        id: 'ing-4',
        name: 'Paneer',
        spokenName: 'paneer',
        quantity: 250,
        unit: 'g',
        gramsEstimate: 250,
        gramsRangeMin: 240,
        gramsRangeMax: 260,
        isLiquid: false,
        provenance: 'explicit',
        originalExpression: '250 grams paneer',
        confidence: 'high',
        needsClarification: false,
        preparationState: 'cubed',
        clarificationQuestion: null,
        scalable: true,
        userNote: '',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Gently fold paneer cubes into simmering gravy',
        durationMinutes: 5,
        heatLevel: 'low',
        tip: 'Do not overcook or paneer turns rubbery',
      },
    ],
    aiSuggestions: [],
    uncertainties: [],
    createdAt: '2026-03-02T08:00:00.000Z',
    updatedAt: '2026-03-08T09:00:00.000Z',
  },
];

function setReactInputValue(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto =
    element instanceof HTMLInputElement
      ? window.HTMLInputElement.prototype
      : window.HTMLSelectElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('RecipeLibraryPage Interaction Suite', () => {
  it('renders checking session when authReady is false', () => {
    act(() => {
      root!.render(
        <RecipeLibraryPage
          user={null}
          authReady={false}
          recipes={[]}
          loading={false}
          error={null}
          onRetryLoad={vi.fn()}
          onSignIn={vi.fn()}
          onOpenRecipe={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn()}
          onGoRecord={vi.fn()}
        />
      );
    });

    expect(container!.textContent).toContain('Checking your library session...');
  });

  it('renders sign in prompt when user is not logged in and handles onSignIn and onGoRecord', async () => {
    const handleSignIn = vi.fn().mockResolvedValue(undefined);
    const handleGoRecord = vi.fn();

    act(() => {
      root!.render(
        <RecipeLibraryPage
          user={null}
          authReady={true}
          recipes={[]}
          loading={false}
          error={null}
          onRetryLoad={vi.fn()}
          onSignIn={handleSignIn}
          onOpenRecipe={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn()}
          onGoRecord={handleGoRecord}
        />
      );
    });

    expect(container!.textContent).toContain('Sign in to access your saved family recipes');

    const signInBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Sign in with Google')
    );
    expect(signInBtn).toBeDefined();
    await act(async () => {
      signInBtn!.click();
    });
    expect(handleSignIn).toHaveBeenCalledTimes(1);

    const recordFirstBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Record a Recipe First')
    );
    expect(recordFirstBtn).toBeDefined();
    act(() => {
      recordFirstBtn!.click();
    });
    expect(handleGoRecord).toHaveBeenCalledTimes(1);
  });

  it('renders loading skeletons and error banner with retry button', () => {
    const handleRetry = vi.fn();

    act(() => {
      root!.render(
        <RecipeLibraryPage
          user={MOCK_USER}
          authReady={true}
          recipes={[]}
          loading={true}
          error={null}
          onRetryLoad={handleRetry}
          onSignIn={vi.fn()}
          onOpenRecipe={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn()}
          onGoRecord={vi.fn()}
        />
      );
    });

    const statusEl = container!.querySelector('[role="status"]');
    expect(statusEl).toBeDefined();
    expect(statusEl?.querySelectorAll('.animate-pulse').length).toBe(3);

    act(() => {
      root!.render(
        <RecipeLibraryPage
          user={MOCK_USER}
          authReady={true}
          recipes={[]}
          loading={false}
          error="Failed to load Firestore library."
          onRetryLoad={handleRetry}
          onSignIn={vi.fn()}
          onOpenRecipe={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn()}
          onGoRecord={vi.fn()}
        />
      );
    });

    const alert = container!.querySelector('[role="alert"]');
    expect(alert).toBeDefined();
    expect(alert!.textContent).toContain('Failed to load Firestore library.');

    const retryBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Retry Loading Library')
    );
    expect(retryBtn).toBeDefined();
    act(() => {
      retryBtn!.click();
    });
    expect(handleRetry).toHaveBeenCalledTimes(1);
  });

  it('renders empty library banner and handles record first recipe CTA', () => {
    const handleGoRecord = vi.fn();

    act(() => {
      root!.render(
        <RecipeLibraryPage
          user={MOCK_USER}
          authReady={true}
          recipes={[]}
          loading={false}
          error={null}
          onRetryLoad={vi.fn()}
          onSignIn={vi.fn()}
          onOpenRecipe={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn()}
          onGoRecord={handleGoRecord}
        />
      );
    });

    expect(container!.textContent).toContain('Your recipe library is empty');
    const recordBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Record Your First Recipe')
    );
    expect(recordBtn).toBeDefined();
    act(() => {
      recordBtn!.click();
    });
    expect(handleGoRecord).toHaveBeenCalledTimes(1);
  });

  it('renders populated recipes with headers, open, edit, and generated thumbnail fallback', () => {
    const handleOpen = vi.fn();
    const handleEdit = vi.fn();
    const handleGoRecord = vi.fn();

    const recipeImagesById: Record<
      string,
      Omit<RecipeImageRecord, 'ownerId' | 'createdAt' | 'updatedAt'>
    > = {
      'recipe-paneer-3': {
        id: 'img_shahi_paneer',
        recipeId: 'recipe-paneer-3',
        dataUrl: 'data:image/webp;base64,UklGRkAAAABXRUJQVlA4IDQAAADwAQCdASoBAAEAAkA4JaQAA3AA/vuUAAA=',
        mimeType: 'image/webp',
        width: 1200,
        height: 900,
        byteSize: 1024,
        provider: 'imagen-3.0-generate-002',
        model: 'imagen-3.0',
        prompt: 'A shallow copper kadai with shahi paneer garnished with ginger juliennes',
        altText: 'Shahi Paneer in copper kadai',
        fingerprint: 'fp_shahi_paneer',
      },
    };

    act(() => {
      root!.render(
        <RecipeLibraryPage
          user={MOCK_USER}
          authReady={true}
          recipes={MOCK_RECIPES}
          recipeImagesById={recipeImagesById}
          loading={false}
          error={null}
          onRetryLoad={vi.fn()}
          onSignIn={vi.fn()}
          onOpenRecipe={handleOpen}
          onEditRecipe={handleEdit}
          onDeleteRecipe={vi.fn()}
          onGoRecord={handleGoRecord}
        />
      );
    });

    expect(container!.textContent).toContain('My Recipe Library · dadi@andaaz.test');
    expect(container!.textContent).toContain('Saved Family Recipes (3)');

    const recordNewBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Record New Recipe')
    );
    expect(recordNewBtn).toBeDefined();
    act(() => {
      recordNewBtn!.click();
    });
    expect(handleGoRecord).toHaveBeenCalledTimes(1);

    expect(container!.textContent).toContain('Dum Biryani');
    expect(container!.textContent).toContain('Arhar Dal Tadka');
    expect(container!.textContent).toContain('Shahi Paneer');
    expect(container!.textContent).toContain('1 to clarify');

    // Trigger open
    const openBiryaniBtn = container!.querySelector('button[aria-label="Open Dum Biryani"]') as HTMLButtonElement;
    expect(openBiryaniBtn).toBeDefined();
    act(() => {
      openBiryaniBtn.click();
    });
    expect(handleOpen).toHaveBeenCalledWith(MOCK_RECIPES[0]);

    // Trigger edit
    const editButtons = Array.from(container!.querySelectorAll('button')).filter(
      (b) => b.textContent?.trim() === 'Edit'
    );
    expect(editButtons.length).toBe(3);
    act(() => {
      editButtons[0].click();
    });
    // Default sort is newest updated (Arhar Dal is newest 2026-03-12)
    expect(handleEdit).toHaveBeenCalledWith(MOCK_RECIPES[1]);

    // Check generated image rendering
    const img = container!.querySelector('img[alt="Shahi Paneer in copper kadai"]') as HTMLImageElement;
    expect(img).toBeDefined();
    expect(img.src).toBe(recipeImagesById['recipe-paneer-3'].dataUrl);

    // Trigger image load error and verify it switches back to default culinary image
    act(() => {
      img.dispatchEvent(new Event('error'));
    });
    const fallbackImg = container!.querySelector('img[alt="Shahi Paneer in copper kadai"]');
    expect(fallbackImg).toBeNull();
  });

  it('debounces search input and filters recipes by title, cuisine, and ingredients', () => {
    vi.useFakeTimers();

    act(() => {
      root!.render(
        <RecipeLibraryPage
          user={MOCK_USER}
          authReady={true}
          recipes={MOCK_RECIPES}
          loading={false}
          error={null}
          onRetryLoad={vi.fn()}
          onSignIn={vi.fn()}
          onOpenRecipe={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn()}
          onGoRecord={vi.fn()}
        />
      );
    });

    const searchInput = container!.querySelector('input[type="search"]') as HTMLInputElement;
    expect(searchInput).toBeDefined();

    act(() => {
      setReactInputValue(searchInput, 'paneer');
    });

    // Before debounce timer expires, all recipes still shown
    expect(container!.textContent).toContain('Dum Biryani');

    // Advance debounce timer 200ms
    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(container!.textContent).not.toContain('Dum Biryani');
    expect(container!.textContent).not.toContain('Arhar Dal Tadka');
    expect(container!.textContent).toContain('Shahi Paneer');

    // Search with zero matches
    act(() => {
      setReactInputValue(searchInput, 'nonexistent dish xyz');
      vi.advanceTimersByTime(200);
    });

    expect(container!.textContent).toContain('No saved recipes match “nonexistent dish xyz”');

    // Clear search & filters
    const clearBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Clear search & filters')
    );
    expect(clearBtn).toBeDefined();

    act(() => {
      clearBtn!.click();
    });
    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(container!.textContent).toContain('Dum Biryani');
    expect(container!.textContent).toContain('Arhar Dal Tadka');
    expect(container!.textContent).toContain('Shahi Paneer');

    vi.useRealTimers();
  });

  it('filters by language and sorts by title A-Z and quickest to cook', () => {
    act(() => {
      root!.render(
        <RecipeLibraryPage
          user={MOCK_USER}
          authReady={true}
          recipes={MOCK_RECIPES}
          loading={false}
          error={null}
          onRetryLoad={vi.fn()}
          onSignIn={vi.fn()}
          onOpenRecipe={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn()}
          onGoRecord={vi.fn()}
        />
      );
    });

    const langSelect = container!.querySelector('select[aria-label="Filter by language"]') as HTMLSelectElement;
    expect(langSelect).toBeDefined();

    act(() => {
      setReactInputValue(langSelect, 'hi');
    });

    expect(container!.textContent).toContain('Arhar Dal Tadka');
    expect(container!.textContent).not.toContain('Dum Biryani');
    expect(container!.textContent).not.toContain('Shahi Paneer');

    // Reset language
    act(() => {
      setReactInputValue(langSelect, 'all');
    });
    expect(container!.textContent).toContain('Dum Biryani');

    // Sort by Title A-Z
    const sortSelect = container!.querySelector('select[aria-label="Sort recipes"]') as HTMLSelectElement;
    expect(sortSelect).toBeDefined();

    act(() => {
      setReactInputValue(sortSelect, 'title');
    });

    const h2Elements = Array.from(container!.querySelectorAll('article h2')).map((h) => h.textContent?.trim());
    expect(h2Elements).toEqual(['Arhar Dal Tadka', 'Dum Biryani', 'Shahi Paneer']);

    // Sort by Quickest to cook
    act(() => {
      setReactInputValue(sortSelect, 'quickest');
    });
    const h2Quickest = Array.from(container!.querySelectorAll('article h2')).map((h) => h.textContent?.trim());
    expect(h2Quickest[h2Quickest.length - 1]).toBe('Dum Biryani');
  });

  it('handles delete workflow with cancellation, error handling, and confirmation', async () => {
    const handleDeleteRecipe = vi
      .fn()
      .mockRejectedValueOnce(new Error('Firestore permission denied'))
      .mockResolvedValueOnce(undefined);

    act(() => {
      root!.render(
        <RecipeLibraryPage
          user={MOCK_USER}
          authReady={true}
          recipes={MOCK_RECIPES}
          loading={false}
          error={null}
          onRetryLoad={vi.fn()}
          onSignIn={vi.fn()}
          onOpenRecipe={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={handleDeleteRecipe}
          onGoRecord={vi.fn()}
        />
      );
    });

    const deleteBiryaniBtn = container!.querySelector(
      'button[aria-label="Delete Dum Biryani"]'
    ) as HTMLButtonElement;
    expect(deleteBiryaniBtn).toBeDefined();

    act(() => {
      deleteBiryaniBtn.click();
    });

    expect(container!.textContent).toContain('Delete "Dum Biryani"?');

    // Cancel deletion
    const cancelBtn = Array.from(container!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cancel'
    );
    expect(cancelBtn).toBeDefined();
    act(() => {
      cancelBtn!.click();
    });

    expect(container!.textContent).not.toContain('Delete "Dum Biryani"?');
    expect(handleDeleteRecipe).not.toHaveBeenCalled();

    // Reopen and confirm (first attempt rejects with error)
    act(() => {
      deleteBiryaniBtn.click();
    });

    const confirmBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Confirm Delete')
    );
    expect(confirmBtn).toBeDefined();

    await act(async () => {
      confirmBtn!.click();
    });

    expect(handleDeleteRecipe).toHaveBeenCalledWith('recipe-biryani-1');
    expect(container!.textContent).toContain('Firestore permission denied');

    // Retry confirm (second attempt resolves)
    await act(async () => {
      confirmBtn!.click();
    });

    expect(handleDeleteRecipe).toHaveBeenCalledTimes(2);
    expect(container!.textContent).not.toContain('Delete "Dum Biryani"?');
  });

  it('renders pagination controls and handles load more click and error', () => {
    const handleLoadMore = vi.fn();

    act(() => {
      root!.render(
        <RecipeLibraryPage
          user={MOCK_USER}
          authReady={true}
          recipes={MOCK_RECIPES}
          loading={false}
          hasMore={true}
          loadingMore={false}
          loadMoreError={null}
          onLoadMore={handleLoadMore}
          error={null}
          onRetryLoad={vi.fn()}
          onSignIn={vi.fn()}
          onOpenRecipe={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn()}
          onGoRecord={vi.fn()}
        />
      );
    });

    const loadMoreBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Load More Recipes')
    );
    expect(loadMoreBtn).toBeDefined();
    expect((loadMoreBtn as HTMLButtonElement).disabled).toBe(false);

    act(() => {
      loadMoreBtn!.click();
    });
    expect(handleLoadMore).toHaveBeenCalledTimes(1);

    // Re-render with loadingMore=true and loadMoreError
    act(() => {
      root!.render(
        <RecipeLibraryPage
          user={MOCK_USER}
          authReady={true}
          recipes={MOCK_RECIPES}
          loading={false}
          hasMore={true}
          loadingMore={true}
          loadMoreError="Could not load more items."
          onLoadMore={handleLoadMore}
          error={null}
          onRetryLoad={vi.fn()}
          onSignIn={vi.fn()}
          onOpenRecipe={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn()}
          onGoRecord={vi.fn()}
        />
      );
    });

    expect(container!.textContent).toContain('Loading more recipes...');
    expect(container!.textContent).toContain('Could not load more items.');
    const disabledBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Loading more recipes...')
    );
    expect((disabledBtn as HTMLButtonElement).disabled).toBe(true);
  });
});
