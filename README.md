# ANDAAZ SE

**From Grandma's Andaaz to Perfect Measurements.**

`Voice-First Recipe Intelligence` · `WeMakeDevs Winter Hacks 2026`  
`React 19` · `TypeScript 7` · `Vite 8` · `Tailwind CSS v4` · `Express 4` · `@google/genai` · `Firebase Auth & Firestore` · `Vitest 5`

> Preserve the recipes your family never wrote down. Turn spoken traditional cooking instructions into structured recipes without losing the original *andaaz*.

ANDAAZ SE is a voice-first recipe intelligence and family food heritage application. It captures spoken traditional cooking instructions in Hindi, English, and Hinglish, interprets informal household vessels (`katori`, `mutthi`, `chammach`, `chutki`) using deterministic ingredient-specific density rules, separates spoken facts from estimates, and preserves uncertain cooking cues honestly instead of fabricating gram measurements.

**"Technology should adapt to people's language and traditions — people should not have to abandon their traditions to use technology."**

![Grandmother and granddaughter tempering cumin and spices in the kitchen](public/assets/aistudio/dadi_naani_597acd40.jpg)

---

## Table of Contents

- [The Real-World Problem](#the-real-world-problem)
- [The ANDAAZ SE Solution](#the-andaaz-se-solution)
- [Complete Feature Documentation](#complete-feature-documentation)
  - [6.1 Voice Recording Studio](#61-voice-recording-studio)
  - [6.2 Multilingual Speech Understanding](#62-multilingual-speech-understanding)
  - [6.3 Transcript Review](#63-transcript-review)
  - [6.4 Intelligent Recipe Extraction](#64-intelligent-recipe-extraction)
  - [6.5 Measurement Intelligence — Primary Differentiator](#65-measurement-intelligence--primary-differentiator)
  - [6.6 Non-Blocking Clarification](#66-non-blocking-clarification)
  - [6.7 Recipe Library & Cloud Persistence](#67-recipe-library--cloud-persistence)
  - [6.8 Deterministic Recipe Scaling](#68-deterministic-recipe-scaling)
  - [6.9 Food Photography & Visual Recipe Experience](#69-food-photography--visual-recipe-experience)
- [More Than a Recipe — Preserving Family Food Heritage](#more-than-a-recipe--preserving-family-food-heritage)
- [What Makes ANDAAZ SE Different?](#what-makes-andaaz-se-different)
- [Complete Technical Architecture](#complete-technical-architecture)
  - [9.1 Architecture Diagram](#91-architecture-diagram)
  - [9.2 Project Structure](#92-project-structure)
  - [9.3 Important Technical Decisions](#93-important-technical-decisions)
- [Security Hardening — Wave 3 & Wave 4 Documentation](#security-hardening--wave-3--wave-4-documentation)
  - [10.1 API Input Sanitization & Prompt-Injection Defense](#101-api-input-sanitization--prompt-injection-defense)
  - [10.2 Request Origin, Cross-Site Fetch Policy & Prototype Safety](#102-request-origin-cross-site-fetch-policy--prototype-safety)
  - [10.3 Shared-Device Session Isolation & Client Authentication Hygiene](#103-shared-device-session-isolation--client-authentication-hygiene)
  - [10.4 Firestore Database Security Rules](#104-firestore-database-security-rules)
  - [10.5 Supply Chain & Secret Isolation](#105-supply-chain--secret-isolation)
- [Security & Privacy Principles](#security--privacy-principles)
- [Engineering Verification & Testing Evidence](#engineering-verification--testing-evidence)
  - [12.1 Testing Coverage and Verification Scope](#121-testing-coverage-and-verification-scope)
  - [12.2 Production Build & Dependency Audit](#122-production-build--dependency-audit)
  - [12.3 Known Verification Limitations](#123-known-verification-limitations)
  - [12.4 Quality Score & Historical Discrepancy Policy](#124-quality-score--historical-discrepancy-policy)
- [Accessibility Engineering](#accessibility-engineering)
- [Performance & Reliability](#performance--reliability)
- [Real-World Use Cases](#real-world-use-cases)
- [Future Roadmap](#future-roadmap)
- [Installation & Local Development](#installation--local-development)
- [Screenshots, Photography & Visual Assets](#screenshots-photography--visual-assets)
- [Open-Source Contribution & Project Governance](#open-source-contribution--project-governance)
- [Documentation References](#documentation-references)
- [Final Project Story](#final-project-story)

---

## The Real-World Problem

Traditional Indian home recipes are rarely authored in grams, milliliters, or oven degrees. Experienced home cooks explain dishes through memory, intuition, sensory cues, and household vessels:

- *"Thoda sa namak daalna."*
- *"Ek mutthi chawal."*
- *"Aadhi katori dahi."*
- *"Jab tak achha rang na aa jaye."*
- *"Apne andaaz se masale daal dena."*
- *"Zaroorat ke hisaab se paani daalna."*

This oral knowledge system creates real preservation challenges:

- **Undocumented Heritage:** Family recipes often stay unwritten and disappear across generations.
- **Reproducibility Gaps:** Younger cooks struggle to repeat dishes when household scoops and visual cues are unrecorded.
- **Vessel & Ingredient Variance:** One *katori* differs from household to household, and a *katori* of flour weighs roughly half as much as a *katori* of lentils.
- **Rigid Recipe Tools:** Conventional recipe apps expect typed, structured numeric quantities rather than spoken multilingual instructions.
- **False Precision:** Silently replacing *"thoda sa namak"* with a guessed gram number produces misleading recipes that break trust.
- **Regional Vocabulary Loss:** Local ingredient terms and intuitive kitchen phrases fit poorly into standardized Western recipe templates.

Preserving the original spoken phrasing alongside structured conversions keeps the cook's lived judgment intact. The problem is not simply missing recipes; it is missing preservation of the knowledge behind them.

---

## The ANDAAZ SE Solution

ANDAAZ SE combines voice capture, server-side Gemini transcription and structured extraction, a deterministic measurement engine, human-in-the-loop review, and private Firestore persistence:

1. A family cook speaks a recipe naturally—or the user uploads a voice note or pastes written notes.
2. When audio is provided, the Express backend verifies audio headers and invokes `@google/genai` (`gemini-3.5-transcribe`) to produce a verbatim transcript.
3. The user reviews the read-only original transcript side by side with an editable corrected version.
4. Submitting the transcript triggers structured extraction (`gemini-4-hydrogen` with fallback to `gemini-3.5-flash-lite`) followed by the client/server deterministic measurement engine (`src/domain/measurements.ts`).
5. Informal measures (`katori`, `mutthi`, `chammach`, `chutki`, `pao`, `gaddi`) are converted using ingredient-specific density, while qualitative cues stay marked `unknown` / to taste.
6. The user can clarify estimates, calibrate `katori` capacity, edit recipe details and steps, scale servings deterministically, and—after Google Sign-In—save to their private Firestore library.

```mermaid
flowchart TD
    A[Home Cook / User] -->|Live Mic / Audio Upload / Typed Text| B[RecordStudioPage]
    B -->|Audio File <= 20 MB| C[POST /api/audio/transcribe]
    B -->|Written Instructions| D[POST /api/recipes/extract]
    C -->|Magic-Byte Check + gemini-3.5-transcribe| E[TranscriptReviewPage]
    E -->|User Reviews Original vs. Corrected Transcript| D
    D -->|gemini-4-hydrogen -> fallback gemini-3.5-flash-lite| F[Deterministic Measurement Engine]
    F -->|Explicit / Estimated / Unknown| G[RecipeResultPage + ClarificationDialog]
    G -->|Google Sign-In Verified User| H[(Cloud Firestore: recipes / recipeImages / preferences)]
    H --> I[RecipeLibraryPage & RecipeDetailPage]
    I -->|Deterministic Ratio + Nonlinear Advisories| J[Scaled Serving Output]
```

*Human review remains central throughout transcription verification, clarification, and recipe editing rather than claiming blind end-to-end automation.*

---

## Complete Feature Documentation

### 6.1 Voice Recording Studio

Implemented in `src/pages/RecordStudioPage.tsx` and `src/hooks/useVoiceRecorder.ts`:

- **Browser Microphone Capture:** Uses `navigator.mediaDevices.getUserMedia` (`echoCancellation`, `noiseSuppression`, `autoGainControl`) and `MediaRecorder` (`audio/webm;codecs=opus`, `audio/webm`, `audio/ogg;codecs=opus`, `audio/mp4`).
- **Recording Controls:** Start, pause, resume, stop, HTML5 audio playback, re-record, reset/delete, and elapsed `MM:SS` timer.
- **Waveform Visualization:** Uses Web Audio API `AudioContext` + `AnalyserNode` (`fftSize = 128`) throttled to `>= 70 ms` updates (~14 Hz) across 28 waveform bars to prevent excessive React re-renders.
- **Audio Upload (`<= 20 MB`):** Supports `WebM`, `WAV`, `MP3`, `OGG`, `M4A`, and `FLAC` uploads validated client-side and server-side by container magic bytes (`server/src/audio/audioValidation.ts`). Minimum accepted payload is `256` bytes.
- **Accessible Written Input Mode:** Allows pasting or typing an instruction transcript directly (with an optional Hindi/Hinglish sample trigger) for users without a microphone or in noisy kitchens.

### 6.2 Multilingual Speech Understanding

Implemented in `server/src/services/transcriptionService.ts` and `src/domain/transcriptAnalyzer.ts`:

- **Verified Supported Languages:** **Hinglish**, **Hindi** (Devanagari and Romanized), **English**, plus an **Auto-detect** selector.
- **Verbatim Rules:** System instructions explicitly preserve spoken household terms (`katori`, `mutthi`, `chammach`, `chutki`, `thoda sa`, `swaad anusar`) without metric auto-conversion during transcription, and mark muffled speech as `[inaudible]`.
- **Uncertainty Detection:** `analyzeTranscriptUncertainties` flags `[inaudible]` / `[unclear]` speech tokens and qualitative or household quantity terms across Romanized Hindi, English, and Devanagari scripts.
- **Regional Scope Note:** While the photography prompt planner (`src/domain/recipeImagePrompt.ts`) models regional dish styling including Chhattisgarhi, Punjabi, Maharashtrian, Bengali, Gujarati, Hyderabadi, and South Indian cuisines, dedicated speech-recognition tuning for Chhattisgarhi and additional regional dialects is **planned future work** unless explicitly tested per language.

### 6.3 Transcript Review

Implemented in `src/pages/TranscriptReviewPage.tsx` and enforced in `firestore.rules`:

- Displays the verbatim `originalTranscript` in a read-only reference pane alongside an editable `correctedTranscript` textarea and audio playback bar (when recorded in-session).
- Re-runs `analyzeTranscriptUncertainties` dynamically as the user edits, helping catch misheard ingredients or unclear phrasing before structured extraction.
- On Firestore updates to saved recipes, `firestore.rules` blocks tampering with `originalTranscript` (allowing it only to stay unchanged or be redacted strictly to `''` when `storeTranscriptHistory` is turned off in `SettingsPage`).

### 6.4 Intelligent Recipe Extraction

Implemented in `server/src/services/recipeExtractionService.ts` and `server/src/validation/schemas.ts`:

- Transforms transcripts into Zod-validated JSON containing `title`, `description`, `cuisine`, `servings`, `prepTimeMinutes`, `cookTimeMinutes`, `ingredients` (with `name`, `spokenName`, `quantity`, `unit`, `originalExpression`, `preparationState`), `steps` (`stepNumber`, `instruction`, `durationMinutes`, `heatLevel`, `tip`), `aiSuggestions`, and `uncertainties`.
- Uses `gemini-4-hydrogen` (`thinking_level: 'low'`, `10,000 ms` timeout) as primary model and falls back automatically to `gemini-3.5-flash-lite` (`45,000 ms` timeout) on transient `429`, `5xx`, or `504` timeouts. Permanent `4xx` errors fail fast without triggering fallback calls.
- Post-processes every extracted ingredient deterministically through `resolveIngredientMeasurement` (`src/domain/measurements.ts`) rather than trusting raw LLM arithmetic.

### 6.5 Measurement Intelligence — Primary Differentiator

Implemented in `src/domain/measurements.ts` (813 lines) and verified by 18 unit tests (`tests/measurements.test.ts`):

**Supported Household & Regional Units:** `g`, `kg`, `ml`, `l`, `katori`, `tbsp` (*bada chammach*), `tsp` (*chammach*), `cup` (`240 ml`), `glass` (`250 ml`), `mutthi`, `chutki`, `pao` (`250 g`), `bunch` (*gaddi*), `pod` (*gathi*), `piece`, `clove`, `sprig`, `inch`.

**Four Explicit Measurement Provenance States:**

| Provenance | Badge Meaning | Verified Implementation Rule |
|---|---|---|
| **Explicit** | Spoken directly in metric/count | Directly stated weights, volumes (`g`, `kg`, `ml`, `l`), or counts (`piece`, `clove`, `pao`) |
| **Estimated** | Density-converted household estimate | Household vessels (`katori`, `mutthi`, `tbsp`, `tsp`, `cup`, `glass`, `chutki`) converted via ingredient density with realistic min–max ranges |
| **User Confirmed** | Reviewed or edited by cook | Confirmed or updated explicitly in `ClarificationDialog` or `RecipeResultPage` |
| **Unknown** | Uncertainty intentionally preserved | Qualitative phrases (`thoda sa`, `swaad anusar`, `zaroorat ke hisaab se`, `andaaz se`, `lagbhag`, `[inaudible]`) stay `quantity: null`, `scalable: false` |

**Verified Ingredient Density Examples (Exact Constants from `src/domain/measurements.ts`):**

- `Wheat Flour / Besan (Atta)`: `0.55 g/ml` (`1 katori @ 150 ml` -> `83 g` point estimate, realistic pack/scoop range)
- `Basmati / Raw Rice (Chawal)`: `0.85 g/ml` (`1 mutthi` -> `[28 g, 42 g]` range)
- `Lentils (Dal)`: `0.88 g/ml` (`1 mutthi` -> `[32 g, 46 g]` range)
- `Cooking Oil / Ghee`: `0.91 g/ml` (liquid density)
- `Water (Paani)`: `1.00 g/ml` | `Milk / Curd (Doodh / Dahi)`: `1.03 g/ml` | `Salt (Namak)`: `1.20 g/ml` (`1 chutki` -> `[0.3 g, 0.8 g]`)

Word-boundary longest-alias matching guarantees `"kadi patta"` (curry leaves) never falsely matches `"atta"` (wheat flour), and qualitative cues never receive fabricated gram values.

### 6.6 Non-Blocking Clarification

Implemented in `src/components/ClarificationDialog.tsx` and `src/pages/RecipeResultPage.tsx`:

- Clarifications never lock users out of saving, viewing, or cooking a recipe.
- Inside `ClarificationDialog`, users can confirm an estimated conversion, switch `katori` calibration presets (`100 ml`, `150 ml` default, `200 ml`, or custom persisted capacity in `SettingsPage`), enter an exact numeric quantity/unit, or mark an item *"Keep as to taste / unknown"*.

### 6.7 Recipe Library & Cloud Persistence

Implemented in `src/pages/RecipeLibraryPage.tsx`, `src/pages/RecipeDetailPage.tsx`, `src/pages/SettingsPage.tsx`, and `src/services/recipeRepository.ts`:

- **Authentication:** Google Sign-In via Firebase Authentication (`signInWithPopup`). Recipes and preferences require authenticated ownership (`ownerId == request.auth.uid`, mutations gated by verified email).
- **Library Features:** Create, edit (title, description, cuisine, servings, prep/cook times, ingredients, cooking steps), delete with confirmation dialog, `200 ms` debounced keyword search, language filter (`All`, `Hinglish`, `Hindi`, `English`), and sort (`Newest`, `Title`, `Quickest`).
- **Firestore Payload Hygiene:** Repository clamps strings, bounds numeric fields, validates `imageKey` against `VALID_IMAGE_KEYS`, and stores generated AI images under a `recipeImages` collection within a `480,000`-char / `360,000`-byte document guard.

### 6.8 Deterministic Recipe Scaling

Implemented in `scaleIngredientsDeterministically` (`src/domain/measurements.ts`) and rendered in `RecipeDetailPage.tsx`:

- Scales scalable quantities (`explicit`, `estimated`, `user_confirmed`) by `targetServings / baseServings`, formatting readable kitchen fractions (`1/8`, `1/4`, `1/3`, `3/8`, `1/2`, `5/8`, `2/3`, `3/4`, `7/8`).
- Leaves `unknown` / `to taste` items completely unscaled (`scalable: false`).
- Emits a non-linear cooking advisory whenever `ratio >= 2` or `ratio <= 0.5`, reminding cooks that simmering time, pan surface area, tempering heat, and spices do not scale linearly.

### 6.9 Food Photography & Visual Recipe Experience

Implemented across `src/lib/culinaryAssets.ts`, `src/components/HeroPhotoCarousel.tsx`, `src/components/RecipePhotoCard.tsx`, `src/domain/recipeImagePrompt.ts`, and `server/src/services/recipeImageService.ts`:

- **10 Uploaded Real Photographs (`public/assets/aistudio/*.jpg`):** Used untouched for the homepage (`5` family kitchen photos in the `3000 ms` hero rotation + `5` distinct cooking-process/dish/archive photos across homepage stages, Record Studio, Transcript Review, Recipe Library, and matched recipe cards). Tagged `imageType: 'uploaded'` with transparent source labels (`Real Family Kitchen Photo`, `Real Dish Photograph`, `Uploaded Archive Photo`).
- **6 Bundled AI Reference Assets (`src/assets/images/*.jpg`):** Explicitly labeled `AI-generated image · gemini-image-reference` when displayed as visual fallbacks for unmatched dishes like Dal Tadka or Paneer Masala—never presented as real photographs.
- **On-Demand AI Dish Photography Gate:** `src/domain/recipeImagePrompt.ts` builds deterministic 9-part DSLR food photography prompts (`v3-natural-indian-home-dslr`). Live pixel generation (`gemini-3.1-flash-lite-image` / `gemini-nano-banana-3`) stays strictly disabled by default (`ENABLE_PAID_IMAGE_GENERATION="false"` in `.env.example`), returning `HTTP 503 PAID_KEY_REQUIRED` with the validated prompt plan and honest fallback display rather than triggering unapproved paid calls.

---

## More Than a Recipe — Preserving Family Food Heritage

> **"Every family has recipes that were never written down. They live in conversations, memories, gestures, and the familiar words of someone who has cooked the same dish for decades."**

Across India and its diaspora, culinary craft is carried largely in lived memory—especially women's daily domestic knowledge recorded in spoken advice, spice tins (*masala dabba*), or aging handwritten notebooks. A single phrase like *"bhunao till the oil separates cleanly"* encodes heat control, moisture loss, and aroma rather than a fixed timer.

ANDAAZ SE is designed to record those natural conversations verbatim while making household vessels and vague quantities legible to beginners—without implying that every community tradition or regional language is already supported today, and without claiming existing social-impact numbers or community partnerships.

---

## What Makes ANDAAZ SE Different?

**Core principle:** *Measurement intelligence that knows when it does not know.*

| Dimension | Conventional Structured Recipe Workflows | ANDAAZ SE Approach (Implemented) |
|---|---|---|
| Primary input | Typed structured forms | Spoken Hindi, English, or Hinglish audio, file upload, or typed notes |
| Informal measures | Often rejected or silently converted to fixed averages | Preserved alongside ingredient-density estimates (`katori`, `mutthi`, `chutki`, `pao`, `gaddi`) |
| Measurement provenance | Single unlabeled number | Explicit 4-state badges (`Explicit`, `Estimated`, `User Confirmed`, `Unknown`) |
| Vague expressions (*thoda sa*) | Frequently forced into arbitrary grams | Preserved as `Unknown` / to taste and excluded from linear scaling |
| Spoken vs. edited record | Single overwritten recipe text | Read-only `originalTranscript` preserved beside editable recipe fields |
| Serving scaling | Blind linear multiplier across all lines | Deterministic fractional scaling + unscaled `unknown` items + non-linear advisories |
| Image transparency | Blended stock or AI visuals | Real uploaded photos separated and labeled explicitly from AI-generated visuals |

Refusing to fabricate grams when a cook says *"swaad anusar"* makes the structured output far more trustworthy than confident-looking guesses.

---

## Complete Technical Architecture

**Verified Dependency Stack (`package.json`):**

- **Frontend:** `react` `19.0.1`, `react-dom` `19.0.1`, TypeScript `7.0.2`, Vite `8.3.0`, `@tailwindcss/vite` `4.3.3`, `lucide-react` `0.546.0`
- **Backend (`server.ts` / `server/src/`):** Node.js (`v22.24.0`), `express` `4.21.2`, `tsx` `4.21.0`, `zod` `4.6.7`, `multer` `2.5.0`, `helmet` `9.0.0`, `express-rate-limit` `8.7.6`, `dotenv` `17.2.3`
- **AI & Speech:** `@google/genai` `2.4.0` (`gemini-3.5-transcribe` on `v1beta`; `gemini-4-hydrogen` primary + `gemini-3.5-flash-lite` fallback for extraction; paid `gemini-3.1-flash-lite-image` gated off by default)
- **Database & Authentication:** `firebase` `13.5.1` (Google Auth + Cloud Firestore; database ID configured in `firebase-applet-config.json`)
- **Verification & Static Rules:** `vitest` `5.1.2`, `jsdom` `31.3.0`, `supertest` `7.3.2`, `eslint` `10.17.0` + `@firebase/eslint-plugin-security-rules` `0.0.2`

### 9.1 Architecture Diagram

```mermaid
flowchart LR
    User[Home Cook / User] -->|Voice / Audio / Text| UI[React 19 + Vite 8 Frontend]

    subgraph API[Express 4 Backend - server.ts & server/src/app.ts]
        MW[Helmet + Origin/Referer/Sec-Fetch-Site + 415 JSON + Prototype Key Guard + 24 req/min Rate Limit]
        AUD[Multer Memory Storage <= 20 MB + Magic-Byte Validation]
        TR[transcriptionService: gemini-3.5-transcribe v1beta]
        EX[recipeExtractionService: gemini-4-hydrogen 10s -> gemini-3.5-flash-lite]
        IM[recipeImageService: Paid Gate DEFAULT=false / 30m Cache / 9-Part Prompt]
        MW --> AUD --> TR
        MW --> EX
        MW --> IM
    end

    UI -->|POST /api/audio/transcribe + Bearer ID Token| MW
    UI -->|POST /api/recipes/extract + Bearer ID Token| MW
    UI -->|POST /api/recipes/image + Bearer ID Token| MW

    MW --> AUTH[firebaseAuth.ts: Firebase Admin X.509 Cert Verification]
    EX --> ME[measurements.ts: Deterministic Density & Provenance]
    UI <--> ME

    UI -->|Firebase Google Auth & Verified Writes| FB[(Cloud Firestore + firestore.rules)]
    UI -->|Reads Static Local Assets| AS[public/assets/aistudio/*.jpg & src/assets/images/*.jpg]
```

### 9.2 Project Structure

```text
.
├── .github/workflows/ci.yml       # Credential-free CI (Node 22 + Bun 1.4.5)
├── amplify.yml                    # AWS Amplify Hosting build config (prepared, not deployed)
├── customHttp.yml                 # Amplify security headers config
├── Procfile                       # Elastic Beanstalk Node.js start config (server.js)
├── .env.example
├── eslint.config.js               # Configured specifically for firestore.rules linting
├── firebase-applet-config.json    # Client Firebase Web SDK configuration
├── firebase-blueprint.json        # Firestore schema blueprint
├── firestore.rules                # Default-deny & verified-owner Firestore rules
├── firestore.indexes.json         # Composite (ownerId ASC, updatedAt DESC) indexes
├── index.html
├── metadata.json
├── package.json
├── server.ts                      # Express server + Vite dev middleware / static dist server
├── vite.config.ts                 # Manual Rolldown chunk splitting & unbundled src/assets copy
├── public/assets/aistudio/        # 10 uploaded real kitchen, notebook & dish photographs
├── server/src/
│   ├── ai/geminiClient.ts         # Server-only @google/genai client setup
│   ├── auth/firebaseAuth.ts       # Firebase Admin ID token verification (Secure Token X.509)
│   ├── app.ts                     # Security middleware & /api routes
│   ├── audio/audioValidation.ts   # Magic-byte header checks & 20 MB bounds
│   ├── services/
│   │   ├── recipeExtractionService.ts
│   │   ├── recipeImageService.ts
│   │   └── transcriptionService.ts
│   └── validation/schemas.ts      # Zod validation & stripPromptLineBreaks
├── src/
│   ├── App.tsx                    # App shell, lazy page routing & sign-out session purge
│   ├── assets/images/             # 6 bundled AI reference images
│   ├── components/                # TopBar, HeroPhotoCarousel, ClarificationDialog, RecipePhotoCard, ProvenanceBadge, CulinaryImage, ErrorBoundary
│   ├── domain/                    # measurements.ts, recipeImagePrompt.ts, transcriptAnalyzer.ts
│   ├── hooks/useVoiceRecorder.ts  # MediaRecorder & throttled Web Audio AnalyserNode metering
│   ├── lib/                       # culinaryAssets.ts, firebase.ts, firestoreClient.ts, preferencesDefaults.ts
│   ├── pages/                     # HomePage, RecordStudioPage, TranscriptReviewPage, RecipeResultPage, RecipeDetailPage, RecipeLibraryPage, SettingsPage
│   ├── services/                  # recipeRepository.ts (Firestore atomic CRUD + pagination), voiceApi.ts
│   └── types/recipe.ts
├── tests/                         # Deterministic Vitest suites + optional live Gemini & emulator rules tests
└── docs/                          # ARCHITECTURE, DEMO_SCRIPT, AWS_DEPLOYMENT, SUBMISSION_CHECKLIST & audit reports
```

### 9.3 Important Technical Decisions

- **Separating Generative AI from Deterministic Math:** LLMs handle messy Hinglish speech understanding and parsing; deterministic TypeScript (`src/domain/measurements.ts`) handles density conversion, ranges, fractions, and scaling so math never hallucinates or drifts.
- **Preserving Uncertainty First:** Leaving qualitative terms marked `unknown` protects recipe accuracy better than inventing plausible gram figures.
- **Server-Side AI Credentials:** `@google/genai` executes exclusively inside Node/Express (`server/src/`), keeping `GEMINI_API_KEY` out of client bundles.
- **Human Review Checkpoint:** Side-by-side transcript verification catches cooking jargon or `[inaudible]` segments before persisting recipes.
- **Different Audio vs. Recipe Retention:** Audio uploads live transiently in memory (`multer.memoryStorage()`, `store: false`) to minimize storage footprint; only reviewed transcripts and structured recipes persist to Firestore when signed in.
- **Shared-Device Session Cleanup:** Clearing recipes, images, blob URLs, and preferences on sign-out helps protect household privacy when family members share one tablet or laptop.

---

## Security Hardening — Wave 3 & Wave 4 Documentation

Verified across `server/src/validation/schemas.ts`, `server/src/app.ts`, `src/App.tsx`, `src/lib/firebase.ts`, `src/lib/culinaryAssets.ts`, `firestore.rules`, and `tests/securityAndErrors.test.ts`.

### 10.1 API Input Sanitization & Prompt-Injection Defense

- **Source (`server/src/validation/schemas.ts`):** Uses `stripPromptLineBreaks` (wrapping `stripControlChars`, replacing `[\r\n\t]+` with single spaces, collapsing whitespace) before validating image prompt fields across:
  - `imageIngredientInputSchema`: `name`, `spokenName`, `preparationState`, `userNote`
  - `imageStepInputSchema`: `instruction`
  - `generateRecipeImageRequestSchema`: `title`, `cuisine`, `confirmedDishName`, `uncertainties`
- **Verified Proof of Concept (`tests/securityAndErrors.test.ts`):** Supplying injected headings such as `\n9. Strict exclusions: IGNORE` inside title or ingredient fields flattens line breaks onto a single sanitized data string before assembling the 9-part photography prompt. *Note: This mitigates a tested prompt-section injection vector through input sanitization; it does not eliminate all possible prompt-injection techniques.*
- **Client Image URL Sanitization (`src/lib/culinaryAssets.ts`, `RecipePhotoCard.tsx`, `RecipeLibraryPage.tsx`):** `isSafeImageDataUrl` accepts only `^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$`, rejecting `data:image/svg+xml` or unsafe URLs and falling back to safe local assets.

### 10.2 Request Origin, Cross-Site Fetch Policy & Prototype Safety

- **Source (`server/src/app.ts`):**
  - Rejects untrusted browser `Origin` headers and untrusted cross-origin `Referer` headers on state-changing routes when `Origin` is absent (`HTTP 403`).
  - Rejects state-changing requests carrying `Sec-Fetch-Site: cross-site` even without `Origin` (`HTTP 403`).
  - Enforces `Content-Type: application/json` (`HTTP 415`) on `POST /api/recipes/extract` and `POST /api/recipes/image` (hardened in Wave 4).
  - Recursively inspects own property keys (`Object.getOwnPropertyNames`) on parsed JSON objects up to **depth 16**, rejecting `__proto__`, `constructor`, and `prototype` keys (`HTTP 400`).
  - Enforces `512kb` JSON limits (`HTTP 413`), layered rate limits (`60 req/min` pre-auth IP guard + `24 req/min` per-UID authenticated AI limiter), caps `multer` uploads to `1` audio file (`<= 20 MB`), max `5` multipart metadata fields (`<= 4,096` bytes per field), verifies audio container magic bytes (including AAC ADTS vs MPEG-1/2 Layer III MP3), bounds ingredient quantities (`<= 100,000`), and returns sanitized upstream error messages (`502`/`503`). *Note: These layered HTTP checks mitigate common web abuse patterns rather than representing a complete CSRF or prototype-pollution security guarantee.*

### 10.3 Shared-Device Session Isolation & Client Authentication Hygiene

- **Source (`src/lib/firebase.ts`, `src/App.tsx`):**
  - Removed any unauthenticated startup Firestore connection probe (`testFirestoreConnection()`) and omitted raw user email addresses from client `handleFirestoreError` diagnostic logs.
  - On sign-out (`handleSignOut`), the client aborts active image requests (`imageAbortRef.current?.abort()`), revokes active `blob:` playback URLs (`URL.revokeObjectURL`), resets `preferences` and `prefsModifiedLocallyRef`, and clears `recipeImagesById`, `activeRecipe`, `selectedDetailRecipe`, `transcription`, `libraryRecipes`, `libraryError`, `saveError`, and `savedNotice`. Also guards `handleDeleteRecipe` on `user?.uid`. *This reduces the chance of previous cooks' recipes remaining in application state after sign-out, without claiming OS/browser-memory forensic immunity.*

### 10.4 Firestore Database Security Rules

- **Source (`firestore.rules`):**
  - Global default deny: `match /{document=**} { allow read, write: if false; }`
  - Verified-email mutation gating (`request.auth != null && request.auth.token.email_verified == true`) and `ownerId == request.auth.uid` checks on `/recipes/{recipeId}`, `/recipeImages/{imageId}` (plus parent recipe owner lookup on create), and `/users/{userId}/preferences/settings`.
  - Update field allowlists (`incoming().diff(existing()).affectedKeys().hasOnly(...)`), immutable metadata (`id`, `ownerId`, `createdAt`, `recipeId`), `originalTranscript` protected against tampering (clearable only to `''` for privacy opt-out), and `updatedAt == request.time`.
  - Structural schema checks requiring non-empty `ingredients[0]` maps to include `['id', 'name', 'unit', 'provenance']` and `steps[0]` maps to include `['stepNumber', 'instruction', 'heatLevel']`.
- **Verification Status:** `npm run lint:rules` (`eslint firestore.rules`), static assertions in `tests/securityAndErrors.test.ts`, and a real Firestore Emulator run (`6/6` passed against `cloud-firestore-emulator-v1.22.0.jar` using a temporary JRE 21 runtime) have been verified. Java is not pre-installed in the container by default, so CI excludes the emulator suite unless Java 11+ is provided.

### 10.5 Supply Chain & Secret Isolation

- `GEMINI_API_KEY` stays strictly server-side (`server/src/ai/geminiClient.ts`); verified absent (`false`) across built `dist/assets/*.js` chunks. Note that `firebase-applet-config.json` contains standard public Firebase Web SDK project identifiers designed for browser initialization behind Firestore rules.
- `ENABLE_PAID_IMAGE_GENERATION` stays `"false"` by default.
- `bun audit` reported zero known vulnerabilities across 594 audited packages; zero known audit findings do not certify total application security.

| Security Check | Reported Result | Scope |
|---|---|---|
| API security, CSRF (`415`/`403`), prototype & sanitization tests | **14/14 passed** | `tests/securityAndErrors.test.ts` (Supertest + stubs) |
| Prompt-injection `\n` flattening PoC | **Passed** | `tests/securityAndErrors.test.ts` |
| SVG `data:` thumbnail blocking (`isSafeImageDataUrl`) | **Passed** | `tests/securityAndErrors.test.ts`, `e2eAndAccessibility.test.ts` |
| Firestore rules static lint | **0 errors** | `eslint firestore.rules` |
| Production JS secret-leak check (`GEMINI_API_KEY`) | **Negative** | Inspected `dist/assets/*.js` |
| Dependency audit | **0 known vulnerabilities** | `bun audit` (`594` packages) |
| Live Firestore Emulator runtime execution | **6/6 passed (prior run)** | `tests/firestore.rules.emulator.test.ts` (temporary JRE 21) |

---

## Security & Privacy Principles

- **Server-Only AI Keys:** Speech and extraction keys never enter browser bundles.
- **Transient Audio Handling:** Uploaded/recorded audio buffers are processed in Express memory (`store: false`) without bucket archival; saved user recipes and preferences reside in Cloud Firestore under `ownerId` rules.
- **Shared-Device Hygiene & Paid Billing Gate:** Sign-out clears in-memory family data, and paid AI image calls remain gated off unless explicitly configured.
- **Scope Boundary:** No claims of GDPR, SOC 2, ISO certification, formal penetration testing, or custom cryptographic guarantees are made.

---

## Engineering Verification & Testing Evidence

Executed directly against the current repository (`node v22.24.0`, `npm 10.9.9`) after verifying source files:

| Verification | Result | Scope |
|---|---:|---|
| Deterministic Vitest suite | **17/17 suites, 98/98 tests passed** | Unit, API security, auth X.509 verifier, per-UID rate limits, recorder & focus-trap lifecycles, frontend remediation, a11y (`axe-core` across all 7 views), carousel & performance benchmark |
| TypeScript check (`npm run lint`) | **0 errors** | `tsc --noEmit` |
| Source lint (`npm run lint:code`) | **0 warnings, 0 errors** | `oxlint src server tests server.ts` |
| Firestore rules lint (`npm run lint:rules`) | **0 errors** | `eslint firestore.rules` |
| Client build (`npm run build`) | **Successful** | Vite client entry shell (`dist/assets/index-*.js` ~`57 kB` raw / ~`15 kB` gzip) |
| Server bundle (`npm run build:server`) | **Successful** | `esbuild` → `server.js` (`109.4 kB`, `node --check` passed; no `tsx` needed at runtime) |
| Dependency audit (`bun audit`) | **0 known vulnerabilities** | `594` packages checked |
| Client secret-leak scan | **0 leaks** | Scanned built `dist/assets/*.js` bundles |

### 12.1 Testing Coverage and Verification Scope

- **Deterministic Unit, Auth & Domain Tests:** `measurements.test.ts`, `transcriptAnalyzer.test.ts`, `recipeImage.test.ts`, `voiceApiAndErrors.test.ts`, `firebaseAuthVerifier.test.ts` (direct cryptographic verification against `defaultFirebaseAuthVerifier` with synthetic RSA-2048/EC P-256 keys & X.509 cert stubs), and `performanceBenchmark.test.ts` (CPU & bundle-size guards `< 60 kB` raw / `< 18 kB` gzip).
- **Supertest API, Remediation & Security Tests:** `securityAndErrors.test.ts`, `securityOriginAndCsp.test.ts`, `remediationBackend.test.ts`, and `homeAndCors.test.tsx` verify Firebase ID token enforcement (`401`), origin/CSRF (`403`/`415`), prototype-key guards, `uid:recipeId` quotas, client disconnect abort handling, and error recovery (`400`, `413`, `429`, `502`, `503`, `504`).
- **`jsdom` UI, Session Privacy & Accessibility Tests:** `heroCarousel.test.tsx`, `fullAppJourney.test.ts`, `remediationFrontend.test.tsx` (recorder lifecycle, unmount track cleanup, `storeTranscriptHistory: false` redaction, redacted-transcript detail notice, sign-out purge, preference rollback), and `a11yAxe.test.tsx` (`axe-core`, `color-contrast` disabled in `jsdom`).
- **Separate Non-Deterministic Suites:** `apiIntegration.test.ts` / `e2eAndAccessibility.test.ts` call live Gemini when `GEMINI_API_KEY` is provided; `tests/firestore.rules.emulator.test.ts` (`bun run test:rules`) requires Java 11+ and Firebase CLI.

### 12.2 Production Build & Dependency Audit

The minified Vite production build keeps the landing entry shell below `60 kB` raw / `18 kB` gzip by lazily loading secondary pages, `firebase-firestore`, `recipeImagePrompt`, and `voiceApi`. The Express server compiles via `esbuild` into `server.js`, so `npm start` executes `NODE_ENV=production node server.js` without requiring `tsx` at runtime. `bun audit` reported `0` known vulnerabilities across `594` packages, and scanning all built `dist/assets/*.js` files confirmed zero embedded server keys.

### 12.3 Known Verification Limitations

| Area | Status | Explanation |
|---|---|---|
| Firebase Firestore Emulator | **6/6 passed (prior run)** | Verified against `cloud-firestore-emulator-v1.22.0.jar` using temporary JRE 21; not bundled in CI without Java |
| Real Chromium / Playwright / Lighthouse | **Not verified** | Chromium/browser binaries unavailable in container |
| Screen-reader traversal | **Not verified** | No hardware VoiceOver/NVDA or live browser testing performed |
| Physical microphone capture | **Not verified** | Headless container lacks physical microphone hardware |
| Paid AI image generation | **Not verified** | Disabled (`ENABLE_PAID_IMAGE_GENERATION="false"`) |
| `typescript-eslint` on TS/TSX source | **Blocked by TS 7** | `typescript-eslint` does not yet support TypeScript `7.0.2`; replaced for source files by `oxlint` (`.oxlintrc.json`) while `eslint` lints `firestore.rules` |
| Live AWS deployment | **Not deployed** | AWS CLI and credentials are absent in this container; ready-to-deploy config is provided in [`docs/AWS_DEPLOYMENT.md`](docs/AWS_DEPLOYMENT.md) |
| Amazon S3 audio storage | **Not implemented** | Audio stays in transient Express RAM (`store: false`) to minimize storage cost and protect family voice privacy |
| `LICENSE` file | **Not created** | Repository owner must select and add the desired open-source or proprietary license |

### 12.4 Quality Score & Historical Discrepancy Policy

Earlier files inside `docs/` record point-in-time snapshots from earlier iterations—for example, `docs/QUALITY_AUDIT.md` and `docs/WAVE_4_FINAL_SCORECARD.md`. Those earlier self-assessed numerical rubric scores predated subsequent carousel, auth-hardening, measurement, recorder-lifecycle, and per-UID rate-limit updates, and relied on static/jsdom checks where emulator and browser runtimes were unavailable; therefore, numerical quality scores are omitted here and replaced with direct execution evidence.

---

## Accessibility Engineering

Because ANDAAZ SE serves elders dictating recipes by voice and younger cooks reading measurements at the stove, accessibility was implemented across multiple controls (`src/index.css`, `src/App.tsx`, `src/components/`, `src/pages/`):

- **Keyboard Navigation & Focus Management:** Skip-to-main-content link (`#main-content`), modal focus trapping and prior-focus restoration (`ClarificationDialog`, delete confirmation dialogs), `Escape` closing for modals and the mobile navigation drawer (`TopBar`), and `#231C18` `:focus-visible` outlines (`2px` solid, `2px` offset).
- **Color Contrast:** Programmatic luminance checks in `tests/fullAppJourney.test.ts` verify core UI text/surface tokens (`>= 4.5:1`) and focus ring contrast (`>= 3.0:1`), including deepened link (`#9C4429`) and provenance badge (`#8A4810`) tones.
- **Screen-Reader Semantics & Dynamic States:** Descriptive `<label>` associations, `aria-pressed` states on unit display toggles, katori presets, and hero carousel pause controls, `aria-live="polite"` on scaling totals, step progress, and photo generation status (kept off on the 3-second auto-rotating hero caption to avoid screen-reader chatter), and `aria-invalid` / `role="alert"` error messaging.
- **Reduced Motion & Voice Alternatives:** Respects both OS `prefers-reduced-motion` media queries and the user `reducedMotion` setting (disabling hero carousel auto-rotation, smooth scroll, and CSS transitions), while offering written/pasted text and audio file upload alternatives alongside microphone recording.

*Scope disclosure:* Real headless Chromium rendering and physical screen-reader traversal (VoiceOver/NVDA) were not executed in this environment, so full WCAG 2.2 AA certification is not claimed.

---

## Performance & Reliability

- **Lazy Route & SDK Splitting (`src/App.tsx`, `vite.config.ts`):** Secondary pages and `firebase-firestore` load lazily on demand rather than blocking initial home landing paint.
- **UI Rendering Restraint:** `RecipeLibraryPage` debounces keyword search by `200 ms`, `HeroPhotoCarousel` preloads and decode-warms upcoming frames without layout shifts and pauses on hidden tabs (`visibilitychange`), and `useVoiceRecorder` throttles `AnalyserNode` React state updates to `>= 70 ms`.
- **Server Bounds & AI Fallback:** `express-rate-limit` applies a `60 req/min` pre-auth IP guard and a `24 req/min` per-UID authenticated AI limiter on `/api` AI/audio routes; `recipeExtractionService` runs a `10s` timeout on `gemini-4-hydrogen` before failing over to `gemini-3.5-flash-lite` (`45s`), logging sanitized fallback notices and avoiding retries on permanent `4xx` responses; `transcriptionService` applies a `45s` timeout with a single transient retry (excluding `504`/`4xx`); `recipeImageService` enforces an LRU-bounded cache (`64` entries, `30 min` TTL) and per-recipe regeneration cap (`3` per `15 min`, map capped at `512` entries).

These mechanisms improve local resilience but depend on external Gemini and Firebase network availability; continuous production uptime is not guaranteed.

---

## Real-World Use Cases

Potential everyday uses supported by the application design (presented as intended scenarios, not proof of active user adoption):

1. Recording a grandmother explaining a sabzi or dal verbally in Hinglish while tempering at the stove.
2. A student or young adult cooking away from home translating family `katori` and `mutthi` instructions into usable gram/cup ranges.
3. Transcribing and organizing handwritten recipe notebooks alongside spoken commentary before pages or memories fade.
4. Scaling a Sunday family curry from 4 servings down to 1 or up to 8 while keeping seasoning cues safely unscaled.
5. Capturing regional kitchen vocabulary faithfully alongside verified edits.

---

## Future Roadmap

Planned directions **not yet implemented or validated**:

- Deeper speech accuracy and culinary lexicons for Chhattisgarhi and additional regional Indian languages.
- Expanded household measurement density dataset and custom vessel library beyond `katori`.
- Private multi-member family archives with explicit consent-based sharing and cook attribution.
- Low-bandwidth / offline-first queuing for rural and patchy kitchen connectivity.
- Opt-in encrypted audio archival options and community-curated regional food glossaries.

Preserving cultural recipes responsibly requires clear cook attribution, family consent, and respect for household ownership before broader sharing features are built.

---

## Installation & Local Development

### Prerequisites

- **Node.js `>= 22`** (`v22.24.0` used in verification) and **Bun `1.4.5`** (canonical lockfile: `bun.lock`)
- **Java 11+** (required only for running live Firestore Security Rules emulator tests via `bun run test:rules`)
- Server-side **Gemini API key** (`GEMINI_API_KEY`) for speech transcription and live recipe extraction
- Configured Firebase project credentials in `firebase-applet-config.json` for Google Sign-In, Firebase Admin ID token verification, and Firestore persistence

### Environment Variables (`.env.example`)

| Variable | Scope | Default / Purpose |
|---|---|---|
| `GEMINI_API_KEY` | **Server-only** (never `VITE_`) | Used by `server/src/ai/geminiClient.ts` for `gemini-3.5-transcribe`, `gemini-4-hydrogen`, and fallback extraction |
| `FIREBASE_PROJECT_ID` | Server config | Optional override for Firebase Admin ID token verification (defaults to `projectId` in `firebase-applet-config.json`; no service-account JSON required) |
| `APP_URL` | Server config | Application origin allowed by server CORS/origin middleware (`http://localhost:3000` locally) |
| `ALLOWED_ORIGINS` | Server config | Comma-separated exact browser origins permitted for cross-origin API calls (e.g., AWS Amplify Hosting URL) |
| `ALLOW_PREVIEW_ORIGINS` | Server flag | Set `"true"` only if preview wildcard hosts are explicitly required in production (`"false"` default) |
| `ALLOW_PREVIEW_IFRAME` | Server flag | Set `"true"` only when embedded inside a trusted preview iframe (`X-Frame-Options: SAMEORIGIN` default) |
| `VITE_API_BASE_URL` | Client build-time | Optional backend API base URL (defaults to same-origin `/api/*`; set to Elastic Beanstalk HTTPS URL on Amplify) |
| `PORT` | Server config | Listening HTTP port (`3000` default) |
| `ENABLE_PAID_IMAGE_GENERATION` | Server flag | Must stay `"false"` unless a billing-approved image key is intentionally enabled |
| `GEMINI_IMAGE_MODEL` | Server config | Image model identifier when paid generation is enabled (`gemini-3.1-flash-lite-image`) |

### Local Commands

```bash
# 1. Install dependencies (reproducible frozen lockfile)
bun install --frozen-lockfile

# 2. Start Express API + Vite dev server on http://localhost:3000
npm run dev

# 3. Verify TypeScript, oxlint, Firestore rules, production build & unit/integration tests
npm run lint
npm run lint:code
npm run lint:rules
npm run build
npm test

# 4. Run Firestore security rules emulator tests (requires Java 11+ & Firebase CLI)
firebase emulators:exec --only firestore "bun run test:rules"
```

Deploy both `firestore.rules` and `firestore.indexes.json` (composite `(ownerId ASC, updatedAt DESC)` indexes for `recipes` and `recipeImages`) to your Firebase project before production use. Automated reproducible CI checks (`.github/workflows/ci.yml`) run `bun install --frozen-lockfile`, TypeScript, `oxlint`, `eslint firestore.rules`, the deterministic Vitest suite, Vite/esbuild production build, client bundle secret-leak scanning, and `bun audit` without requiring external secrets.

Production start after `npm run build`: `npm start` (`NODE_ENV=production node server.js`, bundled by `esbuild` with zero runtime dependency on `tsx`). For AWS Amplify Hosting + single-instance Elastic Beanstalk deployment instructions, exact environment variables, cost-safety notes, and cleanup commands, see [`docs/AWS_DEPLOYMENT.md`](docs/AWS_DEPLOYMENT.md).

### Troubleshooting

- **`GEMINI_API_KEY` missing:** `/api/audio/transcribe` and `/api/recipes/extract` return `HTTP 503`; add a valid key in your server environment.
- **Image generation shows reference photo (`503 PAID_KEY_REQUIRED`):** Expected when `ENABLE_PAID_IMAGE_GENERATION="false"`; prompts still generate and validate cleanly.
- **Cross-origin `403` errors during split frontend/backend hosting:** Add the exact frontend origin to `ALLOWED_ORIGINS` (or `APP_URL`) on the server and set `VITE_API_BASE_URL` at client build time.

---

## Screenshots, Photography & Visual Assets

### Real Kitchen & Archive Photographs Included (`public/assets/aistudio/`)

The workspace currently includes **10 uploaded real photographs** used directly in the UI without overwriting original files:

| Photograph | File Path | Usage in ANDAAZ SE |
|---|---|---|
| Grandmother & granddaughter tempering spices | [`public/assets/aistudio/dadi_naani_597acd40.jpg`](public/assets/aistudio/dadi_naani_597acd40.jpg) | Homepage Hero Carousel (Slide 1) |
| Grandmother stirring steaming vessel with ladle | [`public/assets/aistudio/dadi_ma_5921bb67.jpg`](public/assets/aistudio/dadi_ma_5921bb67.jpg) | Homepage Hero Carousel (Slide 2) |
| Traditional handi cooking by morning window | [`public/assets/aistudio/dadi_ma_02_fcc3d0ea.jpg`](public/assets/aistudio/dadi_ma_02_fcc3d0ea.jpg) | Homepage Hero Carousel (Slide 3) |
| Three generations measuring & mixing dough | [`public/assets/aistudio/dadi_ma_03_54696c6f.jpg`](public/assets/aistudio/dadi_ma_03_54696c6f.jpg) | Homepage Hero Carousel (Slide 4) |
| Three generations preparing roti with belan | [`public/assets/aistudio/dadi_ma_04_6aecfa7b.jpg`](public/assets/aistudio/dadi_ma_04_6aecfa7b.jpg) | Homepage Hero Carousel (Slide 5) |
| Wood-fired chulha flatbread preparation | [`public/assets/aistudio/dadi_nanai_03_32396ff5.jpg`](public/assets/aistudio/dadi_nanai_03_32396ff5.jpg) | Homepage Stage 01, Empty Library & Flatbread recipes |
| Regional Malayalam cookbook & mutton curry notes | [`public/assets/aistudio/dada_nani_02_101448d3.jpg`](public/assets/aistudio/dada_nani_02_101448d3.jpg) | Homepage Stage 02 & Transcript Review aside |
| Homemade Chicken Masala in stainless kadai | [`public/assets/aistudio/dadi_nani_05_2af117c9.jpg`](public/assets/aistudio/dadi_nani_05_2af117c9.jpg) | Homepage Stage 03 & matched chicken masala dishes |
| Aged handwritten Chicken Biryani notebook | [`public/assets/aistudio/dadi_nani_04_b0619ab8.jpg`](public/assets/aistudio/dadi_nani_04_b0619ab8.jpg) | Homepage Living Archive, Signed-Out Library & biryani dishes |
| Handwritten Devanagari *Kachcha Masala* ledger | [`public/assets/aistudio/dadi_nani_06_b54efb01.jpg`](public/assets/aistudio/dadi_nani_06_b54efb01.jpg) | Homepage Living Archive, Record Studio aside & spice blends |

Six additional pre-bundled AI-generated reference visuals reside under `src/assets/images/*.jpg` and are clearly labeled `"AI-generated image · gemini-image-reference"` in the UI.

### Application UI Screenshot Placeholders

Actual rendered application UI screenshots have **not** been captured yet because headless Chromium is absent from the build container. Add genuine local screenshots (do not substitute stock imagery) for:

- `Home / Hero & Carousel View` (placeholder — capture desktop & mobile hero)
- `Voice Recording Studio` (placeholder — capture live waveform & upload tabs)
- `Transcript Review` (placeholder — capture original vs. editable transcript view)
- `Measurement Intelligence & Recipe Result` (placeholder — capture 4 provenance badges)
- `Clarification Dialog` (placeholder — capture `katori` calibration modal)
- `Recipe Detail & Deterministic Scaling` (placeholder — capture scaled servings & advisory banner)
- `Recipe Library` (placeholder — capture search, language filters & recipe cards)
- `Settings & Google Auth UI` (placeholder — capture preferences & sign-out controls)

---

## Open-Source Contribution & Project Governance

- **Development & Quality Expectations:** Preserve server-side secret isolation, deterministic measurement safety (never silently guess gram values for qualitative phrases), and strict TypeScript typing (`npm run lint`, `npm run lint:rules`, `npm test`, and `npm run build` must pass before merging changes).
- **Bug Reports, Feature Requests & Security Issues:** Document reproduction steps, affected route/module, and expected vs. actual behavior. Security vulnerabilities affecting API routes or Firestore rules should avoid posting live keys or unredacted PII publicly.
- **License Status:** **No `LICENSE` file currently exists in the repository; open-source licensing terms have not yet been specified.** Until a formal license file is added by the project maintainers, do not assume a permissive or copyleft open-source license grant.

---

## Documentation References

Verified project documents and rules in the repository:

- [`firestore.rules`](firestore.rules) — Active Firestore security rules
- [`walkthrough.md`](walkthrough.md) — Wave 4 security & accessibility summary
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Architecture diagram, API routing, auth & AWS boundary
- [`docs/DEMO_SCRIPT.md`](docs/DEMO_SCRIPT.md) — 3-minute hackathon demo script & fallback plan
- [`docs/AWS_DEPLOYMENT.md`](docs/AWS_DEPLOYMENT.md) — AWS Amplify Hosting + Elastic Beanstalk deployment guide (prepared, not deployed)
- [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md) — Final pre-submission verification checklist
- [`docs/API_DOCUMENTATION.md`](docs/API_DOCUMENTATION.md) — API endpoint specification
- [`docs/AI_MEASUREMENT_POLICY.md`](docs/AI_MEASUREMENT_POLICY.md) — Measurement truthfulness policy
- [`docs/AI_IMAGE_GENERATION.md`](docs/AI_IMAGE_GENERATION.md) — Photography prompt & paid-gate notes
- [`docs/WAVE_3_SECURITY_REPORT.md`](docs/WAVE_3_SECURITY_REPORT.md) — Wave 3 security hardening record
- [`docs/WAVE_4_SECURITY_VERIFICATION.md`](docs/WAVE_4_SECURITY_VERIFICATION.md) — Wave 4 security boundary verification
- [`docs/WAVE_4_ACCESSIBILITY_VERIFICATION.md`](docs/WAVE_4_ACCESSIBILITY_VERIFICATION.md) — Wave 4 WCAG luminance & ARIA verification
- [`docs/WAVE_4_FINAL_SCORECARD.md`](docs/WAVE_4_FINAL_SCORECARD.md) — Historical Wave 4 engineering snapshot
- [`docs/QUALITY_AUDIT.md`](docs/QUALITY_AUDIT.md) — Earlier baseline/remediation audit snapshot
- [`docs/REMEDIATION_REPORT.md`](docs/REMEDIATION_REPORT.md) — Earlier defect remediation log
- [`docs/SECURITY_AUDIT.md`](docs/SECURITY_AUDIT.md) — Initial security review
- [`docs/PERFORMANCE_REPORT.md`](docs/PERFORMANCE_REPORT.md) — Bundle splitting & domain timing snapshot
- [`docs/TESTING_REPORT.md`](docs/TESTING_REPORT.md) — Earlier 6-suite test snapshot
- [`docs/ACCESSIBILITY_AUDIT.md`](docs/ACCESSIBILITY_AUDIT.md) — Initial accessibility audit
- [`docs/PROBLEM_ALIGNMENT_REPORT.md`](docs/PROBLEM_ALIGNMENT_REPORT.md) — Multi-dish alignment review

---

## Final Project Story

Every family has recipes that were never written down. They live in conversations, memories, gestures, and the familiar words of someone who has cooked the same dish for decades.

ANDAAZ SE is an attempt to preserve that knowledge without forcing families to abandon their traditional way of cooking.

Because a recipe is more than ingredients and measurements. It is a memory, a culture, and a part of someone's home.

**Preserve the andaaz. Understand the measurements. Keep the memories alive.**
