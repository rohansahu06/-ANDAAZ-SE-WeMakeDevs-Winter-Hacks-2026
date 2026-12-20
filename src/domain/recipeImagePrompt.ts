import type {
  CameraCompositionAngle,
  CookingStep,
  IngredientItem,
} from '../types/recipe';

export const RECIPE_IMAGE_PROMPT_VERSION = 'v3-natural-indian-home-dslr';

export interface RecipeImagePromptInput {
  title: string;
  cuisine: string;
  ingredients: Array<Pick<IngredientItem, 'name' | 'spokenName' | 'preparationState' | 'userNote'>>;
  steps: Array<Pick<CookingStep, 'instruction' | 'heatLevel'>>;
  uncertainties?: string[];
  confirmedDishName?: string;
}

export interface RecipeImagePromptResult {
  isAmbiguous: boolean;
  ambiguousReason?: string;
  promptVersion: string;
  dishName: string;
  cuisine: string;
  mainIngredients: string[];
  cookingMethods: string[];
  textureOrGravy: string;
  garnishes: string[];
  servingVessel: string;
  cameraAngle: CameraCompositionAngle;
  compositionGuidance: string;
  lensSpec: string;
  lightingDirection: string;
  negativeDirectives: string;
  prompt: string;
  altText: string;
  fingerprint: string;
}

const AMBIGUOUS_TITLE_PATTERNS = [
  /^untitled/i,
  /^unknown/i,
  /^test\b/i,
  /^recipe\b/i,
  /^dish\b/i,
  /^my\s+recipe/i,
  /^homemade\s+dish/i,
  /^cooking\s+instructions/i,
  /\[inaudible\]/i,
  /\[unclear\]/i,
];

const COOKING_METHOD_CUES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(tadka|temper|baghar|chhaunk)\b/i, label: 'finished with freshly crackled tempering (tadka)' },
  { pattern: /\b(bhun|bhuna|saute|sauté|roast|bhoono)\b/i, label: 'slow-roasted onion-spice masala base' },
  { pattern: /\b(simmer|paka|ubal|boil|slow cook|dum)\b/i, label: 'gently simmered home-style until tender' },
  { pattern: /\b(pressure cook|seeti|whistle|cooker)\b/i, label: 'pressure-cooked in everyday home style' },
  { pattern: /\b(fry|talna|deep fry|shallow fry|crispy)\b/i, label: 'crisp golden pan-fried surface' },
  { pattern: /\b(steam|bhap)\b/i, label: 'lightly steamed with natural moisture' },
  { pattern: /\b(tawa|griddle|roti|paratha|cheela|dosa|bhakri)\b/i, label: 'tawa-roasted by hand with uneven golden-brown blisters' },
];

const GARNISH_CUES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\b(coriander|dhaniya|cilantro)\b/i, label: 'imperfectly scattered fresh chopped coriander leaves' },
  { pattern: /\b(kasuri methi|fenugreek leaves)\b/i, label: 'crushed dried kasuri methi flecks' },
  { pattern: /\b(curry leaf|curry leaves|kadi patta|kari patta)\b/i, label: 'crisped whole curry leaves' },
  { pattern: /\b(ginger|adrak)\b/i, label: 'hand-cut thin ginger juliennes' },
  { pattern: /\b(green chili|green chilli|hari mirch)\b/i, label: 'slit green chili' },
  { pattern: /\b(ghee|butter|makkhan)\b/i, label: 'a natural small sheen of melted ghee' },
  { pattern: /\b(lemon|nimbu|lime)\b/i, label: 'a fresh cut lemon wedge on the side' },
];

const STRICT_NEGATIVE_DIRECTIVES = [
  'no plastic-looking food',
  'no artificial glossy gravy',
  'no excessive saturation',
  'no neon spice colors',
  'no oversharpened textures',
  'no fake heavy steam clouds',
  'no perfectly symmetrical arrangement',
  'no hyper-symmetrical AI plating',
  'no repeated or duplicated ingredients',
  'no floating spices or herbs',
  'no unrealistic mirror oil reflections',
  'no synthetic-looking vegetables',
  'no airbrushed wax textures',
  'no cartoon, illustration, CGI, or 3D render look',
  'no commercial restaurant advertisement styling',
  'no artificial studio backdrop or excessive bokeh',
  'no text, logos, labels, watermarks, or borders',
].join(', ');

