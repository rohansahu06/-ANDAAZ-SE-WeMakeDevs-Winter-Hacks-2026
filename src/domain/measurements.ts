import type {
  ConfidenceLevel,
  IngredientItem,
  MeasurementProvenance,
} from '../types/recipe';

export interface IngredientDensityProfile {
  canonicalName: string;
  aliases: string[];
  isLiquid: boolean;
  /** Grams (or ml for liquids) per ml of dry/liquid volume */
  densityGPerMl: number;
  /** Typical weight in grams for one adult Indian handful (mutthi) */
  mutthiGrams: [number, number] | null;
  /** Typical weight in grams for one pinch (chutki) */
  chutkiGrams: [number, number] | null;
  /** Typical weight in grams for 1 medium whole piece (e.g. onion, tomato) */
  pieceGrams: [number, number] | null;
}

export const DEFAULT_KATORI_ML = 150;
export const STANDARD_CUP_ML = 240;
export const STANDARD_GLASS_ML = 250;
export const STANDARD_TBSP_ML = 15;
export const STANDARD_TSP_ML = 5;

export const CULINARY_UNIT_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'g', label: 'grams (g)' },
  { value: 'kg', label: 'kilograms (kg)' },
  { value: 'ml', label: 'milliliters (ml)' },
  { value: 'l', label: 'liters (l)' },
  { value: 'katori', label: 'katori' },
  { value: 'tbsp', label: 'tbsp (bada chammach)' },
  { value: 'tsp', label: 'tsp (chammach)' },
  { value: 'cup', label: 'cup' },
  { value: 'glass', label: 'glass' },
  { value: 'mutthi', label: 'mutthi (handful)' },
  { value: 'chutki', label: 'chutki (pinch)' },
  { value: 'pao', label: 'pao (250g)' },
  { value: 'bunch', label: 'bunch (gaddi)' },
  { value: 'pod', label: 'pod (gathi)' },
  { value: 'piece', label: 'piece' },
  { value: 'clove', label: 'clove' },
  { value: 'sprig', label: 'sprig' },
  { value: 'inch', label: 'inch' },
];

