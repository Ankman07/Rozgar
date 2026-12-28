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

## Phase 5

Caching the public job list and rate limiting, measured with `backend/benchmarks/jobsList.js` and autocannon. **These numbers come from one local machine and will differ elsewhere.** Every figure below is a median of 3 runs, taken from the console output of one full run of the script (see "What was not saved").

### Setup

| | |
| --- | --- |
| CPU | AMD Ryzen 7 7840HS, 8 cores, 16 threads |
| RAM | 15.3 GB |
| OS | Windows 11 Home 10.0.26300 |
| Node | 22.15.1 |
| MongoDB | 7.0.45 in Docker Desktop, database `rozgar_bench_dev` (200 contractors, 100,000 jobs from Phase 4) with the Phase 4 indexes built |
| Redis | 7.4.12 in Docker Desktop (container `rozgar-redis`) |
| Load | autocannon 9, 50 connections, 30 s per run, a separate 5 s warm-up before each run (not measured), 3 runs per scenario, median reported |
| API | one Node process started by the script for each scenario, rate limits raised so they do not interfere, `CACHE_TTL_SECONDS=60`, Mongoose `autoIndex` off |
| Query mix | 40 different searches, drawn with a skewed (Zipf-like) distribution from a seeded generator: the most popular search is 23.4% of requests and the top 5 are 53.4%. The mix is invented, not taken from real traffic |

Scenarios: **A** no Redis (the API started without `REDIS_URL`); **B** cache on, warm (each run starts from an empty cache and a 5 s warm-up fills it); **C** cache on while one job is patched through the API once per second; **D** cache on, and Redis stopped 10 s into the 30 s run (restarted after the run).

Percentiles are computed from every individual response time, not taken from autocannon's summary (it reports p97.5 and p99, not p95).

### Results

| scenario | req/s | p50 ms | p95 ms | p99 ms | errors | 5xx | hit ratio | responses with no cache |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A: no cache | 563 | 88.5 | 142.2 | 224.4 | 0 | 0 | n/a | 100% |
| B: cache on, warm | 1488 | 33.0 | 42.6 | 51.3 | 0 | 0 | 100.0% | 0% |
| C: cache on, one write per second | 1202 | 35.7 | 88.9 | 151.6 | 0 | 0 | 92.8% | 0% |
| D: Redis stopped 10 s in | 890 | 36.6 | 117.3 | 165.5 | 0 | 0 | 100% of the responses that had a cache (see below) | 42.0% |

The three runs behind each row (req/s): A 527, 563, 569; B 1457, 1488, 1519; C 1202, 1176, 1205; D 890, 880, 916. The max latency was not recorded in the console output, so it is not reported here.

What the numbers show:
- **The cache helped.** With the cache warm, throughput was 2.6 times that of no cache (1488 against 563 req/s), p50 fell from 88.5 to 33.0 ms and p99 from 224.4 to 51.3 ms.
- **Writes cost some of it.** With one write per second the hit ratio was 92.8% and p95 was 88.9 ms, twice B's 42.6 ms, because every write empties the whole list cache (decision 022) and the next requests for each popular search are misses again. It was still better than no cache on every row (1202 against 563 req/s, p99 151.6 against 224.4 ms). One write per second is an arbitrary choice; I did not try other rates.
- **Redis stopping did not break the API.** In D no request failed (0 errors, 0 server errors) and 42.0% of responses were `BYPASS` answers served from MongoDB. D's p95 and p99 (117.3 and 165.5 ms) are worse than B's and better than A's, as expected from a run that is part cache and part no cache. The "hit ratio" in D counts only responses that had a cache, so it is not a useful figure there. I did not measure the time to the first bypass response, or how long the API took to use Redis again after the restart.
- **Warm latency is not the cache's speed.** With 50 connections at about 1,500 req/s, the single Node process and autocannon share one machine, so the p50 of 33 ms includes queueing for CPU. A single warm request on its own took 4.6 to 6.7 ms (table below). I did not find out how much of the 33 ms is the API process and how much is the load generator.

### Each query shape alone

For each of the 40 searches: bump the version, make one request (a miss, so MongoDB answers), make the same request again (a hit). Repeated 5 times, median. The script counts how many first requests were a `MISS` and how many second requests were a `HIT`, but that count is in the `results.json` that was not written (see "What was not saved"), so I cannot state it for this run. The timings look consistent with misses and hits (cold 11.5 to 254.8 ms, warm 4.6 to 6.7 ms), which is not proof.

