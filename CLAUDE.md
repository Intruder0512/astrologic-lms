# ICAS Lucknow Chapter — website + LMS (project reference)

Read this first in every Claude Code session. Keep it updated when something important changes.

## What this is
- Site: https://icaslucknow.com — Indian Council of Astrological Sciences, Lucknow Chapter (courses, admissions, faculty, learning portal).
- Repo: https://github.com/Intruder0512/astrologic-lms (branch `main`). Hostinger auto-deploys from `main` (Node.js 22, Express, entry `src/server.js`, npm).
- Owner: Prashant Yadav. Chapter coordinator: Shri Markandeya Shukla. Contact: icaslucknowchapter@gmail.com.
- Related (separate): kaaldarshan.com 3D redesign idea. Only a standalone preview exists; no site repo has been shared.

## Stack
- Node 22, Express 4, Mongoose 9, MongoDB Atlas. Vanilla HTML/CSS/JS in `public/`, served by the same Express app (no build step).
- Helmet CSP: `script-src 'self'` plus sha256 hashes for the two allowed inline scripts. **No inline scripts or inline event handlers**; put JS in `public/assets/js/`.
- Frames allowed: youtube-nocookie, player.vimeo. Media/connect allowed for `https://*.r2.cloudflarestorage.com`.
- Cache busting: HTML is no-cache; static assets are 30-day immutable, so **bump the `?v=` string on any changed CSS/JS** (current: `20261228dark7`).

## Layout
- `src/server.js` app + routes mount (`/api/content`, public `GET /api/certificates/:certificateId`).
- `src/controllers/`: auth, admin, userAdmin, course, content, grading, learn, student, studentContent, teacher, faculty, enquiry, payment.
- `src/models/`: User, Student, Course, Batch, CourseModule, Lesson, LessonProgress, Submission, Certificate, Announcement, LiveClass, Faculty, Enquiry, Payment.
- `src/utils/`: r2.js (Cloudflare R2 signed URLs), privateFiles.js, courseProgress.js, sendEmail.js, seedCourses.js, autoSeedAdmin.js.
- `public/`: public pages (index, about, courses, course, faculty, gallery, contact, calendar, policies, register, login) and logged-in pages below.
- `public/assets/js/lms-shell.js` + `public/assets/css/lms.css`: the Moodle-style sidebar shell shown on all logged-in pages.

