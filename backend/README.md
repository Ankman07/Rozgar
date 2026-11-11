# Rozgar API (Express + MongoDB)

A small REST API for learning CRUD, REST design, authentication and authorization. Node 20+ is required (it uses `node --env-file` and `--watch`).

```
cp .env.example .env     # then set MONGODB_URI and JWT_SECRET
npm install
npm run dev
npm test
```

Quick local MongoDB with Docker: `docker run -d -p 27017:27017 --name rozgar-mongo mongo:7`

The API refuses to start unless `JWT_SECRET` is at least 32 characters. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and put it in your local `.env` (which git ignores). `CORS_ORIGIN` lists the browser origins allowed to call the API (default `http://localhost:5173`).

## Where to look

| File | What it teaches |
| --- | --- |
| `src/models/*.js` | Mongoose schemas: the shape and validation of each resource |
| `src/controllers/crud.js` | The five CRUD handlers, with an allowlist of writable fields |
| `src/routes/crudRouter.js` | How HTTP verb + URL map to a handler, with per-route guards |
| `src/routes/resources.js` | Who may call each CRUD route, and which fields they may set |
| `src/middleware/auth.js` | Authentication (`requireAuth`) and authorization (`requireRole`, `requireOwner`) |
| `src/validation/` and `src/middleware/validate.js` | zod schemas and the 400 response they produce |
| `src/utils/passwords.js`, `src/utils/tokens.js` | bcrypt hashing and signed login tokens |
| `src/middleware/errorHandler.js` | How errors become 400/404/409/413/500 responses |
| `src/app.js` | Middleware order and where each resource is mounted |

## Accounts and tokens

| Method + URL | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/auth/register` | `{ email, password, role, profile }` | 201 + `{ token, user }` | 400 validation (with `details`), 409 email taken |
| `POST /api/auth/login` | `{ email, password }` | 200 + `{ token, user }` | 400 validation, 401 invalid email or password |
| `GET /api/auth/me` | | 200 + `{ user, profile }` | 401 |

- `role` must be `laborer` or `contractor`. `role: "admin"` is refused (400).
- The password must be 8 to 72 bytes long (bcrypt ignores everything after 72 bytes).
- `profile` holds the laborer or contractor fields. For a laborer: `name`, `currentLocation` (required), and optional `age`, `gender`, `contact`, `aadhaar`, `education`, `skills`, `language`. For a contractor: `companyName`, `businessType`, `contactDetails` (required), and optional `pan`, `jobPosting`, `operationalLocation`.
- `aadhaar` must be 12 digits, but **only the last 4 are stored** (`aadhaarLast4`). `pan` must look like `ABCDE1234F`.
- An unknown email and a wrong password give the same 401 message, "Invalid email or password".
- Send the token as `Authorization: Bearer $TOKEN`. It lasts `JWT_EXPIRES_IN` (1 hour by default). **401** means not logged in (no, bad or expired token); **403** means logged in but not allowed.
- There is no logout endpoint: the client discards the token, and it stays valid until it expires. There are no refresh tokens, no revocation, no password reset and no email verification.

```
curl -X POST localhost:5000/api/auth/register -H "Content-Type: application/json" \
  -d '{"email":"acme@example.com","password":"correct horse","role":"contractor","profile":{"companyName":"Acme","businessType":"Construction","contactDetails":"9876543210","pan":"ABCDE1234F"}}'
curl -X POST localhost:5000/api/auth/login -H "Content-Type: application/json" \
  -d '{"email":"acme@example.com","password":"correct horse"}'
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

Jobs (`GET /api/jobs` shows each job with `postedBy` replaced by the contractor's `companyName` and `operationalLocation` only):

| Method + URL | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/jobs` | `{ title, description, skills?, payScale?, location? }` | 201 + job | 400, 401, 403 |
| `GET /api/jobs` | | 200 + array | |
| `GET /api/jobs/:id` | | 200 + job | 400 bad id, 404 |
| `PATCH /api/jobs/:id` | any of `title, description, skills, payScale, location, status` (`open` or `closed`) | 200 + job | 400, 401, 403, 404 |
| `DELETE /api/jobs/:id` | | 204, no body | 400, 401, 403, 404 |
| `GET /api/contractors/:contractorId/jobs` | | 200 + that contractor's jobs, newest first | 400, 404 contractor |

```
curl -X POST localhost:5000/api/jobs -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" \
  -d '{"title":"Plumber","description":"Fix pipes","location":"Pune"}'
curl localhost:5000/api/jobs
curl localhost:5000/api/jobs/<jobId>
curl -X PATCH localhost:5000/api/jobs/<jobId> -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" -d '{"status":"closed"}'
curl -X DELETE localhost:5000/api/jobs/<jobId> -H "Authorization: Bearer $TOKEN"
curl localhost:5000/api/contractors/<contractorProfileId>/jobs
```

Applications. A laborer can apply to a job only once, because of a unique index on `(laborer, job)`; the second attempt gets a 409.

| Method + URL | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /api/jobs/:jobId/applications` | `{ message? }` | 201 + application | 400 bad id, validation or closed job, 401, 403, 404 job, 409 already applied |
| `GET /api/jobs/:jobId/applications` | | 200 + applications, each with `laborer` (name, skills, current location) | 400, 401, 403, 404 job |
| `GET /api/laborers/:laborerId/applications` | | 200 + applications, each with `job` (title, location, status) and its company name | 400, 401, 403, 404 laborer |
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
| `PATCH /api/laborers/:id` | any of `name, age, gender, contact, aadhaar, education, skills, currentLocation, language` | 200 + profile | 400, 401, 403, 404 |
| `DELETE /api/laborers/:id` | | 204, no body | 400, 401, 403, 404 |

```
curl localhost:5000/api/laborers/<laborerProfileId> -H "Authorization: Bearer $TOKEN"
curl -X PATCH localhost:5000/api/laborers/<laborerProfileId> -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN" -d '{"skills":"masonry"}'
curl -X DELETE localhost:5000/api/laborers/<laborerProfileId> -H "Authorization: Bearer $TOKEN"
curl localhost:5000/api/health
```

Deleting a job also deletes its applications. Deleting a contractor deletes their jobs, those applications and their login. Deleting a laborer deletes their login (not yet their applications). These cascades are not transactional (see `docs/design/decisions/`).

## Old development data

Documents created before Phase 3 do not fit the new rules: laborers have an `aadhaar` field instead of `aadhaarLast4`, and profiles have no login. Delete them through the API as an admin (`DELETE /api/laborers/:id`), or start a fresh local development database.

## Not done yet (good next exercises)

- Rate limiting, so passwords cannot be guessed by brute force (Phase 5)
- Deleting a laborer also deleting their applications
- Pagination and filtering on the list endpoints (Phase 4)
- Refresh tokens and token revocation, password reset, email verification
