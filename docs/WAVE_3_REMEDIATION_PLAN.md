# ANDAAZ SE — Wave 3 Remediation Plan (All 6 Parameters -> 99+/100)

**Created:** 2026-12-17  
**Execution Order:** Strictly wave-gated after Phase 1 audit completion; tests executed and verified after each wave.

---

## Wave 3A — Code Quality & Domain Culinary Engine (Target: 99+/100)
1. Enable strict compiler flags (`strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`) in `tsconfig.json` and fix every compiler error cleanly.
2. Remove `void testFirestoreConnection()` from `src/lib/firebase.ts` so unauthenticated sessions do not trigger `permission-denied` noise.
3. Export a canonical `CULINARY_UNIT_OPTIONS` list in `src/domain/measurements.ts` and share it across `ClarificationDialog.tsx` and `RecipeResultPage.tsx` (eliminating UI unit drift).
4. Add native Devanagari Hindi support (`कटोरी`, `चम्मच`, `बड़ा चम्मच`, `मुट्ठी`, `चुटकी`, `पाव`, `गड्डी`, `गिलास`, `थोड़ा सा`, `स्वादानुसार`, plus common pantry ingredients) to `src/domain/measurements.ts` and `src/domain/transcriptAnalyzer.ts`.
5. Enforce explicit inline validation messages when renaming an ingredient to blank or saving an empty step instruction in `RecipeResultPage.tsx`.

## Wave 3B — Security Hardening & Rule Verification (Target: 99+/100)
1. Apply `stripControlChars` + single-line flattening to `imageIngredientInputSchema`, `imageStepInputSchema`, and `generateRecipeImageRequestSchema` in `server/src/validation/schemas.ts`.
2. Add multipart field count/size limits (`fields: 5, fieldSize: 4096`), `Sec-Fetch-Site: cross-site` protection when `Origin` is absent/untrusted, and prototype-pollution key rejection (`__proto__`, `constructor`, `prototype`) in `server/src/app.ts`.
3. Purge `recipeImagesById`, `activeRecipe`, `transcription`, and `reviewAudioUrl` cleanly on `handleSignOut` in `src/App.tsx` to guarantee zero shared-device session residue.
4. Harden `firestore.rules` ingredient/step map element structural checks (verifying minimum required fields on `ingredients[0]` and `steps[0]`) and add an exhaustive rules matrix verification test suite (while explicitly noting `java: not found` prevents local Java emulator launch).

## Wave 3C — Performance & Resource Optimization (Target: 99+/100)
1. Lazy-load `src/services/recipeRepository.ts` dynamically in `src/App.tsx` only when authenticated library/save/preferences actions execute, preventing eager Firestore SDK boot on Home/Record views.
2. Add 30-minute TTL expiry (`MAX_CACHE_TTL_MS`) alongside capacity capping (`64`) in `server/src/services/recipeImageService.ts`.
3. Stabilize `App.tsx` handlers with `useCallback` to eliminate child re-renders on top-level updates.
4. Add deterministic performance benchmarks (1,000-iteration domain math latency + Vite production bundle size assertions) in `tests/performanceBenchmark.test.ts`.

## Wave 3D — Accessibility WCAG 2.2 AA+ (Target: 99+/100)
1. Fix active mobile nav terracotta text on beige (`#B55233` -> `#9C4429`, lifting contrast from `4.35:1` to `5.61:1`) in `src/components/TopBar.tsx`, and add an automated WCAG 2.2 AA contrast-ratio suite asserting `>= 4.5:1` across all UI foreground/background pairs.
2. Wire `aria-invalid` and `aria-describedby` across `ClarificationDialog.tsx`, `RecipeResultPage.tsx`, `RecordStudioPage.tsx`, and `TranscriptReviewPage.tsx`.
3. Add explicit `aria-label` on custom katori input in `ClarificationDialog.tsx`, increase touch targets (`min-h-[44px]`) on `SettingsPage.tsx` toggles and `RecipeLibraryPage.tsx` filter-reset controls, and add screen-reader `aria-live="polite"` feedback on cooking step completion (`RecipeDetailPage.tsx`).

## Wave 3E — Testing, Reliability & Problem Alignment Benchmark (Target: 99+/100)
1. Build `tests/fullAppJourney.test.ts` testing full multi-page `App` workflow (Written input / Transcribe -> Review -> Extract -> Add/Rename/Remove/Clarify -> Edit Step -> Save mock -> Open Library -> Open Detail -> Scale -> Check Step -> Sign-Out Purge + Pre-Login `katoriMl` Calibration Preservation).
2. Add full `MediaRecorder` state-lifecycle unit tests (Start -> Pause -> Resume -> Stop -> Reset + error interruption) in `tests/e2eAndAccessibility.test.ts`.
3. Expand `tests/problemAlignment.test.ts` benchmarking Devanagari Hindi, Hinglish fractions, regional units (`pao`, `gaddi`, `gathi`), zero-fabrication guarantees, and a 10-dish diverse live Gemini validation.
4. Run full verification (`npm test`, `npm run lint`, `npm run lint:rules`, `bun audit`, `npm run build`, `compile_applet`, `lint_applet`, `restart_dev_server`, live port 3000 smoke checks) and produce all 8 required `docs/WAVE_3_*.md` reports cleanly.
