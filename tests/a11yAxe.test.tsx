// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import axe from 'axe-core';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClarificationDialog } from '../src/components/ClarificationDialog';
import { TopBar } from '../src/components/TopBar';
import { HomePage } from '../src/pages/HomePage';
import { RecipeDetailPage } from '../src/pages/RecipeDetailPage';
import { RecipeLibraryPage } from '../src/pages/RecipeLibraryPage';
import { RecipeResultPage } from '../src/pages/RecipeResultPage';
import { RecordStudioPage } from '../src/pages/RecordStudioPage';
import { SettingsPage } from '../src/pages/SettingsPage';
import { TranscriptReviewPage } from '../src/pages/TranscriptReviewPage';
import type { StructuredRecipe, TranscriptionResult } from '../src/types/recipe';

const SAMPLE_RECIPE: StructuredRecipe = {
  id: 'rec_axe_1',
  ownerId: 'u1',
  title: 'Axe Test Dal Tadka',
  description: 'Yellow lentil dal tempered with ghee and cumin.',
  cuisine: 'North Indian Home Cooking',
  servings: 4,
  prepTimeMinutes: 10,
  cookTimeMinutes: 20,
  language: 'hinglish',
  originalTranscript: 'Ek katori dal aur swaad anusar namak.',
  correctedTranscript: 'Ek katori dal aur swaad anusar namak.',
  imageKey: 'dish_dal_tadka',
  ingredients: [
    {
      id: 'ing_dal',
      name: 'Toor Dal',
      spokenName: 'arhar dal',
      quantity: 1,
      unit: 'katori',
      gramsEstimate: 132,
      gramsRangeMin: 114,
      gramsRangeMax: 150,
      isLiquid: false,
      provenance: 'estimated',
      originalExpression: 'ek katori arhar dal',
      confidence: 'medium',
      needsClarification: true,
      clarificationQuestion: 'How large is your katori?',
      preparationState: 'washed',
      scalable: true,
      userNote: '',
    },
  ],
  steps: [
    {
      stepNumber: 1,
      instruction: 'Cook dal until soft and add ghee tadka.',
      durationMinutes: 15,
      heatLevel: 'medium',
      tip: null,
    },
  ],
  aiSuggestions: [],
  uncertainties: [],
};

const SAMPLE_TRANSCRIPTION: TranscriptionResult = {
  originalTranscript: 'Ek katori arhar dal, aadha chammach haldi, swaad anusar namak.',
  detectedLanguage: 'hinglish',
  confidence: 'medium',
  uncertainTokens: [
    {
      text: 'katori',
      category: 'unit',
      reason: 'Katori size varies by kitchen.',
    },
  ],
  warnings: ['Contains estimated household vessel measure.'],
  durationSeconds: 8,
  provider: 'gemini-3.5-transcribe',
};

const MOCK_USER = {
  uid: 'u1',
  displayName: 'Test Cook',
  email: 'cook@example.com',
} as unknown as import('firebase/auth').User;

async function runAxeAudit(element: HTMLElement) {
  return axe.run(element, {
    rules: {
      // jsdom does not compute visual layout/CSS pixels for color-contrast;
      // contrast ratios are tested programmatically in tests/fullAppJourney.test.ts.
      'color-contrast': { enabled: false },
    },
  });
}

