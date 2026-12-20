# ANDAAZ SE — Deep Engineering Audit (Wave 2: Path to Maximum Quality)

**Date:** 2026-12-17  
**Starting Baseline Score (Pre-Remediation):** 71.40 / 100  
**Wave 1 Score:** 90.15 / 100  
**Scope:** Full-stack inspection of `src/`, `server/src/`, `tests/`, `firestore.rules`, Vite build output, and live Express runtime.

---

## Executive Audit Summary

Following the Wave 1 security, bundle-splitting, and error-recovery fixes, an exhaustive line-by-line inspection across domain math, state synchronization, backend validation, WCAG AA contrast, and test failure-injection uncovered **seven high-impact defects** that previously escaped basic happy-path tests:

1. **Critical Culinary Data-Loss Bug (`src/domain/measurements.ts`)**:  
   `applyUserMeasurementConfirmation` forwarded `originalExpression` (e.g., `"thoda sa namak"`) into `resolveIngredientMeasurement`, where `isQualitativeExpression(expr)` triggered **unconditionally** and reset the user's confirmed measurement (`1 tsp`) back to `provenance: 'unknown'`, `gramsEstimate: null`, and `scalable: false` in the intermediate resolution step before restoring only `provenance`. As a result, clarified qualitative ingredients remained unscalable (`scalable: false`) and lost gram equivalents (`gramsEstimate: null`) when scaling servings on `RecipeDetailPage`.
2. **Duplicate Speech Uncertainty Tokens (`src/domain/transcriptAnalyzer.ts`)**:  
   Matching both `[inaudible]` and `inaudible` independently emitted duplicate `uncertainTokens` entries for a single muffled audio span, inflating uncertainty counts in Transcript Review. Missing support for regional North/Central Indian measures (`pao`, `pav`, `gaddi`, `gathi`, `lagbhag`, `halka sa`).
3. **Positive Tiny-Fraction Formatting Collapse & Nearest-Match Ordering (`src/domain/measurements.ts`)**:  
   Scaling small quantities (e.g., dividing `1/8 tsp` or `0.04 tsp` down for 1 serving) formatted `value < 0.06` as `"0"` when `whole === 0`. Furthermore, `5/8` (`0.625`) preceded `2/3` (`0.666`) with a `0.045` tolerance, causing `2.67` to display `"2 5/8"` instead of `"2 2/3"`.
4. **Preferences Overwrite Race on Google Sign-In (`src/App.tsx`, `src/services/recipeRepository.ts`)**:  
   `loadUserPreferences(uid)` returned defaults indistinguishably from a stored document (`exists` unknown). If a user calibrated `katoriMl` (e.g., `200 ml`) on Settings before signing in and then signed in with Google (with no saved remote preferences doc yet), `onAuthStateChanged` overwrote their local session settings with `150 ml`.
5. **Concurrent Recipe Save & Image-Metadata Race + Missing SPA Focus Management (`src/App.tsx`)**:  
   - Saving an edited recipe while continuing to edit in-session could overwrite newer edits upon Firestore resolve.
   - Navigating between SPA pages did not transfer keyboard focus to `#main-content`.
6. **Incomplete Ingredient Editability (`src/pages/RecipeResultPage.tsx`)**:  
   Users could edit recipe details, steps, and existing ingredient quantities, but could not add a missed ingredient, rename/update preparation state on an existing ingredient, or delete an unwanted/hallucinated ingredient.
7. **Incomplete WCAG 2.2 AA Contrast Migration & Backend Schema/504/413 Gaps**:  
   - `#8C6D58` (`4.48:1` on `#FAF8F4`, just shy of `4.5:1` AA normal text) remained in 27 locations across `HomePage`, `RecordStudioPage`, `TranscriptReviewPage`, `RecipeDetailPage`, `RecipeLibraryPage`, `SettingsPage`, `RecipePhotoCard`, and `CulinaryImage`.
   - `rawAiIngredientSchema` / `rawAiExtractionSchema` accepted whitespace-only strings (`"   "`) and unstripped control chars; `entity.too.large` JSON payloads > `512 KB` returned HTTP `500` instead of `413`; `504` transcription timeouts could trigger a second 45s wait (`90s` total); `chooseImageKey()` duplicated `inferRecipeImageKey()`.

---

## Baseline Parameter Snapshot (Entering Wave 2)

| Parameter | Weight | Wave 1 Score | Verified Gaps Entering Wave 2 |
| --- | ---: | ---: | --- |
| Code Quality & Architecture | 20% | 91 | Qualitative confirmation bug, tiny fraction formatting, duplicated `chooseImageKey`, Sign-In prefs race, save clobbering race |
| Security | 20% | 92 | Whitespace/control chars on raw AI output schemas, Express >512 KB 413 handling, audio 504/400/503 verification |
| Efficiency & Performance | 15% | 90 | 504 double-wait retry risk, serial 5-dish live verification (>90s latency) |
| Testing & Reliability | 20% | 88 | Missing tests for confirmation-to-scaling fix, 413/504/blank AI output, inline add/rename/delete UI, audio DI failure modes |
| Accessibility | 10% | 87 | 27 remaining `#8C6D58` (`4.48:1`) occurrences; no automatic `#main-content` focus transfer on SPA view transition |
| Problem Alignment | 15% | 91 | Missing ingredient add/rename/remove UI; regional `pao`/`gaddi`/`gathi` unit support gaps |

**Total Entering Score:** 90.15 / 100
