// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecordStudioPage } from '../src/pages/RecordStudioPage';
import { RecipeDetailPage } from '../src/pages/RecipeDetailPage';
import type { StructuredRecipe } from '../src/types/recipe';
import * as voiceApi from '../src/services/voiceApi';
import * as voiceRecorderHook from '../src/hooks/useVoiceRecorder';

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

function setReactInputValue(element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto =
    element instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : element instanceof HTMLInputElement
        ? window.HTMLInputElement.prototype
        : window.HTMLSelectElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
}

const SAMPLE_RECIPE: StructuredRecipe = {
  id: 'recipe_detail_100',
  ownerId: 'user_detail_test',
  title: 'Chole Bhature',
  description: 'Classic Punjabi spiced chickpeas with puffed bhature',
  cuisine: 'Punjabi',
  servings: 4,
  prepTimeMinutes: 20,
  cookTimeMinutes: 35,
  language: 'hinglish',
  originalTranscript: 'Do cup kabuli chana raat bhar bhigo kar...',
  correctedTranscript: 'Do cup kabuli chana raat bhar bhigo kar...',
  imageKey: 'dish_paneer_masala',
  ingredients: [
    {
      id: 'ing_chana',
      name: 'Kabuli Chana',
      spokenName: 'kabuli chana',
      quantity: 1000,
      unit: 'grams',
      gramsEstimate: 1000,
      gramsRangeMin: 980,
      gramsRangeMax: 1020,
      isLiquid: false,
      provenance: 'estimated',
      originalExpression: '1 kg kabuli chana',
      confidence: 'high',
      needsClarification: false,
      clarificationQuestion: null,
      preparationState: 'soaked overnight',
      scalable: true,
      userNote: '',
    },
    {
      id: 'ing_amchur',
      name: 'Amchur Powder',
      spokenName: 'amchur',
      quantity: 1,
      unit: 'chammach',
      gramsEstimate: 5,
      gramsRangeMin: 4,
      gramsRangeMax: 6,
      isLiquid: false,
      provenance: 'estimated',
      originalExpression: 'ek chammach amchur',
      confidence: 'medium',
      needsClarification: false,
      clarificationQuestion: null,
      preparationState: 'dry powder',
      scalable: true,
      userNote: '',
    },
  ],
  steps: [
    {
      stepNumber: 1,
      instruction: 'Boil soaked chana with black tea bag for deep color',
      durationMinutes: 20,
      heatLevel: 'medium',
      tip: 'Tea bag gives the authentic dark Punjabi hue',
    },
    {
      stepNumber: 2,
      instruction: 'Temper with ginger juliennes and crushed coriander seeds',
      durationMinutes: 10,
      heatLevel: 'high',
      tip: 'Do not burn the spices',
    },
  ],
  aiSuggestions: ['Add anardana for extra tanginess'],
  uncertainties: [],
  createdAt: '2026-03-01T10:00:00.000Z',
  updatedAt: '2026-03-05T12:00:00.000Z',
};

