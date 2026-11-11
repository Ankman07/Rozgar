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

Today in the code: registration, login and logout, contractor job posting (create, read, update status, delete), laborers browsing open jobs and applying once per job, laborers tracking their applications, and contractors accepting or rejecting applicants all work against the API, with login required and role and ownership checks on every write. Job search and filtering, the admin page and the other dashboard sections are screens with mock data only, with no API behind them.

Non-functional (these drive the design):

- **Read-heavy:** many more people browse jobs than post them. This is why caching job listings (Phase 5) makes sense.
- **Sensitive data:** identity numbers need authentication, authorization and validation (Phase 3).
- **Open signup:** bots will target it, hence rate limiting and Turnstile (Phases 5 and 6).
- **Modest scale, but designed to scale:** a single server is enough now, but the API should stay stateless so more copies can run behind a load balancer later.

Assumptions used for sizing. These are **assumptions, not measurements**: 100,000 jobs, 1,000,000 applications, browsing at roughly 50 times the rate of posting. They are used only to reason about indexes and caching.

## 3. High-level architecture

Solid boxes exist today. Dashed boxes are planned.

```mermaid
flowchart LR
  B["Browser<br/>React SPA"] -->|"dev: Vite proxy<br/>prod: CORS"| A["Express API"]
  A --> M["Mongoose"]
  M --> D[("MongoDB")]
  A -.-> R["Redis<br/>cache and rate limit<br/>(planned, Phase 5)"]
  B -.-> T["Cloudflare Turnstile<br/>(planned, Phase 6)"]
  A -.->|"verify token"| T

  classDef planned stroke-dasharray: 5 5,fill:#f6f6f6,color:#555;
  class R,T planned;
```

- **SPA + REST API + document database:** three independent tiers. The frontend can be deployed as static files, the API can be scaled or replaced without touching the UI, and JSON documents fit data like jobs and applications that are read as whole objects.
- **Stateless API:** the API keeps no session data in server memory. Authentication uses signed tokens (JWT, HS256, 1 hour), so any API instance can serve any request. Cost: a token cannot be revoked before it expires, so logout only discards it on the client. See [010](decisions/010-bearer-token-in-localstorage.md).
- **Authentication and authorization are separate steps.** Authentication ("who are you?") verifies the token and loads the user (401 if that fails). Authorization ("are you allowed?") checks the role and ownership (403 if not). See [011](decisions/011-load-user-on-each-request.md) and [012](decisions/012-allowlist-writable-fields-and-route-guards.md).
- **Why the Vite proxy in development:** `frontend/vite.config.js` forwards `/api` to `http://localhost:5000`, so the browser sees one origin and there are no CORS problems while developing.
- **CORS:** `backend/src/app.js` allows only the origins listed in `CORS_ORIGIN` (default `http://localhost:5173`). In production the frontend and API will be on different hosts, so this variable must name the real frontend origin (Phase 8). The API also sends `helmet` security headers and rejects JSON bodies over 10 KB with 413.

### Auth flow

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant A as Express API
  participant D as MongoDB

  Note over B,D: Register
  B->>A: POST /api/auth/register (email, password, role, profile)
  A->>A: validate with zod, hash password with bcrypt
  A->>D: create profile (Laborer or Contractor)
  A->>D: create user (email unique)
  A-->>B: 201 { token, user }

  Note over B,D: Login
  B->>A: POST /api/auth/login (email, password)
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
    string operationalLocation
  }
  JOB {
    string title
    string description
    string skills
    string payScale
    string location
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
    string currentLocation
    string language
  }
