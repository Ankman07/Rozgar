# Rozgar API (Express + MongoDB)

A small REST API for learning CRUD, REST design, authentication and authorization. Node 20+ is required (it uses `node --env-file` and `--watch`).

```
cp .env.example .env     # then set MONGODB_URI and JWT_SECRET
npm install
npm run dev
npm test                 # all tests (see "Tests" below)
```

Quick local MongoDB with Docker: `docker run -d -p 27017:27017 --name rozgar-mongo mongo:7`

The API refuses to start unless `JWT_SECRET` is at least 32 characters. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and put it in your local `.env` (which git ignores). `CORS_ORIGIN` lists the browser origins allowed to call the API (default `http://localhost:5173`).

### Redis (optional)

Redis powers the job-list cache and shares the rate limit counters between API instances. The API works without it: with `REDIS_URL` unset there is no cache, and rate limits use a counter inside each process. Run a local Redis, reachable from this machine only, with a memory cap so a cache cannot grow without bound:

```
docker run -d --name rozgar-redis -p 127.0.0.1:6379:6379 redis:7 redis-server --maxmemory 128mb --maxmemory-policy allkeys-lru
```

Then set `REDIS_URL=redis://localhost:6379` in `.env`. With `allkeys-lru`, Redis evicts the least recently used keys when it is full, and that can include rate limit counters, which slightly weakens the limits. That is an accepted trade-off at this scale. Every key the project writes starts with `rozgar:`. The Redis rules for people and agents are in `AGENTS.md`.

## Tests

```
npm test                 # vitest run: everything below, once
npm run test:watch       # re-runs the tests that a change affects
npm run test:coverage    # the same as npm test, plus a report in coverage/ (open coverage/index.html)
npx vitest run tests/api/cache.test.js    # one file
npx vitest run -t "403 for contractor B"  # tests whose name contains this
```

Two kinds of test, in two Vitest projects (`vitest.config.js`):

- **Unit** (`src/**/*.test.js`, `benchmarks/*.test.js`): pure logic and code that takes fakes. No database, no network. They live next to the code they test.
- **Integration** (`tests/api/`, `tests/redis/`): the HTTP contract through Supertest, against `createApp` and a **real MongoDB running in memory** (`mongodb-memory-server`, pinned to 7.0.45 in `tests/setup/globalSetup.js`). One mongod starts per run and the tests use a database named `rozgar_test` on it. The first run downloads the binary (about 600 MB on Windows) into your cache; later runs reuse it. Integration files run one after another, because they share that database.

