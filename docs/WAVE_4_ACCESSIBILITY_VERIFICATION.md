# ANDAAZ SE — Wave 4 Accessibility Verification Report (WCAG 2.2 AA)

**Date:** 2026-12-18  
**Standard:** WCAG 2.2 Level AA  
**Scope:** Complete inspection and hardening of focus indicators, color contrast across all interactive and status tokens, ARIA toggle/live-region states, inline validation wiring, decorative graphic hiding, and touch target sizing across all routes and components.

---

## 1. Wave 4 Accessibility Remediations Implemented

1. **High-Contrast Global Focus Indicator (`src/index.css`):**
   - **Defect Found:** `:focus-visible` previously used `#B55233` (`4.69:1` on `#FAF8F4`), which visually merged into terracotta primary action buttons.
   - **Fix Applied:** Upgraded `:focus-visible` to `#231C18` (`outline: 2px solid #231C18; outline-offset: 2px;`), yielding **15.83:1** contrast against cream `#FAF8F4`, **17.07:1** against `#FFFFFF`, and **3.37:1** non-text contrast against `#B55233` (exceeding WCAG 2.2 SC 2.4.11 / 1.4.11 `>= 3.0:1`).

2. **Photo Card Accessibility & Dish Confirmation Validation (`src/components/RecipePhotoCard.tsx`):**
   - **Defects Found:** Action buttons used `#B55233` on `#FAF8F4` (`4.69:1`); generating indicator lacked `role="status"` / `aria-live="polite"`; ambiguous dish confirmation silently ignored submissions `< 3` chars without error messaging; input and confirm buttons were `h-9` (36px).
   - **Fix Applied:** Upgraded action links to `#9C4429` (`6.05:1` on `#FAF8F4`) with `min-h-[36px]`; added `role="status" aria-live="polite"` on the generating placeholder; added inline validation state (`aria-invalid`, `aria-describedby="dish-confirm-error"`, `role="alert"`) and `44px` (`h-11` / `min-h-[44px]`) confirmation controls.

3. **Toggle Button & Live Scaling Announcements (`src/components/ClarificationDialog.tsx`, `src/pages/RecipeDetailPage.tsx`):**
   - **Defects Found:** Katori preset buttons (`100 ml`, `150 ml`, `200 ml`) in `ClarificationDialog.tsx` and unit display toggles (`both`, `metric`, `household`) in `RecipeDetailPage.tsx` lacked `aria-pressed` state exposure; serving scaler counter lacked a live-region announcement.
   - **Fix Applied:** Added `aria-pressed={katoriMl === preset}` and `min-h-[44px]` bottom actions on `ClarificationDialog.tsx`; added `role="group" aria-label="Measurement unit display mode"`, `aria-pressed={unitSystem === mode}` (`min-h-[40px]`), and `aria-live="polite"` (`aria-label="${targetServings} servings"`) on `RecipeDetailPage.tsx`.

4. **Waveform Graphics, Touch Targets & Provenance Contrast (`src/pages/RecordStudioPage.tsx`, `src/pages/HomePage.tsx`, `src/components/ProvenanceBadge.tsx`):**
   - Marked individual decorative waveform bars and reduced-motion fill bar `aria-hidden="true"` inside the `role="img"` container (`RecordStudioPage.tsx`).
   - Upgraded Home footer navigation links (`HomePage.tsx`) and `"Insert sample Hinglish recipe"` button (`RecordStudioPage.tsx`) to `min-h-[44px]` touch sizing.
   - Deepened `ProvenanceLabel` estimated-badge ink from `#9A5316` (`5.46:1`) to `#8A4810` (**6.57:1** on `#FAF8F4`, **6.96:1** on `#FFFFFF`).

---

## 2. Programmatic WCAG 2.2 Color Contrast Matrix (`>= 4.5:1` Text / `>= 3.0:1` UI Focus)

Verified automatically in `tests/fullAppJourney.test.ts` on every test run:

| UI Token Pair | Contrast Ratio | WCAG 2.2 Requirement | Status |
|---|---:|---:|---|
| Primary espresso `#231C18` on cream `#FAF8F4` | **15.83:1** | `>= 4.5:1` | **Pass** |
| Primary espresso `#231C18` on white `#FFFFFF` | **17.07:1** | `>= 4.5:1` | **Pass** |
| Secondary taupe `#5C4D43` on cream `#FAF8F4` | **7.73:1** | `>= 4.5:1` | **Pass** |
| Subtle earth `#735743` on cream `#FAF8F4` | **6.19:1** | `>= 4.5:1` | **Pass** |
| White `#FFFFFF` on primary CTA `#B55233` | **4.92:1** | `>= 4.5:1` | **Pass** |
| White `#FFFFFF` on CTA hover `#9C4429` | **6.37:1** | `>= 4.5:1` | **Pass** |
| Accent link `#9C4429` on cream `#FAF8F4` | **6.05:1** | `>= 4.5:1` | **Pass** |
| Mobile active nav `#9C4429` on tint `#F5EFE6` | **5.61:1** | `>= 4.5:1` | **Pass** |
| Provenance estimated `#8A4810` on cream `#FAF8F4` | **6.57:1** | `>= 4.5:1` | **Pass** |
| Provenance estimated `#8A4810` on white `#FFFFFF` | **6.96:1** | `>= 4.5:1` | **Pass** |
| Error `#8C2F2B` on soft rose `#FDF4F3` | **7.51:1** | `>= 4.5:1` | **Pass** |
| Success `#2D6A4F` on sage `#EEF6F1` | **6.20:1** | `>= 4.5:1` | **Pass** |
| Warning `#6E4911` on amber tint `#FDF8EE` | **7.64:1** | `>= 4.5:1` | **Pass** |
| Focus outline `#231C18` vs `#FAF8F4` / `#FFFFFF` / `#B55233` | **15.83 / 17.07 / 3.37:1** | `>= 3.0:1` | **Pass** |

---

## 3. Honest Browser / Screen-Reader Runtime Disclosure

- **Verified Automatically (`jsdom` + React 19 `act`):**
  - Skip-to-content target (`#main-content`), keyboard `Escape` modal dismissal & focus return (`TopBar` mobile nav, `ClarificationDialog`, `RecipeDetailPage` delete dialog), `aria-pressed` state transitions (unit mode toggles, katori presets, cooking steps), `aria-live="polite"` regions (step progress, serving scaler, photo generation status), and `aria-invalid` / `aria-describedby` / `role="alert"` error associations across all interactive forms.
- **Not Verified Locally (`NOT VERIFIED`):**
  - Live headless Chromium rendering, visual screenshot inspection at 390px/1280px viewports, and physical VoiceOver/NVDA screen-reader traversal could not execute because no Chromium or Playwright binary is installed in this container.
- **Reproducible Browser & `axe-core` Audit Instructions (Local Workstation / CI):**
  ```bash
  npx playwright install chromium
  npm install -D @axe-core/playwright playwright
  npm run start &
  # Navigate Playwright across Home, Record, Transcript, Result, Library, Detail, Settings
  # at 390x844 and 1280x800 and assert new AxeBuilder({ page }).analyze() has zero violations.
  ```
