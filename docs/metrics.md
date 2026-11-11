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