function fnv1aHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function computeRecipeVisualFingerprint(input: RecipeImagePromptInput): string {
  const dishName = (input.confirmedDishName || input.title || '').trim().toLowerCase();
  const cuisine = (input.cuisine || '').trim().toLowerCase();
  const ingSignature = input.ingredients
    .map((ing) => `${ing.name.toLowerCase().trim()}:${ing.preparationState.toLowerCase().trim()}`)
    .sort()
    .join('|');
  const stepSignature = input.steps
    .map((s) => s.instruction.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 80))
    .join('|');

  const raw = `${RECIPE_IMAGE_PROMPT_VERSION}::${dishName}::${cuisine}::${ingSignature}::${stepSignature}`;
  return `${fnv1aHash(raw)}${fnv1aHash(raw.split('').reverse().join(''))}`;
}

function selectCameraDirection(combinedText: string): {
  cameraAngle: CameraCompositionAngle;
  compositionGuidance: string;
  lensSpec: string;
} {
  // Overhead for flatbreads, thalis, and spread-out plated dishes
  if (/\b(paratha|roti|thepla|bhakri|thali|cheela|dosa|chilla|poori|puri)\b/i.test(combinedText)) {
    return {
      cameraAngle: 'overhead',
      compositionGuidance:
        'Top-down 90-degree overhead flat-lay composition capturing the handmade asymmetrical shape, browned blisters, and authentic kitchen table texture',
      lensSpec: 'full-frame DSLR with 50mm f/4 lens',
    };
  }

  // Eye-level when height, stacking, or layered grains matter
  if (/\b(biryani|layered|stack|handi dum|samosa|pakora|kachori|idli|dhokla)\b/i.test(combinedText)) {
    return {
      cameraAngle: 'eye-level',
      compositionGuidance:
        'Low eye-level composition at dish height showing natural vertical layering, depth, and authentic surface relief',
      lensSpec: 'full-frame mirrorless camera with 85mm f/2.8 prime lens',
    };
  }

  // Close-up for texture-rich dry roasts, chutneys, or coarse masalas
  if (/\b(bharta|chutney|thecha|achaar|pickle|sukha|bhujiya|tikka|kebab|dry fry)\b/i.test(combinedText)) {
    return {
      cameraAngle: 'close-up',
      compositionGuidance:
        'Tight close-up framing highlighting coarse spice grains, roasted char marks, and natural oil cling',
      lensSpec: 'full-frame DSLR with 85mm f/3.2 macro-detail lens',
    };
  }

  // 45-degree three-quarter angle for curries, dal, pulao, and everyday bowls
  return {
    cameraAngle: '45-degree',
    compositionGuidance:
      'Natural 45-degree three-quarter diner perspective revealing both the bowl surface texture and side profile of the serving vessel',
    lensSpec: 'full-frame DSLR with 50mm f/2.8 prime lens',
  };
}

