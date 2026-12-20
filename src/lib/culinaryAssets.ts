import type {
  CulinaryImageCategory,
  CulinaryImageKey,
  ImageAuthenticityType,
} from '../types/recipe';

export interface CulinaryImageAsset {
  key: CulinaryImageKey;
  src: string;
  webpSrc: string;
  webpSrcSet: string;
  width: number;
  height: number;
  storagePath: string;
  originalFilename?: string;
  imageType: ImageAuthenticityType;
  category: CulinaryImageCategory;
  sourceLabel: string;
  alt: string;
  caption: string;
  attribution: string | null;
  license: string | null;
  model: string | null;
  promptVersion: string | null;
}

export const CULINARY_IMAGES: Record<CulinaryImageKey, CulinaryImageAsset> = {
  uploaded_intergenerational_kitchen: {
    key: 'uploaded_intergenerational_kitchen',
    src: '/assets/aistudio/dadi_naani_597acd40.jpg',
    webpSrc: '/assets/optimized/dadi_naani_597acd40-1200w.webp',
    webpSrcSet:
      '/assets/optimized/dadi_naani_597acd40-640w.webp 640w, /assets/optimized/dadi_naani_597acd40-1200w.webp 1200w',
    width: 2048,
    height: 1367,
    storagePath: 'public/assets/aistudio/dadi_naani_597acd40.jpg',
    originalFilename: 'dadi naani.jpg',
    imageType: 'uploaded',
    category: 'intergenerational_kitchen',
    sourceLabel: 'Real Family Kitchen Photo',
    alt: 'Grandmother in a green patterned saree tempering cumin seeds in a stove-top kadai while her granddaughter holds a stainless steel masala dabba with spices.',
    caption: 'Grandmother and granddaughter tempering cumin and whole spices together at the stove.',
    attribution: null,
    license: null,
    model: null,
    promptVersion: null,
  },
  uploaded_dadi_ladle_pot: {
    key: 'uploaded_dadi_ladle_pot',
    src: '/assets/aistudio/dadi_ma_5921bb67.jpg',
    webpSrc: '/assets/optimized/dadi_ma_5921bb67-1200w.webp',
    webpSrcSet:
      '/assets/optimized/dadi_ma_5921bb67-640w.webp 640w, /assets/optimized/dadi_ma_5921bb67-1200w.webp 1200w',
    width: 1200,
    height: 630,
    storagePath: 'public/assets/aistudio/dadi_ma_5921bb67.jpg',
    originalFilename: 'dadi ma.jpg',
    imageType: 'uploaded',
    category: 'intergenerational_kitchen',
    sourceLabel: 'Real Family Kitchen Photo',
    alt: 'Grandmother stirring a steaming kitchen vessel with a long ladle while her daughter looks on attentively beside hanging earthen pots.',
    caption: 'Grandmother tasting and stirring a steaming pot while passing down kitchen instinct.',
    attribution: null,
    license: null,
    model: null,
    promptVersion: null,
  },
  uploaded_dadi_sunlit_pot: {
    key: 'uploaded_dadi_sunlit_pot',
    src: '/assets/aistudio/dadi_ma_02_fcc3d0ea.jpg',
    webpSrc: '/assets/optimized/dadi_ma_02_fcc3d0ea-1200w.webp',
    webpSrcSet:
      '/assets/optimized/dadi_ma_02_fcc3d0ea-640w.webp 640w, /assets/optimized/dadi_ma_02_fcc3d0ea-1200w.webp 1200w',
    width: 1200,
    height: 1200,
    storagePath: 'public/assets/aistudio/dadi_ma_02_fcc3d0ea.jpg',
    originalFilename: 'dadi ma 02.jpg',
    imageType: 'uploaded',
    category: 'intergenerational_kitchen',
    sourceLabel: 'Real Family Kitchen Photo',
    alt: 'Elderly grandmother cooking in an earthen handi beside a sunlit barred kitchen window while a younger woman smiles beside her.',
    caption: 'Cooking together in a traditional handi by morning kitchen window light.',
    attribution: null,
    license: null,
    model: null,
    promptVersion: null,
  },
  uploaded_three_gen_measuring: {
    key: 'uploaded_three_gen_measuring',
    src: '/assets/aistudio/dadi_ma_03_54696c6f.jpg',
    webpSrc: '/assets/optimized/dadi_ma_03_54696c6f-1200w.webp',
    webpSrcSet:
      '/assets/optimized/dadi_ma_03_54696c6f-640w.webp 640w, /assets/optimized/dadi_ma_03_54696c6f-1200w.webp 1200w',
    width: 2048,
    height: 1482,
    storagePath: 'public/assets/aistudio/dadi_ma_03_54696c6f.jpg',
    originalFilename: 'dadi ma 03.jpg',
    imageType: 'uploaded',
    category: 'intergenerational_kitchen',
    sourceLabel: 'Real Family Kitchen Photo',
    alt: 'Three generations cooking at a bright kitchen island as mother pours flour from a measuring cup, grandmother watches fondly, and a young child mixes in a bowl.',
    caption: 'Mother, grandmother, and child measuring and mixing ingredients side by side.',
    attribution: null,
    license: null,
    model: null,
    promptVersion: null,
  },
  uploaded_three_gen_belan: {
    key: 'uploaded_three_gen_belan',
    src: '/assets/aistudio/dadi_ma_04_6aecfa7b.jpg',
    webpSrc: '/assets/optimized/dadi_ma_04_6aecfa7b-1200w.webp',
    webpSrcSet:
      '/assets/optimized/dadi_ma_04_6aecfa7b-640w.webp 640w, /assets/optimized/dadi_ma_04_6aecfa7b-1200w.webp 1200w',
    width: 2048,
    height: 1365,
    storagePath: 'public/assets/aistudio/dadi_ma_04_6aecfa7b.jpg',
    originalFilename: 'dadi ma 04.jpg',
    imageType: 'uploaded',
    category: 'intergenerational_kitchen',
    sourceLabel: 'Real Family Kitchen Photo',
    alt: 'Three generations preparing fresh dough at a granite kitchen counter while a young girl holds a wooden belan beside her smiling mother and grandmother.',
    caption: 'Hand-kneading roti dough and sharing family technique across three generations.',
    attribution: null,
    license: null,
    model: null,
    promptVersion: null,
  },
  uploaded_cookbook_mutton_notes: {
    key: 'uploaded_cookbook_mutton_notes',
    src: '/assets/aistudio/dada_nani_02_101448d3.jpg',
    webpSrc: '/assets/optimized/dada_nani_02_101448d3-1200w.webp',
    webpSrcSet:
      '/assets/optimized/dada_nani_02_101448d3-640w.webp 640w, /assets/optimized/dada_nani_02_101448d3-1200w.webp 1200w',
    width: 1248,
    height: 650,
    storagePath: 'public/assets/aistudio/dada_nani_02_101448d3.jpg',
    originalFilename: 'dada nani 02.jpg',
    imageType: 'uploaded',
    category: 'handwritten_archive',
    sourceLabel: 'Uploaded Archive Photo',
    alt: "Worn vintage Malayalam cookbook cover (Pachakabodhini) beside handwritten blue-ink recipe notes titled Shipra's Mutton Curry.",
    caption: 'Printed regional cookbooks and handwritten family curry notes kept side by side.',
    attribution: null,
    license: null,
    model: null,
    promptVersion: null,
  },
  uploaded_chulha_roti: {
    key: 'uploaded_chulha_roti',
    src: '/assets/aistudio/dadi_nanai_03_32396ff5.jpg',
    webpSrc: '/assets/optimized/dadi_nanai_03_32396ff5-1200w.webp',
    webpSrcSet:
      '/assets/optimized/dadi_nanai_03_32396ff5-640w.webp 640w, /assets/optimized/dadi_nanai_03_32396ff5-1200w.webp 1200w',
    width: 3936,
    height: 2624,
    storagePath: 'public/assets/aistudio/dadi_nanai_03_32396ff5.jpg',
    originalFilename: 'dadi nanai 03.jpg',
    imageType: 'uploaded',
    category: 'flatbreads_and_chulha',
    sourceLabel: 'Real Kitchen Process Photo',
    alt: 'Elderly Indian cook seated beside a wood-fired earthen chulha lifting a freshly roasted flatbread from an iron tawa near weathered spice tins.',
    caption: 'Wood-fired earthen chulha cooking — lifting freshly blistered flatbread off the tawa.',
    attribution: null,
    license: null,
    model: null,
    promptVersion: null,
  },
  uploaded_biryani_journal: {
    key: 'uploaded_biryani_journal',
    src: '/assets/aistudio/dadi_nani_04_b0619ab8.jpg',
    webpSrc: '/assets/optimized/dadi_nani_04_b0619ab8-720w.webp',
    webpSrcSet: '/assets/optimized/dadi_nani_04_b0619ab8-720w.webp 720w',
    width: 720,
    height: 540,
    storagePath: 'public/assets/aistudio/dadi_nani_04_b0619ab8.jpg',
    originalFilename: 'dadi nani 04.jpg',
    imageType: 'uploaded',
    category: 'rice_and_biryani',
    sourceLabel: 'Uploaded Archive Photo',
    alt: "Elder's hand pointing to a weathered handwritten recipe notebook opened to Chicken Biryani and Sindhi Fried recipe notes.",
    caption: 'Sepia-aged family notebook recording heirloom biryani and spice quantities by hand.',
    attribution: null,
    license: null,
    model: null,
    promptVersion: null,
  },
  uploaded_chicken_masala_kadai: {
    key: 'uploaded_chicken_masala_kadai',
    src: '/assets/aistudio/dadi_nani_05_2af117c9.jpg',
    webpSrc: '/assets/optimized/dadi_nani_05_2af117c9-612w.webp',
    webpSrcSet: '/assets/optimized/dadi_nani_05_2af117c9-612w.webp 612w',
    width: 612,
    height: 516,
    storagePath: 'public/assets/aistudio/dadi_nani_05_2af117c9.jpg',
    originalFilename: 'dadi nani 05.jpg',
    imageType: 'uploaded',
    category: 'curries_and_gravies',
    sourceLabel: 'Real Dish Photograph',
    alt: 'Overhead photograph of home-cooked Indian Chicken Masala in a stainless steel kadai with tomato-onion gravy, natural oil separation, and fresh chopped coriander leaves.',
    caption: 'Homemade Chicken Masala simmered in a stainless steel kadai and finished with coriander.',
    attribution: null,
    license: null,
    model: null,
    promptVersion: null,
  },
  uploaded_devanagari_masala: {
    key: 'uploaded_devanagari_masala',
    src: '/assets/aistudio/dadi_nani_06_b54efb01.jpg',
    webpSrc: '/assets/optimized/dadi_nani_06_b54efb01-1200w.webp',
    webpSrcSet:
      '/assets/optimized/dadi_nani_06_b54efb01-640w.webp 640w, /assets/optimized/dadi_nani_06_b54efb01-1200w.webp 1200w',
    width: 2448,
    height: 3264,
    storagePath: 'public/assets/aistudio/dadi_nani_06_b54efb01.jpg',
    originalFilename: 'dadi nani 06.jpg',
    imageType: 'uploaded',
    category: 'ingredients_and_spices',
    sourceLabel: 'Uploaded Archive Photo',
    alt: 'Handwritten Devanagari recipe ledger titled Kachcha Masala listing 13 whole spices in grams and kilograms.',
    caption: 'Devanagari spice ledger ("Kachcha Masala") with 13 whole-spice weights in grams.',
    attribution: null,
    license: null,
    model: null,
    promptVersion: null,
  },
  hero_dadi_kitchen: {
    key: 'hero_dadi_kitchen',
    src: '/src/assets/images/hero_dadi_kitchen_1797496218739.jpg',
    webpSrc: '/assets/optimized/hero_dadi_kitchen_1797496218739-1200w.webp',
    webpSrcSet:
      '/assets/optimized/hero_dadi_kitchen_1797496218739-640w.webp 640w, /assets/optimized/hero_dadi_kitchen_1797496218739-1200w.webp 1200w',
    width: 1376,
    height: 768,
    storagePath: 'src/assets/images/hero_dadi_kitchen_1797496218739.jpg',
    imageType: 'ai_generated',
    category: 'cooking_process',
    sourceLabel: 'AI-generated reference image',
    alt: 'Illustration-style editorial scene of a grandmother cooking beside a brass masala dabba in warm window light.',
    caption: 'AI-generated reference image of traditional stovetop spice tempering.',
    attribution: null,
    license: null,
    model: 'gemini-image-reference',
    promptVersion: 'v1-editorial',
  },
  indian_household_measures: {
    key: 'indian_household_measures',
    src: '/src/assets/images/indian_household_measures_1797496218426.jpg',
    webpSrc: '/assets/optimized/indian_household_measures_1797496218426-1200w.webp',
    webpSrcSet:
      '/assets/optimized/indian_household_measures_1797496218426-640w.webp 640w, /assets/optimized/indian_household_measures_1797496218426-1200w.webp 1200w',
    width: 1200,
    height: 896,
    storagePath: 'src/assets/images/indian_household_measures_1797496218426.jpg',
    imageType: 'ai_generated',
    category: 'household_measures',
    sourceLabel: 'AI-generated reference image',
    alt: 'Hands measuring basmati rice in a stainless steel katori next to a spoon of turmeric and cumin seeds.',
    caption: 'AI-generated reference showing stainless steel katori rice measurement.',
    attribution: null,
    license: null,
    model: 'gemini-image-reference',
    promptVersion: 'v1-editorial',
  },
  recording_family_recipe: {
    key: 'recording_family_recipe',
    src: '/src/assets/images/recording_family_recipe_1797496219360.jpg',
    webpSrc: '/assets/optimized/recording_family_recipe_1797496219360-1200w.webp',
    webpSrcSet:
      '/assets/optimized/recording_family_recipe_1797496219360-640w.webp 640w, /assets/optimized/recording_family_recipe_1797496219360-1200w.webp 1200w',
    width: 1200,
    height: 896,
    storagePath: 'src/assets/images/recording_family_recipe_1797496219360.jpg',
    imageType: 'ai_generated',
    category: 'cooking_process',
    sourceLabel: 'AI-generated reference image',
    alt: 'A family member recording a home cook tempering spices in a kadai using a smartphone.',
    caption: 'AI-generated reference showing live audio capture during cooking.',
    attribution: null,
    license: null,
    model: 'gemini-image-reference',
    promptVersion: 'v1-editorial',
  },
  dish_dal_tadka: {
    key: 'dish_dal_tadka',
    src: '/src/assets/images/dish_dal_tadka_1797496220973.jpg',
    webpSrc: '/assets/optimized/dish_dal_tadka_1797496220973-1200w.webp',
    webpSrcSet:
      '/assets/optimized/dish_dal_tadka_1797496220973-640w.webp 640w, /assets/optimized/dish_dal_tadka_1797496220973-1200w.webp 1200w',
    width: 1200,
    height: 896,
    storagePath: 'src/assets/images/dish_dal_tadka_1797496220973.jpg',
    imageType: 'ai_generated',
    category: 'curries_and_gravies',
    sourceLabel: 'AI-generated reference image',
    alt: 'Golden Dal Tadka served in a stoneware bowl topped with cumin seeds, curry leaves, and dried red chili.',
    caption: 'AI-generated dish reference for homemade Dal Tadka.',
    attribution: null,
    license: null,
    model: 'gemini-image-reference',
    promptVersion: 'v1-editorial',
  },
  indian_spices_ingredients: {
    key: 'indian_spices_ingredients',
    src: '/src/assets/images/indian_spices_ingredients_1797496219761.jpg',
    webpSrc: '/assets/optimized/indian_spices_ingredients_1797496219761-1200w.webp',
    webpSrcSet:
      '/assets/optimized/indian_spices_ingredients_1797496219761-640w.webp 640w, /assets/optimized/indian_spices_ingredients_1797496219761-1200w.webp 1200w',
    width: 1200,
    height: 896,
    storagePath: 'src/assets/images/indian_spices_ingredients_1797496219761.jpg',
    imageType: 'ai_generated',
    category: 'ingredients_and_spices',
    sourceLabel: 'AI-generated reference image',
    alt: 'Assortment of whole Indian spices, ginger, garlic, curry leaves, green chilies, and basmati rice in steel and brass bowls.',
    caption: 'AI-generated reference showing whole spices and Indian pantry prep bowls.',
    attribution: null,
    license: null,
    model: 'gemini-image-reference',
    promptVersion: 'v1-editorial',
  },
  dish_paneer_masala: {
    key: 'dish_paneer_masala',
    src: '/src/assets/images/dish_paneer_masala_1797496216738.jpg',
    webpSrc: '/assets/optimized/dish_paneer_masala_1797496216738-1200w.webp',
    webpSrcSet:
      '/assets/optimized/dish_paneer_masala_1797496216738-640w.webp 640w, /assets/optimized/dish_paneer_masala_1797496216738-1200w.webp 1200w',
    width: 1200,
    height: 896,
    storagePath: 'src/assets/images/dish_paneer_masala_1797496216738.jpg',
    imageType: 'ai_generated',
    category: 'curries_and_gravies',
    sourceLabel: 'AI-generated reference image',
    alt: 'Home-style Paneer Masala curry garnished with julienned ginger and coriander beside folded phulka rotis.',
    caption: 'AI-generated dish reference for homemade Paneer Masala.',
    attribution: null,
    license: null,
    model: 'gemini-image-reference',
    promptVersion: 'v1-editorial',
  },
};

