# Rozgar

A MERN app where laborers look for work and contractors post jobs.

<!-- TODO: add a screenshot or GIF of the app here -->
![Rozgar demo](docs/demo.gif)

## What it does

- Accounts: register as a laborer (3 steps) or contractor (2 steps), log in with email and password, log out
- Signed login tokens (JWT), role checks (laborer, contractor, admin) and ownership checks on the API
- Input validation on every write, and only the last 4 digits of an Aadhaar number are stored
- Contractor job postings with create, read, update (open/close) and delete, with skills as a list and pay as numbers
- A public job search (no login): keyword, location, skills, pay range, sort and pages, with the search kept in the URL
- A Redis cache for the public job list (optional: the API works without Redis) and rate limits on the whole API, with stricter limits on login and registration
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

## API reference

`GET /api/health` returns `{"status":"ok"}`.

### Accounts

| Method + URL | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/auth/register` | `{ email, password, role, profile }` (`role` is `laborer` or `contractor`) | 201 + `{ token, user }` | 400 validation, 409 email taken |
| `POST /api/auth/login` | `{ email, password }` | 200 + `{ token, user }` | 400 validation, 401 invalid email or password |
| `GET /api/auth/me` | | 200 + `{ user, profile }` | 401 |

Send the token on later requests as `Authorization: Bearer $TOKEN`. A token lasts 1 hour and cannot be revoked before then; logging out only discards it on the client. Status codes: **401** means the caller is not logged in (no, bad or expired token), **403** means they are logged in but not allowed, **429** means too many requests (see below).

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
  -d '{"email":"ravi@example.com","password":"correct horse","role":"laborer","profile":{"name":"Ravi","currentLocation":"Pune"}}'
TOKEN=<the token from the response>
curl localhost:5000/api/auth/me -H "Authorization: Bearer $TOKEN"
```

### Searching jobs

`GET /api/jobs` is a search. It needs no login and returns open jobs only, as `{ data, page, limit, total, totalPages }`.

| Parameter | Meaning |
| --- | --- |
| `q` | Keyword, matched by a text index over title, description and skills (up to 100 characters). Several words match jobs with any of them, best match first; `"arc welding"` in quotes matches the phrase and `welder -arc` leaves out jobs mentioning arc |
| `location` | Exact match on the normalized location (case and extra spaces ignored). Not a pattern |
| `skill` | One skill, or repeat it (`skill=welding&skill=masonry`) for jobs that need all of them (up to 5) |
| `minPay`, `maxPay`, `period` | Pay range for `day` or `month`. A job matches if its range overlaps yours: `minPay` keeps jobs whose top pay is at least that, `maxPay` keeps jobs whose lowest pay is at most that. Both need `period` |
| `sort` | `newest` (the default, or best match when `q` is given), `relevance` (needs `q`), `payHigh` (needs `period`) |
| `page`, `limit` | Page number from 1 (default 1) and page size 1 to 50 (default 20) |

Bad input gets a 400 with field details, for example `limit=1000`, `page=0`, a `q` over 100 characters, or `sort=relevance` without `q`. A page past the last one is not an error: it returns an empty `data` and the right `total`.

`GET /api/contractors/:contractorId/jobs` takes the same parameters. Anyone gets that contractor's open jobs; only the contractor who owns the list can add `status=open|closed|all` (the default is `open`).

```bash
curl "localhost:5000/api/jobs?q=plumber&location=Pune&sort=relevance"
curl "localhost:5000/api/jobs?skill=welding&skill=steel%20fixing&minPay=600&period=day&page=2&limit=10"
curl "localhost:5000/api/contractors/<contractorProfileId>/jobs?status=all" -H "Authorization: Bearer $TOKEN"
```

A job has `skills` (a list of lowercase words), `pay` (`{ min, max, period }`, numbers) and `location`, plus a `locationKey` the server sets. Measurements on 100,000 seeded jobs are in [docs/metrics.md](docs/metrics.md).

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
  src/config/            Database connection and the autoIndex switch
  src/scripts/           The benchmark scripts (seed, build indexes, explain) and their README
frontend/                React + Vite app
  src/auth/              Login session (AuthContext) and the one file that touches localStorage
  src/pages/             Home, Login, Signup, Jobs (public search), Dashboard, Notifications, Admin
  src/components/        Shared UI (Button, Inputs, Table, JobSearch, ProtectedRoute, ...)
  src/layout/            Navbar, Header and other layout pieces
  src/services/          API client
  src/db/                Mock data used by the dashboard and admin pages
docs/                    Screenshots and demo media
```

## Roadmap

| Done | Phase |
| --- | --- |
| [x] | 1. Clean up and README |
| [x] | 2. Relations and the application flow |
| [x] | 3. Authentication, roles and validation |
| [x] | 4. Search, filter and pagination |
| [x] | 5. Redis caching and rate limiting |
| [ ] | 6. Cloudflare Turnstile on signup and login |
| [ ] | 7. Automated tests and CI |
| [ ] | 8. Deploy and publish |

## What I learned / known limitations

- This is a learning project for CRUD and REST with the MERN stack.
- Rate limits are per client IP, so many real users behind one address (a mobile carrier, an office) share one limit, and a client with many addresses is limited per address. The numbers are starting values, not measured.
- If Redis fails, caching and rate limits both switch off (the API fails open and keeps serving). Every job write empties the whole cached list, single-flight protection against a cache stampede works inside one API process only, and `allkeys-lru` can evict rate limit counters when Redis is full. `TRUST_PROXY` must be set correctly when deployed.
- Tokens cannot be revoked before they expire (1 hour), and the frontend keeps the token in `localStorage`, which any injected script could read.
- There is no email verification and no password reset.
- Search matches whole words (after stemming), not prefixes or typos. Pages use skip, which gets slower on deep pages, and the total is counted on every request. A cached job list can be up to about a minute out of date if Redis misses a change.
- PAN is stored in full (it is excluded from queries by default and shown only to its owner), and I have not verified the current rules on handling Aadhaar and PAN numbers. Keeping only the last 4 Aadhaar digits is the safe default.
- Admin accounts are made by hand in a local database shell, and there are no admin features yet.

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
