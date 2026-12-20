# Performance & Efficiency Report — ANDAAZ SE

## 1. Measurement Environment

- **Runtime**: Node.js `v22.24.0`, Vite `8.4.4`, React `19.0.1`
- **Build Command**: `npm run build` (`vite build`)
- **Test Runner**: `vitest v5.1.2`

## 2. Observed Production Bundle Analysis (`dist/assets`)

Route-based lazy loading (`React.lazy` + `Suspense` in `src/App.tsx`) splits all 6 secondary views from the initial Home bundle:

| Output Artifact | Raw Size | Gzip Size | Notes |
|---|---:|---:|---|
| `dist/index.html` | 1.56 kB | 0.76 kB | Entry document |
| `dist/assets/index-*.css` | 26.08 kB | 5.93 kB | Compiled Tailwind v4 utilities |
| `dist/assets/index-*.js` | 1,040.25 kB | 313.55 kB | React 19 + Firebase Auth/Firestore + Home page |
| `dist/assets/RecordStudioPage-*.js` | 24.02 kB | 6.30 kB | Loaded on demand when entering Studio |
| `dist/assets/RecipeResultPage-*.js` | 22.08 kB | 4.76 kB | Loaded on demand after extraction |
| `dist/assets/RecipeDetailPage-*.js` | 16.02 kB | 3.57 kB | Loaded on demand from Library |
| `dist/assets/RecipeLibraryPage-*.js` | 13.98 kB | 3.39 kB | Loaded on demand |
| `dist/assets/SettingsPage-*.js` | 11.50 kB | 2.97 kB | Loaded on demand |
| `dist/assets/measurements-*.js` | 10.83 kB | 3.54 kB | Shared deterministic density/scaling chunk |
| `dist/assets/TranscriptReviewPage-*.js` | 10.40 kB | 3.17 kB | Loaded on demand after transcription |

**Build Time**: `951 ms` (1,699 modules transformed).

## 3. Observed API & Calculation Timings

- **Deterministic Measurement & Scaling (`tests/measurements.test.ts`)**: All 8 unit tests executed in `13 ms` total (~1.6 ms/test), zero AI token usage for conversions or serving adjustments.
- **Audio Transcription (`gemini-3.5-transcribe`)**: Verified silent 16 kHz WAV probe completed in ~8s (returned honest HTTP 422 for zero-speech input).
- **Structured Recipe Extraction (`gemini-4-hydrogen` + `gemini-3.5-flash-lite` fallback)**:
  - Observed `gemini-4-hydrogen` experiencing `503` high-demand upstream spikes (`105,447 ms` under default SDK retry).
  - After introducing a 10s fast-fail + `gemini-3.5-flash-lite` fallback (`1,345 ms` standalone probe), full end-to-end Hinglish extraction via `POST /api/recipes/extract` completed in `15,255 ms` in `apiIntegration.test.ts`.
- **Search Debounce**: Library search input is debounced by `200 ms` (`RecipeLibraryPage.tsx`) to prevent redundant filtering passes.
- **Firestore Quota Optimization**: `listUserRecipes` uses bounded one-time `getDocs(..., limit(50))` queries instead of continuous per-document `onSnapshot` listeners or polling.

## 4. Known Bottlenecks

- The core bundle (`1,040 kB` raw / `313 kB` gzip) includes the Firebase SDK eagerly at startup for `onAuthStateChanged`. Further splitting `firebase/firestore` to load dynamically after login or on Library/Settings navigation would trim initial JS further.
- No browser Lighthouse run was executed in the headless container; visual/layout timings should be measured in Chrome DevTools during final review.
