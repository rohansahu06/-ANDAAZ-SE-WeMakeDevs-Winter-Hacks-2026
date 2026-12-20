# Hackathon Submission Checklist — ANDAAZ SE

Use this checklist immediately before final hackathon submission. Items marked **[x]** are already verified in the local workspace; items marked **[ ]** require owner/external access or real-device capture.

---

## 1. Core Functionality & Product Polish
- [x] Full voice-first flow implemented: Record / Upload / Text → Transcript Review → Structured Extraction → Provenance & Clarification → Save → Library → Detail & Scaling
- [x] Core differentiator visible on Home, Transcript Review, Recipe Result, and Recipe Detail (*"Measurement intelligence that knows when it doesn't know"*)
- [x] Four explicit provenance states: `explicit`, `estimated`, `user_confirmed`, `unknown`
- [x] Deterministic density conversion and serving scaling (`src/domain/measurements.ts`) with non-linear advisories and unscaled `to taste` items
- [x] Honest empty/loading/error/success states across all views, including privacy notice in `RecipeDetailPage` when transcripts were omitted
- [x] Authentic family/archive photographs preserved and strictly distinguished from bundled AI reference images
- [x] Paid AI image generation gated off (`ENABLE_PAID_IMAGE_GENERATION="false"`)
- [ ] Run one complete live end-to-end smoke check with a real physical microphone in a quiet room

## 2. Authentication, Security & Privacy
- [x] Firebase Admin ID token auth enforced on `/api/audio/transcribe`, `/api/recipes/extract`, and `/api/recipes/image` (`/api/health` public)
- [x] Explicit project ID, placeholder, `exp`, `iat`, `uid`/`sub`, and production emulator-host guards in `server/src/auth/firebaseAuth.ts`
- [x] `firestore.rules` default-deny, verified-email mutation gating, `existsAfter`/`getAfter` batch checks, and `originalTranscript` tamper/redaction protection
- [x] `storeTranscriptHistory: false` clears both `originalTranscript` and `correctedTranscript` on save
- [x] Shared-device cleanup (`clearSessionState()`) runs on explicit and external sign-out
- [x] Client-side audio stays in memory; server processes uploads transiently (`multer.memoryStorage()`, `store: false`) with magic-byte validation
- [x] `Origin` / `Referer` / `Sec-Fetch-Site` checks, `415` JSON check, depth-16 prototype-key guard, `24 req/min` rate limiting, and prompt delimiter escaping
- [x] Zero secrets embedded in `dist/assets/*.js` and zero `.env` or service-account JSON files tracked
- [x] `bun audit` reports `0` known vulnerabilities
- [ ] Run Firestore Emulator rules suite with Java 11+: `firebase emulators:exec --only firestore "bun run test:rules"`
- [ ] Verify live Google Sign-In popup + live Firebase ID token acceptance/rejection against deployed/local runtime
- [ ] Deploy `firestore.rules` and `firestore.indexes.json` to target Firebase project (`firebase deploy --only firestore:rules,firestore:indexes`)

## 3. AWS Evidence & Deployment Honesty
- [x] Ready-to-deploy AWS configuration present (`amplify.yml`, `customHttp.yml`, `Procfile`, `docs/AWS_DEPLOYMENT.md`)
- [x] `README.md` and `docs/ARCHITECTURE.md` honestly distinguish **prepared AWS config** from **Firebase Auth/Firestore** and **Google Gemini API**
- [x] Zero unnecessary paid resources referenced (no NAT Gateway, Multi-AZ ALB, RDS, or S3 bucket required)
- [ ] *(Optional for live AWS submission)* Provision AWS Amplify Hosting (SPA) + single-instance Elastic Beanstalk Node.js 22 (`server.js`) using student credits / Free Tier
- [ ] *(If deployed)* Add live Amplify domain to Firebase Authorized Domains, set `APP_URL` / `ALLOWED_ORIGINS` / `VITE_API_BASE_URL`, verify `/api/health`, `401`, and `403` CORS checks, and record billing cleanup steps

## 4. Repository Cleanliness & Documentation
- [x] `README.md` accurate, concise, covers all core sections, and invents zero URLs, metrics, or user counts
- [x] `docs/ARCHITECTURE.md`, `docs/DEMO_SCRIPT.md`, `docs/AWS_DEPLOYMENT.md`, and `docs/SUBMISSION_CHECKLIST.md` aligned with current code
- [x] Reproducible credential-free CI workflow in `.github/workflows/ci.yml` pinned to Node `22` & Bun `1.4.5`
- [x] No temporary images left in `.aistudio/artifacts/`
- [ ] Choose and add a `LICENSE` file if open-sourcing the repository
- [ ] Confirm GitHub repository visibility, description, and topic tags before submitting URL

## 5. Screenshots, Demo Video & Final Accessibility Checks
- [ ] Capture genuine desktop & mobile screenshots (Home, Record Studio, Transcript Review, Recipe Result with 4 provenance badges, Clarification Dialog, Recipe Library, Recipe Detail scaled 4→8, Settings & Privacy)
- [ ] Record 3-minute demo video following [`docs/DEMO_SCRIPT.md`](DEMO_SCRIPT.md) (clearly label any prerecorded audio clip vs. live mic capture)
- [ ] Spot-check keyboard navigation (`Tab`, `Shift+Tab`, `Escape` focus trap), `200%` browser zoom, and screen-reader traversal (VoiceOver / NVDA) in real Chromium/Safari/Firefox
- [ ] Run Lighthouse desktop & mobile audit against the running app
- [ ] Paste real verified GitHub repository URL, demo video link, and (if deployed) live HTTPS URL into the hackathon submission form
