# ANDAAZ SE — Prioritized Remediation Plan (Wave 2)

**Date:** 2026-12-17  
**Target:** Resolve every verified defect from the Wave 2 audit without breaking working features, enabling paid APIs, or fabricating test metrics.

---

## Prioritized Remediation Workstreams

### P0 — Domain Accuracy & Data Integrity
1. **Fix Confirmed Qualitative Scaling & Grams Loss (`src/domain/measurements.ts`)**:
   - Add `ignoreQualitativeExpression?: boolean` to `MeasurementResolutionInput` and set `true` inside `applyUserMeasurementConfirmation`.
   - Preserve exact gram/ml calculation and `scalable: true` once a cook confirms a quantitative amount for previously vague expressions (`"thoda sa namak"` -> `1 tsp` -> `6 g`, scales cleanly).
2. **Fix Culinary Fraction & Regional Unit Precision (`src/domain/measurements.ts`, `src/domain/transcriptAnalyzer.ts`)**:
   - Format tiny positive numbers (`0 < value < 0.06`) to 2 decimals (`0.04`) instead of collapsing to `"0"`.
   - Select the nearest fraction in `fractionTable` by minimum absolute delta (`2.67` -> `"2 2/3"` instead of `"2 5/8"`), including `3/8`, `5/8`, and `7/8`.
   - Add Indian household units `pao`/`pav` (`250g`), `gaddi`/`bunch`, `gathi`/`pod`, plural normalization (`cloves`, `pieces`, `sprigs`, `inches`), and combined `name + spokenName` density lookup.
   - Deduplicate speech uncertainty tokens in `transcriptAnalyzer.ts` (`[inaudible]` vs `inaudible`).

### P1 — Security & Backend Resilience
3. **Harden Raw AI Output & Oversized Payload Responses (`server/src/validation/schemas.ts`, `server/src/app.ts`)**:
   - Apply control-char sanitization and non-empty trimming on raw AI extraction output schemas so whitespace-only AI fields return HTTP `502`.
   - Map `entity.too.large` (>512 KB JSON body) cleanly to HTTP `413` JSON instead of `500`.
   - Wire `TranscriptionServiceDeps` cleanly, deduplicate `inferRecipeImageKey`, and stop retries on `504` audio timeouts so callers fail fast.

### P2 — State Races, Full Ingredient Agency & WCAG 2.2 AA
4. **Fix Auth/Preference & Concurrent Save Races (`src/services/recipeRepository.ts`, `src/App.tsx`)**:
   - Return `{ preferences, exists }` from `loadUserPreferences` and guard against overwriting pre-sign-in local session changes when `!exists`.
   - Track version counter during `handleSaveRecipe` and sync `selectedDetailRecipe` safely; move keyboard focus to `#main-content` on SPA view transitions.
5. **Complete Full Ingredient Editability (`src/pages/RecipeResultPage.tsx`)**:
   - Add inline UI to **Add Ingredient** (name, prep, quantity, Indian/metric unit -> deterministic density), **Rename / Edit Preparation**, and **Remove Ingredient** (safeguarding at least 1 ingredient).
6. **Complete `#735743` (`>= 6.2:1`) Contrast Sweep Across All Components (`src/`)**:
   - Eliminate all 27 remaining `#8C6D58` occurrences across `CulinaryImage`, `RecipePhotoCard`, `HomePage`, `RecordStudioPage`, `TranscriptReviewPage`, `RecipeDetailPage`, `RecipeLibraryPage`, `SettingsPage`, and `RecipeResultPage`.

### P3 — Verification & Proof
7. **Expand Automated Regression, Security & E2E Suites (`tests/`)**:
   - Add coverage for every fix above, verify `tsc --noEmit`, `eslint firestore.rules`, `bun audit`, production `vite build`, and live port `3000` health/root HTTP verification.
