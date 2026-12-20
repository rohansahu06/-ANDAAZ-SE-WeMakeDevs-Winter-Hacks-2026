# Architecture Documentation — ANDAAZ SE

**Tagline:** *From Grandma's Andaaz to Perfect Measurements.*

> **AWS vs. Non-AWS Service Boundary:** This repository contains ready-to-deploy AWS hosting configuration (`amplify.yml`, `customHttp.yml`, `Procfile`, `VITE_API_BASE_URL`, exact-origin CORS preflight, and compiled `server.js`) documented in [`docs/AWS_DEPLOYMENT.md`](AWS_DEPLOYMENT.md). **No live AWS resources have been provisioned or verified from this build environment.** Authentication and database persistence run on **Firebase Authentication** and **Cloud Firestore**; speech transcription and structured recipe extraction run on the **Google Gemini API** (`@google/genai`).

---

## 1. System Architecture Diagram

```mermaid
flowchart TD
    User[Home Cook / Evaluator] -->|Voice / Audio File / Typed Notes| SPA[React 19 + Vite 8 SPA]

    subgraph Client[Client Layer - src/]
        REC[useVoiceRecorder.ts\nMediaRecorder + Web Audio AnalyserNode]
        DOM[measurements.ts & transcriptAnalyzer.ts\nDeterministic Density, Provenance & Scaling]
        UI[Lazy-Loaded Pages & Accessible Modals\nHome, Record, Transcript, Result, Library, Detail, Settings]
        FB_CLIENT[Firebase Web SDK\nGoogle Sign-In + Firestore Client]
    end

    SPA --> UI
    UI --> REC
    UI <--> DOM
    UI --> FB_CLIENT

    subgraph Backend[Express 4 API - server.ts / server.js]
        SEC[Helmet + Exact-Origin/Referer/Sec-Fetch-Site\nJSON 512 KB + 415 Content-Type + Depth-16 Proto Guard\n24 req/min Rate Limit]
        AUTH[firebaseAuth.ts\nFirebase Admin ID Token Verification\nGoogle Secure Token X.509 Certs]
        AUD[audioValidation.ts\nMulter Memory <= 20 MB + Magic-Byte Check]
        TR[transcriptionService.ts\ngemini-3.5-transcribe, store: false]
        EX[recipeExtractionService.ts\ngemini-4-hydrogen -> gemini-3.5-flash-lite]
        IMG[recipeImageService.ts\nPaid Gate = false by default, 30m LRU Cache]
    end

    UI -->|POST /api/audio/transcribe + Bearer ID Token| SEC
    UI -->|POST /api/recipes/extract + Bearer ID Token| SEC
    UI -->|POST /api/recipes/image + Bearer ID Token| SEC
    UI -->|GET /api/health - Public| Backend

    SEC --> AUTH
    AUTH --> AUD --> TR
    AUTH --> EX --> DOM
    AUTH --> IMG

    TR -->|Server-side HTTPS| GEM[Google Gemini API]
    EX -->|Server-side HTTPS| GEM
    FB_CLIENT -->|Verified Owner Rules| FS[(Cloud Firestore\nrecipes / recipeImages / preferences)]
```

---

## 2. Layer Responsibilities

### 2.1 Frontend (`src/`)
- **Entry & Shell (`src/App.tsx`, `src/components/TopBar.tsx`):** Single-page React application with client-state view switching (`home`, `record`, `transcript`, `result`, `library`, `detail`, `settings`). All secondary pages and `firebase-firestore` load lazily via `React.lazy` to keep the landing bundle small (`56.90 kB` raw / `14.84 kB` gzip). *(Note: because navigation uses React state rather than nested History URLs, refreshing the browser returns to the Home view.)*
- **Voice Studio (`src/pages/RecordStudioPage.tsx`, `src/hooks/useVoiceRecorder.ts`):** Captures live microphone audio (`echoCancellation`, `noiseSuppression`, `autoGainControl`), enforces `19 MB` / `15 min` client guards, throttles waveform metering to `>= 70 ms`, detaches `onstop`/`onerror` handlers before `.stop()` on reset, stops acquired tracks immediately if unmounted while permission is pending, and supports audio file upload (`<= 20 MB`) or direct written Hindi/English/Hinglish text input.
- **Human Review & Result (`src/pages/TranscriptReviewPage.tsx`, `src/pages/RecipeResultPage.tsx`, `src/components/ClarificationDialog.tsx`):** Separates read-only `originalTranscript` from editable `correctedTranscript`, highlights qualitative expressions, renders 4-state measurement provenance (`explicit`, `estimated`, `user_confirmed`, `unknown`), and allows non-blocking clarification and `katori` calibration (`60–400 ml`, default `150 ml`).
- **Library, Cooking Detail & Settings (`src/pages/RecipeLibraryPage.tsx`, `src/pages/RecipeDetailPage.tsx`, `src/pages/SettingsPage.tsx`):** Provides debounced search, language filter, sorting, cursor-based pagination (`orderBy('updatedAt', 'desc')` + `startAfter`), deterministic serving scaling with non-linear advisories, per-user preference rollback on failed writes, shared-device session cleanup (`clearSessionState()` on explicit and external sign-out), and an explicit privacy notice when `storeTranscriptHistory` is disabled.

