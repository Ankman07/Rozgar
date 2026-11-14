# 021. Cache-aside for the public job list
Status: accepted
Date: 2026-11-14

## Context
`GET /api/jobs` is the most-read endpoint. It runs a search and a count against MongoDB on every request, and the same few searches are asked again and again. We want fewer database reads for repeat searches without making the cache a second source of truth.

## Decision
Use cache-aside in the controller: build a key from the canonical search, look in Redis, on a miss run the query and store the answer with a TTL (default 60 s, plus or minus 10% jitter). Only this one endpoint is cached. The response carries `X-Cache: HIT | MISS | BYPASS` so behaviour can be seen from outside.

## Alternatives considered
- **Write-through / refresh on write:** one job change can affect many different searches (any keyword, city, skill, page). We would have to know and rebuild all of them. Rejected as much more complex.
- **Cache at the HTTP layer (CDN, `Cache-Control`):** useful later, but it gives no control over invalidation from the server and does not help the API behind it. Not exclusive with this decision.
- **In-process memory cache:** no extra service, but each API instance would hold its own copy, invalidation would not reach other instances, and memory grows with traffic.
- **Cache every read endpoint:** the owner's list must show their own change at once, and single reads are cheap. Not cached, to keep staleness out of places where it matters.

## Consequences
- Repeat searches skip MongoDB; the saving is measured in `docs/metrics.md` (and where it is small, that is stated there).
- A cached list can be up to one TTL out of date if invalidation fails ([022](022-version-number-invalidation.md), [023](023-cache-fails-open-with-short-timeouts.md)).
- The key must come from the canonical search, not the raw URL, or equal searches would not share entries and junk parameters could fill Redis.
- The cache stores a copy only. Losing Redis loses speed, never data.