const INGREDIENT_PROFILES: IngredientDensityProfile[] = [
  {
    canonicalName: 'Basmati / Raw Rice (Chawal)',
    aliases: ['rice', 'chawal', 'basmati', 'chaval', 'sona masoori', 'चावल', 'बासमती'],
    isLiquid: false,
    densityGPerMl: 0.85,
    mutthiGrams: [28, 42],
    chutkiGrams: null,
    pieceGrams: null,
  },
  {
    canonicalName: 'Flattened Rice (Poha)',
    aliases: ['poha', 'flattened rice', 'beaten rice', 'chivda', 'aval', 'पोहा', 'चिवड़ा'],
    isLiquid: false,
    densityGPerMl: 0.38,
    mutthiGrams: [14, 22],
    chutkiGrams: null,
    pieceGrams: null,
  },
  {
    canonicalName: 'Lentils (Dal)',
    aliases: ['dal', 'daal', 'toor', 'arhar', 'moong', 'masoor', 'urad', 'chana dal', 'lentil', 'lentils', 'दाल', 'अरहर', 'मूंग', 'तूर'],
    isLiquid: false,
    densityGPerMl: 0.88,
    mutthiGrams: [32, 46],
    chutkiGrams: null,
    pieceGrams: null,
  },
  {
    canonicalName: 'Wheat Flour / Besan (Atta)',
    aliases: ['atta', 'flour', 'wheat flour', 'besan', 'maida', 'gram flour', 'sooji', 'rava', 'आटा', 'बेसन', 'मैदा', 'सूजी'],
    isLiquid: false,
    densityGPerMl: 0.55,
    mutthiGrams: [24, 34],
    chutkiGrams: null,
    pieceGrams: null,
  },
  {
    canonicalName: 'Cooking Oil (Tel)',
    aliases: ['oil', 'tel', 'mustard oil', 'sarson ka tel', 'vegetable oil', 'sunflower oil', 'groundnut oil', 'तेल', 'सरसों का तेल'],
    isLiquid: true,
    densityGPerMl: 0.91,
    mutthiGrams: null,
    chutkiGrams: null,
    pieceGrams: null,
  },
  {
    canonicalName: 'Ghee',
    aliases: ['ghee', 'desi ghee', 'clarified butter', 'घी', 'देसी घी'],
    isLiquid: true,
    densityGPerMl: 0.91,
    mutthiGrams: null,
    chutkiGrams: null,
    pieceGrams: null,
  },
  {
    canonicalName: 'Water (Paani)',
    aliases: ['water', 'paani', 'pani', 'warm water', 'hot water', 'पानी'],
    isLiquid: true,
    densityGPerMl: 1.0,
    mutthiGrams: null,
    chutkiGrams: null,
    pieceGrams: null,
  },
  {
    canonicalName: 'Milk / Curd (Doodh / Dahi)',
    aliases: ['milk', 'doodh', 'curd', 'dahi', 'yogurt', 'buttermilk', 'chaas', 'दूध', 'दही'],
    isLiquid: true,
    densityGPerMl: 1.03,
    mutthiGrams: null,
    chutkiGrams: null,
    pieceGrams: null,
  },
  {
    canonicalName: 'Salt (Namak)',
    aliases: ['salt', 'namak', 'kala namak', 'sendha namak', 'rock salt', 'नमक'],
    isLiquid: false,
    densityGPerMl: 1.2,
    mutthiGrams: null,
    chutkiGrams: [0.3, 0.8],
    pieceGrams: null,
  },
  {
    canonicalName: 'Ground Spices (Haldi / Mirch / Masala)',
    aliases: ['haldi', 'turmeric', 'mirch', 'chili powder', 'lal mirch', 'dhania powder', 'coriander powder', 'garam masala', 'hing', 'asafoetida', 'amchur', 'masala', 'हल्दी', 'मिर्च', 'गरम मसाला', 'हींग'],
    isLiquid: false,
    densityGPerMl: 0.52,
    mutthiGrams: null,
    chutkiGrams: [0.2, 0.5],
    pieceGrams: null,
  },
  {
    canonicalName: 'Whole Spices (Jeera / Rai / Saunf)',
    aliases: ['jeera', 'cumin', 'mustard seeds', 'rai', 'sarson', 'saunf', 'fennel', 'ajwain', 'methi seeds', 'kalonji', 'जीरा', 'राई', 'सरसों', 'सौंफ', 'अजवाइन', 'कलौंजी'],
    isLiquid: false,
    densityGPerMl: 0.46,
    mutthiGrams: null,
    chutkiGrams: [0.3, 0.7],
    pieceGrams: null,
  },
  {
    canonicalName: 'Sugar / Jaggery (Cheeni / Gud)',
    aliases: ['sugar', 'cheeni', 'chini', 'jaggery', 'gud', 'shakkar', 'चीनी', 'शक्कर', 'गुड़'],
    isLiquid: false,
    densityGPerMl: 0.85,
    mutthiGrams: [30, 42],
    chutkiGrams: [0.4, 0.8],
    pieceGrams: null,
  },
  {
    canonicalName: 'Paneer',
    aliases: ['paneer', 'cottage cheese', 'पनीर'],
    isLiquid: false,
    densityGPerMl: 0.82,
    mutthiGrams: null,
    chutkiGrams: null,
    pieceGrams: null,
  },
  {
    canonicalName: 'Onion (Pyaaz)',
    aliases: ['onion', 'pyaaz', 'pyaz', 'kanda', 'प्याज', 'प्याज़', 'कांदा'],
    isLiquid: false,
    densityGPerMl: 0.65,
    mutthiGrams: [35, 50],
    chutkiGrams: null,
    pieceGrams: [90, 130],
  },
  {
    canonicalName: 'Tomato (Tamatar)',
    aliases: ['tomato', 'tamatar', 'टमाटर'],
    isLiquid: false,
    densityGPerMl: 0.75,
    mutthiGrams: null,
    chutkiGrams: null,
    pieceGrams: [85, 120],
  },
  {
    canonicalName: 'Garlic Cloves (Lahsun)',
    aliases: ['garlic', 'lahsun', 'lasan', 'garlic cloves', 'लहसुन'],
    isLiquid: false,
    densityGPerMl: 0.6,
    mutthiGrams: null,
    chutkiGrams: null,
    pieceGrams: [3, 5],
  },
  {
    canonicalName: 'Fresh Herbs (Dhania / Kadi Patta)',
    aliases: ['coriander', 'dhania', 'cilantro', 'curry leaves', 'curry leaf', 'kadi patta', 'kari patta', 'pudina', 'mint', 'धनिया', 'कड़ी पत्ता', 'पुदीना'],
    isLiquid: false,
    densityGPerMl: 0.22,
    mutthiGrams: [10, 20],
    chutkiGrams: null,
    pieceGrams: [2, 3],
  },
  {
    canonicalName: 'Ginger (Adrak)',
    aliases: ['ginger', 'adrak', 'अदरक'],
    isLiquid: false,
    densityGPerMl: 0.58,
    mutthiGrams: null,
    chutkiGrams: null,
    pieceGrams: [12, 20],
  },
  {
    canonicalName: 'Chicken',
    aliases: ['chicken', 'murgh', 'poultry', 'चिकन', 'मुर्ग'],
    isLiquid: false,
    densityGPerMl: 0.95,
    mutthiGrams: null,
    chutkiGrams: null,
    pieceGrams: [55, 85],
  },
  {
    canonicalName: 'Potato (Aloo)',
    aliases: ['potato', 'potatoes', 'aloo', 'alu', 'आलू'],
    isLiquid: false,
    densityGPerMl: 0.72,
    mutthiGrams: null,
    chutkiGrams: null,
    pieceGrams: [90, 140],
  },
  {
    canonicalName: 'Green Peas (Matar)',
    aliases: ['peas', 'green peas', 'matar', 'मटर'],
    isLiquid: false,
    densityGPerMl: 0.62,
    mutthiGrams: [28, 40],
    chutkiGrams: null,
    pieceGrams: null,
  },
  {
    canonicalName: 'Carrot (Gajar)',
    aliases: ['carrot', 'carrots', 'gajar', 'गाजर'],
    isLiquid: false,
    densityGPerMl: 0.64,
    mutthiGrams: null,
    chutkiGrams: null,
    pieceGrams: [60, 95],
  },
  {
    canonicalName: 'Cauliflower (Gobhi)',
    aliases: ['cauliflower', 'gobhi', 'gobi', 'phool gobhi', 'गोभी', 'फूलगोभी'],
    isLiquid: false,
    densityGPerMl: 0.45,
    mutthiGrams: null,
    chutkiGrams: null,
    pieceGrams: [350, 500],
  },
];

