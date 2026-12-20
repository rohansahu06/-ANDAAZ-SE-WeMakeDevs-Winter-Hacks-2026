// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TranscriptReviewPage } from '../src/pages/TranscriptReviewPage';
import type { StructuredRecipe, TranscriptionResult } from '../src/types/recipe';

const mockExtractRecipe = vi.fn();
vi.mock('../src/services/voiceApi', () => ({
  extractRecipeFromTranscript: (...args: unknown[]) => mockExtractRecipe(...args),
}));

const SAMPLE_TRANSCRIPTION: TranscriptionResult = {
  originalTranscript: 'Ek katori toor dal aur thoda sa namak ubaal lo.',
  detectedLanguage: 'hinglish',
  confidence: 'high',
  uncertainTokens: [
    {
      text: 'thoda sa',
      category: 'quantity',
      reason: 'Qualitative expression without numeric units.',
    },
  ],
  warnings: ['Low microphone volume detected around 00:15.'],
  durationSeconds: 24,
  provider: 'gemini-3.5-transcribe',
};

const SAMPLE_STRUCTURED_RECIPE: StructuredRecipe = {
  id: 'recipe_test_123',
  ownerId: 'user_1',
  title: 'Home Toor Dal',
  description: 'Simple yellow dal.',
  cuisine: 'Indian Home Cooking',
  servings: 4,
  prepTimeMinutes: 5,
  cookTimeMinutes: 20,
  language: 'hinglish',
  originalTranscript: SAMPLE_TRANSCRIPTION.originalTranscript,
  correctedTranscript: SAMPLE_TRANSCRIPTION.originalTranscript,
  imageKey: 'dish_dal_tadka',
  ingredients: [
    {
      id: 'ing_1',
      name: 'Toor Dal',
      spokenName: 'toor dal',
      quantity: 1,
      unit: 'katori',
      gramsEstimate: 190,
      gramsRangeMin: 180,
      gramsRangeMax: 200,
      isLiquid: false,
      provenance: 'estimated',
      originalExpression: 'ek katori toor dal',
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
      instruction: 'Boil dal with water.',
      durationMinutes: 20,
      heatLevel: 'medium',
      tip: null,
    },
  ],
  aiSuggestions: [],
  uncertainties: ['thoda sa namak'],
};

function setReactInputValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    element instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  descriptor?.set?.call(element, value);
  element.dispatchEvent(new Event('input', { bubbles: true }));
  element.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('TranscriptReviewPage user interactions & workflow reliability', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('renders initial transcript, audio replay, warnings, and uncertainty side panel', async () => {
    const root = createRoot(container);
    await act(async () => {
      root.render(
        React.createElement(TranscriptReviewPage, {
          transcription: SAMPLE_TRANSCRIPTION,
          audioUrl: 'blob:https://andaaz-se.local/audio-uuid',
          katoriMl: 150,
          defaultServings: 4,
          onBackToRecord: vi.fn(),
          onRecipeGenerated: vi.fn(),
        })
      );
    });

    // Audio player exists with audio URL
    const audioEl = container.querySelector('audio');
    expect(audioEl).not.toBeNull();
    expect(audioEl?.getAttribute('src')).toBe('blob:https://andaaz-se.local/audio-uuid');

    // Warning banner is rendered
    expect(container.textContent).toContain('Low microphone volume detected around 00:15.');

    // Preserved read-only original transcript is visible
    expect(container.textContent).toContain('Preserved Original Transcript (Read-Only)');
    expect(container.textContent).toContain(SAMPLE_TRANSCRIPTION.originalTranscript);

    // Initial label matches original
    expect(container.textContent).toContain('Reviewed Transcript (Matches original)');

    // Uncertainty tokens are displayed in side panel via live analysis
    expect(container.textContent).toContain('thoda sa');
    expect(container.textContent).toContain('Qualitative Hindi expression');

    await act(async () => root.unmount());
  });

  it('updates text area, shows edited indicator, and resets back to original transcript via Reset button', async () => {
    const root = createRoot(container);
    await act(async () => {
      root.render(
        React.createElement(TranscriptReviewPage, {
          transcription: SAMPLE_TRANSCRIPTION,
          audioUrl: null,
          katoriMl: 150,
          defaultServings: 4,
          onBackToRecord: vi.fn(),
          onRecipeGenerated: vi.fn(),
        })
      );
    });

    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea.value).toBe(SAMPLE_TRANSCRIPTION.originalTranscript);

    // Edit transcript text using React-compatible setter
    await act(async () => {
      setReactInputValue(textarea, 'Do katori toor dal, 1 tsp namak, aur jeera.');
    });

    expect(container.textContent).toContain('Reviewed Transcript (Edited by you)');

    // Reset button appears and restores original text
    const resetBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Reset')
    );
    expect(resetBtn).toBeDefined();

    await act(async () => {
      resetBtn?.click();
    });

    expect(container.textContent).toContain('Reviewed Transcript (Matches original)');
    expect(textarea.value).toBe(SAMPLE_TRANSCRIPTION.originalTranscript);

    await act(async () => root.unmount());
  });

  it('validates minimum length (<5 characters) before triggering extraction', async () => {
    const onRecipeGenerated = vi.fn();
    const root = createRoot(container);
    await act(async () => {
      root.render(
        React.createElement(TranscriptReviewPage, {
          transcription: SAMPLE_TRANSCRIPTION,
          audioUrl: null,
          katoriMl: 150,
          defaultServings: 4,
          onBackToRecord: vi.fn(),
          onRecipeGenerated,
        })
      );
    });

    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    await act(async () => {
      setReactInputValue(textarea, 'dal'); // length 3 after trim
    });

    const generateBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Generate Structured Recipe')
    ) as HTMLButtonElement;

    await act(async () => {
      generateBtn.click();
    });

    expect(mockExtractRecipe).not.toHaveBeenCalled();
    expect(onRecipeGenerated).not.toHaveBeenCalled();
    expect(container.textContent).toContain(
      'Transcript is too short to extract a recipe. Please add spoken details.'
    );

    await act(async () => root.unmount());
  });

  it('triggers extractRecipeFromTranscript on submit, handles loading state, and calls onRecipeGenerated', async () => {
    mockExtractRecipe.mockResolvedValueOnce(SAMPLE_STRUCTURED_RECIPE);
    const onRecipeGenerated = vi.fn();

    const root = createRoot(container);
    await act(async () => {
      root.render(
        React.createElement(TranscriptReviewPage, {
          transcription: SAMPLE_TRANSCRIPTION,
          audioUrl: null,
          katoriMl: 160,
          defaultServings: 6,
          onBackToRecord: vi.fn(),
          onRecipeGenerated,
        })
      );
    });

    const generateBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Generate Structured Recipe')
    ) as HTMLButtonElement;

    await act(async () => {
      generateBtn.click();
    });

    expect(mockExtractRecipe).toHaveBeenCalledTimes(1);
    expect(mockExtractRecipe).toHaveBeenCalledWith({
      transcript: SAMPLE_TRANSCRIPTION.originalTranscript,
      originalTranscript: SAMPLE_TRANSCRIPTION.originalTranscript,
      language: 'hinglish',
      katoriMl: 160,
      defaultServings: 6,
      existingIngredients: undefined,
      signal: expect.any(AbortSignal),
    });

    expect(onRecipeGenerated).toHaveBeenCalledWith(SAMPLE_STRUCTURED_RECIPE);

    await act(async () => root.unmount());
  });

  it('surfaces extraction error and renders sign-in button when unauthenticated user fails', async () => {
    mockExtractRecipe.mockRejectedValueOnce(new Error('Please sign in with Google to use AI features.'));
    const onSignIn = vi.fn().mockResolvedValue(undefined);

    const root = createRoot(container);
    await act(async () => {
      root.render(
        React.createElement(TranscriptReviewPage, {
          transcription: SAMPLE_TRANSCRIPTION,
          audioUrl: null,
          katoriMl: 150,
          defaultServings: 4,
          user: null,
          onSignIn,
          onBackToRecord: vi.fn(),
          onRecipeGenerated: vi.fn(),
        })
      );
    });

    const generateBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Generate Structured Recipe')
    ) as HTMLButtonElement;

    await act(async () => {
      generateBtn.click();
    });

    expect(container.textContent).toContain('Please sign in with Google to use AI features.');

    const signInBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Sign in with Google')
    ) as HTMLButtonElement;
    expect(signInBtn).toBeDefined();

    await act(async () => {
      signInBtn.click();
    });

    expect(onSignIn).toHaveBeenCalledTimes(1);

    await act(async () => root.unmount());
  });

  it('calls onBackToRecord when Back to Studio button is clicked', async () => {
    const onBackToRecord = vi.fn();
    const root = createRoot(container);
    await act(async () => {
      root.render(
        React.createElement(TranscriptReviewPage, {
          transcription: SAMPLE_TRANSCRIPTION,
          audioUrl: null,
          katoriMl: 150,
          defaultServings: 4,
          onBackToRecord,
          onRecipeGenerated: vi.fn(),
        })
      );
    });

    const backBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Back to Studio')
    ) as HTMLButtonElement;

    await act(async () => {
      backBtn.click();
    });

    expect(onBackToRecord).toHaveBeenCalledTimes(1);

    await act(async () => root.unmount());
  });
});
