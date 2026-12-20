# ANDAAZ SE — AWS Deployment Guide & Cost-Safe Architecture

> **Status:** Deployment configuration files (`amplify.yml`, `customHttp.yml`, `Procfile`, `VITE_API_BASE_URL`, exact-origin CORS preflight, and compiled `server.js`) are **implemented and locally verified**. Live AWS provisioning has **NOT** been executed from this container because the AWS CLI (`aws`, `eb`, `amplify`), AWS credentials, and account region are unavailable here.

## 1. Lowest-Cost Suitable AWS Architecture

| Component | Recommended Service | Role | Cost / Free-Tier Consideration |
|---|---|---|---|
| **Frontend (SPA)** | **AWS Amplify Hosting** | Builds and serves `dist/` over HTTPS with SPA rewrites and `customHttp.yml` headers | Amplify free tier covers build minutes & data transfer for low hackathon traffic; monitor bandwidth beyond free tier |
| **Backend (API)** | **AWS Elastic Beanstalk (Single Instance, Node.js 22)** | Runs compiled `NODE_ENV=production node server.js` (`Procfile`), serving `/api/health`, `/api/audio/transcribe`, `/api/recipes/extract`, `/api/recipes/image` | Single `t3.micro` / `t2.micro` avoids Load Balancer and NAT Gateway charges; Free Tier eligibility depends on account age/region/student credits |
| **Logs & Monitoring** | **Amazon CloudWatch Logs** | Captures stdout/stderr server errors (sanitized, no API keys or transcripts logged) | Set a short log retention (e.g., 7–14 days) to keep storage cost minimal |
| **Auth & Database** | **Firebase Authentication & Cloud Firestore** (existing) | Private per-user recipe library, calibrated preferences, and verified-email ownership rules | Remains on Firebase; do not migrate unnecessarily |
| **AI Speech & Extraction** | **Google Gemini API** (existing, server-side only) | `gemini-3.5-transcribe` + `gemini-4-hydrogen` / `gemini-3.5-flash-lite` | Billed via `GEMINI_API_KEY` quota; keep `ENABLE_PAID_IMAGE_GENERATION="false"` unless paid image billing is approved |
| **Audio Storage (Optional S3)** | **Not Implemented** | Current backend processes uploaded audio transiently in RAM (`multer.memoryStorage()`, 20 MB max) and discards it immediately after transcription | Avoids S3 storage charges and public-exposure risk unless long-term audio archival with explicit user consent is added later |

> **Do NOT provision** NAT gateways, Multi-AZ Application Load Balancers, oversized EC2 instances, or duplicate environments for an MVP/hackathon demo.

## 2. Environment Variables

