# Security Summary

**Reviewed Files:** 24 server, rules, and frontend modules (`server.ts`, `server/pdf.ts`, `server/pregenerator.ts`, `firestore.rules`, `src/services/api.ts`, and interactive components across Courses, Exams, My Learning, Jobs/Network, Teachers, Settings, and Owner Admin).

## Issues Resolved

| Area | Finding | Fix Applied | Verification |
| :--- | :--- | :--- | :--- |
| SVG Diagram Rendering (`ExamDetailView.tsx`) | Diagram sanitizer only stripped `<script>`, inline `on*` handlers, and literal `javascript:`, leaving `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `<style>`, `<image>`, and control-character obfuscated `javascript:`/`data:` attributes unblocked. | Stripped dangerous container and embedded SVG/HTML elements (`foreignObject`, `iframe`, `object`, `embed`, `style`, `link`, `meta`, `image`, `feImage`), event attributes, `javascript:`/`vbscript:`/`data:` schemes, and disallowed external `href`/`xlink:href` values while preserving internal `#id` fragment references. | Verified against multi-vector payload in Node runtime; all active markup and script URIs removed while `<use href="#ok-icon"/>` remained intact. |
| Lesson Cache Integrity (`/api/admin/lesson/regenerate`) | Cached lessons could be deleted before checking whether AI generation was paused or the requested course outline/lesson coordinates existed. | Verified outline coordinates and AI pause guard before deleting and regenerating, preserving existing cached content on `404`/`503`/generation failures. | Confirmed route structure returns explicit HTTP `404`/`503`/`500` errors without data loss. |
| Certificate Full-Name Validation (`server.ts`, `ExamView.tsx`) | Regex rejected valid 2-character English names (`{1,78}` plus leading and trailing anchors enforced 3+ characters), diverging from the 2–80 character rule. | Updated validation regex to `{0,78}` on both server validation and client form pattern. | TypeScript compilation and server/client validation aligned. |
| Client Secret & DOM Sink Sweep | Full source scan required to ensure no exposed credentials, unsafe popups, or raw HTML injection sinks. | Audited `src/` and `server/` for secret patterns, `window.alert`/`window.open`, and HTML sinks; confirmed zero leaked keys and only Recaptcha container clearing and hardened SVG rendering. | Grep audit confirmed clean boundaries across all source files. |

### Safeguards Verified

| Control | Implementation Details | Status |
| :--- | :--- | :--- |
| Server-Side AI & TTS Secrets | Gemini API and Google Cloud TTS keys remain strictly in `server.ts` environment variables and are never exposed in `VITE_*` variables or client bundles. | Verified |
| Admin Access Control | Owner Admin routes verify Firebase ID tokens and owner email identity server-side before returning cost/usage analytics or moderation actions. | Verified (`401` on unauthenticated calls) |
| Final Exam & Certificate Integrity | Certificate issuance validates an authentic server-side passing exam session before signing a verifiable certificate ID (`DLH-...`). | Verified (`403` on forged/missing sessions) |
| Firestore Access Rules | `firestore.rules` validates ownership, age 18+ gating for social/jobs/teacher tools, private verification docs, and blocked-user protections (`npx eslint firestore.rules` clean). | Verified |
| Upload & Practical File Safety | User photos, PDF resumes, teacher verification docs, and practical task submissions enforce client + server MIME/size limits; uploaded code is never executed and teacher verification docs are deleted after admin review. | Verified |
| Anonymous Backup Codes | `POST /api/backup/create` generates 96-bit cryptographic random codes (`DLHB-...`) and rejects malformed codes (`400`) on restore/delete. | Verified |

## PoC Verification

### 1. Hardened SVG Diagram Sanitizer

Tested the updated `sanitizeSvg` function against an SVG payload combining nested `<foreignObject><iframe>`, `<script>`, whitespace/tab-obfuscated `javascript:` links, `data:text/html` links, inline `onclick`, and a safe internal `<use href="#ok-icon"/>` element:

- Input:
  `<svg viewBox="0 0 100 100"><foreignObject><iframe src="https://evil.example"></iframe></foreignObject><script>alert(1)</script><a href=" java\tscript:alert(2)" xlink:href="data:text/html,<script>" onclick="alert(3)">bad</a><use href="#ok-icon"/></svg>`
- Output:
  `<svg viewBox="0 0 100 100"><a>bad</a><use href="#ok-icon"/></svg>`
- Result: Script execution vectors, nested HTML elements, inline handlers, and malicious URI schemes were stripped cleanly while internal SVG symbol references remained functional.

### 2. Server Authorization & Integrity Checks

1. Unauthenticated Admin Access (`GET /api/admin/overview`):
   - Returned HTTP `401` (`{ "error": "Authentication required." }`), preventing unauthorized inspection of AI spend, error logs, or admin toggles.
2. Unverified Certificate Issuance (`POST /api/certificates/issue` with non-existent session):
   - Returned HTTP `403` (`{ "error": "A verified passing Final Exam is required to issue a certificate." }`).
3. Cryptographic Backup Create / Restore / Delete (`POST /api/backup/create`, `restore`, `delete`):
   - Created a 29-character `DLHB-...` random code, restored saved progress (`200`), and permanently removed it via delete (`200 { "deleted": true }`).
