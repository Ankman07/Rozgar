# Decision records

A short record is kept for each decision that shapes the system, so the reasoning survives after the code changes. Code shows what was built; a record shows why, and what was rejected.

Copy this template for a new record. Number records in order (`NNN-short-title.md`) and never delete one: when a decision changes, write a new record and mark the old one "superseded by NNN".

```
# NNN. Title
Status: accepted | superseded by NNN
Date: YYYY-MM-DD
## Context
What problem or constraint forced a decision.
## Decision
What we chose, in one or two sentences.
## Alternatives considered
Each realistic option and why it was not chosen.
## Consequences
What gets easier, what gets harder, what we must remember later.
```

## Index

| Record | Status |
| --- | --- |
| [001 Monorepo with frontend and backend folders](001-monorepo-frontend-backend.md) | accepted |
| [002 Generic CRUD factory](002-generic-crud-factory.md) | accepted |
| [003 Reference, not embed](003-reference-not-embed.md) | accepted |
| [004 Unique index for duplicate applications](004-unique-index-for-duplicate-applications.md) | accepted |
| [005 Cascade deletes via middleware](005-cascade-deletes-via-middleware.md) | accepted |
| [006 Temporary identity until Phase 3](006-temporary-identity-until-phase-3.md) | superseded by 010 and 012 |
| [007 Allowlist the fields a client may change](007-allowlist-patch-fields.md) | accepted |
| [008 Separate User collection](008-separate-user-collection.md) | accepted |
| [009 bcryptjs for password hashing](009-bcryptjs-password-hashing.md) | accepted |
| [010 Bearer token kept in localStorage](010-bearer-token-in-localstorage.md) | accepted |
| [011 Load the user from the database on each request](011-load-user-on-each-request.md) | accepted |
| [012 Allowlist writable fields and route guards](012-allowlist-writable-fields-and-route-guards.md) | accepted |
| [013 Store only the last 4 Aadhaar digits](013-store-only-last-4-aadhaar-digits.md) | accepted |
| [014 zod validation at the API boundary](014-zod-validation-at-the-boundary.md) | accepted |
| [015 Queryable job schema](015-queryable-job-schema.md) | accepted |
| [016 Text index for keyword search](016-text-index-for-keyword-search.md) | accepted |
| [017 Compound indexes follow ESR](017-compound-indexes-follow-esr.md) | accepted |
| [018 Offset pagination with an _id tiebreaker](018-offset-pagination-with-id-tiebreaker.md) | accepted |
| [019 Paginated response envelope](019-paginated-response-envelope.md) | accepted |
| [020 A separate benchmark database and guarded scripts](020-benchmark-database-and-scripts.md) | accepted |
| [021 Cache-aside for the public job list](021-cache-aside-for-public-job-list.md) | accepted |
| [022 Invalidate the job list by bumping a version number](022-version-number-invalidation.md) | accepted |
| [023 The cache fails open, with short timeouts](023-cache-fails-open-with-short-timeouts.md) | accepted |
| [024 Single-flight loads and TTL jitter](024-single-flight-and-ttl-jitter.md) | accepted |
| [025 Rate limit policy and a Redis store](025-rate-limit-policy-and-redis-store.md) | accepted |
| [026 Do not cache the auth user lookup](026-not-caching-auth-user-lookup.md) | accepted |
| [027 Turnstile tokens are verified on the server](027-turnstile-verified-on-the-server.md) | accepted |
| [028 The captcha check fails closed](028-captcha-fails-closed.md) | accepted |
| [029 Check order: cheap before expensive](029-check-order-cheap-before-expensive.md) | accepted |
| [030 Cloudflare's test keys instead of an off switch](030-test-keys-instead-of-an-off-switch.md) | accepted |
| [031 Tokens work once, so the widget is reset after every submit](031-single-use-token-and-widget-reset.md) | accepted |
| [032 Vitest and Supertest for all tests](032-vitest-and-supertest.md) | accepted |
| [033 A real MongoDB in memory for the integration tests](033-in-memory-mongodb-for-integration-tests.md) | accepted |
| [034 A composition root: createApp(deps)](034-composition-root-and-dependency-injection.md) | accepted |
| [035 Test isolation and no-flakiness rules](035-test-isolation-and-no-flakiness-rules.md) | accepted |
| [036 Coverage is reported, not gated](036-coverage-reported-not-gated.md) | accepted |
| [037 CI pipeline design](037-ci-pipeline-design.md) | accepted |
| [038 A split hosting layout: Vercel, Render, Atlas, Upstash](038-hosting-split-vercel-render-atlas-upstash.md) | accepted (deployed) |
| [039 CORS allows one exact origin, never a wildcard](039-cors-exact-origin-no-wildcards.md) | accepted |
| [040 A production configuration that refuses to start when it is unsafe](040-production-config-fails-fast.md) | accepted |
| [041 Liveness and readiness are different questions](041-liveness-and-readiness-endpoints.md) | accepted |
| [042 Configuration comes from the environment, not from a file, in production](042-environment-variables-not-env-files-in-production.md) | accepted |
| [043 Security headers, and a CSP in report-only mode first](043-csp-report-only-first-and-security-headers.md) | accepted (not enforcing yet) |
| [044 Cold starts and the free tiers](044-cold-start-handling-and-free-tier-limits.md) | accepted |
| [045 Demo data goes in through the app, and the demo says what it is](045-demo-data-through-the-app-with-a-demo-notice.md) | accepted |
| [046 Share a visual system, not a new marketplace implementation](046-redesign-without-changing-marketplace-contracts.md) | accepted (presentation; replacement logo review pending) |
| [050 Workers must be 18 or older](050-minimum-age-18.md) | accepted |
| [051 The rotating trade pictures get a visible pause button](051-visible-pause-for-rotating-pictures.md) | accepted |
| [052 A place is an official district code, not free text](052-district-codes-instead-of-free-text.md) | accepted |
| [053 "Nearby" is a list worked out in advance, not a distance query](053-precomputed-neighbours-instead-of-geonear.md) | accepted |
| [054 Expand, then contract, for a field two deployed apps share](054-expand-then-contract-for-shared-fields.md) | accepted |

Records 001 and 002 were written after the fact from existing code. Records 003 to 007 were written with the Phase 2 code, 008 to 014 with the Phase 3 code, 015 to 020 with the Phase 4 code, 021 to 026 with the Phase 5 code, 027 to 031 with the Phase 6 code, 032 to 037 with the Phase 7 code, 038 to 045 with the Phase 8 (Part A) code, and 052 to 054 with the Phase L1 code.
