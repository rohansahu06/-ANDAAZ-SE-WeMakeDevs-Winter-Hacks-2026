// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecipePhotoCard } from '../src/components/RecipePhotoCard';
import {
  buildRecipeImagePrompt,
  computeRecipeVisualFingerprint,
  RECIPE_IMAGE_PROMPT_VERSION,
} from '../src/domain/recipeImagePrompt';
import {
  CULINARY_IMAGES,
  inferRecipeImageKey,
} from '../src/lib/culinaryAssets';
import { createApiApp } from '../server/src/app';
import { createTestAuthVerifier, TEST_AUTH_HEADER } from './helpers/testAuth';
import {
  clearRecipeImageCacheForTesting,
  generateRecipeImage,
  MAX_REGENERATIONS_PER_RECIPE,
  RecipeImageError,
} from '../server/src/services/recipeImageService';

// Minimal valid 1x1 PNG binary buffer (67 bytes, valid PNG signature + IHDR + IDAT + IEND)
const VALID_TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

const FIVE_INDIAN_DISHES = [
  {
    recipeId: 'recipe_cg_chicken_01',
    title: 'Chhattisgarhi-style Chicken Masala',
    cuisine: 'Chhattisgarhi',
    expectedAngle: '45-degree',
    ingredients: [
      { name: 'Chicken', spokenName: 'chicken', preparationState: 'curry cut', userNote: '' },
      { name: 'Mustard Oil', spokenName: 'sarson tel', preparationState: 'unspecified', userNote: '' },
      { name: 'Onion', spokenName: 'pyaz', preparationState: 'sliced', userNote: '' },
      { name: 'Garlic', spokenName: 'lahsun', preparationState: 'crushed', userNote: '' },
      { name: 'Coriander Leaves', spokenName: 'dhaniya', preparationState: 'chopped', userNote: '' },
    ],
    steps: [
      { instruction: 'Bhunao sliced onions and crushed garlic in mustard oil until browned.', heatLevel: 'medium' as const },
      { instruction: 'Simmer chicken pieces in roasted spice masala gravy until oil separates.', heatLevel: 'simmer' as const },
    ],
    uncertainties: [],
  },
  {
    recipeId: 'recipe_aloo_paratha_02',
    title: 'Aloo Paratha',
    cuisine: 'North Indian Home Cooking',
    expectedAngle: 'overhead',
    ingredients: [
      { name: 'Whole Wheat Flour (Atta)', spokenName: 'atta', preparationState: 'kneaded dough', userNote: '' },
      { name: 'Potato (Aloo)', spokenName: 'aloo', preparationState: 'boiled and mashed', userNote: '' },
      { name: 'Green Chili', spokenName: 'hari mirch', preparationState: 'finely chopped', userNote: '' },
      { name: 'Ghee', spokenName: 'ghee', preparationState: 'unspecified', userNote: '' },
    ],
    steps: [
      { instruction: 'Stuff spiced potato mixture inside atta dough and roll gently by hand.', heatLevel: 'unspecified' as const },
      { instruction: 'Roast on hot tawa with ghee until golden brown spots appear on both sides.', heatLevel: 'medium' as const },
    ],
    uncertainties: [],
  },
  {
    recipeId: 'recipe_dal_tadka_03',
    title: 'Dal Tadka',
    cuisine: 'Indian Home Cooking',
    expectedAngle: '45-degree',
    ingredients: [
      { name: 'Toor Dal', spokenName: 'arhar dal', preparationState: 'washed', userNote: '' },
      { name: 'Turmeric Powder (Haldi)', spokenName: 'haldi', preparationState: 'ground', userNote: '' },
      { name: 'Cumin Seeds (Jeera)', spokenName: 'jeera', preparationState: 'whole', userNote: '' },
      { name: 'Ghee', spokenName: 'ghee', preparationState: 'unspecified', userNote: '' },
    ],
    steps: [
      { instruction: 'Pressure cook washed dal with haldi until soft.', heatLevel: 'medium' as const },
      { instruction: 'Prepare tadka with ghee and jeera and pour over warm dal.', heatLevel: 'low' as const },
    ],
    uncertainties: [],
  },
  {
    recipeId: 'recipe_veg_pulao_04',
    title: 'Vegetable Pulao',
    cuisine: 'Indian Home Cooking',
    expectedAngle: '45-degree',
    ingredients: [
      { name: 'Basmati Rice', spokenName: 'chawal', preparationState: 'soaked', userNote: '' },
      { name: 'Green Peas', spokenName: 'matar', preparationState: 'shelled', userNote: '' },
      { name: 'Carrot', spokenName: 'gajar', preparationState: 'diced', userNote: '' },
      { name: 'Whole Garam Masala', spokenName: 'khade masale', preparationState: 'whole', userNote: '' },
    ],
    steps: [
      { instruction: 'Saute whole spices and diced vegetables lightly, then add soaked rice and water.', heatLevel: 'medium' as const },
      { instruction: 'Simmer covered until rice grains are fluffy and separated.', heatLevel: 'low' as const },
    ],
    uncertainties: [],
  },
  {
    recipeId: 'recipe_paneer_curry_05',
    title: 'Homemade Paneer Curry',
    cuisine: 'Punjabi Home Cooking',
    expectedAngle: '45-degree',
    ingredients: [
      { name: 'Paneer', spokenName: 'paneer', preparationState: 'cubed', userNote: '' },
      { name: 'Tomato', spokenName: 'tamatar', preparationState: 'chopped', userNote: '' },
      { name: 'Onion', spokenName: 'pyaz', preparationState: 'chopped', userNote: '' },
      { name: 'Kasuri Methi', spokenName: 'kasuri methi', preparationState: 'crushed', userNote: '' },
    ],
    steps: [
      { instruction: 'Bhunao onion and tomato masala until oil separates cleanly.', heatLevel: 'medium' as const },
      { instruction: 'Simmer paneer cubes gently and finish with crushed kasuri methi.', heatLevel: 'simmer' as const },
    ],
    uncertainties: [],
  },
];

