# 037. CI pipeline design
Status: accepted
Date: 2026-11-16

## Context
The tests are only useful if they run on every change, in an environment that is not one person's machine. CI (continuous integration) catches "works on my machine": a file that was never committed, a dependency that is not declared, a variable that exists only locally. It does not catch design mistakes, performance problems or anything the tests do not check.

## Decision
`.github/workflows/ci.yml`, on `push` and `pull_request` to `main`, with three jobs on Node 20:
- `backend`: `npm ci`, `npm run test:coverage`, the coverage totals written to the job summary by a small script (no package), the report uploaded as an artifact.
- `frontend`: `npm ci`, `npm test`, `npm run build`.
- `backend-redis`: a `redis:7` service container with a health check, `TEST_REDIS_URL` set to it, `npx vitest run tests/redis`.

Hygiene: `npm ci` (installs exactly the lock file and fails if it disagrees with `package.json`); npm downloads cached through `actions/setup-node`; the MongoDB test binary cached with `actions/cache`, keyed on a hash of the file that pins its version; `permissions: contents: read`; `concurrency` that cancels the older run for the same ref; a `timeout-minutes` on every job; no secrets and no echoed environment values; actions pinned to a major version tag (`@v4`).

## Alternatives considered
- **Pin actions to a full commit SHA:** the stricter option, because a tag can be moved by whoever owns the action. Not chosen: it is harder to maintain (each update is a manual hash change, unless a bot does it). Worth doing for a project that handles secrets or deploys; this one has none yet.
- **`pull_request_target`:** runs with a token and secrets against code from forks, a well-known way to leak secrets. Never used.
- **One job doing everything:** simpler, but a Redis outage or a slow frontend build blocks the backend result, and the logs mix.
- **A coverage gate or a coverage service:** see [036](036-coverage-reported-not-gated.md).
- **Run the Redis tests in every job with a service container:** they are few, and the default backend run (and a developer's laptop) should not need Redis.

## Consequences
- **This workflow has not run.** Nothing has been pushed, and I could not run GitHub Actions locally. What was checked instead: the YAML parses and has the structure above; each `run:` command was run locally in the same order; and a fresh clone of the repository into an empty directory passed `npm ci`, the backend tests with coverage, the frontend tests and build, and the Redis tests. That catches missing files and undeclared dependencies; it does not prove that the Linux runner, the Redis service container, the cache steps or the binary download work.
- `MONGOMS_DOWNLOAD_DIR` is set so the binary lands in a directory the workflow caches. I read the library's lookup code to check that the variable decides where a download goes; I did not test a download on a clean machine, so if it were ignored, the run would still pass but would download the binary every time.
- Not covered by CI: end-to-end browser tests, load tests, the real Cloudflare service (tests use a fake verifier), and behavior behind a real proxy.
- After the first push, check that the three jobs pass, then enable the badge in the README (it has `<OWNER>/<REPO>` placeholders in a comment).
