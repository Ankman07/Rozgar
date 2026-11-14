# 026. Do not cache the auth user lookup
Status: accepted
Date: 2026-11-14

## Context
Every authenticated request loads the user from MongoDB (see [011](011-load-user-on-each-request.md)). That is a read on every request, so it looks like an obvious cache candidate.

## Decision
Do not cache it. The lookup stays a direct database read.

## Alternatives considered
- **Cache the user for a short TTL:** saves a read, but a deleted, banned or role-changed user would keep working until the entry expires. Ownership and role checks depend on this lookup.
- **Cache with invalidation on user change:** possible, but the safety of every protected route would then depend on the cache being right and on Redis being up.
- **Put the user in the JWT:** avoids the read but makes revocation and role changes wait for token expiry (decision 011 already rejected this).

## Consequences
- Revoking a user takes effect on the next request.
- We keep one read per authenticated request. If it becomes a measured bottleneck, revisit with a measurement and a short, explicit staleness budget.
- The caching rule used in this project: cache only what is read much more than it changes and where being a little stale is harmless (the public job list).
