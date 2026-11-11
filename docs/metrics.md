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