describe('Automated axe-core Accessibility Audits (jsdom)', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('reports zero axe-core violations across TopBar + HomePage landmark structure', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(
          React.Fragment,
          null,
          React.createElement(TopBar, { currentPage: 'home', onNavigate: vi.fn() }),
          React.createElement(
            'main',
            { id: 'main-content' },
            React.createElement(HomePage, { onNavigate: vi.fn(), reducedMotion: true })
          )
        )
      );
    });

    const results = await runAxeAudit(container);
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toHaveLength(0);

    await act(async () => root.unmount());
  });

  it('reports zero axe-core violations in RecordStudioPage and TranscriptReviewPage', async () => {
    const studioContainer = document.createElement('div');
    document.body.appendChild(studioContainer);
    const studioRoot = createRoot(studioContainer);

    await act(async () => {
      studioRoot.render(
        React.createElement(
          'main',
          { id: 'main-content' },
          React.createElement(RecordStudioPage, {
            defaultLanguage: 'hinglish',
            katoriMl: 150,
            defaultServings: 4,
            reducedMotion: true,
            user: MOCK_USER,
            onTranscribed: vi.fn(),
            onRecipeExtractedDirect: vi.fn(),
          })
        )
      );
    });

    const studioResults = await runAxeAudit(studioContainer);
    expect(studioResults.violations, JSON.stringify(studioResults.violations, null, 2)).toHaveLength(0);
    await act(async () => studioRoot.unmount());

    const reviewContainer = document.createElement('div');
    document.body.appendChild(reviewContainer);
    const reviewRoot = createRoot(reviewContainer);

    await act(async () => {
      reviewRoot.render(
        React.createElement(
          'main',
          { id: 'main-content' },
          React.createElement(TranscriptReviewPage, {
            transcription: SAMPLE_TRANSCRIPTION,
            audioUrl: null,
            katoriMl: 150,
            defaultServings: 4,
            user: MOCK_USER,
            onBackToRecord: vi.fn(),
            onRecipeGenerated: vi.fn(),
          })
        )
      );
    });

    const reviewResults = await runAxeAudit(reviewContainer);
    expect(reviewResults.violations, JSON.stringify(reviewResults.violations, null, 2)).toHaveLength(0);
    await act(async () => reviewRoot.unmount());
  });

  it('reports zero axe-core violations in RecipeResultPage and RecipeLibraryPage', async () => {
    const resultContainer = document.createElement('div');
    document.body.appendChild(resultContainer);
    const resultRoot = createRoot(resultContainer);

    await act(async () => {
      resultRoot.render(
        React.createElement(
          'main',
          { id: 'main-content' },
          React.createElement(RecipeResultPage, {
            recipe: SAMPLE_RECIPE,
            user: MOCK_USER,
            katoriMl: 150,
            saving: false,
            saveError: null,
            savedNotice: null,
            onUpdateRecipe: vi.fn(),
            onSaveRecipe: vi.fn().mockResolvedValue(undefined),
            onSignIn: vi.fn().mockResolvedValue(undefined),
            onBackToTranscript: vi.fn(),
            onOpenLibrary: vi.fn(),
          })
        )
      );
    });

    const resultResults = await runAxeAudit(resultContainer);
    expect(resultResults.violations, JSON.stringify(resultResults.violations, null, 2)).toHaveLength(0);
    await act(async () => resultRoot.unmount());

    const libraryContainer = document.createElement('div');
    document.body.appendChild(libraryContainer);
    const libraryRoot = createRoot(libraryContainer);

    await act(async () => {
      libraryRoot.render(
        React.createElement(
          'main',
          { id: 'main-content' },
          React.createElement(RecipeLibraryPage, {
            user: MOCK_USER,
            authReady: true,
            recipes: [SAMPLE_RECIPE],
            loading: false,
            error: null,
            onRetryLoad: vi.fn(),
            onSignIn: vi.fn().mockResolvedValue(undefined),
            onOpenRecipe: vi.fn(),
            onEditRecipe: vi.fn(),
            onDeleteRecipe: vi.fn().mockResolvedValue(undefined),
            onGoRecord: vi.fn(),
          })
        )
      );
    });

    const libraryResults = await runAxeAudit(libraryContainer);
    expect(libraryResults.violations, JSON.stringify(libraryResults.violations, null, 2)).toHaveLength(0);
    await act(async () => libraryRoot.unmount());
  });

  it('reports zero axe-core violations in ClarificationDialog, RecipeDetailPage, and SettingsPage', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        React.createElement(
          'main',
          { id: 'main-content' },
          React.createElement(RecipeDetailPage, {
            recipe: SAMPLE_RECIPE,
            defaultUnitSystem: 'both',
            onBackToLibrary: vi.fn(),
            onEditRecipe: vi.fn(),
            onDeleteRecipe: vi.fn().mockResolvedValue(undefined),
          }),
          React.createElement(SettingsPage, {
            user: null,
            preferences: {
              preferredLanguage: 'hinglish',
              unitSystem: 'both',
              defaultServings: 4,
              katoriMl: 150,
              storeTranscriptHistory: true,
              reducedMotion: false,
            },
            saving: false,
            onSavePreferences: vi.fn().mockResolvedValue(undefined),
            onSignIn: vi.fn().mockResolvedValue(undefined),
            onSignOut: vi.fn().mockResolvedValue(undefined),
          }),
          React.createElement(ClarificationDialog, {
            ingredient: SAMPLE_RECIPE.ingredients[0],
            defaultKatoriMl: 150,
            onClose: vi.fn(),
            onConfirm: vi.fn(),
          })
        )
      );
    });

    const results = await runAxeAudit(container);
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toHaveLength(0);

    await act(async () => root.unmount());
  });
});
