# Deployment Guide — ANDAAZ SE

## 1. Platform & Services

- **Hosting & Runtime**: AI Studio Full-Stack App Runtime (Node.js `tsx server.ts` serving Express API + Vite static build on port `3000` over HTTPS).
- **AI Provider**: Google Gemini API (`GEMINI_API_KEY`, server-side only).
- **Database & Auth**: Firebase Firestore Enterprise Edition (`ai-studio-7b634bd0-fe33-4eb3-b597-70132db92b05`) & Firebase Google Authentication on project `numeric-stronghold-s7jcg` (Spark free tier: $0/month, no billing required).

## 2. Environment Variables

Defined in `.env.example`:
- `GEMINI_API_KEY` — Required on server for `gemini-3.5-transcribe` and `gemini-4-hydrogen` / `gemini-3.5-flash-lite`.
- `APP_URL` — Hosted service URL.
- `PORT` — Listening port (defaults to `3000`).

## 3. Build, Rules Deployment & Start Commands

1. Install dependencies: `npm install`
2. Build client bundle: `npm run build` (copies `src/assets` into `dist/src/assets` automatically via `vite.config.ts`)
3. Lint and deploy Firestore rules: `npm run lint:rules` + deployed via `DeployRules` RPC (`firestore.rules` live on `numeric-stronghold-s7jcg`)
4. Start production server: `npm run start` (`NODE_ENV=production tsx server.ts`)

## 4. Verification Status

- **Firebase Provisioning & Rules Deployment**: Completed and live (`ProvisionFirebase` + `DeployRules` succeeded).
- **Production Client Build**: Verified locally (`npm run build`, exit code 0).
- **Production Server**: Managed by AI Studio Dev/Preview runtime (`https://ais-dev-lx6m7c4fhp2hy7u2pmxz3z-584074210763.asia-northeast1.run.app`). Final live browser smoke testing of microphone capture and Google Sign-In should be executed in the AI Studio preview tab after publishing/restarting the server.
