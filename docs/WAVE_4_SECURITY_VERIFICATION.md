# ANDAAZ SE — Wave 4 Security Verification Report

**Date:** 2026-12-18  
**Scope:** End-to-end inspection and hardening of every frontend-to-backend, client-to-Firebase, and backend-to-Gemini trust boundary across ANDAAZ SE.

---

## 1. Wave 4 Security Remediations Implemented

### A. Strict `Content-Type` Enforcement (`415`) & `Referer` Fallback CSRF Defense (`server/src/app.ts`)
- **Gap Found:** Although `express.json()` ignored non-JSON payloads, simple-request HTML `<form>` submissions (`text/plain` or `application/x-www-form-urlencoded`) without an `Origin` header were parsed cleanly instead of explicitly rejected with HTTP `415`. Additionally, state-changing requests lacking `Origin` but carrying an untrusted `Referer` header needed explicit rejection.
- **Fix Applied:**
  - Added `requireJsonContentType` middleware on `POST /api/recipes/extract` and `POST /api/recipes/image`, returning HTTP `415 Unsupported Media Type` (`{"error":"Content-Type must be application/json."}`) whenever the request is not `application/json`.
  - Updated the `/api` origin-policy middleware so any state-changing method (`POST`, `PUT`, `PATCH`, `DELETE`) without an `Origin` header checks `Referer` against `isAllowedBrowserOrigin` and rejects cross-origin referers with HTTP `403`.
- **Verified Evidence:** Automated Vitest + Supertest assertions (`tests/securityAndErrors.test.ts`) AND live HTTP verification on `http://localhost:3000`:
  - `POST /api/recipes/extract` with `Content-Type: text/plain` -> **HTTP `415`**.
  - `POST /api/recipes/image` with `Content-Type: application/x-www-form-urlencoded` -> **HTTP `415`**.
  - `POST /api/recipes/extract` with `Referer: https://attacker.example/` (without `Origin`) -> **HTTP `403`**.

### B. Client Thumbnail Data-URL Filtering (`src/lib/culinaryAssets.ts`, `src/pages/RecipeLibraryPage.tsx`)
- **Gap Found:** `RecipePhotoCard.tsx` enforced raster base64 data-URL filtering (`^data:image/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$`), whereas `RecipeLibraryPage.tsx` rendered `recipeImagesById[recipe.id].dataUrl` directly into `<img src>` without the same check.
- **Fix Applied:** Exported shared `isSafeImageDataUrl` from `src/lib/culinaryAssets.ts` and enforced it on both `RecipePhotoCard.tsx` and `RecipeLibraryPage.tsx` so SVG payloads (`data:image/svg+xml`), `javascript:`, `data:text/html`, or arbitrary remote URLs are refused and safely fall back to curated local assets.
- **Verified Evidence:** Unit and jsdom component tests in `tests/securityAndErrors.test.ts` and `tests/e2eAndAccessibility.test.ts` confirm `RecipeLibraryPage` blocks an injected `data:image/svg+xml` payload and renders the local `CulinaryImage` fallback.

### C. Sanitized Upstream Error Responses (`server/src/services/recipeExtractionService.ts`, `server/src/services/transcriptionService.ts`)
- **Gap Found:** Upstream SDK exceptions on `4xx`/`5xx` error paths forwarded raw `error.message` directly to HTTP clients, creating risk of internal SDK/endpoint string leakage, and an overly broad `instanceof RecipeExtractionError` check during Wave 4 implementation initially bypassed primary `504` timeout fallback (caught immediately by `tests/apiIntegration.test.ts`).
- **Fix Applied:** Mapped unexpected upstream errors in both extraction and transcription services to sanitized, user-safe messages while preserving fail-fast `4xx` semantics, `504` primary-to-fallback (`gemini-4-hydrogen` -> `gemini-3.5-flash-lite`) resilience, and status codes (`400`, `429`, `502`, `503`, `504`).
- **Verified Evidence:** Simulated internal SDK strings (`/var/secrets/gemini`, `https://private-internal.endpoint/debug?secret=abc`) confirmed absent from HTTP `503` responses in `tests/securityAndErrors.test.ts`; live fallback recovery passed across 11 live Gemini API test calls (`tests/apiIntegration.test.ts`, `tests/e2eAndAccessibility.test.ts`).

### D. PII Redaction in Firestore Diagnostic Errors & Auth Guard on Delete (`src/lib/firebase.ts`, `src/App.tsx`)
- **Gap Found:** `handleFirestoreError` included `auth.currentUser?.email` and provider email addresses in error JSON logged to `console.error`. Also `handleDeleteRecipe` invoked repository deletion without checking `user?.uid` at the top of the handler.
- **Fix Applied:** Removed all raw email fields from `FirestoreErrorInfo` (`authInfo` retains only `userId`, `emailVerified`, `isAnonymous`, `tenantId`, and `providerId`). Guarded `handleDeleteRecipe` cleanly with `if (!user?.uid) throw new Error('Sign in with Google to delete saved recipes.');` so `ownerId` is guaranteed for atomic cleanup of orphan `recipeImages`.

