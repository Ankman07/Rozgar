# 035. Test isolation and no-flakiness rules
Status: accepted
Date: 2026-11-16

## Context
A test that passes and fails on the same code teaches people to rerun it and ignore red builds. The usual causes are state shared between tests, races, real time and the real network.

## Decision
- **Each test starts from nothing.** The database is cleared before each test (through `assertSafeToRun`), the cache is reset after each, each `buildTestApp` call makes new rate limiters, and the fixture world (`buildWorld`) is built inside the test that needs it. No test depends on another test's data or order. A shuffled run (`--sequence.shuffle`) passes.
- **Indexes before tests.** Every model's `init()` is awaited in the setup, so a duplicate-key test cannot depend on an index that has not finished building.
- **No sleeping.** No `sleep` and no arbitrary timeouts. An expired token is signed already expired; timers in the frontend are fake and move only when a test moves them; a Redis that never answers is cut off by the code's own timeout, set short in that test.
- **No network.** The real `fetch` is replaced in every test by one that throws a clear message. Supertest uses the HTTP module, not `fetch`, so it is unaffected.
- **No retries.** `retry: 0` in both configurations, so a flaky test fails loudly instead of being hidden.
- **Files run one after another** in the backend, because the integration files share one database.
- **Redis tests** use a random key namespace per run and clean up only that.

## Alternatives considered
- **One database per worker, files in parallel:** faster; more setup and a naming rule to explain. Not needed at this size.
- **Automatic retries (`retry: 2`):** the CI default in many projects. They turn a real race into a green build.
- **Generous waits (`await sleep(500)`):** they pass on a fast machine and fail on a slow one.

## Consequences
- The backend suite is slower than it could be (about 90 s) because files do not run in parallel.
- Real mechanisms that these rules caught while the tests were being written:
  1. **A shared database.** Two files running at once wiped each other's data: 3 failures in a two-file run, then 0 once files ran one after another. Vitest ignores `fileParallelism` inside a project, so it is set for the whole run.
  2. **Equal timestamps.** Two applications created in the same millisecond tie on `createdAt`, and the applications lists have no tiebreaker, so "newest first" was a coin toss: one failure in the first five full runs. The test now sets an explicit time. (The job lists do have the `_id` tiebreaker, and the pagination test with 120 jobs and tied timestamps guards it.)
  3. **A fake clock that also ran in real time.** With `shouldAdvanceTime`, a slow machine could let typing "take" 300 ms of fake time and fire the debounce early. The clock now moves only when a test moves it.
- Verified: backend `npm test` three times in a row and once shuffled, 594 passed and 6 skipped each time; frontend three times, 66 passed each time. That is evidence for these runs on this machine, not a proof of no flakiness.