const VAGUE_EXPRESSIONS = [
  'thoda',
  'thodi',
  'thoda sa',
  'thodi si',
  'swaad',
  'swad',
  'to taste',
  'as needed',
  'zaroorat',
  'zarurat',
  'hisaab se',
  'hisab se',
  'andaaz',
  'andaz',
  'little',
  'some',
  'pinch or two',
  'few',
  'unknown',
  'थोड़ा',
  'थोड़ी',
  'स्वादानुसार',
  'स्वाद अनुसार',
  'जरूरत के हिसाब से',
  'अंदाज़ से',
  'अंदाज से',
];

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// NFD decomposes precomposed Devanagari nukta code points (e.g. U+095C -> U+0921 + U+093C)
// so speech transcripts match canonical aliases and vague expressions reliably.
function normalizeMatchText(text: string): string {
  return text.toLowerCase().trim().normalize('NFD');
}

const NORMALIZED_UNIT_ALIASES: Record<string, string[]> = {
  g: ['g', 'gm', 'gms', 'gram', 'grams', 'ग्राम'],
  kg: ['kg', 'kgs', 'kilogram', 'kilograms', 'kilo', 'किलो', 'किलोग्राम'],
  ml: ['ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres', 'मिली', 'मिलीलीटर'],
  l: ['l', 'liter', 'liters', 'litre', 'litres', 'लीटर'],
  pao: ['pao', 'pav', 'quarter kilo', 'पाव'],
  tbsp: ['tbsp', 'tablespoon', 'tablespoons', 'bada chammach', 'bada chamach', 'chamcha', 'बड़ा चम्मच', 'टेबलस्पून'],
  tsp: ['tsp', 'teaspoon', 'teaspoons', 'chammach', 'chamach', 'chota chammach', 'chhota chammach', 'chota chamach', 'chhota chamach', 'चम्मच', 'छोटा चम्मच', 'टीस्पून'],
  katori: ['katori', 'katoris', 'bowl', 'bowls', 'कटोरी'],
  mutthi: ['mutthi', 'muthi', 'handful', 'handfuls', 'मुट्ठी'],
  chutki: ['chutki', 'pinch', 'pinches', 'चुटकी'],
  cup: ['cup', 'cups', 'कप'],
  glass: ['glass', 'glasses', 'gilas', 'गिलास'],
  bunch: ['bunch', 'bunches', 'gaddi', 'गड्डी'],
  pod: ['pod', 'pods', 'gathi', 'bulb', 'bulbs', 'गांठ'],
  piece: ['piece', 'pieces', 'pc', 'pcs', 'kali', 'tukda', 'टुकड़ा', 'पीस'],
  clove: ['clove', 'cloves', 'कली', 'कलियां'],
  sprig: ['sprig', 'sprigs'],
  inch: ['inch', 'inches', 'इंच'],
  unknown: ['unknown', 'unspecified', 'none', 'to taste', 'as needed', 'स्वादानुसार'],
};

