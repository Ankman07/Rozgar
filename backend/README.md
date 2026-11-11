# Rozgar API (Express + MongoDB)

A small REST API for learning CRUD. Node 20+ is required (it uses `node --env-file` and `--watch`).

```
cp .env.example .env     # then set MONGODB_URI
npm install
npm run dev
```

Quick local MongoDB with Docker: `docker run -d -p 27017:27017 --name rozgar-mongo mongo:7`

## Where to look

| File | What it teaches |
| --- | --- |
| `src/models/*.js` | Mongoose schemas: the shape and validation of each resource |
| `src/controllers/crud.js` | The five CRUD handlers (the heart of the project) |
| `src/routes/crudRouter.js` | How HTTP verb + URL map to a handler |
| `src/middleware/errorHandler.js` | How errors become 400/404/500 responses |
| `src/app.js` | Middleware order and where each resource is mounted |

## Endpoints

The same five routes exist for `laborers`, `contractors` and `jobs`.

| CRUD | Method + URL | Success | Errors |
| --- | --- | --- | --- |
| Create | `POST /api/jobs` | 201 + new document | 400 validation |
| Read all | `GET /api/jobs` | 200 + array | |
| Read one | `GET /api/jobs/:id` | 200 + document | 400 bad id, 404 |
| Update | `PATCH /api/jobs/:id` | 200 + updated document | 400, 404 |
| Delete | `DELETE /api/jobs/:id` | 204, no body | 400, 404 |

A job needs `postedBy`, the id of the contractor who posts it. `GET /api/jobs` returns each job with `postedBy` replaced by the contractor's `companyName` and `operationalLocation` only.

```
curl -X POST localhost:5000/api/jobs -H "Content-Type: application/json" \
  -d '{"title":"Plumber","description":"Fix pipes","location":"Pune","postedBy":"<contractorId>"}'
curl localhost:5000/api/jobs
curl -X PATCH localhost:5000/api/jobs/<id> -H "Content-Type: application/json" -d '{"status":"closed"}'
curl -X DELETE localhost:5000/api/jobs/<id>
```

## Relations and applications

Jobs belong to a contractor, and laborers apply to jobs. There is no authentication yet, so the caller sends their own id (`postedBy`, `laborer`) in the body. This is a stand-in until Phase 3.

| Method + URL | Body | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/contractors/:contractorId/jobs` | | 200 + that contractor's jobs, newest first | 400 bad id, 404 contractor |
| `POST /api/jobs/:jobId/applications` | `{ laborer, message? }` | 201 + application | 400 bad id, validation or closed job, 404 job or laborer, 409 already applied |
| `GET /api/jobs/:jobId/applications` | | 200 + applications, each with `laborer` (name, skills, current location) | 400 bad id, 404 job |
| `GET /api/laborers/:laborerId/applications` | | 200 + applications, each with `job` (title, location, status) and its company name | 400, 404 laborer |
| `PATCH /api/applications/:id` | `{ status }` | 200 + updated application | 400 if status is not `accepted` or `rejected`, 404 |
| `DELETE /api/applications/:id` | | 204, no body | 400, 404 |

Only `status` can be changed through `PATCH /api/applications/:id`; anything else in the body is ignored. A laborer can apply to a job only once, because of a unique index on `(laborer, job)`; the second attempt gets a 409.

```
curl localhost:5000/api/contractors/<contractorId>/jobs
curl -X POST localhost:5000/api/jobs/<jobId>/applications -H "Content-Type: application/json" \
  -d '{"laborer":"<laborerId>","message":"I have 5 years of experience"}'
curl localhost:5000/api/jobs/<jobId>/applications
curl localhost:5000/api/laborers/<laborerId>/applications
curl -X PATCH localhost:5000/api/applications/<applicationId> -H "Content-Type: application/json" -d '{"status":"accepted"}'
curl -X DELETE localhost:5000/api/applications/<applicationId>
```

Deleting a job (`DELETE /api/jobs/:id`) also deletes its applications. Deleting a contractor (`DELETE /api/contractors/:id`) also deletes their jobs and those applications. These cascades are not transactional (see `docs/design/decisions/`).

Jobs created before Phase 2 have no `postedBy` and cannot be updated: delete them with `DELETE /api/jobs/:id`.

## Not done yet (good next exercises)

- Authentication, so only a contractor can edit their own jobs and a laborer can only apply as themselves
- Deleting a laborer also deleting their applications
- Pagination and filtering on the list endpoints
