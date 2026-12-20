# AI Recipe Image Generation Architecture & Policy

## 1. Provider, Model & Free-Tier Constraint

- **Selected Image Model**: `gemini-3.1-flash-lite-image` via `@google/genai` Interactions API (`ai.interactions.create` with `response_format: { type: "image", aspect_ratio: "4:3" }` and `store: false`), with optional upgrade support for `gemini-nano-banana-3` and `gemini-3-pro-image`.
- **Environment Limitation**: In Google AI Studio / Gemini API, **all runtime Gemini image-generation models (`gemini-3.1-flash-lite-image`, `gemini-nano-banana-3`, `gemini-3-pro-image`) require a billing-enabled (paid) Gemini API key**. Free-tier keys only support text extraction (`gemini-4-hydrogen`, `gemini-3.5-flash-lite`) and audio transcription (`gemini-3.5-transcribe`).
- **Strict Approval Gate**: Because billing was **declined** (`ENABLE_PAID_IMAGE_GENERATION="false"` by default), ANDAAZ SE intentionally disables runtime paid image calls until a user explicitly provides a billing-enabled `GEMINI_API_KEY` and sets `ENABLE_PAID_IMAGE_GENERATION="true"`.
- **Permitted Alternatives if Staying on Free Tier**:
  1. Connect a billing-enabled Gemini API key and set `ENABLE_PAID_IMAGE_GENERATION="true"` to activate live `gemini-3.1-flash-lite-image` dish photography immediately.
  2. Wire an approved self-hosted or free-quota image inference provider behind `server/src/services/recipeImageService.ts` (`invokeImageProvider`), keeping all secrets strictly server-side.
  3. Use ANDAAZ SE's built-in **Curated Kitchen Reference** photography paired with the dynamically constructed dish-specific **Photography Prompt** (explicitly labeled as a curated reference, never falsely labeled as AI-generated).

## 2. Backend Integration & Isolation

- **Service Separation**: Image generation lives in `server/src/services/recipeImageService.ts`, completely independent from `server/src/services/recipeExtractionService.ts`. If image generation is unavailable, rate-limited, or fails, recipe extraction, measurements, and saving remain 100% intact.
- **Endpoint**: `POST /api/recipes/image` (protected by `aiRateLimiter` at 24 req/min and Zod validation via `generateRecipeImageRequestSchema`).
- **Response Validation**:
  - Verifies MIME type (`image/png`, `image/jpeg`, `image/webp`).
  - Validates magic bytes (`PNG`, `JPEG`, `RIFF/WEBP`).
  - Enforces a `1.5 MB` server limit and `350 KB` Firestore single-document cap on `/recipeImages/{imageId}`.
- **Timeout & Error Handling**: Enforces a `25s` timeout (`504 TIMEOUT`), maps `429 RESOURCE_EXHAUSTED` to `QUOTA_EXHAUSTED`, maps invalid payloads to `502 INVALID_IMAGE_RESPONSE`, and returns `503 PAID_KEY_REQUIRED` when billing approval is not enabled.

## 3. 9-Part DSLR Prompt Intelligence & Visual Honesty

`src/domain/recipeImagePrompt.ts` builds prompts deterministically from validated recipe data (without ever forwarding raw transcripts or user identity):
1. **Exact dish identity** (`title` or user-confirmed dish name).
2. **Regional cuisine identity** (e.g., Chhattisgarhi, Punjabi, South Indian domestic styles rather than generic restaurant North Indian gravy).
3. **Ingredients & cooking method** strictly limited to extracted ingredients and preparation states.
4. **Texture & appearance** (natural oil separation, uneven hand-rolled shapes, realistic tawa-roasted spots, modest light warmth—never heavy fake steam).
5. **Plating & cookware** (`iron kadai`, `steel katori`, `brass-rimmed handi`, `steel thali` matching the dish).
6. **Dynamic camera angle & lens**: `overhead` (50mm f/4) for flatbreads/thalis, `45-degree` (50mm f/2.8) for curries/dal/pulao, `eye-level` (85mm f/2.8) for layered biryani/stacked items, and `close-up` (85mm f/3.2) for chutneys/dry roasts.
7. **Natural kitchen window lighting** with realistic shadow falloff and accurate white balance.
8. **Photographic realism cues** (subtle organic sensor grain, candid homemade imperfections).
9. **Strict negative exclusions** banning plastic textures, artificial gloss, oversaturation, duplicated/floating ingredients, CGI/3D look, and text/watermarks.

- Rejects ambiguous dish titles (`Untitled`, `Unknown`, `[inaudible]`) or missing ingredient lists (`status: "ambiguous"`).
- Computes a deterministic 16-char `recipeFingerprint` (`computeRecipeVisualFingerprint`) to deduplicate requests across identical recipe versions and caps explicit regenerations at `3` per recipe every 15 minutes (`REGENERATION_LIMIT_REACHED`).