const NORMALIZED_UNIT_LOOKUP = new Map<string, string>(
  Object.entries(NORMALIZED_UNIT_ALIASES).flatMap(([canonical, aliases]) =>
    aliases.map((alias) => [normalizeMatchText(alias), canonical] as const)
  )
);

interface CompiledAliasMatcher {
  profile: IngredientDensityProfile;
  aliasLength: number;
  needle: string;
  regex: RegExp | null;
}

const COMPILED_PROFILE_MATCHERS: CompiledAliasMatcher[] = INGREDIENT_PROFILES.flatMap((profile) =>
  profile.aliases.map((rawAlias) => {
    const alias = normalizeMatchText(rawAlias);
    const isAscii = /^[a-z0-9\s]+$/i.test(alias);
    return {
      profile,
      aliasLength: alias.length,
      needle: alias,
      regex: isAscii ? new RegExp(`(^|[^a-z0-9])${escapeRegExp(alias)}($|[^a-z0-9])`, 'i') : null,
    };
  })
);

const COMPILED_VAGUE_MATCHERS: Array<{ needle: string; regex: RegExp | null }> = VAGUE_EXPRESSIONS.map(
  (rawPhrase) => {
    const phrase = normalizeMatchText(rawPhrase);
    const isAscii = /^[a-z0-9\s]+$/i.test(phrase);
    return {
      needle: phrase,
      regex: isAscii ? new RegExp(`(^|[^a-z0-9])${escapeRegExp(phrase)}($|[^a-z0-9])`, 'i') : null,
    };
  }
);

export function findIngredientProfile(name: string): IngredientDensityProfile | null {
  const normalized = normalizeMatchText(name);
  if (!normalized) return null;

  // Prefer longest word/script-boundary alias match so "kadi patta" does not match "atta"
  // while supporting Unicode Devanagari terms cleanly.
  let bestMatch: { profile: IngredientDensityProfile; aliasLength: number } | null = null;

  for (const matcher of COMPILED_PROFILE_MATCHERS) {
    const matched = matcher.regex
      ? matcher.regex.test(normalized)
      : normalized.includes(matcher.needle);
    if (matched) {
      if (!bestMatch || matcher.aliasLength > bestMatch.aliasLength) {
        bestMatch = { profile: matcher.profile, aliasLength: matcher.aliasLength };
      }
    }
  }

  return bestMatch?.profile ?? null;
}

export function normalizeUnit(rawUnit: string): string {
  const u = normalizeMatchText(rawUnit);
  if (!u) return 'unknown';
  return NORMALIZED_UNIT_LOOKUP.get(u) ?? u;
}

export function isQualitativeExpression(expression: string): boolean {
  const normalized = normalizeMatchText(expression);
  return COMPILED_VAGUE_MATCHERS.some((matcher) =>
    matcher.regex ? matcher.regex.test(normalized) : normalized.includes(matcher.needle)
  );
}

