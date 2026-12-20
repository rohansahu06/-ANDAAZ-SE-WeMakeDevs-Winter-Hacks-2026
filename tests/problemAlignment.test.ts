// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClarificationDialog } from '../src/components/ClarificationDialog';
import {
  applyUserMeasurementConfirmation,
  resolveIngredientMeasurement,
  scaleIngredientsDeterministically,
  STANDARD_GLASS_ML,
} from '../src/domain/measurements';
import { analyzeTranscriptUncertainties } from '../src/domain/transcriptAnalyzer';
import { extractRecipeFromTranscript } from '../src/services/voiceApi';
import { extractStructuredRecipe } from '../server/src/services/recipeExtractionService';

describe('Parameter 6 — Problem Statement Alignment Excellence', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('handles realistic Hinglish and Devanagari cooking cues honestly', () => {
    const atta = resolveIngredientMeasurement({
      id: 'pa_atta',
      name: 'Wheat Flour',
      spokenName: 'aata',
      quantity: 1,
      unit: 'mutthi',
      originalExpression: 'ek mutthi aata',
    });
    expect(atta.provenance).toBe('estimated');
    expect(atta.gramsRangeMin).toBe(24);
    expect(atta.gramsRangeMax).toBe(34);
    expect(atta.needsClarification).toBe(true);

    const namak = resolveIngredientMeasurement({
      id: 'pa_namak',
      name: 'Salt',
      spokenName: 'namak',
      quantity: null,
      unit: 'unknown',
      originalExpression: 'thoda sa namak',
    });
    expect(namak.provenance).toBe('unknown');
    expect(namak.gramsEstimate).toBeNull();
    expect(namak.scalable).toBe(false);

    const tel = resolveIngredientMeasurement({
      id: 'pa_tel',
      name: 'Oil',
      spokenName: 'tel',
      quantity: 2,
      unit: 'chammach',
      originalExpression: 'do chammach tel',
    });
    expect(tel.unit).toBe('tsp');
    expect(tel.provenance).toBe('estimated');
    expect(tel.isLiquid).toBe(true);
    expect(tel.gramsEstimate).toBe(9.1);

    const aloo = resolveIngredientMeasurement({
      id: 'pa_aloo',
      name: 'Potato',
      spokenName: 'aloo',
      quantity: 250,
      unit: 'gram',
      originalExpression: '250 gram aloo',
      explicitlySpoken: true,
    });
    expect(aloo.provenance).toBe('explicit');
    expect(aloo.unit).toBe('g');
    expect(aloo.gramsEstimate).toBe(250);
    expect(aloo.scalable).toBe(true);

    const doodh = resolveIngredientMeasurement({
      id: 'pa_doodh',
      name: 'Milk',
      spokenName: 'doodh',
      quantity: 1,
      unit: 'cup',
      originalExpression: 'ek cup doodh',
    });
    expect(doodh.provenance).toBe('estimated');
    expect(doodh.isLiquid).toBe(true);
    expect(doodh.gramsEstimate).toBe(247.2);

    const mirch = resolveIngredientMeasurement({
      id: 'pa_mirch',
      name: 'Red Chili Powder',
      spokenName: 'mirch',
      quantity: null,
      unit: 'unknown',
      originalExpression: 'swaad anusar mirch',
    });
    expect(mirch.provenance).toBe('unknown');
    expect(mirch.gramsEstimate).toBeNull();
    expect(mirch.scalable).toBe(false);
  });

  it('matches Devanagari aliases across newly added Indian pantry profiles', () => {
    const cases: Array<{ name: string; unit: string; expectedMin: number; expectedMax: number }> = [
      { name: 'प्याज', unit: 'piece', expectedMin: 90, expectedMax: 130 },
      { name: 'टमाटर', unit: 'piece', expectedMin: 85, expectedMax: 120 },
      { name: 'लहसुन', unit: 'clove', expectedMin: 3, expectedMax: 5 },
      { name: 'आलू', unit: 'piece', expectedMin: 90, expectedMax: 140 },
      { name: 'मटर', unit: 'mutthi', expectedMin: 28, expectedMax: 40 },
      { name: 'गाजर', unit: 'piece', expectedMin: 60, expectedMax: 95 },
      { name: 'गोभी', unit: 'piece', expectedMin: 350, expectedMax: 500 },
      { name: 'धनिया', unit: 'mutthi', expectedMin: 10, expectedMax: 20 },
      { name: 'चीनी', unit: 'mutthi', expectedMin: 30, expectedMax: 42 },
      { name: 'चिकन', unit: 'piece', expectedMin: 55, expectedMax: 85 },
    ];

    for (const tc of cases) {
      const resolved = resolveIngredientMeasurement({
        id: `hi_${tc.name}`,
        name: tc.name,
        spokenName: tc.name,
        quantity: 1,
        unit: tc.unit,
        originalExpression: `1 ${tc.unit} ${tc.name}`,
        explicitlySpoken: true,
      });
      expect(resolved.gramsRangeMin, `${tc.name} min`).toBe(tc.expectedMin);
      expect(resolved.gramsRangeMax, `${tc.name} max`).toBe(tc.expectedMax);
    }

    const paneer = resolveIngredientMeasurement({
      id: 'hi_paneer',
      name: 'पनीर',
      spokenName: 'पनीर',
      quantity: 1,
      unit: 'कटोरी',
      originalExpression: '1 कटोरी पनीर',
      katoriMl: 150,
    });
    expect(paneer.gramsEstimate).toBe(123);

    const jeera = resolveIngredientMeasurement({
      id: 'hi_jeera',
      name: 'जीरा',
      spokenName: 'जीरा',
      quantity: 1,
      unit: 'चुटकी',
      originalExpression: '1 चुटकी जीरा',
    });
    expect(jeera.gramsRangeMin).toBe(0.3);
    expect(jeera.gramsRangeMax).toBe(0.7);

    // 1 inch ginger must NOT be assigned whole-piece knob weight (12–20 g)
    const adrakInch = resolveIngredientMeasurement({
      id: 'hi_adrak_inch',
      name: 'अदरक',
      spokenName: 'अदरक',
      quantity: 1,
      unit: 'इंच',
      originalExpression: '1 इंच अदरक',
      explicitlySpoken: true,
    });
    expect(adrakInch.unit).toBe('inch');
    expect(adrakInch.gramsEstimate).toBeNull();
    expect(adrakInch.provenance).toBe('explicit');
  });

  it('reports STANDARD_GLASS_ML (250 ml) rather than katoriMl in glass clarification prompts', () => {
    const waterGlass = resolveIngredientMeasurement({
      id: 'glass_water',
      name: 'Water',
      spokenName: 'paani',
      quantity: 1,
      unit: 'glass',
      originalExpression: 'ek glass paani',
      katoriMl: 120,
    });

    expect(waterGlass.gramsEstimate).toBe(STANDARD_GLASS_ML);
    expect(waterGlass.needsClarification).toBe(true);
    expect(waterGlass.clarificationQuestion).toContain(`${STANDARD_GLASS_ML} ml`);
    expect(waterGlass.clarificationQuestion).not.toContain('120 ml');
  });

  it('flags unsupported units as unknown instead of falsely explicit and keeps them unscalable', () => {
    const dashSalt = resolveIngredientMeasurement({
      id: 'dash_salt',
      name: 'Salt',
      spokenName: 'namak',
      quantity: 1,
      unit: 'dash',
      originalExpression: '1 dash salt',
      explicitlySpoken: true,
    });

    expect(dashSalt.provenance).toBe('unknown');
    expect(dashSalt.confidence).toBe('low');
    expect(dashSalt.needsClarification).toBe(true);
    expect(dashSalt.scalable).toBe(false);
    expect(dashSalt.gramsEstimate).toBeNull();
    expect(dashSalt.quantity).toBe(1);
    expect(dashSalt.unit).toBe('dash');
    expect(dashSalt.originalExpression).toBe('1 dash salt');
    expect(dashSalt.clarificationQuestion).toContain('not a recognized standard measure');

    const scaled = scaleIngredientsDeterministically([dashSalt], 4, 8);
    expect(scaled.unscalableCount).toBe(1);
    expect(scaled.ingredients[0].quantity).toBe(1);
    expect(scaled.ingredients[0].provenance).toBe('unknown');
  });

  it('flags chammach / chamach / चम्मच as household spoon measures in transcript analysis', () => {
    const hinglish = analyzeTranscriptUncertainties('Do chammach tel aur ek chamach jeera daalein.');
    const hinglishUnits = hinglish.uncertainTokens
      .filter((t) => t.category === 'unit')
      .map((t) => t.text.toLowerCase());
    expect(hinglishUnits).toContain('chammach');
    expect(hinglishUnits).toContain('chamach');

    const hindi = analyzeTranscriptUncertainties('दो चम्मच तेल और स्वादानुसार नमक डालें।');
    const hindiUnits = hindi.uncertainTokens
      .filter((t) => t.category === 'unit')
      .map((t) => t.text);
    expect(hindiUnits).toContain('चम्मच');
  });

  it('preserves user-confirmed AND explicitly kept-unknown decisions across re-extraction', async () => {
    const baseSalt = resolveIngredientMeasurement({
      id: 'ing_salt',
      name: 'Salt',
      spokenName: 'namak',
      quantity: null,
      unit: 'unknown',
      originalExpression: 'thoda sa namak',
    });
    const keptUnknown = applyUserMeasurementConfirmation(baseSalt, {
      quantity: null,
      unit: 'unknown',
      keepUnknown: true,
      userNote: 'Season lightly for elders',
    });

    const baseRice = resolveIngredientMeasurement({
      id: 'ing_rice',
      name: 'Basmati Rice',
      spokenName: 'chawal',
      quantity: 1,
      unit: 'katori',
      originalExpression: 'ek katori chawal',
    });
    const confirmedRice = applyUserMeasurementConfirmation(baseRice, {
      quantity: 180,
      unit: 'g',
      userNote: 'Grandma steel katori',
    });

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, data: { id: 'recipe_mock', ingredients: [] } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await extractRecipeFromTranscript({
      transcript: 'ek katori chawal aur thoda sa namak',
      language: 'hinglish',
      katoriMl: 150,
      defaultServings: 4,
      existingIngredients: [keptUnknown, confirmedRice],
      idToken: 'test-token',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(body.confirmedOverrides).toEqual([
      {
        spokenName: 'namak',
        name: 'Salt',
        quantity: null,
        unit: 'to taste / as needed',
        userNote: 'Season lightly for elders',
      },
      {
        spokenName: 'chawal',
        name: 'Basmati Rice',
        quantity: 180,
        unit: 'g',
        userNote: 'Grandma steel katori',
      },
    ]);

    const extracted = await extractStructuredRecipe(
      {
        transcript: 'ek katori chawal aur thoda sa namak',
        language: 'hinglish',
        katoriMl: 150,
        defaultServings: 4,
        confirmedOverrides: body.confirmedOverrides,
      },
      {
        isKeyConfigured: () => true,
        invokeModel: async () => ({
          output_text: JSON.stringify({
            title: 'Simple Jeera Rice',
            description: 'Family staple',
            cuisine: 'North Indian',
            servings: 4,
            prepTimeMinutes: 5,
            cookTimeMinutes: 15,
            ingredients: [
              {
                name: 'Salt',
                spokenName: 'namak',
                quantity: 1,
                unit: 'tsp',
                originalExpression: 'thoda sa namak',
                preparationState: 'unspecified',
                explicitlySpoken: false,
              },
              {
                name: 'Basmati Rice',
                spokenName: 'chawal',
                quantity: 1,
                unit: 'katori',
                originalExpression: 'ek katori chawal',
                preparationState: 'soaked',
                explicitlySpoken: true,
              },
            ],
            steps: [
              {
                stepNumber: 1,
                instruction: 'Rinse rice and cook with salt.',
                durationMinutes: 15,
                heatLevel: 'medium',
                tip: null,
              },
            ],
              aiSuggestions: [],
              uncertainties: [],
            }),
        }),
      }
    );

    const extractedSalt = extracted.ingredients.find((i) => i.spokenName === 'namak');
    expect(extractedSalt?.provenance).toBe('unknown');
    expect(extractedSalt?.quantity).toBeNull();
    expect(extractedSalt?.gramsEstimate).toBeNull();
    expect(extractedSalt?.needsClarification).toBe(false);
    expect(extractedSalt?.userNote).toBe('Season lightly for elders');

    const extractedRice = extracted.ingredients.find((i) => i.spokenName === 'chawal');
    expect(extractedRice?.provenance).toBe('user_confirmed');
    expect(extractedRice?.quantity).toBe(180);
    expect(extractedRice?.unit).toBe('g');
    expect(extractedRice?.userNote).toBe('Grandma steel katori');
  });

  it('defaults ClarificationDialog unit select to a valid option when ingredient has an unsupported unit', () => {
    const onConfirm = vi.fn();
    const unsupported = resolveIngredientMeasurement({
      id: 'ing_dash',
      name: 'Hing',
      spokenName: 'hing',
      quantity: 1,
      unit: 'dash',
      originalExpression: '1 dash hing',
    });

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    act(() => {
      root.render(
        React.createElement(ClarificationDialog, {
          ingredient: unsupported,
          defaultKatoriMl: 150,
          onClose: vi.fn(),
          onConfirm,
        })
      );
    });

    const unitSelect = host.querySelector('#clarify-unit') as HTMLSelectElement | null;
    expect(unitSelect).not.toBeNull();
    expect(unitSelect?.value).toBe('g');

    const buttons = Array.from(host.querySelectorAll('button'));
    const keepUnknownBtn = buttons.find((b) =>
      b.textContent?.includes('Leave Unknown / To Taste')
    );
    expect(keepUnknownBtn).toBeDefined();

    act(() => {
      keepUnknownBtn?.click();
    });

    expect(onConfirm).toHaveBeenCalledWith({
      quantity: null,
      unit: 'unknown',
      keepUnknown: true,
      userNote: '',
    });

    act(() => {
      root.unmount();
    });
  });
});