| shape (after `/api/jobs`) | cold ms (miss) | warm ms (hit) | saved ms |
| --- | --- | --- | --- |
| `(no parameters)` | 58.0 | 6.7 | 51.3 |
| `?q=plumber` | 25.5 | 5.0 | 20.5 |
| `?q=welder` | 24.4 | 4.9 | 19.5 |
| `?location=pune` | 12.7 | 5.1 | 7.6 |
| `?location=mumbai` | 14.0 | 5.5 | 8.5 |
| `?skill=welding` | 12.0 | 5.1 | 6.9 |
| `?q=electrician` | 26.7 | 5.1 | 21.6 |
| `?location=delhi` | 12.1 | 4.8 | 7.3 |
| `?q=welder&location=pune` | 23.2 | 4.9 | 18.3 |
| `?q=mason` | 23.2 | 4.9 | 18.3 |
| `?skill=masonry` | 13.2 | 5.1 | 8.1 |
| `?location=nagpur` | 13.3 | 4.8 | 8.5 |
| `?q=carpenter` | 34.7 | 5.6 | 29.1 |
| `?page=2` | 50.8 | 5.5 | 45.3 |
| `?q=driver` | 23.3 | 5.5 | 17.8 |
| `?location=chennai` | 12.9 | 5.1 | 7.8 |
| `?skill=plumbing` | 12.0 | 5.0 | 7.0 |
| `?q=plumber&location=mumbai` | 21.5 | 4.7 | 16.8 |
| `?period=day&minPay=600` | 36.4 | 5.2 | 31.2 |
| `?q=painter` | 24.0 | 5.3 | 18.7 |
| `?location=kolkata` | 11.5 | 4.6 | 6.9 |
| `?q=cook` | 49.0 | 4.6 | 44.4 |
| `?location=delhi&skill=welding` | 20.4 | 4.7 | 15.7 |
| `?skill=carpentry` | 13.0 | 5.6 | 7.4 |
| `?period=month&minPay=15000` | 19.9 | 5.5 | 14.4 |
| `?q=arc+welder` | 51.7 | 5.1 | 46.6 |
| `?location=jaipur` | 11.5 | 4.9 | 6.6 |
| `?period=day&sort=payHigh` | 35.3 | 5.0 | 30.3 |
| `?q=welding` | 66.0 | 5.0 | 61.0 |
| `?location=surat` | 12.8 | 5.5 | 7.3 |
| `?skill=cooking` | 11.7 | 5.1 | 6.6 |
| `?q=driver&period=day&minPay=700` | 24.6 | 4.6 | 20.0 |
| `?skill=welding&skill=masonry` | 22.5 | 4.7 | 17.8 |
| `?period=day&minPay=900&maxPay=1200` | 150.4 | 4.8 | 145.6 |
| `?q=cook&location=nagpur&limit=10` | 43.2 | 5.1 | 38.1 |
| `?period=month&sort=payHigh` | 21.0 | 5.6 | 15.4 |
| `?period=month&maxPay=20000` | 254.8 | 5.0 | 249.8 |
| `?page=50` | 50.2 | 5.0 | 45.2 |
| `?page=200` | 51.2 | 4.6 | 46.6 |
| `?page=500` | 46.8 | 4.8 | 42.0 |

Saved per request: from 6.6 ms to 249.8 ms, median 18.3 ms. Warm requests all took 4.6 to 6.7 ms.
- **Some shapes gained little.** 13 searches (a single city, or a single skill) cost 11.5 to 14.0 ms cold against 4.6 to 5.6 ms warm, so the cache saved 6.6 to 8.5 ms each. My reading, not tested: the Phase 4 indexes already make those queries cheap, and the warm path is not free (a version lookup, the cache lookup, and sending the stored answer). For these shapes the cache is a small gain per request. The larger difference between A and B probably also comes from load (fewer queries reaching MongoDB while 50 connections compete), but I did not measure MongoDB's side.
- **Some shapes gained a lot.** Pay range searches with a maximum (`period=month&maxPay=20000` 254.8 ms, `period=day&minPay=900&maxPay=1200` 150.4 ms), `q=welding` (66.0 ms) and the unfiltered list (58.0 ms) were the slowest cold.
- No shape was slower with the cache. A miss also pays for the cache lookup and the store; I did not measure that overhead separately, and it is inside the cold numbers above.

### Login burst, default limits

Reported on its own; it is not part of the latency table. One API process with the default limits (5 failed logins per address and email per 15 minutes), 7 wrong-password attempts in a row for one email:

| attempt | status |
| --- | --- |
| 1 to 5 | 401 |
| 6 and 7 | 429, `Retry-After: 898` (seconds), message "Too many failed login attempts for this account from this address. Try again later." |

The retry value is 898 rather than 900 because about 2 s of the 15-minute window had passed. The limit values are design choices (decision 025), not measurements.

### What was not saved, and one mistake