export interface MeasurementResolutionInput {
  id: string;
  name: string;
  spokenName: string;
  quantity: number | null;
  unit: string;
  originalExpression: string;
  preparationState?: string;
  explicitlySpoken?: boolean;
  katoriMl?: number;
  ignoreQualitativeExpression?: boolean;
}

function roundToOneDecimal(val: number): number {
  return Math.round(val * 10) / 10;
}

function roundScaledQuantity(val: number): number {
  return Math.round(val * 1000) / 1000;
}

export function resolveIngredientMeasurement(
  input: MeasurementResolutionInput
): IngredientItem {
  const katoriMl = input.katoriMl ?? DEFAULT_KATORI_ML;
  const profile = findIngredientProfile(`${input.name} ${input.spokenName}`);
  const unit = normalizeUnit(input.unit);
  const expr = input.originalExpression.trim();
  const isLiquid = profile?.isLiquid ?? ['ml', 'l'].includes(unit);
  const prepState = input.preparationState?.trim() || 'unspecified';

  const validQuantity =
    typeof input.quantity === 'number' && Number.isFinite(input.quantity) && input.quantity > 0
      ? input.quantity
      : null;

  // Rule 1: Qualitative/vague expressions or missing quantities are NEVER silently fabricated,
  // unless a human explicitly confirmed an amount via applyUserMeasurementConfirmation.
  if (
    validQuantity === null ||
    unit === 'unknown' ||
    (!input.ignoreQualitativeExpression && isQualitativeExpression(expr))
  ) {
    return {
      id: input.id,
      name: input.name,
      spokenName: input.spokenName || input.name,
      quantity: validQuantity,
      unit: unit === 'unknown' ? 'to taste / as needed' : unit,
      gramsEstimate: null,
      gramsRangeMin: null,
      gramsRangeMax: null,
      isLiquid,
      provenance: 'unknown',
      originalExpression: expr || input.name,
      confidence: 'low',
      needsClarification: true,
      clarificationQuestion: `The instruction mentioned "${expr || input.name}" without an exact amount. Would you like to set a measurement or keep it as to-taste / as-needed?`,
      preparationState: prepState,
      scalable: false,
      userNote: '',
    };
  }

  // Rule 2: Explicit standard metric weights/volumes (+ Indian pao = 250g quarter-kilo)
  if (unit === 'g' || unit === 'kg' || unit === 'ml' || unit === 'l' || unit === 'pao') {
    const multiplier = unit === 'kg' || unit === 'l' ? 1000 : unit === 'pao' ? 250 : 1;
    const baseAmount = roundToOneDecimal(validQuantity * multiplier);
    return {
      id: input.id,
      name: input.name,
      spokenName: input.spokenName || input.name,
      quantity: validQuantity,
      unit,
      gramsEstimate: baseAmount,
      gramsRangeMin: baseAmount,
      gramsRangeMax: baseAmount,
      isLiquid: unit === 'ml' || unit === 'l' || isLiquid,
      provenance:
        unit === 'pao'
          ? 'estimated'
          : input.explicitlySpoken === false
            ? 'estimated'
            : 'explicit',
      originalExpression: expr || `${validQuantity} ${unit} ${input.name}`,
      confidence: 'high',
      needsClarification: false,
      clarificationQuestion: null,
      preparationState: prepState,
      scalable: true,
      userNote: '',
    };
  }

  // Rule 3: Household volume units converted using ingredient-specific density
  const density = profile?.densityGPerMl ?? null;

  if (unit === 'katori' || unit === 'cup' || unit === 'glass' || unit === 'tbsp' || unit === 'tsp') {
    const unitMl =
      unit === 'katori'
        ? katoriMl
        : unit === 'cup'
          ? STANDARD_CUP_ML
          : unit === 'glass'
            ? STANDARD_GLASS_ML
            : unit === 'tbsp'
              ? STANDARD_TBSP_ML
              : STANDARD_TSP_ML;

    const totalMl = validQuantity * unitMl;
    const isGenericBowl = unit === 'katori' || unit === 'glass';

    if (density !== null) {
      const center = roundToOneDecimal(totalMl * density);
      const spread = isGenericBowl ? 0.14 : 0.1;
      const min = roundToOneDecimal(center * (1 - spread));
      const max = roundToOneDecimal(center * (1 + spread));
      const provenance: MeasurementProvenance = 'estimated';
      const confidence: ConfidenceLevel = isGenericBowl ? 'medium' : 'high';
      const needsClarification = isGenericBowl;

      return {
        id: input.id,
        name: input.name,
        spokenName: input.spokenName || input.name,
        quantity: validQuantity,
        unit,
        gramsEstimate: center,
        gramsRangeMin: min,
        gramsRangeMax: max,
        isLiquid,
        provenance,
        originalExpression: expr || `${validQuantity} ${unit} ${input.name}`,
        confidence,
        needsClarification,
        clarificationQuestion: needsClarification
          ? `Spoken measure "${expr || `${validQuantity} ${unit}`}" uses a household ${unit} (estimated at ${unitMl} ml). Confirm your ${unit} size or enter an exact amount.`
          : null,
        preparationState: prepState,
        scalable: true,
        userNote: '',
      };
    }

    // No ingredient-specific density available: do not invent a universal gram conversion
    return {
      id: input.id,
      name: input.name,
      spokenName: input.spokenName || input.name,
      quantity: validQuantity,
      unit,
      gramsEstimate: null,
      gramsRangeMin: null,
      gramsRangeMax: null,
      isLiquid,
      provenance: 'estimated',
      originalExpression: expr || `${validQuantity} ${unit} ${input.name}`,
      confidence: 'medium',
      needsClarification: true,
      clarificationQuestion: `We do not have a verified gram density for "${input.name}" per ${unit}. Confirm the household measure or enter an approximate gram weight.`,
      preparationState: prepState,
      scalable: true,
      userNote: '',
    };
  }

  // Rule 4: Mutthi (handful) and Chutki (pinch)
  if (unit === 'mutthi') {
    const range = profile?.mutthiGrams ?? null;
    const min = range ? roundToOneDecimal(range[0] * validQuantity) : null;
    const max = range ? roundToOneDecimal(range[1] * validQuantity) : null;
    const center = min !== null && max !== null ? roundToOneDecimal((min + max) / 2) : null;

    return {
      id: input.id,
      name: input.name,
      spokenName: input.spokenName || input.name,
      quantity: validQuantity,
      unit: 'mutthi',
      gramsEstimate: center,
      gramsRangeMin: min,
      gramsRangeMax: max,
      isLiquid: false,
      provenance: 'estimated',
      originalExpression: expr || `${validQuantity} mutthi ${input.name}`,
      confidence: range ? 'medium' : 'low',
      needsClarification: true,
      clarificationQuestion: range
        ? `"${expr || `${validQuantity} mutthi ${input.name}`}" is estimated at ${min}–${max} g based on an adult handful. Confirm or adjust if your handful differs.`
        : `Handful weight varies widely for "${input.name}". Please confirm an approximate gram or katori amount.`,
      preparationState: prepState,
      scalable: true,
      userNote: '',
    };
  }

  if (unit === 'chutki') {
    const range = profile?.chutkiGrams ?? [0.2, 0.6];
    const min = roundToOneDecimal(range[0] * validQuantity);
    const max = roundToOneDecimal(range[1] * validQuantity);
    const center = roundToOneDecimal((min + max) / 2);

    return {
      id: input.id,
      name: input.name,
      spokenName: input.spokenName || input.name,
      quantity: validQuantity,
      unit: 'chutki',
      gramsEstimate: center,
      gramsRangeMin: min,
      gramsRangeMax: max,
      isLiquid: false,
      provenance: 'estimated',
      originalExpression: expr || `${validQuantity} chutki ${input.name}`,
      confidence: 'medium',
      needsClarification: false,
      clarificationQuestion: null,
      preparationState: prepState,
      scalable: true,
      userNote: '',
    };
  }

  // Rule 5: Regional count units (bunch/gaddi, pod/gathi) & piece units
  if (unit === 'bunch' || unit === 'pod') {
    const range: [number, number] = unit === 'bunch' ? [50, 80] : [30, 45];
    const min = roundToOneDecimal(range[0] * validQuantity);
    const max = roundToOneDecimal(range[1] * validQuantity);
    const center = roundToOneDecimal((min + max) / 2);
    return {
      id: input.id,
      name: input.name,
      spokenName: input.spokenName || input.name,
      quantity: validQuantity,
      unit,
      gramsEstimate: center,
      gramsRangeMin: min,
      gramsRangeMax: max,
      isLiquid: false,
      provenance: 'estimated',
      originalExpression: expr || `${validQuantity} ${unit} ${input.name}`,
      confidence: 'medium',
      needsClarification: true,
      clarificationQuestion: `Bunch/pod weights vary by market size (${min}–${max} g estimated). Confirm if you prefer a weight in grams.`,
      preparationState: prepState,
      scalable: true,
      userNote: '',
    };
  }

  // Rule 5b: Recognized explicit count/length units only
  if (unit === 'piece' || unit === 'clove' || unit === 'sprig' || unit === 'inch') {
    const pieceRange = unit === 'inch' ? null : (profile?.pieceGrams ?? null);
    const min = pieceRange ? roundToOneDecimal(pieceRange[0] * validQuantity) : null;
    const max = pieceRange ? roundToOneDecimal(pieceRange[1] * validQuantity) : null;
    const center = min !== null && max !== null ? roundToOneDecimal((min + max) / 2) : null;

    return {
      id: input.id,
      name: input.name,
      spokenName: input.spokenName || input.name,
      quantity: validQuantity,
      unit,
      gramsEstimate: center,
      gramsRangeMin: min,
      gramsRangeMax: max,
      isLiquid: false,
      provenance: input.explicitlySpoken === false ? 'estimated' : 'explicit',
      originalExpression: expr || `${validQuantity} ${unit} ${input.name}`,
      confidence: 'high',
      needsClarification: false,
      clarificationQuestion: null,
      preparationState: prepState,
      scalable: true,
      userNote: '',
    };
  }

  // Rule 6: Unrecognized/unsupported units are honestly flagged as unknown instead of falsely explicit
  return {
    id: input.id,
    name: input.name,
    spokenName: input.spokenName || input.name,
    quantity: validQuantity,
    unit,
    gramsEstimate: null,
    gramsRangeMin: null,
    gramsRangeMax: null,
    isLiquid,
    provenance: 'unknown',
    originalExpression: expr || `${validQuantity} ${unit} ${input.name}`,
    confidence: 'low',
    needsClarification: true,
    clarificationQuestion: `Unit "${unit}" in "${expr || `${validQuantity} ${unit} ${input.name}`}" is not a recognized standard measure. Confirm using a standard unit or keep it as to-taste / as-needed.`,
    preparationState: prepState,
    scalable: false,
    userNote: '',
  };
}

