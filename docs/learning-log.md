# Learning log

One entry per finished phase, newest last. Entries are written from the commits and diffs, including the mistakes.

## Phase 1: Clean up and README

Commits: `ad66cf6`, `6c226ad`, `6fe9940`, `2b00917`, `e077af1`, `e4b97fb`.

**What I built**
- Deleted the old Django and Supabase mini-project (`miniproject/`, 86 tracked files) and renamed `Django.js` to `config.js`.
- Fixed the environment config: `frontend/.env.example` no longer points at port 8000, and the root `.gitignore` now fits the Node stack.
- Removed dead scaffolding (`store/`, `reference-html/`, empty asset folders, `productsData.js`, the About page) and turned Home into a small landing page.
- Replaced the `alert()` calls in signup with an inline success or error message.
- Wrote the root README (stack, architecture diagram, run steps, API table, roadmap) and tidied the frontend README.

**Why it was needed**
The repo carried a second, unused backend with hardcoded secrets in its history, and the docs described the wrong project. Anyone opening it could not tell which part was real. It is also meant to be shown to employers, so it had to look deliberate and be easy to run.

**How it works**
Nothing new runs. The work is structural: each deletion was preceded by a search for imports, so a file was removed only when nothing referenced it. `alert()` became a `status` state value (`{ type, message }`) rendered as a `<p>` above the form buttons. Success resets the form and error shows the server's message, as before.

**Alternatives I considered**
- Keeping the Django project in an `archive/` folder: rejected because it still carries the credentials and adds noise.
- A toast library for signup messages: rejected, since inline state needs no dependency.

**Mistakes and what they taught**
- A `sed` command meant to remove the About route deleted the whole import line in `Routers.js`, because that line also imported the other pages. `npm run build` still passed. The only clue was the build output: 35 modules transformed instead of the 71 seen after the fix. My explanation, which I did not test, is that the bundler treats the now-undeclared names as globals, so the error would only have appeared in the browser as a `ReferenceError`. Lesson: a passing build does not prove the imports are intact, so read the diff. This is why the editing rules in `AGENTS.md` exist.
- The coding agent told the owner the commits had not been pushed. The history scan later showed `origin/main` already held them. Lesson: check with `git log origin/main` instead of assuming.
- Deleting `miniproject/` also removed its untracked local `.env`. It was git-ignored and held old secrets, so the loss was harmless, but it was not something Git could restore.

**Interview question:** Your build is green but the app crashes on load. What could cause that?
**Answer:** A bundler only checks that the code parses and that imported files exist. A deleted import leaves an undeclared name that is not caught until it is run, so you need tests or a manual run on top of the build, and you read the diff.

## Guardrails

Commits: `8266631`, `df6bb29`, `08b44e7`, `070c8fc`.

**What I built**
- `AGENTS.md` and `CLAUDE.md` with identical rules for coding agents (safe editing, databases, secrets, git, reporting).
- `backend/src/utils/safety.js` with `assertSafeToRun` and `isMainModule`, plus 13 tests with Node's built-in test runner.
- `backend/src/scripts/README.md` with a template for future destructive scripts, and no runnable script.
- A `.githooks/pre-commit` hook that blocks env files, database URIs with an inline password and JWT-shaped tokens.
- A scan of the full git history for secrets.

**Why it was needed**
The `sed` slip in Phase 1 showed that rules written only in a chat prompt are forgotten. Putting them in files that agents read, and putting the secret check in a hook that runs on every commit, makes the safe path the default. Phase 4 will seed thousands of jobs, and the project will later use a hosted database, so a script must be unable to touch anything but a local development database by accident.

**How it works**
`assertSafeToRun` throws unless the `ALLOW_DESTRUCTIVE_SCRIPTS` flag equals `"true"`, the URI is plain `mongodb://`, the host parsed out of the URI is exactly `localhost`, `127.0.0.1` or `::1`, and the database name ends in `_dev` or `_test`. `isMainModule` compares `import.meta.url` with the file Node was started on, so importing a script does not run it. The hook reads the staged content with `git show :path` and uses `grep -q`, so it can name the file without printing the secret.

