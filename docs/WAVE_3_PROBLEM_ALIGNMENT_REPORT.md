# ANDAAZ SE — Wave 3 Problem Alignment Report

**Assessment Date:** 2026-12-17 / 2026-12-18  
**Core Mission:** Convert natural spoken or written Indian home-cooking recipes (Hindi, Hinglish, English) into structured recipes with ingredient-aware measurements, honest uncertainty provenance, calibrated household units, and realistic dish photography—without ever fabricating gram numbers.

---

## Culinary & Reliability Enhancements Completed in Wave 3

### 1. Native Devanagari Hindi Measurement & Uncertainty Parity
- **Files:** `src/domain/measurements.ts`, `src/domain/transcriptAnalyzer.ts`
- Added native Devanagari script normalization for household Indian units (`कटोरी`, `चम्मच`, `बड़ा चम्मच`, `मुट्ठी`, `चुटकी`, `पाव`, `गड्डी`, `गिलास`, `किलो`, `ग्राम`), vague culinary expressions (`थोड़ा सा`, `स्वादानुसार`, `जरूरत के हिसाब से`, `अंदाज़ से`, `लगभग`), and common Indian pantry ingredients (`चावल`, `अरहर/मूंग दाल`, `आटा`, `बेसन`, `तेल`, `घी`, `पानी`, `दूध`, `दही`, `नमक`, `हल्दी`, `मिर्च`, etc.).
- Non-ASCII script word-matching in `findIngredientProfile` resolves multi-script pantry names cleanly without broken ASCII `\b` boundary drops.

### 2. Canonical Household Unit Registry Across UI & Domain
- **Files:** `src/domain/measurements.ts`, `src/components/ClarificationDialog.tsx`, `src/pages/RecipeResultPage.tsx`
- Unified unit choices via `CULINARY_UNIT_OPTIONS` so `ClarificationDialog` supports the same full Indian kitchen vocabulary (`katori`, `mutthi`, `chutki`, `pao` / 250g, `bunch` / `gaddi`, `pod` / `gathi`, `clove`, `sprig`, `inch`, `glass`, `tbsp`, `tsp`, metric `g`/`kg`/`ml`/`l`) as `RecipeResultPage`.

### 3. Live 10-Dish Multi-Regional Verification (`tests/e2eAndAccessibility.test.ts`)
Verified end-to-end live Gemini extraction + deterministic measurement enrichment + 9-part DSLR prompt construction across 10 diverse home-cooked dishes:
1. Chhattisgarhi-style Chicken Masala *(Hinglish)*
2. Aloo Paratha *(Hinglish flatbread + mashed filling)*
3. Dal Tadka *(Hinglish lentils + tempering)*
4. Vegetable Pulao *(Hinglish rice + `mutthi` peas)*
5. Homemade Paneer Curry *(Hinglish `gram` + `chutki` + vague water)*
6. **Moong Dal Khichdi *(Devanagari Hindi script: `एक कटोरी चावल`, `थोड़ा सा नमक`, `चार कटोरी पानी`)***
7. Punjabi Chole Masala *(Hinglish slow-simmered chickpeas)*
8. Gujarati Steamed Khaman Dhokla *(Hinglish steamed batter + tempering)*
9. South Indian Tomato Rasam *(Hinglish tangy spiced broth + curry leaf tadka)*
10. Bengali Style Aloo Posto *(Hinglish poppy seed paste + mustard oil + kalonji)*

All 10 returned structured ingredients, calibrated gram ranges where bounded, zero fabricated numbers on `to taste` seasonings, and valid 9-part DSLR food photography prompts (paired cleanly with non-blocking fallback when paid image billing is intentionally disabled).

### 4. Pre-Login Calibration & Multi-Modal Reliability
- Cooks who calibrate their steel bowl (`katoriMl = 180`) in Settings before signing in retain that exact calibration upon signing in, rather than having remote defaults overwrite their setup (`tests/fullAppJourney.test.ts`).
- Cooks without microphones can paste WhatsApp/written Hindi, Hinglish, or English recipes directly via the toggleable text workflow (`RecordStudioPage.tsx`).
