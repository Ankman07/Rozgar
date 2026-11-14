# 023. The cache fails open, with short timeouts
Status: accepted
Date: 2026-11-14

## Context
Redis is an optimization. If it is slow or down, the API must still answer. The default behaviour of Redis clients is to queue commands while disconnected and wait, which would turn a Redis outage into an API outage.

## Decision
- `REDIS_URL` is optional. Without it the API starts and serves, with no cache.
- The client uses no offline queue (commands fail at once when disconnected), a 1 s connect timeout, reconnect backoff of `min(100 * 2^n, 5000)` ms, and a 100 ms timeout on every call.
- Any cache error is treated as a miss or a bypass: the request goes to MongoDB and returns `X-Cache: BYPASS`.
- Warnings are throttled to one per 30 s so an outage does not flood the log.
- The client connects only when `start()` is called by the server, never on import.
- Rate limiters also fail open (`passOnStoreError`).

## Alternatives considered
- **Fail closed (return 503 when Redis is down):** safer for the rate limits, but Redis becomes a dependency of every request.
- **Queue commands until Redis returns:** requests hang for as long as the outage lasts.
- **Longer timeouts:** a slow Redis would add its delay to every request before falling back; 100 ms is a budget chosen for this project, not a measured optimum.

## Consequences
- A Redis outage is invisible to users, but it also means no rate limiting until Redis is back.
- The worst added latency from a hung Redis is bounded by the timeout per cache call.
- Tests and the benchmark (scenario D) stop Redis on purpose and check that the API keeps answering.
- Misconfiguration (a wrong URL) shows up only as warnings and `BYPASS`, so the start-up line says whether caching is on.