**Alternatives I considered**
- Checking the host with `uri.includes('localhost')`: rejected, because `mongodb://localhost.evil.com/...` would pass. Parsing the URI and comparing the host exactly avoids that, and a test covers it.
- A secret-scanning tool such as gitleaks: not used, because the task allowed no new dependencies. A plain shell hook covers the basic cases.
- Relying on `.gitignore` alone for `.env`: it does not stop a forced `git add -f`, which the hook test did.

**Mistakes and what they taught**
- The history scan showed a Django `SECRET_KEY`, a database password and a Supabase `anon` key committed in `fd8b297`, and `origin/main` already contained them. The project owner confirmed Supabase and Django are unused, so no rotation was needed. Lesson: scan before the first push, not after.
- The `isMainModule` test compares the file against `process.argv[1]` itself, so it can only pass. It checks the false case properly but is weak for the true case.
- The JWT check first looked too loose: a pattern for any long `eyJ...` string could match base64 hashes in `package-lock.json`. I tightened it to a full JWT shape (two `eyJ` segments and a signature). I reasoned about the false-positive risk but did not test it against the lock file.
- The hook also blocks documentation that contains placeholder URIs like `user:password@`. That is a deliberate trade-off.

**Interview question:** How do you make a destructive script safe to keep in a repo?
**Answer:** Make it refuse by default: require an explicit flag, parse and validate the connection string instead of substring matching, restrict it to local and clearly named databases, run it only when executed directly, and test the guard.

## Phase 2: Relations and the application flow

Commits: `3f4e384`, `49dbb80`, `0a04d0d`, `347239c`, `d2d46d3`, `909dcfc`, plus the commit that added the design records and this entry.

**What I built**
- `Job.postedBy` references the contractor who posted the job; `GET /api/jobs` returns only the contractor's company name and operational location.
- An `Application` model (laborer, job, status, message) with a unique index on laborer and job, and endpoints to apply, list applicants, list a laborer's applications, accept or reject, and delete.
- Cascade deletes: deleting a job removes its applications; deleting a contractor removes their jobs and those applications.
- Frontend: a "Posting as" select on job postings, a Browse Jobs section with an "Applying as" select and Apply buttons, a laborer applications list, and a contractor view of applicants with Accept and Reject. Both selects live in one `ActingAs` component.
- A 409 mapping in the error handler, README endpoint docs, and `docs/metrics.md` (4 models, 4 resources, 22 endpoints, counted from the code).

**Why it was needed**
Jobs, laborers and contractors were unconnected, so the app could not say who posted a job or who applied. The application flow is the core of the product, and it is where the project teaches references, `populate`, unique indexes and nested routes.

**How it works**
`populate` replaces a stored id with fields from the other collection. The jobs list runs two queries: `jobs.find`, then one `contractors.find` with `_id: { $in: [...] }` and a projection of only the selected fields. The application endpoints are checked in order (job exists, job open, laborer given and exists) and then call `Application.create`, copying only the allowed fields. The unique index rejects a repeat with a duplicate-key error (code 11000), which the error middleware turns into a 409. Delete hooks run after `findOneAndDelete` and remove the children.

**The design questions, answered from what I ran**
1. *Reference, not embed.* Contractor details are shared and change, so jobs store an id. What `populate` actually runs: with debug logging on, a list of 3 jobs from 2 contractors produced exactly two queries, with the second using `$in` on both contractor ids. It is one query per populated path, not one per job.
2. *What breaks if `applicants` were an array inside Job?* From reasoning, not tested: the array has no upper bound and a document is capped at 16 MB; a laborer's own application list would need a search inside every job's array; and every status change would update a growing parent document.
3. *Duplicates without the index.* Observed: two simultaneous identical applications both ran `jobs.findOne`, `laborers.findOne` and `insertOne` before either finished, so a code-level check would have passed both. With the index, one request got 201, the other 409, and one document was stored. I did not remove the index to reproduce the actual duplicate. The sequence without it is: request A checks (none found), request B checks (none found), A inserts, B inserts.
4. *Route shape.* Create and list nest under the parent (`/jobs/:jobId/applications`) because an application cannot exist without a job. Update and delete use `/applications/:id` because the id already identifies it.
5. *Limited populate fields.* Observed: the job list showed only `_id`, `companyName` and `operationalLocation` for the contractor, with no PAN or contact details.
6. *Allowlist.* Observed: a PATCH that also sent `job` and `laborer` changed only `status`. Sending `banana` or `pending` returned 400.
7. *Cascade limits.* Observed: after deleting a job its application list was empty, and after deleting a contractor their jobs returned 404. The limits are from reading and design, not from failure tests: the hook only fires for `findOneAndDelete`, and it is not transactional. A laborer delete does not cascade at all.
8. *Temporary identity.* The body ids work for a demo and are unsafe, because the client can claim to be anyone. Each use is marked `TODO(phase-3)`.

