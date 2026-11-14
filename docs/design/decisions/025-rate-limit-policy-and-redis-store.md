# 025. Rate limit policy and a Redis store
Status: accepted
Date: 2026-11-14

## Context
Login could be tried without limit (brute force), registration could be spammed, and any client could flood the API. Counters must be shared if there is ever more than one API process, and must survive a restart.

## Decision
Use `express-rate-limit` with `rate-limit-redis` and four policies, fixed window, keyed by client IP (IPv6 grouped by /56 with `ipKeyGenerator`):

| Policy | Limit | Window |
| --- | --- | --- |
| api (all `/api` routes) | 300 | 60 s |
| login per IP | 20 | 15 min |
| failed logins per IP and email | 5 | 15 min |
| register per IP | 5 | 1 h |

Over the limit the API answers 429 with a `Retry-After` header and `{ error, retryAfter }`. Standard `RateLimit` headers use draft-8. Values are set with environment variables. Redis keys start with `rozgar:rl:<name>:`. `TRUST_PROXY` is a hop count and is off by default.

These numbers are design choices to be tuned, **not measurements**.

## Alternatives considered
- **In-memory store only:** works for one process, resets on restart, and is not shared. It remains the fallback when Redis is not configured.
- **Sliding window or token bucket:** smoother, but fixed window is simple to explain and enough here. Cost: a burst of up to twice the limit across a window boundary.
- **Key failed logins by email only:** blocks an attacker across IPs, but lets anyone lock a victim out. Keying by IP and email together avoids that.
- **CAPTCHA instead:** planned separately (Turnstile, Phase 6); it complements limits and does not replace them.

## Consequences
- Brute-force speed is capped. 5 failed attempts per address and email per 15 minutes is the main protection.
- Many real users behind one IP share limits.
- `trust proxy` must match the deployment: too low and everyone shares one limit; too high and clients can spoof their IP.
- When Redis is down the limiters fail open ([023](023-cache-fails-open-with-short-timeouts.md)).
- `allkeys-lru` eviction can drop a counter under memory pressure.
- There is deliberately no switch that disables rate limiting; tests and the benchmark raise the numbers instead.