export function applyUserMeasurementConfirmation(
  item: IngredientItem,
  update: {
    quantity: number | null;
    unit: string;
    keepUnknown?: boolean;
    katoriMl?: number;
    userNote?: string;
  }
): IngredientItem {
  if (
    update.keepUnknown ||
    update.quantity === null ||
    typeof update.quantity !== 'number' ||
    !Number.isFinite(update.quantity) ||
    update.quantity <= 0
  ) {
    return {
      ...item,
      quantity: null,
      unit: 'to taste / as needed',
      gramsEstimate: null,
      gramsRangeMin: null,
      gramsRangeMax: null,
      provenance: 'unknown',
      confidence: 'low',
      needsClarification: false,
      clarificationQuestion: null,
      scalable: false,
      userNote: update.userNote ?? item.userNote,
    };
  }

  const normalizedUnit = normalizeUnit(update.unit);
  const recomputed = resolveIngredientMeasurement({
    id: item.id,
    name: item.name,
    spokenName: item.spokenName,
    quantity: update.quantity,
    unit: normalizedUnit,
    originalExpression: item.originalExpression,
    preparationState: item.preparationState,
    explicitlySpoken: true,
    katoriMl: update.katoriMl,
    ignoreQualitativeExpression: true,
  });

  return {
    ...recomputed,
    provenance: 'user_confirmed',
    confidence: 'high',
    needsClarification: false,
    clarificationQuestion: null,
    userNote: update.userNote ?? item.userNote,
  };
}

