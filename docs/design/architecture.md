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

Today in the code: laborer and contractor registration, contractor job posting (create, read, update status, delete), laborers browsing open jobs and applying once per job, laborers tracking their applications, and contractors accepting or rejecting applicants all work against the API. Job search and filtering, the admin page and the other dashboard sections are screens with mock data only, with no API behind them.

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
- **Stateless API:** the API keeps no session data in server memory (true today, since there is no login at all). Authentication will use signed tokens (JWT), so any API instance can serve any request. Cost: tokens cannot be revoked easily before they expire.
- **Why the Vite proxy in development:** `frontend/vite.config.js` forwards `/api` to `http://localhost:5000`, so the browser sees one origin and there are no CORS problems while developing.
- **CORS in production:** the frontend and API will live on different hosts, so CORS must be configured explicitly. Today `backend/src/app.js` calls `cors()` with no options, which allows every origin. That is fine for development and must be narrowed before deploying (Phase 8).

## 4. Data model

Four collections. A job references the contractor who posted it, and an application references a laborer and a job.

```mermaid
erDiagram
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
    string aadhaar
    string education
    string skills
    string currentLocation
    string language
  }
```

All four also have `createdAt` and `updatedAt` from `timestamps: true`. `skills` is a single comma-separated string in both Laborer and Job. `Contractor.jobPosting` is a leftover plain string and is not used by the job flow.

Modelling choices (see the decision records for the reasoning and trade-offs):

- **Job references Contractor (does not embed it):** contractor details are shared by many jobs and change over time. Embedding would duplicate them and let copies drift apart. Cost: reading a job needs a `populate`, which is one extra query (observed: `GET /api/jobs` runs `jobs.find` and then one `contractors.find` with `$in`), so only public fields are populated. See [003](decisions/003-reference-not-embed.md).
- **Application is its own collection (not an array inside Job):** the number of applicants per job is unbounded, so an embedded array could grow without limit and hit MongoDB's 16 MB document cap. Applications are also queried from two directions (by job for contractors, by laborer for laborers) and change status independently.
- **Unique compound index on `(laborer, job)`:** the database, not the application code, guarantees one application per laborer per job. A check in code first has a race: observed with two simultaneous requests, both passed the checks and only the index stopped the second. The duplicate-key error (code 11000) becomes HTTP 409. See [004](decisions/004-unique-index-for-duplicate-applications.md).
- **Cascade deletes in Mongoose middleware:** deleting a job deletes its applications, and deleting a contractor deletes their jobs and those applications. Not transactional. See [005](decisions/005-cascade-deletes-via-middleware.md).
- **Indexes today:** `_id` on each collection, `postedBy` on Job (lists a contractor's jobs), and the unique `(laborer, job)` index on Application, which also serves "applications of one laborer".
- **Planned indexes:** a text index on job title, description and skills (Phase 4), and compound indexes for common filters. Indexes speed reads and slow writes, so Phase 4 uses `explain()` to prove each one is used.

## 5. API design

- **Nouns, not verbs:** resources are `laborers`, `contractors`, `jobs`, `applications`. HTTP methods carry the action.
- **Nested routes where the child cannot exist without the parent, flat routes for one record by id:** creating and listing applications go through the job (`POST` and `GET /api/jobs/:jobId/applications`) and the laborer (`GET /api/laborers/:laborerId/applications`), and a contractor's jobs through `GET /api/contractors/:contractorId/jobs`. Updating and deleting use `/api/applications/:id`, because the id already identifies the record. This keeps URLs short and avoids three-level nesting. Everything else is flat: `/api/<resource>` and `/api/<resource>/:id`.
- **PATCH, not PUT,** for updates: clients send only the fields that change. The generic update uses `findByIdAndUpdate` with `runValidators: true`. `PATCH /api/applications/:id` accepts only `status` (see [007](decisions/007-allowlist-patch-fields.md)).
- **Status codes carry meaning.** Implemented: 201 created, 204 deleted, 400 bad input (validation, invalid id, invalid JSON, closed job), 404 not found, 409 conflict (duplicate application), 500 for anything unexpected. Planned: 401 and 403 for auth (Phase 3).
- **Centralised error handling:** handlers throw and one middleware (`backend/src/middleware/errorHandler.js`) converts errors to JSON responses of the form `{ "error": "..." }`. Express 5 forwards errors from async handlers automatically, so handlers contain no try/catch. Reason: a consistent error shape and no copy-pasted try/catch.
- **Pagination (Phase 4):** `GET` list endpoints currently return every document, newest first. The plan is limit and page, because it is simple and fits a UI with page numbers. Cost: skipping gets slow on deep pages, and results can shift if data changes between requests. Cursor-based pagination is the alternative if that becomes a problem.

## 6. Cross-cutting concerns

| Concern | Approach | Phase |
| --- | --- | --- |
| Authentication | JWT | 3 |
| Authorization | Role and ownership checks | 3 |
| Input validation | At the API boundary, beyond what Mongoose schemas check | 3 |
| Caching | Redis cache-aside with a short TTL, invalidated on writes | 5 |
| Rate limiting | Redis-backed limits per client | 5 |
| Bot protection | Turnstile token verified on the server | 6 |
| Testing | Automated API and unit tests, run in CI | 7 |
| Configuration | Environment variables (`MONGODB_URI`, `PORT`, `VITE_API_URL`) | done |
| Deployment | Hosted frontend, API and database | 8 |

Testing today: only the destructive-script guard (`backend/src/utils/safety.test.js`) has automated tests. The Phase 2 endpoints were checked by hand with curl and in the browser, and have no automated tests.

## 7. Known gaps and risks

- **No authentication or authorization:** every route is open. Anyone who can reach the API can read, change or delete any laborer, contractor, job or application.
- **Temporary identity:** `postedBy` (creating a job) and `laborer` (applying) come from the request body, so anyone can act as anyone. The frontend picks them with one `ActingAs` select. See [006](decisions/006-temporary-identity-until-phase-3.md). Phase 3 replaces both.
- **Mass assignment (partly closed):** only `PATCH /api/applications/:id` uses an allowlist. The generic `create` and `update` in `backend/src/controllers/crud.js` pass `req.body` to Mongoose, so every schema field is writable. For example, `PATCH /api/jobs/:id` accepts `postedBy` and `status` from anyone (read from the code, not tested). Phase 3 must add an allowlist per resource.
- **Identity numbers are exposed:** `GET /api/laborers` and `GET /api/contractors` return every field of every document, including `aadhaar` and `pan`, to anyone, and they are stored as plain text.
- **Deleting a laborer leaves their applications behind** (read from the code, not tested). The cascades cover jobs and contractors only.
- **Cascade deletes are not transactional:** if the server crashes midway, some child records could remain. Transactions need a replica set. Acceptable for a learning project, and worth saying out loud.
- **No pagination:** list endpoints return the whole collection, which will not hold up at the assumed sizes. The contractor "Application Management" screen sends one request per job.
- **CORS allows every origin** (see section 3).
- **Cache staleness (Phase 5):** a cached list can be up to one TTL out of date. Decide per endpoint whether that is acceptable.
- **Single region, single database node.**

## 8. Scaling path

A reasoning exercise, not work to do. In order, with the trigger for each:

1. **Add indexes** when a query that filters or sorts gets slow (check with `explain()`).
2. **Add caching** when the same reads hit the database repeatedly, such as the job list.
3. **Add API instances behind a load balancer** when one process is the bottleneck. This works because the API is stateless.
4. **Add a MongoDB replica set** for availability and read scaling.
5. **Shard** only if the data outgrows one cluster.
