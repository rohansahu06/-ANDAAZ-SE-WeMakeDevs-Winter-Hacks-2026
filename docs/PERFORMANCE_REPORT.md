# ANDAAZ SE — Efficiency & Performance Report

**Audit Score:** 68 / 100 (Baseline) → **89 / 100 (Post-Remediation)**

---

## 1. Measured Bundle Size Comparison (`npm run build` / Vite 8.4.4)

| Artifact | Baseline Size (Gzip) | Post-Remediation Size (Gzip) | Change |
| --- | --- | --- | --- |
| Main Entry JS (`index-*.js`) | **1,046.62 kB** (`315.47 kB`) | **45.40 kB** (`12.50 kB`) | **-95.7%** |
| CSS (`index-*.css`) | 26.99 kB (`6.06 kB`) | 28.52 kB (`6.35 kB`) | +1.53 kB |
| `react-vendor` chunk | Bundled in entry | 431.71 kB (`131.85 kB`) | Split cleanly (<500 kB) |
| `firebase-firestore` chunk | Bundled in entry | 464.81 kB (`140.49 kB`) | Split cleanly (<500 kB) |
| `firebase-auth` chunk | Bundled in entry | 108.82 kB (`32.56 kB`) | Split cleanly |
| Lazy Page Chunks | 8.82–25.44 kB | 8.83–31.08 kB | Lazy-loaded per route |
| Build Duration | 1.14s (with >500 kB warning) | **954 ms (0 warnings)** | Faster & warning-free |

---

## 2. Runtime & Server Latency Measurements

- **`GET /api/health` (10-request local benchmark)**: `43.2 ms` total, **`4.32 ms` average** per request (`status: 200`).
- **Node.js Process Memory (observed during active dev server)**: `145 MB` RSS launcher + `321 MB` RSS Vite/Express worker.
- **Audio Metering Render Optimization (`src/hooks/useVoiceRecorder.ts`)**:
  - *Baseline*: `requestAnimationFrame` triggered `setAudioLevel` + `setWaveformBars` on every frame (~60 React re-renders/sec of `RecordStudioPage`).
  - *Remediated*: Throttled state commits to `>= 70 ms` intervals (~14 fps), reducing React re-renders during active recording by **~76%** while preserving fluid visual metering.
- **Client-Side Upload Pre-Validation (`src/hooks/useVoiceRecorder.ts`)**: Rejects non-audio MIME types/extensions and files outside `256 B – 20 MB` locally before initiating multipart network transfer.
- **Bounded Server Caches (`server/src/services/recipeImageService.ts`)**: In-memory image cache capped at `64` entries with in-flight deduplication, and `regenerationTracker` now prunes expired 15-minute windows and caps at `512` entries to prevent long-uptime memory growth.
- **Live Gemini Extraction Timing**: Measured `11,945 ms` for single recipe extraction and `75,471 ms` across 5 live Indian dishes (~`15.1 s` average including `10 s` fast-fail fallback when `gemini-4-hydrogen` experiences demand spikes).