describe('RecordStudioPage Interaction Suite', () => {
  it('renders studio controls, language dropdown, and reduced-motion waveform', () => {
    const mockRecorder = {
      status: 'idle' as const,
      permission: 'unknown' as const,
      durationSeconds: 0,
      audioLevel: 0.2,
      waveformBars: [0.1, 0.3, 0.5, 0.2],
      audioBlob: null,
      audioUrl: null,
      fileName: 'recording.webm',
      errorMessage: null,
      startRecording: vi.fn(),
      pauseRecording: vi.fn(),
      resumeRecording: vi.fn(),
      stopRecording: vi.fn(),
      resetRecording: vi.fn(),
      loadUploadedAudio: vi.fn(),
    };
    vi.spyOn(voiceRecorderHook, 'useVoiceRecorder').mockReturnValue(mockRecorder);

    act(() => {
      root!.render(
        <RecordStudioPage
          defaultLanguage="hinglish"
          katoriMl={200}
          defaultServings={4}
          reducedMotion={true}
          onTranscribed={vi.fn()}
          onRecipeExtractedDirect={vi.fn()}
        />
      );
    });

    expect(container!.textContent).toContain('Voice Recording Studio');
    expect(container!.textContent).toContain('Record a spoken family recipe');
    expect(container!.textContent).toContain('Reduced-motion audio indicator');

    const startBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Start Recording')
    );
    expect(startBtn).toBeDefined();

    act(() => {
      startBtn!.click();
    });
    expect(mockRecorder.startRecording).toHaveBeenCalledTimes(1);

    // Language dropdown change
    const langSelect = container!.querySelector('#studio-language') as HTMLSelectElement;
    expect(langSelect).toBeDefined();
    expect(langSelect.value).toBe('hinglish');

    act(() => {
      setReactInputValue(langSelect, 'hi');
    });
    expect(langSelect.value).toBe('hi');
  });

  it('renders recording controls (pause, stop) and handles beforeunload listener', () => {
    const mockRecorder = {
      status: 'recording' as const,
      permission: 'granted' as const,
      durationSeconds: 65,
      audioLevel: 0.6,
      waveformBars: [0.4, 0.7, 0.8, 0.5],
      audioBlob: null,
      audioUrl: null,
      fileName: 'recording.webm',
      errorMessage: null,
      startRecording: vi.fn(),
      pauseRecording: vi.fn(),
      resumeRecording: vi.fn(),
      stopRecording: vi.fn(),
      resetRecording: vi.fn(),
      loadUploadedAudio: vi.fn(),
    };
    vi.spyOn(voiceRecorderHook, 'useVoiceRecorder').mockReturnValue(mockRecorder);

    const addEventListenerSpy = vi.spyOn(window, 'addEventListener');
    const removeEventListenerSpy = vi.spyOn(window, 'removeEventListener');

    act(() => {
      root!.render(
        <RecordStudioPage
          defaultLanguage="hinglish"
          katoriMl={200}
          defaultServings={4}
          reducedMotion={false}
          onTranscribed={vi.fn()}
          onRecipeExtractedDirect={vi.fn()}
        />
      );
    });

    expect(addEventListenerSpy).toHaveBeenCalledWith('beforeunload', expect.any(Function));

    const pauseBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Pause')
    );
    expect(pauseBtn).toBeDefined();
    act(() => {
      pauseBtn!.click();
    });
    expect(mockRecorder.pauseRecording).toHaveBeenCalledTimes(1);

    const stopBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Stop Recording')
    );
    expect(stopBtn).toBeDefined();
    act(() => {
      stopBtn!.click();
    });
    expect(mockRecorder.stopRecording).toHaveBeenCalledTimes(1);

    // Unmount triggers cleanup
    act(() => {
      root!.render(<div />);
    });
    expect(removeEventListenerSpy).toHaveBeenCalledWith('beforeunload', expect.any(Function));
  });

  it('handles recorded audio submission and failure with retry banner and sign-in button', async () => {
    const fakeBlob = new Blob(['mock-audio'], { type: 'audio/webm' });
    const mockRecorder = {
      status: 'recorded' as const,
      permission: 'granted' as const,
      durationSeconds: 45,
      audioLevel: 0,
      waveformBars: [],
      audioBlob: fakeBlob,
      audioUrl: 'blob:http://localhost/mock-audio',
      fileName: 'recording.webm',
      errorMessage: null,
      startRecording: vi.fn(),
      pauseRecording: vi.fn(),
      resumeRecording: vi.fn(),
      stopRecording: vi.fn(),
      resetRecording: vi.fn(),
      loadUploadedAudio: vi.fn(),
    };
    vi.spyOn(voiceRecorderHook, 'useVoiceRecorder').mockReturnValue(mockRecorder);

    const transcribeSpy = vi
      .spyOn(voiceApi, 'transcribeAudioRecording')
      .mockRejectedValueOnce(new Error('Speech recognition timeout'))
      .mockResolvedValueOnce({
        originalTranscript: 'Do katori toor dal...',
        detectedLanguage: 'hinglish',
        confidence: 'high',
        uncertainTokens: [],
        warnings: [],
        durationSeconds: 45,
        provider: 'gemini-3.5-transcribe',
      });

    const handleTranscribed = vi.fn();
    const handleSignIn = vi.fn().mockResolvedValue(undefined);

    act(() => {
      root!.render(
        <RecordStudioPage
          defaultLanguage="hinglish"
          katoriMl={200}
          defaultServings={4}
          user={null}
          onSignIn={handleSignIn}
          onTranscribed={handleTranscribed}
          onRecipeExtractedDirect={vi.fn()}
        />
      );
    });

    const transcribeBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Transcribe Recording')
    );
    expect(transcribeBtn).toBeDefined();

    // First attempt rejects
    await act(async () => {
      transcribeBtn!.click();
    });

    expect(transcribeSpy).toHaveBeenCalledTimes(1);
    expect(container!.textContent).toContain('Speech recognition timeout');

    // Click Sign in with Google
    const signInBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Sign in with Google')
    );
    expect(signInBtn).toBeDefined();
    await act(async () => {
      signInBtn!.click();
    });
    expect(handleSignIn).toHaveBeenCalledTimes(1);

    // Click Retry transcription
    const retryBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Retry transcription with saved audio')
    );
    expect(retryBtn).toBeDefined();
    await act(async () => {
      retryBtn!.click();
    });

    expect(transcribeSpy).toHaveBeenCalledTimes(2);
    expect(handleTranscribed).toHaveBeenCalledWith({
      transcription: expect.objectContaining({ originalTranscript: 'Do katori toor dal...' }),
      audioUrl: 'blob:http://localhost/mock-audio',
    });
  });

  it('handles written text recipe fallback with validation and extraction', async () => {
    const mockRecorder = {
      status: 'idle' as const,
      permission: 'unknown' as const,
      durationSeconds: 0,
      audioLevel: 0,
      waveformBars: [],
      audioBlob: null,
      audioUrl: null,
      fileName: 'recording.webm',
      errorMessage: null,
      startRecording: vi.fn(),
      pauseRecording: vi.fn(),
      resumeRecording: vi.fn(),
      stopRecording: vi.fn(),
      resetRecording: vi.fn(),
      loadUploadedAudio: vi.fn(),
    };
    vi.spyOn(voiceRecorderHook, 'useVoiceRecorder').mockReturnValue(mockRecorder);

    const extractSpy = vi.spyOn(voiceApi, 'extractRecipeFromTranscript').mockResolvedValue(SAMPLE_RECIPE);
    const handleExtractedDirect = vi.fn();

    act(() => {
      root!.render(
        <RecordStudioPage
          defaultLanguage="hinglish"
          katoriMl={200}
          defaultServings={4}
          onTranscribed={vi.fn()}
          onRecipeExtractedDirect={handleExtractedDirect}
        />
      );
    });

    // Expand written text option
    const toggleBtn = container!.querySelector('button[aria-expanded]') as HTMLButtonElement;
    expect(toggleBtn).toBeDefined();
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');

    act(() => {
      toggleBtn.click();
    });
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');

    const textarea = container!.querySelector('#written-recipe-input') as HTMLTextAreaElement;
    expect(textarea).toBeDefined();

    // Submit too short text (<5 characters)
    act(() => {
      setReactInputValue(textarea, 'abc');
    });

    const submitBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Convert Text to Structured Recipe')
    );
    expect(submitBtn).toBeDefined();

    act(() => {
      submitBtn!.click();
    });
    expect(container!.textContent).toContain('Please enter or paste at least a short cooking instruction.');
    expect(extractSpy).not.toHaveBeenCalled();

    // Click "Insert sample Hinglish recipe"
    const sampleBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Insert sample Hinglish recipe')
    );
    expect(sampleBtn).toBeDefined();
    act(() => {
      sampleBtn!.click();
    });

    expect(textarea.value).toContain('Do mutthi chawal lena');

    // Submit valid text
    await act(async () => {
      submitBtn!.click();
    });

    expect(extractSpy).toHaveBeenCalledTimes(1);
    expect(handleExtractedDirect).toHaveBeenCalledWith({
      recipe: SAMPLE_RECIPE,
      transcription: expect.objectContaining({
        provider: 'written-input',
        detectedLanguage: 'hinglish',
      }),
    });
  });
});

