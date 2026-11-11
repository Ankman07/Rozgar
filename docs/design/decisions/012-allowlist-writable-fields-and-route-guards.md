# 012. Allowlist writable fields and route guards
Status: accepted
Date: 2026-11-11

## Context
Two flaws came from the generic CRUD factory (see 002) and Phase 2's body identity (see 006). First, mass assignment: any schema field could be set by any client, including `postedBy`. Second, broken access control: the caller sent their own id (`laborer`, `postedBy`), so anyone could act as anyone. Demonstrated on the Phase 2 code: a laborer put another laborer's id in the body and the application was created for that other person.

## Decision
- `crudRouter(Model, options)` takes `writable` (per-method field allowlists), `guards` (middleware per route) and `disable` (routes that must not exist). `pickWritable` copies only allowed plain values. It throws at startup if an enabled create or update route has no allowlist.
- The server sets the owner itself (`setOnCreate`: `postedBy` from `req.user.profile`), and the applicant comes from `req.user.profile`.
- Guards run in order: `requireAuth`, `requireRole`, `requireOwner`, then `validate`. The "owner, or admin" rule lives in `requireOwner` only.

## Alternatives considered
- **Check ownership inside each handler:** repeated, and one forgotten check is a vulnerability.
- **A policy library (CASL or similar):** more flexible, but a dependency for a small rule set.

## Consequences
- Checked by hand: the Phase 2 attack now creates the application for the logged-in laborer; a contractor's `PATCH /api/jobs/:id` with `postedBy`, `status` and `hacker` changed only `status`; a contractor editing another contractor's job got 403; a laborer got 403 on contractor routes.
- Unknown fields are dropped silently rather than rejected.
- Admin can read and delete what owners can, but there are no admin features, and no admin was created for testing: those paths are covered by code, not by a test.
- Rate limiting is still missing, so passwords can be brute-forced (Phase 5).
- Supersedes the identity part of 006, together with 010.