export function formatCulinaryQuantity(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';

  const whole = Math.floor(value);
  const frac = value - whole;

  const fractionTable: Array<[number, string]> = [
    [0.125, '1/8'],
    [0.25, '1/4'],
    [0.333, '1/3'],
    [0.375, '3/8'],
    [0.5, '1/2'],
    [0.625, '5/8'],
    [0.666, '2/3'],
    [0.75, '3/4'],
    [0.875, '7/8'],
  ];

  if (frac < 0.06) {
    if (whole === 0) {
      return String(Math.round(value * 100) / 100);
    }
    return String(whole);
  }
  if (frac > 0.94) return String(whole + 1);

  let bestMatch: { label: string; diff: number } | null = null;
  for (const [target, label] of fractionTable) {
    const diff = Math.abs(frac - target);
    if (diff <= 0.045 && (!bestMatch || diff < bestMatch.diff)) {
      bestMatch = { label, diff };
    }
  }
  if (bestMatch) {
    return whole > 0 ? `${whole} ${bestMatch.label}` : bestMatch.label;
  }

  return String(Math.round(value * 10) / 10);
}

export type MetricEstimateStyle = 'plain' | 'result' | 'equivalent';

export function formatMetricEstimate(
  item: Pick<IngredientItem, 'gramsRangeMin' | 'gramsRangeMax' | 'isLiquid'>,
  style: MetricEstimateStyle = 'plain'
): string | null {
  if (item.gramsRangeMin === null || item.gramsRangeMax === null) {
    return null;
  }

  const unitLabel = item.isLiquid ? 'ml' : 'g';
  const isExact = item.gramsRangeMin === item.gramsRangeMax;
  const amountText = isExact
    ? `${item.gramsRangeMin} ${unitLabel}`
    : `${item.gramsRangeMin}–${item.gramsRangeMax} ${unitLabel}`;

  if (style === 'result') {
    return isExact ? `≈ ${amountText}` : `Est. ${amountText}`;
  }
  if (style === 'equivalent') {
    return isExact ? `Equivalent: ${amountText}` : `Estimated range: ${amountText}`;
  }
  return amountText;
}

