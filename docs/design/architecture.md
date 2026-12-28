# Rozgar architecture

This document describes the system as designed. Each section marks what exists in the code today and what is planned, so it is never unclear which is which.

## 1. Problem and users

Rozgar connects laborers (looking for work) with contractors (posting jobs).

Likely users have low digital literacy and use cheap phones on slow networks, so pages must be light and forms short. The app stores identity numbers (Aadhaar, PAN), so security matters more than the project's size suggests.

## 2. Requirements

Functional (the target, not the current state):

- Laborers register, browse and search jobs, apply, and track applications.
- Contractors register, post and manage jobs, and review applicants.
- An admin reviews activity.

Today in the code: registration, login and logout, contractor job posting (create, read, update status, delete), anyone searching open jobs by keyword, district (with the districts near it), skills and pay with pages, laborers applying once per job, laborers tracking their applications, and contractors accepting or rejecting applicants all work against the API, with login required and role and ownership checks on every write. Job search and filtering, the admin page and the other dashboard sections are screens with mock data only, with no API behind them.

Non-functional (these drive the design):

- **Read-heavy:** many more people browse jobs than post them. This is why caching job listings (Phase 5) makes sense.
- **Sensitive data:** identity numbers need authentication, authorization and validation (Phase 3).
- **Open signup:** bots will target it, hence rate limiting and Turnstile (Phases 5 and 6).
- **Modest scale, but designed to scale:** a single server is enough now, but the API should stay stateless so more copies can run behind a load balancer later.

Assumptions used for sizing. These are **assumptions, not measurements**: 100,000 jobs, 1,000,000 applications, browsing at roughly 50 times the rate of posting. They are used only to reason about indexes and caching.

## 3. High-level architecture

Every box exists today. The line to Redis is dotted because Redis is optional: the API works without it. Cloudflare is not optional for registration and login: if it cannot be reached, those two requests are refused.

```mermaid
flowchart LR
  B["Browser<br/>React SPA"] -->|"dev: Vite proxy<br/>prod: CORS"| A["Express API<br/>createApp(deps)"]
  A --> M["Mongoose"]
  M --> D[("MongoDB")]
  A -.->|"optional: job-list cache,<br/>rate limit counters"| R[("Redis")]
  B -->|"loads the widget,<br/>receives a token"| T["Cloudflare Turnstile"]
  A -->|"siteverify:<br/>is this token genuine?"| T
  S["server.js<br/>builds the real<br/>limiters, cache, verifier"] -->|"hands them to"| A
  X["tests<br/>build fakes and small limits"] -.->|"hand them to the same createApp"| A
```

`createApp` is the composition root: it builds the Express app from the collaborators it is given (the rate limiters and the Turnstile check), and `server.js` is the only place that builds the real ones. The cache is wired the same way through `initCache`, because the model hooks need it too. Tests call the same functions with fakes, so they exercise the production wiring ([034](decisions/034-composition-root-and-dependency-injection.md)).

### Deployment

The production layout, deployed in Phase 8 and checked from outside in Part C. The facts about each platform were read in its documentation on 2026-11-16 and are marked in [docs/deployment.md](../deployment.md).

```mermaid
flowchart LR
  subgraph public["Public (reachable by anyone)"]
    V["Vercel<br/>static frontend<br/>vercel.json: deep links, headers, CSP report-only"]
    R["Render (free web service)<br/>Express API, npm run start:prod<br/>/api/health, /api/ready"]
    T["Cloudflare Turnstile"]
  end
  subgraph private["Reachable, but protected by credentials and TLS"]
    A[("MongoDB Atlas (free)")]
    U[("Upstash Redis (free, optional)")]
  end
  B["Browser"] -->|"1. page and scripts"| V
  B -->|"2. widget script and token"| T
  B -->|"3. API calls<br/>CORS: one exact origin"| R
  R -->|"4. siteverify"| T
  R -->|"5. mongodb+srv (TLS)"| A
  R -.->|"6. rediss (TLS), fails open"| U
  G["GitHub<br/>+ Actions CI (3 jobs)"] -->|"deploy after checks pass"| R
  G -->|"deploy on push"| V
```