export interface HeroRotationSlide {
  key: CulinaryImageKey;
  objectPositionClass: string;
}

export const HERO_ROTATION_SLIDES: ReadonlyArray<HeroRotationSlide> = [
  { key: 'uploaded_intergenerational_kitchen', objectPositionClass: 'object-top' },
  { key: 'uploaded_dadi_ladle_pot', objectPositionClass: 'object-[50%_25%]' },
  { key: 'uploaded_dadi_sunlit_pot', objectPositionClass: 'object-[42%_35%]' },
  { key: 'uploaded_three_gen_measuring', objectPositionClass: 'object-[50%_20%]' },
  { key: 'uploaded_three_gen_belan', objectPositionClass: 'object-[50%_20%]' },
];

/**
 * Matches an extracted recipe strictly to an accurate visual asset.
 * Real uploaded dishes take first priority when the dish subject genuinely matches;
 * unrelated recipes never receive a mismatched dish photograph.
 */
export function inferRecipeImageKey(title: string, ingredientsText: string): CulinaryImageKey {
  const lowerTitle = title.toLowerCase();
  const combined = `${title} ${ingredientsText}`.toLowerCase();

  if (/\bbiryani\b/.test(lowerTitle)) {
    return 'uploaded_biryani_journal';
  }
  if (
    /\bchicken\b/.test(lowerTitle) &&
    !/\b(soup|salad|sandwich|roll|tikka dry|biryani|pulao)\b/.test(lowerTitle)
  ) {
    return 'uploaded_chicken_masala_kadai';
  }
  if (/\b(mutton|lamb|goat)\b/.test(lowerTitle) && /\b(curry|masala|gravy)\b/.test(lowerTitle)) {
    return 'uploaded_cookbook_mutton_notes';
  }
  if (/\b(roti|bhakri|phulka|chapati|jowar|bajra|makki)\b/.test(lowerTitle)) {
    return 'uploaded_chulha_roti';
  }
  if (/\b(kachcha masala|garam masala|spice mix|masala powder|masala blend)\b/.test(lowerTitle)) {
    return 'uploaded_devanagari_masala';
  }
  if (combined.includes('paneer')) {
    return 'dish_paneer_masala';
  }
  if (combined.includes('dal') || combined.includes('lentil') || combined.includes('khichdi')) {
    return 'dish_dal_tadka';
  }
  if (combined.includes('rice') || combined.includes('chawal') || combined.includes('pulao')) {
    return 'indian_household_measures';
  }
  return 'indian_spices_ingredients';
}

export function getImageAuthenticitySummary(asset: CulinaryImageAsset): string {
  if (asset.imageType === 'uploaded') {
    return asset.attribution ? `${asset.sourceLabel} · ${asset.attribution}` : asset.sourceLabel;
  }
  if (asset.imageType === 'licensed_photograph') {
    return [asset.sourceLabel, asset.attribution, asset.license].filter(Boolean).join(' · ');
  }
  return asset.model ? `AI-generated image · ${asset.model}` : 'AI-generated image';
}

const SAFE_IMAGE_DATA_URL_REGEX = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/;

export function isSafeImageDataUrl(url?: string | null): url is string {
  return Boolean(url && SAFE_IMAGE_DATA_URL_REGEX.test(url));
}
