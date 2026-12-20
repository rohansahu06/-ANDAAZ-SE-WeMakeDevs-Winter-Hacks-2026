import { describe, expect, it, vi } from 'vitest';
import {
  applyUserMeasurementConfirmation,
  formatCulinaryQuantity,
  formatMetricEstimate,
  resolveIngredientMeasurement,
  scaleIngredientsDeterministically,
} from '../src/domain/measurements';
import { analyzeTranscriptUncertainties } from '../src/domain/transcriptAnalyzer';
import { createRecipeExtractionCoalescer } from '../server/src/utils/extractionCoalescer';
import {
  extractStructuredRecipe,
  RecipeExtractionError,
} from '../server/src/services/recipeExtractionService';
import {
  transcribeCookingAudio,
  TranscriptionServiceError,
} from '../server/src/services/transcriptionService';
import {
  extractRecipeRequestSchema,
  generateRecipeImageRequestSchema,
  rawAiExtractionSchema,
} from '../server/src/validation/schemas';

function makeValidExtractionJson(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    title: 'Aloo Gobhi',
    description: 'Dry potato and cauliflower sabzi',
    cuisine: 'North Indian',
    servings: 4,
    prepTimeMinutes: 10,
    cookTimeMinutes: 20,
    ingredients: [
      {
        name: 'Potato',
        spokenName: 'aloo',
        quantity: 250,
        unit: 'gram',
        originalExpression: '250 gram aloo',
        preparationState: 'cubed',
        explicitlySpoken: true,
      },
    ],
    steps: [
      { stepNumber: 2, instruction: 'Simmer covered until tender.', durationMinutes: 12, heatLevel: 'low', tip: null },
      { stepNumber: 1, instruction: 'Temper jeera in oil.', durationMinutes: 2, heatLevel: 'medium', tip: null },
    ],
    aiSuggestions: [],
    uncertainties: [],
    ...overrides,
  });
}

