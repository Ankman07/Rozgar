# Metrics

Numbers counted from the code, not estimated. Each section says how it was counted so it can be repeated.

## Phase 2

| Metric | Count |
| --- | --- |
| Mongoose models | 4 |
| Resources (REST collections) | 4 |
| Unique REST endpoints (method + path, including `/api/health`) | 22 |

**Models:** `grep -rn "mongoose.model(" backend/src/models` finds one per file: Application, Contractor, Job, Laborer.

**Resources:** the four models above are each exposed as a collection: `laborers`, `contractors`, `jobs`, `applications`. `/api/health` is not a resource.

**Endpoints:** counted by reading every route registration (`grep -rnE "^\s*(app|router|applicationRouter)\.(get|post|patch|put|delete)\(" backend/src`) and expanding the generic router. `crudRouter` registers 5 routes and is mounted 3 times (laborers, contractors, jobs), which gives 15. The other 7 are registered directly: health, jobs of a contractor, and the 5 application routes.

```
GET    /api/health
GET    /api/laborers
GET    /api/laborers/:id
POST   /api/laborers
PATCH  /api/laborers/:id
DELETE /api/laborers/:id
GET    /api/contractors
GET    /api/contractors/:id
POST   /api/contractors
PATCH  /api/contractors/:id
DELETE /api/contractors/:id
GET    /api/contractors/:contractorId/jobs
GET    /api/jobs
GET    /api/jobs/:id
POST   /api/jobs
PATCH  /api/jobs/:id
DELETE /api/jobs/:id
POST   /api/jobs/:jobId/applications
GET    /api/jobs/:jobId/applications
GET    /api/laborers/:laborerId/applications
PATCH  /api/applications/:id
DELETE /api/applications/:id
```

Not measured: response times, query counts per request, or load capacity. None of these have been benchmarked.

## Phase 3

| Metric | Count |
| --- | --- |
| Endpoints that need a login (protected) | 17 |
| Endpoints anyone can call (public) | 6 |
| Endpoints in total | 23 |
| User roles | 3 (laborer, contractor, admin) |
| Mongoose models | 5 |
| Validation schemas (one per request body) | 8 |
| Unit tests | 48 |

**Protected and public endpoints:** counted from `routes/resources.js`, `routes/applicationRouter.js`, `routes/authRouter.js` and `app.js`: a route is protected if its guard list starts with `requireAuth`. Then checked against the running API: sending each of the 23 routes with no token gave 401 for exactly the 17 protected ones, and a non-401 answer (200, 400 or 404) for the 6 public ones.

Public (6): `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/jobs`, `GET /api/jobs/:id`, `GET /api/contractors/:contractorId/jobs`.

Protected (17): `GET /api/auth/me`; `GET`, `PATCH`, `DELETE /api/laborers/:id` and `GET /api/laborers`; the same four for contractors; `POST`, `PATCH`, `DELETE /api/jobs` (create, update and delete); and the five application routes.

The total is 22 (Phase 2) minus 2 removed (`POST /api/laborers` and `POST /api/contractors`) plus 3 added (register, login, me).

**Roles:** the values in `enum` for `role` in `backend/src/models/User.js`.

**Models:** `grep -rn "mongoose.model(" backend/src/models` finds one per file: Application, Contractor, Job, Laborer, User.

**Validation schemas:** `grep -c "^export const [a-zA-Z]*Schema = " backend/src/validation/schemas.js` gives 8: register, login, job create, job update, application create, application status, laborer update, contractor update. The shared field rules in `fields.js` (Aadhaar, PAN, password, email) are not counted.

**Unit tests:** `cd backend && npm test` reports `# tests 48`: 13 for the destructive-script guard, 20 for validation, 8 for tokens and passwords, 7 for `pickWritable`. None of them use a database.

Not measured: test coverage, and whether the authorization rules hold under concurrent requests. The authorization rules were checked by hand, not by automated tests.

## Phase 4

Search, filters, sorting and pagination on a seeded dataset, measured with `explain("executionStats")`. **These numbers come from one local machine and will differ elsewhere.** Times are the median of 5 runs; the first run is not discarded, so a cold cache can lift a number slightly. Millisecond figures are whole numbers because that is the resolution `explain` reports.

### Setup