### 2.2 Backend & API Routing (`server.ts`, `server/src/`)
Single entry point serves Express API routes, Vite dev middleware in development, and built `dist/` static files in production (`PORT`, default `3000` locally; compiled via `esbuild` to `server.js` for production with zero runtime `tsx` dependency).

| Route | Auth | Purpose | Key Limits / Protections |
|---|---|---|---|
| `GET /api/health` | Public | Liveness & config probe (`geminiConfigured`, `paidImageGenerationEnabled`) | Returns no secrets |
| `POST /api/audio/transcribe` | Firebase ID Token (`401`) | Verbatim multilingual audio transcription (`gemini-3.5-transcribe`, `v1beta`, `store: false`) | `multipart/form-data`, `1` file `<= 20 MB`, `>= 256 B`, magic-byte check (`WebM`, `OGG`/`application/ogg`, `WAV`, `MP3`, `MP4/M4A`, `FLAC`), `45s` timeout |
| `POST /api/recipes/extract` | Firebase ID Token (`401`) | Structured recipe extraction (`gemini-4-hydrogen` `10s` fast-fail → `gemini-3.5-flash-lite` `25s` fallback) | `Content-Type: application/json` (`415`), `512 KB` limit (`413`), Zod validation, prompt delimiter escaping, deterministic post-processing |
| `POST /api/recipes/image` | Firebase ID Token (`401`) | Generates 9-part photography prompt plan; live pixel generation gated off (`ENABLE_PAID_IMAGE_GENERATION="false"`) | Returns `503 PAID_KEY_REQUIRED` when gated off; `uid:recipeId` regen quota (`3 / 15 min`), `64`-entry `30m` LRU cache, `inFlightRequests` deduplication |

All AI endpoints enforce `24 req/min` rate limiting, `res.on('close')` client-disconnect abort propagation via `{ timeout_ms, signal }`, exact-origin CORS preflight (`Authorization` allowed), `Origin` / `Referer` / `Sec-Fetch-Site: cross-site` checks (`403`), and recursive depth-16 own-property prototype-key rejection (`__proto__`, `constructor`, `prototype`).

### 2.3 Authentication & Authorization (`server/src/auth/firebaseAuth.ts`)
- **Token Verification:** Uses `firebase-admin` v14.7.0 `verifyIdToken()` against Google's official **Secure Token X.509 certificate endpoint** (`UrlKeyFetcher` → `https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com`) — **not** generic OAuth access tokens and **not** JWKS. No service-account JSON key is required for verification.
- **Explicit Hardening Checks:**
  - `resolveAndValidateFirebaseProjectId()` validates format and rejects missing/placeholder project IDs; verifies reused `getApps()[0]` matches the expected project ID.
  - Rejects `FIREBASE_AUTH_EMULATOR_HOST` when `NODE_ENV=production` (`HTTP 503`).
  - `validateDecodedFirebaseIdTokenClaims()` explicitly checks finite numeric `exp` and `iat`, non-expired `exp`, `iat <= now + 300s`, and trimmed `uid` (`1..128` chars) matching `sub`.
  - Upstream cert-fetch/network failures raise `FirebaseAuthUnavailableError` (`HTTP 503`) without leaking URLs, tokens, or stack traces.
