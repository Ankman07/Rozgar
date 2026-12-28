# Test matrix

One row per endpoint, read from the route definitions (`backend/src/routes/*.js` and `backend/src/app.js`), and one column per outcome a client can get. Each cell names the automated test that covers it, or says why there is none.

**How to read a cell**

- `[file] title` is a test in `backend/tests/api/<file>.test.js` whose title contains that text. The `[authorization]` tests are generated from one table (`backend/tests/helpers/routeTable.js`): `[authorization] 403` means a row of that table expects a 403 for some kind of caller on this route, and the test for each caller exists.
- `SHARED` is for 429 only. The general rate limit is one middleware mounted once on `/api` in `app.js`, so it applies to every route except the two platform probes (`/api/health` and `/api/ready`, which are answered before it on purpose), but it is **tested directly on only a few** (`/api/jobs`, `/api/auth/me` and `POST /api/auth/login`, in `[rate-limits] applies to every /api route`, plus the sign-up and failed-login limits). Counted separately from `GAP`, and listed below.
- `n/a` means the outcome cannot happen on that route (for example 401 on a public route, or 409 where nothing can conflict).
- `GAP` means it can happen and no test covers it.

A test, `backend/tests/api/test-matrix.test.js`, checks this file against the code: every route in the app has a row, every row is a real route, every test named here exists, and the number of `GAP` cells matches the count below.

| Endpoint | 2xx | 400 | 401 | 403 | 404 | 409 | 429 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GET /api/health | [authorization] 200 | n/a | n/a | n/a | n/a | n/a | [rate-limits] the platform probes /api/health and /api/ready are exempt |
| GET /api/ready | [authorization] 200 | n/a | n/a | n/a | n/a | n/a | [rate-limits] the platform probes /api/health and /api/ready are exempt |
| POST /api/auth/register | [auth.register] 201 and a token for a laborer | [auth.register] 400 with the field named for | n/a | n/a | n/a | [auth.register] 409 when the email is taken | [rate-limits] the (n+1)th sign-up from one address is a 429 |
| POST /api/auth/login | [auth.login-and-tokens] 200 with a token and the public user | [auth.login-and-tokens] 400 with details when there is | [auth.login-and-tokens] 401 with the same status and body for a wrong password | n/a | n/a | n/a | [rate-limits] six wrong passwords for one email |
| GET /api/auth/me | [auth.login-and-tokens] 200 with a good token | n/a | [auth.login-and-tokens] 401 with one generic message for every kind of bad token | n/a | n/a | n/a | SHARED |
| GET /api/laborers | [authorization] 200 | n/a | [authorization] 401 | [authorization] 403 | n/a | n/a | SHARED |
| GET /api/laborers/:id | [authorization] 200 | [ids-and-not-found] a malformed id is a 400 | [authorization] 401 | [authorization] 403 | [ids-and-not-found] a valid id that nothing has is a 404 | n/a | SHARED |
| PATCH /api/laborers/:id | [authorization] 200 | [ids-and-not-found] 400 for a value that breaks a rule | [authorization] 401 | [authorization] 403 | n/a | n/a | SHARED |
| DELETE /api/laborers/:id | [authorization] 204 | [ids-and-not-found] a malformed id is a 400 | [authorization] 401 | [authorization] 403 | [ids-and-not-found] a valid id that nothing has is a 404 | n/a | SHARED |
| GET /api/contractors | [authorization] 200 | n/a | [authorization] 401 | [authorization] 403 | n/a | n/a | SHARED |
| GET /api/contractors/:id | [authorization] 200 | [ids-and-not-found] a malformed id is a 400 | [authorization] 401 | [authorization] 403 | [ids-and-not-found] a valid id that nothing has is a 404 | n/a | SHARED |
| PATCH /api/contractors/:id | [authorization] 200 | [identity-and-mass-assignment] a bad PAN is a 400 | [authorization] 401 | [authorization] 403 | n/a | n/a | SHARED |
| DELETE /api/contractors/:id | [authorization] 204 | [ids-and-not-found] a malformed id is a 400 | [authorization] 401 | [authorization] 403 | [ids-and-not-found] a valid id that nothing has is a 404 | n/a | SHARED |
| GET /api/jobs | [search-and-pagination] with no parameters: every open job | [search-and-pagination] bad parameters are 400 with field details | n/a | n/a | n/a | n/a | [rate-limits] the (n+1)th request is a 429 with Retry-After |
| GET /api/jobs/:id | [jobs-and-applications] 200 with the contractor shown, 404 for an unknown id, 400 for a malformed id | [jobs-and-applications] 200 with the contractor shown, 404 for an unknown id, 400 for a malformed id | n/a | n/a | [jobs-and-applications] 200 with the contractor shown, 404 for an unknown id, 400 for a malformed id | n/a | SHARED |
| POST /api/jobs | [jobs-and-applications] 201: skills are lowercased and de-duplicated | [jobs-and-applications] 400 for %s, naming the field | [authorization] 401 | [authorization] 403 | n/a | n/a | SHARED |
| PATCH /api/jobs/:id | [jobs-and-applications] 200: the change is saved | [jobs-and-applications] 400 for an empty body | [authorization] 401 | [authorization] 403 | [jobs-and-applications] 404 for a job that does not exist | n/a | SHARED |
| DELETE /api/jobs/:id | [jobs-and-applications] 204 with no body | [ids-and-not-found] 400 for the contractor | [authorization] 401 | [authorization] 403 | [jobs-and-applications] 404 for a job that does not exist | n/a | SHARED |
| GET /api/contractors/:contractorId/jobs | [search-and-pagination] the owner can ask for all, for closed only, or for open only | [search-and-pagination] 404 for an unknown contractor, 400 for a malformed id, 400 for a bad status | n/a | n/a | [search-and-pagination] 404 for an unknown contractor, 400 for a malformed id, 400 for a bad status | n/a | SHARED |
| POST /api/jobs/:jobId/applications | [jobs-and-applications] 201 with the pending application | [jobs-and-applications] 400 for a closed job, 404 for an unknown job | [authorization] 401 | [authorization] 403 | [jobs-and-applications] 400 for a closed job, 404 for an unknown job | [jobs-and-applications] 409 for a second application | SHARED |
| GET /api/jobs/:jobId/applications | [jobs-and-applications] the owner sees the applicants | [ids-and-not-found] 400 for the contractor | [authorization] 401 | [authorization] 403 | [jobs-and-applications] the owner sees the applicants, newest first; 404 for an unknown job | n/a | SHARED |
| GET /api/laborers/:laborerId/applications | [jobs-and-applications] a laborer sees only their own applications | [ids-and-not-found] 400 for an admin | [authorization] 401 | [authorization] 403 | [jobs-and-applications] a laborer sees only their own applications | n/a | SHARED |
| PATCH /api/applications/:id | [jobs-and-applications] the job owner can accept and then reject | [identity-and-mass-assignment] 400 for status | [authorization] 401 | [authorization] 403 | [jobs-and-applications] 404 for an unknown application | n/a | SHARED |
| DELETE /api/applications/:id | [jobs-and-applications] the laborer can withdraw | [ids-and-not-found] 400 for the laborer | [authorization] 401 | [authorization] 403 | [jobs-and-applications] 404 for an unknown application | n/a | SHARED |

