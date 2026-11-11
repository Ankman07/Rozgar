# 007. Allowlist the fields a client may change
Status: accepted
Date: 2026-11-11

## Context
The generic `PATCH` passes `req.body` straight to Mongoose, so a client can change any field in the schema (mass assignment). For applications, a contractor should only be able to change the status, not the laborer or the job it belongs to.

## Decision
`PATCH /api/applications/:id` reads only `status` from the body and builds the update itself (`{ status }`) in `controllers/applications.js`. `status` must be `accepted` or `rejected`; anything else, including `pending`, gets 400. Other fields in the body are ignored.

## Alternatives considered
- **Use the generic update and block fields in the schema:** a schema cannot say "writable on create, not on update" without extra code.
- **Reject requests that contain extra fields:** stricter, but breaks harmless clients and gives little extra safety.

## Consequences
- Checked by hand: a PATCH that also sent `job` and `laborer` changed only the status, and the stored `job` and `laborer` stayed the same.
- This is the first place the project avoids mass assignment. The generic PATCH on laborers, contractors and jobs still accepts every schema field. Phase 3 should apply an allowlist there too, starting with `postedBy` and `status` on jobs.
- Nothing yet checks who is allowed to accept or reject: any caller can (no authentication until Phase 3).