- The login burst step failed in the full run, so the script stopped before it wrote `results.json`. The tables above come from the console output of that run, which was saved, and the medians were computed by hand from the three printed runs. The max latency, the per-shape hit/miss counts and the raw numbers are therefore not in a JSON file.
- The cause I believe, but did not prove directly: rate limit counters live in Redis and outlast the API process, and the earlier shape step had sent about 400 requests from this address, which counted against the burst server's default 300 per 60 s, so its readiness check saw 429 answers with no `X-Cache` header and gave up after 30 s. The burst step now waits 61 s first. I re-ran only the login burst after that change (`--scenarios none --no-shapes`) and it worked, which fits this explanation but does not prove it. The A to D and per-shape numbers were not re-run.

### Limits of this measurement

- The load generator, the API, MongoDB and Redis share one machine and compete for CPU. Redis and MongoDB run in Docker Desktop, and the API in Node on the host, which adds network overhead that a deployed setup would differ in.
- autocannon sends the next request as soon as an answer returns (a closed loop), which hides queueing delay that real arriving traffic would show.
- The 40-search mix and its skew are invented. A flatter mix would give a lower hit ratio; a more skewed one a higher one. I did not test other mixes, or other TTLs.
- One API process was used. Several instances would each have their own single-flight and their own connection to Redis, which I did not measure.
- Scenario C used one write per second; D stopped Redis once at 10 s. Other write rates and outage lengths were not tried.
- The first run of each scenario is not discarded, but each run is preceded by a 5 s warm-up.

### Counts

| | |
| --- | --- |
| Cached endpoints | 1 (`GET /api/jobs`) |
| Rate-limited routes | all of `/api`, with 3 extra policies on authentication (login per address, failed login per address and email, registration): 4 policies in all |
| Redis key families | 3 (`rozgar:jobs:version`, `rozgar:jobs:list:v<version>:<hash>`, `rozgar:rl:<name>:<client>`) |
| New dependencies | 3 (`redis`, `express-rate-limit`, `rate-limit-redis`) and 1 dev dependency (`autocannon`) |
| Automated tests | 206 (126 at the end of Phase 4, so 80 added) |
| Decision records added | 6 (021 to 026) |

**How counted:** cached endpoints and policies from `backend/src/controllers/jobs.js` and `backend/src/middleware/rateLimiters.js`; tests from the `npm test` summary; dependencies from `backend/package.json`.

Not measured: the effect of the cache on MongoDB's own CPU, memory use in Redis, behaviour with several API instances, the cost of rate limiting per request, and any other machine.

## Phase 6

Cloudflare Turnstile on registration and login. **The latency numbers come from one machine on one internet connection and will differ elsewhere.**

### Added latency of the check

Measured with `backend/benchmarks/turnstileLatency.js`: real HTTPS calls from Node 22.15.1 (the built-in `fetch`) to Cloudflare's `siteverify` endpoint, using Cloudflare's published always-pass **test** secret and the dummy token that the test site keys produce. 20 calls one after another, then 3 calls each after 8 s of idle time. Date of the run: 2026-11-14. Network type: not known (a home or office connection on Windows 11; I did not check which).

| | ms |
| --- | --- |
| Median of the 20 sequential calls | 16.4 |
| p95 of the 20 | 22.6 |
| Maximum of the 20 | 187.6 (the first call, which opens the connection) |
| Minimum of the 20 | 13.0 |
| Median of the 19 calls after the first | 16.3 |
| 3 calls after 8 s idle | 62.6, 113.0, 83.8 |
| Failed or unavailable | 0 of 23 |

A first run of the same script, made a minute earlier (before the idle calls were added, so 20 calls only), gave median 16.2 ms, p95 20.2 ms, minimum 13.6 ms and a **first call of 1102.4 ms**. The first call differed between the two runs by a factor of about 6 (1102.4 against 187.6 ms). I did not find out why; the likely reason is that the address lookup and the TLS handshake were not cached in the first run, but I did not test that.

What this means, and does not:
- While the connection is open (calls in a quick sequence), the check added about 16 ms in this setup.
- After idle time the connection has to be opened again; the three calls after 8 s took 62.6 to 113.0 ms. A visitor whose login follows a quiet period would pay this. A cold start like the 1102.4 ms first call was well under the API's 3 s timeout, but I did not measure how often (or whether) a cold call comes close to 3 s on a slow network.
- This is Cloudflare's endpoint answering with a **test** secret. A real secret and a real token might be handled differently. The numbers say nothing about the browser side (loading the widget and solving the challenge), which I did not measure.
- Sequential calls from one machine; nothing about many requests at once.

### What was observed when the API ran with the check

All with the real API against a scratch local database, with Cloudflare's test keys (real calls to Cloudflare unless a stand-in is named). One run each, not repeated.

