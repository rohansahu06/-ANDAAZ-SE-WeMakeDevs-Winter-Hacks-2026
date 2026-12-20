# Hackathon Demo Script (3 Minutes) — ANDAAZ SE

**Tagline:** *From Grandma's Andaaz to Perfect Measurements.*  
**Core Differentiator:** *Measurement intelligence that knows when it doesn't know.*

> **Pre-Demo Setup Check (30 seconds before presenting):**
> - Confirm you are signed in with Google (for saving to Firestore and calling authenticated `/api/*` routes) and know your configured `katori` size (`150 ml` default).
> - Verify `ENABLE_PAID_IMAGE_GENERATION="false"` so the demo shows honest reference/uploaded photos with zero surprise charges.
> - Open `Home` at desktop width (`1280×720` or wider) and have a backup text recipe ready in your clipboard in case of microphone or room-noise issues.

---

## Demo Recipe (Realistic Traditional Indian Home Dish)

**Spoken Hinglish Prompt (~15 seconds):**
> *"Aaj hum dal tadka bana rahe hain. Ek katori toor dal dho kar daalna, teen katori paani aur aadha chammach haldi. Thoda sa namak swaad anusar daal kar cooker mein chaar seeti lagana. Tadke ke liye ek bada chammach ghee, ek chammach jeera, aur zaroorat ke hisaab se laal mirch powder. Jab tak achha rang na aa jaye, medium flame par pakana."*

**Why this recipe works for judges:**
- Mixes household vessels (`katori`, `bada chammach`, `chammach`) with **different ingredient densities** (lentils vs. water vs. ghee).
- Includes genuine qualitative *andaaz* phrases (`thoda sa namak swaad anusar`, `zaroorat ke hisaab se laal mirch powder`, `jab tak achha rang na aa jaye`) that generic AI recipe apps silently turn into fake gram numbers.

---

## 3-Minute Presentation Beat Sheet

### 1. Problem & Value Proposition (`0:00 – 0:25`)
- **Screen:** `HomePage` (hero + authentic family kitchen carousel).
- **Say:** *"Indian family recipes rarely live in grams. Elders speak in 'ek katori dal', 'thoda sa namak', and 'jab tak achha rang na aa jaye'. Generic AI recipe apps quietly invent exact grams and lose the cook's real words. ANDAAZ SE preserves the cook's voice while giving beginners trustworthy, verifiable measurements."*
- **Action:** Scroll briefly to **Measurement Integrity in Practice** showing the 4-state honesty pattern (`estimated` vs `unknown`).

### 2. Voice Recording & Multilingual Input (`0:25 – 0:55`)
- **Screen:** Click **Record a Recipe** → `RecordStudioPage`.
- **Say:** *"In the Voice Studio, you can speak live in Hinglish, Hindi, or English, upload an existing WhatsApp family voice note up to 20 MB, or paste handwritten diary lines."*
- **Action:** Select **Hinglish (Hindi + English)**, click **Start Recording**, speak the *Dal Tadka* prompt clearly, show the live RMS waveform meter and **Pause / Resume / Stop**, play back the captured browser audio, then click **Transcribe Recording**. *(Audio stays in browser memory and transient server RAM with `store: false`.)*

### 3. Human-in-the-Loop Transcript Review (`0:55 – 1:20`)
- **Screen:** `TranscriptReviewPage`.
- **Say:** *"ANDAAZ SE never overwrites the original words. The verbatim transcript stays read-only on the right alongside flagged expressions like 'katori', 'thoda sa', and 'swaad anusar'. You can correct any misheard spice on the left before structuring."*
- **Action:** Briefly fix one word or point out the flagged expression list, then click **Generate Structured Recipe**.

