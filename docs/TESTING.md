# Testing Strategy & Execution Report — ANDAAZ SE

## 1. Test Commands

| Command | Purpose |
|---|---|
| `npm test` | Executes Vitest unit, security-validation, and live Gemini API integration suites |
| `npm run lint` | Runs TypeScript strict check (`tsc --noEmit`) |
| `npm run lint:rules` | Runs ESLint security rules check on `firestore.rules` |
| `npm run build` | Builds production client bundle via Vite (`vite build`) |
| `bun audit` | Audits dependency tree against `bun.lock` |

---

## 2. Executed Test Results (Verified)

Run timestamp: `2026-12-17T08:41:27Z` (`vitest v5.1.2`, Node `v22.24.0`).

| Suite / Check | Tests | Result | Notes |
|---|---:|---|---|
| `tests/measurements.test.ts` | 8 | **8 Passed** (13 ms) | Verifies explicit provenance, ingredient-specific densities (oil vs flour vs salt), non-fabrication of `thoda sa` / `zaroorat ke hisaab se`, katori ml calibration, `mutthi` range + `user_confirmed` upgrade, immutable serving scaling, zero/negative error handling, and fraction formatting. |
| `tests/transcriptAnalyzer.test.ts` | 2 | **2 Passed** (8 ms) | Verifies `[inaudible]` detection, qualitative Hinglish cue flagging, and empty/short transcript warnings. |
| `tests/apiIntegration.test.ts` | 6 | **6 Passed** (15,350 ms) | Verifies `/api/health` secret-free response, missing/tiny audio rejection (400), spoofed bash script masquerading as `.webm` rejection (400), payload bounds validation (400), and live `/api/recipes/extract` call with Hinglish cooking instructions via Gemini + deterministic resolution. |
| `gemini-3.5-transcribe` silent-audio probe | 1 | **Passed** (HTTP 422) | Sent a valid 1-second silent 16 kHz mono WAV buffer; service cleanly returned `422 No audible speech could be transcribed` without fabricating words. |
| `tsc --noEmit` | — | **Passed** | Exit code `0` after fixing `CulinaryImageKey` narrowing in `src/services/recipeRepository.ts`. |
| `eslint firestore.rules` | — | **Passed** | Exit code `0` (`@firebase/eslint-plugin-security-rules` flat recommended config). |
| `vite build` | — | **Passed** (951 ms) | Built `dist/` assets cleanly. |
| `bun audit` | 510 pkgs | **Passed** (146 ms) | `0` vulnerabilities found. |

---

## 3. Blocked / Manual-Only Verification Items

1. **Interactive Microphone Hardware Capture in Headless Linux**: `MediaRecorder` + `getUserMedia` permission states, live RMS waveform bars, and Google `signInWithPopup` Firestore round-trips require an interactive browser session with a microphone device and Google account login. Code paths are implemented in `src/hooks/useVoiceRecorder.ts` and `src/services/recipeRepository.ts`, and API boundaries are verified via automated tests.
2. **Firestore Security Rules Emulator Tests**: `security_spec.md` defines 12 adversarial "Dirty Dozen" payloads; `firestore.rules` passed `@firebase/eslint-plugin-security-rules` static validation and deployed via `DeployRules` RPC, though a local Firebase Emulator Suite is not installed in the sandbox to execute live emulator rejections.
