# API Documentation — ANDAAZ SE

All backend routes are served from the Express application (`server/src/app.ts`) on `/api/*`.

---

## 1. `GET /api/health`

Returns server readiness and configuration flags (never exposes secret values).

**Response (`200 OK`)**
```json
{
  "status": "ok",
  "geminiConfigured": true,
  "maxAudioBytes": 20971520
}
```

---

## 2. `POST /api/audio/transcribe`

Validates an uploaded audio recording and transcribes spoken Hindi, English, or Hinglish via `gemini-3.5-transcribe` (`v1beta`, `store: false`).

- **Rate Limit**: 24 requests / minute per IP.
- **Content-Type**: `multipart/form-data`
- **Form Fields**:
  - `audio` (file, required): `256` bytes to `20 MB`. Container magic bytes must match `WebM`, `OGG`, `RIFF/WAVE`, `MP3/ID3`, `MP4/M4A`, or `FLAC`.
  - `language` (`"hinglish" | "hi" | "en" | "auto"`, default `"hinglish"`).
  - `durationSeconds` (number `0..1800`, default `0`).

**Success Response (`200 OK`)**
```json
{
  "ok": true,
  "data": {
    "originalTranscript": "Do mutthi chawal lena, ek chammach tel dalna, thoda sa namak dalna.",
    "detectedLanguage": "hinglish",
    "confidence": "medium",
    "uncertainTokens": [
      {
        "text": "mutthi",
        "reason": "Household vessel or hand measure — converted using ingredient density and katori calibration.",
        "category": "unit"
      }
    ],
    "warnings": [],
    "durationSeconds": 9,
    "provider": "gemini-3.5-transcribe"
  }
}
```

**Error Responses**
- `400 Bad Request`: Missing file, empty buffer (`<256` bytes), oversized (`>20 MB`), unsupported/spoofed magic bytes, or invalid fields.
- `422 Unprocessable Entity`: Audio contained no audible speech.
- `429 Too Many Requests`: Rate limit exceeded.
- `503 Service Unavailable`: `GEMINI_API_KEY` not configured.
- `504 Gateway Timeout`: Upstream transcription exceeded 45s.

---

## 3. `POST /api/recipes/extract`

Extracts structured ingredients, steps, optional AI suggestions, and deterministic ingredient-aware measurements from a reviewed transcript.

- **Rate Limit**: 24 requests / minute per IP.
- **Content-Type**: `application/json` (max `512 KB`)

**Request Schema (`extractRecipeRequestSchema`)**
```json
{
  "transcript": "Do mutthi chawal lena, ek chammach tel dalna, thoda sa namak aur zaroorat ke hisaab se paani dalna.",
  "originalTranscript": "Do mutthi chawal lena...",
  "language": "hinglish",
  "katoriMl": 150,
  "defaultServings": 4,
  "confirmedOverrides": []
}
```

**Validation Rules**
- `transcript`: string `5..20000` chars (required)
- `katoriMl`: number `60..400` (default `150`)
- `defaultServings`: integer `1..24` (default `4`)
- `confirmedOverrides`: array (max `60`) preserving user-confirmed measurements across transcript regenerations.

**Error Responses**
- `400 Bad Request`: Malformed JSON or Zod schema validation error with field details.
- `502 Bad Gateway`: AI output failed JSON parsing or `rawAiExtractionSchema` validation.
- `503 Service Unavailable`: `GEMINI_API_KEY` missing or upstream Gemini unavailability.
