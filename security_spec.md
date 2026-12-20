# Security Specification — Firestore Security Rules

## 1. Data Invariants
1. Every `/recipes/{recipeId}` document MUST belong to an authenticated, email-verified user whose `request.auth.uid` equals `ownerId`.
2. `ownerId` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` MUST match server `request.time`.
3. `originalTranscript` is preserved immutably after creation; edits only update `correctedTranscript` and structured recipe fields.
4. All document IDs (`recipeId`, `userId`, `prefId`) MUST match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
5. Every string field has strict `.size()` bounds; arrays (`ingredients <= 60`, `steps <= 50`, `aiSuggestions <= 20`, `uncertainties <= 30`) have strict length caps.
6. `/users/{userId}/preferences/settings` is strictly private to `request.auth.uid == userId`.
7. Every `/recipeImages/{imageId}` document MUST belong to the verified owner of the referenced `/recipes/{recipeId}` document, enforce `dataUrl <= 480,000` chars and `byteSize <= 360,000`, and forbid cross-recipe reassignment after creation.

## 2. Dirty Dozen Attack Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Read `/recipes/{recipeId}` with `auth == null`.
2. **Unverified Email Write**: Create `/recipes/{recipeId}` with `email_verified == false`.
3. **Owner Spoofing**: Create `/recipes/{recipeId}` with `ownerId: "victim-uid"` when `auth.uid == "attacker-uid"`.
4. **Shadow Field Injection**: Create `/recipes/{recipeId}` with extra field `isAdmin: true`.
5. **Cross-User List Scraping**: Query `/recipes` without `where("ownerId", "==", auth.uid)`.
6. **ID Poisoning**: Create `/recipes/../../../etc/passwd` or 500-char document ID.
7. **Timestamp Forgery**: Create `/recipes/{recipeId}` with client-forged `createdAt` != `request.time`.
8. **Immutable Owner Mutation**: Update `/recipes/{recipeId}` changing `ownerId`.
9. **Original Transcript Tampering**: Update `/recipes/{recipeId}` attempting to alter `originalTranscript`.
10. **Denial-of-Wallet Oversized String**: Create `/recipes/{recipeId}` with `title` > 160 chars or `correctedTranscript` > 20,000 chars.
11. **Unbounded Array Attack**: Create `/recipes/{recipeId}` with 61 items in `ingredients`.
12. **Preference Hijacking**: Write `/users/victim-uid/preferences/settings` while authenticated as `attacker-uid`.
