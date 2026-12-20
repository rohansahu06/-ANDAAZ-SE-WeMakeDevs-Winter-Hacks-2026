# Architecture & User Flow Diagrams — ANDAAZ SE

## 1. System Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser Client (React 19 + Vite)"]
    UI["7 Application Pages"]
    Mic["useVoiceRecorder (MediaRecorder + Web Audio Analyser)"]
    Math["Deterministic Measurement Engine (src/domain/measurements.ts)"]
    FBClient["Firebase Web SDK (Auth + Firestore)"]
  end

  subgraph Server["Express Server (server.ts, Port 3000)"]
    Guard["Helmet + Rate Limit + Multer (20 MB)"]
    AudioVal["Magic-Byte Audio Validator"]
    TransSvc["Transcription Service (gemini-3.5-transcribe v1beta)"]
    ExtractSvc["Recipe Extraction Service (gemini-4-hydrogen / gemini-3.5-flash-lite)"]
    Zod["Zod Schema Validation"]
  end

  subgraph Cloud["Managed Services"]
    Gemini["Google Gemini API (GEMINI_API_KEY)"]
    Firestore["Firebase Firestore + Google Auth"]
  end

  Mic -->|"FormData audio blob"| Guard
  Guard --> AudioVal --> TransSvc --> Gemini
  UI -->|"POST /api/recipes/extract"| Guard
  Guard --> ExtractSvc --> Gemini
  ExtractSvc --> Zod --> Math --> UI
  UI <-->|"Owner-scoped CRUD + serverTimestamp()"| FBClient <--> Firestore
```

## 2. Audio-to-Recipe Processing Pipeline

```mermaid
sequenceDiagram
  actor Cook as Home Cook / User
  participant Studio as Voice Studio (Browser)
  participant API as Express /api
  participant Gemini as Gemini API
  participant Engine as Measurement Engine
  participant DB as Firestore

  Cook->>Studio: Record or upload cooking audio
  Studio->>API: POST /api/audio/transcribe (audio + language)
  API->>API: Validate byte size & container magic bytes
  API->>Gemini: gemini-3.5-transcribe (store: false)
  Gemini-->>API: Verbatim Hinglish/Hindi/English transcript
  API-->>Studio: Original transcript + flagged uncertain tokens
  Cook->>Studio: Review & correct transcript (original preserved)
  Studio->>API: POST /api/recipes/extract (transcript + katoriMl)
  API->>Gemini: Structured JSON extraction (store: false)
  Gemini-->>API: Raw ingredients & steps JSON
  API->>API: Zod validation
  API->>Engine: Resolve densities & 4-state provenance
  Engine-->>Studio: Structured recipe + clarification prompts
  Cook->>Studio: Clarify katori/unknowns (optional)
  Cook->>DB: Save to Recipe Library (Google Auth + Firestore rules)
```
