# ANDAAZ SE — Testing & Reliability Report

**Audit Score:** 64 / 100 (Baseline) → **88 / 100 (Post-Remediation)**

---

## 1. Automated Verification Summary

| Check | Command | Baseline | Post-Remediation |
| --- | --- | --- | --- |
| Unit + Integration + E2E Suite | `npm test` (`vitest run`) | 4 files, 23 passed | **6 files, 34 passed** |
| TypeScript Static Typecheck | `npm run lint` (`tsc --noEmit`) | Pass (0 errors) | **Pass (0 errors)** |
| Firestore Security Rules Lint | `npm run lint:rules` (`eslint firestore.rules`) | Pass (0 errors) | **Pass (0 errors)** |
| Dependency Vulnerability Scan | `bun audit` | 0 vulnerabilities (510 pkgs) | **0 vulnerabilities (510 pkgs)** |
| Production Client Bundle | `npm run build` | Pass (1 warning: >500 kB chunk) | **Pass (0 warnings, 954 ms)** |

---

## 2. Test Suite Breakdown (`vitest run`)

1. **`tests/measurements.test.ts` (10 tests)**:
   - Explicit spoken metric preservation, ingredient-specific density differentiation (`tel` vs `atta` vs `namak`), qualitative Hindish non-fabrication (`thoda sa`, `zaroorat ke hisaab se`), calibrated `katori` volume (`100 ml` vs `200 ml`), `mutthi` range + `user_confirmed` upgrade, immutable scaling, invalid serving rejection, fraction formatting, word-boundary alias accuracy (`kadi patta` vs `atta`), and sub-serving fraction precision (`1/4`, `1/8`).
2. **`tests/transcriptAnalyzer.test.ts` (2 tests)**:
   - `[inaudible]` marker flagging, Hinglish cue detection, and empty/short transcript warnings.
3. **`tests/recipeImage.test.ts` (7 tests)**:
   - 9-part DSLR prompt intelligence across 5 Indian dishes, dynamic angle switching (`45-degree`, `overhead`, `eye-level`, `close-up`), ambiguous dish/ingredient gating, valid PNG binary validation, duplicate prevention + 3-per-15-min regeneration cap, `429`/`502`/`504` error mapping, default paid-approval gate (`503 PAID_KEY_REQUIRED`), and `RecipePhotoCard` loading/fallback DOM transitions.
4. **`tests/apiIntegration.test.ts` (6 tests)**:
   - `/api/health` secret-free response, missing audio rejection, `<256 B` audio rejection, spoofed bash-script audio MIME blocking, schema bounds validation, and live Hinglish extraction via Gemini.
5. **`tests/securityAndErrors.test.ts` (5 tests)**:
   - `X-Powered-By` omission & `403` cross-origin blocking, ASCII control character stripping & `>20,000` char rejection, `400` permanent fail-fast vs `503` transient fallback to `gemini-3.5-flash-lite`, malformed/empty AI JSON `502` handling, and malformed JSON body `400` without stack traces.
6. **`tests/e2eAndAccessibility.test.ts` (4 tests)**:
   - `useVoiceRecorder` permission-denied (`NotAllowedError`), `<256 B` upload, `.png` non-audio upload rejection, and URL revocation cleanup.
   - Keyboard `Escape` closing and focus placement on `TopBar` mobile nav and `ClarificationDialog`.
   - End-to-end `RecipeResultPage` inline editing + `ClarificationDialog` + `RecipeDetailPage` serving scaling (`4 -> 8`, non-linear advisory, unscaled `unknown` salt) + delete modal `Escape`.
   - **Live 5-Dish Extraction Verification**: Verified real Gemini `/api/recipes/extract` + `buildRecipeImagePrompt` across *Chhattisgarhi-style chicken masala*, *Aloo paratha*, *Dal tadka*, *Vegetable pulao*, and *Homemade paneer curry* (`200 OK` on all 5).