- **Documented Upstream Limitation:** `firebase-admin` v14.7.0's `UrlKeyFetcher` caches certificates strictly by `cache-control: max-age` without proactive refresh on unknown `kid`, lacks refresh deduplication, and treats non-numeric `max-age` as `NaN`. Do **not** recreate the Admin app on attacker-controlled unknown `kid`.

### 2.4 Persistence, Atomic Batches & Rules (`firebase-blueprint.json`, `firestore.rules`, `firestore.indexes.json`)
- **Collections:** `/recipes/{recipeId}`, `/recipeImages/{imageId}`, `/users/{userId}/preferences/settings`.
- **Atomic Operations (`src/services/recipeRepository.ts`):** Saves and deletes commit recipe + image documents atomically via `writeBatch`; reads paginate via `orderBy('updatedAt', 'desc')` + `startAfter` cursor (`firestore.indexes.json` defines composite `(ownerId ASC, updatedAt DESC)` indexes).
- **Security Rules (`firestore.rules`):** Default-deny, `ownerId == request.auth.uid`, verified-email mutation gating, immutable `id` / `ownerId` / `createdAt` / `recipeId`, `existsAfter` / `getAfter` checks for batched image writes, and `originalTranscript` tamper protection (may remain unchanged or be cleared strictly to `''` when `storeTranscriptHistory === false`).
- **Privacy Behavior:** Audio stays in browser memory and transient server RAM (`multer.memoryStorage()`, `store: false`) — never persisted to disk, S3, or Firestore.

---

## 3. Environment Variables Reference

| Variable | Scope | Purpose / Default |
|---|---|---|
| `GEMINI_API_KEY` | Server-only | Gemini API credential (never prefix with `VITE_`) |
| `FIREBASE_PROJECT_ID` | Server | Project ID for ID token verification (defaults to `firebase-applet-config.json`) |
| `APP_URL` | Server | Primary trusted frontend origin (no trailing slash) |
| `ALLOWED_ORIGINS` | Server | Comma-separated exact extra origins (e.g., Amplify Hosting URL) |
| `ALLOW_PREVIEW_ORIGINS` | Server | `"false"` default; keep `"false"` in production |
| `ALLOW_PREVIEW_IFRAME` | Server | `"false"` default (`X-Frame-Options: SAMEORIGIN`) |
| `ENABLE_PAID_IMAGE_GENERATION` | Server | **`"false"` default** (keeps paid image calls disabled) |
| `GEMINI_IMAGE_MODEL` | Server | Optional model override when paid image generation is approved |
| `PORT` | Server | HTTP port (`3000` default; platform-assigned in cloud) |
| `VITE_API_BASE_URL` | Client build-time | Backend API origin for split Amplify/EB hosting (`""` for same-origin) |

---

## 4. Target AWS Deployment Mapping (Prepared, Not Yet Deployed)

See [`docs/AWS_DEPLOYMENT.md`](AWS_DEPLOYMENT.md) for full steps and cleanup commands:
- **AWS Amplify Hosting** (`amplify.yml`, `customHttp.yml`): builds and serves the React/Vite static SPA over HTTPS with security headers and pinned Bun `1.4.5`.
- **AWS Elastic Beanstalk — Single Instance, Node.js 22** (`Procfile`): runs `NODE_ENV=production node server.js` with `/api/health` checks. Avoids Application Load Balancer, NAT Gateway, S3, and RDS charges.
- **Amazon CloudWatch Logs**: captures sanitized server stdout/stderr with recommended 7–14 day retention.

---

## 5. Key Architectural Trade-Offs

1. **Deterministic Math in Code vs. LLM Math:** Density conversion, ranges, fraction formatting, and scaling execute locally in `src/domain/measurements.ts` (`<1 ms`, zero extra API calls, no hallucinated weights).
2. **Transient Audio (`store: false`) vs. S3 Bucket:** Keeps storage cost at `$0` and avoids storing private family voice recordings on cloud storage; trade-off is that raw audio cannot be replayed after browser refresh.
3. **Fast-Fail Model Fallback:** `10s` timeout on `gemini-4-hydrogen` with automatic fallback to `gemini-3.5-flash-lite` prevents hanging requests during upstream `503` spikes.
4. **No Custom Crypto Verifier:** Reuses official `firebase-admin` v14.7.0 verification with explicit claim checks instead of maintaining brittle custom JWT/X.509 parsing.
