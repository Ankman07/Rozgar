# The Rozgar field guide

Rozgar helps a worker find and apply for a job and a contractor post a vacancy and review applicants. The redesign gives each role a clear starting point without changing who can see a listing, create a job or act on an application.

## Review in five minutes

1. **Open `/` as a guest.** Follow **Find work** without signing in, or **Post a job** to enter the two-step contractor registration. The hero artwork has a keyboard-operated detail view; zoom is a different framing of the same file, not another download. In the field guide below, switching roles changes the instructions, drawing and destination together.
2. **Open `/jobs`.** Pick a trade or open the additional filters, then remove one filter without clearing the rest. Copy the address into a new tab or use Back. The query is the source of truth. The example cards in the screenshots come from local fixtures, not current vacancies. The error, empty and loading views are distinct.
3. **Open `/signup` and `/login`.** A worker has three registration steps, a contractor two. The existing validation, CAPTCHA and recovery messages remain in place. A new visitor can still read the board without a CAPTCHA.
4. **As a contractor, open Job Posting.** The typeset listing preview uses the same form values as the submission: company, title, location, pay, pay period, skills and description. Typing does not publish a job. The preview opens by default on larger screens and folds away on phones; **Post Job** is still the publish action. As a worker, the dashboard retains Browse Jobs, Apply and application status.
5. **Scroll to the assembly film.** The supplied R logo can play in its engraved frame without covering the controls. It doesn't download above the fold. When reduced motion or a supported data-saver preference is enabled, the poster stays in place unless someone chooses Play.

## Screenshots from the application

| View | Desktop | Mobile |
| --- | --- | --- |
| Front page, first refinement | [Desktop](cycle-1/home-desktop.webp) | [Phone](cycle-1/home-mobile.webp) |
| Front page, second refinement | [Desktop](cycle-2/home-desktop.webp) | [Phone](cycle-2/home-mobile.webp) |
| Contractor field guide | [Desktop](cycle-2/contractor-field-guide-1440.webp) | [Phone](cycle-2/contractor-field-guide-360.webp) |
| Public job board | [Three sample postings](cycle-2/job-board-desktop.webp) | |
| Registration | [Desktop](cycle-2/registration-desktop.webp) | [Phone](cycle-2/registration-mobile.webp) |
| Signed-in contractor listing draft | [Desktop](cycle-2/contractor-compose-desktop.webp) | [Phone](cycle-2/contractor-compose-mobile.webp) |
| Logo film and controls | [Desktop](cycle-2/motion-study-1440.webp) | [Phone](cycle-2/motion-study-360.webp) |

These are browser captures, not concept mockups. Protected views use deterministic local accounts and listings. No real employer or applicant data was needed to make them.

## Reproduce the checks

Use the Node version required by the repository and run these from fresh terminals:

```sh
cd frontend
npm ci
npm test
npm run build
```

```sh
cd backend
npm ci
npm test
```

The normal backend suite starts an isolated MongoDB. Six Redis-dependent cases skip when no test Redis is configured. To cover them, use a disposable **local** Redis with the existing `TEST_REDIS_URL` mechanism. Never point tests at a deployed database or cache.

For an optional recording of the actual worksite illustration, with Node 22+, Chromium/Chrome and FFmpeg installed:

```sh
cd frontend
node scripts/capture-worksite.mjs /tmp/rozgar-worksite.mp4
```

That command captures four seconds of the SVG's own timeline without recording a user, running the backend, or uploading a video. The optional tool is not part of the production build.

If the worksite drawing changes, run `node scripts/worksite-still.mjs` from `frontend` to refresh its animation-free twin. The page chooses exactly one vector for the visitor's motion preference. A test checks that the two drawings cannot silently drift apart.

### Boundaries

The interface uses local original art, the supplied mark/film, locally served fonts and ordinary CSS. There is no new online asset service or animation runtime. Frontend integration tests exercise registration paths, search URLs and history, authenticated roles, applications, job management and notification controls against fixtures. They do **not** prove a real hosted sign-in, a live job post or delivery from a simulated panel. The [design decision](../decisions/046-redesign-without-changing-marketplace-contracts.md) explains the marketplace contracts that must remain stable.