- **What is public:** the frontend files, the API (it must be, the browser calls it), the Turnstile widget. The two data stores are also reachable from the internet (Render's free tier has no fixed address, so the Atlas allow-list may have to be open to all addresses), so the only barrier is a long password and TLS.
- **What carries secrets:** the API's environment (database URI, signing secret, Redis URL, Turnstile secret). The frontend has no secrets: `VITE_API_URL` and the Turnstile site key are written into the public bundle on purpose.
- **Two origins, so CORS:** the API allows exactly the frontend's origin ([039](decisions/039-cors-exact-origin-no-wildcards.md)). The frontend's Content Security Policy (report-only until checked) allows its own files, Cloudflare, and the API origin ([043](decisions/043-csp-report-only-first-and-security-headers.md)).
- **Probes:** the platform checks `/api/health` (liveness: never touches the database); `/api/ready` (readiness: the database) exists for the smoke test and for people ([041](decisions/041-liveness-and-readiness-endpoints.md)).
- **Start-up and shutdown:** in production the API refuses to start with an unsafe setting ([040](decisions/040-production-config-fails-fast.md)), and on SIGTERM (every deploy) it stops accepting connections, lets running requests finish, closes Redis and MongoDB, and exits (forced after 10 seconds).

**Environment variables** (the full table, with where each is set, is in [docs/deployment.md](../deployment.md)):

| Where | Secret | Public |
| --- | --- | --- |
| API (Render) | `MONGODB_URI`, `JWT_SECRET`, `REDIS_URL`, `TURNSTILE_SECRET_KEY` | `NODE_ENV`, `NODE_VERSION`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `TURNSTILE_ALLOWED_HOSTNAMES`, `TRUST_PROXY`, `CACHE_TTL_SECONDS`, the `RATE_LIMIT_*` set, `TURNSTILE_TIMEOUT_MS` (the platform sets `PORT`) |
| Frontend (Vercel) | none | `VITE_API_URL`, `VITE_TURNSTILE_SITE_KEY` |

### Cache flow

The public job list (`GET /api/jobs`) is cached with cache-aside: the database stays the source of truth and the cache only holds a copy for a short time.

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant A as Express API
  participant R as Redis
  participant D as MongoDB

  Note over B,D: Hit
  B->>A: GET /api/jobs?q=welder
  A->>R: GET rozgar:jobs:version
  A->>R: GET rozgar:jobs:list:v7:<hash of the canonical search>
  R-->>A: the stored answer
  A-->>B: 200, X-Cache: HIT

  Note over B,D: Miss (first request, or the entry expired, or a job changed)
  B->>A: GET /api/jobs?q=plumber
  A->>R: GET version, then the key
  R-->>A: nothing
  A->>D: find the page, count the total (one load, shared by concurrent requests)
  A->>R: SET the key with a TTL of about 60 s
  A-->>B: 200, X-Cache: MISS

  Note over B,D: A job is changed
  B->>A: PATCH /api/jobs/:id
  A->>D: update the job
  A->>R: INCR rozgar:jobs:version (from the model hook)
  Note right of R: every old key is now unreachable and expires by TTL

  Note over B,D: Redis is down
  B->>A: GET /api/jobs?q=welder
  A->>R: call fails at once, or after the 100 ms timeout
  A->>D: find the page, count the total
  A-->>B: 200, X-Cache: BYPASS (one throttled warning in the log)
```

- **Cache-aside, not write-through:** a list response depends on a search that can take millions of shapes (any keyword, city, skill and page), and one job write can change many of them. Updating every affected entry on write would need to know all those shapes; reading through and expiring is far simpler. A cache failure loses speed, not data. See [021](decisions/021-cache-aside-for-public-job-list.md).
- **The key comes from the canonical search, not the URL,** so equal searches share an entry and junk parameters cannot fill the cache. Invalidation changes a version number inside the key instead of deleting keys. See [022](decisions/022-version-number-invalidation.md).
- **Redis is an optimization, never a dependency:** short timeouts, no offline queue, and fail open. See [023](decisions/023-cache-fails-open-with-short-timeouts.md). Concurrent misses share one load, and TTLs have jitter ([024](decisions/024-single-flight-and-ttl-jitter.md)).

- **SPA + REST API + document database:** three independent tiers. The frontend can be deployed as static files, the API can be scaled or replaced without touching the UI, and JSON documents fit data like jobs and applications that are read as whole objects.
- **Stateless API:** the API keeps no session data in server memory. Authentication uses signed tokens (JWT, HS256, 1 hour), so any API instance can serve any request. Cost: a token cannot be revoked before it expires, so logout only discards it on the client. See [010](decisions/010-bearer-token-in-localstorage.md).
- **Authentication and authorization are separate steps.** Authentication ("who are you?") verifies the token and loads the user (401 if that fails). Authorization ("are you allowed?") checks the role and ownership (403 if not). See [011](decisions/011-load-user-on-each-request.md) and [012](decisions/012-allowlist-writable-fields-and-route-guards.md).
- **Why the Vite proxy in development:** `frontend/vite.config.js` forwards `/api` to `http://localhost:5000`, so the browser sees one origin and there are no CORS problems while developing.
- **CORS:** `backend/src/app.js` allows only the origins listed in `CORS_ORIGIN` (default `http://localhost:5173`). In production the frontend and API will be on different hosts, so this variable must name the real frontend origin (Phase 8). The API also sends `helmet` security headers and rejects JSON bodies over 10 KB with 413.

### Turnstile flow

How a login or registration is protected. The same flow runs for both, with `action` `login` or `register`.

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant C as Cloudflare
  participant A as Express API
  participant D as MongoDB

  B->>C: load the Turnstile script (render=explicit)
  B->>C: the widget runs the challenge (action = login)
  C-->>B: token (single use, about 5 minutes)
  Note over B: the submit button was disabled until now
  B->>A: POST /api/auth/login { email, password, turnstileToken }
  A->>A: general rate limit, JSON parse
  A->>A: validate the body (zod), keep the token
  A->>A: login limiters (they count this request)
  A->>C: POST siteverify { secret, response, remoteip } (timeout 3 s)
  C-->>A: { success, action, hostname, error-codes }
  A->>A: require the same action, an allowed hostname (real secret only), remove the token from the body
  A->>D: handler: find the user, compare the password
  A-->>B: 200 { token, user } or 401
  Note over B: after any failed submit: reset the widget for a new token
  Note over A,C: Cloudflare unreachable, slow or odd: 503 captcha_unavailable (fail closed)
  Note over A: no token: 400 captcha_required, no call to Cloudflare. Invalid, spent, wrong action or hostname: 400 captcha_failed
```

- **The token is only a claim.** Anyone can call the API without the page, so the API sends every token to Cloudflare and refuses the request unless Cloudflare confirms it ([027](decisions/027-turnstile-verified-on-the-server.md)).
- **Cheap before expensive:** a malformed body never costs a Cloudflare call, and a failed captcha never costs a password hash ([029](decisions/029-check-order-cheap-before-expensive.md)).
- **Fail closed**, unlike the cache: a security gate that opens when it cannot check protects nothing ([028](decisions/028-captcha-fails-closed.md)).
- **No off switch.** Development and tests use Cloudflare's published test keys ([030](decisions/030-test-keys-instead-of-an-off-switch.md)). The widget is reset after every submit because a token works once ([031](decisions/031-single-use-token-and-widget-reset.md)).

### Auth flow

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant A as Express API
  participant D as MongoDB

  Note over B,D: Register
  B->>A: POST /api/auth/register (email, password, role, profile, turnstileToken)
  A->>A: validate with zod, rate limit, check the Turnstile token (see the Turnstile flow), hash password with bcrypt
  A->>D: create profile (Laborer or Contractor)
  A->>D: create user (email unique)
  A-->>B: 201 { token, user }

  Note over B,D: Login
  B->>A: POST /api/auth/login (email, password, turnstileToken)
  A->>A: validate, rate limit, check the Turnstile token
  A->>D: find user by email
  A->>A: compare password (dummy hash if no user)
  A-->>B: 200 { token, user } or 401 "Invalid email or password"

  Note over B,D: An authenticated request
  B->>A: PATCH /api/jobs/:id with Authorization: Bearer token
  A->>A: verify token (HS256 only, not expired)
  A->>D: load user by id from the token
  A->>D: load the job's owner (postedBy)
  A->>A: owner must be this user's profile, else 403
  A->>A: validate body, keep only writable fields
  A->>D: update the job
  A-->>B: 200 job
```

## 4. Data model

Five collections. A user (login) points at one laborer or contractor profile. A job references the contractor who posted it, and an application references a laborer and a job.

```mermaid
erDiagram
  USER ||--o| LABORER : "has profile"
  USER ||--o| CONTRACTOR : "has profile"
  USER {
    string email
    string passwordHash
    string role
    string profileModel
    ObjectId profile
  }
  CONTRACTOR ||--o{ JOB : posts
  JOB ||--o{ APPLICATION : receives
  LABORER ||--o{ APPLICATION : submits
  CONTRACTOR {
    string companyName
    string businessType
    string contactDetails
    string pan
    string jobPosting
    number districtCode
    string operationalLocation
  }
  JOB {
    string title
    string description
    string_array skills
    object pay
    number districtCode
    string location
    string locationKey
    string status
    ObjectId postedBy
  }
  APPLICATION {
    ObjectId laborer
    ObjectId job
    string status
    string message
  }
  LABORER {
    string name
    number age
    string gender
    string contact
    string aadhaarLast4
    string education
    string skills
    number districtCode
    string currentLocation
    string language
  }
```

All five also have `createdAt` and `updatedAt` from `timestamps: true`. A laborer's `skills` is still a comma-separated string; a job's is a list of lowercase words. A job's `pay` is `{ min, max, period }` (numbers, `period` is `day` or `month`) and `locationKey` is a trimmed lowercase copy of `location` that the server keeps in step. `districtCode` is an official district number (490 is Pune), checked against a list in the code; `location`, `currentLocation` and `operationalLocation` are now an optional area or landmark next to it. `Contractor.jobPosting` is a leftover plain string and is not used by the job flow. `User.passwordHash` and `Contractor.pan` have `select: false`, so no query returns them unless asked. An admin user has no profile.

Modelling choices (see the decision records for the reasoning and trade-offs):

- **Credentials in a separate `User` collection:** login, tokens and the unique email rule exist once for every role, and an admin needs no profile. `profile` uses `refPath` so it can point at either collection. Registration writes two documents without a transaction, so it undoes the profile if the user cannot be created. See [008](decisions/008-separate-user-collection.md).
- **Identity numbers are minimized:** only the last 4 Aadhaar digits are stored, and PAN is excluded from queries by default. See [013](decisions/013-store-only-last-4-aadhaar-digits.md).
- **Job references Contractor (does not embed it):** contractor details are shared by many jobs and change over time. Embedding would duplicate them and let copies drift apart. Cost: reading a job needs a `populate`, which is one extra query (observed: `GET /api/jobs` runs `jobs.find` and then one `contractors.find` with `$in`), so only public fields are populated. See [003](decisions/003-reference-not-embed.md).
- **Application is its own collection (not an array inside Job):** the number of applicants per job is unbounded, so an embedded array could grow without limit and hit MongoDB's 16 MB document cap. Applications are also queried from two directions (by job for contractors, by laborer for laborers) and change status independently.
- **Unique compound index on `(laborer, job)`:** the database, not the application code, guarantees one application per laborer per job. A check in code first has a race: observed with two simultaneous requests, both passed the checks and only the index stopped the second. The duplicate-key error (code 11000) becomes HTTP 409. See [004](decisions/004-unique-index-for-duplicate-applications.md).
- **Cascade deletes in Mongoose middleware:** deleting a job deletes its applications, and deleting a contractor deletes their jobs and those applications. Not transactional. See [005](decisions/005-cascade-deletes-via-middleware.md).
- **Job data is modelled for the questions asked of it:** skills as a list (an index can hold one entry per element), pay as numbers, and a normalized `locationKey`, so searching never needs a regular expression. See [015](decisions/015-queryable-job-schema.md).
- **A place is a district code from a file, not a collection:** `backend/src/data/districts.json` holds the 774 districts and, for each, the districts near it (a shared border, or centres at most 75 km apart). It is read once at start-up. "Nearby" is therefore a list of codes in the query, not a distance calculation, and no coordinates are stored anywhere. The frontend has its own copy with names only, loaded when a page needs it. Both come from `scripts/geo/build_districts.py`. See [052](decisions/052-district-codes-instead-of-free-text.md) and [053](decisions/053-precomputed-neighbours-instead-of-geonear.md).
- **Indexes today:** `_id` on each collection, the unique `email` on User, and the unique `(laborer, job)` index on Application (which also serves "applications of one laborer"). On Job: `postedBy` (a contractor's jobs); a weighted text index over title, description and skills ([016](decisions/016-text-index-for-keyword-search.md)); and five compound indexes that follow ESR and end in `_id`: `{status, districtCode, createdAt, _id}` (a district, or several), `{status, locationKey, createdAt, _id}` (only for old `?location=` links, to be removed: [054](decisions/054-expand-then-contract-for-shared-fields.md)), `{status, skills, createdAt, _id}`, `{status, createdAt, _id}` (the unfiltered list, also used for pay ranges) and `{status, pay.period, pay.max, createdAt, _id}` (sort by pay). Each is justified by an `explain()` measurement ([017](decisions/017-compound-indexes-follow-esr.md), numbers in [docs/metrics.md](../metrics.md)). Together the Job indexes are 39.2 MB against 49.2 MB of data at 100,000 jobs, and their write cost was not measured.

## 5. API design

- **Nouns, not verbs:** resources are `laborers`, `contractors`, `jobs`, `applications`. HTTP methods carry the action.
- **Nested routes where the child cannot exist without the parent, flat routes for one record by id:** creating and listing applications go through the job (`POST` and `GET /api/jobs/:jobId/applications`) and the laborer (`GET /api/laborers/:laborerId/applications`), and a contractor's jobs through `GET /api/contractors/:contractorId/jobs`. Updating and deleting use `/api/applications/:id`, because the id already identifies the record. This keeps URLs short and avoids three-level nesting. Everything else is flat: `/api/<resource>` and `/api/<resource>/:id`.
- **PATCH, not PUT,** for updates: clients send only the fields that change. The generic update uses `findByIdAndUpdate` with `runValidators: true`, and only fields on the resource's allowlist are applied. `PATCH /api/applications/:id` accepts only `status` (see [007](decisions/007-allowlist-patch-fields.md) and [012](decisions/012-allowlist-writable-fields-and-route-guards.md)).
- **Each route declares who may call it.** `crudRouter` takes per-route `guards` (authenticate, role, ownership, validate) and `writable` fields, and fails at startup if a write route has no allowlist. Profiles have no `POST` route: they are created by `POST /api/auth/register`. The auth routes live under `/api/auth`.
- **Status codes carry meaning.** 201 created, 204 deleted, 400 bad input (validation with a `details` list, invalid id, invalid JSON, closed job), 401 not authenticated (no, bad or expired token), 403 authenticated but not allowed, 404 not found, 409 conflict (duplicate application or email), 413 body over 10 KB, 500 for anything unexpected.
- **Centralised error handling:** handlers throw and one middleware (`backend/src/middleware/errorHandler.js`) converts errors to JSON responses of the form `{ "error": "..." }`. Express 5 forwards errors from async handlers automatically, so handlers contain no try/catch. Reason: a consistent error shape and no copy-pasted try/catch.
- **Job lists are searches:** `GET /api/jobs` and `GET /api/contractors/:contractorId/jobs` take `q`, `district`, `nearby`, `location` (the old text, for old links), `skill`, `minPay`, `maxPay`, `period`, `sort`, `page` and `limit`, validated with zod (bad input is a 400 with details). The filter, sort and projection are built by a pure function (`utils/jobQuery.js`) and never contain a regular expression made from user input. The public list returns open jobs only; the owner of a contractor's list may add `status=open|closed|all`.
- **Pagination uses `page` and `limit`** (limit 1 to 50, default 20) with skip, and every sort ends in `_id` so order is fully defined. The response is `{ data, page, limit, total, totalPages }`; a page past the end is a 200 with empty data. Cost: skip walks past the skipped entries, so deep pages are slower (measured: page 2000 took 176 ms against 0 ms for page 1), and results can shift if data changes between requests. Cursor pagination is the alternative. See [018](decisions/018-offset-pagination-with-id-tiebreaker.md) and [019](decisions/019-paginated-response-envelope.md). The other list endpoints (laborers, contractors, applications) are still not paginated.

## 6. Cross-cutting concerns

| Concern | Approach | Phase |
| --- | --- | --- |
| Authentication | JWT (HS256, 1 hour) in an `Authorization: Bearer` header, user loaded from the database on each request | done (3) |
| Password storage | bcryptjs, cost 12, 8 to 72 bytes | done (3) |
| Authorization | Role checks and ownership checks, with the admin exception in one helper | done (3) |
| Input validation | zod schemas at the API boundary, beyond what Mongoose schemas check | done (3) |
| Mass assignment | Per-resource allowlists of writable fields | done (3) |
| Search | MongoDB text index for keywords, exact-match filters on normalized fields, never a regex from user input | done (4) |
| Pagination | `page` and `limit` with skip, `_id` as the last sort key, `{ data, page, limit, total, totalPages }` | done (4) |
| Indexes | Declared in the model, built by Mongoose at startup (`MONGOOSE_AUTO_INDEX=false` turns that off), each justified by `explain()` | done (4) |
| Request hardening | `helmet`, 10 KB body limit, CORS limited to `CORS_ORIGIN` | done (3) |
| Caching | Redis cache-aside for the public job list: 60 s TTL with jitter, canonical keys, version-number invalidation from model hooks, single-flight, fail open. The auth user lookup is deliberately not cached ([026](decisions/026-not-caching-auth-user-lookup.md)) | done (5) |
| Rate limiting | `express-rate-limit` with a Redis store (shared counters), four policies (all routes, login per IP, failed logins per IP and email, registration), 429 with `Retry-After`; starting values, not measured ([025](decisions/025-rate-limit-policy-and-redis-store.md)) | done (5) |
| Observability | `X-Cache: HIT / MISS / BYPASS` on the cached endpoint, throttled warnings, one start-up line saying whether caching is on | done (5) |
| Bot protection | Cloudflare Turnstile on register and login: the token is verified with Cloudflare by the API (3 s timeout, fail closed), bound to the form by `action`, the hostname is checked with a real secret, and the token is removed from the body. Order: general limit, parse, validate, limiters, Turnstile, handler. No off switch; Cloudflare's test keys in development. Rate limits, bcrypt cost and validation answer different questions, see the table in the README ([027](decisions/027-turnstile-verified-on-the-server.md) to [031](decisions/031-single-use-token-and-widget-reset.md)) | done (6) |
| Testing | Vitest: unit tests, API integration tests against an in-memory MongoDB, a few Redis tests, component tests; run in CI. See "Testing strategy" below ([032](decisions/032-vitest-and-supertest.md) to [037](decisions/037-ci-pipeline-design.md)) | done (7) |
| Configuration | Environment variables (`MONGODB_URI`, `PORT`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `REDIS_URL`, `CACHE_TTL_SECONDS`, `TRUST_PROXY`, the `RATE_LIMIT_*` set, `TURNSTILE_SECRET_KEY`, `TURNSTILE_ALLOWED_HOSTNAMES`, `TURNSTILE_TIMEOUT_MS`, `TURNSTILE_VERIFY_URL` (development only), `MONGOOSE_AUTO_INDEX`, `VITE_API_URL`, `VITE_TURNSTILE_SITE_KEY`) | done |
| Deployment | Vercel (frontend), Render (API), Atlas, Upstash, defined by `vercel.json`, `render.yaml` and the runbook ([docs/deployment.md](../deployment.md), [038](decisions/038-hosting-split-vercel-render-atlas-upstash.md) to [045](decisions/045-demo-data-through-the-app-with-a-demo-notice.md)) | done (8) |
| Production safety | `validateProductionConfig` (20 checks on 7 variables) refuses to start when unsafe; exact-origin CORS; `/api/health` and `/api/ready`; graceful shutdown; one JSON log line per request with no query string, body, header or address; `X-Request-Id` | done (8, Part A) |

### Testing strategy

Most of the effort goes where the damage would be: broken access control (someone editing another contractor's job), mass assignment, duplicate or orphaned records, wrong pagination, and data leaking through `populate`. The shape is a pyramid with no end-to-end layer.

```mermaid
flowchart TB
  subgraph pyramid["Test pyramid (backend 680 tests, frontend 90; counts as of Phase 8 Part A)"]
    direction TB
    E["End-to-end browser tests<br/>none in this phase"]
    C["Component tests: 90<br/>Login, Signup, widget, route guard, auth state, job search, server notice, lazy routes"]
    I["API integration tests: 341 + 14 Redis<br/>HTTP contract through Supertest, real MongoDB in memory"]
    U["Unit tests: 325<br/>pure logic and code that takes fakes"]
    E --- C --- I --- U
  end
  classDef none stroke-dasharray: 5 5,fill:#f6f6f6,color:#555;
  class E none;
```

| Layer | What it covers | What it does not catch |
| --- | --- | --- |
| Unit (`src/**/*.test.js`) | validation rules, the job query builder, pagination, token handling, the guards, the cache and key code, the Turnstile service with a fake `fetch`, `createApp` and the cache facade | how the pieces behave together |
| API integration (`tests/api/`) | every route against a real MongoDB: the table of who may call what, identity from the token, mass assignment, sensitive fields, jobs, applications and cascades, search and the 120-job pagination walk, the cache on a fake Redis (every kind of invalidation, a failing and a hanging client), the rate limits, the captcha result mapping | a real browser, real Cloudflare, timing and load, a replica set |
| Redis (`tests/redis/`) | real `HIT` and `MISS`, the version counter, a connection dropped mid-test, a rate limit counter shared by two instances; skipped unless `TEST_REDIS_URL` is a local address | anything beyond those few behaviors |
| Component (`frontend/src/**/*.test.jsx`) | route guards, auth state (including a throwing `localStorage`), login and signup error handling, the captcha widget lifecycle under StrictMode, the debounce and the stale-response guard in the search | real network calls, layout, other browsers |

Why the API integration layer carries the most weight here: this app is thin glue between HTTP and a database, so the rules that matter are decided by the middleware order, the allowlists and the indexes, and only a request through the real stack against a real database engine proves them. Unit tests prove a function; these prove the contract a client relies on.

The checks that keep the suite honest: `tests/api/authorization.test.js` fails if a route exists that is not in the route table, `docs/test-matrix.md` is checked against the routers and the test names by a test, and five important checks were broken by hand to see the tests fail (5 of 5 did). Coverage (backend 94.68% of lines by default) is reported, not gated ([036](decisions/036-coverage-reported-not-gated.md)); the numbers and the run times are in `docs/metrics.md`.

### CI

```mermaid
flowchart LR
  P["push or pull request<br/>to main"] --> W["ci.yml<br/>read-only token, no secrets,<br/>older run cancelled"]
  W --> J1["backend<br/>npm ci, test:coverage"]
  W --> J2["frontend<br/>npm ci, test, build"]
  W --> J3["backend-redis<br/>npm ci, Redis tests<br/>(redis:7 service)"]
  J1 --> A1[("coverage report<br/>artifact + job summary")]
  C1[("cache: npm downloads,<br/>MongoDB test binary")] -.-> J1
  C1 -.-> J2
  C1 -.-> J3
```

CI runs the same commands a developer runs, in a clean environment; its value is catching "works on my machine". It runs on every push to `main` and every pull request into it; the design is in [037](decisions/037-ci-pipeline-design.md).

## 7. Known gaps and risks

- **A CAPTCHA does not stop human-operated farms,** or a determined, targeted attacker. It raises the cost of automation and nothing more.
- **A Cloudflare outage blocks registration and login** (the check fails closed, 503). Existing sessions keep working. Failing open for login only is a recorded alternative ([028](decisions/028-captcha-fails-closed.md)).
- **The check depends on a third party:** its availability, its latency (about 16 ms with an open connection, more after idle time or on a first call, measured on one machine) and its rules.
- **The `hostname` and `action` checks are not exercised against Cloudflare with test keys,** because the test secrets return a dummy hostname and no action. They are covered by unit tests with a fake `fetch`, and have not run against a real secret.
- **Privacy and disclosure:** the widget runs a check in the visitor's browser and Cloudflare is involved. The signup page says so in one line. I did not read Cloudflare's Turnstile Privacy Addendum, so no claim is made about what is collected.
- **Some users cannot load the widget:** privacy settings, extensions or a blocked network stop it, and the forms then stay disabled with a "Try again" control. Those users cannot register or log in.
- **A spent token can validate twice within seconds:** Cloudflare's reuse detection is eventually consistent, and the API does not track used tokens.
- **Still no email verification,** so fake addresses are as easy as before, and registering still reveals whether an email is taken.
- **Fail open means no cache and no limits when Redis fails:** the API keeps serving from MongoDB, so a Redis outage is invisible to users but also removes the brute-force protection until Redis is back. The alternative (fail closed) would make Redis a dependency of every request.
- **Every job write empties the whole list cache,** even when only one city is affected (the version number covers all keys). That suits a read-heavy workload; with frequent writes the hit ratio drops (see the writes scenario in [docs/metrics.md](../metrics.md)).
- **Single-flight is per process:** several API instances each run their own load for a popular key that has just expired, so a stampede is reduced but not removed.
- **Rate limits are per IP:** many real users behind one address (a mobile carrier, an office) share one limit, and the numbers are starting values nobody has measured against real traffic. The fixed window allows a burst of up to twice the limit across a window boundary.
- **`trust proxy` must match the deployed host** (`TRUST_PROXY`). Too low and all clients share one limit; too high and clients can fake their address.
- **`allkeys-lru` can evict rate limit counters** when Redis is full, which slightly weakens the limits. Accepted at this scale.
- **Tokens cannot be revoked before they expire (1 hour):** logout only discards the token on the client. There are no refresh tokens. A deleted user is rejected at once, because the user is loaded on every request.
- **The token lives in `localStorage`:** any script injected into the page (XSS) could read it. See [010](decisions/010-bearer-token-in-localstorage.md) for the cookie alternative.
- **No password reset:** a forgotten password cannot be recovered. (Email verification: see the Turnstile items above.)
- **Admin accounts are made by hand** in a local database shell, and there are no admin features. The admin paths (list and delete profiles, read applications) were not exercised in testing.
- **PAN is stored in full** (excluded from queries by default and shown only to its owner). I have not verified the current rules on handling Aadhaar and PAN numbers. Only 4 Aadhaar digits are kept.
- **The signup request still carries the full Aadhaar number** over the network once, before the server drops it.
- **Deleting a laborer leaves their applications behind** (read from the code, not tested). The cascades cover jobs and contractors, and a laborer's delete removes only their login.
- **Unknown fields are ignored, not rejected,** so a client that sends a wrong field name gets no error for it.
- **Registering reveals whether an email is taken** (409), which allows checking if an email has an account. Login does not.
- **Cascade deletes are not transactional:** if the server crashes midway, some child records could remain. Transactions need a replica set. Acceptable for a learning project, and worth saying out loud.
- **Offset pagination slows on deep pages:** skip walks past every skipped entry (page 2000 examined 40,000 index keys and took 176 ms). Unhinted deep pages also cost about 8 times more than the same query with a hint, because the planner trials several plans; I measured that but did not find out why the plan is not reused.
- **`total` is counted on every request:** 40 ms for the unfiltered list at 100,000 jobs, 3 to 14 ms for filtered ones. Kept because the UI shows "page x of y".
- **The district list is a snapshot from about 2023,** with the nine Rajasthan districts abolished in December 2024 merged by hand-written rules. Districts created since then may be missing, and nothing warns when the official list changes.
- **Jobs and profiles from before districts have none.** A district search does not return those jobs, and the frontend has no form to add a district to an existing job. Accounts are asked for theirs.
- **"Nearby" ignores roads, water and travel time.** It is a shared border or 75 km between centres, the same for everyone.
- **Text search is whole-word only:** no prefix matching ("plumb" does not find "plumber") and no typo tolerance. Several words match jobs with any of them.
- **Other list endpoints are unbounded:** laborers (admin), contractors (admin) and applications return everything. The "Application Management" screen shows the newest 50 jobs only, and sends one request per job.
- **Index write cost is unmeasured,** and the index set was tuned on one machine with synthetic data (200 contractors, 100,000 jobs, 30 cities, 60 skills). Real data skews differently.
- **Cache staleness:** a cached list is normally replaced at once when a job changes. But if Redis is unreachable at the moment of the write, the version is not bumped and the cached list stays until its TTL ends: up to about a minute (plus 10% jitter) out of date. Acceptable for a job list; not acceptable for anything where staleness has a cost, which is why the owner's list, single jobs and the user lookup are not cached.
- **Only one endpoint is cached,** and only the public list. Other reads (a contractor's public list, single jobs) go to MongoDB every time.
- **No end-to-end browser tests:** nothing drives the real frontend against the real API. The frontend tests mock the API module, and the API tests never render a page, so a mismatch between them (a renamed field, for example) is caught only by hand.
- **No load tests in CI:** the benchmark exists (`backend/benchmarks/`) but is run by hand, and its numbers come from one machine.
- **CI cannot verify the real Cloudflare service:** the tests use a fake verifier, and the `action` and `hostname` checks have only run against a fake `fetch`.
- **The Redis job covers only a few behaviors:** a real `HIT` and `MISS`, the version counter, a dropped connection and a shared counter. Eviction under memory pressure, a restarted Redis and reconnection timing are not tested.
- **The test suite runs against one MongoDB version (7.0.45) and no replica set,** so anything that differs on another version, or needs transactions, is not seen.
- **Tests that are known to be missing** are listed in "Known untested behavior" in [docs/test-matrix.md](../test-matrix.md). The matrix has no `GAP` cells, but 19 of the 23 routes get their 429 test only through the one shared rate limit middleware.
- **`server.js` is not covered by any test** (0% in the coverage report): the start-up wiring and the shutdown are checked by a smoke test run by hand.
- **No frontend coverage report,** and the backend number depends on how lines are counted (it moved by 0.4 points with line endings).
- **No backups** unless the owner enables them on the free Atlas cluster (the documentation says it is possible; the terms are unchecked). The demo data is fake and recreated by hand.
- **The Atlas allow-list may have to be open to all addresses** (`0.0.0.0/0`), because the API's address is not fixed. Render documents fixed per-region outbound ranges that could narrow it, but they are shared by every Render customer in the region. The database is protected only by its password and TLS.
- **No monitoring or alerts:** the platforms' dashboards and the request log are all there is. Nobody is told when the API is down, errors rise or the Redis quota runs out.
- **Cold starts:** the free API sleeps after 15 idle minutes and takes about a minute to wake. The frontend explains the wait; it does not remove it.
- **The Upstash quota is a risk:** 500,000 commands a month on the free plan, about 3 per cached list view. If it runs out, caching and rate limiting stop silently (both fail open), which also removes the brute-force protection. The behavior at the limit was not verified.
- **No custom domain,** and **preview deployments cannot call the API:** CORS allows one exact origin, never a wildcard, and each Vercel preview has its own address.
- **The CSP is in report-only mode** until it has been checked in a real browser, so it protects nothing yet. It allows inline styles (not scripts).
- **`TRUST_PROXY` must match the host:** it was checked from outside in Part C, but if the hosting changes, a wrong value either merges all visitors into one rate limit or lets them fake their address.
- **The database version differs:** Atlas free clusters run MongoDB 8.0 while development and the tests use 7.0. Nothing has been run against 8.0.
- **Single region, single database node.**

## 8. Scaling path

A reasoning exercise, not work to do. In order, with the trigger for each:

1. **Add indexes** when a query that filters or sorts gets slow (check with `explain()`). Done for job search in Phase 4: at 100,000 jobs the filtered queries went from 54 to 110 ms (a full scan) to 0 to 6 ms. The trigger to look again is a new query shape, a much larger collection, or measured write slowdown from the indexes.
2. **Add caching** when the same reads hit the database repeatedly, such as the unfiltered job list and its 40 ms count (Phase 5).
3. **Switch deep pages to cursor pagination** if users routinely page far (offset cost grows with the page number) or the list changes quickly.
4. **Add API instances behind a load balancer** when one process is the bottleneck. This works because the API is stateless.
5. **Add a MongoDB replica set** for availability and read scaling.
6. **Shard** only if the data outgrows one cluster.
