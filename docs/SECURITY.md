# Security Documentation & Threat Model — ANDAAZ SE

## 1. Threat Model

| Asset | Threat | Attack Surface | Impact | Mitigation | Verification |
|---|---|---|---|---|---|
| `GEMINI_API_KEY` | Key leakage in client bundle | Vite `VITE_*` env vars / API responses | Unauthorized API billing/abuse | Accessed strictly via server-side `process.env.GEMINI_API_KEY` in `server/src/ai/geminiClient.ts`; `/api/health` returns boolean only. | Inspected `vite.config.ts`, `dist/assets/*.js`, and `/api/health` test in `apiIntegration.test.ts`. |
| Audio Upload Endpoint | Malicious payload / spoofed executable / DoS | `POST /api/audio/transcribe` | Server memory exhaustion or arbitrary file ingestion | 20 MB Multer limit, 256-byte minimum, magic-byte container inspection (`WebM`, `OGG`, `WAV`, `MP3`, `MP4`, `FLAC`), IP rate limit (`24/min`). | Verified by `apiIntegration.test.ts` (spoofed bash script `.webm` blocked with HTTP 400). |
| AI Extraction Prompt | Prompt injection via spoken transcript | `POST /api/recipes/extract` | Model role override or malformed JSON crash | System instruction isolates transcript as untrusted data; output validated against strict JSON Schema + Zod `rawAiExtractionSchema`; `store: false`. | Verified by `schemas.ts` and `recipeExtractionService.ts`. |
| Saved Recipes & Preferences | Cross-user data access / shadow fields / tampering | Firestore `/recipes/{id}` & `/users/{uid}/preferences/settings` | PII/recipe theft or quota exhaustion | Deployed Eight-Pillar `firestore.rules`: global default-deny, `email_verified == true`, `ownerId == request.auth.uid`, immutable `originalTranscript` & `createdAt`, `.size()` bounds on every string & list. | Linted with `@firebase/eslint-plugin-security-rules` (`0` errors) and deployed via `DeployRules`. |
| HTTP Transport & Headers | Clickjacking / MIME sniffing / header leaks | Express server (`server/src/app.ts`) | Header injection or browser MIME attacks | `helmet` enabled (configured cleanly for AI Studio iframe embedding), JSON body cap (`512 KB`), centralized error handler stripping stack traces. | Verified in `server/src/app.ts` and Supertest responses. |

## 2. Data Privacy Controls

- **Zero Persistent Raw Audio Storage**: Audio blobs reside only in browser `Blob` memory for local playback and are streamed transiently with `store: false` to Gemini.
- **User Control**: Users can delete recordings before submission, disable original transcript retention in `SettingsPage`, and delete any saved Firestore recipe permanently.
- **Dependency Audit**: `bun audit` across 510 packages reported `0` known vulnerabilities.

## 3. Known Security Limitations

- AI Studio's Firestore `ProvisionFirebase` configuration uses client-side Firebase SDK with `firestore.rules` rather than server-side Firebase Admin SDK IAM credentials; security relies on Firebase Auth JWT verification (`email_verified == true`) and deployed Firestore security rules.
- Rate limiting uses in-memory `express-rate-limit` per server instance; multi-instance horizontal scaling would require a shared Redis store.