## Theme (one dark design, everywhere)
- The whole site (public pages + logged-in portal) is ONE dark indigo theme. All colours come from tokens at the top of `styles.css`: page `--parchment` (#0f1431), cards `--surface/--ivory` (#1c2349), bands `--indigo/--indigo-deep`, text `--ink/--ink-soft`, headings `--heading`, vermillion text `--accent-text`, accents marigold (`--gold`) + vermillion buttons. Fonts: Fraunces / Work Sans / IBM Plex Mono.
- **Use the tokens for any new UI; never hard-code light backgrounds (`#fff`) or add a second palette.** Use `color: var(--heading)` for headings (not `--indigo-deep`, which is a dark band colour) and `var(--accent-text)` for red text.
- Exception: the printable certificate (`.cert` in `lms.css`) stays light paper via local token overrides.
- 3D layer: homepage `#observatory` section (`observatory.css/js`, self-hosted three.js r128) plus shared pointer-tilt on cards via `main.js` + `.tilt3d` in `styles.css` (selectors: `[data-tilt], .course-card, .concept-card, .faculty-card, .ladder-step`). Respects reduced-motion; off on touch and in the logged-in app shell.

## Roles and where they land after login
| Role | Lands on | Sidebar |
|---|---|---|
| student | `/learn.html` (My courses; redirects to `/dashboard.html` if not admitted/enrolled) | My courses, Admission & documents, Class calendar, Verify certificate |
| instructor | `/teacher-dashboard.html` | Dashboard, Course content, Progress & grading, Announcements |
| admin | `/admin-dashboard.html` | Dashboard, Users, Course content, Progress & grading, Announcements, Verify certificate |
Redirect map lives in `public/assets/js/page-login.js` and `main.js` (`dashboardUrls`). Content access requires `admissionStatus` in approved/batch_allocated and an active enrollment.

## Done so far
**Security / dependencies:** all npm advisories cleared (`npm audit` = 0), overrides in package.json (proxy-addr, axios, body-parser, qs, follow-redirects, minimatch ^11.0.10, brace-expansion). Re-check with `npm audit` after any install.

**Website:** courses with official ICAS curriculum, admin course create/edit with photo upload, faculty profiles + photos, admission applications workflow, "Re-sync Course Data" admin button, SEO fixes (canonical/redirects), public pricing hidden, 2-year pathway messaging.

**LMS (Moodle-like):**
- Admin Users page: search/filter, create user, edit, reset password (temp password), enroll in course/batch, enrollment status, CSV export.
- Course builder (admin or assigned instructor): modules, lessons (video = YouTube/Vimeo link or private R2 upload, PDF, text, quiz, assignment), publish/unpublish, drip dates, reorder, batches.
- Learning (`learn.html`): My courses with progress, lesson player, mark complete, server-graded quizzes (answer keys never sent to browser), assignment upload + feedback.
- Grading/reports: submissions list, grade + feedback, per-course progress report.
- Announcements: admin/instructor, optional batch targeting, email.
- Certificates: issued on course completion, ID `ICAS-LKO-XXXXXXXX`, printable page, public verify page `/verify.html`.
- Private files only via authenticated endpoints; R2 uploads use signed PUT (1h) / GET (4h) URLs.

**Testing done (local, not in repo):** 85 API checks + 41 browser checks passed on a FerretDB stand-in; R2 backend checks (18) passed with a mock, but a real R2 upload has not yet been tested.

**Deploy status (checked 2026-12-06):** earlier pushes had NOT deployed (live was on commit 451d957). A manual deploy of `main` at commit 82157b2 completed with 0 vulnerabilities. If the live site ever looks stale again: Hostinger hPanel > Node.js app > Deployments, or check that auto-deploy is connected.

## Environment variables (set in Hostinger hPanel > Node.js app; never commit)
`MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `NODE_ENV=production`, `CLIENT_URL`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `MAX_UPLOAD_SIZE_MB`, optional Razorpay (`RAZORPAY_*`) and Microsoft (`MS_*`).
R2 bucket needs a CORS rule allowing PUT/GET from `https://icaslucknow.com` (+ `https://www.icaslucknow.com`) with header `Content-Type`.

## Still required (owner actions)
1. **Rotate exposed secrets** (they were pasted in chat): Cloudflare `cfat_` API token (roll/delete), MongoDB Atlas DB password (then update `MONGO_URI`), GitHub token, and any R2 key that was ever shared.
2. **Log in and check the new portal**: hard-refresh (Ctrl+Shift+R) after logging out/in. Admin credentials = `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from Hostinger. If forgotten, ask Claude Code for a password-reset script.
3. **Test R2 video upload for real**: Course content > lesson > Upload video (small mp4). If it fails, check the 5 R2 env vars and the bucket CORS rule.
4. **Set `SMTP_PASS`** (Gmail app password) so announcements/credential emails send.
5. **Add content**: create real courses' modules/lessons, batches; add first Faculty profile; consultation page URL (never provided).
6. **Google Business Profile posting**: re-enable (Routing ID DPNB).
7. Re-run **Re-sync Course Data** (admin dashboard) after any change to `seedCourses.js` text.

## Suggested next features (not built)
- Live-class links/attendance, discussion forum, course reviews, per-batch calendar feed.
- Payment (Razorpay) wired to enrollment, receipts.
- Bulk user import (CSV), instructor-student messaging.
- kaaldarshan.com 3D redesign: needs repo (owner/name) + hosting details.

## Conventions
- Verify before claiming done: `node --check` JS, boot the server, and exercise changed flows. Keep edits minimal and consistent with existing vanilla-JS patterns.
- Mongoose hooks use async functions without `next`. Avoid `$elemMatch` on plain-field objects if testing on FerretDB.
- Don't expose answer keys or private file URLs to unauthorized roles; keep new pages `noindex` and add them to `robots.txt` disallow.
- Commit messages end with the co-author lines the session specifies.