| | |
| --- | --- |
| CPU | AMD Ryzen 7 7840HS, 8 cores, 16 threads |
| RAM | 15.3 GB (7.9 GB available to Docker containers) |
| OS | Windows 11 Home 10.0.26300 |
| MongoDB | 7.0.45, the `mongo:7` image in Docker Desktop (the driver talks to it over localhost) |
| Node | 22.15.1 |
| Database | `rozgar_bench_dev`, local only |
| Seed | 200 contractors and 100,000 jobs (90,068 open, 9,932 closed), inserted in 20.6 s by `seedJobs.js`; collection data size 47.4 MB |
| Job posting times | rounded to the hour over the last 180 days, so many jobs share a `createdAt` |

Procedure, in order: seed; run `explainJobs.js` with only the `_id` index (baseline); temporary-index experiments with `hint()`; build the indexes with `createJobIndexes.js`; run `explainJobs.js` again. The seed was run once. Mongoose `autoIndex` was off for every step, so no index existed unless the benchmark built it.

### Before and after

The same queries, built by the same `buildJobQuery` the API uses, 20 results per page. "Before" has no index except `_id`. Every "before" query is a full collection scan (`COLLSCAN`) with an in-memory `SORT`.

| query | before: plan | before: docs examined | before: median ms | after: plan (index) | after: docs examined | after: median ms |
| --- | --- | --- | --- | --- | --- | --- |
| location only | SORT > COLLSCAN | 100000 | 64 | LIMIT > FETCH > IXSCAN (jobs_status_location_created) | 20 | 1 |
| skill only | SORT > COLLSCAN | 100000 | 69 | LIMIT > FETCH > IXSCAN (jobs_status_skills_created) | 20 | 0 |
| location + skill | SORT > COLLSCAN | 100000 | 54 | LIMIT > FETCH > IXSCAN (jobs_status_location_created) | 358 | 6 |
| keyword only | MongoDB refused: text index required | - | - | PROJECTION_DEFAULT > SORT > FETCH > TEXT_MATCH > TEXT_OR > IXSCAN (jobs_text) | 4826 | 17 |
| keyword + location | MongoDB refused: text index required | - | - | PROJECTION_DEFAULT > SORT > FETCH > TEXT_MATCH > TEXT_OR > IXSCAN (jobs_text) | 4826 | 13 |
| pay range (day, 600 to 900) | SORT > COLLSCAN | 100000 | 95 | LIMIT > FETCH > IXSCAN (jobs_status_created) | 63 | 1 |
| pay range, rare (day, 1700 to 1800) | SORT > COLLSCAN | 100000 | 80 | LIMIT > FETCH > IXSCAN (jobs_status_created) | 1266 | 17 |
| sort by highest pay (day) | SORT > COLLSCAN | 100000 | 110 | LIMIT > FETCH > IXSCAN (jobs_status_period_pay) | 20 | 0 |
| default list, page 1 | SORT > COLLSCAN | 100000 | 95 | LIMIT > FETCH > IXSCAN (jobs_status_created) | 20 | 0 |
| default list, page 500 | SKIP > SORT > COLLSCAN | 100000 | 134 | LIMIT > FETCH > SKIP > IXSCAN (jobs_status_created) | 20 | 62 |
| default list, page 2000 | SKIP > SORT > COLLSCAN | 100000 | 246 | LIMIT > FETCH > SKIP > IXSCAN (jobs_status_created) | 20 | 176 |
| what not to do: case-insensitive regex on location | SORT > COLLSCAN | 100000 | 91 | LIMIT > FETCH > IXSCAN (jobs_status_created) | 643 | 9 |
| what not to do, worst case: a regex that matches nothing | not measured | - | - | LIMIT > FETCH > IXSCAN (jobs_status_created) | 90068 | 621 |

Reading it honestly:

- **Keyword search has an in-memory `SORT` even with the index.** Results are ranked by `textScore`, and a text index cannot return them pre-sorted. It examined 4,826 documents for "plumber" (2,413 index keys) and took 17 ms, which is fine here but grows with the number of matching documents.
- **The regex row is misleading on its own.** It is fast (643 documents, 9 ms) only because the planner walks the newest jobs through `jobs_status_created` and stops after 20 matches, and about 1 job in 30 is in Pune. The worst case, a regex that matches nothing, examined all 90,068 open jobs and took 621 ms. The "before" for that row was not measured, because the row was added after the baseline.
- **Deep pages are still slower, not constant.** With the index, page 2000 examined 40,000 index keys (it walks past the skipped entries) and took 176 ms, against 0 ms for page 1.
- **"Sort by highest pay" got slower when the first set of indexes was added.** With the three planned indexes plus the default-sort index, it took 538 ms (an in-memory sort of 90,068 documents; a second run gave 524 ms), against 110 ms with no index. The fifth index fixed it (0 ms). So an index set can make some queries worse, and only `explain` shows which.

