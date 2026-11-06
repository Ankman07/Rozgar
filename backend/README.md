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

```
curl -X POST localhost:5000/api/jobs -H "Content-Type: application/json" \
  -d '{"title":"Plumber","description":"Fix pipes","location":"Pune"}'
curl localhost:5000/api/jobs
curl -X PATCH localhost:5000/api/jobs/<id> -H "Content-Type: application/json" -d '{"status":"closed"}'
curl -X DELETE localhost:5000/api/jobs/<id>
```

## Not done yet (good next exercises)

- Authentication, so only a contractor can edit their own jobs
- Linking jobs to the contractor who posted them (a Mongoose `ref`)
- Pagination and filtering on the list endpoints
