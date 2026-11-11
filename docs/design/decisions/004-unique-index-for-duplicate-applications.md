# 004. Unique index for duplicate applications
Status: accepted
Date: 2026-11-11

## Context
A laborer must be able to apply to a job only once. Application is a separate collection (see 003), so something has to stop a second document for the same laborer and job.

## Decision
A unique compound index on `{ laborer: 1, job: 1 }` in `backend/src/models/Application.js`. The duplicate-key error (code 11000) is mapped to HTTP 409 in `errorHandler.js`.

## Alternatives considered
- **Check in code, then insert** (`findOne`, then `create`): there is a window between the two steps. Observed: two simultaneous identical requests both ran `jobs.findOne`, `laborers.findOne` and `insertOne` before either finished. The check could not have stopped the second one; the index did (one request got 201, the other 409, one document stored).
- **Upsert** (`findOneAndUpdate` with `upsert`): avoids duplicates but silently succeeds on a repeat, so the client cannot tell the laborer already applied.

## Consequences
- Uniqueness holds even with several API instances, because the database enforces it.
- The 409 handler is generic: it names the duplicated fields, and the frontend shows its own "already applied" text for status 409.
- The index is built when the app starts. A request that arrives before it exists could slip through, which matters only on a brand-new database.
- The same index serves "all applications of one laborer", because `laborer` is its first key.