describe('Real Food Photography Integration, Prompt Quality & Service Tests', () => {
  beforeEach(() => {
    clearRecipeImageCacheForTesting();
  });

  it('registers all 10 uploaded workspace photos intact with honest metadata and non-mismatched dish matching', () => {
    const uploadedEntries = Object.values(CULINARY_IMAGES).filter(
      (asset) => asset.imageType === 'uploaded'
    );
    expect(uploadedEntries).toHaveLength(10);

    for (const asset of uploadedEntries) {
      const diskPath = path.resolve(process.cwd(), asset.storagePath);
      expect(fs.existsSync(diskPath), `Missing asset on disk: ${diskPath}`).toBe(true);
      expect(fs.statSync(diskPath).size).toBeGreaterThan(10_000);
      expect(asset.alt.length).toBeGreaterThan(20);
      expect(asset.attribution).toBeNull();
      expect(asset.license).toBeNull();
      expect(asset.model).toBeNull();
    }

    // Strict dish-to-photo matching without false positives
    expect(inferRecipeImageKey('Chhattisgarhi Chicken Masala', 'chicken onion garlic')).toBe(
      'uploaded_chicken_masala_kadai'
    );
    expect(inferRecipeImageKey('Jowar Bhakri', 'jowar flour water')).toBe('uploaded_chulha_roti');
    expect(inferRecipeImageKey('Kachcha Masala Spice Blend', 'coriander cumin cloves')).toBe(
      'uploaded_devanagari_masala'
    );
    expect(inferRecipeImageKey('Hyderabadi Chicken Biryani', 'basmati rice chicken')).toBe(
      'uploaded_biryani_journal'
    );
    expect(inferRecipeImageKey('Dal Tadka', 'toor dal jeera ghee')).toBe('dish_dal_tadka');
    expect(inferRecipeImageKey('Paneer Butter Masala', 'paneer tomato cream')).toBe(
      'dish_paneer_masala'
    );
  });

  it('generates distinct 9-part DSLR prompts with dynamic camera angles and regional nuance across Indian dishes', () => {
    const fingerprints = new Set<string>();

    for (const dish of FIVE_INDIAN_DISHES) {
      const plan = buildRecipeImagePrompt(dish);
      expect(plan.isAmbiguous).toBe(false);
      expect(plan.promptVersion).toBe(RECIPE_IMAGE_PROMPT_VERSION);
      expect(plan.cameraAngle).toBe(dish.expectedAngle);
      expect(plan.prompt).toContain('1. Dish:');
      expect(plan.prompt).toContain('2. Regional identity:');
      expect(plan.prompt).toContain('3. Ingredients & method:');
      expect(plan.prompt).toContain('4. Appearance & texture:');
      expect(plan.prompt).toContain('5. Plating & cookware:');
      expect(plan.prompt).toContain('6. Camera & composition:');
      expect(plan.prompt).toContain('7. Lighting:');
      expect(plan.prompt).toContain('8. Photographic realism:');
      expect(plan.prompt).toContain('9. Strict exclusions:');
      expect(plan.prompt).toContain('no plastic-looking food');
      expect(plan.prompt).toContain('no hyper-symmetrical AI plating');
      expect(plan.prompt).toContain('no text, logos, labels, watermarks, or borders');
      expect(plan.prompt).toContain(dish.title);
      fingerprints.add(plan.fingerprint);
    }

    expect(fingerprints.size).toBe(FIVE_INDIAN_DISHES.length);

    // Regional distinction & strict negative ingredient rules
    const cgPrompt = buildRecipeImagePrompt(FIVE_INDIAN_DISHES[0]);
    expect(cgPrompt.prompt).toContain('Chhattisgarhi');
    expect(cgPrompt.prompt).toContain('without heavy cream');

    const maharashtrianPrompt = buildRecipeImagePrompt({
      title: 'Zunka Bhakri',
      cuisine: 'Maharashtrian',
      ingredients: [{ name: 'Besan', spokenName: 'besan', preparationState: 'unspecified', userNote: '' }],
      steps: [{ instruction: 'Cook besan with goda masala and bhakri.', heatLevel: 'medium' }],
    });
    expect(maharashtrianPrompt.prompt).toContain('Maharashtrian domestic cooking');

    // Dal Tadka has Ghee (confirmed) and NO coriander -> must keep ghee and exclude unmentioned garnishes
    const dalPrompt = buildRecipeImagePrompt(FIVE_INDIAN_DISHES[2]);
    expect(dalPrompt.garnishes).not.toContain('imperfectly scattered fresh chopped coriander leaves');
    expect(dalPrompt.prompt).toContain('a natural small sheen of melted ghee');
    expect(dalPrompt.prompt).toMatch(/no unmentioned garnishes/i);

    // Eye-level and close-up composition checks
    const biryaniPlan = buildRecipeImagePrompt({
      title: 'Hyderabadi Layered Chicken Biryani',
      cuisine: 'Hyderabadi',
      ingredients: [{ name: 'Basmati Rice', spokenName: 'chawal', preparationState: 'layered', userNote: '' }],
      steps: [{ instruction: 'Dum cook layered rice and chicken.', heatLevel: 'low' }],
    });
    expect(biryaniPlan.cameraAngle).toBe('eye-level');

    const chutneyPlan = buildRecipeImagePrompt({
      title: 'Roasted Tomato Chutney',
      cuisine: 'Chhattisgarhi',
      ingredients: [{ name: 'Tomato', spokenName: 'tamatar', preparationState: 'fire-roasted', userNote: '' }],
      steps: [{ instruction: 'Grind roasted tomatoes coarsely.', heatLevel: 'unspecified' }],
    });
    expect(chutneyPlan.cameraAngle).toBe('close-up');
  });

  it('flags ambiguous titles and missing ingredients instead of inventing a dish photo', async () => {
    const ambiguousTitleResult = await generateRecipeImage(
      {
        recipeId: 'recipe_amb_1',
        title: 'Untitled Dish [inaudible]',
        cuisine: 'Indian Home Cooking',
        ingredients: [{ name: 'Salt', spokenName: 'namak', preparationState: 'unspecified', userNote: '' }],
        steps: [{ instruction: 'Cook well.', heatLevel: 'medium' }],
        uncertainties: ['[inaudible]'],
        forceRegenerate: false,
      },
      {
        isPaidImageEnabled: () => true,
        isKeyConfigured: () => true,
        invokeImageProvider: vi.fn(),
      }
    );

    expect(ambiguousTitleResult.status).toBe('ambiguous');
    expect(ambiguousTitleResult.errorCode).toBe('AMBIGUOUS_DISH');

    const missingIngredientsResult = await generateRecipeImage(
      {
        recipeId: 'recipe_amb_2',
        title: 'Aloo Gobhi',
        cuisine: 'North Indian',
        ingredients: [],
        steps: [],
        uncertainties: [],
        forceRegenerate: false,
      },
      {
        isPaidImageEnabled: () => true,
        isKeyConfigured: () => true,
        invokeImageProvider: vi.fn(),
      }
    );

    expect(missingIngredientsResult.status).toBe('ambiguous');
  });

  it('generates and validates a genuine dish image and passes high-res settings only to supported models', async () => {
    const mockInvoke = vi.fn().mockResolvedValue({
      base64Data: VALID_TINY_PNG_BASE64,
      mimeType: 'image/png',
      width: 1200,
      height: 900,
    });

    const result = await generateRecipeImage(
      { ...FIVE_INDIAN_DISHES[0], forceRegenerate: false },
      {
        isPaidImageEnabled: () => true,
        isKeyConfigured: () => true,
        getModelName: () => 'gemini-nano-banana-3',
        invokeImageProvider: mockInvoke,
      }
    );

    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockInvoke.mock.calls[0][0].supportsImageSize).toBe(true);
    expect(result.status).toBe('ready');
    expect(result.cameraAngle).toBe('45-degree');
    expect(result.imageRecord?.recipeId).toBe(FIVE_INDIAN_DISHES[0].recipeId);
    expect(result.imageRecord?.dataUrl.startsWith('data:image/png;base64,')).toBe(true);
  });

  it('prevents duplicate image generation and caps excessive regeneration loops per recipe', async () => {
    const mockInvoke = vi.fn().mockResolvedValue({
      base64Data: VALID_TINY_PNG_BASE64,
      mimeType: 'image/png',
      width: 1200,
      height: 900,
    });

    const deps = {
      isPaidImageEnabled: () => true,
      isKeyConfigured: () => true,
      invokeImageProvider: mockInvoke,
    };

    const first = await generateRecipeImage({ ...FIVE_INDIAN_DISHES[2], forceRegenerate: false }, deps);
    const second = await generateRecipeImage({ ...FIVE_INDIAN_DISHES[2], forceRegenerate: false }, deps);

    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(first.fingerprint).toBe(second.fingerprint);

    // Explicit regenerations succeed up to MAX_REGENERATIONS_PER_RECIPE, then rate-limit
    for (let i = 0; i < MAX_REGENERATIONS_PER_RECIPE; i += 1) {
      await generateRecipeImage({ ...FIVE_INDIAN_DISHES[2], forceRegenerate: true }, deps);
    }

    await expect(
      generateRecipeImage({ ...FIVE_INDIAN_DISHES[2], forceRegenerate: true }, deps)
    ).rejects.toMatchObject({ statusCode: 429, errorCode: 'REGENERATION_LIMIT_REACHED' });

    const editedFingerprint = computeRecipeVisualFingerprint({
      ...FIVE_INDIAN_DISHES[2],
      title: 'Palak Dal Tadka',
      ingredients: [
        ...FIVE_INDIAN_DISHES[2].ingredients,
        { name: 'Spinach (Palak)', spokenName: 'palak', preparationState: 'chopped', userNote: '' },
      ],
    });
    expect(editedFingerprint).not.toBe(first.fingerprint);
  });

  it('handles invalid image responses, rate limits (429), provider failures (502), and timeouts (504)', async () => {
    const appInvalid = createApiApp({
      authVerifier: createTestAuthVerifier(),
      imageServiceDeps: {
        isPaidImageEnabled: () => true,
        isKeyConfigured: () => true,
        invokeImageProvider: async () => ({
          base64Data: Buffer.from('<html>not-an-image-payload-at-all</html>').toString('base64'),
          mimeType: 'image/png',
        }),
      },
    });
    const invalidRes = await request(appInvalid)
      .post('/api/recipes/image')
      .set('Authorization', TEST_AUTH_HEADER)
      .send(FIVE_INDIAN_DISHES[1]);
    expect(invalidRes.status).toBe(502);
    expect(invalidRes.body.code).toBe('INVALID_IMAGE_RESPONSE');

    const appRateLimit = createApiApp({
      authVerifier: createTestAuthVerifier(),
      imageServiceDeps: {
        isPaidImageEnabled: () => true,
        isKeyConfigured: () => true,
        invokeImageProvider: async () => {
          throw new Error('429 RESOURCE_EXHAUSTED: quota limit reached');
        },
      },
    });
    const rateRes = await request(appRateLimit)
      .post('/api/recipes/image')
      .set('Authorization', TEST_AUTH_HEADER)
      .send(FIVE_INDIAN_DISHES[1]);
    expect(rateRes.status).toBe(429);
    expect(rateRes.body.code).toBe('QUOTA_EXHAUSTED');

    const appFailure = createApiApp({
      authVerifier: createTestAuthVerifier(),
      imageServiceDeps: {
        isPaidImageEnabled: () => true,
        isKeyConfigured: () => true,
        invokeImageProvider: async () => {
          throw new Error('Upstream network failure');
        },
      },
    });
    const failRes = await request(appFailure)
      .post('/api/recipes/image')
      .set('Authorization', TEST_AUTH_HEADER)
      .send(FIVE_INDIAN_DISHES[1]);
    expect(failRes.status).toBe(502);
    expect(failRes.body.code).toBe('PROVIDER_ERROR');

    await expect(
      generateRecipeImage(
        { ...FIVE_INDIAN_DISHES[1], forceRegenerate: false },
        {
          isPaidImageEnabled: () => true,
          isKeyConfigured: () => true,
          invokeImageProvider: async () => {
            throw new RecipeImageError({
              message: 'Image generation timed out after 25s.',
              statusCode: 504,
              errorCode: 'TIMEOUT',
              result: {
                status: 'failed',
                prompt: 'test',
                altText: 'test',
                fingerprint: 'abc',
                provider: 'google-gemini-interactions',
                model: 'gemini-3.1-flash-lite-image',
                latencyMs: 25000,
                errorCode: 'TIMEOUT',
                errorMessage: 'Image generation timed out after 25s.',
              },
            });
          },
        }
      )
    ).rejects.toMatchObject({ statusCode: 504, errorCode: 'TIMEOUT' });
  });

  it('enforces the paid-approval gate cleanly by default without invoking any paid image model', async () => {
    const app = createApiApp({ authVerifier: createTestAuthVerifier() });
    const res = await request(app)
      .post('/api/recipes/image')
      .set('Authorization', TEST_AUTH_HEADER)
      .send(FIVE_INDIAN_DISHES[0]);

    expect(res.status).toBe(503);
    expect(res.body.ok).toBe(false);
    expect(res.body.code).toBe('PAID_KEY_REQUIRED');
    expect(res.body.data.status).toBe('unavailable');
    expect(res.body.data.cameraAngle).toBe('45-degree');
    expect(res.body.data.prompt).toContain('Chhattisgarhi-style Chicken Masala');
  });

  it('renders transparent authenticity labels for real uploaded photos vs AI-generated images and graceful fallback', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const onRetry = vi.fn();

    // 1. Uploaded real dish photo must be clearly labeled as a real dish photograph, never AI-generated
    await act(async () => {
      root.render(
        React.createElement(RecipePhotoCard, {
          title: 'Chicken Masala',
          fallbackImageKey: 'uploaded_chicken_masala_kadai',
        })
      );
    });
    expect(container.textContent).toContain('Real Dish Photograph');
    expect(container.textContent).not.toContain('AI-generated image');
    expect(container.querySelector('img')?.getAttribute('src')).toBe('/assets/aistudio/dadi_nani_05_2af117c9.jpg');

    // 2. Loading live status
    await act(async () => {
      root.render(
        React.createElement(RecipePhotoCard, {
          title: 'Aloo Paratha',
          fallbackImageKey: 'indian_spices_ingredients',
          generating: true,
        })
      );
    });
    expect(container.textContent).toContain('Creating your recipe photograph...');

    // 3. Generated AI dish photo transparently labeled + framing + error fallback
    await act(async () => {
      root.render(
        React.createElement(RecipePhotoCard, {
          title: 'Aloo Paratha',
          fallbackImageKey: 'indian_spices_ingredients',
          generatedDataUrl: `data:image/png;base64,${VALID_TINY_PNG_BASE64}`,
          imageMetadata: {
            imageId: 'img_123',
            status: 'ready',
            source: 'ai_generated',
            provider: 'google-gemini-interactions',
            model: 'gemini-nano-banana-3',
            prompt: '9-part DSLR food photo prompt',
            altText: 'Aloo Paratha homemade dish photo',
            fingerprint: '0123456789abcdef',
            cameraAngle: 'overhead',
            lensSpec: 'full-frame DSLR with 50mm f/4 lens',
          },
          generating: false,
          onRetry,
        })
      );
    });
    const imgEl = container.querySelector('img');
    expect(imgEl).not.toBeNull();
    expect(container.textContent).toContain('AI-generated image');
    expect(container.textContent).toContain('Framing: overhead');
    expect(container.textContent).toContain('Regenerate Photo');

    await act(async () => {
      imgEl!.dispatchEvent(new Event('error'));
    });
    expect(container.textContent).toContain('AI-generated image · Reference');
    expect(container.textContent).toContain('Image delivery fallback');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