### Why these indexes, and what was rejected

Temporary indexes, used with `hint()` and dropped afterwards. These ran against the collection before the final indexes were built, so only `_id` and the temporary indexes existed.

| experiment | plan | keys examined | docs examined | in-memory SORT | median ms |
| --- | --- | --- | --- | --- | --- |
| location + newest, index `{status, locationKey, createdAt}` | SORT > FETCH > IXSCAN | 2974 | 2974 | yes | 12 |
| location + newest, index `{status, locationKey, createdAt, _id}` | LIMIT > FETCH > IXSCAN | 20 | 20 | no | 0 |
| location + newest, wrong order `{createdAt, status, locationKey}` | SORT > FETCH > IXSCAN | 100000 | 100000 | yes | 312 |
| location + newest, `{status, locationKey}` (no sort field) | SORT > FETCH > IXSCAN | 2974 | 2974 | yes | 9 |
| skill + newest, index `{status, skills, createdAt}` | SORT > FETCH > IXSCAN | 3840 | 3840 | yes | 14 |
| skill + newest, index `{status, skills, createdAt, _id}` | LIMIT > FETCH > IXSCAN | 20 | 20 | no | 0 |
| default list page 1, index `{status, createdAt, _id}` | LIMIT > FETCH > IXSCAN | 20 | 20 | no | 0 |
| default list page 500, same index | LIMIT > FETCH > SKIP > IXSCAN | 10000 | 20 | no | 5 |
| default list page 2000, same index | LIMIT > FETCH > SKIP > IXSCAN | 40000 | 20 | no | 20 |
| pay wide (day, 600 to 900), `{status, pay.period, pay.max}` | SORT > FETCH > IXSCAN | 58901 | 58901 | yes | 152 |
| pay wide, `{status, pay.period, createdAt, pay.max}` | SORT > FETCH > IXSCAN | 59799 | 58901 | yes | 221 |
| pay wide, planner's choice with the default-sort index present | LIMIT > FETCH > IXSCAN (`tmp_default_id`) | 63 | 63 | no | 2 |
| pay narrow (day, 1300 to 1500), `{status, pay.period, pay.max}` | SORT > FETCH > IXSCAN | 21339 | 21339 | yes | 69 |
| pay narrow, `{status, pay.period, createdAt, pay.max}` | SORT > FETCH > IXSCAN | 25659 | 21339 | yes | 97 |
| pay narrow, planner's choice with the default-sort index present | LIMIT > FETCH > IXSCAN (`tmp_default_id`) | 144 | 144 | no | 6 |
| sort by highest pay, index `{status, pay.period, pay.max desc, createdAt, _id}` | LIMIT > FETCH > IXSCAN | 20 | 20 | no | 0 |

What the evidence decided:

- **Every compound index ends in `_id`.** The API sorts by `createdAt` and then `_id`. The planned `{status, locationKey, createdAt}` index still needed an in-memory sort (2,974 keys, 12 ms), and adding `_id: -1` removed it (20 keys, 0 ms). The same held for skills.
- **A wrong field order was worse than no index.** The index with the sort field first examined all 100,000 keys and took 312 ms, against about 64 ms for a full scan with no index.
- **A fourth index, for the unfiltered list, was not in the plan but was justified.** It is the most-read query (95 ms before, under 1 ms after), and the planner also uses it for pay-range filters.
- **No pay-range index.** The two designs I tried examined 21,339 to 59,799 index keys (and 21,339 to 58,901 documents) with an in-memory sort and were slower (69 to 221 ms) than the planner's own choice of the default-sort index (63 to 144 documents, 2 to 6 ms). The rare pay filter (1700 to 1800) examined 1,266 documents (17 ms) the same way. A very rare filter was not tested beyond that, and would walk further before finding a page of matches.
- **A fifth index, for sorting by pay, was justified:** 524 to 538 ms before, 0 ms after.