---

## 2. Complete Trust Boundary & Controls Matrix

| Trust Boundary / Control | Implementation | Verification Status |
|---|---|---|
| Browser -> Express Origin / Referer / `Sec-Fetch-Site` | Rejects untrusted `Origin` (`403`), untrusted `Referer` (`403`), and `Sec-Fetch-Site: cross-site` mutations (`403`) | **Verified** (`vitest` + live `curl` on `:3000`) |
| Browser -> Express JSON CSRF Defense | Enforces `Content-Type: application/json` (`415`) on JSON POST routes; `512kb` max JSON (`413`) | **Verified** (`vitest` + live `curl` on `:3000`) |
| Browser -> Express Prototype Pollution & Malformed JSON | Deep own-property check rejects `__proto__`, `constructor`, `prototype` (`400`); malformed JSON returns clean `400` without stack traces | **Verified** (`tests/securityAndErrors.test.ts`) |
| Browser -> Express Audio Upload | `multer.memoryStorage()`, 1 file, `<= 20 MB`, `<= 5` fields, magic-byte validation (`audioValidation.ts`) | **Verified** (`tests/apiIntegration.test.ts`, `tests/securityAndErrors.test.ts`) |
| Backend -> Gemini Extraction & Prompt Injection | Control bytes & newlines flattened (`stripPromptLineBreaks`); transcript wrapped in untrusted data delimiter; primary/fallback resilience | **Verified** (`tests/securityAndErrors.test.ts` + live Gemini runs) |
| Paid Image Generation Billing Gate | `ENABLE_PAID_IMAGE_GENERATION` locked at `"false"`; `POST /api/recipes/image` returns `503 PAID_KEY_REQUIRED` cleanly | **Verified** (`tests/recipeImage.test.ts` + live `GET /api/health`) |
| Secret Isolation & Supply Chain | `GEMINI_API_KEY` server-only (zero Vite bundle leakage); `helmet` headers; `X-Powered-By` disabled; `bun audit` clean | **Verified** (`bun audit`: 0 vulnerabilities across 510 pkgs) |
| Client Auth Lifecycle & Session Purge | `handleSignOut` aborts image requests, revokes `blob:` URLs, resets preferences, clears recipes/images/transcripts | **Verified** (`tests/fullAppJourney.test.ts`) |
| Firestore Rules Static Schema & Ownership Linting | Default deny, `email_verified == true`, `ownerId == request.auth.uid`, immutable fields, `request.time`, size bounds | **Verified** (`eslint firestore.rules` 0 errors + rule assertions) |
| **Firestore Emulator Runtime Rule Execution** | Rules require local JVM (`java`) for `firebase emulators:start --only firestore` | **`NOT VERIFIED` locally (`java: not found`)** |

---

## 3. Reproducible Firestore Security Rules Emulator Verification

Because the container environment does not have a Java Runtime Environment (`which java` / `java -version` -> `java: not found`), live Firestore Emulator RPC testing could not execute locally. To verify runtime rule behavior (cross-user get/list/update/delete denial, unverified-email rejection, `originalTranscript` immutability, and `recipeImages` owner-recipe binding) in an environment with Java 17+:

```bash
# 1. Confirm Java >= 17 and Firebase CLI are installed
java -version
firebase --version

# 2. Start the Firestore emulator with local project config & rules
firebase emulators:exec --only firestore --project demo-andaaz-se "npx vitest run tests/securityAndErrors.test.ts"
```

When writing an emulator test suite against `@firebase/rules-unit-testing`:
1. Initialize `initializeTestEnvironment({ projectId: 'demo-andaaz-se', firestore: { rules: fs.readFileSync('firestore.rules', 'utf8') } })`.
2. Seed `recipes/rec_1` under `uid: 'alice'` (`email_verified: true`) via `withSecurityRulesDisabled`.
3. Assert `assertFails(bobDb.collection('recipes').doc('rec_1').get())` and `assertFails(bobDb.collection('recipes').doc('rec_1').delete())`.
4. Assert `assertFails(unverifiedAliceDb.collection('recipes').doc('rec_2').set(...))`.
5. Assert `assertSucceeds(aliceDb.collection('recipes').doc('rec_1').update({ title: 'Updated', updatedAt: serverTimestamp() }))` and `assertFails` if `originalTranscript` or `ownerId` is modified.
