# ANDAAZ SE — Wave 3 Engineering Audit (Phase 1 Investigation)

**Audit Date:** 2026-12-17  
**Entry Baseline (Wave 2 Score):** 96.70 / 100  
**Objective:** Inspect every source module, config, security rule, build artifact, and runtime tool to identify all remaining gaps blocking 99+/100 across each individual parameter.

---

## Environment Capabilities & Verified Constraints
- **Node/Bun/Vitest/Vite/TypeScript:** Installed (`vite 8.3.0`, `vitest 5.1.2`, `typescript 7.0.2`, `tsx 4.21.0`).
- **Gemini API Server Key:** Configured (`GEMINI_API_KEY` set; live extraction verified). Paid image generation remains intentionally disabled (`ENABLE_PAID_IMAGE_GENERATION="false"` per user instruction).
- **Firebase CLI & Rules Linter:** `firebase 15.39.0` and `@firebase/eslint-plugin-security-rules` installed.
- **Explicit Environment Limitations (Non-Bypassable):**
  1. `java` runtime is not installed (`java: not found`), preventing local execution of the Java-based Firebase Firestore Emulator binary.
  2. No Chromium / Playwright binary is installed in this container, preventing real-browser visual screenshot capture or live hardware WebAudio microphone capture.

---

## Phase 1 Findings by Parameter

### 1. Code Quality & Architecture (Entry: 97 -> Wave 2 table baseline 91; Target: 99+)
1. **Dead/Polluting Firestore Probe on Startup (`src/lib/firebase.ts:63-77`)**: `void testFirestoreConnection()` fires an unauthenticated `getDocFromServer(doc(db, 'test', 'connection'))` on initial import, which unconditionally fails against default-deny Firestore rules (`allow read, write: if false`) and spams console errors before sign-in.
2. **Non-Strict Compiler Configuration (`tsconfig.json`)**: `"strict": true`, `"noUnusedLocals": true`, `"noUnusedParameters": true`, and `"noImplicitReturns": true` are missing from `tsconfig.json`.
3. **Duplicated / Divergent Unit Options (`src/components/ClarificationDialog.tsx` vs `RecipeResultPage.tsx` vs `src/domain/measurements.ts`)**: `ClarificationDialog` omitted Indian regional units (`pao`, `bunch`/`gaddi`, `pod`/`gathi`, `clove`, `sprig`, `inch`) present in `measurements.ts` and `RecipeResultPage`.
4. **Silent No-Op & Missing Validation Feedback (`RecipeResultPage.tsx`)**: Saving an empty ingredient name during rename silently returned without validation feedback; editing step instruction to whitespace defaulted silently on render without an explicit clear validation state.
5. **Devanagari Hindi Gap (`src/domain/measurements.ts`, `src/domain/transcriptAnalyzer.ts`)**: Spoken/typed Hindi Devanagari phrases (e.g., `1 कटोरी अरहर दाल`, `आधा चम्मच हल्दी`, `स्वादानुसार नमक`) were not matched by `findIngredientProfile`, `normalizeUnit`, `isQualitativeExpression`, or `analyzeTranscriptUncertainties` (only Romanized Hinglish/English matched).

### 2. Security (Entry: 97 -> Wave 2 table baseline 92; Target: 99+)
1. **Missing Control-Char & Line-Break Sanitization on `/api/recipes/image` Schema (`server/src/validation/schemas.ts:99-120`)**: `imageIngredientInputSchema`, `imageStepInputSchema`, and `generateRecipeImageRequestSchema` omitted `stripControlChars` and newline flattening, allowing multiline prompt formatting breaks into the 9-part photography template.
2. **Sign-Out Session Residue on Shared Devices (`src/App.tsx:231`)**: Signing out left `recipeImagesById`, `activeRecipe`, `transcription`, and active audio URLs in React memory instead of purging user session state cleanly.
3. **Multipart Field Boundaries & Cross-Site Simple Request Guard (`server/src/app.ts`)**:
   - `multer` limited file size/count (`20 MB`, `1 file`), but lacked `fields` / `fieldSize` caps (`fields: 5, fieldSize: 4096`) to stop multipart text field bloat.
   - `Sec-Fetch-Site: cross-site` was unchecked when a request omitted the `Origin` header.
   - Prototype-pollution keys (`__proto__`, `constructor`, `prototype`) in untrusted JSON objects were not explicitly stripped/checked during request validation.
4. **Firestore Rules Structural Tightening (`firestore.rules:125-135, 190-200`)**: Document-level structural invariants on `recipes` (`size()` of first ingredient/step keys and `request.auth.uid` path consistency) and image records can be statically verified across an exhaustive AST/rule test suite, while flagging `java: not found` for live emulator execution.