**Alternatives I considered**
- Embedding contractor details or applications (rejected above), a check-then-insert instead of an index, soft delete or transactions instead of delete hooks, and a separate controller for contractor jobs versus one more generic hook (I used a small `populate` option on the generic controller and one extra handler).

**Mistakes and what they taught**
- I wrote all the code before I could run it, because no MongoDB was available until Docker was started. When I did run it, all 13 curl steps and the browser flow matched the plan, but that was luck as much as care: the first live run is where mistakes normally show up.
- Making `postedBy` required in the first commit meant the old frontend job form got a 400 until the frontend commit (`d2d46d3`), so that intermediate commit is not a working app. Splitting by layer is tidy but leaves a broken step in between.
- While reviewing the diff, before running anything, I saw that the status toggle swapped the updated job (an unpopulated PATCH reply) into the list, which would have dropped the company name. I changed it to merge only `status`. This was caught in review, not by a test.
- Reading my own cascade code afterwards, I noticed a laborer delete leaves applications behind. I documented it instead of widening the phase.

**Interview question:** How do you stop a user from applying to the same job twice?
**Answer:** Put a unique compound index on the pair (laborer, job) and handle the duplicate-key error as a 409. A check before inserting can pass for two simultaneous requests, so only the database can guarantee it.

## Phase 3: Authentication, roles and validation

Commits: `1c8fd99`, `9d4bd7f`, `27c45f7`, `b54e96b`, `10be479`, `a518011`, `accd00a`, plus the commit that added the documentation, decision records 008 to 014 and this entry.

**What I built**
- Accounts: `POST /api/auth/register`, `login` and `GET /api/auth/me`, a `User` collection, bcrypt password hashing and signed login tokens (JWT).
- `requireAuth`, `requireRole` and `requireOwner`, and rules for every route (public, any logged-in user, the owner, a role, or an admin).
- zod validation for every request body, `helmet`, a 10 KB body limit, and CORS limited to `CORS_ORIGIN`.
- A locked-down CRUD factory: per-resource lists of writable fields and per-route guards. The two profile `POST` routes were removed.
- Only the last 4 Aadhaar digits are stored, and PAN is excluded from queries by default.
- Frontend: a real login, a one-request signup with the API's field errors shown beside the inputs, an `AuthContext`, a `ProtectedRoute`, and a Logout button. The Phase 2 "acting as" selects were removed.
- 48 unit tests (no database), 7 decision records (008 to 014), and an updated architecture document.

**Why it was needed**
In Phase 2 anyone could do anything: the caller named who they were in the request body, any schema field could be written, and Aadhaar and PAN were stored and returned in full. The app cannot be shown to anyone, or deployed, in that state.

**How it works**
At login the server checks the password with bcrypt and returns a token that carries only the user id and role. On each later request `requireAuth` verifies the token (HS256 only) and loads the user from the database. Then a role or ownership check decides: 401 if the caller is unknown, 403 if known but not allowed. The body is validated and reduced to the writable fields. The server sets identity itself (`postedBy`, the applicant) from the logged-in user.

