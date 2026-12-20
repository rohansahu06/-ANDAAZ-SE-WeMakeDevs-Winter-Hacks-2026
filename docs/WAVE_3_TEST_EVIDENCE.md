# ANDAAZ SE — Wave 3 Test Evidence

**Execution Timestamp:** 2026-12-17 / 2026-12-18  
**Command:** `npm test` (`vitest run`)  
**Overall Result:** **8 test files passed, 52/52 tests passed**

---

## Suite-by-Suite Breakdown

| Test Suite | Passed / Total | Duration | Key Verified Coverage |
|---|---:|---:|---|
| `tests/measurements.test.ts` | 15 / 15 | 37 ms | Explicit vs estimated vs unknown provenance, ingredient-specific densities, calibrated `katoriMl`, zero-fabrication on Hinglish & Devanagari cues (`थोड़ा सा`, `स्वादानुसार`), immutable scaling, regional units (`pao`, `gaddi`, `gathi`, `कटोरी`, `मुट्ठी`), `CULINARY_UNIT_OPTIONS` parity |
| `tests/transcriptAnalyzer.test.ts` | 4 / 4 | 9 ms | Speech markers (`[inaudible]`), ultra-short transcript warnings, Romanized Hinglish uncertainty tokens, Devanagari Hindi vessel/vague cues (`कटोरी`, `थोड़ा सा`, `स्वादानुसार`, `अंदाज़ से`) |
| `tests/recipeImage.test.ts` | 7 / 7 | 225 ms | Dynamic 9-part DSLR food photography prompt builder, dish ambiguity gate, server-side binary signature verification (`PNG`/`JPEG`/`WEBP`), paid billing gate (`PAID_KEY_REQUIRED` 503 fallback without dropping recipe), regeneration rate limit & concurrency cache |
| `tests/apiIntegration.test.ts` | 6 / 6 | 12,240 ms | Express `/api/health`, strict audio MIME/magic-byte upload validation, non-blocking recipe extraction decoupled from image failure, real live Gemini Hinglish extraction with `GEMINI_API_KEY` |
| `tests/securityAndErrors.test.ts` | 10 / 10 | 840 ms | Origin rejection (`403`), `Sec-Fetch-Site: cross-site` write block (`403`), recursive prototype-pollution key rejection (`__proto__`, `constructor`, `prototype` -> `400`), multipart field bounds (`400`), ASCII control char + newline prompt-section injection flattening, permanent `400` fail-fast vs transient `503` fallback model recovery, `504` timeout handling, `413` oversized payload JSON, static `firestore.rules` security matrix |
| `tests/performanceBenchmark.test.ts` | 3 / 3 | 241 ms | 4,000 combined domain engine/prompt operations (`< 250 ms`), concurrent image request deduplication & cache-hit latency (`< 5 ms`), production `dist/` entry chunk size (`40.30 kB` raw / `10.95 kB` gzip) and lazy Firestore chunk isolation |
| `tests/fullAppJourney.test.ts` | 2 / 2 | 684 ms | Programmatic WCAG 2.2 AA contrast audit across 14 UI color pairs (`>= 4.5:1`), plus full multi-page stateful `App.tsx` journey (Home -> Settings pre-login `katoriMl = 180` calibration -> Written recipe validation & extraction -> Inline ingredient rename & error check -> Sign In preserving pre-login calibration -> Save -> Library -> Detail -> `aria-live` step tracking -> Sign-Out full memory purge) |
| `tests/e2eAndAccessibility.test.ts` | 5 / 5 | 77,700 ms | `useVoiceRecorder` permission denial, non-audio/oversized checks, full `MediaRecorder` lifecycle (`Start -> Pause -> Resume -> Stop -> Reset`), `TopBar` & `ClarificationDialog` Escape/focus trapping, inline add/rename/remove/clarify/scale E2E workflow, **live 10-dish multi-regional Hinglish & Devanagari Hindi Gemini extraction + DSLR prompt quality verification** |

---

## Supporting Static & Live Checks
- `npm run lint` (`tsc --noEmit` with strict mode enabled): **0 errors**
- `npm run lint:rules` (`eslint firestore.rules`): **0 errors**
- `bun audit`: **0 vulnerabilities across 510 packages**
- `npm run build`: **Succeeded in 978 ms**
- Live `GET http://localhost:3000/api/health`: **HTTP 200** (`status: "ok"`, `geminiConfigured: true`, `imageGenerationEnabled: false`)
- Live `GET http://localhost:3000/`: **HTTP 200**