### 3. Efficiency & Performance (Entry: 96 -> Wave 2 table baseline 89; Target: 99+)
1. **Unconditional Firestore/Repo Code Preload (`src/App.tsx`)**: Static top-level import of `src/services/recipeRepository.ts` forced Firestore write/query helpers into initial startup alongside removing `testFirestoreConnection()` network noise on `/`. Dynamic importing `recipeRepository` only when authenticated sign-in / save / library actions execute avoids cold network probes and speeds unauthenticated startup.
2. **Unbounded Cache Staleness (`server/src/services/recipeImageService.ts`)**: `imageCache` had capacity bounds (`64`) but no TTL expiry, risking indefinite stale entries in long-lived server processes.
3. **Callback Re-Allocation on `RecipeResultPage` / `RecipeDetailPage` (`src/App.tsx`)**: Inline arrow props triggered unnecessary child reconciliation; stabilizing handlers via `useCallback` and memoizing heavy ingredient rows trims render churn.
4. **Missing Domain & Runtime Performance Benchmarks**: No repeatable automated benchmark verified 1,000-iteration throughput for `resolveIngredientMeasurement`, `scaleIngredientsDeterministically`, `analyzeTranscriptUncertainties`, `buildRecipeImagePrompt`, or production dist budget ceilings.

### 4. Testing & Reliability (Entry: 95 -> Wave 2 table baseline 88; Target: 99+)
1. **No Full Multi-Step `App` State-Machine E2E Test**: Prior UI tests mounted `RecipeResultPage` and `RecipeDetailPage` individually rather than driving the end-to-end stateful journey across transitions (`RecordStudioPage` -> `TranscriptReviewPage` -> `RecipeResultPage` -> `handleSaveRecipe` -> `RecipeLibraryPage` -> `RecipeDetailPage` -> scale -> cook -> Sign Out purge -> Sign In session preference preservation!).
2. **Adversarial & Hindi/Devanagari/Fraction Coverage**: Missing dedicated tests for Devanagari Hindi transcripts, prototype-pollution keys, `Sec-Fetch-Site: cross-site`, `/api/recipes/image` control chars/newlines, negative scaling edge cases (`0.04` tiny scaling, `5/8` vs `2/3`), `ClarificationDialog` regional unit selection, and `useVoiceRecorder` pause/resume/interrupted capture lifecycle (`MediaRecorder` mock).
3. **Firestore Rules Static Matrix**: No automated test verifying every `allow get/list/create/update/delete` branch and forbidden-field mutation in `firestore.rules`.

### 5. Accessibility (Entry: 98 -> Wave 2 table baseline 88; Target: 99+)
1. **WCAG 2.2 AA Contrast Violation Found (`src/components/TopBar.tsx:122`)**: Programmatic luminance calculation revealed active mobile nav button `text-[#B55233]` on `bg-[#F5EFE6]` measures **4.35:1** (< 4.5:1 AA minimum!). Replacing with `#9C4429` raises it to **5.61:1**.
2. **Missing Form Error Associations (`aria-invalid`, `aria-describedby`)**:
   - `ClarificationDialog.tsx` (`#clarify-qty`), `RecipeResultPage.tsx` (`#new-ing-name`, `#new-ing-qty`, `#edit-ing-name-*`), `TranscriptReviewPage.tsx` (`#corrected-transcript`), and `RecordStudioPage.tsx` (`#written-recipe-input`) did not link validation alerts via `aria-invalid` + `aria-describedby`.
3. **Touch Target & Label Polish**:
   - `SettingsPage.tsx` checkbox rows and `RecipeLibraryPage.tsx` "Clear search & filters" button fell under the 44px comfortable touch target height; `ClarificationDialog.tsx` katori custom number input lacked an explicit `aria-label` distinct from the quick-preset group.
4. **Live Status Announcements**: Adding explicit `role="status"` / `aria-live="polite"` feedback for cooking step progress and ingredient clarification changes improves screen-reader usability.

### 6. Problem Alignment (Entry: 98 -> Wave 2 table baseline 92; Target: 99+)
1. **Hindi Devanagari Recognition Parity**: Cooks speaking or pasting Hindi script (`कप`, `कटोरी`, `चम्मच`, `पाव`, `मुट्ठी`, `चुटकी`, `थोड़ा सा`, `स्वादानुसार`) previously did not get native density/unit/uncertainty mapping.
2. **Consistent Regional Units in Clarification**: `ClarificationDialog` lacked `pao`, `bunch`, `pod`, `clove`, `sprig`, `inch`.
3. **10+ Dish Real-World Diversity Benchmark**: Live Gemini verification tested 5 dishes; expanding our benchmark to 10 diverse regional styles (including Devanagari Hindi, pure English, South Indian, Gujarati/Marathi, Bengali, Chhattisgarhi, baking/chutney/flatbread/lentil recipes) rigorously proves real-world culinary fidelity.