### Text index language

A sample of the first 5,000 jobs was copied into two scratch collections (`jobs_lang_english` and `jobs_lang_none`, left in `rozgar_bench_dev`), each with the same weighted text index but a different `default_language`. Matching jobs per search term:

| term | english | none |
| --- | --- | --- |
| plumber | 125 | 125 |
| plumbers | 125 | 0 |
| plumbing | 248 | 248 |
| plumb | 248 | 0 |
| welder | 123 | 123 |
| welding | 550 | 550 |
| weld | 550 | 0 |
| mistri | 152 | 152 |
| mazdoor | 152 | 152 |
| mistris | 152 | 0 |
| kaam | 152 | 152 |
| tankhwah | 168 | 168 |

`english` stemming matches word forms ("plumbers" finds the "plumber" jobs, "weld" finds "welding"), which `none` does not. The Hindi words in Latin letters behave identically in both, except for an invented plural. In `english`, "plumb" returned the same 248 as "plumbing" and not 248 plus the 125 "plumber" jobs, so "plumb" does not find "plumber" (they stem differently). I chose `english`.

### Index cost

Built by `createJobIndexes.js` on the 100,000 jobs:

| index | build time | size |
| --- | --- | --- |
| `postedBy_1` | 282 ms | 0.77 MB |
| `jobs_text` | 5794 ms | 21.47 MB |
| `jobs_status_location_created` | 308 ms | 2.57 MB |
| `jobs_status_skills_created` | 650 ms | 6.26 MB |
| `jobs_status_created` | 289 ms | 1.79 MB |
| `jobs_status_period_pay` | 545 ms | 2.63 MB |
| `_id_` (always there) | | 1.02 MB |

Total index size 36.5 MB against 47.4 MB of data. The text index is the largest and slowest to build. Every one of these indexes also has to be updated on every job insert, update and delete; the write cost was not measured.

### The cost of `total`

`countDocuments(filter)` runs on every list request to produce `total` and `totalPages`. Median client time (5 runs):

| count | before: ms | after: ms |
| --- | --- | --- |
| open jobs, no filter (total 90,068) | 64.4 | 40 |
| location only (2,974) | 58.4 | 3.1 |
| skill only (3,840) | 71.6 | 3.8 |
| keyword only (2,162) | refused | 12.6 |
| keyword + location (67) | refused | 14.2 |
| case-insensitive regex on location (2,974), what not to do | not measured | 341.2 |

For the unfiltered list the count (40 ms) is far more than the page itself (0 ms). For filtered lists it is small. Dropping `total` for a `hasNext` flag would remove that cost, but at this size it is 40 ms on one query.

### Deep pages and the query planner

Page 2000 of the default list, same index and the same 40,000 keys examined:

| | median ms (server) |
| --- | --- |
| as the API runs it (no hint) | 176 (a later check with `allPlansExecution` gave 182 to 191) |
| with `hint("jobs_status_created")` | 24 (a later check gave 23 to 26) |

With `allPlansExecution`, the unhinted query trialled 4 candidate plans (3 rejected) on every run, and the hinted one trialled none. Actual queries timed from the client showed the same gap (195.6 ms against 25.9 ms), so it is not only an `explain` artifact. I did not find out why the plan was not reused from the plan cache.

### Counts

| | |
| --- | --- |
| Query parameters on `GET /api/jobs` | 9 (`q`, `location`, `skill`, `minPay`, `maxPay`, `period`, `sort`, `page`, `limit`) |
| Searchable fields (the text index) | 3 (`title`, `description`, `skills`) |
| Filterable fields | 4 for everyone (`locationKey` from `location`, `skills`, pay range from `pay.min` and `pay.max`, `pay.period`), plus `status` for the owner |
| Indexes declared in the Job model | 6 (7 in the collection with `_id`) |
| Seeded records | 200 contractors, 100,000 jobs (plus 2 x 5,000 copied jobs in the language scratch collections) |

**How counted:** the parameters from `backend/src/validation/querySchemas.js`; the indexes from `Job.schema.indexes()` and `db.jobs.getIndexes()` after `createJobIndexes.js`; the seeded records from the output of `seedJobs.js`.

Not measured: write cost of the indexes, behaviour with several users at once, a cold cache, or any other machine. Not found out: why the planner repeats plan selection for deep pages.
