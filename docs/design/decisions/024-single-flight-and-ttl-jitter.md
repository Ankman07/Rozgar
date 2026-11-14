# 024. Single-flight loads and TTL jitter
Status: accepted
Date: 2026-11-14

## Context
When a popular entry expires, many requests miss at the same moment and all run the same expensive query (a cache stampede). Also, entries written together expire together, which causes waves of misses.

## Decision
- **Single-flight:** inside one process, concurrent misses for the same key share one in-flight load (a map of promises). This also applies while Redis is bypassed.
- **TTL jitter:** each entry's TTL is the base TTL plus or minus 10% at random.
- **Size cap:** values over 256 KB are not stored.

## Alternatives considered
- **Distributed lock in Redis:** would also protect across instances, but adds lock expiry, failure and retry logic, and a dependency on Redis working. Not needed at this scale.
- **Serve stale while refreshing:** best latency, but more states to reason about. Possible later.
- **No protection:** simplest; the stampede cost grows with traffic.

## Consequences
- Within one process, N concurrent misses cost one database query.
- It is per process: with several API instances each runs its own load, so a stampede is reduced, not removed.
- If the shared load fails, all waiters get the same error (they do not retry separately).
- Jitter spreads expiry, so entries do not all expire in the same second.
