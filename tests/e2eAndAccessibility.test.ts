// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiApp } from '../server/src/app';
import { createTestAuthVerifier, TEST_AUTH_HEADER } from './helpers/testAuth';
import { ClarificationDialog } from '../src/components/ClarificationDialog';
import { RecipePhotoCard } from '../src/components/RecipePhotoCard';
import { TopBar } from '../src/components/TopBar';
import { buildRecipeImagePrompt } from '../src/domain/recipeImagePrompt';
import { useVoiceRecorder } from '../src/hooks/useVoiceRecorder';
import { RecipeDetailPage } from '../src/pages/RecipeDetailPage';
import { RecipeLibraryPage } from '../src/pages/RecipeLibraryPage';
import { RecipeResultPage } from '../src/pages/RecipeResultPage';
import type { StructuredRecipe } from '../src/types/recipe';

function mount(node: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  return {
    container,
    root,
    async render(el: React.ReactElement = node) {
      await act(async () => {
        root.render(el);
      });
    },
    async unmount() {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('Voice Recorder Hook Failure & Recovery Tests', () => {
  const origMediaDevices = navigator.mediaDevices;
  const origMediaRecorder = globalThis.MediaRecorder;
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;

  afterEach(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: origMediaDevices,
      configurable: true,
    });
    (globalThis as { MediaRecorder?: typeof MediaRecorder }).MediaRecorder = origMediaRecorder;
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
  });

  it('handles microphone permission denied, empty uploads, and non-audio uploads gracefully', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError')),
      },
      configurable: true,
    });
    (globalThis as { MediaRecorder?: unknown }).MediaRecorder = class {
      static isTypeSupported() {
        return true;
      }
    };
    URL.createObjectURL = vi.fn(() => 'blob:mock-audio');
    URL.revokeObjectURL = vi.fn();

    let hookState!: ReturnType<typeof useVoiceRecorder>;
    function Harness() {
      hookState = useVoiceRecorder();
      return null;
    }

    const view = mount(React.createElement(Harness));
    await view.render();

    await act(async () => {
      await hookState.startRecording();
    });
    expect(hookState.status).toBe('error');
    expect(hookState.permission).toBe('denied');
    expect(hookState.errorMessage).toMatch(/permission was denied/i);

    // Reject empty file upload (<256 bytes)
    await act(async () => {
      hookState.loadUploadedAudio(new File([new Uint8Array(10)], 'tiny.webm', { type: 'audio/webm' }));
    });
    expect(hookState.status).toBe('error');
    expect(hookState.errorMessage).toMatch(/too small/i);

    // Reject non-audio file upload (>256 bytes) client-side before upload
    await act(async () => {
      hookState.loadUploadedAudio(
        new File([new Uint8Array(512)], 'photo.png', { type: 'image/png' })
      );
    });
    expect(hookState.status).toBe('error');
    expect(hookState.errorMessage).toMatch(/unsupported file format/i);

    // Accept valid audio file and verify reset cleanup
    await act(async () => {
      hookState.loadUploadedAudio(
        new File([new Uint8Array(512)], 'recipe.webm', { type: 'audio/webm' })
      );
    });
    expect(hookState.status).toBe('recorded');
    expect(hookState.audioUrl).toBe('blob:mock-audio');

    await act(async () => {
      hookState.resetRecording();
    });
    expect(hookState.status).toBe('idle');
    expect(hookState.audioBlob).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-audio');

    await view.unmount();
  });

  it('executes full MediaRecorder lifecycle Start -> Pause -> Resume -> Stop -> Reset cleanly', async () => {
    const stopTrack = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue({
          getTracks: () => [{ stop: stopTrack }],
        }),
      },
      configurable: true,
    });

    class MockMediaRecorder {
      static isTypeSupported() {
        return true;
      }
      state: 'inactive' | 'recording' | 'paused' = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;

      start() {
        this.state = 'recording';
      }
      pause() {
        this.state = 'paused';
      }
      resume() {
        this.state = 'recording';
      }
      requestData() {
        this.ondataavailable?.({
          data: new Blob([new Uint8Array(640)], { type: 'audio/webm' }),
        });
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({
          data: new Blob([new Uint8Array(640)], { type: 'audio/webm' }),
        });
        this.onstop?.();
      }
    }

    (globalThis as { MediaRecorder?: unknown }).MediaRecorder = MockMediaRecorder;
    URL.createObjectURL = vi.fn(() => 'blob:recorded-session');
    URL.revokeObjectURL = vi.fn();

    let hookState!: ReturnType<typeof useVoiceRecorder>;
    function Harness() {
      hookState = useVoiceRecorder();
      return null;
    }

    const view = mount(React.createElement(Harness));
    await view.render();

    await act(async () => {
      await hookState.startRecording();
    });
    expect(hookState.status).toBe('recording');
    expect(hookState.permission).toBe('granted');

    await act(async () => {
      hookState.pauseRecording();
    });
    expect(hookState.status).toBe('paused');

    await act(async () => {
      hookState.resumeRecording();
    });
    expect(hookState.status).toBe('recording');

    await act(async () => {
      hookState.stopRecording();
    });
    expect(hookState.status).toBe('recorded');
    expect(hookState.audioBlob?.size).toBeGreaterThanOrEqual(640);
    expect(hookState.audioUrl).toBe('blob:recorded-session');
    expect(stopTrack).toHaveBeenCalledTimes(1);

    await act(async () => {
      hookState.resetRecording();
    });
    expect(hookState.status).toBe('idle');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:recorded-session');

    await view.unmount();
  });
});

