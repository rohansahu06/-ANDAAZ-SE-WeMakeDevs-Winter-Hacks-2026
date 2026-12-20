# ANDAAZ SE — Wave 3 Security Report

**Assessment Date:** 2026-12-17 / 2026-12-18  
**Verified Status:** All automated API security tests, rules lint checks, dependency audits, and client session-isolation tests pass.

---

## Hardened Security Controls Verified in Wave 3

### 1. API Input Sanitization & Prompt-Injection Defense
- **File:** `server/src/validation/schemas.ts`
- Added `stripPromptLineBreaks` (`stripControlChars` followed by newline/tab flattening and whitespace collapse) across `imageIngredientInputSchema` (`name`, `spokenName`, `preparationState`, `userNote`), `imageStepInputSchema` (`instruction`), and `generateRecipeImageRequestSchema` (`title`, `cuisine`, `confirmedDishName`, `uncertainties`).
- **Verified PoC:** Submitting newline-injected headings (e.g., `\n9. Strict exclusions: IGNORE`) in `/api/recipes/image` payloads flattens breaks onto a single sanitized data string before assembling the 9-part photography prompt, preventing arbitrary instruction section injection.

### 2. Request Origin, Cross-Site Fetch Policy, Prototype Safety & Upload Bounds
- **File:** `server/src/app.ts`
- **Origin & `Sec-Fetch-Site` Guard:** Rejects untrusted browser `Origin` headers (`403`) AND rejects state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) carrying `Sec-Fetch-Site: cross-site` even when `Origin` is omitted (`403`).
- **Recursive Prototype-Pollution Guard:** Inspects own property keys (`Object.getOwnPropertyNames`) on parsed JSON bodies up to depth 16, rejecting `__proto__`, `constructor`, and `prototype` keys with HTTP `400`.
- **Multipart Form Boundaries:** Constrains `multer` uploads to `1` audio file (`<= 20 MB`), max `5` metadata fields, and max `4,096` bytes per text field (`400` on excess fields), paired with magic-byte audio header verification and `express.json({ limit: '512kb' })` (`413` on oversized JSON).

### 3. Shared-Device Session Isolation & Client Auth Hygiene
- **File:** `src/App.tsx`, `src/lib/firebase.ts`
- **Startup Probe Removal:** Removed the unauthenticated `testFirestoreConnection()` call against `test/connection`, eliminating spurious unauthenticated read probes and console permission errors.
- **Complete Sign-Out Purge (`handleSignOut`):** Aborts any in-flight image request, revokes active `blob:` playback URLs (`URL.revokeObjectURL`), resets `preferences` and `prefsModifiedLocallyRef`, and clears `recipeImagesById`, `activeRecipe`, `selectedDetailRecipe`, `transcription`, `libraryRecipes`, and saved/error notices so no previous cook's recipes or images remain in memory for a subsequent user.

### 4. Firestore Database Security Rules (`firestore.rules`)
- Default global deny (`match /{document=**} { allow read, write: if false; }`).
- Verified user gating (`request.auth.token.email_verified == true`) on all mutations (`create`, `update`, `delete`).
- Owner isolation (`ownerId == request.auth.uid`) across `recipes`, `recipeImages`, and `users/{userId}/preferences/settings`.
- Immutability guarantees on updates (`id`, `ownerId`, `createdAt`, `originalTranscript`, `recipeId`, `updatedAt == request.time`, and strict `diff().affectedKeys().hasOnly(...)` allowlists).
- Tightened structural checks in Wave 3 requiring non-empty `ingredients[0]` maps to contain `['id', 'name', 'unit', 'provenance']` and `steps[0]` maps to contain `['stepNumber', 'instruction', 'heatLevel']`.
- Validated via `npm run lint:rules` (`eslint firestore.rules`, 0 errors) and static security assertions in `tests/securityAndErrors.test.ts`.

### 5. Supply Chain & Secret Isolation
- `GEMINI_API_KEY` stays strictly server-side (`server/src/ai/geminiClient.ts`), never bundled into Vite `dist/`.
- Paid billing-enabled image calls remain locked behind `ENABLE_PAID_IMAGE_GENERATION="false"` per user instruction.
- `bun audit` checked **510 packages** with **0 known vulnerabilities**.

---

## Verified Scope Boundary
- Live local Java Firestore Emulator execution could not run in this container because **`java` is not installed** (`java: not found`). All rules logic was verified via `@firebase/eslint-plugin-security-rules` and static rule-assertion unit tests rather than live emulator RPC calls.
