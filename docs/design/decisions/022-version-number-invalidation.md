# 022. Invalidate the job list by bumping a version number
Status: accepted
Date: 2026-11-14

## Context
When a job or its contractor changes, cached lists may be wrong. We cannot know which of the many cached searches contain the changed job. Deleting by pattern needs `KEYS` or `SCAN` over the whole keyspace, and this project forbids `KEYS *` and `FLUSH*`.

## Decision
Every cache key contains a version: `rozgar:jobs:list:v<version>:<hash>`. Model hooks (Job and Contractor: save, insertMany, bulkWrite, findOneAndUpdate/Delete/Replace, replaceOne, updateOne/Many, deleteOne/Many) run `INCR rozgar:jobs:version`. A request reads the version first, then the key. Old keys are never read again and disappear by TTL. The version is read before the database read, so a read that races with a write can only fill an old-version key, not poison the new one.

## Alternatives considered
- **Delete matching keys:** needs `SCAN` plus deletes, is slow and racy, and can miss keys created while it runs.
- **`FLUSHDB`:** forbidden, and it would also destroy rate limit counters.
- **Tag sets (store each key in a set per job):** precise, but a lot of bookkeeping, and a write has to find every list that might contain the job after the change.
- **TTL only, no invalidation:** simplest, but a new job would not appear for up to a minute, which looks like a bug.

## Consequences
- Invalidation is one O(1) command and cannot be raced into a wrong answer.
- It is coarse: any job write empties the whole list cache. Fine for a read-heavy workload; with frequent writes the hit ratio drops (see the writes scenario in `docs/metrics.md`).
- Dead keys use memory until their TTL ends. Redis eviction (`allkeys-lru`) handles memory pressure.
- If Redis is unreachable at the moment of a write the bump is lost, and a stale list can live until its TTL ends. This is the accepted worst case.
- Hooks must cover every write path. A new write path that skips Mongoose hooks (for example a raw driver call) would not invalidate.
