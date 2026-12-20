export type MeasurementProvenance =
  | 'explicit'
  | 'estimated'
  | 'user_confirmed'
  | 'unknown';

export type RecipeLanguage = 'hinglish' | 'hi' | 'en' | 'auto';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type HeatLevel = 'low' | 'medium' | 'high' | 'simmer' | 'unspecified';

export type UnitSystem = 'metric' | 'household' | 'both';

export interface UncertainToken {
  text: string;
  reason: string;
  category: 'ingredient' | 'quantity' | 'unit' | 'speech';
}

export interface TranscriptionResult {
  originalTranscript: string;
  detectedLanguage: RecipeLanguage;
  confidence: ConfidenceLevel;
  uncertainTokens: UncertainToken[];
  warnings: string[];
  durationSeconds: number;
  provider: string;
}

export interface IngredientItem {
  id: string;
  name: string;
  spokenName: string;
  quantity: number | null;
  unit: string;
  gramsEstimate: number | null;
  gramsRangeMin: number | null;
  gramsRangeMax: number | null;
  isLiquid: boolean;
  provenance: MeasurementProvenance;
  originalExpression: string;
  confidence: ConfidenceLevel;
  needsClarification: boolean;
  clarificationQuestion: string | null;
  preparationState: string;
  scalable: boolean;
  userNote: string;
}

export interface CookingStep {
  stepNumber: number;
  instruction: string;
  durationMinutes: number | null;
  heatLevel: HeatLevel;
  tip: string | null;
}

export type RecipeImageStatus =
  | 'idle'
  | 'generating'
  | 'ready'
  | 'ambiguous'
  | 'unavailable'
  | 'failed';

export type RecipeImageSource = 'ai_generated' | 'curated_reference' | 'none';

export type CameraCompositionAngle =
  | '45-degree'
  | 'overhead'
  | 'close-up'
  | 'eye-level';

export interface RecipeImageMetadata {
  imageId: string | null;
  status: RecipeImageStatus;
  source: RecipeImageSource;
  provider: string;
  model: string;
  prompt: string;
  altText: string;
  fingerprint: string;
  cameraAngle?: CameraCompositionAngle;
  lensSpec?: string;
  latencyMs?: number;
  errorCode?: string;
  errorMessage?: string;
  updatedAt?: string;
}

export interface RecipeImageRecord {
  id: string;
  recipeId: string;
  ownerId: string;
  dataUrl: string;
  mimeType: 'image/webp' | 'image/jpeg' | 'image/png';
  width: number;
  height: number;
  byteSize: number;
  provider: string;
  model: string;
  prompt: string;
  altText: string;
  fingerprint: string;
  cameraAngle?: CameraCompositionAngle;
  lensSpec?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ImageGenerationResult {
  status: 'ready' | 'ambiguous' | 'unavailable' | 'failed';
  prompt: string;
  altText: string;
  fingerprint: string;
  cameraAngle?: CameraCompositionAngle;
  lensSpec?: string;
  ambiguousReason?: string;
  imageRecord?: Omit<RecipeImageRecord, 'ownerId' | 'createdAt' | 'updatedAt'>;
  provider: string;
  model: string;
  latencyMs: number;
  errorCode?: string;
  errorMessage?: string;
}

export interface StructuredRecipe {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  cuisine: string;
  servings: number;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  language: RecipeLanguage;
  originalTranscript: string;
  correctedTranscript: string;
  imageKey: CulinaryImageKey;
  imageMetadata?: RecipeImageMetadata;
  ingredients: IngredientItem[];
  steps: CookingStep[];
  aiSuggestions: string[];
  uncertainties: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface UserPreferences {
  ownerId: string;
  preferredLanguage: RecipeLanguage;
  unitSystem: UnitSystem;
  defaultServings: number;
  katoriMl: number;
  storeTranscriptHistory: boolean;
  reducedMotion: boolean;
  updatedAt?: string;
}

export type ImageAuthenticityType = 'uploaded' | 'licensed_photograph' | 'ai_generated';

export type CulinaryImageCategory =
  | 'intergenerational_kitchen'
  | 'handwritten_archive'
  | 'cooking_process'
  | 'curries_and_gravies'
  | 'rice_and_biryani'
  | 'flatbreads_and_chulha'
  | 'ingredients_and_spices'
  | 'household_measures';

export type CulinaryImageKey =
  | 'uploaded_intergenerational_kitchen'
  | 'uploaded_dadi_ladle_pot'
  | 'uploaded_dadi_sunlit_pot'
  | 'uploaded_three_gen_measuring'
  | 'uploaded_three_gen_belan'
  | 'uploaded_cookbook_mutton_notes'
  | 'uploaded_chulha_roti'
  | 'uploaded_biryani_journal'
  | 'uploaded_chicken_masala_kadai'
  | 'uploaded_devanagari_masala'
  | 'hero_dadi_kitchen'
  | 'indian_household_measures'
  | 'recording_family_recipe'
  | 'dish_dal_tadka'
  | 'indian_spices_ingredients'
  | 'dish_paneer_masala';

export type AppPage =
  | 'home'
  | 'record'
  | 'transcript'
  | 'result'
  | 'detail'
  | 'library'
  | 'settings';