| Situation | Result |
| --- | --- |
| Register and login with the dummy token, always-pass secret | 201 and 200 |
| No token, register and login | 400 `captcha_required`; a stand-in server that counts calls received 0 |
| Token of 3,000 characters | 400 validation error; 0 calls |
| Malformed bodies (no password, bad email, `role: admin`) with a token | 400 validation errors; 0 calls |
| One well-formed request through the stand-in | exactly 1 call, with the fields `secret`, `response`, `remoteip` |
| Always-fail secret, register and login | 400 `captcha_failed` in 37 to 216 ms; no user or profile created |
| Already-spent secret | 400 `captcha_failed` from the API; the service itself reports `expired_or_used` |
| 7 failing-captcha logins for one email | attempts 1 to 5: 400; attempts 6 and 7: 429 (`retryAfter` 900); another email from the same address: 400 |
| Verify URL pointing at a closed port | 503 `captcha_unavailable` in 55 ms (register) and 5 ms (login); one warning logged |
| Stand-in that accepts the connection and never answers | 503 in 3.05 s (register) and 3.01 s (login) with the 3,000 ms timeout |
| Stand-in answering HTTP 500, and one answering HTML | both 503 `captcha_unavailable` |
| `NODE_ENV=production` with a missing secret, each of the three test secrets, and a verify URL override | the server exits with code 1 and a message each time |
| The token in the database, the response and the server log after a registration | not found in any of them (the user document has no token field) |

What was not observed: the `action` and `hostname` checks against Cloudflare with a real secret (the test secrets return `example.com` and no action); Cloudflare's reply to a real widget's token; behaviour behind a real reverse proxy (`remoteip` is the address the rate limiter uses, and I did not test it with `TRUST_PROXY` set).

### Counts

| | |
| --- | --- |
| Routes protected by the check | 2 (`POST /api/auth/register`, `POST /api/auth/login`) |
| Verifier results mapped to responses | 6 reasons (`missing`, `invalid`, `expired_or_used`, `action_mismatch`, `hostname_mismatch`, `unavailable`) onto 3 response codes (`captcha_required`, `captcha_failed`, `captcha_unavailable`) |
| Failure situations handled, each with a unit test | 14: no token, token too long, Cloudflare says missing, invalid, bad request, or already used, a rejected secret or internal error, an unknown error code, wrong action, wrong hostname, network error, timeout (also when the fetch ignores the abort signal, and when the body never arrives), non-200 answer, body that is not JSON, JSON of the wrong shape |
| Automated tests added | 40 (246 in all, 206 before this phase): 8 for the settings, 22 for the service, 10 for the middleware and schemas |
| Automated tests for the frontend widget | 0 (the widget was checked by hand in the browser) |
| New dependencies | 0 |
| Decision records added | 5 (027 to 031) |

**How counted:** routes from `backend/src/routes/authRouter.js`; reasons and codes from `services/turnstile.js` and `middleware/requireTurnstile.js`; the failure situations by listing the test names in `services/turnstile.test.js` and grouping the ones that test the same situation; the tests from the `npm test` summary and the three test files.

Not measured: how often the check blocks a real person, the effect of an idle connection on a slow network against the 3 s timeout, and the browser-side cost of loading the widget.

## Phase 7

Automated tests and CI. **All timings are from one Windows 11 machine (Ryzen 7 7840HS, Node 22.15.1, Vitest 3.2.7, MongoDB 7.0.45 started in memory); at the time, CI on GitHub had not run yet, because nothing had been pushed.**

### Test counts

| | files | tests | how obtained |
| --- | --- | --- | --- |
| Backend unit (`src/`, `benchmarks/`) | 21 | 257 | Vitest JSON report, grouped by folder. 246 are the Phase 1 to 6 tests ported to Vitest (same names, checked as a list), 11 are new (the cache facade, `createApp`, key prefixes) |
| Backend API integration (`tests/api/`) | 13 | 329 | same report. Includes 141 in the authorization file (generated from the route table) and 4 that check `docs/test-matrix.md` |
| Backend Redis integration (`tests/redis/`) | 1 | 14 | same report: 8 always run (the refusal of non-local addresses and cleanup guard), 6 need a real Redis and are **skipped** unless `TEST_REDIS_URL` is set; with it, all 14 pass |
| **Backend total** | 35 | **600** (594 run, 6 skipped by default) | `npm test` summary, identical in 4 runs |
| Frontend (`src/**/*.test.*`) | 7 | **66** | `cd frontend && npm test` summary, identical in 3 runs |
| **All** | 42 | **666** | |

Before this phase there were 246 tests (all backend, all unit) and no frontend tests. Phase 7 added 354 backend and 66 frontend tests.

### Coverage (backend only)

From `cd backend && npm run test:coverage` (V8 coverage through `@vitest/coverage-v8`). It measures every file in `backend/src/` except the test files and `src/scripts/` (the one-off seed and index scripts), and counts files that no test loads. It does **not** measure `benchmarks/`, `tests/` or the frontend (no frontend coverage was run: the coverage package is not one of the allowed frontend dev dependencies).

