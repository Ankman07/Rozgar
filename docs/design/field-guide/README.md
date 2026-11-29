# The Rozgar field guide

Rozgar helps a worker find and apply for a job and a contractor post a vacancy and review applicants. The redesign gives each role a clear starting point without changing who can see a listing, create a job or act on an application.

## Review in five minutes

1. **Open `/` as a guest.** Follow **Find work** without signing in, or **Post a job** to enter the two-step contractor registration. Four anime-style trade illustrations slide in on their own when the hero is on screen. The artwork has no visible controls or captions. Hover pauses it; when keyboard focus outlines the frame, Space or Enter toggles a persistent pause. Reduced motion stays on a still. In the field guide below, switching roles changes the instructions, drawing and destination together.
2. **Open `/jobs`.** Pick a trade or open the additional filters, then remove one filter without clearing the rest. Copy the address into a new tab or use Back. The query is the source of truth. The example cards in the screenshots come from local fixtures, not current vacancies. The error, empty and loading views are distinct.
3. **Open `/signup` and `/login`.** A worker has three registration steps, a contractor two. The existing validation, CAPTCHA and recovery messages remain in place. A new visitor can still read the board without a CAPTCHA.
4. **As a contractor, open Job Posting.** The typeset listing preview uses the same form values as the submission: company, title, location, pay, pay period, skills and description. Typing does not publish a job. The preview opens by default on larger screens and folds away on phones; **Post Job** is still the publish action. As a worker, the dashboard retains Browse Jobs, Apply and application status.
5. **Scroll to “Two sides. One mark.”** The orange and navy sides move together as this section comes into view and separate again as you scroll back up. A reduced-motion browser shows the supplied mark already assembled. There is no video or replay control.

## Screenshots from the application

### Anime trade carousel

[Desktop](anime-trades/home-desktop.webp) · [Phone](anime-trades/home-phone.webp) · [All four slides](anime-trades/four-slides.webp)

### Four trades and the scroll-assembled mark

[Desktop hero](four-trades/home-desktop.webp) · [Phone hero](four-trades/home-phone.webp) · [The four illustrations](four-trades/four-illustrations.webp) · [The mark on scroll](four-trades/scroll-mark.webp)

### The working street

The current homepage illustration shows four examples from the wide range of jobs Rozgar supports: plumbing, electrical work, masonry, and construction. The labeled key lets the reader move from the full cutaway to any detail without loading another image.

[Desktop overview](working-street/home-desktop.webp) · [Phone overview](working-street/home-phone.webp) · [Four detail studies](working-street/trade-studies.webp)

The finishing pass gives the poster its own brass-rule cover, pigment sky and typeset trade index. See the [same-viewport comparison](working-street/finish-comparison.webp) or open [the first desktop proof at its original resolution](https://github.com/Ankman07/Rozgar/blob/6e8c81d072d6a436f763b8a793336b4c351c5807/docs/design/field-guide/working-street/home-desktop.webp).

### Earlier checkpoints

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

### Third refinement: from finding work to getting a receipt

| Actual screen | Desktop | Phone |
| --- | --- | --- |
| Worksite overview, with the registration frame | [1440px](cycle-3/home-1440.webp) | [360px](cycle-3/home-360.webp) |
| Roof-level detail: trolley, slings and beam | [1440px](cycle-3/roof-study-1440.webp) | [360px](cycle-3/roof-study-360.webp) |
| Job cards: pay, location, skills and the apply link | [1440px](cycle-3/job-board-1440.webp) | [360px](cycle-3/job-board-360.webp) |
| Sign-in entrance | [1440px](cycle-3/login-1440.webp) | [360px](cycle-3/login-360.webp) |
| Signed-in contractor account sheet (synthetic account) | [1440px](cycle-3/workspace-1440.webp) | [360px](cycle-3/workspace-360.webp) |
| Assembly film: playing and recovering | [Elapsed playhead](cycle-3/film-playing.webp) | [Poster and Retry after a failed load](cycle-3/film-retry.webp) |

The worksite detail keeps the camera on the actual lift instead of enlarging the whole scene around its center. The plate and film frame have their own drawing conventions: registration lines and a measured leader on the worksite; an elapsed ruler on the film. They are separate from the marketplace controls and do not block the primary links.

**Try the functional changes:** follow the field guide's lower link to the job board with a keyboard, then return with Back. On the board, typing a search does not move focus to the heading. Follow a broken path to see the signed-out, usable recovery screen. In a signed-in workspace, a profile reads the existing account session, sample sections are marked, and the mobile Section selector can switch between tasks. Apply gives a receipt on the affected card. If posting succeeds but refreshing the listing fails, refreshing the list retries the read, not the publication. None of these checks requires creating a real user's record.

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

For an optional recording of the **archived** single worksite illustration from the earlier pass, with Node 22+, Chromium/Chrome and FFmpeg installed:

```sh
cd frontend
node scripts/capture-worksite.mjs /tmp/rozgar-worksite.mp4
```

That command captures four seconds of the SVG's own timeline without recording a user, running the backend, or uploading a video. The optional tool is not part of the production build.

If the worksite drawing changes, run `node scripts/worksite-still.mjs` from `frontend` to refresh its animation-free twin. The page chooses exactly one vector for the visitor's motion preference. A test checks that the two drawings cannot silently drift apart.

### Boundaries

The interface uses local original illustrations, the supplied mark, locally served fonts and ordinary CSS. There is no new online asset service or animation runtime. Frontend integration tests exercise registration paths, search URLs and history, authenticated roles, applications, job management and notification controls against fixtures. They do **not** prove a real hosted sign-in, a live job post or delivery from a simulated panel. The [design decision](../decisions/046-redesign-without-changing-marketplace-contracts.md) explains the marketplace contracts that must remain stable.
