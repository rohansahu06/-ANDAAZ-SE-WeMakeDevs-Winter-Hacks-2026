# ANDAAZ SE — Wave 3 Performance & Resource Efficiency Report

**Measurement Date:** 2026-12-17 / 2026-12-18  
**Build Tooling:** Vite `8.4.4` / Rolldown (`npm run build`)  
**Verified Status:** Meets strict initial-load bundle budgets, lazy Firestore isolation, cache TTL eviction, and sub-millisecond domain throughput.

---

## Optimizations Delivered in Wave 3

### 1. Eliminated Eager Firestore SDK Preloading (`src/lib/firebase.ts`, `src/lib/firestoreClient.ts`, `src/lib/preferencesDefaults.ts`, `src/App.tsx`)
- **Root Cause Fixed:** Previously, `src/lib/firebase.ts` statically imported `getFirestore` from `firebase/firestore` and `src/App.tsx` statically imported `recipeRepository.ts`, pulling the 464.69 kB (`140.47 kB` gzipped) `firebase-firestore` bundle onto initial unauthenticated page loads (`HomePage`).
- **Fix:** Isolated `db` into `src/lib/firestoreClient.ts`, extracted `DEFAULT_PREFERENCES` into `src/lib/preferencesDefaults.ts`, and dynamically imported `./services/recipeRepository` via `loadRecipeRepository()` only inside authenticated library, save, delete, and preference sync paths.
- **Measured Result (`dist/index.html`):** Zero `firebase-firestore-*` or `recipeRepository-*` `<script>` or `<link rel="modulepreload">` tags exist in initial `index.html`.

### 2. Route-Split Production Bundle Breakdown (`npm run build` — 978 ms)

| Chunk | Raw Size | Gzip Size | Load Strategy |
|---|---:|---:|---|
| `index.html` | 1.81 kB | 0.83 kB | Initial entry |
| `index-*.css` | 29.13 kB | 6.42 kB | Initial stylesheet |
| `index-*.js` | **40.30 kB** | **10.95 kB** | Initial app shell (`< 60 kB` / `< 18 kB` budget) |
| `rolldown-runtime-*.js` | 0.59 kB | 0.35 kB | Shared runtime |
| `firebase-auth-*.js` | 108.82 kB | 32.56 kB | Auth listener |
| `react-vendor-*.js` | 431.71 kB | 131.85 kB | Core UI vendor |
| `RecordStudioPage-*.js` | 25.83 kB | 6.71 kB | Lazy route |
| `TranscriptReviewPage-*.js` | 8.93 kB | 2.49 kB | Lazy route |
| `RecipeResultPage-*.js` | 41.31 kB | 7.83 kB | Lazy route |
| `RecipeLibraryPage-*.js` | 14.50 kB | 3.55 kB | Lazy route |
| `RecipeDetailPage-*.js` | 16.37 kB | 3.69 kB | Lazy route |
| `SettingsPage-*.js` | 11.22 kB | 2.78 kB | Lazy route |
| `recipeRepository-*.js` | 7.04 kB | 2.41 kB | Dynamic import on save/library/auth |
| `firebase-firestore-*.js` | 464.69 kB | 140.47 kB | **Deferred until Firestore action** |

### 3. Bounded TTL Caching & Concurrency Deduplication (`server/src/services/recipeImageService.ts`)
- Added `MAX_CACHE_TTL_MS = 30 * 60 * 1000` expiry pruning alongside the `64`-entry LRU-style eviction cap and `inFlightRequests` deduplication map.
- Also added `URL.revokeObjectURL` lifecycle cleanup in `src/App.tsx` whenever playback audio URLs change or unmount.

### 4. Handler Stability (`src/App.tsx`)
- Memoized `handleSignIn`, `handleSignOut`, `handleSaveRecipe`, `handleDeleteRecipe`, `handleSavePreferences`, `updateReviewAudioUrl`, and `navigate` with `useCallback` to eliminate redundant callback allocations during form/step edits.

---

## Verified Benchmark Results (`tests/performanceBenchmark.test.ts`)
1. **Domain Math & Prompt Throughput:** 1,000 iterations × 4 domain functions (`resolveIngredientMeasurement`, `scaleIngredientsDeterministically`, `analyzeTranscriptUncertainties`, `buildRecipeImagePrompt`) completed in **well under 250 ms total**.
2. **Cache Deduplication & Hit Latency:** Concurrent identical requests coalesced to `1` upstream invocation; subsequent cache lookup executed in **< 5 ms**.
3. **Production Bundle Budget Check:** Programmatically verified `dist/index.html` and `dist/assets/` against size and lazy-loading rules inside Vitest.
