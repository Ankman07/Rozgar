# 011. Load the user from the database on each request
Status: accepted
Date: 2026-11-11

## Context
A verified token proves that the API issued it. It does not prove the user still exists or still has the same role. Checking only the token would keep a deleted user logged in until the token expires.

## Decision
`requireAuth` verifies the token and then loads the user with `User.findById(sub)`. `req.user` comes from the database, and authorization uses the stored role and profile, never the role claim in the token.

## Alternatives considered
- **Trust the token claims (no database call):** no extra query, but a deleted user or a changed role is ignored until expiry.
- **Keep a revocation list:** needs storage and a lookup anyway, which is the same cost as loading the user.

## Consequences
- One query by `_id` (always indexed) per authenticated request.
- Observed: after a user's profile was deleted (which deletes the user), the same token got 401 straight away.
- A role change takes effect on the next request.
- Phase 5's cache can reduce the cost of this query, at the price of a short delay before a deletion takes effect.
- Failures all return the same 401 message; the real reason is kept in `res.locals.authFailure`.
