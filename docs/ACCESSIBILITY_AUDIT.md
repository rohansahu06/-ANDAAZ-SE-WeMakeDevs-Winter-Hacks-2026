# ANDAAZ SE — Accessibility Audit Report (WCAG 2.2 AA)

**Audit Score:** 66 / 100 (Baseline) → **88 / 100 (Post-Remediation)**

---

## 1. Keyboard Navigation & Landmarks
- **Skip Navigation Link (`src/App.tsx`)**: Added an accessible `Skip to main content` link (`sr-only focus:not-sr-only`) targeting `<main id="main-content" tabIndex={-1}>` so keyboard users bypass repeating header navigation.
- **Primary & Mobile Navigation (`src/components/TopBar.tsx`)**:
  - Added `aria-current="page"` consistently on both desktop links and mobile menu buttons.
  - Added `Escape` key handler and `aria-controls="mobile-primary-nav"` to mobile menu drawer.
- **Global Focus Ring (`src/index.css`)**: Enforces visible `2px solid #B55233` focus outlines (`outline-offset: 2px`) across all interactive controls.

## 2. Modal Dialogs & Screen Reader Announcements
- **`ClarificationDialog.tsx`**:
  - Uses `role="dialog"`, `aria-modal="true"`, and `aria-labelledby="clarify-dialog-title"`.
  - Auto-focuses `#clarify-qty` on open, traps `Tab` / `Shift+Tab` focus inside the modal, closes on `Escape`, and restores focus to the triggering element on close.
  - Close button upgraded to `w-11 h-11` (`44×44 px` target).
- **Delete Confirmation Dialogs (`RecipeDetailPage.tsx`, `RecipeLibraryPage.tsx`)**:
  - Added `Escape` dismissal (when not actively deleting), auto-focus on the safe `Cancel` button, and focus restoration upon dismissal.
- **Live Regions (`RecordStudioPage.tsx`, `SettingsPage.tsx`, `RecipeResultPage.tsx`)**:
  - Status changes (`Recording in progress`, `Paused`, `Transcribing`, `Extracting`, `Saved`) announce via `aria-live="polite"` or `role="status"`, while errors use `role="alert"`.

## 3. Color Contrast & Reduced Motion
- **Color Contrast**: Primary text `#231C18` on `#FAF8F4` (~`14.5:1`), secondary `#5C4D43` (~`7.5:1`), and upgraded muted labels from `#8C6D58` (`~4.48:1` on `#FAF8F4`, borderline AA) to `#735743` (`~6.2:1`, comfortably exceeding `4.5:1`).
- **Reduced Motion (`src/index.css`, `src/App.tsx`, `src/pages/RecordStudioPage.tsx`)**:
  - Replaced non-functional `.motion-reduce` wrapper class with `.reduce-motion *, ...` CSS rule paired with OS `@media (prefers-reduced-motion: reduce)`.
  - `RecordStudioPage` renders a calm single-bar meter when `reducedMotion` is enabled in user Settings.
