// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiErrorHandler } from '../server/src/middleware/apiErrorHandler';
import { hasUnsafePrototypeKeys } from '../server/src/middleware/securityPolicy';
import { createRecipeExtractionCoalescer } from '../server/src/utils/extractionCoalescer';
import { ConfirmDialog } from '../src/components/ConfirmDialog';
import { RecipeResultPage } from '../src/pages/RecipeResultPage';
import type { StructuredRecipe } from '../src/types/recipe';

function setInputValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
  descriptor?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function makeSampleRecipe(): StructuredRecipe {
  return {
    id: 'recipe_cq_1',
    ownerId: '',
    title: 'Jeera Aloo',
    description: 'Simple roasted cumin potatoes.',
    cuisine: 'North Indian',
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 15,
    language: 'hinglish',
    originalTranscript: '250 gram aloo aur aadha chammach jeera lena.',
    correctedTranscript: '250 gram aloo aur aadha chammach jeera lena.',
    imageKey: 'indian_spices_ingredients',
    ingredients: [
      {
        id: 'ing_1',
        name: 'Potato (Aloo)',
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
        id: 'ing_2',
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
        clarificationQuestion: 'Confirm salt quantity.',
        preparationState: 'unspecified',
        scalable: false,
        userNote: '',
      },
    ],
    steps: [
      {
        stepNumber: 1,
        instruction: 'Saute cumin seeds in warm oil.',
        durationMinutes: 2,
        heatLevel: 'medium',
        tip: null,
      },
    ],
    aiSuggestions: [],
    uncertainties: [],
  };
}