**Totals:** 24 endpoints, all with at least one test. **GAP cells: 0.** `SHARED` cells (429 covered only through the one shared middleware, not tested on that route): 19.

## Known untested behavior

No cell is a `GAP`, but that is not the same as "everything is tested". What the matrix does not capture:

- **429 on 19 of the 24 routes** is covered by the general-limit test on a few routes, because the limiter is one shared middleware. If a route were ever mounted outside `/api`, nothing here would notice (the route-table test would still list it).
- **Combinations.** Each cell has at least one test; most do not cover every way to get that status. For example, `400` on `POST /api/jobs` is tested for eight kinds of bad input, not for every field.
- **Behavior no status shows:** how fast the endpoints are, that cascade deletes are not transactional (a crash between two deletes can leave orphans: not testable with an in-memory server), and what happens with two instances of the API on one database.
- **Districts.** `districts.test.js` covers what one cell cannot show: `districtCode` saved through every route that takes a place, refused when it is not a real district, `nearby=true` finding Satara but not Nagpur from Pune, every page of a nearby search, and the old `?location=` links. `cache.test.js` checks that two districts never share a cached answer. Not tested: that the list of districts is right about the real world. The tests check that it is consistent (unique codes, neighbours that exist and are mutual, the same names in both apps), not that it is up to date.
- **Not endpoints:** the frontend (216 tests, none of them against a real API), the Cloudflare check against the real service (tests use a fake verifier), and a real Redis in the default test run (the Redis tests are optional).
- **Deleting a laborer** removes their login, but their applications stay behind (documented in `docs/design/architecture.md`). It is not asserted by a test, because asserting a known flaw would make fixing it look like a regression.
- **Ordering of equal timestamps** in the applications lists: those two endpoints sort by `createdAt` only, with no tiebreaker (the job lists have one). The tests avoid depending on it.