**The design questions, answered from what I ran**
1. *401 versus 403.* 401: `GET /api/auth/me` with no token, a garbage token, an expired token, or an unsigned `alg: none` token. 403: a laborer calling `POST /api/jobs`, or laborer B reading laborer A's applications (both logged in, neither allowed).
2. *Separate `User` collection.* One login for every role, and an admin needs no profile. I used `refPath` with a `profileModel` field so `profile` can point at either collection; storing only the role and choosing the model in code would also work but cannot be populated without branching.
3. *Hash, not encrypt; the cost factor.* Measured here with bcryptjs: cost 10 took 114 ms, 12 took 449 ms, 14 took 1819 ms (median of 5). A higher cost slows an attacker and every login equally. If logins got slow under load I would consider native bcrypt and rate limiting before lowering the cost much. Two hashes of the same password differed (tested), which is the salt.
4. *User enumeration.* The wrong-password and unknown-email responses were byte-identical, and over 10 requests each the medians were 446 ms and 438 ms with overlapping ranges, so I saw no noticeable difference. The dummy compare keeps the unknown-email path as slow as a real one. I did not measure the path without it, so I can say what it prevents (a fast answer that reveals the email is unknown) but not how big the gap would have been.
5. *If the secret leaks, and why pin the algorithm.* Anyone with the secret can forge a token for any user, including an admin, until it changes. Pinning HS256 means a token that names another algorithm is rejected: my tests confirm that an unsigned `alg: none` token and an HS512 token both fail, and so does a payload that was edited after signing.
6. *Where the token lives.* A Bearer token in `localStorage`: simple and works across domains, but any injected script can read it. An httpOnly cookie hides it from scripts but needs CSRF protection and cross-site cookie settings. No refresh tokens and no revocation yet.
7. *Loading the user each time.* One query by id per request. Observed: after a user was deleted, the same token got 401 immediately.
8. *Identity from the token (IDOR).* Demonstrated on a scratch copy of the Phase 2 code: Alice sent Bob's id in the body and got a 201, and Bob then had an application he never made. On the new code Alice sent Bob's id in the body and the application belonged to Alice. Anyone could also list every laborer's record and reassign a job's `postedBy` on the old code.
9. *Allowlist.* A job `PATCH` with `postedBy`, `status` and `hacker` changed only `status`. A `PATCH` with only unknown fields got 400.
10. *Data minimization.* After registering with a 12-digit Aadhaar number, the stored document had `aadhaarLast4` and no `aadhaar` field, and the full number appeared nowhere in it. I have not verified the current rules on handling these numbers.
11. *Validation at the boundary.* A bad PAN came back as `{ field: "profile.pan" }`, a password of 80 characters and `role: "admin"` were both refused, an 11 KB body got 413, a request from `http://evil.example` got no CORS header, and `helmet` headers were present.
12. *Known gap.* There is no rate limiting. I did not try a brute-force attack, so that gap is stated, not measured.

**Alternatives I considered**
- Credentials on each profile model, native `bcrypt` or `argon2` instead of bcryptjs, an httpOnly cookie, trusting token claims without loading the user, ownership checks inside each handler, and a policy library. Each is covered in its decision record.

**Mistakes and what they taught**
- The tasks are not independent. The auth endpoints needed `requireAuth` (Task 5) and the validation schemas (Task 4), and the CRUD lockdown (Task 6) cannot be switched on without the route rules (Task 5). I committed in a different order from the numbering and put Tasks 5 and 6 in one commit. Lesson: plan commits around what can run, not around the checklist.
- I expected a bad token in the browser to send me to login when I opened "Job Posting". It did not, because that screen only calls a public route that ignores the token. The redirect did happen on "Application Management", which needs a valid token. My expectation was wrong, not the code.
- The old signup label said "Aadhaar Number or Labor Card Number", but the API now accepts only a 12-digit Aadhaar number, so a labor card number would be rejected. I changed the label and did not add a way to enter one.
- To keep the real login honest I removed the simulated mobile-OTP tab and the "Forgot password" alerts, since neither did anything real. That removes screens, which you may want back as real features in a later phase.
- Error `details` for a rule that spans the whole body (for example "send at least one field") come back with an empty `field`. It works, but it is a rough edge.

**Interview question:** Why does a login endpoint return the same message for an unknown email and a wrong password, and still hash something when the email is unknown?
**Answer:** Different messages or different response times would let an attacker find out which emails have accounts (user enumeration). The same message hides it in the body, and comparing against a dummy bcrypt hash hides it in the timing.

## Phase 4: Search, filter and pagination

Not started.

## Phase 5: Redis caching and rate limiting

Not started.

## Phase 6: Cloudflare Turnstile on signup and login

Not started.

## Phase 7: Automated tests and CI

Not started.

## Phase 8: Deploy and publish

Not started.