```

All five also have `createdAt` and `updatedAt` from `timestamps: true`. `skills` is a single comma-separated string in both Laborer and Job. `Contractor.jobPosting` is a leftover plain string and is not used by the job flow. `User.passwordHash` and `Contractor.pan` have `select: false`, so no query returns them unless asked. An admin user has no profile.

Modelling choices (see the decision records for the reasoning and trade-offs):

- **Credentials in a separate `User` collection:** login, tokens and the unique email rule exist once for every role, and an admin needs no profile. `profile` uses `refPath` so it can point at either collection. Registration writes two documents without a transaction, so it undoes the profile if the user cannot be created. See [008](decisions/008-separate-user-collection.md).
- **Identity numbers are minimized:** only the last 4 Aadhaar digits are stored, and PAN is excluded from queries by default. See [013](decisions/013-store-only-last-4-aadhaar-digits.md).
- **Job references Contractor (does not embed it):** contractor details are shared by many jobs and change over time. Embedding would duplicate them and let copies drift apart. Cost: reading a job needs a `populate`, which is one extra query (observed: `GET /api/jobs` runs `jobs.find` and then one `contractors.find` with `$in`), so only public fields are populated. See [003](decisions/003-reference-not-embed.md).
- **Application is its own collection (not an array inside Job):** the number of applicants per job is unbounded, so an embedded array could grow without limit and hit MongoDB's 16 MB document cap. Applications are also queried from two directions (by job for contractors, by laborer for laborers) and change status independently.
- **Unique compound index on `(laborer, job)`:** the database, not the application code, guarantees one application per laborer per job. A check in code first has a race: observed with two simultaneous requests, both passed the checks and only the index stopped the second. The duplicate-key error (code 11000) becomes HTTP 409. See [004](decisions/004-unique-index-for-duplicate-applications.md).
- **Cascade deletes in Mongoose middleware:** deleting a job deletes its applications, and deleting a contractor deletes their jobs and those applications. Not transactional. See [005](decisions/005-cascade-deletes-via-middleware.md).
- **Indexes today:** `_id` on each collection, the unique `email` on User, `postedBy` on Job (lists a contractor's jobs), and the unique `(laborer, job)` index on Application, which also serves "applications of one laborer".
- **Planned indexes:** a text index on job title, description and skills (Phase 4), and compound indexes for common filters. Indexes speed reads and slow writes, so Phase 4 uses `explain()` to prove each one is used.

## 5. API design

- **Nouns, not verbs:** resources are `laborers`, `contractors`, `jobs`, `applications`. HTTP methods carry the action.
- **Nested routes where the child cannot exist without the parent, flat routes for one record by id:** creating and listing applications go through the job (`POST` and `GET /api/jobs/:jobId/applications`) and the laborer (`GET /api/laborers/:laborerId/applications`), and a contractor's jobs through `GET /api/contractors/:contractorId/jobs`. Updating and deleting use `/api/applications/:id`, because the id already identifies the record. This keeps URLs short and avoids three-level nesting. Everything else is flat: `/api/<resource>` and `/api/<resource>/:id`.
- **PATCH, not PUT,** for updates: clients send only the fields that change. The generic update uses `findByIdAndUpdate` with `runValidators: true`, and only fields on the resource's allowlist are applied. `PATCH /api/applications/:id` accepts only `status` (see [007](decisions/007-allowlist-patch-fields.md) and [012](decisions/012-allowlist-writable-fields-and-route-guards.md)).
- **Each route declares who may call it.** `crudRouter` takes per-route `guards` (authenticate, role, ownership, validate) and `writable` fields, and fails at startup if a write route has no allowlist. Profiles have no `POST` route: they are created by `POST /api/auth/register`. The auth routes live under `/api/auth`.
- **Status codes carry meaning.** 201 created, 204 deleted, 400 bad input (validation with a `details` list, invalid id, invalid JSON, closed job), 401 not authenticated (no, bad or expired token), 403 authenticated but not allowed, 404 not found, 409 conflict (duplicate application or email), 413 body over 10 KB, 500 for anything unexpected.
- **Centralised error handling:** handlers throw and one middleware (`backend/src/middleware/errorHandler.js`) converts errors to JSON responses of the form `{ "error": "..." }`. Express 5 forwards errors from async handlers automatically, so handlers contain no try/catch. Reason: a consistent error shape and no copy-pasted try/catch.
- **Pagination (Phase 4):** `GET` list endpoints currently return every document, newest first. The plan is limit and page, because it is simple and fits a UI with page numbers. Cost: skipping gets slow on deep pages, and results can shift if data changes between requests. Cursor-based pagination is the alternative if that becomes a problem.

## 6. Cross-cutting concerns

| Concern | Approach | Phase |
| --- | --- | --- |
| Authentication | JWT (HS256, 1 hour) in an `Authorization: Bearer` header, user loaded from the database on each request | done (3) |
| Password storage | bcryptjs, cost 12, 8 to 72 bytes | done (3) |
| Authorization | Role checks and ownership checks, with the admin exception in one helper | done (3) |
| Input validation | zod schemas at the API boundary, beyond what Mongoose schemas check | done (3) |
| Mass assignment | Per-resource allowlists of writable fields | done (3) |
| Request hardening | `helmet`, 10 KB body limit, CORS limited to `CORS_ORIGIN` | done (3) |
| Caching | Redis cache-aside with a short TTL, invalidated on writes | 5 |
| Rate limiting | Redis-backed limits per client | 5 |
| Bot protection | Turnstile token verified on the server | 6 |
| Testing | Automated API and unit tests, run in CI | 7 |
| Configuration | Environment variables (`MONGODB_URI`, `PORT`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `VITE_API_URL`) | done |
| Deployment | Hosted frontend, API and database | 8 |

Testing today: unit tests (no database) cover the destructive-script guard, the validation rules, `pickWritable`, token verification and password hashing. The endpoints and the authorization rules were checked by hand with curl and in the browser, and have no automated tests.

## 7. Known gaps and risks

- **No rate limiting:** login can be tried as often as an attacker likes, so passwords can be brute-forced. Phase 5.
- **Tokens cannot be revoked before they expire (1 hour):** logout only discards the token on the client. There are no refresh tokens. A deleted user is rejected at once, because the user is loaded on every request.
- **The token lives in `localStorage`:** any script injected into the page (XSS) could read it. See [010](decisions/010-bearer-token-in-localstorage.md) for the cookie alternative.
- **No email verification and no password reset:** anyone can register with any email address, and a forgotten password cannot be recovered.
- **Admin accounts are made by hand** in a local database shell, and there are no admin features. The admin paths (list and delete profiles, read applications) were not exercised in testing.
- **PAN is stored in full** (excluded from queries by default and shown only to its owner). I have not verified the current rules on handling Aadhaar and PAN numbers. Only 4 Aadhaar digits are kept.
- **The signup request still carries the full Aadhaar number** over the network once, before the server drops it.
- **Deleting a laborer leaves their applications behind** (read from the code, not tested). The cascades cover jobs and contractors, and a laborer's delete removes only their login.
- **Unknown fields are ignored, not rejected,** so a client that sends a wrong field name gets no error for it.
- **Registering reveals whether an email is taken** (409), which allows checking if an email has an account. Login does not.
- **Cascade deletes are not transactional:** if the server crashes midway, some child records could remain. Transactions need a replica set. Acceptable for a learning project, and worth saying out loud.
- **No pagination:** list endpoints return the whole collection, which will not hold up at the assumed sizes. The contractor "Application Management" screen sends one request per job.
- **Cache staleness (Phase 5):** a cached list can be up to one TTL out of date. Decide per endpoint whether that is acceptable.
- **Single region, single database node.**

## 8. Scaling path

A reasoning exercise, not work to do. In order, with the trigger for each:

1. **Add indexes** when a query that filters or sorts gets slow (check with `explain()`).
2. **Add caching** when the same reads hit the database repeatedly, such as the job list.
3. **Add API instances behind a load balancer** when one process is the bottleneck. This works because the API is stateless.
4. **Add a MongoDB replica set** for availability and read scaling.
5. **Shard** only if the data outgrows one cluster.
