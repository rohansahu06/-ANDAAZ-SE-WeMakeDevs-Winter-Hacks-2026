import { z } from 'zod';

function stripControlChars(value: string): string {
  // Remove non-printable ASCII control chars while preserving \t, \n, \r and all Unicode scripts (Devanagari, etc.)
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

function stripPromptLineBreaks(value: string): string {
  return stripControlChars(value).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
}

const cleanText = (minLen: number, maxLen: number, msg?: string) =>
  z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().min(minLen, msg).max(maxLen));

const cleanPromptLine = (minLen: number, maxLen: number) =>
  z
    .string()
    .transform(stripPromptLineBreaks)
    .pipe(z.string().min(minLen).max(maxLen));

export const recipeLanguageSchema = z.enum(['hinglish', 'hi', 'en', 'auto']);

export const transcribeBodySchema = z
  .object({
    language: recipeLanguageSchema.default('hinglish'),
    durationSeconds: z.coerce.number().min(0).max(1800).default(0),
  })
  .strict();

const MAX_INGREDIENT_QUANTITY = 100_000;

export const confirmedIngredientOverrideSchema = z
  .object({
    spokenName: cleanText(1, 120),
    name: cleanText(1, 120),
    quantity: z.number().finite().positive().max(MAX_INGREDIENT_QUANTITY).nullable(),
    unit: cleanText(1, 40),
    userNote: z.string().transform(stripControlChars).pipe(z.string().max(240)).optional().default(''),
  })
  .strict();

export const extractRecipeRequestSchema = z
  .object({
    transcript: cleanText(5, 20000, 'Transcript must be at least 5 characters.'),
    originalTranscript: z
      .string()
      .transform(stripControlChars)
      .pipe(z.string().max(20000))
      .optional(),
    language: recipeLanguageSchema.default('hinglish'),
    katoriMl: z.number().min(60).max(400).optional().default(150),
    defaultServings: z.number().int().min(1).max(24).optional().default(4),
    confirmedOverrides: z.array(confirmedIngredientOverrideSchema).max(60).optional().default([]),
  })
  .strict();

export const rawAiIngredientSchema = z.object({
  name: cleanText(1, 120),
  spokenName: cleanText(1, 120),
  quantity: z.number().finite().positive().max(MAX_INGREDIENT_QUANTITY).nullable(),
  unit: cleanText(1, 40),
  originalExpression: cleanText(1, 200),
  preparationState: z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().max(80))
    .default('unspecified'),
  explicitlySpoken: z.boolean().default(false),
});

export const rawAiStepSchema = z.object({
  stepNumber: z.number().int().min(1).max(50),
  instruction: cleanText(1, 600),
  durationMinutes: z.number().min(0).max(720).nullable().default(null),
  heatLevel: z.enum(['low', 'medium', 'high', 'simmer', 'unspecified']).default('unspecified'),
  tip: z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().max(240))
    .nullable()
    .default(null),
});

export const rawAiExtractionSchema = z.object({
  title: cleanText(1, 160),
  description: z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().max(400))
    .optional()
    .default(''),
  cuisine: z
    .string()
    .transform(stripControlChars)
    .pipe(z.string().max(80))
    .default('Indian Home Cooking'),
  servings: z.number().int().min(1).max(100).default(4),
  prepTimeMinutes: z.number().min(0).max(1440).default(10),
  cookTimeMinutes: z.number().min(0).max(1440).default(20),
  ingredients: z.array(rawAiIngredientSchema).min(1).max(60),
  steps: z.array(rawAiStepSchema).min(1).max(50),
  aiSuggestions: z
    .array(z.string().transform(stripControlChars).pipe(z.string().max(300)))
    .max(20)
    .default([]),
  uncertainties: z
    .array(z.string().transform(stripControlChars).pipe(z.string().max(300)))
    .max(30)
    .default([]),
});

export type RawAiExtraction = z.infer<typeof rawAiExtractionSchema>;

export const imageIngredientInputSchema = z
  .object({
    name: cleanPromptLine(1, 120),
    spokenName: cleanPromptLine(0, 120).optional().default(''),
    preparationState: cleanPromptLine(0, 80).optional().default('unspecified'),
    userNote: cleanPromptLine(0, 240).optional().default(''),
  })
  .strict();

export const imageStepInputSchema = z
  .object({
    instruction: cleanPromptLine(1, 600),
    heatLevel: z.enum(['low', 'medium', 'high', 'simmer', 'unspecified']).optional().default('unspecified'),
  })
  .strict();

export const generateRecipeImageRequestSchema = z
  .object({
    recipeId: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/, 'Invalid recipe ID format.'),
    title: cleanPromptLine(1, 160),
    cuisine: cleanPromptLine(0, 80).optional().default('Indian Home Cooking'),
    confirmedDishName: cleanPromptLine(0, 160).optional(),
    cameraAngle: z.enum(['45-degree', 'overhead', 'close-up', 'eye-level']).optional(),
    expectedAngle: z.string().max(80).optional(),
    ingredients: z.array(imageIngredientInputSchema).max(60),
    steps: z.array(imageStepInputSchema).max(50).optional().default([]),
    uncertainties: z.array(cleanPromptLine(0, 300)).max(30).optional().default([]),
    forceRegenerate: z.boolean().optional().default(false),
  })
  .strict();

export type GenerateRecipeImageRequest = z.infer<typeof generateRecipeImageRequestSchema>;
