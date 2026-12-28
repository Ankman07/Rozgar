# Rozgar

A MERN app where laborers look for work and contractors post jobs. Contractors post jobs and review applicants; laborers search the public job list and apply once per job. It is a learning and portfolio project: the point is the engineering around a small app (authentication, search with indexes, caching, rate limiting, a captcha, tests and CI, and deployment), with each decision written down.

## Live demo

**Deployed** on Vercel (frontend) and Render (API): `<FRONTEND_URL>` _(link to be added)_.

> This is a portfolio demo on free hosting. The first load after a quiet period can take up to a minute while the server wakes up. **Do not enter real identity numbers or personal data.** Data may be deleted at any time, and the database has no backups.
>
> Demo accounts: `<DEMO ACCOUNT NOTE: the accounts are created by hand through the site; their passwords are not published here>`

[![CI](https://github.com/Ankman07/Rozgar/actions/workflows/ci.yml/badge.svg)](https://github.com/Ankman07/Rozgar/actions/workflows/ci.yml)

[![Rozgar's worker and contractor landing page, with an illustrated jobsite](docs/design/field-guide/cycle-2/home-desktop.webp)](docs/design/field-guide/README.md)

[Design walkthrough, mobile views and review instructions](docs/design/field-guide/README.md)

## What it does

- Accounts: register as a laborer (3 steps) or contractor (2 steps), log in with email and password, log out
- Signed login tokens (JWT), role checks (laborer, contractor, admin) and ownership checks on the API
- Input validation on every write, and only the last 4 digits of an Aadhaar number are stored
- Contractor job postings with create, read, update (open/close) and delete, with skills as a list and pay as numbers
- A public job search (no login): keyword, district and the districts near it, skills, pay range, sort and pages, with the search kept in the URL
- A Redis cache for the public job list (optional: the API works without Redis) and rate limits on the whole API, with stricter limits on login and registration
- A Cloudflare Turnstile check (a captcha alternative) on registration and login, verified by the API with Cloudflare before anything else runs
- Laborers apply once per job; contractors see applicants per job and accept or reject them
- A dashboard with laborer and contractor views (the sections other than jobs and applications use mock data)
- A notifications page (mock data)
- An admin page with a line chart (mock data). Admin accounts are made by hand for local development; there are no admin features yet
- A landing page

## Tech stack

| Layer | Technology | Role |
| --- | --- | --- |
| Frontend | React 18, Vite 5 | UI and dev server |
| Routing | react-router-dom 6 | Client-side pages |
| Charts | chart.js, react-chartjs-2 | Admin analytics chart |
| Backend | Node 20+, Express 5 | REST API |
| Database | MongoDB 7, Mongoose 8 | Storage, schemas and validation |
| Auth | jsonwebtoken, bcryptjs | Signed login tokens, password hashing |
| Validation and headers | zod, helmet | Request body validation, security headers |
| Cache and rate limits | Redis 7 (`redis`), express-rate-limit, rate-limit-redis | Job-list cache, shared request counters |
| Captcha | Cloudflare Turnstile | Checked by the API on registration and login |
| Tests | Vitest, Supertest, mongodb-memory-server, Testing Library | Unit, API integration (real MongoDB in memory), component tests |
| CI | GitHub Actions | The same commands as a developer, in a clean environment |
| Hosting | Vercel (frontend), Render (API), MongoDB Atlas, Upstash Redis | A split deployment on free tiers: see [docs/deployment.md](docs/deployment.md) |

## Architecture

```mermaid
flowchart LR
  A[React app<br/>Vite dev server] -->|/api proxy| B[Express]
  B --> C[Mongoose]
  C --> D[(MongoDB)]
  B -.->|optional| R[(Redis<br/>cache and rate limits)]
```

- **React (Vite):** renders the pages and calls the API with `fetch` (`frontend/src/services/api.js`).
- **`/api` proxy:** in development Vite forwards `/api` requests to `http://localhost:5000`, so no CORS setup is needed.
- **Express:** routes requests, checks the login token and the caller's role, validates the body, and turns errors into JSON error responses.
- **Mongoose:** defines the User, Laborer, Contractor, Job and Application schemas and validates data before it is saved.
- **MongoDB:** stores the documents.
- **Redis (optional):** keeps recent job-list answers for 60 seconds and shares the rate limit counters between API instances. If Redis is missing or stops, the API keeps working from MongoDB, only slower.

The production layout splits the pieces across hosts, so the browser calls the API on another origin and CORS is on:

```mermaid
flowchart LR
  B[Browser] -->|static files| V[Vercel<br/>frontend]
  B -->|API calls, CORS: one exact origin| R[Render<br/>API]
  R --> A[(MongoDB Atlas)]
  R -.->|optional| U[(Upstash Redis)]
  B -->|widget| T[Cloudflare Turnstile]
  R -->|siteverify| T
```

The full deployment diagram, the environment variables and the known gaps are in [docs/design/architecture.md](docs/design/architecture.md) and [docs/deployment.md](docs/deployment.md).

## Key engineering decisions

Each one has a short record of the alternatives that were considered and what the choice costs, in [docs/design/decisions/](docs/design/decisions/).

- **Authentication and access control:** JWT in a bearer header with the user loaded on every request, bcrypt, an allowlist of writable fields, role and ownership checks ([008](docs/design/decisions/008-separate-user-collection.md) to [014](docs/design/decisions/014-zod-validation-at-the-boundary.md)).
- **Search and indexes:** a text index for keywords, exact matches on normalized fields, compound indexes chosen from `explain()` output, offset pagination with an `_id` tiebreaker ([015](docs/design/decisions/015-queryable-job-schema.md) to [019](docs/design/decisions/019-paginated-response-envelope.md)).
- **Places:** official district codes instead of typed text, neighbours worked out in advance instead of a distance query, and a two-release change for a field both apps use ([052](docs/design/decisions/052-district-codes-instead-of-free-text.md) to [054](docs/design/decisions/054-expand-then-contract-for-shared-fields.md)).
- **Caching:** cache-aside for the public job list, invalidated by bumping a version number, failing open when Redis is down ([021](docs/design/decisions/021-cache-aside-for-public-job-list.md) to [024](docs/design/decisions/024-single-flight-and-ttl-jitter.md)).
- **Rate limiting:** four policies on a Redis-backed store; starting values, not measurements ([025](docs/design/decisions/025-rate-limit-policy-and-redis-store.md)).
- **Captcha:** Cloudflare Turnstile, verified on the server, failing closed ([027](docs/design/decisions/027-turnstile-verified-on-the-server.md) to [031](docs/design/decisions/031-single-use-token-and-widget-reset.md)).
- **Tests:** a real MongoDB in memory, a composition root so tests build the app with fakes, no coverage gate ([032](docs/design/decisions/032-vitest-and-supertest.md) to [037](docs/design/decisions/037-ci-pipeline-design.md)).
- **Deployment:** a split free-tier layout, exact-origin CORS, a production configuration that refuses to start when unsafe, liveness and readiness endpoints, a report-only CSP first ([038](docs/design/decisions/038-hosting-split-vercel-render-atlas-upstash.md) to [045](docs/design/decisions/045-demo-data-through-the-app-with-a-demo-notice.md)).

## Run it locally

Requires Node 20+ and Docker (or any MongoDB you can reach).

```bash
docker run -d -p 27017:27017 --name rozgar-mongo mongo:7
cp backend/.env.example backend/.env
```

Edit `backend/.env` and replace the `JWT_SECRET` placeholder with a random value of at least 32 characters. The API refuses to start without one. Generate it with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

`backend/.env.example` also holds Cloudflare's published **test** keys for Turnstile, so registration and login work locally without a Cloudflare account (see "Turnstile" below). The API refuses to start without `TURNSTILE_SECRET_KEY`, so if your `backend/.env` was made before Phase 6, copy the three `TURNSTILE_*` lines from `.env.example` into it. The frontend reads `VITE_TURNSTILE_SITE_KEY` from `frontend/.env` (copy `frontend/.env.example`), and its form stays disabled without it.

Optional: for the job-list cache and shared rate limits, run a local Redis (reachable from this machine only, with a memory cap) and set `REDIS_URL=redis://localhost:6379` in `backend/.env`. Without it everything still works, just uncached:

```bash
docker run -d --name rozgar-redis -p 127.0.0.1:6379:6379 redis:7 redis-server --maxmemory 128mb --maxmemory-policy allkeys-lru
```

Start the API:

```bash
cd backend
npm install
npm run dev
```

In a second terminal, start the frontend:

```bash
cd frontend
npm install
npm run dev
```

- Frontend: http://localhost:5173 (Vite's default port)
- API: http://localhost:5000, health check at http://localhost:5000/api/health

## Tests and CI

```bash
cd backend && npm test               # unit tests and API integration tests (in-memory MongoDB)
cd backend && npm run test:coverage  # the same, with a coverage report in backend/coverage/
cd frontend && npm test              # component tests (Vitest, Testing Library, jsdom)
```

There are 680 backend tests (325 unit, 341 API integration, 14 Redis) and 90 frontend tests, run with Vitest. The backend integration tests start a real MongoDB in memory (`mongodb-memory-server`), so no database needs to be running and your own databases are never touched: the tests ignore `MONGODB_URI` and `REDIS_URL`. **The first run downloads the MongoDB binary (about 600 MB on Windows) once** and keeps it for later runs. Six tests need a real Redis; they are skipped unless you opt in with a local Redis (see `backend/README.md`). `docs/test-matrix.md` lists, for every endpoint, which test covers which outcome. Coverage is reported, not enforced: no build fails on a low number (decision 036), and the numbers are in `docs/metrics.md`.

### CI

`.github/workflows/ci.yml` runs on every push to `main` and every pull request into `main`, with read-only permissions and no secrets. It has three jobs, all on Node 20 with `npm ci`:

| Job | What it runs |
| --- | --- |
| `backend` | `npm run test:coverage` (unit tests and API integration tests against an in-memory MongoDB). The coverage report is uploaded as an artifact and the totals are written to the job summary. |
| `frontend` | `npm test` and `npm run build` |
| `backend-redis` | the Redis tests (`npx vitest run tests/redis`) against a `redis:7` service container |

A newer push cancels the run for the older one. npm downloads and the MongoDB test binary are cached. The badge at the top of this file shows the result of the latest run on `main`.

## Deployment

The app is deployed on Vercel (static frontend), Render (API), MongoDB Atlas and Upstash Redis, all on free tiers. What the deployment relies on: a production configuration that refuses to start when a setting is unsafe, `GET /api/health` and `GET /api/ready`, graceful shutdown, one JSON log line per request with no private data, a Vercel configuration with a report-only Content Security Policy, a Render Blueprint (`render.yaml`) with no secret values, a smoke test (`node scripts/smokeTest.js <API_URL> <FRONTEND_ORIGIN>`, GET and OPTIONS only), and a step-by-step runbook with the environment variable table, rollback and the free-tier limits: **[docs/deployment.md](docs/deployment.md)**. Before the repository is made public, work through [docs/before-going-public.md](docs/before-going-public.md).

The demo runs on free tiers: the API sleeps after 15 idle minutes and takes about a minute to wake (Render's documentation), the database has no backups unless you turn them on, and Upstash's free quota is 500,000 commands a month; if it runs out, caching and rate limiting stop silently while the API keeps working.

## API reference

`GET /api/health` returns `{"status":"ok"}` (is the process up? it never looks at the database). `GET /api/ready` returns `{"status":"ready"}` when the database is connected and `503 {"status":"not_ready"}` when it is not (Redis is not part of it: the cache is optional). Both are answered before the rate limiter, so a platform probing them every few seconds uses up nothing. Every response has an `X-Request-Id` header.

### Accounts

| Method + URL | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/auth/register` | `{ email, password, role, profile, turnstileToken }` (`role` is `laborer` or `contractor`) | 201 + `{ token, user }` | 400 validation, 400 `captcha_required` or `captcha_failed`, 409 email taken, 429, 503 `captcha_unavailable` |
| `POST /api/auth/login` | `{ email, password, turnstileToken }` | 200 + `{ token, user }` | 400 validation, 400 `captcha_required` or `captcha_failed`, 401 invalid email or password, 429, 503 `captcha_unavailable` |
| `GET /api/auth/me` | | 200 + `{ user, profile }` | 401 |

Send the token on later requests as `Authorization: Bearer $TOKEN`. A token lasts 1 hour and cannot be revoked before then; logging out only discards it on the client. Status codes: **401** means the caller is not logged in (no, bad or expired token), **403** means they are logged in but not allowed, **429** means too many requests (see below).

### Turnstile (the captcha check)

Registration and login need a Cloudflare Turnstile token. The browser solves a challenge (mostly invisible) and gets a token; the form sends it as `turnstileToken`; **the API sends it to Cloudflare to confirm it is genuine** before anything else expensive happens. A token the API has not confirmed protects nothing, because anyone can call the API without the page. The error answers carry a `code` the frontend reads:

| Answer | `code` | When |
| --- | --- | --- |
| 400 | `captcha_required` | no token was sent |
| 400 | `captcha_failed` | Cloudflare says the token is invalid, expired or already used, or it was made for the other form (`action`), or for another site (`hostname`) |
| 503 | `captcha_unavailable` | Cloudflare could not be reached within 3 seconds, or answered with something unexpected. The request is refused (fail closed), so during a Cloudflare outage nobody can register or log in |

The order of checks is cheap before expensive: the general rate limit, then JSON parsing and validation, then the login or registration rate limits, then the Cloudflare call, then the handler (password hashing, database).

**Create your own widget (for a real deployment):** in the Cloudflare dashboard open Turnstile, add a widget, choose the **managed** mode, and list the hostnames it may run on (`localhost` for development, later your real domain). Cloudflare gives you a **site key** (public) and a **secret key** (private). Put the site key in `frontend/.env` as `VITE_TURNSTILE_SITE_KEY` and the secret key in `backend/.env` as `TURNSTILE_SECRET_KEY`, and list your hostnames in `TURNSTILE_ALLOWED_HOSTNAMES`. Both `.env` files stay on your machine and are never committed. In production (`NODE_ENV=production`) the API refuses to start if the secret is missing or is one of the test secrets below. There is no setting that turns the check off.

**Local development uses Cloudflare's published test keys** (they are public and not secrets; the values are in the two `.env.example` files). They behave like the real service with a fixed outcome:

| Site key | Behaviour |
| --- | --- |
| `1x00000000000000000000AA` | always passes (visible) |
| `2x00000000000000000000AB` | always blocks (visible) |
| `1x00000000000000000000BB` / `2x00000000000000000000BB` | always passes / always blocks (invisible) |
| `3x00000000000000000000FF` | forces an interactive challenge |

| Secret key (server) | Behaviour |
| --- | --- |
| `1x0000000000000000000000000000000AA` | every check passes |
| `2x0000000000000000000000000000000AA` | every check fails (`invalid-input-response`) |
| `3x0000000000000000000000000000000AA` | every check reports the token as already used (`timeout-or-duplicate`) |

A test site key produces the dummy token `XXXX.DUMMY.TOKEN.XXXX`. The test secrets return the hostname `example.com` and no `action`, so the API enforces the `hostname` and `action` checks only with a real secret. (The unit tests cover those checks with a fake `fetch`; they have not been run against Cloudflare's real service with real keys.)

**Privacy:** the signup form says it uses Cloudflare Turnstile to prevent abuse. Turnstile runs a check in the visitor's browser. I read Cloudflare's overview of Turnstile; I did **not** read the Turnstile Privacy Addendum, so this README makes no claim about what data is collected. Read it before you publish the site. Some browsers, extensions and privacy settings block the widget, and some real users will not be able to register or log in because of that.

**Deploying (Phase 8):** add the real domain to the widget's allowed hostnames in Cloudflare and to `TURNSTILE_ALLOWED_HOSTNAMES`, and if the frontend host sets a Content Security Policy, allow `https://challenges.cloudflare.com` for scripts and frames. This phase adds no CSP.

### How the defenses fit together

| Threat | Defense | Phase | What it does not cover |
| --- | --- | --- | --- |
| Malformed or malicious input | zod validation at the API boundary, and an allow-list of writable fields | 3 | Valid but harmful content (nothing checks what a job description says) |
| Stealing the password list | bcrypt with a deliberately slow cost, and no password in any response | 3 | Weak passwords the user picks; the rules only set a length |
| Guessing a password from one machine, or hammering the API | Rate limits per IP (and per IP and email for failed logins), counters in Redis | 5 | Many real users behind one IP are limited together; an attacker with many IPs; the limits vanish if Redis is down |
| Scripts registering or logging in | Turnstile, checked by the API with Cloudflare | 6 | People paid to solve challenges, a determined targeted attacker, and users whose browser blocks the widget; it depends on Cloudflare being up |
| Using someone else's request | Signed login tokens (JWT, 1 hour) and role and ownership checks | 3 | A stolen token works until it expires (no revocation); the token sits in `localStorage` |
| Fake email addresses | nothing yet | | There is no email verification |

Each answers a different question: validation asks "is this well formed?", bcrypt asks "how expensive is each guess?", the rate limits ask "how often?", Turnstile asks "is this a person?", and the token asks "who is this?". None replaces another.

### Rate limits and the cache

Every `/api` route is rate limited per client address, and login and registration have stricter limits. These are **starting values, chosen by design and not measured**, and each can be changed with an environment variable (see `backend/.env.example`). There is no switch to turn them off.

| Scope | Limit | Counted per |
| --- | --- | --- |
| All `/api` routes | 300 requests per minute | client IP |
| `POST /api/auth/login`, every attempt | 20 per 15 minutes | client IP |
| `POST /api/auth/login`, failed attempts only | 5 per 15 minutes | client IP and email |
| `POST /api/auth/register` | 5 per hour | client IP |

When a limit is hit the API answers **429** with `{ "error": "...", "retryAfter": <seconds> }`, a `Retry-After` header and the standard `RateLimit` and `RateLimit-Policy` headers. The counters live in Redis when `REDIS_URL` is set (shared by every API instance and kept across restarts); without Redis each process keeps its own, and if Redis is configured but down the limits are skipped. Behind a reverse proxy, set `TRUST_PROXY` to the number of proxies, or everyone shares one limit.

`GET /api/jobs` (the public list only) is cached for about 60 seconds when Redis is available, and answers with an `X-Cache` header: `HIT` (from Redis), `MISS` (from MongoDB, now stored) or `BYPASS` (Redis off or unreachable). Any change to a job, or to a contractor's name or location, makes the next list request a `MISS`. The owner's list, single jobs and the auth routes are never cached. Measurements are in [docs/metrics.md](docs/metrics.md).

```bash
curl -X POST localhost:5000/api/auth/register -H "Content-Type: application/json" \
  -d '{"email":"ravi@example.com","password":"correct horse","role":"laborer","profile":{"name":"Ravi","districtCode":490,"currentLocation":"Hinjewadi"}}'
TOKEN=<the token from the response>
curl localhost:5000/api/auth/me -H "Authorization: Bearer $TOKEN"
```

### Searching jobs

`GET /api/jobs` is a search. It needs no login and returns open jobs only, as `{ data, page, limit, total, totalPages }`.

| Parameter | Meaning |
| --- | --- |
| `q` | Keyword, matched by a text index over title, description and skills (up to 100 characters). Several words match jobs with any of them, best match first; `"arc welding"` in quotes matches the phrase and `welder -arc` leaves out jobs mentioning arc |
| `district` | An official (LGD) district code, for example `490` for Pune. The codes are in `backend/src/data/districts.json` |
| `nearby` | `true` also includes the districts near `district` (a shared border, or centres at most 75 km apart). Needs `district` |
| `location` | The old way to search by place, kept so old links work: an exact match on the typed area (case and extra spaces ignored). Not a pattern. It will be removed ([054](docs/design/decisions/054-expand-then-contract-for-shared-fields.md)) |
| `skill` | One skill, or repeat it (`skill=welding&skill=masonry`) for jobs that need all of them (up to 5) |
| `minPay`, `maxPay`, `period` | Pay range for `day` or `month`. A job matches if its range overlaps yours: `minPay` keeps jobs whose top pay is at least that, `maxPay` keeps jobs whose lowest pay is at most that. Both need `period` |
| `sort` | `newest` (the default, or best match when `q` is given), `relevance` (needs `q`), `payHigh` (needs `period`) |
| `page`, `limit` | Page number from 1 (default 1) and page size 1 to 50 (default 20) |

Bad input gets a 400 with field details, for example `limit=1000`, `page=0`, a `q` over 100 characters, `sort=relevance` without `q`, a `district` that is not on the list, or `nearby` without `district`. A page past the last one is not an error: it returns an empty `data` and the right `total`.

`GET /api/contractors/:contractorId/jobs` takes the same parameters. Anyone gets that contractor's open jobs; only the contractor who owns the list can add `status=open|closed|all` (the default is `open`).

```bash
curl "localhost:5000/api/jobs?district=490&nearby=true"
curl "localhost:5000/api/jobs?q=plumber&district=490&sort=relevance"
curl "localhost:5000/api/jobs?skill=welding&skill=steel%20fixing&minPay=600&period=day&page=2&limit=10"
curl "localhost:5000/api/contractors/<contractorProfileId>/jobs?status=all" -H "Authorization: Bearer $TOKEN"
```

A job has `skills` (a list of lowercase words), `pay` (`{ min, max, period }`, numbers), `districtCode` and an optional `location` (an area or landmark, only shown), plus a `locationKey` the server sets. Jobs from before districts existed have no `districtCode`, and a district search does not return them. Measurements on 100,000 seeded jobs are in [docs/metrics.md](docs/metrics.md).

**Where the districts come from:** Local Government Directory (LGD) boundaries republished by [yashveeeeeeer/india-geodata](https://github.com/yashveeeeeeer/india-geodata), declared CC0 there, turned into two small JSON files by `scripts/geo/build_districts.py`. It is a snapshot from about 2023. The script merges the nine Rajasthan districts abolished in December 2024 and drops two records that have no LGD code. Districts created since then may be missing.

### Who may call what

Laborers, contractors and jobs have the usual five CRUD routes, and applications have five more (see [backend/README.md](backend/README.md) for bodies, errors and a curl example for each). Profiles are created by register, so there is no `POST` for laborers or contractors.

| Route | Who may call it |
| --- | --- |
| `GET /api/jobs`, `GET /api/jobs/:id`, `GET /api/contractors/:contractorId/jobs` | anyone |
| `POST /api/jobs` | a contractor (the owner is set from the login, never from the body) |
| `PATCH /api/jobs/:id` | the contractor who posted the job |
| `DELETE /api/jobs/:id` | the contractor who posted the job, or an admin |
| `POST /api/jobs/:jobId/applications` | a laborer (the applicant is set from the login) |
| `GET /api/jobs/:jobId/applications` | the contractor who posted the job, or an admin |
| `GET /api/laborers/:laborerId/applications` | that laborer, or an admin |
| `PATCH /api/applications/:id` | the contractor who owns the application's job |
| `DELETE /api/applications/:id` | the laborer who made it, or an admin |
| `GET /api/laborers`, `GET /api/contractors` | an admin |
| `GET`, `DELETE /api/laborers/:id` and `/api/contractors/:id` | the owner, or an admin |
| `PATCH /api/laborers/:id`, `PATCH /api/contractors/:id` | the owner |
| `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login` | anyone |
| `GET /api/auth/me` | any logged-in user |

Writes accept only the fields a client may set, and anything else in the body is ignored. A body over 10 KB gets 413. Only the last 4 Aadhaar digits are stored. A contractor's PAN is never returned by the profile routes; the owner sees it in `GET /api/auth/me`. Deleting a job deletes its applications, deleting a contractor deletes their jobs, those applications and their login, and deleting a laborer deletes their login.

```mermaid
erDiagram
  USER ||--o| LABORER : "has profile"
  USER ||--o| CONTRACTOR : "has profile"
  CONTRACTOR ||--o{ JOB : posts
  JOB ||--o{ APPLICATION : receives
  LABORER ||--o{ APPLICATION : submits
```

More detail and curl examples are in [backend/README.md](backend/README.md). The counts of models and endpoints are in [docs/metrics.md](docs/metrics.md).

## Project structure

```
backend/                 Express + Mongoose REST API
  src/models/            Mongoose schemas (User, Laborer, Contractor, Job, Application)
  src/controllers/       Generic CRUD handlers, auth and application handlers
  src/routes/            Generic CRUD router, per-resource rules, ownership loaders
  src/middleware/        Auth (login, role, ownership), validation, error handling
  src/validation/        zod schemas for request bodies and query strings
  src/utils/             Password hashing, tokens, writable-field allowlist, job query builder, pagination, script guards
  src/config/            Database connection, Turnstile settings, and the production configuration checks
  src/cache/             The Redis connection, the cache and its keys, and the invalidation hooks
  src/data/              districts.json: the official districts and which are near each other (generated, never edited by hand)
  src/scripts/           The benchmark scripts (seed, build indexes, explain) and their README
  tests/                 API integration tests (in-memory MongoDB), Redis tests, helpers and setup
  benchmarks/            The load test for the job list and the Turnstile latency script
frontend/                React + Vite app
  scripts/               check:deploy (fails while vercel.json has a placeholder)
  vercel.json            Deep-link rewrite, security headers, report-only CSP
scripts/                 smokeTest.js: checks a running API from outside (GET and OPTIONS only)
  geo/                   build_districts.py: builds the district files (Python, run by hand when the source changes)
render.yaml              The API service as a Render Blueprint (no secret values)
  src/auth/              Login session (AuthContext) and the one file that touches localStorage
  src/pages/             Home, Login, Signup, Jobs (public search), Dashboard, Notifications, Admin
  src/components/        Shared UI (Button, Inputs, Table, JobSearch, ProtectedRoute, ...)
  src/layout/            Navbar, Header and other layout pieces
  src/services/          API client
  src/db/                Mock data used by the dashboard and admin pages
docs/                    Design, decisions, metrics, the test matrix, the deployment runbook, the learning log
```

## Roadmap

| Done | Phase |
| --- | --- |
| [x] | 1. Clean up and README |
| [x] | 2. Relations and the application flow |
| [x] | 3. Authentication, roles and validation |
| [x] | 4. Search, filter and pagination |
| [x] | 5. Redis caching and rate limiting |
| [x] | 6. Cloudflare Turnstile on signup and login |
| [x] | 7. Automated tests and CI |
| [x] | 8. Deploy and publish |

## What I learned / known limitations

- This is a learning project for CRUD and REST with the MERN stack.
- Rate limits are per client IP, so many real users behind one address (a mobile carrier, an office) share one limit, and a client with many addresses is limited per address. The numbers are starting values, not measured.
- If Redis fails, caching and rate limits both switch off (the API fails open and keeps serving). Every job write empties the whole cached list, single-flight protection against a cache stampede works inside one API process only, and `allkeys-lru` can evict rate limit counters when Redis is full. `TRUST_PROXY` must match the number of proxies in front of the deployed API.
- A captcha does not stop people who are paid to solve it or a determined, targeted attacker. If Cloudflare is unreachable, registration and login are refused (fail closed). The check depends on a third party, some users' browsers block the widget, the `hostname` and `action` checks are not exercised against Cloudflare with the test keys, and there is still no email verification.
- Tokens cannot be revoked before they expire (1 hour), and the frontend keeps the token in `localStorage`, which any injected script could read.
- There is no email verification and no password reset.
- Search matches whole words (after stemming), not prefixes or typos. Pages use skip, which gets slower on deep pages, and the total is counted on every request. A cached job list can be up to about a minute out of date if Redis misses a change.
- PAN is stored in full (it is excluded from queries by default and shown only to its owner), and I have not verified the current rules on handling Aadhaar and PAN numbers. Keeping only the last 4 Aadhaar digits is the safe default.
- Admin accounts are made by hand in a local database shell, and there are no admin features yet.
- **Free tiers shape the deployment** (from the platforms' documentation, checked on 2026-11-16): cold starts of about a minute, a database with no backups unless you enable them, an Atlas allow-list that may have to be open to all addresses, no monitoring or alerts, no custom domain, and Vercel preview deployments cannot call the API (CORS allows one exact origin, never a wildcard). The Content Security Policy starts in report-only mode until it has been checked in a real browser.
- Tests do not cover everything: no end-to-end browser tests, no load tests in CI, and the tests never call the real Cloudflare service.

## What I would do next

- **Refresh tokens and token revocation**, so a logout or a deleted account ends a session at once, and an httpOnly cookie instead of `localStorage`.
- **Email verification and password reset**, which also reduce fake accounts.
- **Cursor pagination**, if people ever go deep into the job list (the measured cost of page 2000 is in `docs/metrics.md`).
- **End-to-end tests** that drive a real browser against a real API and database.
- **Monitoring and alerts** (uptime, error rate, the Redis quota), and **backups** on a paid database tier.
- **A custom domain**, and a Content Security Policy in enforcing mode.

## Design and learning

- [docs/design/architecture.md](docs/design/architecture.md): the system design, with what exists today and what is planned.
- [docs/design/decisions/](docs/design/decisions/): short records of why each major design choice was made.
- [docs/learning-log.md](docs/learning-log.md): what each phase built, how it works, and the mistakes along the way.

## Contributing / safety

Rules for people and coding agents are in [AGENTS.md](AGENTS.md) (mirrored in [CLAUDE.md](CLAUDE.md)).

A pre-commit hook blocks commits that stage `.env` files, database URIs with an inline password, or JWT-style tokens. Enable it once per clone:

```bash
git config core.hooksPath .githooks
```

Scripts that delete or seed data must use the guard in `backend/src/utils/safety.js`; see [backend/src/scripts/README.md](backend/src/scripts/README.md).

## License

MIT: see [LICENSE](LICENSE). Copyright (c) 2026 ANKIT AVINASH KANFADE.
