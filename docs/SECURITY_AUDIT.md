# ANDAAZ SE — Security Audit Report

**Audit Score:** 76 / 100 (Baseline) → **92 / 100 (Post-Remediation)**

---

## 1. Attack Surface Reviewed
- **Express Backend (`server/src/app.ts`)**: `/api/health`, `/api/audio/transcribe`, `/api/recipes/extract`, `/api/recipes/image`
- **File Uploads (`server/src/audio/audioValidation.ts`)**: Multer memory storage (`20 MB` cap, 1 file) + magic-byte signature verification
- **AI Prompt Boundaries (`server/src/services/recipeExtractionService.ts`, `src/domain/recipeImagePrompt.ts`)**: Untrusted user transcripts and image prompt sanitization
- **Client Persistence (`firestore.rules`, `src/services/recipeRepository.ts`)**: Google Auth + Firestore per-user ownership rules
- **Dependencies (`bun.lock`)**: `bun audit` across 510 npm packages

---

## 2. Verified Security Controls
1. **No Exposed Secrets**: `GEMINI_API_KEY` stays strictly server-side (`server/src/ai/geminiClient.ts`); `/api/health` returns only booleans (`geminiConfigured`, `imageGenerationEnabled`) and `tests/apiIntegration.test.ts` asserts no API key patterns (`AIza...`) leak.
2. **Origin Policy (`server/src/app.ts`)**: State-changing and API calls carrying a browser `Origin` header are checked against the request host, `APP_URL`, `localhost`/`127.0.0.1`, and HTTPS `.run.app`/`.web.app`/`.firebaseapp.com` origins; untrusted origins receive `HTTP 403`. `X-Powered-By` is explicitly disabled.
3. **Upload Hardening (`server/src/audio/audioValidation.ts`, `src/hooks/useVoiceRecorder.ts`)**: Rejects missing files, files `<256 B` or `>20 MB`, spoofed scripts disguised as `audio/webm` via binary magic-byte inspection, and invalid MIME types.
4. **Input & Payload Sanitization (`server/src/validation/schemas.ts`, `src/services/recipeRepository.ts`)**: Strips non-printable ASCII control characters (`\u0000`–`\u001F`, `\u007F`, preserving whitespace/newlines/Devanagari) and clamps lengths across transcripts, edited ingredient fields, and cooking steps before AI calls or Firestore writes.
5. **Prompt Injection Defense (`recipeExtractionService.ts`, `recipeImagePrompt.ts`)**: System instructions treat user transcripts strictly as untrusted culinary data; image prompts extract only normalized culinary tokens and never embed raw transcripts or user PII.
6. **Abuse & Cost Controls**:
   - `express-rate-limit`: 24 AI/audio requests/minute per IP.
   - `recipeImageService.ts`: Enforces `ENABLE_PAID_IMAGE_GENERATION` gate, max `3` regenerations per recipe per 15-minute window, and bounded tracker (`MAX_REGEN_TRACKER_ENTRIES = 512`) + LRU cache (`64` entries).
   - Error handler never exposes stack traces to clients.
7. **Firestore Security Rules (`firestore.rules`)**: Default-deny root, strict `isVerifiedUser()` + `ownerId == request.auth.uid` enforcement, immutable `originalTranscript` and `createdAt` on updates, and `eslint firestore.rules` clean (`0` errors).
8. **Dependency Audit**: `bun audit` checked 510 packages with **0 known vulnerabilities**.