### Backend (AWS Elastic Beanstalk Environment Properties)
- `NODE_ENV`: `production`
- `PORT`: `8080` (or platform-assigned port; `server.js` reads `process.env.PORT`)
- `GEMINI_API_KEY`: `<set securely in Elastic Beanstalk properties — never commit>`
- `APP_URL`: `https://<your-amplify-domain>` (exact frontend origin; no trailing slash)
- `ALLOWED_ORIGINS`: optional comma-separated exact extra origins (e.g., custom domain)
- `ALLOW_PREVIEW_ORIGINS`: `false` (keep `false` in production)
- `ALLOW_PREVIEW_IFRAME`: `false` (keep `false` in standalone production)
- `ENABLE_PAID_IMAGE_GENERATION`: `false` (unless billing-approved)
- `GEMINI_IMAGE_MODEL`: `gemini-3.1-flash-lite-image`
- `FIREBASE_PROJECT_ID`: optional override (defaults to `projectId` in `firebase-applet-config.json`; verifies Firebase ID tokens via Google's Secure Token X.509 certificate endpoint — no service-account JSON key required)

### Frontend (AWS Amplify Hosting Environment Variables)
- `VITE_API_BASE_URL`: `https://<your-elastic-beanstalk-or-custom-api-domain>` (no trailing slash; **never** put secrets in `VITE_*` variables)

> **Important:** In Firebase Console → Authentication → Settings → **Authorized domains**, add your live AWS Amplify domain (`<branch>.<app-id>.amplifyapp.com` or custom domain) so Google Sign-In popups succeed.

## 3. Manual Owner Deployment Steps

### Step A — Verify Build Locally
```bash
bun install --frozen-lockfile
bun run lint
bun run lint:code
bun run lint:rules
bun run build   # produces dist/ and server.js
bun run test
```
*(Firestore Emulator rules tests require Java 11+ and Firebase CLI: `firebase emulators:exec --only firestore "bun run test:rules"`.)*

### Step B — Deploy Backend to AWS Elastic Beanstalk (Single Instance)
1. Ensure you have installed the AWS CLI / EB CLI locally and authenticated via `aws configure sso` (do **not** paste access keys into chat or git).
2. Confirm your target region (e.g., `ap-south-1` for Mumbai or your student credit region) and check Free Tier / credit balance in AWS Billing Console.
3. Build the server bundle (`bun run build:server`), create a deployment bundle containing `server.js`, `package.json`, `bun.lock`, `Procfile`, and `dist/` (optional for health checks / single-host fallback).
   - **Note:** Because `package.json` uses `"start": "NODE_ENV=production node server.js"` and `esbuild` bundles all local `.ts` code into `server.js`, `tsx` is **not** required in production! Install runtime dependencies only with Bun (`bun install --production --frozen-lockfile`) or ensure Elastic Beanstalk installs production dependencies consistently from `bun.lock`.
4. Set environment properties from Section 2 in Elastic Beanstalk Configuration → Software.
5. Configure the Health Check path to `/api/health` (expects HTTP `200`).
6. Deploy `firestore.indexes.json` via `firebase deploy --only firestore:indexes` (required for `ownerId + updatedAt DESC` recipe library and image pagination queries).
7. Enable HTTPS on your API domain (via custom domain + ACM certificate or API Gateway/CloudFront HTTP origin if needed) before pointing Amplify's `VITE_API_BASE_URL` to it — browsers block mixed `http://` API calls from an `https://` Amplify page.

### Step C — Deploy Frontend to AWS Amplify Hosting
1. Connect your GitHub repository in the AWS Amplify Console.
2. Amplify automatically detects `amplify.yml` (installs pinned Bun v1.4.5, runs `bun install --frozen-lockfile`, builds with `bunx vite build` → `dist/`) and `customHttp.yml`.
3. Add the SPA rewrite rule in Amplify Hosting → **Rewrites and redirects**:
   - Source: `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>`
   - Target: `/index.html`
   - Type: `200 (Rewrite)`
4. Set `VITE_API_BASE_URL` to your HTTPS backend origin and trigger a deploy.
5. Add the Amplify HTTPS origin to your backend's `APP_URL` / `ALLOWED_ORIGINS` and to Firebase Authorized Domains.

### Step D — Production Verification Checklist (Run After Live Deploy)
- `curl -i https://<backend>/api/health` → HTTP `200`, `status: "ok"`, `geminiConfigured: true`
- `curl -i -X OPTIONS https://<backend>/api/recipes/extract -H "Origin: https://<amplify-domain>" -H "Access-Control-Request-Headers: Content-Type, Authorization"` → HTTP `204`, exact `Access-Control-Allow-Origin: https://<amplify-domain>`, allows `Authorization`
- `curl -i -X POST https://<backend>/api/recipes/extract -H "Content-Type: application/json" -d '{"transcript":"test"}'` → HTTP `401` (authentication required)
- `curl -i -X POST https://<backend>/api/recipes/extract -H "Origin: https://evil.example.com" -H "Content-Type: application/json" -d '{"transcript":"test"}'` → HTTP `403`, no CORS header
- Open `https://<amplify-domain>` in a real browser: verify Google Fonts, Google Sign-In popup, microphone permission/recording, authenticated audio transcription, recipe extraction, clarification dialog, Firestore save/reload/paginate/scale, delete, and sign-out purge.
- Check CloudWatch logs for errors and ensure no API keys, ID tokens, or raw transcripts appear.

## 4. Audio Retention & Privacy Policy (Actual Behavior)
- Recordings stay in browser memory (`blob:` URL) until submitted, discarded, or the page unmounts (all object URLs are revoked and mic tracks stopped).
- Uploaded audio (`<= 20 MB`) is held **only in transient server RAM** (`multer.memoryStorage()`), validated by magic bytes, sent directly to Gemini for transcription, and immediately eligible for garbage collection once the HTTP response finishes. **No audio files are written to disk, S3, or Firestore.**
- Saved recipes and user preferences are private to the verified authenticated owner (`firestore.rules` default-deny + `ownerId == request.auth.uid`). Disabling transcript storage in Settings (`storeTranscriptHistory: false`) clears both `originalTranscript` and `correctedTranscript` when saving while keeping structured recipe data intact.

## 5. AWS Cleanup Commands (Avoid Ongoing Charges)
After hackathon judging concludes:
- Elastic Beanstalk: `eb terminate <environment-name>` (or delete the environment & application in AWS Console).
- Amplify Hosting: Delete the app in AWS Amplify Console (or `aws amplify delete-app --app-id <id>`).
- CloudWatch Logs: Delete log groups under `/aws/elasticbeanstalk/*` or reduce retention to 1–7 days.
- Billing check: Confirm zero running EC2 instances, EIPs, or log ingestion spikes in AWS Cost Explorer.
