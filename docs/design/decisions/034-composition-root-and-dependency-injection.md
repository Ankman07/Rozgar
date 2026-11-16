# 034. A composition root: createApp(deps)
Status: accepted
Date: 2026-11-16

## Context
`app.js` built the Express app at import time and took its rate limiters, Redis connection and Turnstile check from module-level singletons. A test could not give the app small rate limits, a fake Turnstile check or a cache on a fake client without environment variables, test-only flags or mocking modules.

## Decision
- `createApp({ limiters, verifyTurnstile, corsOrigin, trustProxy })` builds the app from what it is given. It refuses to build without limiters and a verifier, so a missing limiter can never mean "no limit".
- `server.js` is the only place that builds the real Redis connection, cache, limiters and verifier. Tests call the same `createApp` through `tests/helpers/app.js`.
- The cache is reached by the controllers and by the model hooks (which are registered when the models are imported), so it cannot be passed to `createApp`. It goes through a stable facade (`cache` in `cache/index.js`) with one function, `initCache(cache)`, which `server.js` and the tests both call. Until it is called there is no cache: every call resolves with "nothing cached", so a hook that fires early cannot fail a write.
- The routers that need collaborators became functions (`createAuthRouter({ limiters, verifyTurnstile })`). The module-level `redis` and `limiters` singletons were removed.
- Two settings gained an optional value whose default is unchanged: a key prefix for the cache and for the rate limit counters, so the Redis tests can write under their own namespace.

## Alternatives considered
- **Test-only flags or setters** (for example `app.setLimits()` or `if (process.env.NODE_ENV === 'test')`): rejected by the brief, and they let tests exercise code production never runs.
- **Mock the modules** (`vi.mock('./middleware/rateLimiters.js')`): works, but ties the tests to file paths and import order, and what they exercise is not the production wiring.
- **A dependency injection container:** more machinery than a small app needs. Plain function arguments are enough and easy to read.
- **Pass the cache to every model and controller:** more changes for no gain; the facade is the smallest thing that works.

## Consequences
- Behavior did not change: a 24-step smoke test (register, login, create job, list `MISS` then `HIT`, apply, cascade deletes) printed an identical transcript before and after, with and without Redis. One difference in the server log: a "rate limiter store not ready" line appeared once in the run with Redis, a timing effect (the first request came before Redis was ready) that Phase 5 also showed.
- The wiring of `server.js` itself is not covered by a test (its coverage is 0%); the smoke test by hand stands in.
- The cache is still process-wide state. Tests reset it after each one (`initCache()`).
- Anyone adding a collaborator has to pass it through `createApp`, which is the point: the dependencies of the app are listed in one place.