| | default run (no Redis) | with the Redis tests on |
| --- | --- | --- |
| Lines | **94.68%** (2101 / 2219) | 96.48% (2141 / 2219) |
| Statements | 94.68% (2101 / 2219) | 96.48% (2141 / 2219) |
| Branches | **96.64%** (605 / 626) | 96.87% (620 / 640) |
| Functions | 91.82% (146 / 159) | 92.21% (154 / 167) |

The default column is what the CI `backend` job produces (it has no Redis). The right column was produced with `TEST_REDIS_URL=redis://localhost:6379` against a local Redis. There is **no threshold**: nothing fails when the number is low (decision 036).

What the numbers do and do not say, from this report:
- `src/server.js` is at **0%** (60 lines): no test starts the real server, so the start-up wiring and the shutdown handler are never run by a test. It is the one file where the smoke test (by hand) stands in.
- `src/middleware/rateLimiters.js` is at **75% lines** by default and **95.93%** with Redis: the Redis-backed store only runs against a real Redis.
- `src/models/Contractor.js` shows 100% of lines covered, yet when I deleted its cache hook (breakage 5 below) **one** test failed. The line coverage could not tell me that a single assertion was guarding it.
- The coverage percentage also changed with line endings, not with the tests: the same commit gave 94.68% in the working copy (LF) and 94.30% (2118 / 2246) in a fresh clone on Windows (CRLF), because V8 counted a different number of lines in four files. On the Linux CI runner it will be the LF figure or close to it.

### Time

| | seconds | how obtained |
| --- | --- | --- |
| Backend `npm test` | 91.8, 88.1, 87.8 (3 runs); 91.5 with `--sequence.shuffle` | the `Duration` line of each run |
| Backend `npm run test:coverage` | 100.2 | same |
| Frontend `npm test` | 23.2, 23.1, 23.5 (3 runs) | same |
| First backend run on a machine with no MongoDB binary | about 43 for the 253 tests that existed then, of which most was downloading 605 MB | the first integration run in this phase |