describe('Accessibility & Interactive E2E Workflow Tests', () => {
  const sampleRecipe: StructuredRecipe = {
    id: 'recipe_e2e_1',
    ownerId: '',
    title: 'Dal Tadka',
    description: 'Comforting homemade toor dal with cumin tempering.',
    cuisine: 'Indian Home Cooking',
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 20,
    language: 'hinglish',
    originalTranscript: 'Ek katori toor dal, ek chammach ghee, swaad anusar namak.',
    correctedTranscript: 'Ek katori toor dal, ek chammach ghee, swaad anusar namak.',
    imageKey: 'dish_dal_tadka',
    ingredients: [
      {
        id: 'ing_1',
        name: 'Toor Dal',
        spokenName: 'toor dal',
        quantity: 1,
        unit: 'katori',
        gramsEstimate: 132,
        gramsRangeMin: 113.5,
        gramsRangeMax: 150.5,
        isLiquid: false,
        provenance: 'estimated',
        originalExpression: 'ek katori toor dal',
        confidence: 'medium',
        needsClarification: true,
        clarificationQuestion: 'Confirm your katori size.',
        preparationState: 'washed',
        scalable: true,
        userNote: '',
      },
      {
        id: 'ing_2',
        name: 'Salt (Namak)',
        spokenName: 'namak',
        quantity: null,
        unit: 'to taste / as needed',
        gramsEstimate: null,
        gramsRangeMin: null,
        gramsRangeMax: null,
        isLiquid: false,
        provenance: 'unknown',
        originalExpression: 'swaad anusar namak',
        confidence: 'low',
        needsClarification: true,
        clarificationQuestion: 'Salt amount was qualitative.',
        preparationState: 'unspecified',
        scalable: false,
        userNote: '',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Pressure cook washed dal for 3 whistles.',
        durationMinutes: 12,
        heatLevel: 'medium',
        tip: null,
      },
    ],
    aiSuggestions: [],
    uncertainties: ['Salt is to taste.'],
  };

  it('supports keyboard Escape closing on TopBar mobile menu and ClarificationDialog focus management', async () => {
    const topbar = mount(
      React.createElement(TopBar, { currentPage: 'home', onNavigate: vi.fn() })
    );
    await topbar.render();

    const menuBtn = topbar.container.querySelector('button[aria-controls="mobile-primary-nav"]') as HTMLButtonElement;
    expect(menuBtn.getAttribute('aria-expanded')).toBe('false');

    await act(async () => {
      menuBtn.click();
    });
    expect(menuBtn.getAttribute('aria-expanded')).toBe('true');

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(menuBtn.getAttribute('aria-expanded')).toBe('false');
    await topbar.unmount();

    const onClose = vi.fn();
    const onConfirm = vi.fn();
    const dialogView = mount(
      React.createElement(ClarificationDialog, {
        ingredient: sampleRecipe.ingredients[1],
        defaultKatoriMl: 150,
        onClose,
        onConfirm,
      })
    );
    await dialogView.render();

    const dialogEl = dialogView.container.querySelector('[role="dialog"]');
    expect(dialogEl?.getAttribute('aria-modal')).toBe('true');
    const qtyInput = dialogView.container.querySelector('#clarify-qty') as HTMLInputElement;
    expect(document.activeElement).toBe(qtyInput);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    await dialogView.unmount();
  });

  it('completes end-to-end structured recipe editing, ingredient add/rename/remove, clarification, and scaling', async () => {
    let currentRecipe = sampleRecipe;
    let renderFn!: (el: React.ReactElement) => Promise<void>;
    const makePage = () =>
      React.createElement(RecipeResultPage, {
        recipe: currentRecipe,
        user: null,
        katoriMl: 150,
        saving: false,
        saveError: null,
        savedNotice: null,
        onUpdateRecipe: (next) => {
          currentRecipe = next;
        },
        onSaveRecipe: async () => {},
        onSignIn: async () => {},
        onOpenLibrary: () => {},
      });

    const resultView = mount(makePage());
    renderFn = resultView.render;
    await renderFn(makePage());

    // Add a missing ingredient inline
    const addIngBtn = Array.from(resultView.container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Add Ingredient')
    ) as HTMLButtonElement;
    await act(async () => {
      addIngBtn.click();
    });
    const newIngName = resultView.container.querySelector('#new-ing-name') as HTMLInputElement;
    const newIngQty = resultView.container.querySelector('#new-ing-qty') as HTMLInputElement;
    const setNativeValue = (input: HTMLInputElement, val: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, val);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    await act(async () => {
      setNativeValue(newIngName, 'Ghee');
      setNativeValue(newIngQty, '2');
    });
    const addSubmit = resultView.container.querySelector('form button[type="submit"]') as HTMLButtonElement;
    await act(async () => {
      addSubmit.click();
    });
    expect(currentRecipe.ingredients.some((i) => i.name === 'Ghee' && i.provenance === 'user_confirmed')).toBe(
      true
    );
    await renderFn(makePage());

    // Rename newly added ingredient
    const renameGhee = resultView.container.querySelector('button[aria-label="Edit name for Ghee"]') as HTMLButtonElement;
    await act(async () => {
      renameGhee.click();
    });
    const editIngName = resultView.container.querySelector('input[id^="edit-ing-name-"]') as HTMLInputElement;
    await act(async () => {
      setNativeValue(editIngName, 'Desi Ghee');
    });
    const saveNameBtn = Array.from(resultView.container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'Save Name'
    ) as HTMLButtonElement;
    await act(async () => {
      saveNameBtn.click();
    });
    expect(currentRecipe.ingredients.some((i) => i.name === 'Desi Ghee')).toBe(true);
    await renderFn(makePage());

    // Remove Desi Ghee
    const removeGhee = resultView.container.querySelector('button[aria-label="Remove Desi Ghee"]') as HTMLButtonElement;
    await act(async () => {
      removeGhee.click();
    });
    expect(currentRecipe.ingredients.some((i) => i.name === 'Desi Ghee')).toBe(false);
    await renderFn(makePage());

    // Edit recipe details inline
    const editDetailsBtn = resultView.container.querySelector('button[aria-label="Edit recipe details"]') as HTMLButtonElement;
    await act(async () => {
      editDetailsBtn.click();
    });
    const titleInput = resultView.container.querySelector('#edit-recipe-title') as HTMLInputElement;
    expect(titleInput).not.toBeNull();

    // Open clarification dialog on Salt and submit 1 tsp confirmation
    const clarifyBtns = Array.from(resultView.container.querySelectorAll('button')).filter((b) =>
      b.textContent?.includes('Clarify measurement')
    );
    expect(clarifyBtns.length).toBe(2);
    await act(async () => {
      clarifyBtns[1].click();
    });
    expect(resultView.container.querySelector('[role="dialog"]')).not.toBeNull();

    const clarifyQty = resultView.container.querySelector('#clarify-qty') as HTMLInputElement;
    const clarifyUnit = resultView.container.querySelector('#clarify-unit') as HTMLSelectElement;
    await act(async () => {
      setNativeValue(clarifyQty, '1');
      clarifyUnit.value = 'tsp';
      clarifyUnit.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const confirmSave = Array.from(resultView.container.querySelectorAll('[role="dialog"] button[type="submit"]'))[0] as HTMLButtonElement;
    await act(async () => {
      confirmSave.click();
    });
    const confirmedSalt = currentRecipe.ingredients.find((i) => i.id === 'ing_2');
    expect(confirmedSalt?.provenance).toBe('user_confirmed');
    expect(confirmedSalt?.scalable).toBe(true);
    expect(confirmedSalt?.quantity).toBe(1);

    await resultView.unmount();

    // Now render RecipeDetailPage with the confirmed recipe and test serving scaling + delete modal Escape handling
    const detailView = mount(
      React.createElement(RecipeDetailPage, {
        recipe: currentRecipe,
        defaultUnitSystem: 'both',
        onBackToLibrary: () => {},
        onEditRecipe: () => {},
        onDeleteRecipe: async () => {},
      })
    );
    await detailView.render();

    const increaseBtn = detailView.container.querySelector('button[aria-label="Increase servings"]') as HTMLButtonElement;
    for (let i = 0; i < 4; i++) {
      await act(async () => {
        increaseBtn.click();
      });
    }
    expect(detailView.container.textContent).toContain('2 katori');
    expect(detailView.container.textContent).toContain('2 tsp');
    expect(detailView.container.textContent).toContain('do not scale linearly');

    // Open delete confirmation and dismiss via Escape
    const deleteBtn = Array.from(detailView.container.querySelectorAll('button')).find((b) =>
      b.textContent?.trim() === 'Delete'
    ) as HTMLButtonElement;
    await act(async () => {
      deleteBtn.click();
    });
    expect(detailView.container.querySelector('[role="dialog"]')).not.toBeNull();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(detailView.container.querySelector('[role="dialog"]')).toBeNull();

    // Verify unit display toggle group exposes aria-pressed state transitions
    const unitGroup = detailView.container.querySelector(
      '[role="group"][aria-label="Measurement unit display mode"]'
    );
    expect(unitGroup).not.toBeNull();
    const metricBtn = Array.from(unitGroup?.querySelectorAll('button') ?? []).find(
      (b) => b.textContent?.trim().toLowerCase() === 'metric'
    ) as HTMLButtonElement;
    expect(metricBtn.getAttribute('aria-pressed')).toBe('false');
    await act(async () => {
      metricBtn.click();
    });
    expect(metricBtn.getAttribute('aria-pressed')).toBe('true');

    await detailView.unmount();

    // Verify ClarificationDialog katori preset buttons track aria-pressed cleanly
    const katoriConfirm = vi.fn();
    const katoriDialog = mount(
      React.createElement(ClarificationDialog, {
        ingredient: sampleRecipe.ingredients[0],
        defaultKatoriMl: 150,
        onClose: vi.fn(),
        onConfirm: katoriConfirm,
      })
    );
    await katoriDialog.render();
    const preset200 = Array.from(katoriDialog.container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === '200 ml'
    ) as HTMLButtonElement;
    expect(preset200.getAttribute('aria-pressed')).toBe('false');
    await act(async () => {
      preset200.click();
    });
    expect(preset200.getAttribute('aria-pressed')).toBe('true');
    await katoriDialog.unmount();

    // Verify RecipePhotoCard generating live status & accessible dish confirmation validation
    const photoStatusView = mount(
      React.createElement(RecipePhotoCard, {
        title: 'Dal Tadka',
        fallbackImageKey: 'dish_dal_tadka',
        generating: true,
      })
    );
    await photoStatusView.render();
    expect(photoStatusView.container.querySelector('[role="status"]')?.textContent).toContain(
      'Creating your recipe photograph'
    );
    await photoStatusView.unmount();

    const confirmSpy = vi.fn();
    const photoAmbiguousView = mount(
      React.createElement(RecipePhotoCard, {
        title: 'AB',
        fallbackImageKey: 'dish_dal_tadka',
        imageMetadata: {
          imageId: null,
          status: 'ambiguous',
          source: 'curated_reference',
          provider: 'google-gemini-interactions',
          model: 'gemini-3.1-flash-lite-image',
          prompt: '',
          altText: 'AB',
          fingerprint: 'fp',
          errorMessage: 'Confirm the exact dish name.',
        },
        onConfirmDishName: confirmSpy,
      })
    );
    await photoAmbiguousView.render();
    const confirmSubmit = photoAmbiguousView.container.querySelector(
      'form button[type="submit"]'
    ) as HTMLButtonElement;
    await act(async () => {
      confirmSubmit.click();
    });
    const dishInput = photoAmbiguousView.container.querySelector(
      'input[aria-label="Confirm dish name for photograph"]'
    ) as HTMLInputElement;
    expect(dishInput.getAttribute('aria-invalid')).toBe('true');
    expect(dishInput.getAttribute('aria-describedby')).toBe('dish-confirm-error');
    expect(photoAmbiguousView.container.querySelector('#dish-confirm-error')?.getAttribute('role')).toBe(
      'alert'
    );
    expect(confirmSpy).not.toHaveBeenCalled();
    await photoAmbiguousView.unmount();

    // Verify RecipeLibraryPage rejects unsafe SVG data-URL thumbnails and falls back to CulinaryImage
    const libUnsafeView = mount(
      React.createElement(RecipeLibraryPage, {
        user: { uid: 'u1', email: 'cook@example.com' } as never,
        authReady: true,
        recipes: [sampleRecipe],
        recipeImagesById: {
          [sampleRecipe.id]: {
            id: 'img_bad',
            recipeId: sampleRecipe.id,
            dataUrl: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
            mimeType: 'image/webp',
            width: 512,
            height: 384,
            byteSize: 200,
            provider: 'test',
            model: 'test',
            prompt: 'test',
            altText: 'Bad SVG',
            fingerprint: 'fp',
          },
        },
        loading: false,
        error: null,
        onRetryLoad: vi.fn(),
        onSignIn: async () => {},
        onOpenRecipe: vi.fn(),
        onEditRecipe: vi.fn(),
        onDeleteRecipe: async () => {},
        onGoRecord: vi.fn(),
      })
    );
    await libUnsafeView.render();
    const imgEl = libUnsafeView.container.querySelector('img') as HTMLImageElement;
    expect(imgEl.getAttribute('src')).not.toContain('svg+xml');
    expect(imgEl.getAttribute('src')).toContain('/src/assets/images/');
    await libUnsafeView.unmount();
  });

  it(
    'verifies live 10-dish multi-regional Hinglish and Devanagari Hindi extraction + DSLR prompt quality when GEMINI_API_KEY is set',
    async () => {
      if (!process.env.GEMINI_API_KEY) {
        return;
      }

      const app = createApiApp({ authVerifier: createTestAuthVerifier() });
      const dishes = [
        {
          label: 'Chhattisgarhi-style chicken masala',
          language: 'hinglish',
          transcript:
            'Chhattisgarhi style chicken masala banane ke liye 500 gram chicken lena, do bada chammach sarson ka tel garam karna, do pyaaz slice karke bhunna, ek chammach lahsun paste, thoda sa haldi, swaad anusar namak aur dhaniya patta dal kar slow flame par paka lena.',
        },
        {
          label: 'Aloo paratha',
          language: 'hinglish',
          transcript:
            'Aloo paratha ke liye do katori atta goondh lena, teen uble aloo mash karke usme ek hari mirch, aadha chammach jeera aur swaad anusar namak milana, phir tawa par ek chammach ghee laga kar golden brown sek lena.',
        },
        {
          label: 'Dal tadka',
          language: 'hinglish',
          transcript:
            'Dal tadka banane ke liye ek katori toor dal dho kar teen glass paani, aadha chammach haldi aur thoda namak dal kar pressure cook karna, phir ek chammach ghee aur aadha chammach jeera ka tadka lagana.',
        },
        {
          label: 'Vegetable pulao',
          language: 'hinglish',
          transcript:
            'Veg pulao ke liye do katori basmati chawal bhigo dena, kadai mein do chammach tel garam karke ek mutthi matar, ek gajar aur khade masale bhunna, chawal aur teen katori paani aur swaad anusar namak dal kar dhak ke paka lena.',
        },
        {
          label: 'Homemade paneer curry',
          language: 'hinglish',
          transcript:
            'Homemade paneer curry ke liye 250 gram paneer ke tukde kaat lena, do tamatar aur do pyaaz ka masala do chammach tel mein bhunna, thoda sa garam masala, ek chutki kasuri methi aur zaroorat ke hisaab se paani dal kar 10 minute simmer karna.',
        },
        {
          label: 'Moong Dal Khichdi (Devanagari Hindi)',
          language: 'hi',
          transcript:
            'मूंग दाल खिचड़ी बनाने के लिए एक कटोरी चावल और आधी कटोरी मूंग दाल धो लें। कुकर में एक बड़ा चम्मच देसी घी गर्म करके आधा चम्मच जीरा, आधा चम्मच हल्दी, थोड़ा सा नमक और चार कटोरी पानी डालकर तीन सीटी आने तक पकाएं।',
        },
        {
          label: 'Punjabi Chole Masala',
          language: 'hinglish',
          transcript:
            'Chole masala ke liye ek katori safed chana raat bhar bhigo kar ubal lena, kadai mein do bada chammach tel garam karke do pyaaz, do tamatar, ek chammach adrak lahsun paste, do chammach chole masala aur swaad anusar namak daal kar 15 minute dhimi aanch par pakana.',
        },
        {
          label: 'Gujarati Steamed Khaman Dhokla',
          language: 'hinglish',
          transcript:
            'Dhokla banane ke liye ek katori besan mein ek chammach nimbu ka ras, aadha chammach haldi, ek chammach adrak mirch paste, thoda sa namak aur paani milakar batter banana, phir 15 minute steam karke rai aur kadi patta ka tadka dalna.',
        },
        {
          label: 'South Indian Tomato Rasam',
          language: 'hinglish',
          transcript:
            'Rasam ke liye teen pake tamatar mash karke, ek chammach rasam powder, ek chutki hing, aadha chammach haldi, swaad anusar namak aur do glass paani ubalna, phir ek chammach ghee mein rai, sukhi lal mirch aur kadi patta ka tadka lagana.',
        },
        {
          label: 'Bengali Style Aloo Posto',
          language: 'hinglish',
          transcript:
            'Aloo posto ke liye char aloo chote tukdo mein kaat lena, do bada chammach posto yani khuskhus aur do hari mirch pees lena, kadai mein do chammach sarson ka tel garam karke aadha chammach kalonji dalna, aloo aur posto paste ke saath thoda sa namak dal kar paka lena.',
        },
      ];

      // Run in gentle pairs with 1 transient 503 retry to avoid Gemini API concurrency throttling
      const results: StructuredRecipe[] = [];
      for (let idx = 0; idx < dishes.length; idx += 2) {
        const pair = dishes.slice(idx, idx + 2);
        const pairOut = await Promise.all(
          pair.map(async (dish) => {
            let res = await request(app)
              .post('/api/recipes/extract')
              .set('Authorization', TEST_AUTH_HEADER)
              .send({
                transcript: dish.transcript,
                language: dish.language,
                katoriMl: 150,
                defaultServings: 4,
              });
            for (let retry = 0; retry < 2 && (res.status === 503 || res.status === 504); retry += 1) {
              await new Promise((r) => setTimeout(r, 1500 * (retry + 1)));
              res = await request(app)
                .post('/api/recipes/extract')
                .set('Authorization', TEST_AUTH_HEADER)
                .send({
                  transcript: dish.transcript,
                  language: dish.language,
                  katoriMl: 150,
                  defaultServings: 4,
                });
            }

            expect(res.status, `${dish.label} failed: ${JSON.stringify(res.body)}`).toBe(200);
            expect(res.body.ok).toBe(true);
            const recipe = res.body.data as StructuredRecipe;
            expect(recipe.ingredients.length).toBeGreaterThanOrEqual(3);
            expect(recipe.steps.length).toBeGreaterThanOrEqual(1);

            const promptPlan = buildRecipeImagePrompt({
              title: recipe.title,
              cuisine: recipe.cuisine,
              ingredients: recipe.ingredients,
              steps: recipe.steps,
              uncertainties: recipe.uncertainties,
            });
            expect(promptPlan.isAmbiguous).toBe(false);
            expect(promptPlan.prompt).toContain('1. Dish:');
            expect(promptPlan.prompt).toContain('9. Strict exclusions:');
            return recipe;
          })
        );
        results.push(...pairOut);
      }

      expect(results).toHaveLength(10);
    },
    300_000
  );
});
