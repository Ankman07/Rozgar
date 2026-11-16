# 041. Liveness and readiness are different questions
Status: accepted
Date: 2026-11-16

## Context
A hosting platform probes the service to decide whether to send it traffic and whether to restart it. Two different questions get confused: "is the process alive?" and "can it serve requests right now?". Render's documentation (read 2026-11-16) says a running instance that fails its health check is restarted automatically, and that a new deploy only receives traffic once its checks pass.

## Decision
- `GET /api/health` (liveness): `200 { status: 'ok' }` as long as the process answers. It **never touches the database**, so a database hiccup does not make the platform restart a healthy process (which would fix nothing and turn a blip into an outage). It is the platform's health check path.
- `GET /api/ready` (readiness): `200 { status: 'ready' }` if the Mongoose connection is up (`readyState === 1`), otherwise `503 { status: 'not_ready' }`. Only the status: no host, no version, no error text. **Redis is not part of readiness**, because the cache fails open: an instance without Redis can serve every request, only slower.
- Both are answered **before the rate limiter**. A probe every few seconds would otherwise fill the platform's allowance and, with a hosted Redis, spend one command per probe (a measurable share of a free quota: see [docs/deployment.md](../../deployment.md)). They return tiny fixed answers, so there is nothing to protect.

## Alternatives considered
- **One endpoint that checks the database:** a database blip would restart the API, repeatedly.
- **Readiness that also checks Redis:** would mark the API not ready whenever the optional cache is down, contradicting "Redis is never required".
- **Keep the probes behind the limiter and raise the limit:** still spends Redis commands, and the limiter's allowance is per address.
- **Detailed health output** (versions, counts): useful to an operator and to an attacker. Left out.

## Consequences
- Verified locally: with the database stopped, `/api/ready` answered 503 `{ status: 'not_ready' }` within a second while `/api/health` kept answering 200; after the database restarted, readiness returned to 200 in about 8 seconds.
- This changed Phase 5 behavior: `/api/health` used to be rate limited like every other route. Four rate limit tests and one Redis test that counted requests on it now count `/api/jobs`, and a new test proves the probes are exempt.
- The smoke test checks `/api/ready` and fails (with a clear reason) when the API is up but the database is not.
- I did not verify whether Render's health checks count as traffic for its 15-minute idle rule (see the runbook).
- A readiness endpoint that is unauthenticated and public answers "is the database reachable?" to anyone. That is a small information leak, accepted because it says nothing more.
