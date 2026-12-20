import { describe, expect, it } from 'vitest';
import {
  applyUserMeasurementConfirmation,
  CULINARY_UNIT_OPTIONS,
  formatCulinaryQuantity,
  formatMetricEstimate,
  resolveIngredientMeasurement,
  scaleIngredientsDeterministically,
} from '../src/domain/measurements';

describe('Deterministic Measurement Engine', () => {
  it('keeps explicitly spoken metric weights as explicit without fabrication', () => {
    const item = resolveIngredientMeasurement({
      id: 'ing_1',
      name: 'Paneer',
      spokenName: 'paneer',
      quantity: 250,
      unit: 'gram',
      originalExpression: 'lagbhag 250 gram paneer',
      explicitlySpoken: true,
    });

    expect(item.provenance).toBe('explicit');
    expect(item.unit).toBe('g');
    expect(item.gramsEstimate).toBe(250);
    expect(item.gramsRangeMin).toBe(250);
    expect(item.gramsRangeMax).toBe(250);
    expect(item.needsClarification).toBe(false);
    expect(item.scalable).toBe(true);
  });

  it('uses ingredient-specific density rather than universal tbsp conversion', () => {
    const oil = resolveIngredientMeasurement({
      id: 'oil',
      name: 'Cooking Oil',
      spokenName: 'tel',
      quantity: 1,
      unit: 'tbsp',
      originalExpression: 'ek bada chammach tel',
    });

    const flour = resolveIngredientMeasurement({
      id: 'flour',
      name: 'Wheat Flour',
      spokenName: 'atta',
      quantity: 1,
      unit: 'tbsp',
      originalExpression: 'ek bada chammach atta',
    });

    const salt = resolveIngredientMeasurement({
      id: 'salt',
      name: 'Salt',
      spokenName: 'namak',
      quantity: 1,
      unit: 'tbsp',
      originalExpression: 'ek bada chammach namak',
    });

    expect(oil.provenance).toBe('estimated');
    expect(flour.provenance).toBe('estimated');
    expect(salt.provenance).toBe('estimated');
    expect(oil.gramsEstimate).not.toBe(flour.gramsEstimate);
    expect(salt.gramsEstimate).toBeGreaterThan(oil.gramsEstimate!);
    expect(oil.gramsEstimate).toBeGreaterThan(flour.gramsEstimate!);
  });

  it('never fabricates gram values for qualitative Hinglish cues like thoda sa namak', () => {
    const salt = resolveIngredientMeasurement({
      id: 'salt_vague',
      name: 'Salt (Namak)',
      spokenName: 'namak',
      quantity: null,
      unit: 'unknown',
      originalExpression: 'thoda sa namak',
    });

    const water = resolveIngredientMeasurement({
      id: 'water_vague',
      name: 'Water (Paani)',
      spokenName: 'paani',
      quantity: null,
      unit: 'unknown',
      originalExpression: 'zaroorat ke hisaab se paani',
    });

    expect(salt.provenance).toBe('unknown');
    expect(salt.gramsEstimate).toBeNull();
    expect(salt.needsClarification).toBe(true);
    expect(salt.scalable).toBe(false);

    expect(water.provenance).toBe('unknown');
    expect(water.gramsEstimate).toBeNull();
    expect(water.scalable).toBe(false);
  });

  it('applies calibrated katori volume for household bowls and flags clarification', () => {
    const smallKatoriRice = resolveIngredientMeasurement({
      id: 'rice_small',
      name: 'Basmati Rice',
      spokenName: 'chawal',
      quantity: 1,
      unit: 'katori',
      originalExpression: 'ek katori chawal',
      katoriMl: 100,
    });

    const largeKatoriRice = resolveIngredientMeasurement({
      id: 'rice_large',
      name: 'Basmati Rice',
      spokenName: 'chawal',
      quantity: 1,
      unit: 'katori',
      originalExpression: 'ek katori chawal',
      katoriMl: 200,
    });

    expect(smallKatoriRice.provenance).toBe('estimated');
    expect(smallKatoriRice.needsClarification).toBe(true);
    expect(smallKatoriRice.gramsEstimate).toBe(85);
    expect(largeKatoriRice.gramsEstimate).toBe(170);
  });

  it('estimates mutthi (handful) as an honest range and upgrades to user_confirmed upon verification', () => {
    const handfulRice = resolveIngredientMeasurement({
      id: 'rice_mutthi',
      name: 'Basmati Rice',
      spokenName: 'chawal',
      quantity: 2,
      unit: 'mutthi',
      originalExpression: 'do mutthi chawal',
    });

    expect(handfulRice.provenance).toBe('estimated');
    expect(handfulRice.gramsRangeMin).toBe(56);
    expect(handfulRice.gramsRangeMax).toBe(84);

    const confirmed = applyUserMeasurementConfirmation(handfulRice, {
      quantity: 75,
      unit: 'g',
      userNote: 'Measured with kitchen scale',
    });

    expect(confirmed.provenance).toBe('user_confirmed');
    expect(confirmed.gramsEstimate).toBe(75);
    expect(confirmed.needsClarification).toBe(false);
    expect(confirmed.originalExpression).toBe('do mutthi chawal');
  });

  it('scales deterministic quantities immutably without modifying unknown items', () => {
    const rice = resolveIngredientMeasurement({
      id: 'rice',
      name: 'Rice',
      spokenName: 'chawal',
      quantity: 1,
      unit: 'katori',
      originalExpression: 'ek katori chawal',
    });
    const salt = resolveIngredientMeasurement({
      id: 'salt',
      name: 'Salt',
      spokenName: 'namak',
      quantity: null,
      unit: 'unknown',
      originalExpression: 'thoda sa namak',
    });

    const result = scaleIngredientsDeterministically([rice, salt], 4, 8);

    expect(rice.quantity).toBe(1); // original unchanged
    expect(result.ingredients[0].quantity).toBe(2);
    expect(result.ingredients[1].quantity).toBeNull();
    expect(result.unscalableCount).toBe(1);
    expect(result.scalingAdvisory).toContain('do not scale linearly');
  });

  it('rejects zero or negative servings during scaling', () => {
    expect(() => scaleIngredientsDeterministically([], 4, 0)).toThrow();
    expect(() => scaleIngredientsDeterministically([], 0, 4)).toThrow();
    expect(() => scaleIngredientsDeterministically([], 4, -2)).toThrow();
  });

  it('formats common kitchen fractions cleanly', () => {
    expect(formatCulinaryQuantity(0.5)).toBe('1/2');
    expect(formatCulinaryQuantity(1.25)).toBe('1 1/4');
    expect(formatCulinaryQuantity(2.67)).toBe('2 2/3');
    expect(formatCulinaryQuantity(0.125)).toBe('1/8');
  });

  it('uses word-boundary longest-alias matching so kadi patta does not match atta', () => {
    const curryLeaves = resolveIngredientMeasurement({
      id: 'herbs_1',
      name: 'Kadi Patta (Curry Leaves)',
      spokenName: 'kadi patta',
      quantity: 1,
      unit: 'mutthi',
      originalExpression: 'ek mutthi kadi patta',
    });

    expect(curryLeaves.gramsRangeMin).toBe(10);
    expect(curryLeaves.gramsRangeMax).toBe(20);

    const chicken = resolveIngredientMeasurement({
      id: 'chick_1',
      name: 'Chicken',
      spokenName: 'chicken',
      quantity: 500,
      unit: 'g',
      originalExpression: '500 gram chicken',
      explicitlySpoken: true,
    });
    expect(chicken.provenance).toBe('explicit');
    expect(chicken.gramsEstimate).toBe(500);
  });

  it('preserves quarter and eighth fractions when scaling recipes down', () => {
    const ghee = resolveIngredientMeasurement({
      id: 'ghee_1',
      name: 'Ghee',
      spokenName: 'ghee',
      quantity: 1,
      unit: 'tbsp',
      originalExpression: 'ek bada chammach ghee',
    });
    const cumin = resolveIngredientMeasurement({
      id: 'jeera_1',
      name: 'Jeera',
      spokenName: 'jeera',
      quantity: 0.5,
      unit: 'tsp',
      originalExpression: 'aadha chammach jeera',
    });

    const downscaled = scaleIngredientsDeterministically([ghee, cumin], 4, 1);
    expect(downscaled.ingredients[0].quantity).toBe(0.25);
    expect(formatCulinaryQuantity(downscaled.ingredients[0].quantity!)).toBe('1/4');
    expect(downscaled.ingredients[1].quantity).toBe(0.125);
    expect(formatCulinaryQuantity(downscaled.ingredients[1].quantity!)).toBe('1/8');
  });

  it('upgrades qualitative expressions cleanly upon user confirmation and scales them afterwards', () => {
    const salt = resolveIngredientMeasurement({
      id: 'salt_confirm',
      name: 'Salt',
      spokenName: 'namak',
      quantity: null,
      unit: 'unknown',
      originalExpression: 'thoda sa namak',
    });
    expect(salt.provenance).toBe('unknown');

    const confirmed = applyUserMeasurementConfirmation(salt, {
      quantity: 1,
      unit: 'tsp',
    });

    expect(confirmed.provenance).toBe('user_confirmed');
    expect(confirmed.scalable).toBe(true);
    expect(confirmed.unit).toBe('tsp');
    expect(confirmed.gramsEstimate).toBe(6); // 5ml * 1.2 density
    expect(confirmed.needsClarification).toBe(false);
    expect(confirmed.originalExpression).toBe('thoda sa namak');

    const doubled = scaleIngredientsDeterministically([confirmed], 4, 8);
    expect(doubled.ingredients[0].quantity).toBe(2);
    expect(doubled.ingredients[0].gramsEstimate).toBe(12);
    expect(doubled.unscalableCount).toBe(0);
  });

  it('handles regional Indian units (pao, gaddi, gathi) and plural normalization accurately', () => {
    const paneer = resolveIngredientMeasurement({
      id: 'pao_paneer',
      name: 'Paneer',
      spokenName: 'paneer',
      quantity: 1,
      unit: 'pao',
      originalExpression: 'ek pao paneer',
    });
    expect(paneer.unit).toBe('pao');
    expect(paneer.gramsEstimate).toBe(250);
    expect(paneer.provenance).toBe('estimated');

    const spinach = resolveIngredientMeasurement({
      id: 'palak_gaddi',
      name: 'Spinach (Palak)',
      spokenName: 'palak',
      quantity: 1,
      unit: 'gaddi',
      originalExpression: 'ek gaddi palak',
    });
    expect(spinach.unit).toBe('bunch');
    expect(spinach.gramsRangeMin).toBe(50);
    expect(spinach.gramsRangeMax).toBe(80);

    const garlic = resolveIngredientMeasurement({
      id: 'lahsun_cloves',
      name: 'Garlic',
      spokenName: 'lahsun',
      quantity: 4,
      unit: 'cloves',
      originalExpression: '4 cloves garlic',
      explicitlySpoken: true,
    });
    expect(garlic.unit).toBe('clove');
    expect(garlic.gramsEstimate).toBe(16);
  });

  it('formats tiny positive quantities without collapsing to zero and supports eighth fractions', () => {
    expect(formatCulinaryQuantity(0.04)).toBe('0.04');
    expect(formatCulinaryQuantity(0.375)).toBe('3/8');
    expect(formatCulinaryQuantity(0.625)).toBe('5/8');
    expect(formatCulinaryQuantity(0.875)).toBe('7/8');
  });

  it('resolves Devanagari Hindi units, pantry ingredients, and qualitative expressions', () => {
    const dal = resolveIngredientMeasurement({
      id: 'hi_dal',
      name: 'अरहर दाल',
      spokenName: 'अरहर दाल',
      quantity: 1,
      unit: 'कटोरी',
      originalExpression: '1 कटोरी अरहर दाल',
      katoriMl: 150,
    });
    expect(dal.unit).toBe('katori');
    expect(dal.provenance).toBe('estimated');
    expect(dal.gramsEstimate).toBe(132);

    const chawal = resolveIngredientMeasurement({
      id: 'hi_rice',
      name: 'चावल',
      spokenName: 'चावल',
      quantity: 2,
      unit: 'मुट्ठी',
      originalExpression: '2 मुट्ठी चावल',
    });
    expect(chawal.unit).toBe('mutthi');
    expect(chawal.gramsRangeMin).toBe(56);
    expect(chawal.gramsRangeMax).toBe(84);

    const salt = resolveIngredientMeasurement({
      id: 'hi_salt',
      name: 'नमक',
      spokenName: 'नमक',
      quantity: 1,
      unit: 'चम्मच',
      originalExpression: 'स्वादानुसार नमक',
    });
    expect(salt.provenance).toBe('unknown');
    expect(salt.gramsEstimate).toBeNull();
    expect(salt.needsClarification).toBe(true);
  });

  it('exposes complete CULINARY_UNIT_OPTIONS including regional Indian measures', () => {
    const values = CULINARY_UNIT_OPTIONS.map((opt) => opt.value);
    for (const expected of ['katori', 'mutthi', 'chutki', 'pao', 'bunch', 'pod', 'glass', 'tbsp', 'tsp', 'g', 'ml']) {
      expect(values).toContain(expected);
    }
  });

  it('uses word-boundary matching so substrings like wholesome do not trigger false unknown provenance', () => {
    const wholesomeAtta = resolveIngredientMeasurement({
      id: 'atta_wholesome',
      name: 'Wholesome Atta',
      spokenName: 'atta',
      quantity: 250,
      unit: 'g',
      originalExpression: '250 g wholesome atta',
      explicitlySpoken: true,
    });
    expect(wholesomeAtta.provenance).toBe('explicit');
    expect(wholesomeAtta.scalable).toBe(true);
    expect(wholesomeAtta.gramsEstimate).toBe(250);

    const belittleEdge = resolveIngredientMeasurement({
      id: 'belittle_edge',
      name: 'Cumin',
      spokenName: 'jeera',
      quantity: 2,
      unit: 'tsp',
      originalExpression: '2 tsp do not belittle flavor',
      explicitlySpoken: true,
    });
    expect(belittleEdge.provenance).toBe('estimated');
    expect(belittleEdge.scalable).toBe(true);

    const actualSome = resolveIngredientMeasurement({
      id: 'some_salt',
      name: 'Salt',
      spokenName: 'namak',
      quantity: null,
      unit: 'unknown',
      originalExpression: 'some salt to taste',
    });
    expect(actualSome.provenance).toBe('unknown');
    expect(actualSome.scalable).toBe(false);
    expect(actualSome.gramsEstimate).toBeNull();
  });

  it('uses dedicated flattened rice (poha) bulk density instead of raw rice density', () => {
    const poha = resolveIngredientMeasurement({
      id: 'poha_katori',
      name: 'Poha',
      spokenName: 'पोहा',
      quantity: 2,
      unit: 'कटोरी',
      originalExpression: 'दो कटोरी पोहा',
      katoriMl: 150,
    });

    // 2 * 150 ml * 0.38 g/ml = 114 g (not ~255 g from 0.85 g/ml raw rice)
    expect(poha.provenance).toBe('estimated');
    expect(poha.needsClarification).toBe(true);
    expect(poha.gramsEstimate).toBe(114);
    expect(poha.gramsRangeMin).toBe(98);
    expect(poha.gramsRangeMax).toBe(130);

    const pohaMutthi = resolveIngredientMeasurement({
      id: 'poha_mutthi',
      name: 'पोहा',
      spokenName: 'पोहा',
      quantity: 1,
      unit: 'मुट्ठी',
      originalExpression: '1 मुट्ठी पोहा',
    });
    expect(pohaMutthi.gramsRangeMin).toBe(14);
    expect(pohaMutthi.gramsRangeMax).toBe(22);
  });

  it('normalizes precomposed Devanagari nukta characters (e.g. U+095C) across units and qualitative cues', () => {
    // Precomposed U+095C (ड़) in बड़ा चम्मच and थोड़ा matches canonical U+0921+U+093C aliases.
    const oil = resolveIngredientMeasurement({
      id: 'nukta_tbsp',
      name: 'Cooking Oil',
      spokenName: 'तेल',
      quantity: 1,
      unit: 'ब\u095cा चम्मच',
      originalExpression: 'एक ब\u095cा चम्मच तेल',
    });
    expect(oil.unit).toBe('tbsp');
    expect(oil.provenance).toBe('estimated');
    expect(oil.gramsEstimate).toBe(13.7);

    const vagueCurryLeaves = resolveIngredientMeasurement({
      id: 'nukta_vague',
      name: 'Curry Leaves',
      spokenName: 'क\u095dी पत्ता',
      quantity: 1,
      unit: 'sprig',
      originalExpression: 'थो\u095cा क\u095dी पत्ता',
    });
    expect(vagueCurryLeaves.provenance).toBe('unknown');
    expect(vagueCurryLeaves.gramsEstimate).toBeNull();
    expect(vagueCurryLeaves.needsClarification).toBe(true);
    expect(vagueCurryLeaves.scalable).toBe(false);
  });

  it('formats metric estimates consistently across plain, result, and equivalent styles', () => {
    expect(
      formatMetricEstimate({ gramsRangeMin: null, gramsRangeMax: null, isLiquid: false }, 'result')
    ).toBeNull();

    expect(
      formatMetricEstimate({ gramsRangeMin: 250, gramsRangeMax: 250, isLiquid: false }, 'plain')
    ).toBe('250 g');
    expect(
      formatMetricEstimate({ gramsRangeMin: 250, gramsRangeMax: 250, isLiquid: false }, 'result')
    ).toBe('≈ 250 g');
    expect(
      formatMetricEstimate({ gramsRangeMin: 250, gramsRangeMax: 250, isLiquid: false }, 'equivalent')
    ).toBe('Equivalent: 250 g');

    expect(
      formatMetricEstimate({ gramsRangeMin: 140, gramsRangeMax: 180, isLiquid: true }, 'plain')
    ).toBe('140–180 ml');
    expect(
      formatMetricEstimate({ gramsRangeMin: 140, gramsRangeMax: 180, isLiquid: true }, 'result')
    ).toBe('Est. 140–180 ml');
    expect(
      formatMetricEstimate({ gramsRangeMin: 140, gramsRangeMax: 180, isLiquid: true }, 'equivalent')
    ).toBe('Estimated range: 140–180 ml');
  });
});