### 4. Structured Extraction & Measurement Provenance (`1:20 – 1:55`)
- **Screen:** `RecipeResultPage`.
- **Say:** *"Here is our primary differentiator: measurement intelligence that knows when it doesn't know. Every ingredient carries an explicit provenance state."*
- **Point out:**
  - `Toor Dal` (`1 katori`) → **Estimated** with realistic gram range based on lentil density (not a generic water average).
  - `Water` (`3 katori`) → **Estimated** in `ml`.
  - `Salt` (*"thoda sa namak swaad anusar"*) & `Red Chilli Powder` (*"zaroorat ke hisaab se"*) → **Unknown / To taste**, never fabricated as grams!
- **Show Edit/Honesty:** Note the photo card honestly labels bundled reference vs. authentic uploaded kitchen photographs (and why paid image generation stays gated off by default).

### 5. Clarification & Household Calibration (`1:55 – 2:15`)
- **Screen:** Click **Clarify measurement** on `Toor Dal` or `Salt` → `ClarificationDialog`.
- **Say:** *"Clarification is completely non-blocking. You can tell ANDAAZ SE your actual steel katori size — 100 ml, 150 ml, or 200 ml — confirm an exact weight, or intentionally leave 'to taste' items unknown."*
- **Action:** Switch `katori` preset or enter a confirmed quantity, add a short note (*"Grandma's steel katori"*), click **Save Measurement**, and point out the badge changing to **User confirmed**.

### 6. Save, Privacy, Library & Deterministic Scaling (`2:15 – 2:50`)
- **Screen:** Click **Save to Recipe Library** → open **Library** → click **Open & Cook** (`RecipeDetailPage`).
- **Say:** *"Recipes save atomically to your private Firebase Firestore account behind strict owner rules. In Settings, turning off transcript storage clears both original and corrected transcripts while keeping structured steps intact."*
- **Action:** On `RecipeDetailPage`, scale servings from **4 → 8** and toggle **Both / Metric / Household**. Point out:
  - Instant deterministic recalculation (`<1 ms`, zero AI calls) with readable kitchen fractions.
  - `To taste / Unknown` salt stays **unscaled** instead of blindly doubling.
  - The **non-linear cooking advisory** reminds beginners not to blindly double tempering or pressure-cooking times.

### 7. Closing & Evaluator Takeaway (`2:50 – 3:00`)
- **Say:** *"ANDAAZ SE is built to preserve family food heritage honestly — backed by verified Firebase Admin authentication, server-side Gemini processing, 82 automated checks, and ready-to-deploy AWS Amplify + Elastic Beanstalk configuration. Preserve the andaaz. Understand the measurements. Keep the memories alive."*

---

## One-Line Evaluator Summary

> *"Unlike generic AI recipe generators that hallucinate exact grams for phrases like 'thoda sa namak', ANDAAZ SE separates spoken facts, density-based household estimates, user confirmations, and intentional unknowns — keeping the cook's original voice intact while calculating deterministic, scalable recipes in code."*

---

## Fallback Plan (Clearly Distinguish Live vs. Prerecorded)

| Failure Scenario | Immediate Recovery Action | What to Tell Judges Honestly |
|---|---|---|
| **Microphone blocked / noisy venue** | Click **Upload Audio** (use a pre-recorded `.webm`/`.m4a` voice note of the *Dal Tadka* prompt) | *"Because of venue noise, I am uploading a prerecorded voice note through the exact same live transcription API."* |
| **Transcription slow or venue Wi-Fi drops** | Open **Prefer to type or paste instructions?** → click **Insert sample Hinglish recipe** (or paste *Dal Tadka* prompt) | *"To keep us on time during a network drop, I am entering the exact spoken transcript directly into the live extraction step."* |
| **Live Gemini API unavailable (`503`)** | Switch to a **previously saved recipe** in **My Recipe Library** to demonstrate scaling, provenance badges, unit toggle, and privacy controls | *"Live AI extraction is temporarily unavailable; here is a real saved recipe from Firestore showing deterministic scaling and provenance tracking."* |
| **Demo video recording** | If recording offline backup video, label any prerecorded audio clip vs. live mic capture clearly in voiceover | Never present a mocked or cached output as a live API call. |
