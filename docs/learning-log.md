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

Commits: `17d7a3b`, `9c7b8bb`, `8c15148`, `434fd44`, `c60979b`, `5ce7066`, `6b948dc`, plus the commit that added the documentation, decision records 015 to 020 and this entry.

**What I built**
- A queryable job schema: `skills` as a list, `pay` as `{ min, max, period }`, and a server-set `locationKey`.
- `GET /api/jobs` as a search (keyword, location, skills, pay range, sort, page, limit), validated with zod, returning `{ data, page, limit, total, totalPages }`, and the same parameters on a contractor's job list with an owner-only `status`.
- A pure query builder and pagination helper with unit tests (126 tests now), and a weighted text index plus four compound indexes, each chosen from `explain()` output.
- Three guarded scripts (seed, build indexes, explain), run against a local `rozgar_bench_dev` database with 100,000 jobs.
- A public `/jobs` search page with a 300 ms debounce, request cancelling and the search in the URL, and paginated job lists for contractors.

**Why it was needed**
`GET /api/jobs` returned every job. That is fine for ten and useless for ten thousand, and finding a job is the reason the app exists. The list is also the most-read endpoint, which is why Phase 5 will cache it.

**How it works**
`buildJobQuery` turns the parameters into a MongoDB filter, sort and projection using exact matches on normalized values, and `$text` for keywords. The sort always ends in `_id`. The page and the total are two queries. The indexes let MongoDB return rows already in the requested order and stop after one page.