function selectRegionalAndTextureProfile(
  combinedText: string,
  cuisine: string
): {
  regionalContext: string;
  textureOrGravy: string;
  servingVessel: string;
  hasWarmSteam: boolean;
} {
  const lowerCuisine = cuisine.toLowerCase();

  let regionalContext = `${cuisine} home-kitchen preparation on a worn granite or wooden counter`;
  if (lowerCuisine.includes('chhattisgarhi')) {
    regionalContext =
      'Authentic rural and home-style Chhattisgarhi preparation—rustic, deeply spiced onion-garlic masala without heavy cream or sweet North Indian restaurant enrichment';
  } else if (lowerCuisine.includes('punjabi')) {
    regionalContext = 'Traditional Punjabi household style—hearty, slow-bhuna home cooking without commercial cream swirls';
  } else if (lowerCuisine.includes('maharashtrian') || lowerCuisine.includes('marathi') || lowerCuisine.includes('konkani')) {
    regionalContext =
      'Authentic Maharashtrian domestic cooking with deeply toasted goda/dry spices, everyday brass or steel vessels, and understated plating';
  } else if (lowerCuisine.includes('bengali')) {
    regionalContext =
      'Traditional Bengali home kitchen preparation showing subtle golden mustard oil sheen and unpolished household stoneware';
  } else if (lowerCuisine.includes('gujarati')) {
    regionalContext =
      'Everyday Gujarati household preparation—balanced mustard-curry-leaf tempering, light moisture, and plain stainless steel kitchenware';
  } else if (lowerCuisine.includes('hyderabadi')) {
    regionalContext =
      'Authentic Hyderabadi home kitchen preparation with deeply caramelized birista, natural spice specks, and modest stoneware serving bowls';
  } else if (lowerCuisine.includes('south indian') || lowerCuisine.includes('tamil') || lowerCuisine.includes('kerala') || lowerCuisine.includes('andhra')) {
    regionalContext = `Authentic ${cuisine} domestic cooking with crackled mustard-curry-leaf tempering and unpolished home presentation`;
  }

  let textureOrGravy = 'natural homemade texture with subtle oil separation and irregular hand-cut pieces';
  let servingVessel = 'everyday stainless steel katori or matte ceramic home bowl on a worn wooden kitchen table';
  let hasWarmSteam = true;

  if (/\b(paratha|roti|thepla|bhakri)\b/i.test(combinedText)) {
    textureOrGravy =
      'slightly uneven handmade round shape with crisp flaky layers, natural dark-brown tawa-roasted spots, and visible spiced filling peeking through tender edges';
    servingVessel = 'simple stainless steel thali plate or parchment-lined brass plate on an everyday kitchen table';
    hasWarmSteam = false;
  } else if (/\b(chutney|thecha|achaar|pickle)\b/i.test(combinedText)) {
    textureOrGravy =
      'coarse stone-ground homemade texture with visible crushed seeds, uneven charred skin flecks, and natural oil pooling along the ceramic edge';
    servingVessel = 'small handmade ceramic katori or everyday steel chutney bowl on a natural kitchen slab';
    hasWarmSteam = false;
  } else if (/\b(pulao|khichdi|biryani|chawal|rice)\b/i.test(combinedText)) {
    textureOrGravy =
      'individual fluffy cooked rice grains with uneven natural turmeric or spice tinting, whole spices nestled organically among tender vegetables';
    servingVessel = 'deep brushed stainless steel serving bowl or matte stoneware bowl with a plain steel spoon nearby';
  } else if (/\b(dal|lentil|sambar|kadhi|rasam)\b/i.test(combinedText)) {
    textureOrGravy =
      'softly broken-down homemade lentil consistency with natural surface ripples and a rustic oil/ghee tempering pooled unevenly on top';
    servingVessel = 'traditional hammered steel katori or small brass-rimmed handi bowl on a clean cotton kitchen cloth';
  } else if (/\b(chicken|mutton|fish|meat)\b/i.test(combinedText) && /\b(masala|curry|gravy|jhol|rasawala)\b/i.test(combinedText)) {
    textureOrGravy =
      'naturally textured, slightly coarse onion-tomato or roasted-spice masala gravy with visible bone-in/cut pieces, authentic reddish-amber oil separation around the edges, and natural spice specks';
    servingVessel = 'heavy home-style iron or stainless steel kadai on a warm kitchen counter';
  } else if (/\b(paneer)\b/i.test(combinedText)) {
    textureOrGravy =
      'irregular hand-cubed paneer pieces lightly browned or simmered in a real home-cooked onion-tomato gravy with natural matte-to-satin sheen (not glossy studio lacquer)';
    servingVessel = 'modest ceramic or hammered steel serving bowl on an everyday wooden dining surface';
  } else if (/\b(curry|masala|gravy|sabzi)\b/i.test(combinedText)) {
    textureOrGravy =
      'authentic home-cooked masala coating with natural oil sheen, slight gravy separation at the rim, and uneven hand-chopped pieces';
    servingVessel = 'everyday steel kadai or rustic ceramic serving bowl on a natural kitchen surface';
  }

  return { regionalContext, textureOrGravy, servingVessel, hasWarmSteam };
}