export interface ScaledRecipeResult {
  ingredients: IngredientItem[];
  unscalableCount: number;
  scalingAdvisory: string | null;
}

export function scaleIngredientsDeterministically(
  ingredients: IngredientItem[],
  baseServings: number,
  targetServings: number
): ScaledRecipeResult {
  if (!Number.isFinite(baseServings) || baseServings <= 0) {
    throw new Error('Base servings must be a positive number.');
  }
  if (!Number.isFinite(targetServings) || targetServings <= 0) {
    throw new Error('Target servings must be a positive number.');
  }

  const ratio = targetServings / baseServings;
  let unscalableCount = 0;

  const scaled = ingredients.map((item) => {
    if (!item.scalable || item.provenance === 'unknown' || item.quantity === null) {
      unscalableCount += 1;
      return { ...item };
    }

    return {
      ...item,
      quantity: roundScaledQuantity(item.quantity * ratio),
      gramsEstimate: item.gramsEstimate !== null ? roundToOneDecimal(item.gramsEstimate * ratio) : null,
      gramsRangeMin: item.gramsRangeMin !== null ? roundToOneDecimal(item.gramsRangeMin * ratio) : null,
      gramsRangeMax: item.gramsRangeMax !== null ? roundToOneDecimal(item.gramsRangeMax * ratio) : null,
    };
  });

  let scalingAdvisory: string | null = null;
  if (ratio >= 2 || ratio <= 0.5) {
    scalingAdvisory =
      'Cooking time, pan size, tempering heat, and spice intensity do not scale linearly. Adjust salt, chili, and simmering duration gradually by taste and aroma.';
  } else if (unscalableCount > 0) {
    scalingAdvisory = `${unscalableCount} ingredient(s) marked "to taste / unknown" were left unscaled so you can season accurately.`;
  }

  return {
    ingredients: scaled,
    unscalableCount,
    scalingAdvisory,
  };
}
