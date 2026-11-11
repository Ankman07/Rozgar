# Rozgar

A MERN app where laborers look for work and contractors post jobs.

<!-- TODO: add a screenshot or GIF of the app here -->
![Rozgar demo](docs/demo.gif)

## What it does

- Laborer signup (3 steps) and contractor signup (2 steps), saved to MongoDB through the API
- Contractor job postings with create, read, update (open/close) and delete
- Laborers browse open jobs and apply once per job; contractors see applicants per job and accept or reject them
- A dashboard with laborer and contractor views (the sections other than job postings use mock data)
- A notifications page
- An admin page with a line chart (mock data)
- A landing page and a simulated login (OTP and username/password tabs, no real authentication)

## Tech stack

| Layer | Technology | Role |
| --- | --- | --- |
| Frontend | React 18, Vite 5 | UI and dev server |
| Routing | react-router-dom 6 | Client-side pages |
| Charts | chart.js, react-chartjs-2 | Admin analytics chart |
| Backend | Node 20+, Express 5 | REST API |
| Database | MongoDB 7, Mongoose 8 | Storage, schemas and validation |

## Architecture

```mermaid
flowchart LR
  A[React app<br/>Vite dev server] -->|/api proxy| B[Express]
  B --> C[Mongoose]
  C --> D[(MongoDB)]
```

- **React (Vite):** renders the pages and calls the API with `fetch` (`frontend/src/services/api.js`).
- **`/api` proxy:** in development Vite forwards `/api` requests to `http://localhost:5000`, so no CORS setup is needed.
- **Express:** routes requests, parses JSON and turns errors into 400, 404 or 500 responses.
- **Mongoose:** defines the Laborer, Contractor and Job schemas and validates data before it is saved.
- **MongoDB:** stores the documents.

## Run it locally

Requires Node 20+ and Docker (or any MongoDB you can reach).

```bash
docker run -d -p 27017:27017 --name rozgar-mongo mongo:7
cp backend/.env.example backend/.env
```

Start the API:

```bash
cd backend
npm install
npm run dev
```

In a second terminal, start the frontend:

```bash
cd frontend
npm install
npm run dev
```

- Frontend: http://localhost:5173 (Vite's default port)
- API: http://localhost:5000, health check at http://localhost:5000/api/health

## API reference

`GET /api/health` returns `{"status":"ok"}`.

The same five routes exist for `laborers`, `contractors` and `jobs`. The table uses `jobs` as the example.

| CRUD | Method + URL | Success | Errors |
| --- | --- | --- | --- |
| Create | `POST /api/jobs` | 201 + new document | 400 validation |
| Read all | `GET /api/jobs` | 200 + array | |
| Read one | `GET /api/jobs/:id` | 200 + document | 400 bad id, 404 |
| Update | `PATCH /api/jobs/:id` | 200 + updated document | 400, 404 |
| Delete | `DELETE /api/jobs/:id` | 204, no body | 400, 404 |

Jobs belong to a contractor, and laborers apply to jobs. These extra routes exist:

| Method + URL | Body | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/contractors/:contractorId/jobs` | | 200 + that contractor's jobs, newest first | 400 bad id, 404 contractor |
| `POST /api/jobs/:jobId/applications` | `{ laborer, message? }` | 201 + application | 400 bad id, validation or closed job, 404 job or laborer, 409 already applied |
| `GET /api/jobs/:jobId/applications` | | 200 + applications with the laborer's name, skills and location | 400, 404 job |
| `GET /api/laborers/:laborerId/applications` | | 200 + applications with job info and company name | 400, 404 laborer |
| `PATCH /api/applications/:id` | `{ status }` (`accepted` or `rejected`) | 200 + updated application | 400, 404 |
| `DELETE /api/applications/:id` | | 204, no body | 400, 404 |

Creating a job requires `postedBy` (a contractor id). `GET /api/jobs` returns each job with only the contractor's company name and operational location. Deleting a job deletes its applications, and deleting a contractor deletes their jobs and those applications.

There is no authentication yet, so `laborer` and `postedBy` are sent in the request body as a stand-in for the logged-in user (Phase 3).

```mermaid
erDiagram
  CONTRACTOR ||--o{ JOB : posts
  JOB ||--o{ APPLICATION : receives
  LABORER ||--o{ APPLICATION : submits
```

More detail and curl examples are in [backend/README.md](backend/README.md). The counts of models and endpoints are in [docs/metrics.md](docs/metrics.md).

## Project structure

```
backend/                 Express + Mongoose REST API
  src/models/            Mongoose schemas (Laborer, Contractor, Job)
  src/controllers/       Generic CRUD handlers
  src/routes/            Generic CRUD router
  src/middleware/        404 and error handling
frontend/                React + Vite app
  src/pages/             Home, Login, Signup, Dashboard, Notifications, Admin
  src/components/        Shared UI (Button, Inputs, Table, ...)
  src/layout/            Navbar, Header and other layout pieces
  src/services/          API client
  src/db/                Mock data used by the dashboard and admin pages
docs/                    Screenshots and demo media
```

## Roadmap

| Done | Phase |
| --- | --- |
| [x] | 1. Clean up and README |
| [x] | 2. Relations and the application flow |
| [ ] | 3. Authentication, roles and validation |
| [ ] | 4. Search, filter and pagination |
| [ ] | 5. Redis caching and rate limiting |
| [ ] | 6. Cloudflare Turnstile on signup and login |
| [ ] | 7. Automated tests and CI |
| [ ] | 8. Deploy and publish |

## What I learned / known limitations

- This is a learning project for CRUD and REST with the MERN stack.
- There is no authentication yet, so the API is open to anyone who can reach it.
- Sensitive fields such as Aadhaar and PAN are stored as plain text and are not protected yet.
- The caller names who they are (`laborer`, `postedBy`) in the request body, so anyone can act as anyone until Phase 3. These gaps are planned in the roadmap.

## Design and learning

- [docs/design/architecture.md](docs/design/architecture.md): the system design, with what exists today and what is planned.
- [docs/design/decisions/](docs/design/decisions/): short records of why each major design choice was made.
- [docs/learning-log.md](docs/learning-log.md): what each phase built, how it works, and the mistakes along the way.

## Contributing / safety

Rules for people and coding agents are in [AGENTS.md](AGENTS.md) (mirrored in [CLAUDE.md](CLAUDE.md)).

A pre-commit hook blocks commits that stage `.env` files, database URIs with an inline password, or JWT-style tokens. Enable it once per clone:

```bash
git config core.hooksPath .githooks
```

Scripts that delete or seed data must use the guard in `backend/src/utils/safety.js`; see [backend/src/scripts/README.md](backend/src/scripts/README.md).
