# 006. Temporary identity until Phase 3
Status: accepted (temporary, to be superseded in Phase 3)
Date: 2026-11-11

## Context
Jobs need an owner (`postedBy`) and applications need an applicant (`laborer`), but there is no login yet. Building authentication now would double the size of Phase 2.

## Decision
The caller sends their own id in the request body (`postedBy` when creating a job, `laborer` when applying). The frontend gets the id from a select in one shared component, `components/ActingAs`. Every place that does this carries a `TODO(phase-3): take identity from the logged-in user` comment.

## Alternatives considered
- **Fake login or sessions now:** looks real but is not secure, and would be thrown away.
- **Hardcode one user:** cannot demonstrate two laborers applying to the same job or the duplicate check.

## Consequences
- It is unsafe by design: anyone can act as anyone. Another contractor's id can be sent as `postedBy`, and `PATCH /api/jobs/:id` still accepts `postedBy` in the body (found from reading the code, not tested).
- It is confined: the backend reads identity in two places (`Application` creation and job creation), and the frontend in one component.
- Retired in Phase 3, when identity comes from a verified token, `ActingAs` is replaced by real login, and the body fields are ignored.