**The design questions, answered from what I measured** (one machine, 100,000 jobs, medians of 5 runs; details in `docs/metrics.md`)
1. *Why can an index help an array but not a comma string?* An index on an array path holds one entry per element, so "needs welding" is a lookup. An index on the whole string can only match the whole string, and finding "welding" inside "welding, masonry" needs a substring match, which means a regular expression. Skill-only went from a full scan of 100,000 documents (69 ms) to 20 documents (0 ms).
2. *The cost of `{ location: /pune/i }`.* The baseline was a full scan (91 ms). After the indexes it looked fast (9 ms, 643 documents), but only because the planner walked the newest jobs and stopped after 20 matches, as about 1 job in 30 is in Pune. A regex that matches nothing examined all 90,068 open jobs and took 621 ms, and counting with a regex took 341 ms against 3 ms for an exact match. An unanchored, case-insensitive regex cannot use the index to find matches, so its cost depends on how rare the match is.
3. *Text index, and "plumb" versus "plumber".* A text index is an inverted index: word to the jobs containing it. "plumb" and "plumber" are different stems under English stemming, so a search for "plumb" returned the 248 "plumbing" jobs and not the 125 "plumber" jobs. In the language test, `english` found "plumbers" (125) and "weld" (550) where `none` found 0 for both, and the Hindi words in Latin letters matched the same in both, so I kept `english`. Several words are OR (7,198 for "arc welder", against 5,101 and 2,220 alone). I did not test creating a second text index; that limit is from MongoDB's documentation.
4. *ESR, shown with a wrong order.* `{createdAt, status, locationKey}` forced through `hint()` examined all 100,000 keys and took 312 ms, slower than no index (about 64 ms). The planned `{status, locationKey, createdAt}` still needed an in-memory `SORT` (2,974 keys, 12 ms) because the API's sort ends in `_id`; adding `_id` made it 20 keys and 0 ms.
5. *Page 1 against page 2000.* Without an index, 95 ms against 246 ms. With the index, as the API runs it, 0 ms against 176 ms: skip walks 40,000 index keys. The same query with a hint took 24 ms, so most of the remaining cost is the planner comparing 4 plans on every request; I did not find out why the plan is not reused. Keyset pagination removes the skip, and I would switch if users go deep, but I did not measure where that point is.
6. *The envelope and `total`.* The count costs 40 ms for the unfiltered list (the page itself 0 ms) and 3 to 14 ms for filtered ones. A `hasNext` flag would save only that 40 ms and the UI wants "page x of y", so I kept the total and left it for Phase 5 to cache.
7. *Validating query parameters.* `limit=1000`, `limit=0`, `page=0`, a 101-character `q`, `sort=relevance` without `q`, `minPay` without `period`, a bad `minPay`, and more than 5 skills each returned 400 with a field list. A page past the last returned 200 with empty data.
8. *Public and owner views.* A public caller, another contractor, a laborer and a caller with a garbage token all saw only the open job even with `status=all`. The owner saw 2 with `status=all`, 1 with `closed` and 1 with `open`.
9. *Debounce without cancelling.* Typing "arc welder" quickly produced one request, not ten, and the space survived. Cancelling is separate: the first request in the browser log was `ERR_ABORTED` (React's StrictMode runs the effect twice in development), so the abort path works. What goes wrong without it, which I reasoned about and did not reproduce (responses took 2 to 20 ms here), is that debounce only spaces requests out: a slow answer to an older search can arrive after the answer to a newer one and replace it.
10. *Indexes built on purpose.* The scripts set `autoIndex` off, so after seeding only `_id` existed, and every baseline query was a full scan with an in-memory sort (54 to 246 ms). Production usually disables `autoIndex` and builds indexes in a controlled step.

**Alternatives I considered**
- A regex search, a comma string with a text index, an external search engine, a pay-range index, cursor pagination, and a `hasNext` flag instead of a total. Each is covered in its decision record (015 to 019).

**Mistakes and what they taught**
- The planned indexes were not enough. The first set still sorted in memory (no `_id`), left the unfiltered list on a full scan, and made "sort by highest pay" worse (110 ms to 538 ms). I only found out by running `explain`. Two more indexes were added from the evidence, and the log of what was tried is in `docs/metrics.md`.
- The regex "what not to do" row looked fine at first (9 ms). If I had stopped there I would have written that regex is cheap. I added a regex that matches nothing to see the real cost.
- Two script bugs: the baseline run crashed because MongoDB refuses `$text` without a text index (a result, not an error, so the script now reports it), and the experiments mode tried to create an index identical to a real one (it now reuses the real index). Neither touched data.
- While reviewing the search component I found it would delete a space the user had just typed (it trimmed the text into the URL and wrote it back) and that the debounce timer read an old copy of the URL. Both were fixed before the browser test.
- I appended the new tests to `safety.test.js` with a shell heredoc instead of the edit tool. It is not a stream editor, but it is against the spirit of the editing rule, so I tidied the file with the edit tool afterwards.
- The commit that changed the endpoints (`8c15148`) breaks the old frontend job lists until the frontend commit (`6b948dc`). Splitting by layer leaves a step in between that does not work.
- I could not reproduce the instability the `_id` tiebreaker guards against (no duplicates or gaps with the sort on `createdAt` alone), so the tiebreaker is justified by the guarantee, not by a failure I saw.
- The Docker container from earlier phases publishes MongoDB on all network interfaces, not only localhost, and MongoDB has no password. I did not recreate it; the README now shows the safer command.

**Interview question:** A query filters on status and location and sorts by newest. What index would you build, in what order, and what goes wrong with the wrong order?
**Answer:** Equality fields first, then the sort field, then range fields: status, location, then createdAt, with `_id` at the end if you sort by `_id` as a tiebreaker. In the wrong order MongoDB cannot return rows already sorted, so it either sorts in memory or reads far more index entries. Here the sort-first order examined all 100,000 keys and was slower than having no index.

## Phase 5: Redis caching and rate limiting

Commits: `1156fad`, `49783bc`, `37839bb`, `5ea5294`, `04b4efb`, `1c40c70`, `0e91732`, plus the commit that added the documentation, decision records 021 to 026 and this entry.

**What I built**
- A Redis client and a cache service that fail open (`backend/src/cache/`), a key builder that works from the validated, canonical search, and model hooks that bump a version number on every write to a job or contractor.
- A cache-aside wrapper on `GET /api/jobs` only, with single-flight, TTL jitter, a 256 KB cap, a 100 ms timeout on every cache call, and an `X-Cache: HIT | MISS | BYPASS` header.
- Rate limiting with a Redis store: 300 requests a minute per IP on `/api`, 20 logins per 15 minutes per IP, 5 failed logins per 15 minutes per IP and email, 5 registrations an hour per IP. 429 answers carry `Retry-After`; the frontend shows a countdown on login and signup and a calm message in search.
- A benchmark script with 40 query shapes (skewed), four scenarios, a per-shape table and a login burst. 206 tests now (80 more than at the end of Phase 4).

**Why it was needed**
The job list is the most-read endpoint and most visitors repeat a few searches. Login had no limit, so passwords could be tried as fast as bcrypt allowed.

**How it works**
A request reads the version number, builds `rozgar:jobs:list:v<version>:<hash>` from the canonical search, and asks Redis. A miss runs the query once (concurrent misses for the same key share that load), stores the answer with a TTL of about 60 s, and returns it. A write increments the version, so old keys are never read again and expire by TTL. If Redis is down, slow or not configured, the request goes straight to MongoDB.

**The design questions, answered**

(Measurements are from one machine, medians of 3 runs, 30 s, 50 connections; details and limits are in `docs/metrics.md`.)
1. *Cache-aside against the alternatives.* The list has endless query shapes (any keyword, city, skill, pay range and page) and one job can sit in many of them. Write-through would have to find and rebuild all of them on every write; write-behind puts data we cannot lose into a cache. With cache-aside the database stays the truth, the cache holds copies that expire, and a failure costs speed only.
2. *Why the key uses canonical parameters.* `?page=1&limit=20` and `?limit=20` are the same search and must share an entry, and unknown parameters must not change the key, or anyone could fill Redis with endless variants of one query. The key is built from the validated, defaults-filled, normalized parameters, and a unit test checks that the 40 benchmark shapes make 40 different keys.
3. *What the cached response depends on.* The jobs, and the contractor's public fields that are filled in (company name and location). So the version is bumped on writes to either model, including the cascade deletes, and I checked by hand that a job create, update and delete, a contractor change and a contractor delete each made the next list request a `MISS`. The public list is the same for everyone (it only shows open jobs with public fields), which I checked in the code before caching it.
4. *What a stampede is, and what single-flight fixes and does not.* When a popular key expires, many requests miss together and all run the same query. Single-flight makes concurrent misses in one process share one load (a unit test runs 20 concurrent calls and the loader runs once). It does not help across several API instances: each runs its own load. I did not run a stampede against the real database, so I have no measurement of how much it saves.
5. *Why a version bump beats `KEYS`.* `KEYS` walks the whole keyspace and blocks Redis, which handles one command at a time; `SCAN` is not atomic and can miss keys created while it runs. `INCR` is one instant command and makes every old key unreachable. The cost shows in scenario C: one write per second made the hit ratio 92.8% and p95 88.9 ms against 42.6 ms with no writes, because each write empties the whole list cache. A write rate of one per second is where I measured a clear cost; I did not find the rate at which the cache stops paying off.
6. *Fail open or fail closed.* The cache fails open: Redis down means answers from MongoDB. In scenario D I stopped Redis 10 s into a run: 0 errors, 0 server errors, and 42.0% of responses were `BYPASS`. For the rate limiters, failing open means the limits disappear while Redis is down, which weakens the brute-force protection. Failing closed would make Redis a dependency of every request. I chose open for both and wrote down the cost.
7. *The offline queue.* A Redis client normally queues commands while disconnected and waits for the reconnect. With the queue on, every cached request would wait during an outage, which is worse than having no cache at all, because the request has a database answer available. I set `disableOfflineQueue` so commands fail at once. I reasoned about the queued behaviour and did not measure it, so I have no number for how long requests would hang.
8. *How a fixed window can be bursty.* A client can send a full quota at the end of one window and another full quota at the start of the next, so up to twice the limit in a short time. I did not reproduce this; it follows from how a fixed window counts. The library also offers other algorithms, but fixed window is simple to explain and enough here.
9. *What `trust proxy` changes.* Behind a proxy, `req.ip` is the proxy's address unless Express is told how many hops to trust, so every client would share one limit. Trusting too many hops is worse: a client can send its own `X-Forwarded-For` and pick its address. With `TRUST_PROXY` off, I checked by hand that a forged header did not change the key that was counted. I did not test it behind a real proxy; Phase 8 must set the number for the host.
10. *Why per-account-only lockout is abusable.* If the key were only the email, anyone could lock a victim out by typing their email wrong five times. The failed-login limit is keyed by IP and email together, and a separate per-IP limit stops one machine trying many accounts. I checked by hand that the 6th wrong password for one email returned 429 while a different email from the same address was still answered, and the benchmark's login burst shows the same (attempts 1 to 5 were 401, 6 and 7 were 429 with `Retry-After: 898`). The cost is that many real users behind one IP share limits.
11. *Why one hot URL, averages and same-machine load generation mislead.* One URL is almost always a hit and overstates a cache, so the benchmark uses 40 shapes drawn with a skew (the top one is 23.4% of requests; the mix is invented, not real traffic). Averages hide the slow tail, so I report p50, p95 and p99. And autocannon, the API, MongoDB and Redis share one CPU, so the warm p50 of 33 ms includes queueing for CPU: a single warm request alone took 4.6 to 6.7 ms.

**What the cache did and did not buy** (3 runs, median)
- No cache: 563 req/s, p50 88.5 ms, p99 224.4 ms. Cache warm: 1488 req/s, p50 33.0 ms, p99 51.3 ms (2.6 times the throughput).
- It was not equally useful for every query. A single city or a single skill cost 11.5 to 14.0 ms cold and 4.6 to 5.6 ms warm, a saving of 6.6 to 8.5 ms. The two slowest pay-range searches saved 145.6 and 249.8 ms. For the cheap shapes the per-request gain is small.
- With one write per second it was still better than no cache, but p95 doubled compared with the warm case.

**Alternatives I considered**
- Write-through, tag sets and key deletion for invalidation, a Redis lock instead of in-process single-flight, a sliding window or token bucket, caching the user lookup, and `Cache-Control` at the HTTP layer. Each is in decision records 021 to 026. `Cache-Control` (browser and CDN caching) is a separate layer that I did not use.

**Mistakes and what they taught**
- The benchmark's hit ratio first showed n/a. autocannon hands over response headers with their original capitalisation (`X-Cache`), and I looked for lowercase. The lookup is now case-insensitive.
- Scenario D would have reported a hit ratio of 100%, because bypassed responses are left out of the ratio. A reader would take that as "the cache still worked while Redis was down". I added a "bypassed" column and say in the metrics that the ratio means nothing in D.
- The final benchmark's login burst failed at the end of the full run, so `results.json` was never written. The cause I believe (not proven directly): rate limit counters live in Redis and outlast the API process, and the shape step had already used up the burst server's default limit. The script now waits out the window. The tables in `docs/metrics.md` come from the console output of that run, and the medians were computed by hand.
- Eleven unit tests with a hanging fake client were cancelled by the test runner, because I had called `unref()` on the timeout timer and the process believed nothing was pending. A timer you rely on must keep the process alive. In the invalidation tests, Mongoose's hook runner (`Kareem`) uses callbacks, so `assert.doesNotReject` on its return value failed until I wrapped it in a promise.
- The pre-commit hook blocked `.env.example` and two test files because they contained password-shaped URLs. The hook was not bypassed; I reworded the comment and built the fake URLs from parts.
- My first check that the limiter counters survived a restart looked at the wrong key. I redid it with the registration counter (6 used before the restart and after, with the time left still counting down).
**Interview question:** Your cache is stale for up to a minute after a write. How would you invalidate it without scanning keys, and what does that cost?
**Answer:** Put a version number in every key and increment it on writes. Old keys become unreachable at once and expire on their own, and it takes one cheap command with no scanning. The cost is that one write empties the whole cache (even entries that were not affected) and dead keys use memory until their TTL ends, which suits a read-heavy workload and not one with frequent writes.

## Phase 6: Cloudflare Turnstile on signup and login

Commits: `bb1b356`, `4545e54`, `24e18e2`, `f68101c`, `02e9e15`, `1ac387b`, `053e737`, plus the commit that added the documentation, decision records 027 to 031 and this entry.

**What I built**
- Validated Turnstile settings (`backend/src/config/turnstile.js`) with a start-up check: no secret stops the server, and in production so does one of Cloudflare's three published test secrets.
- A verification service (`backend/src/services/turnstile.js`) that calls Cloudflare's `siteverify` with Node's built-in `fetch`, has a 3 s timeout, never throws, and returns `ok` or a reason.
- A `requireTurnstile(action)` middleware on register and login that answers `400 captcha_required`, `400 captcha_failed` or `503 captcha_unavailable`, and removes the token from the body.
- A `TurnstileWidget` React component, and the login and signup forms using it. A latency script. 246 tests now (40 more than at the end of Phase 5).

**Why it was needed**
Rate limits ask "how often?" and cannot tell a person from a script, and a script with many addresses stays under per-address limits. Turnstile asks "is this a person?".

**How it works**
The widget produces a token in the browser. The form sends it with the credentials. The API sends it to Cloudflare, requires the same `action` (and with a real secret an allowed `hostname`), and only then runs the handler.

**The design questions, answered**

(What I observed is from one machine; details and limits are in `docs/metrics.md`.)
1. *What does an attacker lose if the check is client-side only?* Nothing. A token is only a claim, and the API is reachable without the page, so a script posts straight to it. The attacker loses something only when the API sends the token to Cloudflare. I checked the other direction with a stand-in server that counts calls: requests without a token, with a 3,000-character token or with a malformed body made no call, and a valid-looking request made exactly one.
2. *How do the defenses differ?* Validation asks "is this well formed?", bcrypt's cost asks "how expensive is each guess?", rate limits ask "how often, from where?", Turnstile asks "is this a person?", and the token asks "who is this?". None replaces another. The README has one table with the threat, the defense, the phase and what it does not cover.
3. *Why does the order matter?* Each step costs more than the one before: a limiter count, the body check, a call to Cloudflare, bcrypt and the database. Putting them in that order means a malformed request never pays for Cloudflare and a failed captcha never pays for a password hash. A request that fails the captcha still counts against the limiter: I sent 7 failing logins for one email and the 6th returned 429, while a different email from the same address still got the captcha answer.
4. *Why fail closed here and open in Phase 5?* The cache is an optimization, so when it fails the answer is still right. Turnstile is a security gate, and a gate that opens whenever it cannot check is bypassed by making the check fail. The cost is real: during a Cloudflare outage nobody can register or log in. I saw a closed port answer 503 in 5 to 55 ms and an endpoint that never answers give 503 at 3.0 s, for both routes. The alternative, failing open for login only, is written down in record 028.
5. *What does the `action` binding prevent?* A token earned on the login form being replayed on the registration form (or the other way round). The server requires the action it expects. Against Cloudflare's test secrets I could not see this work, because they return no action, so the check is enforced only with a real secret and tested with a fake `fetch`. It has not run against the real service.
6. *Why are tokens single use?* A reusable token would be a pass an attacker could solve once and spend forever. Cloudflare accepts each token once, within about 5 minutes. Their reuse detection is eventually consistent, so a replay within a few seconds may still pass. This is why the form resets the widget after every submit; I saw the button re-enable after a failed login with the real widget and the test key, and the second attempt worked. The test token is the same text every time, so I could not tell a new token from an old one by looking at it.
7. *Why do test keys beat an off switch?* They run the real code and the real HTTPS call with a fixed outcome, so development, tests and production differ only in which key is configured. A flag is one wrong value away from silently removing the protection in a deployed environment, and it makes the tested path differ from the real one. The server also refuses to start in production with a test secret.

**What the check costs** (one machine, one connection, test secret; `docs/metrics.md`)
- About 16 ms median with an open connection, 63 to 113 ms after 8 s idle, and a first call of 188 ms in one run and 1,102 ms in another (I did not find out why they differ). I did not measure how often a cold call comes near the 3 s timeout.

**Alternatives I considered**
- Checking in the browser only, another captcha, failing open for login, a disable flag, a wrapper package for React, and invisible mode with `execute()`. Each is in decision records 027 to 031.

**Mistakes and what they taught**
- My first test of "the secret and token never appear in a log" failed. I had filtered logged error codes to short lowercase text, and a look-alike value passed the filter. Now only Cloudflare's documented codes are logged by name and anything else is logged as `unknown-code`. A filter on what text looks like is weaker than a list of what is allowed.
- A real surprise from the documentation check: it says the always-pass test secret accepts only the dummy token, but when I called it with another string it also returned success. I record what I saw and keep the docs' wording out of the code's behavior.
- The `turnstileToken` field had to be in the zod schema, or validation drops it as an unknown field before the middleware sees it. It is optional in the schema, because "no token" must answer `captcha_required` and not a generic validation error, so presence is checked by the middleware.
- In the browser my first run showed the "could not load" path (the built-in browser could not resolve Cloudflare's host once), which tested the blocked-script message by accident. Later the real widget loaded. I then spent time on an apparent "button stays disabled after reset" bug that was my own stub replacing `window.turnstile` after an earlier script failed halfway. With a fresh page the real widget behaved correctly. Lesson: when a test seems to show a bug, check the test setup first.
- Moving validation before the strict limiters changed Phase 5's behaviour: a malformed body no longer counts as a failed login. I think that is better, and I recorded it in 029, but it is a change to something already merged.
- A fake `fetch` that ignores the abort signal would have hung my service, so the timeout also races the whole call, including reading the body.
- I appended a CSS rule to a stylesheet with `printf` instead of the edit tool. It is not a stream editor and it was a style file, but it is against the spirit of the editing rule.

**Interview question:** Your login form has a captcha. A teammate says the widget makes the endpoint safe from bots. What do you tell them?
**Answer:** The widget only produces a token, and anyone can send a request without the page. The server has to send every token to the provider and refuse the request unless the provider confirms it. It also has to decide what to do when the provider is unreachable: for a security check, refuse (fail closed), because a gate that opens when it cannot check can be bypassed by breaking the check.

## Phase 7: Automated tests and CI

Commits: `d84802a`, `a4f1611`, `dca3b8d`, `9dc763a`, `3a1374d`, `d6f2275`, `8f81e40`, `18389c8`, plus the commit that added the documentation, decision records 032 to 037 and this entry.

**What I built**
- Vitest in both folders, the 246 old tests ported (same names), and a test environment: a real MongoDB in memory (`mongodb-memory-server`, pinned to 7.0.45), setup that ignores `.env`, `MONGODB_URI` and `REDIS_URL`, factories, and a guard-checked `clearDatabase`.
- `createApp(deps)`, so tests build the app with fakes through the same door `server.js` uses.
- 329 API integration tests with Supertest, 14 Redis tests (6 need a real Redis and are skipped by default), 66 frontend tests, and 11 new unit tests.
- A table of every route and every kind of caller, `docs/test-matrix.md` (23 endpoints, 0 `GAP` cells), a GitHub Actions workflow with three jobs, and six decision records.

**Why it was needed**
The curl checks in earlier phases proved things once. Nothing proved they still held after the next change. Now a wrong ownership check, a missing guard or a lost index fails a test in under two minutes.

**How it works**
The integration tests send real HTTP requests to the real Express app, against a real MongoDB engine that lives in memory for one test run, so unique indexes, text search, `populate` and cascade hooks behave as in production. Only the edges are fake: the Turnstile check, Redis (a map in memory, or a real local one in the optional tests), and the network.

**The design questions, answered**

(Numbers come from the reports named in `docs/metrics.md`; one machine.)
1. *The pyramid, and why API integration tests lead here.* Many unit tests of pure logic (257), a solid layer through HTTP against a real database (329), a few component tests (66), and no end-to-end browser tests. This app is thin glue between HTTP and a database. The rules that matter (who may edit a job, which fields a client may set, a double click becoming a 409) are decided by the middleware order, the allowlists and the indexes, and only a request through the whole stack proves them. What this layer does not catch: a real browser, the real Cloudflare service, load and timing, a replica set, and a mismatch between the frontend and the API, because the frontend tests mock the API module.
2. *Behavior against implementation.* `POST /api/jobs › the job is posted by the caller, whatever postedBy the body names` says what must be true: it posts a body naming someone else and reads the stored owner. A test saying "`setOnCreate` was called" would pass while the bug lived. The proof of the difference: when I turned the auth router into a factory and removed the module-level limiters, not one API test had to change, because they only use HTTP; and when I broke the allowlist by hand, the behavior tests failed (7 of them) with names that read like sentences.
3. *A real in-memory engine against mocking Mongoose.* A mock would test the mock. These checks needed the real engine: the duplicate application becoming a 409 through the unique index (and two requests at the same moment, one 201 and one 409), the text index ranking a title match above a skills match above a description match, `populate` returning only the public contractor fields, and the cascade hooks. When I removed the unique index by hand, 3 tests failed. The costs: a 605 MB first download (65 MB on disk), and about 90 s for the whole backend suite here.
4. *What dependency injection changed.* `app.js` used to build the app at import time from singletons for the limiters, Redis and the Turnstile check, so a test could not pass small limits or a fake verifier without environment variables or test-only flags. `createApp({ limiters, verifyTurnstile })` takes them, `server.js` is the only place that builds the real ones, and the cache goes through a facade with `initCache()` because the model hooks need it too. The behavior did not change: a 24-step smoke test printed the same transcript before and after, with and without Redis.
5. *A flakiness mechanism I guarded against (it really happened).* In the first run with two integration files, 3 tests failed that passed alone: the files ran at the same moment and each cleared the shared `rozgar_test` database under the other. I set `fileParallelism: false` (Vitest ignores it inside a project, so it is at the top level) and the failures were gone. Two more mechanisms bit while writing: two applications created in the same millisecond tie on `createdAt` and that list has no tiebreaker (one failure in the first five full runs; the test now sets a time), and a frontend debounce test failed when the fake clock was also allowed to run in real time.
6. *What coverage does and does not tell.* Backend coverage is 94.68% of lines by default, 96.48% with the Redis tests on. It told me true things: `server.js` is at 0% (no test starts the real server) and the Redis-backed limiter store only runs with a real Redis. It could not tell me what `models/Contractor.js` shows: its lines are 100% covered, yet when I deleted its cache hook only one test failed. The number also moved with line endings (94.68% in my working copy, 94.30% in a fresh Windows clone) with no change to the tests. So there is no gate: a threshold would reward tests that run lines without checking anything.
7. *The deliberate breakage.* Five important checks, broken by hand one at a time, each restored with `git checkout`: the job ownership check (1 test failed), a login-only route made public (7), `postedBy` accepted from the body (7), the unique index on applications (3), and the cache version bump in one model hook (1). 5 of 5 were caught, so no test had to be added after the check. Two of them were caught by a single test, which is thin.
8. *Why Vitest, and what would change the answer.* Both packages are native ES modules. I read the Jest documentation (30.5) on 2026-11-16: ES module support is still called experimental and needs `--experimental-vm-modules`. Vitest works with them directly, shares Vite's configuration on the frontend and has a Jest-compatible API, so the skills transfer. Jest is still the more widely listed tool. The answer would change if Jest's ESM support left experimental status, or on a team that already standardized on Jest.
9. *What CI catches and misses.* It catches "works on my machine": a file that was never committed, a dependency that is not declared, an environment variable that exists only locally. I ran the closest local match, a fresh clone into an empty directory with `npm ci`, and it passed (backend with coverage, frontend tests and build, Redis tests), so nothing was missing or undeclared. It does not catch design mistakes, performance problems, or anything no test checks. The workflow itself had not run yet when this was written: nothing was pushed, and I could not run GitHub Actions locally. It has run on every push since.

**Alternatives I considered**
- Jest, mocked Mongoose, a shared development database, test-only flags in the app, a coverage threshold, pinning actions to commit SHAs, and end-to-end browser tests. Each is in decision records 032 to 037.

**Mistakes and what they taught**
- `npm install` picked Vitest 5 first, and it refused to install in the frontend because Vitest 5 needs Vite 6 and the frontend is on Vite 5. I pinned both packages to Vitest 3.2 and did not touch the build tool.
- Several of my own expectations were wrong, and the code was right. Registering with `{ title: { $ne: null } }` returns 400 (validation wants text), not "the operator is dropped"; Express 5 reads `location[$ne]` as one odd parameter name and ignores it; and the draft-8 `RateLimit` header says `r=4`, with the quota in `RateLimit-Policy` (`q=5`).
- My check that the matrix test catches a false cell edited `docs/test-matrix.md`, which was not committed yet, so `git checkout` did nothing and I had to revert my own change by hand. I should have checked whether the file was tracked.
- Testing Library and Vitest's fake timers: every async helper hung until a global `jest` shim made Testing Library notice the fake clock, and `shouldAdvanceTime` made a debounce test flaky.
- I wrote a `test:coverage` script for the frontend that could not work (its coverage package is not an allowed dependency) and removed it.
- Some things I could not verify and say so: the CI workflow never ran; the `MONGOMS_DOWNLOAD_DIR` cache path was checked by reading the library's code, not by a clean-machine download.
- The decision records are written in this last commit, as the brief says, not alongside the code they describe as `CLAUDE.md` asks; the commit message of the code commits says what changed.
- I used `sed` in a few scratch pipelines on test output (never on source) and appended to a stylesheet in Phase 6 with `printf`; none of that touched source code here.

**Interview question:** Why test an API against a real database engine instead of mocking the database library, and what does it cost?
**Answer:** The rules that matter (unique indexes, text search, joins, cascades, error codes) live in the database engine, and a mock only reproduces what you told it to, so it passes while the bug lives. The cost is slower tests and an engine to start (here an in-memory one, a one-time 600 MB download and about 90 seconds for the suite), plus the discipline of cleaning state between tests so they cannot disturb each other.

## Phase 8 (Part A): Prepare for production

Commits: `89d3f31`, `14fc7be`, `8bf7bec`, `38eb25e`, `ceb8be6`, `d81f12a`, `8ca8ae1`, plus the commit that added decision records 038 to 045, the architecture update, this entry and the metrics. Nothing was deployed when this part was written; Part B (the dashboards, the owner's) and Part C (checking from outside) followed, see the Parts B and C entry below.

**What I built**
- `validateProductionConfig`: 20 checks on 7 variables, run first when `NODE_ENV=production`; `start:prod` (no env file); `engines` with an upper bound.
- `GET /api/ready` (database) next to `GET /api/health` (process), graceful shutdown on SIGTERM, and one JSON log line per request with a request id and nothing private.
- Frontend: a production build that refuses to finish without a valid API address and a real Turnstile site key (`build:prod`), a "the server is waking up" notice after 3 seconds, a demo notice on the sign-up page, and the dashboard and admin routes loaded on demand.
- `vercel.json` (deep-link rewrite, security headers, a report-only CSP with a placeholder and a `check:deploy` that fails while it is there), `render.yaml` (no secret values), `scripts/smokeTest.js` (13 checks, GET and OPTIONS only), `LICENSE` with a placeholder name, `docs/before-going-public.md`, `docs/deployment.md`, and a README for going public.
- 104 more tests (backend 600 to 680, frontend 66 to 90).

**Why it was needed**
The goal is a live link that is secure, repeatable and honest about its limits. Locally the app trusts its environment; a host does not give a `.env`, runs behind a proxy, restarts the process on every deploy, and sleeps it when idle.

**The design questions, answered**

(Platform facts were read in the documentation on 2026-11-16; what is measured is from this machine.)
1. *CORS and what it does not protect.* The frontend (Vercel) and the API (Render) are different origins, so the browser only lets the page read the API's answers if the API names that origin. CORS decides whether *another site's page* may read an answer in a visitor's browser. It does not stop curl or a script, it is not authentication, and it says nothing about what runs inside your own page. The smoke test proves the two halves: a preflight from the frontend origin is allowed, and one from `https://evil.example` gets no allow header (it passes against my local API, and fails for the right reason when I give it the wrong origin).
2. *Why wildcards are dangerous.* Anyone can host a site on a `vercel.app` subdomain, so a rule like `*.vercel.app` lets an attacker's page call the API from a victim's browser. The production check refuses `*` outright. The cost: Vercel preview deployments (other URLs) cannot call the API, which I wrote down rather than loosening the rule.
3. *Config in the environment.* `npm start` uses `node --env-file=.env`, which fails when the file is missing, so there is a `start:prod` that reads only the environment, and secrets are `sync: false` in `render.yaml` (no value in the file). I proved it with a fresh clone that has no `.env`, `npm ci --omit=dev`, and a fake complete configuration: it started and answered.
4. *Fail fast.* Twenty bad configurations (one per rule and each of the three test secrets) were run through the real server: all 20 refused to start with exit code 1, all messages listed the problem and none contained a value. A server that crashes on a bad setting costs one failed deploy; one that runs with a guessable secret costs more.
5. *Liveness against readiness.* `/api/health` says the process is up and never looks at the database, so a database blip does not make the platform restart a healthy process (Render restarts instances that fail the check, and I read that). `/api/ready` checks the Mongoose connection: with the database container stopped it answered 503 within a second while health kept answering 200, and it recovered in about 8 seconds. Redis is not in readiness, because the cache fails open.
6. *Graceful shutdown.* On SIGTERM the server stops accepting connections, lets running requests finish, closes Redis and MongoDB, and exits (forced after 10 seconds). A real SIGTERM in a Linux container, with a slow request in flight: the request completed normally after 5.36 s, a new connection was refused, and the exit code was 0. Windows cannot deliver SIGTERM to a Node handler, so the Windows run could not show it, and I used Docker.
7. *What the free tiers cost, and how the design absorbed it.* Render free sleeps after 15 idle minutes and takes about a minute to wake; Atlas free is 0.5 GB with a 500-connection cap; Upstash free is 500,000 commands a month. The API is stateless, the cache and the rate limiters fail open, and the frontend explains the wait after 3 seconds without retrying. Where it does not cope: the first request is really slow, the database may have to accept every address, and if the Redis quota runs out caching *and rate limiting* stop silently. I counted the Redis commands from the code (3 for a cached list view, 4 for a successful login): about 166,000 list views fit in the free quota.
8. *What a CSP stops that CORS does not.* CORS is about other sites reading your API's answers. A CSP limits what code may run in *your own page* and where it may send data, so an injected script (XSS) cannot load from an unknown origin or send the token (kept in `localStorage`) to one. It starts in report-only mode, because a wrong policy silently breaks the page and I cannot test it against the real site: the owner checks the browser console, then enforces it.
9. *Infrastructure as code.* `render.yaml` is a reviewable, repeatable definition of the API service (root directory, commands, health check, deploy after checks pass, the variable names with secrets as `sync: false`). It does not create the database, Redis, frontend or widget, and Render asks for `sync: false` values only when the Blueprint is first created.
10. *The bundle.* The main JavaScript went from 365.12 kB (122.30 kB gzip) to 189.78 kB (62.38 kB gzip) on first load, 48% and 49% smaller, by loading the admin chart code (161 kB) and the dashboard only when those routes open. All the JavaScript together is slightly bigger (367.51 kB), so the gain is for visitors who never open those pages. At 1 Mbit/s that is about 0.5 s instead of 1.0 s of transfer for the main file, which is arithmetic, not a measurement: I did not time a real phone.

**Alternatives I considered**
- A same-origin proxy instead of CORS, a keep-alive pinger for the cold start, a seed script for the demo data, enforcing the CSP at once, and keeping `>=20` in `engines`. Each is in decision records 038 to 045.

**Mistakes and what they taught**
- I wrote the platform plan from memory first and the documentation corrected it in several places (nine are listed in `docs/deployment.md`): Render free services do have fixed, shared outbound IP ranges, Atlas free clusters can have backups enabled, Upstash's quota is per month, and an unbounded `engines` range resolves to the latest Node on Render. The lesson was in the brief: read the documentation first.
- A health check that went through the rate limiter would have spent one Redis command per probe. Reading the rate-limit library to count commands showed it; moving the probes ahead of the limiter changed Phase 5 behavior and five tests that counted requests on `/api/health` (they now count `/api/jobs`, and a new test proves the probes are exempt). I think the change is right, but it altered something already merged.
- "A complete fake configuration starts with a local database" cannot be done literally: my own rules refuse a local or non-TLS database. I started a throwaway local MongoDB with TLS and a self-signed certificate and a loopback address that is not `localhost`, and wrote down that the validation, not the test, decided it.
- I committed the frontend task with a test that depends on files added in the next commit (`frontend/vercel.json` and `frontend/scripts/checkDeploy.js`), so that one commit is red on its own. Later commits are green. I did not rewrite history to hide it.
- My first design for `VITE_API_URL` checking made `npm run build` fail, which would have broken CI and the commit rule. I split it: `build:prod` checks, `build` (mode `ci`) does not.
- A commit message says "8 variables" where the code checks 7. The documents say 7.
- A pre-commit hook blocked my `.env.example` and test file because placeholders looked like `user:password@host`. I reworded and assembled the fake values from parts; the hook was not bypassed.
- The SIGTERM test cost an hour of Docker detail (a bind mount that made Node take 49 seconds to start, and a certificate file the database would not accept). None of it was in the app.

**Interview question:** Your health check endpoint also checks that the database is reachable, and the platform restarts any instance that fails the check. What can go wrong, and what do you do instead?
**Answer:** A database blip makes every instance fail its check at the same moment, and the platform restarts healthy processes that cannot fix the database, turning a blip into an outage. Keep the liveness check independent of the database (is the process answering?), and put the dependency check in a separate readiness endpoint that decides whether to send traffic, not whether to restart.

## Phase 8 (Parts B and C): Deployed and checked from outside

Done by the owner: the hosting dashboards (Vercel, Render, Atlas, Upstash) were set up, the app was deployed, the outside checks were run, and pushes to `main` now run CI on GitHub. This entry and the doc updates record that state; the details below come from the owner, not from checks run in this session.

**What changed in the docs**
- README: the demo is marked deployed (the link is still a placeholder until it is added), the CI badge is on, Phase 8 is ticked, and the lines saying nothing was pushed or deployed are gone.
- `docs/design/architecture.md`: the deployment section is no longer "prepared, not deployed yet", and the known gaps that only existed because nothing was live (CI never ran, `TRUST_PROXY` untested) are updated.

**Mistake and what it taught**
- At the start of a later session the assistant told the owner that nothing was deployed and CI had never run, because it read that in these docs and did not check the repository's remote state or ask. The docs had gone stale the moment Part B happened. Lesson: status written in prose ages silently; a CI badge or a live link checks itself, and a claim about the outside world should be verified before it is repeated.

**Interview question:** Your README says "not deployed" but the app has been live for a week. Why does that matter, and how do you stop it happening?
**Answer:** Readers act on docs without checking, so a false status line misleads reviewers and newcomers more than a missing one would. Prefer status that updates itself (a CI badge, a live link, a health URL), and make "update the docs" part of the definition of done for the step that changes the state.

## Frontend redesign: keep the existing work journeys (2026-11-29)

**What changed and why:** A shared brand palette and a small build check replace repeated colour values. On baseline `a7ef256` the checker found 104 hex-colour occurrences across 15 source stylesheets. The goal is not just consistent screenshots: the same action, error and focus treatments should be recognizable from job search to registration to a dashboard.

**How it works:** Run `npm run check:design` from `frontend`. A violation names the stylesheet, line and value; choose an existing semantic token or define a justified new role in the token sheet. Image URLs, quoted text and comments are not CSS colours. Both frontend build modes invoke the check, so the same rule applies locally and in CI. No backend migration, auth exception or production configuration change is part of the visual release.

**Trade-off:** A scoped check is fast and introduces no new dependency. It will not decide whether typography is readable on a phone, guarantee contrast, or catch a link that leads to the wrong role. Pair it with the [six functional review journeys](design/decisions/046-redesign-without-changing-marketplace-contracts.md), keyboard and small-screen checks. Do not count local fixture coverage as proof that a real hosted session or notification was delivered.

**Interview question:** Why keep a search filter in the URL when a component can hold its value in memory?

**Answer:** A URL is part of the user's workflow. It lets another person open the same filters, survives a reload and makes Back/Forward meaningful. Restyling the form should not silently break those behaviours.

## Second frontend refinement: make each detail earn its place (2026-11-29)

The illustrated field guide now switches between two real journeys. Workers can narrow the public board by trade and remove individual filters. Contractors can inspect an unpublished listing while they type. The listing proof reads the form directly: there is no second draft to synchronise, new API call, or public listing until the existing submit action succeeds. On phones it starts folded to leave the form usable.

Browser review revealed that removing a filter also removed the focused button. The action now puts focus on the short results heading rather than losing it to the document or outlining the entire board. The homepage illustration and logo film retain manual controls, reduced-motion behaviour and a still alternative. [Compare the two passes and follow the review routes](design/field-guide/README.md).

**Trade-off:** The proof shows what the form currently contains, not what the server will accept. The original submit validation remains authoritative. A local review of sample listings should never be described as a production post.

**Interview question:** Why use the same values for the form and the preview? **Answer:** Deriving the preview prevents the two from disagreeing, and keeps an editing operation separate from the network request that publishes it.

## Third frontend refinement: critique the working product before changing it (2026-11-29)

Six reviews started from the second design, with code changes held until all six had written critiques. The biggest usability failure was easy to miss from the top of a page: following the field guide on a phone could open the job board more than a screen below its heading. The router now separately handles a new page, Back, and edits to search parameters. An unrecognized client-side path offers useful exits rather than rendering nothing.

The illustration's close-up now follows the suspended beam and its trolley; focal coordinates avoid cropping the very feature its caption describes. Drafting marks on the plate and an elapsed scale on the film make these controls easier to read. The film distinguishes waiting, paused, playing and failed states. A visitor can retry a failed load, and loading an offscreen video no longer spends its reveal. No new fonts, media downloads or animation libraries were introduced by these refinements.

In the marketplace, profile facts come from the signed-in account, practice screens no longer announce invented success, and listings separate pay, location and skills. A worker sees the application receipt on the right job. A contractor who published successfully but could not refresh their list is offered another read, not another write. The [screen-by-screen walkthrough](design/field-guide/README.md#third-refinement-from-finding-work-to-getting-a-receipt) and [decision record](design/decisions/047-distinguish-confirmation-from-preview.md) explain the boundary.

**Interview question:** If a POST succeeds and the next GET fails, did posting fail? **Answer:** No. Keep the confirmed mutation and retry the failed read separately. A failed refresh does not undo a successful write.

## The working street: show more than construction (2026-11-29)

The homepage now follows four trades across a single cutaway: a plumber turns a valve, an electrician switches on a light, a mason sets a brick and a construction worker guides a steel beam. The foreground jobs share one building instead of appearing as disconnected icons. A numbered key matches the drawing and provides four keyboard-operable close-ups. The main Find work and Post a job paths are unchanged.

The camera positions are CSS translations and scaling against the drawing's own coordinates. One SVG supplies the entire scene; the animation-free counterpart is derived from the same vectors. The parent page chooses which source to load for reduced motion.

The finish pass used editorial contrast rather than enlarging everything: a quieter sans-serif title beside the italic line, an engraved atlas header over the art, and a compact trade key with a registration rule for its selected item. Fine grain and a gradual petrol-to-copper sky make the print material distinct from the warm page. Directional light and useful motion follow the work. The lamp warms up, water reaches the basin, the crane operator guides an easing beam and the brick settles sharply. No additional image, webfont or animation runtime was needed.

**Trade-off:** The spotlight framing depends on the illustration's coordinates. Recheck tools and people in their panes whenever the artwork is recomposed. No marketplace, deployment or account code changed.

**Interview question:** Why not simply turn animation off within the SVG? **Answer:** An externally embedded SVG may evaluate motion preferences differently from its parent or render before a parent-driven update. Selecting a separate static image in `<picture>` is unambiguous and still requests only one asset.

## Four separate images and a mark that follows the reader (2026-11-29)

The previous drawing focused on four areas within one scene. The owner clarified that each trade should have its own complete illustration, with the pictures advancing by themselves. The hero now shows four independently composed pictures in a shared crafted frame. The heading and job actions are unchanged. There is no figure label, zoom or detail mode.

The slideshow gives the current image about 4.5 seconds in view and warms the next only after the current one has loaded. It leaves the current picture visible until the next is ready. Forward changes travel left and Previous travels right, without changing the frame's size. Explicit pause, keyboard traversal, hover, offscreen/hidden views and reduced motion avoid unwanted rotation. Previous and next always work without needing a swipe gesture.

The final section now uses the supplied mark, not a timed clip. The same raw image supplies both halves and an intact finish. A passive scroll listener schedules one measurement per frame and writes a bounded progress variable straight to the element. That lets the reader reverse the joining motion by scrolling the other way. Reduced motion goes directly to the intact still and removes the listener. The prior MP4 and poster remain archived and aren't requested by the interface.

**Interview question:** Why is a pending image not the same as the currently displayed image? **Answer:** A slow response or broken picture should not turn the hero blank. Keep the last good image until the selected file finishes and skip unavailable images rather than retrying them on every rotation.

## Anime trade shots with a quiet frame (2026-11-29)

The four generated anime illustrations are raster art, not photographs of platform workers or cropped sections of an earlier drawing. Each has a separate physical-effect layer, so activity within the scene has its own timing instead of being just a camera zoom. The controls, counter and trade captions are no longer visible.

Responsive WebP sources avoid serving the large image to a small viewport. The next image is warmed only when the carousel is visible and playing. Before advancing, the current image stays intact until that resource is ready; both the artwork and its effect layer move together. Reduced motion loads only the first still and omits the scene effects entirely.

Keyboard access is quiet rather than absent: the frame is outlined when focused and can be paused with Space or Enter. It does not take swipe or scroll gestures from the page. The job links and scroll-driven logo are unchanged.

**Interview question:** Why separate artwork from its scene effects? **Answer:** A frame can preserve rich generated linework yet animate inexpensive, distinct props or effects, and the browser can remove the motion entirely without downloading a different or larger picture.

## Bug fixes from testing the live site (2026-12-07)

**What I fixed**
- The live Content Security Policy still named the placeholder `__API_ORIGIN__`. It now names the API, and the Vercel build runs `check:deploy` so a placeholder cannot ship again.
- Missing files answered with the app and status 200; there is now a `favicon.ico`, a `robots.txt`, and a rewrite that skips paths containing a dot.
- Link-preview tags and a share image; a `Permissions-Policy` header.
- Lowercase PAN is accepted; PAN is optional on the form; the minimum age is 18 ([050](design/decisions/050-minimum-age-18.md)).
- A network failure shows a sentence a person can act on; login returns you to the page you asked for; invalid-id errors no longer repeat your input; the picture rotation has a visible pause button ([051](design/decisions/051-visible-pause-for-rotating-pictures.md)).

**Why they got through**
The `check:deploy` script existed and worked, but nothing ran it: a check that depends on someone remembering is not a gate. And one test asserted that the placeholder was still there, so the suite stayed green while production was wrong.

**Mistakes and what they taught**
- I had noticed the placeholder two sessions earlier and only reported it.
- The local checkout was 12 commits behind GitHub, without the redesign the bug report describes. Comparing the report with the files showed it before anything was edited. Fetch before you diagnose.

**Interview question:** A single-page app host rewrites every path to `index.html`. What goes wrong, and how do you narrow it?
**Answer:** Missing images, scripts and `robots.txt` come back as HTML with status 200, which hides broken links and confuses crawlers. Serve real files first and rewrite only paths that look like pages (for example, ones without a dot), then check on a real deployment, because the host's matching rules are not your test runner's.

## Phase L1: Structured location and nearby jobs (2026-12-27)

**What I built**
- A place is now an official district code (490 is Pune), chosen from State and District lists on the sign-up, job and search forms. The typed text stays as an optional area or landmark.
- `GET /api/jobs?district=490&nearby=true`: jobs in a district and the ones near it, newest first, from a list of neighbours worked out in advance.
- The two district files, and the script that builds them from public boundary data.
- Accounts from before this change are asked for their district once, on the profile page.
- Benchmark tools for district searches, run on 100,000 seeded jobs on 2026-12-28 ([docs/metrics.md](metrics.md)).

**Why it was needed**
"Pune", "pune city" and "Poona" are one place to a person and three to an exact match, and no text can say what is near it. Finding work within reach is the point of the app.

**How it works**
`districtCode` is a number, so a search is an equality. "Nearby" turns one code into a short list before the query is built, and MongoDB gets `{ $in: [...] }` on an ordinary compound index. No distance is computed and no coordinates are stored. The records are [052](design/decisions/052-district-codes-instead-of-free-text.md) (codes), [053](design/decisions/053-precomputed-neighbours-instead-of-geonear.md) (neighbours) and [054](design/decisions/054-expand-then-contract-for-shared-fields.md) (changing a field two apps share).

**The bug worth remembering**
The cache key is built from a fixed list of parameters, so that junk in the URL cannot fill the cache. A new parameter that is not on the list is silently left out of the key. Before the fix, a search for a second district came back as a `HIT` with the first district's jobs. The test for it was written first and failed: `MISS, HIT, HIT` where all three had to be `MISS`. The query and the key now share one function, `resolveDistrict`, so they cannot disagree.

**What the measurements showed**
- The list of districts read 20 documents where a search by distance read more than 11,000, for the same answer. Record 053 stands.
- The index helped most where I was not looking. Page 1 of a busy area was already fast without it (3 ms), because 20 matches turn up quickly among the newest jobs. The slow parts were the `total` that every search returns (481 ms, now 12.5 ms) and districts with few or no jobs, where MongoDB read up to all 90,068 open jobs before giving up. Testing only popular searches would have made the index look pointless.
- An index is not used just because it matches a filter. With a keyword or a skill as well, MongoDB picks the text or skills index and checks the district afterwards.

**Mistakes and what they taught**
- I blamed a test timeout on running the build at the same time. It happened again with nothing else running. Measured on the old code, that test ("lazy routes" in `Routers.test.jsx`) already took about 4.6 of its 5 seconds in a full run. The cause: it imported the router, and every page the router needs at once, inside the test, so loading code counted against the test's time limit. A normal import at the top of the file fixed it, with the same checks and the same limit. A first explanation is a guess until it is tested.
- On the contractor sign-up form the area came before the district it lies in. All tests passed. It took a look at the page in a browser to see it.
- jsdom could not show whether loading the district list again works after a failure, because browsers may remember a failed `import()`. In a real Chromium the second request went out and the list appeared. Other browsers were not checked.

**What is left**
- The second half of record 054: require the district, and remove `?location=`, `locationKey` and its index.
- There is no form to edit a job, so an old job cannot get a district from the website.

**Interview question:** The API and the frontend are deployed separately, and you have to replace a field that both use. How do you do it without breaking anyone?
**Answer:** Expand, then contract. First release an API that accepts both the old and the new field and requires neither. Then release the frontend that sends the new one. When nothing uses the old field any more, and you have checked that rather than assumed it, remove it in a later release. Each step works together with the version before it, so the order of deployment and open browser tabs cannot break anything, and each step can be rolled back.