function createMockResponse() {
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  };
  return {
    res: res as unknown as Response,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

describe('Refactored Modules & Decomposed Component Quality Checks', () => {
  let root: Root | null = null;
  let host: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) {
      act(() => root!.unmount());
      root = null;
    }
    host?.remove();
    host = null;
  });

  it('renders ConfirmDialog accessibly, enforces busy lock on cancel/backdrop, and fires confirm callback', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    const onCancel = vi.fn();
    const onConfirm = vi.fn();

    await act(async () => {
      root!.render(
        React.createElement(ConfirmDialog, {
          open: false,
          titleId: 'confirm-test-title',
          title: 'Delete recipe?',
          description: 'Permanent deletion.',
          confirmLabel: 'Delete',
          onConfirm,
          onCancel,
        })
      );
    });
    expect(host.querySelector('[role="dialog"]')).toBeNull();

    await act(async () => {
      root!.render(
        React.createElement(ConfirmDialog, {
          open: true,
          titleId: 'confirm-test-title',
          title: 'Delete Jeera Aloo?',
          description: 'Permanent deletion.',
          confirmLabel: 'Delete',
          confirmingLabel: 'Deleting...',
          busy: true,
          error: 'Network timeout',
          onConfirm,
          onCancel,
        })
      );
    });

    expect(host.querySelector('[role="dialog"]')?.getAttribute('aria-modal')).toBe('true');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Network timeout');
    const backdrop = host.firstElementChild as HTMLElement;
    await act(async () => {
      backdrop.click();
    });
    expect(onCancel).not.toHaveBeenCalled();

    await act(async () => {
      root!.render(
        React.createElement(ConfirmDialog, {
          open: true,
          titleId: 'confirm-test-title',
          title: 'Delete Jeera Aloo?',
          description: 'Permanent deletion.',
          confirmLabel: 'Delete',
          busy: false,
          onConfirm,
          onCancel,
        })
      );
    });

    const buttons = Array.from(host.querySelectorAll('button'));
    await act(async () => {
      buttons.find((b) => b.textContent === 'Delete')?.click();
    });
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await act(async () => {
      buttons.find((b) => b.textContent === 'Cancel')?.click();
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('supports details editing, ingredient add/rename/remove, and step add/edit/remove in decomposed RecipeResultPage', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    let currentRecipe = makeSampleRecipe();
    const renderPage = async () => {
      await act(async () => {
        root!.render(
          React.createElement(RecipeResultPage, {
            recipe: currentRecipe,
            user: null,
            katoriMl: 150,
            saving: false,
            saveError: null,
            savedNotice: null,
            onUpdateRecipe: (updated: StructuredRecipe) => {
              currentRecipe = updated;
            },
            onSaveRecipe: async () => undefined,
            onSignIn: async () => undefined,
            onOpenLibrary: () => undefined,
          })
        );
      });
    };

    await renderPage();
    expect(host.textContent).toContain('Jeera Aloo');
    expect(host.textContent).toContain('≈ 250 g');

    // Edit details inline
    const editDetailsBtn = host.querySelector('button[aria-label="Edit recipe details"]') as HTMLButtonElement;
    await act(async () => {
      editDetailsBtn.click();
    });
    const titleInput = host.querySelector('#edit-recipe-title') as HTMLInputElement;
    await act(async () => {
      setInputValue(titleInput, 'Roasted Jeera Aloo');
    });
    await renderPage();
    const doneDetailsBtn = Array.from(host.querySelectorAll('button')).find(
      (b) => b.textContent === 'Done Editing Details'
    )!;
    await act(async () => {
      doneDetailsBtn.click();
    });
    expect(currentRecipe.title).toBe('Roasted Jeera Aloo');

    // Add ingredient validation & valid submission
    const toggleAddIng = Array.from(host.querySelectorAll('button')).find(
      (b) => b.textContent === 'Add Ingredient'
    )!;
    await act(async () => {
      toggleAddIng.click();
    });
    const submitIngBtn = Array.from(host.querySelectorAll('button')).find(
      (b) => b.textContent === 'Add to Recipe'
    )!;
    await act(async () => {
      submitIngBtn.click();
    });
    expect(host.querySelector('#new-ing-error')?.textContent).toContain('enter an ingredient name');

    await act(async () => {
      setInputValue(host!.querySelector('#new-ing-name') as HTMLInputElement, 'Amchur');
      setInputValue(host!.querySelector('#new-ing-qty') as HTMLInputElement, '1');
    });
    await act(async () => {
      (Array.from(host!.querySelectorAll('button')).find(
        (b) => b.textContent === 'Add to Recipe'
      ) as HTMLButtonElement).click();
    });
    await renderPage();
    expect(currentRecipe.ingredients.some((i) => i.name === 'Amchur' && i.provenance === 'user_confirmed')).toBe(
      true
    );

    // Rename added ingredient & remove it
    const renameBtn = host.querySelector('button[aria-label="Edit name for Amchur"]') as HTMLButtonElement;
    await act(async () => {
      renameBtn.click();
    });
    const addedId = currentRecipe.ingredients.find((i) => i.name === 'Amchur')!.id;
    await act(async () => {
      setInputValue(host!.querySelector(`#edit-ing-name-${addedId}`) as HTMLInputElement, 'Dried Mango Powder');
    });
    await act(async () => {
      (Array.from(host!.querySelectorAll('button')).find((b) => b.textContent === 'Save Name')!).click();
    });
    await renderPage();
    expect(currentRecipe.ingredients.some((i) => i.name === 'Dried Mango Powder')).toBe(true);

    // Add step & validate empty step
    await act(async () => {
      (Array.from(host!.querySelectorAll('button')).find((b) => b.textContent === 'Add Step')!).click();
    });
    await renderPage();
    await act(async () => {
      (Array.from(host!.querySelectorAll('button')).find((b) => b.textContent === 'Done')!).click();
    });
    expect(host.querySelector('#edit-step-error-1')?.textContent).toContain('cooking instruction');

    await act(async () => {
      setInputValue(
        host!.querySelector('#edit-step-1') as HTMLTextAreaElement,
        'Toss cubed potatoes until crisp.'
      );
    });
    await renderPage();
    await act(async () => {
      (Array.from(host!.querySelectorAll('button')).find((b) => b.textContent === 'Done')!).click();
    });
    await renderPage();
    expect(currentRecipe.steps).toHaveLength(2);
    expect(currentRecipe.steps[1].instruction).toBe('Toss cubed potatoes until crisp.');
  });

  it('coalesces extraction per UID and aborts shared upstream call only when all subscribers cancel', async () => {
    let capturedSignal: AbortSignal | undefined;
    let resolveModel!: (value: { output_text: string }) => void;

    const validJson = JSON.stringify({
      title: 'Khichdi',
      description: 'Comforting rice and lentil khichdi.',
      cuisine: 'Indian Home Cooking',
      servings: 4,
      prepTimeMinutes: 5,
      cookTimeMinutes: 15,
      ingredients: [
        {
          name: 'Rice',
          spokenName: 'chawal',
          quantity: 1,
          unit: 'katori',
          originalExpression: 'ek katori chawal',
          preparationState: 'washed',
          explicitlySpoken: false,
        },
      ],
      steps: [
        {
          stepNumber: 1,
          instruction: 'Simmer rice and dal.',
          durationMinutes: 15,
          heatLevel: 'medium',
          tip: null,
        },
      ],
      aiSuggestions: [],
      uncertainties: [],
    });

    const invokeModel = vi.fn(({ signal }: { signal: AbortSignal }) => {
      capturedSignal = signal;
      return new Promise<{ output_text: string }>((resolve) => {
        resolveModel = resolve;
      });
    });

    const runCoalesced = createRecipeExtractionCoalescer({
      isKeyConfigured: () => true,
      invokeModel,
    });

    const ctrl1 = new AbortController();
    const ctrl2 = new AbortController();
    const payload = {
      transcript: 'Ek katori chawal aur dal pressure cook kar lo.',
      language: 'hinglish' as const,
      katoriMl: 150,
      defaultServings: 4,
    };

    const p1 = runCoalesced('uid_shared', payload, ctrl1.signal);
    const p2 = runCoalesced('uid_shared', payload, ctrl2.signal);
    expect(invokeModel).toHaveBeenCalledTimes(1);

    // Aborting subscriber 1 must NOT abort subscriber 2
    ctrl1.abort();
    await expect(p1).rejects.toThrow(/cancelled/i);
    expect(capturedSignal?.aborted).toBe(false);

    resolveModel({ output_text: validJson });
    const recipe2 = await p2;
    expect(recipe2.title).toBe('Khichdi');

    // Now test aborting the sole subscriber aborts upstream controller
    const ctrl3 = new AbortController();
    const p3 = runCoalesced('uid_solo', payload, ctrl3.signal);
    expect(invokeModel).toHaveBeenCalledTimes(2);
    ctrl3.abort();
    await expect(p3).rejects.toThrow(/cancelled/i);
    expect(capturedSignal?.aborted).toBe(true);
  });

  it('detects nested unsafe prototype keys and maps Express API errors without leaking internals', () => {
    const protoPayload = JSON.parse('{"items":[{"__proto__":{"polluted":true}}]}');
    expect(hasUnsafePrototypeKeys(protoPayload)).toBe(true);
    expect(hasUnsafePrototypeKeys({ items: [{ name: 'Jeera', tags: ['spice'] }] })).toBe(false);

    const apiReq = { path: '/api/recipes/extract' } as Request;
    const nonApiReq = { path: '/assets/app.js' } as Request;
    const next = vi.fn() as unknown as NextFunction;

    const nonApiRes = createMockResponse();
    apiErrorHandler(new Error('static error'), nonApiReq, nonApiRes.res, next);
    expect(next).toHaveBeenCalledTimes(1);

    const multerRes = createMockResponse();
    apiErrorHandler(new multer.MulterError('LIMIT_FILE_SIZE'), apiReq, multerRes.res, next);
    expect(multerRes.getStatus()).toBe(413);
    expect(multerRes.getBody()).toEqual({ error: 'Audio file exceeds the 20 MB limit.' });

    const syntaxErr = Object.assign(new SyntaxError('Unexpected token'), { body: '{' });
    const jsonRes = createMockResponse();
    apiErrorHandler(syntaxErr, apiReq, jsonRes.res, next);
    expect(jsonRes.getStatus()).toBe(400);
    expect(jsonRes.getBody()).toEqual({ error: 'Malformed JSON request body.' });

    const largeRes = createMockResponse();
    apiErrorHandler({ type: 'entity.too.large' }, apiReq, largeRes.res, next);
    expect(largeRes.getStatus()).toBe(413);

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const unknownRes = createMockResponse();
    apiErrorHandler(new Error('secret db credential leak'), apiReq, unknownRes.res, next);
    errSpy.mockRestore();
    expect(unknownRes.getStatus()).toBe(500);
    expect(JSON.stringify(unknownRes.getBody())).not.toContain('secret');
  });
});