export function buildRecipeImagePrompt(input: RecipeImagePromptInput): RecipeImagePromptResult {
  const rawTitle = (input.confirmedDishName || input.title || '').trim();
  const cuisine = (input.cuisine || 'Indian Home Cooking').trim();
  const fingerprint = computeRecipeVisualFingerprint(input);

  // Never include personal info or raw transcripts; extract only culinary tokens
  const normalizedIngredients = input.ingredients
    .map((i) => {
      const prep =
        i.preparationState && i.preparationState !== 'unspecified'
          ? `${i.preparationState} `
          : '';
      return `${prep}${i.name.trim()}`.trim();
    })
    .filter((name) => name.length > 0 && !/\[inaudible\]|\[unclear\]/i.test(name));

  const titleLooksAmbiguous =
    rawTitle.length < 3 ||
    AMBIGUOUS_TITLE_PATTERNS.some((pattern) => pattern.test(rawTitle));

  const hasTooFewIngredients = normalizedIngredients.length === 0;

  if (titleLooksAmbiguous || hasTooFewIngredients) {
    const reason = titleLooksAmbiguous
      ? 'The extracted dish name is too generic or unclear to generate an accurate food photograph without guessing.'
      : 'No confirmed ingredients were extracted yet, so generating a dish photo could misrepresent the recipe.';

    return {
      isAmbiguous: true,
      ambiguousReason: reason,
      promptVersion: RECIPE_IMAGE_PROMPT_VERSION,
      dishName: rawTitle || 'Unconfirmed Dish',
      cuisine,
      mainIngredients: normalizedIngredients,
      cookingMethods: [],
      textureOrGravy: '',
      garnishes: [],
      servingVessel: 'neutral ceramic bowl',
      cameraAngle: '45-degree',
      compositionGuidance: 'Natural 45-degree perspective',
      lensSpec: 'full-frame DSLR with 50mm f/2.8 lens',
      lightingDirection: 'Soft diffused natural daylight',
      negativeDirectives: STRICT_NEGATIVE_DIRECTIVES,
      prompt: '',
      altText: `${rawTitle || 'Family recipe'} awaiting dish name confirmation`,
      fingerprint,
    };
  }

  const combinedText = [
    rawTitle,
    cuisine,
    ...input.ingredients.map((i) => `${i.name} ${i.spokenName} ${i.preparationState}`),
    ...input.steps.map((s) => s.instruction),
  ]
    .join(' ')
    .toLowerCase();

  const mainIngredients = normalizedIngredients.slice(0, 7);

  const cookingMethods = COOKING_METHOD_CUES.filter((cue) => cue.pattern.test(combinedText)).map(
    (cue) => cue.label
  );
  if (cookingMethods.length === 0) {
    cookingMethods.push('cooked in authentic everyday home-kitchen fashion');
  }

  // Strictly match garnishes actually present in the extracted recipe
  const garnishes = GARNISH_CUES.filter((g) => g.pattern.test(combinedText))
    .map((g) => g.label)
    .slice(0, 3);

  const { regionalContext, textureOrGravy, servingVessel, hasWarmSteam } =
    selectRegionalAndTextureProfile(combinedText, cuisine);
  const { cameraAngle, compositionGuidance, lensSpec } = selectCameraDirection(combinedText);

  const lightingDirection =
    'Soft natural morning daylight coming from a kitchen side window, gentle realistic shadow falloff, believable matte-to-satin specular highlights, accurate daylight white balance without harsh flash';

  const steamClause = hasWarmSteam
    ? 'very light, barely visible natural warmth wisps above the freshly served dish rather than heavy artificial steam clouds'
    : 'dry resting surface with zero artificial steam or fog effects';

  const garnishLine =
    garnishes.length > 0
      ? `Only these recipe-confirmed garnishes appear naturally on top: ${garnishes.join(', ')}; no unmentioned garnishes, cream swirls, or side breads added.`
      : 'No unmentioned garnishes, cream swirls, side breads, or extra toppings added.';

  // 9-Part Photorealistic Food Photography Prompt Architecture
  const prompt = [
    `1. Dish: Real, unretouched editorial food photograph of freshly cooked homemade ${rawTitle}.`,
    `2. Regional identity: ${regionalContext}.`,
    `3. Ingredients & method: Made strictly with ${mainIngredients.join(', ')}; ${cookingMethods.slice(0, 2).join(', ')}.`,
    `4. Appearance & texture: ${textureOrGravy}; natural color variation, subtle imperfect homemade arrangement, and ${steamClause}. ${garnishLine}`,
    `5. Plating & cookware: Served in a ${servingVessel}, with modest natural crumbs or spice residue from real serving.`,
    `6. Camera & composition: ${compositionGuidance}, shot on a ${lensSpec} with natural optical depth of field.`,
    `7. Lighting: ${lightingDirection}.`,
    `8. Photographic realism: Authentic DSLR food photography texture, subtle organic sensor grain, candid lived-in Indian home kitchen realism without glossy retouching.`,
    `9. Strict exclusions: ${STRICT_NEGATIVE_DIRECTIVES}.`,
  ].join(' ');

  const altText = `${rawTitle} (${cuisine}) — homemade Indian dish with ${mainIngredients.slice(0, 3).join(', ')}`;

  return {
    isAmbiguous: false,
    promptVersion: RECIPE_IMAGE_PROMPT_VERSION,
    dishName: rawTitle,
    cuisine,
    mainIngredients,
    cookingMethods,
    textureOrGravy,
    garnishes,
    servingVessel,
    cameraAngle,
    compositionGuidance,
    lensSpec,
    lightingDirection,
    negativeDirectives: STRICT_NEGATIVE_DIRECTIVES,
    prompt,
    altText,
    fingerprint,
  };
}