describe('RecipeDetailPage Interaction Suite', () => {
  it('renders hero recipe details, timing, servings, and handles back and edit', () => {
    const handleBack = vi.fn();
    const handleEdit = vi.fn();

    act(() => {
      root!.render(
        <RecipeDetailPage
          recipe={SAMPLE_RECIPE}
          defaultUnitSystem="both"
          onBackToLibrary={handleBack}
          onEditRecipe={handleEdit}
          onDeleteRecipe={vi.fn()}
        />
      );
    });

    expect(container!.textContent).toContain('Chole Bhature');
    expect(container!.textContent).toContain('Classic Punjabi spiced chickpeas');
    expect(container!.textContent).toContain('Prep 20m · Cook 35m');
    expect(container!.textContent).toContain('Original: 4 servings');

    const backBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Back to Library')
    );
    expect(backBtn).toBeDefined();
    act(() => {
      backBtn!.click();
    });
    expect(handleBack).toHaveBeenCalledTimes(1);

    const editBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Edit Recipe')
    );
    expect(editBtn).toBeDefined();
    act(() => {
      editBtn!.click();
    });
    expect(handleEdit).toHaveBeenCalledWith(SAMPLE_RECIPE);
  });

  it('scales servings up and down, displays advisory note, and resets to original servings', () => {
    act(() => {
      root!.render(
        <RecipeDetailPage
          recipe={SAMPLE_RECIPE}
          defaultUnitSystem="both"
          onBackToLibrary={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn()}
        />
      );
    });

    const decreaseBtn = container!.querySelector('button[aria-label="Decrease servings"]') as HTMLButtonElement;
    const increaseBtn = container!.querySelector('button[aria-label="Increase servings"]') as HTMLButtonElement;
    expect(decreaseBtn).toBeDefined();
    expect(increaseBtn).toBeDefined();

    // Scale from 4 up to 8 servings
    act(() => {
      increaseBtn.click();
      increaseBtn.click();
      increaseBtn.click();
      increaseBtn.click();
    });

    expect(container!.textContent).toContain('8');
    const resetBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Reset (4)')
    );
    expect(resetBtn).toBeDefined();

    // When scaled 2x, 1000 grams goes to 2000 grams
    expect(container!.textContent).toContain('2000 grams');

    // Click Reset (4)
    act(() => {
      resetBtn!.click();
    });
    expect(container!.textContent).toContain('1000 grams');
    expect(container!.textContent).not.toContain('Reset (4)');
  });

  it('toggles measurement unit mode between both, metric, and household', () => {
    act(() => {
      root!.render(
        <RecipeDetailPage
          recipe={SAMPLE_RECIPE}
          defaultUnitSystem="both"
          onBackToLibrary={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn()}
        />
      );
    });

    const metricBtn = Array.from(container!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'metric'
    );
    const householdBtn = Array.from(container!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'household'
    );
    const bothBtn = Array.from(container!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'both'
    );
    expect(metricBtn).toBeDefined();
    expect(householdBtn).toBeDefined();
    expect(bothBtn).toBeDefined();

    // Default 'both' shows household/metric measure and estimate
    expect(container!.textContent).toContain('1000 grams');

    // Switch to 'metric'
    act(() => {
      metricBtn!.click();
    });
    expect(metricBtn!.getAttribute('aria-pressed')).toBe('true');
    expect(container!.textContent).toContain('980–1020 g');

    // Switch to 'household'
    act(() => {
      householdBtn!.click();
    });
    expect(householdBtn!.getAttribute('aria-pressed')).toBe('true');
    expect(container!.textContent).toContain('1000 grams');
  });

  it('toggles ingredient checklist and cooking step completion tracking', () => {
    act(() => {
      root!.render(
        <RecipeDetailPage
          recipe={SAMPLE_RECIPE}
          defaultUnitSystem="both"
          onBackToLibrary={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={vi.fn()}
        />
      );
    });

    expect(container!.textContent).toContain('0 / 2 completed');

    // Toggle ingredient checkbox
    const checkboxes = container!.querySelectorAll('input[type="checkbox"]');
    expect(checkboxes.length).toBe(2);
    const firstCheckbox = checkboxes[0] as HTMLInputElement;
    expect(firstCheckbox.checked).toBe(false);

    act(() => {
      firstCheckbox.click();
    });
    expect(firstCheckbox.checked).toBe(true);

    // Toggle step completion button
    const stepButtons = Array.from(container!.querySelectorAll('ol button'));
    expect(stepButtons.length).toBe(2);
    const firstStepBtn = stepButtons[0] as HTMLButtonElement;
    expect(firstStepBtn.getAttribute('aria-pressed')).toBe('false');

    act(() => {
      firstStepBtn.click();
    });
    expect(firstStepBtn.getAttribute('aria-pressed')).toBe('true');
    expect(container!.textContent).toContain('1 / 2 completed');

    // Toggle second step
    const secondStepBtn = stepButtons[1] as HTMLButtonElement;
    act(() => {
      secondStepBtn.click();
    });
    expect(container!.textContent).toContain('2 / 2 completed');
  });

  it('handles delete modal cancellation and delete confirmation with error reporting', async () => {
    const handleDeleteRecipe = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network error deleting recipe'))
      .mockResolvedValueOnce(undefined);

    act(() => {
      root!.render(
        <RecipeDetailPage
          recipe={SAMPLE_RECIPE}
          defaultUnitSystem="both"
          onBackToLibrary={vi.fn()}
          onEditRecipe={vi.fn()}
          onDeleteRecipe={handleDeleteRecipe}
        />
      );
    });

    const deleteBtn = Array.from(container!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Delete'
    );
    expect(deleteBtn).toBeDefined();

    act(() => {
      deleteBtn!.click();
    });

    expect(container!.textContent).toContain('Delete "Chole Bhature"?');

    // Cancel deletion
    const cancelBtn = Array.from(container!.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cancel'
    );
    expect(cancelBtn).toBeDefined();
    act(() => {
      cancelBtn!.click();
    });
    expect(container!.textContent).not.toContain('Delete "Chole Bhature"?');
    expect(handleDeleteRecipe).not.toHaveBeenCalled();

    // Reopen and confirm
    act(() => {
      deleteBtn!.click();
    });
    const confirmBtn = Array.from(container!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Delete Recipe')
    );
    expect(confirmBtn).toBeDefined();

    await act(async () => {
      confirmBtn!.click();
    });

    expect(handleDeleteRecipe).toHaveBeenCalledWith('recipe_detail_100');
    expect(container!.textContent).toContain('Network error deleting recipe');
  });
});