describe('Contract, Edge-Case, Immutability & Concurrency Suite', () => {
  it('enforces measurement boundary values and strict immutability during scaling', () => {
    for (const badQty of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
      const item = resolveIngredientMeasurement({
        id: `bad_${String(badQty)}`,
        name: 'Rice',
        spokenName: 'chawal',
        quantity: badQty,
        unit: 'g',
        originalExpression: `${String(badQty)} g rice`,
      });
      expect(item.provenance).toBe('unknown');
      expect(item.quantity).toBeNull();
      expect(item.gramsEstimate).toBeNull();
      expect(item.scalable).toBe(false);
    }

    expect(formatCulinaryQuantity(0)).toBe('0');
    expect(formatCulinaryQuantity(-3)).toBe('0');
    expect(formatCulinaryQuantity(Number.NaN)).toBe('0');
    expect(formatCulinaryQuantity(0.97)).toBe('1');
    expect(formatCulinaryQuantity(1.96)).toBe('2');

    expect(formatMetricEstimate({ gramsRangeMin: 10, gramsRangeMax: 20, isLiquid: false }, 'plain')).toBe('10–20 g');
    expect(formatMetricEstimate({ gramsRangeMin: 10, gramsRangeMax: 20, isLiquid: false }, 'result')).toBe('Est. 10–20 g');
    expect(formatMetricEstimate({ gramsRangeMin: 10, gramsRangeMax: 20, isLiquid: false }, 'equivalent')).toBe('Estimated range: 10–20 g');

    const frozenRice = Object.freeze(
      resolveIngredientMeasurement({
        id: 'fr_rice',
        name: 'Rice',
        spokenName: 'chawal',
        quantity: 200,
        unit: 'g',
        originalExpression: '200 g rice',
      })
    );
    const frozenSalt = Object.freeze(
      resolveIngredientMeasurement({
        id: 'fr_salt',
        name: 'Salt',
        spokenName: 'namak',
        quantity: null,
        unit: 'unknown',
        originalExpression: 'swaad anusar namak',
      })
    );

    const halved = scaleIngredientsDeterministically([frozenRice, frozenSalt], 4, 2);
    expect(halved.ingredients[0].quantity).toBe(100);
    expect(halved.ingredients[1].quantity).toBeNull();
    expect(halved.scalingAdvisory).toContain('do not scale linearly');

    const slightUp = scaleIngredientsDeterministically([frozenRice, frozenSalt], 4, 5);
    expect(slightUp.ingredients[0].quantity).toBe(250);
    expect(slightUp.scalingAdvisory).toContain('1 ingredient(s) marked "to taste / unknown"');
  });

  it('validates keepUnknown and invalid confirmation values safely in applyUserMeasurementConfirmation', () => {
    const base = resolveIngredientMeasurement({
      id: 'ing_dash',
      name: 'Hing',
      spokenName: 'hing',
      quantity: 1,
      unit: 'dash',
      originalExpression: '1 dash hing',
    });
    const cleared = applyUserMeasurementConfirmation(base, {
      quantity: -5,
      unit: 'g',
      userNote: 'Left unmeasured',
    });
    expect(cleared.provenance).toBe('unknown');
    expect(cleared.quantity).toBeNull();
    expect(cleared.scalable).toBe(false);
    expect(cleared.needsClarification).toBe(false);
    expect(cleared.userNote).toBe('Left unmeasured');
  });

  it('validates strict API request and extraction response contracts', () => {
    expect(
      extractRecipeRequestSchema.safeParse({
        transcript: 'Ek katori dal',
        unexpectedField: 'blocked',
      }).success
    ).toBe(false);

    expect(
      extractRecipeRequestSchema.safeParse({
        transcript: 'hi',
      }).success
    ).toBe(false);

    expect(
      extractRecipeRequestSchema.safeParse({
        transcript: 'Ek katori dal aur paani',
        katoriMl: 50,
      }).success
    ).toBe(false);

    expect(
      extractRecipeRequestSchema.safeParse({
        transcript: 'एक कटोरी दाल\u0000 और पानी',
      }).data?.transcript
    ).toBe('एक कटोरी दाल और पानी');

    expect(
      generateRecipeImageRequestSchema.safeParse({
        recipeId: '../../etc/passwd',
        title: 'Dal',
        ingredients: [],
      }).success
    ).toBe(false);

    expect(
      rawAiExtractionSchema.safeParse({
        title: 'Dal',
        ingredients: [],
        steps: [],
      }).success
    ).toBe(false);
  });

  it('handles transcriptionService error, pre-abort, unconfigured key, and retry recovery paths', async () => {
    const makeAudio = () => ({
      buffer: Buffer.from('fake-audio-bytes'),
      mimeType: 'audio/webm',
      extension: 'webm',
      sizeBytes: 16,
      byteLength: 16,
    });

    await expect(
      transcribeCookingAudio(
        { audio: makeAudio(), language: 'hinglish', durationSeconds: 5 },
        { isKeyConfigured: () => false }
      )
    ).rejects.toMatchObject({ name: 'TranscriptionServiceError', statusCode: 503 });

    const preAborted = new AbortController();
    preAborted.abort();
    await expect(
      transcribeCookingAudio(
        { audio: makeAudio(), language: 'hi', durationSeconds: 5, signal: preAborted.signal },
        { isKeyConfigured: () => true }
      )
    ).rejects.toMatchObject({ statusCode: 499 });

    // Transient 503 retries once and succeeds
    const invokeAudioModel = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('temporary overload'), { status: 503 }))
      .mockResolvedValueOnce({ output_text: 'Ek katori chawal aur thoda sa namak.' });

    const res = await transcribeCookingAudio(
      { audio: makeAudio(), language: 'hinglish', durationSeconds: 10 },
      { isKeyConfigured: () => true, invokeAudioModel }
    );
    expect(invokeAudioModel).toHaveBeenCalledTimes(2);
    expect(res.originalTranscript).toContain('chawal');
    expect(res.uncertainTokens.length).toBeGreaterThanOrEqual(2);

    // Empty output surfaces 502 TranscriptionServiceError
    await expect(
      transcribeCookingAudio(
        { audio: makeAudio(), language: 'en', durationSeconds: 5 },
        { isKeyConfigured: () => true, invokeAudioModel: async () => ({ output_text: '   ' }) }
      )
    ).rejects.toBeInstanceOf(TranscriptionServiceError);
  });

  it('handles recipeExtractionService empty, malformed JSON, schema failure, abort, and step re-sorting', async () => {
    await expect(
      extractStructuredRecipe(
        { transcript: 'Ek katori dal', language: 'hinglish', katoriMl: 150, defaultServings: 4 },
        { isKeyConfigured: () => false }
      )
    ).rejects.toMatchObject({ statusCode: 503 });

    const preAborted = new AbortController();
    preAborted.abort();
    await expect(
      extractStructuredRecipe(
        {
          transcript: 'Ek katori dal',
          language: 'hinglish',
          katoriMl: 150,
          defaultServings: 4,
          signal: preAborted.signal,
        },
        { isKeyConfigured: () => true }
      )
    ).rejects.toMatchObject({ statusCode: 499 });

    await expect(
      extractStructuredRecipe(
        { transcript: 'Ek katori dal', language: 'hinglish', katoriMl: 150, defaultServings: 4 },
        { isKeyConfigured: () => true, invokeModel: async () => ({ output_text: 'not-json{' }) }
      )
    ).rejects.toBeInstanceOf(RecipeExtractionError);

    await expect(
      extractStructuredRecipe(
        { transcript: 'Ek katori dal', language: 'hinglish', katoriMl: 150, defaultServings: 4 },
        {
          isKeyConfigured: () => true,
          invokeModel: async () => ({ output_text: JSON.stringify({ title: 'Incomplete' }) }),
        }
      )
    ).rejects.toMatchObject({ statusCode: 502 });

    // Valid out-of-order steps get deterministically sorted and re-indexed
    const sorted = await extractStructuredRecipe(
      { transcript: '250 gram aloo jeera sabzi', language: 'hinglish', katoriMl: 150, defaultServings: 4 },
      {
        isKeyConfigured: () => true,
        invokeModel: async () => ({ output_text: makeValidExtractionJson() }),
      }
    );
    expect(sorted.steps.map((s) => s.stepNumber)).toEqual([1, 2]);
    expect(sorted.steps[0].instruction).toContain('Temper jeera');
  });

  it('coalesces duplicate concurrent extractions per UID, isolates across UIDs, and handles aborts cleanly', async () => {
    let modelCalls = 0;
    let releaseCall!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseCall = resolve;
    });
    let sharedSignalSeen: AbortSignal | undefined;

    const runCoalesced = createRecipeExtractionCoalescer({
      isKeyConfigured: () => true,
      invokeModel: async ({ signal }) => {
        modelCalls += 1;
        sharedSignalSeen = signal;
        await gate;
        return { output_text: makeValidExtractionJson() };
      },
    });

    const payload = {
      transcript: '250 gram aloo aur ek katori gobhi',
      language: 'hinglish' as const,
      katoriMl: 150,
      defaultServings: 4,
    };

    // Pre-aborted subscriber rejects with 499 without starting a model call
    const alreadyAborted = new AbortController();
    alreadyAborted.abort();
    await expect(runCoalesced('uid_alice', payload, alreadyAborted.signal)).rejects.toMatchObject({
      statusCode: 499,
    });
    expect(modelCalls).toBe(0);

    // Two concurrent identical requests for uid_alice share 1 call; uid_bob gets an isolated call
    const ac1 = new AbortController();
    const ac2 = new AbortController();
    const acBob = new AbortController();

    const p1 = runCoalesced('uid_alice', payload, ac1.signal);
    const p2 = runCoalesced('uid_alice', payload, ac2.signal);
    const pBob = runCoalesced('uid_bob', payload, acBob.signal);

    expect(modelCalls).toBe(2);

    // Aborting only 1 of Alice's 2 subscribers must NOT abort shared upstream call
    ac1.abort();
    await expect(p1).rejects.toMatchObject({ statusCode: 499 });
    expect(sharedSignalSeen?.aborted).toBe(false);

    releaseCall();
    const [r2, rBob] = await Promise.all([p2, pBob]);
    expect(r2.title).toBe('Aloo Gobhi');
    expect(rBob.title).toBe('Aloo Gobhi');
  });

  it('handles empty and short Devanagari transcripts safely', () => {
    const empty = analyzeTranscriptUncertainties('');
    expect(empty.uncertainTokens).toEqual([]);
    expect(empty.warnings[0]).toContain('No speech');

    const shortHindi = analyzeTranscriptUncertainties('दो चम्मच');
    expect(shortHindi.warnings.some((w) => w.includes('very short'))).toBe(true);
    expect(shortHindi.uncertainTokens.some((t) => t.text === 'चम्मच')).toBe(true);
  });
});