Of the backend time, about 17 s is per-file setup (connecting and building indexes), 30 s collecting, and 25 s running the tests (these are sums across Vitest's workers, so they do not add up to the wall-clock figure). The integration files run one after another by design (they share one database), and the registration tests pay for real bcrypt at cost 12 (about half a second each).

### Endpoints with a test

**23 of 23** endpoints have at least one test, and the matrix has **0 `GAP`** cells (`docs/test-matrix.md`). 19 of the 23 get their 429 only through the one shared rate limit middleware, which is tested on 4 routes. How counted: the endpoints are read from the Express routers by `tests/helpers/routes.js`; a test (`tests/api/test-matrix.test.js`) fails if the matrix lists a different set, names a test that does not exist, or states a wrong number of `GAP` cells.

### Deliberate breakage

Each of five important checks was broken by hand, one at a time, with `cd backend && npx vitest run tests/api` (the fifth also ran `src/cache`), and restored with `git checkout`; `git status` was clean afterwards. **5 of 5 were caught.**

| Break | Tests that failed |
| --- | --- |
| Removed the ownership check on `PATCH /api/jobs/:id` | 1: `PATCH /api/jobs/:id › 403 for contractor B` |
| Made `GET /api/laborers` (admin only) public | 7: the 401 and four 403 rows of the route table, and the two admin-token tests |
| Accepted `postedBy` from the body when a job is created | 7: the two `POST /api/jobs` 201 rows, the create test, the two identity tests and two cache tests that create a job |
| Removed the unique index on applications | 3: the 409 row, the duplicate-application test, and the two-at-once test |
| Removed the cache version bump from the Contractor model | 1: `changing a contractor (the company name is shown on every job)` |

Nothing was uncaught, so no test had to be added after this check. Two of the five were caught by a single test, which is thin: a single wrong assertion in those tests would leave the break unnoticed.

### Flakiness found while writing the tests

- Two test files ran at the same moment and wiped each other's data in the shared `rozgar_test` database (3 failures in a two-file run, 0 once files ran one after another). Vitest ignores the file-parallelism setting inside a project, so it is set for the whole run.
- One test failed once in the first five full runs because two applications created in the same millisecond tie on `createdAt`, and that list has no tiebreaker. The test now sets an explicit time.
- A frontend debounce test failed when the fake clock was also allowed to run in real time. The fake timers now move only when a test moves them.

Not measured: mutation testing beyond the five hand-made breaks, how long the CI run takes on GitHub, frontend coverage, and how the suite behaves with a MongoDB version other than 7.0.45.

## Phase 8 (Part A: prepared before the deployment)

These were taken before the app was deployed, so there are **no live measurements here**: no cold start, no live response times, no Lighthouse scores. What follows is what was measured locally or counted from the code. Machine and tools as in Phase 7 (Windows 11, Node 22.15.1, Vite 5.4).

### Frontend bundle (`cd frontend && npm run build`)

Sizes are the numbers Vite prints (raw and gzip) for the build in `ci` mode, which has no API address inside it. A production build (`npm run build:prod`) with a fake `https://` address embedded made the main file about 1.4 kB larger (191.17 kB raw, 62.87 kB gzip), because the address is part of the bundle.

| | before (one bundle) | after: loaded on the first visit | after: loaded only when a route is opened |
| --- | --- | --- | --- |
| Main JavaScript | 365.12 kB raw, 122.30 kB gzip | **189.78 kB raw, 62.38 kB gzip** | |
| Admin page chunk (Chart.js and the chart) | in the main file | | 161.06 kB raw, 56.52 kB gzip |
| Dashboard chunk | in the main file | | 15.07 kB raw, 5.04 kB gzip |
| Small shared chunk | in the main file | | 1.60 kB raw, 0.70 kB gzip |
| Main CSS | 12.97 kB raw, 3.11 kB gzip | **8.43 kB raw, 2.29 kB gzip** | |
| CSS chunks of the lazy pages | in the main file | | 0.67, 1.50 and 2.54 kB raw (0.34, 0.61 and 0.88 kB gzip) |

- **Main JavaScript, first load:** 175.34 kB smaller raw (48.0%) and 59.92 kB smaller gzip (49.0%). Which chunk is which was identified by searching the built files (the 161 kB chunk is the one that contains Chart.js; the main file is the one `index.html` loads).
- **The total did not shrink:** all JavaScript together is 367.51 kB raw and 124.64 kB gzip, slightly more than before (365.12 and 122.30), because of the new code (the slow-server notice, the loading state, the environment check is build-time only) and the overhead of splitting. The gain is that a visitor who only searches jobs or signs up does not download the admin chart code.
- **What it means for slow networks (arithmetic, not a measurement):** at 1 Mbit/s the transfer time of the main JavaScript alone is about 0.5 s (62.38 kB) instead of about 1.0 s (122.30 kB), ignoring latency, parsing and the rest of the page. I did not measure load times on a real network or a phone, so I make no claim about a speed-up in practice.
- Dashboard and admin visitors pay for their chunk when they open the route, with a loading state in between.

### Counts

| | |
| --- | --- |
| Production configuration rules | **20 checks on 7 variables** (`JWT_SECRET` 3, `CORS_ORIGIN` 7, `MONGODB_URI` 4, `TURNSTILE_SECRET_KEY` 2, `TURNSTILE_ALLOWED_HOSTNAMES` 2, `REDIS_URL` 1, `TRUST_PROXY` 1); each has a unit test, 34 tests in all. Counted from `backend/src/config/production.js` |
| Frontend production build rules | 5 (API address missing, not https, trailing slash; site key missing, a published test key), 10 tests |
| Tests added in this phase | backend **80** (600 to 680; 6 of them need a real Redis and are skipped by default), frontend **24** (66 to 90): **104**. How counted: the `Tests` line of `npm test` before and after, in both folders |
| Smoke test checks | **13** in `scripts/smokeTest.js` (health, ready, the JSON 404, the list shape, a cache hit on a repeat, 401 without a token, CORS allowed, CORS refused for another origin, CORS on a normal response, helmet headers, RateLimit headers, a request id, 20 sequential requests) |
| Environment variables the app reads | **26**: 24 in the API (`NODE_ENV`, `PORT`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CORS_ORIGIN`, `REDIS_URL`, `CACHE_TTL_SECONDS`, `TRUST_PROXY`, the 8 `RATE_LIMIT_*`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_ALLOWED_HOSTNAMES`, `TURNSTILE_TIMEOUT_MS`, `TURNSTILE_VERIFY_URL`, `MONGOOSE_AUTO_INDEX`, `ALLOW_DESTRUCTIVE_SCRIPTS`, `LOG_REQUESTS`) and 2 in the frontend. **4 are secret** (`MONGODB_URI`, `JWT_SECRET`, `REDIS_URL`, `TURNSTILE_SECRET_KEY`). Counted by searching the source for `process.env` and `import.meta.env`, not counting variables only the benchmark scripts read |
| New routes | 1 (`GET /api/ready`); matrix now 24 endpoints, 0 `GAP` |

### Redis commands per request (counted from the code)

A cached list view costs 3 commands (the general limit, the cache version, the entry), 4 on a miss; a failed login 3; a successful login 4; a registration 2; any other API request 1; a job write 1 more. At 3 per list view the free quota of 500,000 a month is about 166,000 views. How Upstash counts commands inside a Lua script was not verified. Details in [docs/deployment.md](deployment.md).

### Smoke test, run locally

`node scripts/smokeTest.js http://localhost:5200 http://localhost:5173` against a local API with a local Redis: 13 of 13 passed; the 20 sequential `GET /api/jobs` requests took a median of 5 ms and a maximum of 10 ms. That is this machine talking to itself and says nothing about a hosted API. It failed for the right reason in three deliberate runs: a wrong frontend origin (2 CORS checks failed), an API with no Redis (the cache-hit check failed), and the database stopped (the readiness check failed with `not_ready` while `/api/health` still answered 200).

### Process behavior, observed locally

- **Production start-up:** 20 bad configurations (one per rule, and each of the three test secrets) were tried with `NODE_ENV=production`; all 20 refused to start with exit code 1 and none of the messages contained a value.
- **Readiness:** with the database container stopped, `/api/ready` answered 503 `{ status: "not_ready" }` within a second while `/api/health` answered 200; after the container restarted, readiness returned in about 8 seconds.

- **A complete fake production configuration starts** from a fresh clone with no `.env` file, after `npm ci --omit=dev` (no test tools installed), with `npm run start:prod`, against a throwaway local MongoDB that requires TLS (a self-signed certificate; the connection string for that test carries `tlsAllowInvalidCertificates=true`, which is not in any file). `/api/health` and `/api/ready` answered 200, and the request log lines had no query string and no token (one example: `{"time":"...","requestId":"<uuid>","method":"GET","path":"/api/jobs","status":200,"durationMs":35,"cache":"BYPASS"}` for a request that carried `?q=secret-query-value` and an `Authorization` header).
- **SIGTERM (a real one, on Linux in a container; Windows cannot deliver SIGTERM to a Node handler):** a request that took about 5 seconds to upload was in flight; SIGTERM arrived 2 seconds in. The request completed with its normal JSON answer after 5.36 s, a new connection 1 second after the signal was refused, the log showed `shutdown complete`, and the container exited with code 0. (The answer was a 503 `captcha_unavailable` because the fake Turnstile secret was rejected by Cloudflare: the test sent one fake secret to Cloudflare's public endpoint, no real credential.) The forced 10-second exit was tested only with fake timers.

Not measured: anything on the real platforms, the cold start, load times on a phone, and the behavior of the Upstash quota at its limit.

## Phase L1: districts

### Setup

Measured on 2026-12-28 on the Phase 4 machine, with the same versions of MongoDB (7.0.45), Redis (7.4.12) and Node (22.15.1). The database was new: a separate MongoDB container on port 27018, seeded once with 200 contractors and 100,000 jobs (90,068 open, 9,932 closed, as in Phase 4), every job with a district.

**The computer was not quiet.** It ran on battery, with about 1 to 2 GB of memory free and a browser open. Plans, keys examined and documents examined do not depend on that. Milliseconds do, so read them as rough, and do not compare the load numbers with Phase 5, which were taken on another day under other conditions.

### Search by district, before and after the index

"Before" has every other index, so the difference is this index and nothing else. Median of 5 runs, 20 results per page. 490 is Pune, a typical district; 79 is New Delhi, which has the most neighbours. Plans are shortened: `LIMIT` and the text search's inner stages are left out.

| query | before: plan (index) | before: docs examined | before: ms | after: plan (index) | after: docs examined | after: ms |
| --- | --- | --- | --- | --- | --- | --- |
| one district (490) | FETCH > IXSCAN (jobs_status_created) | 862 | 11 | FETCH > IXSCAN (jobs_status_district_created) | 20 | 1 |
| nearby, typical (490, 6 codes) | FETCH > IXSCAN (jobs_status_created) | 187 | 3 | FETCH > SORT_MERGE > IXSCAN x6 (jobs_status_district_created) | 20 | 1 |
| nearby, worst case (79, 23 codes) | FETCH > IXSCAN (jobs_status_created) | 190 | 3 | FETCH > SORT_MERGE > IXSCAN x23 (jobs_status_district_created) | 20 | 2 |
| worst case, page 100 | SKIP > FETCH > IXSCAN (jobs_status_created) | 18895 | 222 | FETCH > SKIP > SORT_MERGE > IXSCAN x23 (jobs_status_district_created) | 20 | 55 |
| worst case + skill | FETCH > IXSCAN (jobs_status_skills_created) | 188 | 2 | the same plan | 188 | 4 |
| worst case + keyword | SORT > FETCH > TEXT_MATCH > IXSCAN (jobs_text) | 4826 | 23 | the same plan | 4826 | 21 |

| count | total | before: ms | after: ms |
| --- | --- | --- | --- |
| nearby, worst case (79, 23 codes) | 9645 | 480.7 | 12.5 |

The other queries of Phase 4 were run again in both states. They kept their plans and examined the same number of documents as in Phase 4.

Reading it honestly:

- **On page 1 of a busy area the index saves little time.** Many jobs match, so walking the newest jobs found 20 matches after 190 documents, in 3 ms.
- **The count is where every search gains.** Each request also returns `total`. Without the index MongoDB opens all 90,068 open jobs to count, because no index holds the district. With it, it counts index entries (9,652 keys) and opens no document.
- **A quiet district is the case that needs it.** Checked once, by hand, with `hint()`: for a district with no jobs, walking the newest jobs reads all 90,068 (281 ms) and the district index reads nothing (0 ms). For the quietest district that has jobs (52 of them) it was 26,926 documents (84 ms) against 20 (0 ms). The seed puts jobs in only 185 of the 774 districts. Real data will have quiet districts too, so this is not a rare case.
- **The index does nothing for a district with a keyword or a skill.** MongoDB uses the text index or the skills index and filters by district afterwards.
- **Deep pages lose time to choosing a plan.** Page 100 took 55 ms as the API runs it and 6 ms with `hint()`, on the same plan and the same 2,022 keys. Phase 4 found the same thing on the unfiltered list.

The district index took 378 ms to build and is 2.68 MB. All Job indexes together are 39.2 MB, against 49.2 MB of data. What it adds to each write was not measured.

### Nearby as a list, or as a distance search

This tests decision [053](design/decisions/053-precomputed-neighbours-instead-of-geonear.md): open jobs near New Delhi, newest first, first page. All three ways matched the same 9,645 jobs and returned the same first page, so they answer the same question.

| way | index | docs examined | in-memory sort | median ms |
| --- | --- | --- | --- | --- |
| list of districts with `$in` (what the API does) | `{status, districtCode, createdAt, _id}` | 20 | no | 1 |
| `$geoWithin` | `{status, point: 2dsphere}` | 11596 | yes | 57 |
| `$geoNear` | `{status, point: 2dsphere}` | 11499 | yes | 88 |
| `$geoNear` | `{point: 2dsphere}` | 23523 | yes | 88 |

Both distance searches have to read and sort every match to find the newest 20. The list can stop after 20, because each district's jobs are already in date order. Two limits: the distance searches returned whole jobs while the list returned only the fields the API sends, and every job in a district had the same point (its centre), which real addresses would not.

### Under load

`GET /api/jobs?district=79&nearby=true`, 50 connections, 3 runs of 10 s, each after a 5 s warm-up, median of the runs. Phase 5 used 30 s runs and a mix of searches; this is one search.

| scenario | req/s | p50 ms | p95 ms | p99 ms | errors | hit ratio |
| --- | --- | --- | --- | --- | --- | --- |
| no cache (every request reaches MongoDB) | 1111 | 44.6 | 53.4 | 61.2 | 0 | n/a |
| cache on, warm | 1619 | 30.1 | 37.1 | 45.0 | 0 | 100% |

The runs (req/s): no cache 1366, 1070, 1111; cache 1680, 1611, 1619. The slowest cached run beat the fastest uncached one, so the cache helps, but the uncached runs differ by 28%, so "about 1.5 times" is as exact as this gets. One request alone took 23.7 ms as a miss and 8.5 ms as a hit (median of 5; all 5 were confirmed as `MISS` and `HIT`).

**How measured:** `createJobIndexes.js` with and without `SKIP_INDEX`, `explainJobs.js` (with `EXPERIMENTS=true` for the second run) and `benchmarks/jobsList.js`; the commands are in `backend/src/scripts/README.md`. The quiet-district check and the reason for the slow count came from single `explain()` calls in `mongosh`, not from a script.

Not measured: the load without the district index, several searches at once on district data, a district search while jobs are being written, and any other machine.

### Counts

| | |
| --- | --- |
| Districts | 774, in 36 states and union territories |
| Districts near a district | median 6, most 22 (New Delhi), none for the Nicobars and Lakshadweep |
| Size of the data files | backend 66.9 KB (read once at start-up), frontend 38.1 KB |
| Frontend: the district list as its own chunk | 29.32 kB, 7.18 kB gzipped, loaded only when a page needs it |
| Frontend: main script | 242.10 kB, 80.63 kB gzipped (238.48 and 79.21 before this phase) |
| Query parameters on `GET /api/jobs` | 11 (`district` and `nearby` are new) |
| Indexes declared in the Job model | 7 (8 in the collection with `_id`) |
| Tests | backend 741, of which 6 need a real Redis and are skipped by default (685 before); frontend 216 (178 before). The 6 were also run against a local Redis 7.4.12 and passed |

**How counted:** the districts from `backend/src/data/districts.json`; the sizes from `npm run build` and the files on disk; the tests from the `Tests` line of `npm test` in both folders before and after.

### The seeded data is still the same

The numbers in Phase 4 and 5 can only be compared with new ones if the data did not change. The generator from the last commit and the new one were run side by side, without a database, with the same contractor ids and the same clock: **200 contractors and 100,000 jobs, 0 differences** apart from the added `districtCode`. In that run 61.1% of the Pune jobs and 58.7% of the Delhi jobs were in the city's own district (the target is 60%), and the jobs were spread over 185 districts. A test repeats the comparison for the first 1,000 jobs against a fingerprint of the old generator's output.