How the tests stay away from your data: `npm test` does not load `.env`, the test setup deletes `MONGODB_URI` and `REDIS_URL` from the environment and sets test values (a fixture `JWT_SECRET`, Cloudflare's always-pass test secret), the database is cleared only through `assertSafeToRun`, and the real `fetch` is replaced by one that fails the test, so nothing can reach the internet. To see it hold, run `MONGODB_URI=mongodb://10.255.255.1/x REDIS_URL=redis://10.255.255.1 npm test`.

What is in `tests/`:

| Path | What it is |
| --- | --- |
| `tests/setup/` | `globalSetup.js` starts the in-memory MongoDB; `perFile.js` connects, builds every model's indexes, stubs `fetch`, and resets the cache after each test |
| `tests/helpers/` | `factories.js` (create data straight through the models: fast, but it skips the API's rules), `auth.js` (`registerAs`, `loginAs`, `authed` use the real endpoints), `world.js` (a small cast: two laborers, two contractors, an admin, a job and an application), `app.js` (`buildTestApp` wires `createApp` with fakes and small limits), `fakeRedis.js`, `routeTable.js` (every route and what each kind of caller must get) |
| `tests/api/` | one file per area: auth, authorization (generated from the route table), identity and mass assignment, sensitive data, jobs and applications, search and pagination, cache, rate limits, ids and 404s |
| `tests/redis/` | tests against a real Redis |

**The Redis tests** (six of them) run only when `TEST_REDIS_URL` is set, and refuse any address that is not `localhost`, `127.0.0.1` or `::1`. Start a local Redis (the command in "Redis (optional)" above) and run:

```
TEST_REDIS_URL=redis://localhost:6379 npx vitest run tests/redis
```

They write only under a key prefix of their own (`rozgar:test-<random>`) and delete exactly that prefix at the end with `SCAN` and `UNLINK`. They never use `FLUSHALL`, `FLUSHDB` or `KEYS`.

**Writing a test:** name it so a failure reads like a sentence (`PATCH /api/jobs/:id › 403 for contractor B`); assert the status and the important parts of the body, and the database afterwards where it matters; create the data the test needs inside the test; do not sleep (a token that is already expired, or fake timers, instead). A new route fails `tests/api/authorization.test.js` until it has a row in `tests/helpers/routeTable.js`, and `docs/test-matrix.md` has to be updated too (`tests/api/test-matrix.test.js` checks it).

## Where to look

| File | What it teaches |
| --- | --- |
| `src/models/*.js` | Mongoose schemas: the shape and validation of each resource |
| `src/controllers/crud.js` | The five CRUD handlers, with an allowlist of writable fields |
| `src/routes/crudRouter.js` | How HTTP verb + URL map to a handler, with per-route guards |
| `src/routes/resources.js` | Who may call each CRUD route, and which fields they may set |
| `src/middleware/auth.js` | Authentication (`requireAuth`, `optionalAuth`) and authorization (`requireRole`, `requireOwner`) |
| `src/cache/` | The Redis connection that cannot take the API down, the cache-aside service, the canonical cache key, and the model hooks that invalidate it |
| `src/middleware/rateLimiters.js` | The four rate limit policies, the Redis-backed store, and how the client address is chosen |
| `src/services/turnstile.js`, `src/middleware/requireTurnstile.js`, `src/config/turnstile.js` | Checking a captcha token with Cloudflare (fails closed, never throws, never logs the token), how the result becomes a status and `code`, and the validated settings |
| `benchmarks/` | The load test for the job list (`jobsList.js`), the Turnstile latency script (`turnstileLatency.js`) and helpers |
| `src/utils/jobQuery.js`, `src/utils/paginate.js` | How search parameters become a MongoDB filter and sort, and how pages are cut (pure functions, no database) |
| `src/models/Job.js` | The job schema and its indexes, each with a comment saying which query it serves |
| `src/scripts/` | The benchmark scripts used to measure the indexes (see its README) |
| `src/validation/` and `src/middleware/validate.js` | zod schemas and the 400 response they produce |
| `src/utils/passwords.js`, `src/utils/tokens.js` | bcrypt hashing and signed login tokens |
| `src/middleware/errorHandler.js` | How errors become 400/404/409/413/500 responses |
| `src/app.js` | `createApp(deps)`: the composition root, middleware order and where each resource is mounted |
| `src/server.js` | The only place that builds the real Redis connection, cache, rate limiters and Turnstile verifier and hands them to `createApp` |
| `tests/` and `vitest.config.js` | The integration tests, their setup and helpers (see "Tests" above) |

## Accounts and tokens

| Method + URL | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/auth/register` | `{ email, password, role, profile, turnstileToken }` | 201 + `{ token, user }` | 400 validation (with `details`), 400 `captcha_required` / `captcha_failed`, 409 email taken, 429, 503 `captcha_unavailable` |
| `POST /api/auth/login` | `{ email, password, turnstileToken }` | 200 + `{ token, user }` | 400 validation, 400 `captcha_required` / `captcha_failed`, 401 invalid email or password, 429, 503 `captcha_unavailable` |
| `GET /api/auth/me` | | 200 + `{ user, profile }` | 401 |

- `role` must be `laborer` or `contractor`. `role: "admin"` is refused (400).
- The password must be 8 to 72 bytes long (bcrypt ignores everything after 72 bytes).
- `profile` holds the laborer or contractor fields. For a laborer: `name` and a place (`districtCode`, or for old clients `currentLocation`) are required, and `age` (18 to 100), `gender`, `contact`, `aadhaar`, `education`, `skills`, `language` are optional. For a contractor: `companyName`, `businessType`, `contactDetails` (required), and optional `pan`, `jobPosting`, `districtCode`, `operationalLocation`.
- `districtCode` is an official district number from `src/data/districts.json` (490 is Pune), sent as a number. `currentLocation` and `operationalLocation` are an optional area or landmark next to it.
- `aadhaar` must be 12 digits, but **only the last 4 are stored** (`aadhaarLast4`). `pan` must look like `ABCDE1234F`.
- An unknown email and a wrong password give the same 401 message, "Invalid email or password".
- Send the token as `Authorization: Bearer $TOKEN`. It lasts `JWT_EXPIRES_IN` (1 hour by default). **401** means not logged in (no, bad or expired token); **403** means logged in but not allowed.
- There is no logout endpoint: the client discards the token, and it stays valid until it expires. There are no refresh tokens, no revocation, no password reset and no email verification.

### Turnstile on register and login

Both routes run `validate`, then the rate limiters, then `requireTurnstile(action)`, then the handler (the general `/api` limiter and the JSON parser run before the router). `requireTurnstile` takes `turnstileToken` out of the body (nothing after it, and nothing stored, ever sees it), asks `verifyTurnstile` (`src/services/turnstile.js`) to check it with Cloudflare, and answers: no token `400 captcha_required` (Cloudflare is not called); invalid, expired, reused, wrong `action` or wrong `hostname` `400 captcha_failed`; Cloudflare unreachable, slow (`TURNSTILE_TIMEOUT_MS`, 3000 by default) or answering something unexpected `503 captcha_unavailable`. It fails closed: a gate that opens when it cannot check protects nothing, and this differs from the Redis cache, which fails open because it is only an optimization. A request that fails the captcha still counts against the rate limiters, because they run first.

The token is sent with its `action` (`register` or `login`) and the API requires the same `action` back, so a token earned on one form cannot be replayed on the other. A token works once and lasts about 5 minutes. The client address is sent to Cloudflare as `remoteip`: it is the same address the rate limiter uses, so it is only as reliable as `TRUST_PROXY`. The token is never logged; only Cloudflare's documented error codes are.

Settings (see `.env.example`): `TURNSTILE_SECRET_KEY` (required; the server refuses to start without it, and in production also refuses Cloudflare's published test secrets), `TURNSTILE_ALLOWED_HOSTNAMES` (default `localhost`), `TURNSTILE_TIMEOUT_MS`, and `TURNSTILE_VERIFY_URL` (development only, to point the check at a closed port and see the 503 path; refused in production). There is no setting that turns the check off: development and tests use Cloudflare's test keys, which run the real code path with a fixed outcome. The `action` and `hostname` checks are enforced only with a real secret, because the test secrets return a dummy hostname (`example.com`) and no action. The key tables, how to create a widget and the privacy note are in the [root README](../README.md#turnstile-the-captcha-check). `node benchmarks/turnstileLatency.js` measures the added latency (real calls to Cloudflare with the test secret).

```
curl -X POST localhost:5000/api/auth/register -H "Content-Type: application/json" \
  -d '{"email":"acme@example.com","password":"correct horse","role":"contractor","profile":{"companyName":"Acme","businessType":"Construction","contactDetails":"9876543210","pan":"ABCDE1234F"},"turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}'
curl -X POST localhost:5000/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"acme@example.com","password":"correct horse","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}'
TOKEN=<the token from the response>
curl localhost:5000/api/auth/me -H "Authorization: Bearer $TOKEN"
```

### Creating an admin (local development only)

Admins cannot be created through the API. Make one by hand against your **local** development database:

1. Hash a password: `node -e "import('bcryptjs').then(({ default: b }) => console.log(b.hashSync(process.argv[1], 12)))" "choose-a-password"`
2. Open a shell on your local database, for example `docker exec -it rozgar-mongo mongosh rozgar_dev`.
3. Insert the user, pasting the hash from step 1:

```
db.users.insertOne({ email: "admin@example.com", passwordHash: "<hash>", role: "admin", createdAt: new Date(), updatedAt: new Date() })
```

Then log in with `POST /api/auth/login`. (Step 1 was run and checked. Steps 2 and 3 were not run.) Never do this against a hosted database. Admin features are not built yet; an admin can list and delete laborers and contractors and read the applications.

## Who may call what

| Route | Who may call it |
| --- | --- |
| `GET /api/jobs`, `GET /api/jobs/:id`, `GET /api/contractors/:contractorId/jobs` | anyone |
| `POST /api/jobs` | a contractor. `postedBy` is set from the login; a `postedBy` in the body is ignored |
| `PATCH /api/jobs/:id` | the contractor who posted the job |
| `DELETE /api/jobs/:id` | the contractor who posted the job, or an admin |
| `POST /api/jobs/:jobId/applications` | a laborer. `laborer` is set from the login; a `laborer` in the body is ignored |
| `GET /api/jobs/:jobId/applications` | the contractor who posted the job, or an admin |
| `GET /api/laborers/:laborerId/applications` | that laborer, or an admin |
| `PATCH /api/applications/:id` | the contractor who owns the job the application is for |
| `DELETE /api/applications/:id` | the laborer who made it (withdraw), or an admin |
| `GET /api/laborers`, `GET /api/contractors` | an admin |
| `GET /api/laborers/:id`, `GET /api/contractors/:id` | the owner, or an admin |
| `PATCH /api/laborers/:id`, `PATCH /api/contractors/:id` | the owner |
| `DELETE /api/laborers/:id`, `DELETE /api/contractors/:id` | the owner, or an admin |
| `POST /api/laborers`, `POST /api/contractors` | removed: profiles are created by register |

Anything else gets 401 (not logged in) or 403 (not allowed). A record that does not exist gets 404 (except profile routes, where a stranger gets 403 whether or not the id exists).

## Endpoints

Every write accepts only an allowlist of fields. Extra fields are ignored, and an update with no allowed field gets 400. A body over 10 KB gets 413. `$TOKEN` below is the token of a user who is allowed to make the call.

Jobs (`GET /api/jobs` shows each job with `postedBy` replaced by the contractor's `companyName`, `districtCode` and `operationalLocation` only):

| Method + URL | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/jobs` | `{ title, description, skills?, pay?, districtCode?, location? }` | 201 + job | 400, 401, 403 |
| `GET /api/jobs?...` | query parameters, below | 200 + `{ data, page, limit, total, totalPages }` | 400 bad parameter |
| `GET /api/jobs/:id` | | 200 + job (open or closed) | 400 bad id, 404 |
| `PATCH /api/jobs/:id` | any of `title, description, skills, pay, districtCode, location, status` (`open` or `closed`) | 200 + job | 400, 401, 403, 404 |
| `DELETE /api/jobs/:id` | | 204, no body | 400, 401, 403, 404 |
| `GET /api/contractors/:contractorId/jobs?...` | the same query parameters, plus `status` for the owner | 200 + `{ data, page, limit, total, totalPages }` | 400, 404 contractor |

A job's `skills` is a list of strings (`["welding", "steel fixing"]`, at most 15, each at most 40 characters; the server lowercases and de-duplicates them), and `pay` is `{ "min": 500, "max": 800, "period": "day" }` with numbers (`period` is `day` or `month`, `max` at least `min`). `districtCode` says where the job is; it is optional for now so that old clients keep working ([054](../docs/design/decisions/054-expand-then-contract-for-shared-fields.md)), and a job without one is not returned by a district search. `location` is an optional area or landmark. The server also sets `locationKey` (a trimmed lowercase copy of `location`, used only by the old `?location=` filter, and kept in step when the location is changed).

### Searching: `GET /api/jobs`

Public, no login. Returns open jobs only.

| Parameter | Rule |
| --- | --- |
| `q` | Keyword, up to 100 characters. A text index over title, description and skills (title weighs most). Several words match jobs with any of them; `"arc welding"` in quotes is a phrase; `welder -arc` excludes a word. Whole words only, after English stemming: "plumbers" finds "plumber", but "plumb" does not find "plumber" |
| `district` | An official district code from `src/data/districts.json`, for example `490`. Any other value is a 400 |
| `nearby` | `true` or `false`. `true` also includes the districts near `district`: the filter becomes a list of codes worked out in advance, not a distance calculation. Needs `district` |
| `location` | The old text filter, kept for old links: an exact match on the normalized location. A text such as `.*` is just text |
| `skill` | One skill, or repeated (`skill=a&skill=b`) for jobs that need all of them. At most 5 |
| `minPay`, `maxPay` | Numbers from 0. A job matches if its pay range overlaps the one you give (see the root README). Both need `period` |
| `period` | `day` or `month` |
| `sort` | `newest`, `relevance` (needs `q`), `payHigh` (needs `period`). Default: `newest`, or best match when `q` is given |
| `page`, `limit` | `page` from 1 (up to 1,000,000), `limit` 1 to 50, default 20 |

Every sort ends with `_id`, so jobs that share a `createdAt` keep a fixed order from page to page. A page past the last returns 200 with `data: []` and the real `total`. Invalid input returns 400 with `details`; for example `limit=1000`, `page=0`, `sort=relevance` without `q`, `minPay` without `period`, `nearby` without `district`, or more than 5 skills. `status` is ignored on this public route.

`GET /api/contractors/:contractorId/jobs` takes the same parameters. Anyone gets that contractor's open jobs. If the caller is logged in as that contractor, `status=open|closed|all` is honoured (default `open`); for anyone else it is ignored. A bad or expired token on this route is treated as no token, not as a 401.

```
curl -X POST localhost:5000/api/jobs -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{"title":"Welder","description":"Weld steel frames","districtCode":490,"location":"Hinjewadi","skills":["welding","steel fixing"],"pay":{"min":600,"max":900,"period":"day"}}'
curl "localhost:5000/api/jobs"
curl "localhost:5000/api/jobs?district=490&nearby=true"
curl "localhost:5000/api/jobs?q=welder&district=490&sort=relevance"
curl "localhost:5000/api/jobs?skill=welding&skill=steel%20fixing&minPay=600&period=day&page=2&limit=10"
curl "localhost:5000/api/jobs?sort=payHigh&period=month"
curl localhost:5000/api/jobs/<jobId>
curl -X PATCH localhost:5000/api/jobs/<jobId> -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" -d '{"status":"closed"}'
curl -X DELETE localhost:5000/api/jobs/<jobId> -H "Authorization: Bearer $TOKEN"
curl "localhost:5000/api/contractors/<contractorProfileId>/jobs?status=all&page=1&limit=10" -H "Authorization: Bearer $TOKEN"
```

### Indexes

The Job model declares seven indexes (see `src/models/Job.js`): `postedBy`; a weighted text index; `{status, districtCode, createdAt, _id}`; `{status, locationKey, createdAt, _id}` (only for the old `?location=`, to be removed); `{status, skills, createdAt, _id}`; `{status, createdAt, _id}` for the unfiltered list; and `{status, pay.period, pay.max, createdAt, _id}` for sorting by pay. Each is justified by a measurement in [docs/metrics.md](../docs/metrics.md). Mongoose builds them at startup (`autoIndex`); set `MONGOOSE_AUTO_INDEX=false` to turn that off, as production deployments usually do before building indexes in a controlled step. The benchmark scripts are in `src/scripts/` (see its README).

Applications. A laborer can apply to a job only once, because of a unique index on `(laborer, job)`; the second attempt gets a 409.

| Method + URL | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/jobs/:jobId/applications` | `{ message? }` | 201 + application | 400 bad id, validation or closed job, 401, 403, 404 job, 409 already applied |
| `GET /api/jobs/:jobId/applications` | | 200 + applications, each with `laborer` (name, skills, district code, current location) | 400, 401, 403, 404 job |
| `GET /api/laborers/:laborerId/applications` | | 200 + applications, each with `job` (title, district code, location, status) and its company name | 400, 401, 403, 404 laborer |
| `PATCH /api/applications/:id` | `{ status }` | 200 + updated application | 400 if status is not `accepted` or `rejected`, 401, 403, 404 |
| `DELETE /api/applications/:id` | | 204, no body | 400, 401, 403, 404 |

```
curl -X POST localhost:5000/api/jobs/<jobId>/applications -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{"message":"I have 5 years of experience"}'
curl localhost:5000/api/jobs/<jobId>/applications -H "Authorization: Bearer $TOKEN"
curl localhost:5000/api/laborers/<laborerProfileId>/applications -H "Authorization: Bearer $TOKEN"
curl -X PATCH localhost:5000/api/applications/<applicationId> -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" -d '{"status":"accepted"}'
curl -X DELETE localhost:5000/api/applications/<applicationId> -H "Authorization: Bearer $TOKEN"
```

Profiles (`laborers` and `contractors` work the same way). The id is the profile id from `GET /api/auth/me`. A contractor's `pan` is never returned here; the owner sees it in `/api/auth/me`.

| Method + URL | Body | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/laborers` | | 200 + array (admin) | 401, 403 |
| `GET /api/laborers/:id` | | 200 + profile | 400, 401, 403, 404 |
| `PATCH /api/laborers/:id` | any of `name, age, gender, contact, aadhaar, education, skills, districtCode, currentLocation, language` | 200 + profile | 400, 401, 403, 404 |
| `DELETE /api/laborers/:id` | | 204, no body | 400, 401, 403, 404 |

```
curl localhost:5000/api/laborers/<laborerProfileId> -H "Authorization: Bearer $TOKEN"
curl -X PATCH localhost:5000/api/laborers/<laborerProfileId> -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" -d '{"skills":"masonry"}'
curl -X DELETE localhost:5000/api/laborers/<laborerProfileId> -H "Authorization: Bearer $TOKEN"
curl localhost:5000/api/health
```

Deleting a job also deletes its applications. Deleting a contractor deletes their jobs, those applications and their login. Deleting a laborer deletes their login (not yet their applications). These cascades are not transactional (see `docs/design/decisions/`).

### Caching and rate limits

**The job-list cache.** `GET /api/jobs` (the public list, the same answer for everyone) is cached in Redis when `REDIS_URL` is set. It is cache-aside: look in Redis, and on a miss query MongoDB, store the result for `CACHE_TTL_SECONDS` (default 60, with a random plus or minus 10% so entries do not all expire at once) and return it. The key is `rozgar:jobs:list:v<version>:<sha1 of the canonical search>`: built from the validated, normalized parameters (defaults filled in, unknown parameters dropped, text normalized), so `?page=1&limit=20` and `?limit=20` share one entry and junk parameters cannot fill the cache. A job write, or a change to a contractor's name or location, increases the number in `rozgar:jobs:version` (from the model hooks), which makes every older key unreachable at once; they then expire by TTL. Concurrent misses for one key share one MongoDB query inside the process. A response over 256 KB is not stored.

The response has an `X-Cache` header: `HIT`, `MISS` or `BYPASS` (Redis off or unreachable). It is only on this endpoint. The owner's list (`/api/contractors/:id/jobs`), `GET /api/jobs/:id` and the auth routes are not cached. The user lookup in the auth middleware is deliberately not cached: it exists so a deleted user or a changed role takes effect at once. `Cache-Control` (browser and CDN caching) is a separate layer and is not used.

Redis is never required. Each cache call has a 100 ms timeout and the client's offline queue is off, so when Redis is down the API serves from MongoDB with no extra delay and logs at most one warning per 30 seconds.

**Rate limits.** Starting values (design choices, not measurements), each set by an environment variable:

| Scope | Limit | Counted per | Variables |
| --- | --- | --- | --- |
| All `/api` routes | 300 per minute | client IP | `RATE_LIMIT_API_MAX`, `RATE_LIMIT_API_WINDOW_SECONDS` |
| `POST /api/auth/login`, every attempt | 20 per 15 minutes | client IP | `RATE_LIMIT_LOGIN_IP_MAX`, `RATE_LIMIT_LOGIN_IP_WINDOW_SECONDS` |
| `POST /api/auth/login`, failed attempts only | 5 per 15 minutes | client IP and email | `RATE_LIMIT_LOGIN_FAILED_MAX`, `RATE_LIMIT_LOGIN_FAILED_WINDOW_SECONDS` |
| `POST /api/auth/register` | 5 per hour | client IP | `RATE_LIMIT_REGISTER_MAX`, `RATE_LIMIT_REGISTER_WINDOW_SECONDS` |

A request over the limit gets **429** with `{ "error": "...", "retryAfter": <seconds> }`, a `Retry-After` header, and the `RateLimit` and `RateLimit-Policy` headers. The limiter is a fixed window: the count starts at the first request and resets when the window ends, so a client can send a full quota at the end of one window and another at the start of the next. There is no lockout by email alone, because that would let anyone lock any user out; the failed-login limit is per IP and email. Failed logins only count: a successful login does not use up the allowance. A bad value in these variables stops the API at start-up with a message that names the variable.

`TRUST_PROXY` is the number of reverse proxies in front of the API (empty by default, meaning none). It decides what the limiter takes as the client's address: too low and everyone behind a proxy shares one limit; too high and a client can fake `X-Forwarded-For` to dodge it. Phase 8 must set it correctly for the host. IPv6 addresses are grouped by their /56 subnet, so rotating addresses inside one range does not help. Counters are stored in Redis under `rozgar:rl:*` (the email in the failed-login key is hashed). Without Redis each process counts for itself and a restart resets it; with Redis configured but down, the limits are skipped.

The benchmark (`node benchmarks/jobsList.js`, see its header) starts its own API with the limits raised through these variables and measures the cache; results are in [docs/metrics.md](../docs/metrics.md).

## Old development data

Documents created before Phase 3 do not fit the new rules: laborers have an `aadhaar` field instead of `aadhaarLast4`, and profiles have no login. Jobs created before Phase 4 have `skills` as text and `payScale` instead of `pay`, so they will not validate or match the filters. Delete old jobs through the app (`DELETE /api/jobs/:id` as the contractor who posted them, or as an admin), or start a fresh local development database.

## Not done yet (good next exercises)

- A cache for other read-heavy lists, and a combined (per account) limit that does not allow lockout by a stranger
- Deleting a laborer also deleting their applications
- Pagination and search on the laborer, contractor and application lists (only the job lists are paginated)
- Prefix and typo-tolerant search (the text index matches whole words after stemming)
- Cursor pagination, if deep pages ever matter
- Refresh tokens and token revocation, password reset, email verification
